"""Builds the evidence list and applies the verdict policy. Rules decide; the model can only add caution."""
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

from . import lookup, model, staff
from .campaigns import alert_title, describe, match_alerts, published_schemes
from .i18n import TEXT, t, translated
from .intel import watches as intel_watches
from .normalize import REQUEST_SIGNALS, Normalized, is_official, normalize
from .schemas import AnalysisRequest, AnalysisResponse, Evidence, Indicator, MatchedAlert, Step

LINK_SIGNALS = {"ip_address_link", "userinfo_in_link", "punycode_host", "non_ascii_host",
                "brand_name_in_unofficial_domain", "brand_link_mismatch", "shortened_link", "reply_to_mismatch",
                "recently_registered_domain", "lookalike_domain", "brand_sender_mismatch", "domain_not_found",
                "delivery_fee_link"}
MAX_LOOKUPS = 4  # addresses checked per message; more are reported as unchecked
PRESSURE_SIGNALS = {"urgency_or_threat", "secrecy_request", "reward_lure", "new_number_claim"}


def rule_verdict(n: Normalized, found: list[str], shared_indicator_alert: bool, similar_alert: bool) -> str:
    signals = set(found)
    request = bool(signals & set(REQUEST_SIGNALS))
    if signals & {"listed_malicious_domain", "staff_listed"} or shared_indicator_alert or (request and signals & (LINK_SIGNALS | PRESSURE_SIGNALS)):
        return "suspicious"
    unofficial_link = any(i.startswith("domain:") for i in n.indicators)
    if similar_alert or signals or unofficial_link or len(n.tokens) < 3 or not n.language_supported:
        return "uncertain"
    return "no_indicators_detected"


def escalation_ids(n: Normalized, signals: list[str], evidence: list[Evidence]) -> set[str]:
    """Rule evidence that lets the model raise a verdict to "suspicious".

    A request with no unverified address, number or account, no disguised link and no pressure is what
    ordinary invoices, security notices and friends send, so there the model may only keep "uncertain".
    """
    if not (n.indicators or set(signals) & (LINK_SIGNALS | PRESSURE_SIGNALS | {"remote_access_request"})):
        return set()
    return {e.id for e in evidence if e.source == "local_rule"}


def apply_model(verdict: str, result: dict, rule_ids: set[str], official_only: bool = False) -> str:
    """The model may raise the verdict one step, and to "suspicious" only when it cites a rule signal.

    When every link is on the official list, only a "suspicious" opinion moves "no indicators": doubt about
    who sent such a message would otherwise leave every genuine notice undecided.
    """
    doubts = {"suspicious"} if official_only else {"suspicious", "uncertain"}
    if verdict == "no_indicators_detected" and result["verdict"] in doubts:
        return "uncertain"
    if verdict == "uncertain" and result["verdict"] == "suspicious" and rule_ids & set(result["ids"]):
        return "suspicious"
    return verdict


def next_action(verdict: str, signals: set[str], language: str = "en") -> str:
    key = {"suspicious": "act_suspicious", "uncertain": "act_uncertain"}.get(verdict, "act_none")
    return TEXT[language]["act_remote" if "remote_access_request" in signals else key]


def shareable(n: Normalized, language: str) -> list[Indicator]:
    """What a report would store, shown to the member before they consent."""
    items = []
    for indicator in n.indicators:
        kind, value = indicator.split(":", 1)
        items.append(Indicator(type=kind, value=t(language, f"share.{kind}", value=value)))
    requests = [t(language, f"request.{s}") for s in n.signals if s in REQUEST_SIGNALS]
    if requests:
        items.append(Indicator(type="pattern", value=t(language, "share.requests", value=", ".join(requests))))
    if n.tokens:
        items.append(Indicator(type="pattern", value=t(language, "share.words")))
    return list({i.value: i for i in items}.values())


