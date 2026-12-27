"""Run VigiLoop's holdout or stress evaluation without writing case text."""

import argparse
import hashlib
import json
import math
import os
import random
import re
import sqlite3
import statistics
import sys
import time
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, build_opener, install_opener
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
VERDICTS = ("suspicious", "uncertain", "no_indicators_detected")
LANGUAGES = {"en", "de", "fr", "it", "gsw", "mixed"}
CHANNELS = {"email", "sms", "whatsapp_paste", "url", "call_description", "screenshot"}
SEED = 20261205


class RejectRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def wilson(count, total):
    if not total:
        return {"count": count, "total": total, "rate": None, "wilson95": None}
    rate = count / total
    z = statistics.NormalDist().inv_cdf(0.975)
    scale = 1 + z * z / total
    center = (rate + z * z / (2 * total)) / scale
    half = z * math.sqrt((rate * (1 - rate) + z * z / (4 * total)) / total) / scale
    return {"count": count, "total": total, "rate": rate,
            "wilson95": [max(0, center - half) if count else 0,
                         min(1, center + half) if count < total else 1]}


def canonical(text):
    clean = unicodedata.normalize("NFKC", text).casefold()
    return " ".join(re.findall(r"\w+", clean))


def load_cases(path):
    data = path.read_bytes()
    cases = []
    seen_text = set()
    seen_ids = set()
    for number, line in enumerate(data.decode("utf-8-sig").splitlines(), 1):
        case = json.loads(line)
        if (not isinstance(case, dict) or not isinstance(case.get("id"), str)
                or case.get("language") not in LANGUAGES or case.get("label") not in {"scam", "legit"}
                or case.get("channel") not in CHANNELS or not isinstance(case.get("text"), str)):
            raise ValueError(f"Invalid case fields on line {number}")
        normalized = canonical(case["text"])
        if not normalized or normalized in seen_text or case["id"] in seen_ids:
            raise ValueError(f"Empty or duplicate case on line {number}")
        seen_text.add(normalized)
        seen_ids.add(case["id"])
        cases.append(case)
    if not cases:
        raise ValueError("No cases supplied")
    return cases, hashlib.sha256(data).hexdigest()


def load_uci(path):
    """Consume the approved dataset offline, without outputting original or transformed rows."""
    with ZipFile(path) as archive:
        info = archive.getinfo("SMSSpamCollection")
        if info.file_size > 1_000_000:
            raise ValueError("Unexpected UCI member size")
        data = archive.read(info).decode("utf-8", errors="replace")

    grouped = {}
    raw_counts = Counter()
    for number, line in enumerate(data.splitlines(), 1):
        if not line:
            continue
        label, separator, message = line.partition("\t")
        if not separator or label not in {"ham", "spam"}:
            raise ValueError(f"Invalid UCI record on line {number}")
        raw_counts[label] += 1
        # Strip contact-like values before comparing templates or passing text to the pipeline.
        message = re.sub(r"https?://\S+|\bwww\.\S+", "[link: archive.example]", message, flags=re.I)
        message = re.sub(r"\b\S+@\S+\b", "[address]", message)
        message = re.sub(r"(?<!\w)\+?\d(?:[ ()-]*\d){5,}(?!\w)", "[number]", message)
        signature = canonical(message)
        if not signature:
            continue
        label = "legit" if label == "ham" else "source_spam"
        if signature in grouped:
            prior = grouped[signature]
            if prior and prior["label"] != label:
                grouped[signature] = None
        else:
            grouped[signature] = {"id": str(number), "label": label, "channel": "sms",
                                  "language": "en", "text": message}
    # Collapse remaining close templates using deterministic token shingles.
    # This is a heuristic dedupe; ambiguous label sets are excluded.
    index = defaultdict(list)
    retained = []
    features = []
    for case in (item for item in grouped.values() if item):
        words = canonical(case["text"]).split()
        shingles = set(zip(words, words[1:], words[2:]))
        candidates = {i for shingle in shingles for i in index[shingle]}
        matches = [i for i in candidates if
                   len(shingles & features[i]) / len(shingles | features[i]) >= 0.85]
        if matches:
            for i in matches:
                if retained[i] and retained[i]["label"] != case["label"]:
                    retained[i] = None
            continue
        record = len(retained)
        retained.append(case)
        features.append(shingles)
        for shingle in shingles:
            index[shingle].append(record)
    return [item for item in retained if item], dict(raw_counts)


