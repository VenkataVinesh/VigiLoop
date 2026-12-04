"""Compare rules only, models alone, and rules plus model on the synthetic labelled set.

    .venv\\Scripts\\python -X utf8 -m eval.benchmark                      rules only
    .venv\\Scripts\\python -X utf8 -m eval.benchmark MODEL [MODEL ...]    also calls those models

Each model gets the same redacted payload and prompt. Raw replies are saved to eval/results/.
"""
import json
import os
import re
import statistics
import sys
import tempfile
import time
import urllib.error
from pathlib import Path

os.environ["VIGILOOP_DB"] = os.path.join(tempfile.mkdtemp(), "eval.db")

from backend import config, model, store  # noqa: E402
from backend.schemas import AnalysisRequest  # noqa: E402
from backend.verdict import analyze, apply_model, escalation_ids  # noqa: E402
from eval.cases import CASES  # noqa: E402

RESULTS = Path(__file__).parent / "results"
VERDICTS = ("suspicious", "uncertain", "no_indicators_detected")
MAX_TOKENS = 2000  # generous so models that reason before answering are not cut off


def prepare():
    """Run the real pipeline once per case, capturing what would be sent to a model."""
    captured = {}
    original, configured = model.assess, model.configured

    def record(payload, evidence_ids, language="en"):
        captured["payload"], captured["ids"] = payload, evidence_ids
        return "not_run", None

    model.assess, model.configured = record, lambda: True
    try:
        with store.connect() as db:
            prepared = []
            for case in CASES:
                request = AnalysisRequest(channel=case["channel"], text=case["text"], allow_external_model=True)
                response, n = analyze(request, db)
                prepared.append({**case, "rules": response.verdict, "payload": captured["payload"],
                                 "ids": sorted(captured["ids"]),
                                 "rule_ids": sorted(escalation_ids(n, n.signals, response.evidence))})
    finally:
        model.assess, model.configured = original, configured
    return prepared


def loose_verdict(content):
    """The verdict a reply states, even if the reply fails our stricter validator."""
    found = re.findall(r'"proposed_verdict"\s*:\s*"([a-z_]+)"', content or "")
    return found[-1] if found and found[-1] in VERDICTS else None


def ask(case):
    for attempt in range(4):
        started = time.perf_counter()
        try:
            content = model._call(case["payload"], max_tokens=MAX_TOKENS)
            return {"content": content, "seconds": time.perf_counter() - started, "error": None}
        except urllib.error.HTTPError as error:
            if error.code == 429 and attempt < 3:
                time.sleep(10 * (attempt + 1))
                continue
            return {"content": None, "seconds": None, "error": f"HTTP {error.code}"}
        except Exception as error:
            return {"content": None, "seconds": None, "error": type(error).__name__}


def score(prepared, verdicts):
    """verdicts: one verdict or None (no answer) per case."""
    count = {label: {v: 0 for v in (*VERDICTS, None)} for label in ("scam", "legit")}
    for case, verdict in zip(prepared, verdicts):
        count[case["label"]][verdict] += 1
    scam, legit = count["scam"], count["legit"]
    flagged = scam["suspicious"] + legit["suspicious"]
    precision = scam["suspicious"] / flagged if flagged else 0.0
    recall = scam["suspicious"] / sum(scam.values())
    return {
        "scam_suspicious": scam["suspicious"], "scam_uncertain": scam["uncertain"],
        "scam_missed": scam["no_indicators_detected"], "scam_no_answer": scam[None],
        "legit_clear": legit["no_indicators_detected"], "legit_uncertain": legit["uncertain"],
        "legit_false_alarm": legit["suspicious"], "legit_no_answer": legit[None],
        "precision": round(precision, 2), "recall": round(recall, 2),
        "f1": round(2 * precision * recall / (precision + recall), 2) if precision + recall else 0.0,
    }


def percentile(values, share):
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, int(round(share * (len(ordered) - 1))))]


def run_model(prepared, name):
    os.environ["APERTUS_MODEL"] = name
    os.environ["APERTUS_TIMEOUT_SECONDS"] = "60"
    replies = [ask(case) for case in prepared]
    alone, strict, hybrid, valid = [], [], [], 0
    for case, reply in zip(prepared, replies):
        result = model.validate(reply["content"], set(case["ids"]))
        valid += bool(result)
        alone.append(loose_verdict(reply["content"]))
        strict.append(result["verdict"] if result else None)
        hybrid.append(apply_model(case["rules"], result, set(case["rule_ids"])) if result else case["rules"])
    seconds = [r["seconds"] for r in replies if r["seconds"] is not None]
    errors = [r["error"] for r in replies if r["error"]]
    return {
        "model": name, "cases": len(prepared), "answered": len(seconds), "usable": valid,
        "errors": {e: errors.count(e) for e in set(errors)},
        "median_s": round(statistics.median(seconds), 2) if seconds else None,
        "p95_s": round(percentile(seconds, 0.95), 2) if seconds else None,
        "model_alone": score(prepared, alone), "model_alone_validated": score(prepared, strict),
        "rules_plus_model": score(prepared, hybrid),
        "replies": [{"id": c["id"], **r} for c, r in zip(prepared, replies)],
    }


def main():
    prepared = prepare()
    rules = score(prepared, [c["rules"] for c in prepared])
    print("rules only", json.dumps(rules))
    RESULTS.mkdir(exist_ok=True)
    (RESULTS / "rules.json").write_text(json.dumps(
        {"score": rules, "verdicts": {c["id"]: c["rules"] for c in prepared}}, indent=1), encoding="utf-8")
    names = sys.argv[1:]
    if names and not config.get("PUBLICAI_API_KEY"):
        raise SystemExit("No model key configured")
    for name in names:
        result = run_model(prepared, name)
        stamp = time.strftime("%Y-%m-%dT%H:%M:%S%z")
        path = RESULTS / (re.sub(r"[^A-Za-z0-9.-]+", "_", name) + ".json")
        path.write_text(json.dumps({"run_at": stamp, **result}, indent=1, ensure_ascii=False), encoding="utf-8")
        print(name, json.dumps({k: v for k, v in result.items() if k not in ("replies", "model")}), flush=True)


if __name__ == "__main__":
    main()