def analyze(request: AnalysisRequest, db) -> tuple[AnalysisResponse, Normalized]:
    started = mark = time.perf_counter()
    language = request.response_language
    if language == "auto" or not translated(language):
        language = "en"
    evidence: list[Evidence] = []
    english: dict[str, str] = {}  # the model reads English evidence whatever language the member reads
    steps: list[Step] = []

    def step(name, status="done"):
        nonlocal mark
        previous, mark = mark, time.perf_counter()
        steps.append(Step(id=name, label=t(language, f"step.{name}"), status=status,
                          ms=round((mark - previous) * 1000)))

    def add(type_, status, key, source, limitations=(), checked_at=None, **values):
        item = Evidence(id=f"ev-{len(evidence) + 1}", type=type_, label=t(language, f"label.{type_}"), status=status,
                        description=t(language, f"desc.{key}", **values), source=source,
                        limitations=list(limitations), checked_at=checked_at)
        english[item.id] = t("en", f"desc.{key}", **values)
        evidence.append(item)

    n = normalize(request.channel, request.text)
    for host in dict.fromkeys(u.host for u in n.urls):
        add("url_observed", "observed", "url_observed", "text_parser",
            ["Link was not opened", "Domain ownership not verified"], host=host)
    for domain in dict.fromkeys(u.domain for u in n.urls if is_official(u.domain)):
        add("official_domain", "checked", "official_domain", "text_parser",
            ["This does not show who sent the message"], domain=domain)
    for signal in n.signals:
        add(signal, "observed", signal, "local_rule", ["Pattern rule on the submitted text only"])
    if n.urls and not request.allow_domain_lookup:
        add("url_reputation", "not_checked", "url_reputation", "none", ["Needs your permission to check the address"])
    step("read")

    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    signals = list(n.signals)
    domains = [i.split(":", 1)[1] for i in n.indicators if i.startswith("domain:")]
    listed: list[str] = []  # reasons from block lists, shown first
    if request.allow_domain_lookup and domains:
        outcomes = []

        def finding(signal, domain, **values):
            """What a lookup established counts like any other rule signal, and the model may cite it."""
            signals.append(signal)
            add(signal, "observed", signal, "local_rule", ["Based on the lookup above"], now, domain=domain, **values)

        checked = domains[:MAX_LOOKUPS]
        with ThreadPoolExecutor(2 * len(checked)) as pool:  # together, so slow directories do not add up
            listings = [pool.submit(lookup.blocklist, d) for d in checked]
            ages = [pool.submit(lookup.domain_age, d) for d in checked]
        for domain, listing_job, age_job in zip(checked, listings, ages):
            listing, found = listing_job.result()
            age, days, _ = age_job.result()
            outcomes += [listing, age]
            # An address that does not exist has no registration to report.
            if found != "gone" or age == "checked":
                add("domain_age", age, f"domain_{age}", "rdap", ["Registration age alone does not show intent"],
                    now, domain=domain, days=days)
            add("url_blocklist", listing, f"dns_{found}", "dns",
                ["Not being listed does not mean an address is harmless"], now, domain=domain)
            if found == "listed":
                signals.append("listed_malicious_domain")
                listed.append(evidence[-1].description)
            elif found == "gone" and "." in domain and not domain.rsplit(".", 1)[1].isdigit():
                finding("domain_not_found", domain)
            if days is not None and days < lookup.YOUNG_DAYS:
                finding("recently_registered_domain", domain, days=days)
        step("domain", "done" if "checked" in outcomes else "failed")

    for indicator in staff.listed(db, n.indicators):
        signals.append("staff_listed")
        add("staff_listed", "checked", "staff_listed", "approved_alerts",
            ["Added by an analyst from member reports; not proof about this sender"], now,
            what=describe(indicator, language))
        english[evidence[-1].id] = t("en", "desc.staff_listed", what=describe(indicator, "en"))
        listed.append(evidence[-1].description)

    matches = match_alerts(db, n.indicators, n.tokens, n.signals, language)
    # Warnings published from agency trends are matched by their watch words.
    matches += intel_watches.alert_matches(db, n, language, {m["alert_id"] for m in matches})
    for match in matches:
        add("approved_alert_match", "checked", "alert_match", "approved_alerts",
            ["A match is not proof that this is the same sender"], now, title=match["title"], reason=match["reason"])
        english[evidence[-1].id] = t("en", "desc.alert_match", title=match["title_en"], reason=match["reason_en"])
    if not matches:
        add("approved_alert_lookup", "checked", "alert_none", "approved_alerts",
            ["Only warnings approved so far are searched"], now,
            count=db.execute("SELECT COUNT(*) FROM alerts").fetchone()[0])
    step("alerts")

    verdict = rule_verdict(n, signals, any(m["shared_indicator"] for m in matches), bool(matches))

    rules_only = verdict
    status, explanation, proposed = "not_run", None, None
    if request.allow_external_model and model.configured():
        rule_ids = escalation_ids(n, signals, evidence)
        payload = {"channel": request.channel, "redacted_text": n.redacted[:4000],
                   "evidence": [{"id": e.id, "status": e.status, "description": english[e.id]} for e in evidence]}
        status, result = model.assess(payload, {e.id for e in evidence}, language)
        if result:
            explanation, proposed = result["rationale"], result["verdict"]
            official_only = bool(n.urls) and all(is_official(u.domain) for u in n.urls)
            verdict = apply_model(verdict, result, rule_ids, official_only)
        key = ("model_ok" if explanation else "model_withheld") if result else "model_failed"
        add("model_interpretation", {"success": "checked", "timed_out": "timed_out"}.get(status, "failed"), key,
            "apertus", ["Model interpretation is not independent verification"], now)
        step("model", "done" if result else "failed")
    else:
        key = "model_no_key" if request.allow_external_model else "model_no_consent"
        add("model_interpretation", "not_checked", key, "apertus")
        step("model", "skipped")

    # A scheme can return in another language with a new address. A model-only resemblance is advisory.
    requested = set(signals) & set(REQUEST_SIGNALS)
    if request.allow_external_model and model.configured() and not matches and requested and n.indicators:
        schemes = published_schemes(db)
        if schemes:
            found = model.match_scheme(n.redacted, schemes)
            if found:
                title = alert_title(db, found, language)
                add("approved_alert_similar", "checked", "alert_scheme", "apertus",
                    ["A resemblance judged by the model, not a shared address or proof"], now, title=title)
                matches = [{"alert_id": found, "title": title, "reason": t(language, "match.scheme"),
                            "possible": True}]
                if verdict == "no_indicators_detected":
                    verdict = "uncertain"
            step("scheme")

    ocr = request.screenshot_ocr
    if ocr:
        if ocr.status != "read":
            add("screenshot_ocr", "failed", "ocr_unread", "ocr")
        elif ocr.edited_by_member or ocr.confidence is None:
            add("screenshot_ocr", "checked", "ocr_edited", "ocr")
        else:
            add("screenshot_ocr", "checked", "ocr_read", "ocr", confidence=round(ocr.confidence))
    if n.redactions:
        add("privacy", "checked", "privacy", "privacy",
            items=", ".join(t(language, f"redaction.{r}") for r in n.redactions))

    reasons = [e.description for e in evidence
               if e.type.startswith("approved_alert_") and e.type != "approved_alert_lookup" or e.source == "local_rule"]
    reasons = listed + reasons
    if not n.language_supported:
        reasons.append(t(language, "reason.language"))
    if len(n.tokens) < 3:
        reasons.append(t(language, "reason.little_text"))
    if not reasons:
        if domains or verdict == "no_indicators_detected":
            reasons.append(t(language, "reason.link" if domains else "reason.none"))
    if explanation:
        if proposed == "suspicious" and verdict != "suspicious":
            reasons.append(t(language, "reason.model_unconfirmed"))
        reasons.append("Apertus: " + explanation)
    elif verdict != rules_only:
        reasons.append(t(language, "reason.model_caution"))

    unverified = [t(language, "limit.sender"), t(language, "limit.website")]
    if not n.language_supported:
        unverified.append(t(language, "limit.language"))
    if ocr:
        unverified.append(t(language, "limit.screenshot"))
    unverified += [t(language, f"limit.{w}") for w in n.warnings]
    if request.allow_domain_lookup and len(domains) > MAX_LOOKUPS:
        unverified.append(t(language, "limit.more_domains", count=MAX_LOOKUPS))
    step("verdict")

    return AnalysisResponse(
        analysis_id=uuid.uuid4().hex, verdict=verdict, summary=TEXT[language][verdict], reasons=reasons,
        next_action=next_action(verdict, set(signals), language),
        tip=t(language, "tip.report") if verdict == "suspicious" else None,
        evidence=evidence, unverified=unverified, model_status=status, model_explanation=explanation,
        redacted_text=n.redacted, redaction_summary=n.redactions,
        report_eligible=bool(n.indicators) or len(n.tokens) >= 6, shareable_indicators=shareable(n, language),
        matched_approved_alert_ids=[m["alert_id"] for m in matches],
        matched_alerts=[MatchedAlert(id=m["alert_id"], title=m["title"], reasons=[m["reason"]],
                                     possible=m.get("possible", False)) for m in matches],
        steps=steps, display_language=language, elapsed_ms=round((time.perf_counter() - started) * 1000),
    ), n