def stress_cases():
    """Generated parser workload. Repeated templates are workload trials only."""
    templates = (
        ("sms", "Parcel {n} has a collection update. https://parcel-{n}.example/status"),
        ("email", "Subject: Statement {n}\n\nThe invoice was already paid in full."),
        ("sms", "Merci. Les frais du dossier {n} ont déjà été débités."),
        ("screenshot", "Bildtext für Beleg {n}: Buchung bestätigt."),
        ("email", "Il riepilogo {n} è pronto. Pagamento già registrato."),
        ("call_description", "A caller requested remote support with case {n}."),
        ("sms", "Code for action {n}. Never share your code with anyone."),
        ("url", "https://service-{n}.example/?reference=placeholder"),
        ("sms", "I ha jetzt d Quittig für Fall {n}, danke."),
        ("screenshot", "Résumé du ticket {n}. Page text ends here."),
        ("sms", "Notice {n}: family and household expense reconciliation."),
        ("whatsapp_paste", "Réservation {n} confirmée. Danke, hasta mañana."),
    )
    cases = []
    for trial in range(5_400):
        channel, template = templates[trial % len(templates)]
        cases.append({"id": f"stress-{trial}", "language": "mixed", "label": "workload",
                      "channel": channel, "text": template.format(n=trial)})
    return cases, len(templates)


def summarise(totals, with_rates):
    """Case count, verdict counts and rates for one group of cases. A missing label gets no rate."""
    rates = {}
    if with_rates:
        if totals["scam"]:
            rates["scam_suspicious"] = wilson(totals["scam"]["suspicious"], totals["scam"].total())
            rates["scam_missed"] = wilson(totals["scam"]["no_indicators_detected"], totals["scam"].total())
        if totals["legit"]:
            rates["legit_false_alarm"] = wilson(totals["legit"]["suspicious"], totals["legit"].total())
            rates["legit_uncertain"] = wilson(totals["legit"]["uncertain"], totals["legit"].total())
    return {
        "cases": sum(count.total() for count in totals.values()),
        "verdict_counts": {label: {v: count[v] for v in (*VERDICTS, "errors")}
                           for label, count in sorted(totals.items()) if count},
        "rates": rates,
    }


def model_report(totals, with_rates):
    """Keep the model's own cases apart from those where it failed and the rules verdict stood."""
    groups = {name: summarise(totals[name], with_rates) for name in ("model_answered", "rules_fallback", "all")}
    return {
        "groups": groups,
        "comparison_on_model_answered": {
            "cases": groups["model_answered"]["cases"],
            "rules": summarise(totals["rules_on_answered"], with_rates),
            "rules+model": groups["model_answered"],
        },
    }


def assess(cases, show_dev_details, list_false_alarms, use_model):
    if (HERE.parents[1] / ".env").exists():
        raise SystemExit("Use a credential-free checkout. Backend imports auto-load a project .env.")
    attempted_network = []

    def prohibit_network(event, _arguments):
        if event in {"socket.connect", "socket.getaddrinfo", "socket.gethostbyname", "socket.sendto"}:
            attempted_network.append(event)
            raise RuntimeError("Network disabled for offline evaluation")

    if not use_model:
        sys.addaudithook(prohibit_network)
    else:
        install_opener(build_opener(RejectRedirects()))
    from backend.schemas import AnalysisRequest
    from backend.store import SCHEMA
    from backend.verdict import analyze

    def check(case, db, allow_model):
        language = case["language"] if case["language"] in {"en", "de", "fr", "it"} else "en"
        request = AnalysisRequest(
            channel=case["channel"], text=case["text"], response_language=language,
            allow_external_model=allow_model, allow_domain_lookup=False,
        )
        return analyze(request, db)

    totals = {name: defaultdict(Counter)
              for name in ("all", "model_answered", "rules_fallback", "rules_on_answered")}
    errors = Counter()
    model_statuses = Counter()
    elapsed = []
    dev_failures = []
    false_alarms = []
    start = time.perf_counter()
    with sqlite3.connect(":memory:") as db:
        db.row_factory = sqlite3.Row
        db.executescript(SCHEMA)
        for case in cases:
            case_start = time.perf_counter()
            label = case["label"]
            try:
                try:
                    result, normalized = check(case, db, use_model)
                finally:
                    elapsed.append((time.perf_counter() - case_start) * 1000)
                if not use_model and result.model_status != "not_run":
                    raise RuntimeError("Unexpected model status in offline evaluation")
                answered = result.model_status == "success"
                rules = check(case, db, False)[0] if answered else result
                model_statuses[result.model_status] += 1
                totals["all"][label][result.verdict] += 1
                totals["model_answered" if answered else "rules_fallback"][label][result.verdict] += 1
                if answered:
                    totals["rules_on_answered"][label][rules.verdict] += 1
                if list_false_alarms and label == "legit" and result.verdict == "suspicious":
                    false_alarms.append(case["id"])
                if show_dev_details and ((label == "scam" and result.verdict != "suspicious")
                                         or (label == "legit" and result.verdict != "no_indicators_detected")):
                    dev_failures.append({"id": case["id"], "label": label, "language": case["language"],
                                         "verdict": result.verdict, "signals": sorted(normalized.signals)})
            except Exception as exc:
                totals["all"][label]["errors"] += 1
                errors[type(exc).__name__] += 1
                if show_dev_details:
                    dev_failures.append({"id": case["id"], "label": label, "language": case["language"],
                                         "verdict": "error", "signals": []})
    if attempted_network:
        raise SystemExit(f"Blocked {len(attempted_network)} network attempts. Results discarded.")
    return {
        "cases": len(cases),
        "exception_types": dict(errors),
        "model_statuses": dict(model_statuses),
        "wall_seconds": round(time.perf_counter() - start, 3),
        "median_ms": round(statistics.median(elapsed), 3),
        "p95_ms": round(sorted(elapsed)[math.ceil(len(elapsed) * 0.95) - 1], 3),
        **({"dev_failures": dev_failures} if show_dev_details else {}),
        **({"false_alarm_ids": false_alarms} if list_false_alarms else {}),
    }, totals


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--split", choices=("dev", "test", "variants", "advisories"))
    mode.add_argument("--uci", type=Path, metavar="APPROVED_ZIP")
    mode.add_argument("--stress", action="store_true")
    parser.add_argument("--sample", type=int, help="Fixed-seed sample from a scale dataset")
    parser.add_argument("--details", action="store_true", help="IDs and signals for dev failures only")
    parser.add_argument("--final-audit", action="store_true", help="Test false-alarm IDs for the final paired run")
    parser.add_argument("--model", action="store_true", help="Opt in to model calls on authored synthetic cases")
    parser.add_argument("--provider-origin", help="Independently confirmed HTTPS service origin for --model")
    args = parser.parse_args()
    if args.details and args.split != "dev":
        parser.error("--details is only available for dev")
    if args.final_audit and args.split != "test":
        parser.error("--final-audit is only available for test")
    if args.sample is not None and args.split:
        parser.error("--sample is only available for scale datasets")
    if args.model:
        if args.split not in {"dev", "test"} and not (args.stress and args.sample and 1 <= args.sample <= 500):
            parser.error("--model accepts dev, test, or a stress sample of at most 500 synthetic cases")
        if not all(os.getenv(key) for key in ("PUBLICAI_API_KEY", "APERTUS_BASE_URL", "APERTUS_MODEL")):
            parser.error("Set the hosted model configuration in this process before enabling model calls")
        endpoint = urlsplit(os.environ["APERTUS_BASE_URL"])
        if not endpoint.hostname or not (endpoint.scheme == "https" or
                                          (endpoint.scheme == "http" and endpoint.hostname in {"localhost", "127.0.0.1"})):
            parser.error("Use an HTTPS provider or a local loopback fixture")
        if endpoint.username is not None or endpoint.query or endpoint.fragment:
            parser.error("Provider URL cannot include account syntax, a query, or a fragment")
        if args.provider_origin != f"{endpoint.scheme}://{endpoint.netloc}":
            parser.error("Supply --provider-origin matching the independently confirmed configured service")
    elif args.provider_origin:
        parser.error("--provider-origin requires --model")

    metadata = {}
    if args.split:
        cases, digest = load_cases(HERE / f"{args.split}.jsonl")
        cohort = args.split
        metadata["sha256"] = digest
    elif args.uci:
        cases, metadata["source_label_counts_before_dedupe"] = load_uci(args.uci)
        cohort = "uci_english_sms"
    else:
        cases, metadata["template_families"] = stress_cases()
        cohort = "generated_parser_workload"
    if args.sample is not None:
        if not 1 <= args.sample <= len(cases):
            parser.error("Sample size is outside the dataset")
        metadata.update(seed=SEED, parent_rows=len(cases))
        cases = random.Random(SEED).sample(sorted(cases, key=lambda c: c["id"]), args.sample)
    if not cases:
        parser.error("Dataset is empty")
    result, totals = assess(cases, args.details, args.final_audit, args.model)
    # Variants are linked to dev bases. Workload trials and source spam are not phishing examples.
    with_rates = args.split != "variants"
    report = model_report(totals, with_rates) if args.model else summarise(totals["all"], with_rates)
    print(json.dumps({"cohort": cohort, "mode": "rules+model" if args.model else "rules",
                      **metadata, **result, **report}, indent=2))
    return int(bool(result["exception_types"]))


if __name__ == "__main__":
    raise SystemExit(main())
