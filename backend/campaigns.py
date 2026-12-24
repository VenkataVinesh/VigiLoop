"""Groups consented reports into explainable candidates; only a human decision creates an alert."""
import hashlib
import json
import uuid
from datetime import datetime, timedelta, timezone

from .i18n import t
from .normalize import REQUEST_SIGNALS

MIN_REPORTS = 3
SIMILARITY = 0.5  # proposed threshold, not validated on real data
MIN_TOKENS = 6
CHANNEL_NAMES = {"sms": "SMS", "email": "email", "whatsapp_paste": "WhatsApp", "url": "shared link",
                 "call_description": "phone call", "screenshot": "screenshot"}
EXPOSURE_POINTS = 10  # proposed weighting of the rehearsal against report count, not validated
ADVICE = "Do not click links, pay or share codes. Check with the organisation through a channel you look up yourself."


class Conflict(Exception):
    pass


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def similarity(a: list[str], b: list[str]) -> float:
    x, y = set(a), set(b)
    if min(len(x), len(y)) < MIN_TOKENS:
        return 0.0
    return len(x & y) / len(x | y)


def describe(indicator: str, language: str = "en") -> str:
    """Member-facing name of an indicator. Phone numbers and accounts are never shown."""
    kind, value = indicator.split(":", 1)
    return t(language, f"what.{kind}", value=value)


def _label(indicator: str) -> str:
    kind, value = indicator.split(":", 1)
    names = {"phone": "phone number (fingerprint)", "iban": "bank account (fingerprint)"}
    return names.get(kind, f"domain {value}")


def public_indicator(indicator: str) -> dict:
    kind, value = indicator.split(":", 1)
    return {"type": kind, "value": value if kind == "domain" else _label(indicator)}


def link_reason(a: dict, b: dict) -> str | None:
    shared = sorted(set(a["indicators"]) & set(b["indicators"]))
    if shared:
        return "Shared " + ", ".join(_label(i) for i in shared)
    if similarity(a["tokens"], b["tokens"]) >= SIMILARITY and set(a["requests"]) & set(b["requests"]):
        return "Similar wording with the same kind of request"
    return None


def _report(row) -> dict:
    return {**dict(row), **{k: json.loads(row[k]) for k in ("indicators", "tokens", "requests")}}


def add_report(db, indicators: list[str], tokens: list[str], signals: list[str], channel: str = "sms",
               consent_text_version: str | None = None) -> tuple[str, str, str | None]:
    """Returns (report_id, "accepted" or "duplicate", candidate campaign id or None)."""
    key = hashlib.sha256(json.dumps([sorted(indicators), sorted(tokens)]).encode()).hexdigest()
    db.execute("BEGIN IMMEDIATE")
    existing = db.execute("SELECT id, campaign_id FROM reports WHERE dedupe_key=?", (key,)).fetchone()
    if existing:
        return existing["id"], "duplicate", existing["campaign_id"]
    report_id = "rep-" + uuid.uuid4().hex[:12]
    requests = [s for s in signals if s in REQUEST_SIGNALS]
    db.execute("INSERT INTO reports(id, dedupe_key, indicators, tokens, requests, created_at, channel, "
               "consent_text_version) VALUES(?,?,?,?,?,?,?,?)",
               (report_id, key, json.dumps(indicators), json.dumps(tokens), json.dumps(requests), _now(), channel,
                consent_text_version))
    return report_id, "accepted", _group(db, report_id)


def _group(db, new_id: str) -> str | None:
    reports = {r["id"]: _report(r) for r in db.execute("SELECT * FROM reports")}
    component, queue, reasons = {new_id}, [new_id], set()
    while queue:
        current = reports[queue.pop()]
        for other_id, other in reports.items():
            reason = link_reason(current, other) if other_id != current["id"] else None
            if reason:
                reasons.add(reason)
                if other_id not in component:
                    component.add(other_id)
                    queue.append(other_id)
    known = sorted({reports[i]["campaign_id"] for i in component if reports[i]["campaign_id"]})
    if known:
        campaign_id = _join(db, new_id, reports, known, reasons)
        members = {new_id} | {i for i in component if not reports[i]["campaign_id"]}
    elif len(component) >= MIN_REPORTS:
        campaign_id, members = "cmp-" + uuid.uuid4().hex[:12], component
        db.execute("INSERT INTO campaigns VALUES(?,?,?,?,?)",
                   (campaign_id, "candidate", json.dumps(sorted(reasons)), _now(), _now()))
    else:
        return None
    db.executemany("UPDATE reports SET campaign_id=? WHERE id=?", [(campaign_id, i) for i in members])
    return campaign_id


def _join(db, new_id: str, reports: dict, known: list[str], reasons: set[str]) -> str:
    """Picks the campaign a new report joins, merging the candidates it links independently first.

    A campaign with an analyst decision, including a hold, is never merged; the link is noted in the reasons.
    """
    marks = ",".join("?" * len(known))
    rows = {r["id"]: r for r in db.execute(f"SELECT * FROM campaigns WHERE id IN ({marks}) ORDER BY rowid", known)}
    noted = {i: set(json.loads(r["reasons"])) for i, r in rows.items()}
    candidates = [i for i, r in rows.items() if r["status"] == "candidate"]
    decided = [r for r in reports.values() if r["campaign_id"] in rows and r["campaign_id"] not in candidates]

    def independent(report: dict) -> bool:
        return report["campaign_id"] in (None, *candidates) and not any(link_reason(report, d) for d in decided)

    # Only a chain that stays clear of decided campaigns and their look-alikes can merge candidates.
    chain, queue = {new_id}, [new_id]
    while queue:
        current = reports[queue.pop()]
        for other_id, other in reports.items():
            if other_id not in chain and link_reason(current, other) and independent(other):
                chain.add(other_id)
                queue.append(other_id)
    merging = [c for c in candidates if any(reports[i]["campaign_id"] == c for i in chain)]
    for absorbed in merging[1:]:
        db.execute("UPDATE reports SET campaign_id=? WHERE campaign_id=?", (merging[0], absorbed))
        db.execute("DELETE FROM campaigns WHERE id=?", (absorbed,))
        db.execute("DELETE FROM rehearsals WHERE campaign_id=?", (absorbed,))
        noted[merging[0]] |= noted[absorbed] | {f"Includes merged campaign {absorbed}"}
        candidates.remove(absorbed)
        del rows[absorbed]
        for report in reports.values():
            if report["campaign_id"] == absorbed:
                report["campaign_id"] = merging[0]

    def linked(campaign_id: str) -> list[dict]:
        return [r for r in reports.values()
                if r["campaign_id"] == campaign_id and link_reason(reports[new_id], r)]

    def fit(campaign_id: str) -> tuple[bool, float, bool]:
        size = sum(r["campaign_id"] == campaign_id for r in reports.values())
        undecided = campaign_id in candidates
        # Comes first: the link to an undecided campaign does not rest only on reports that also match a decided one.
        own_link = undecided and any(map(independent, linked(campaign_id)))
        return own_link, len(linked(campaign_id)) / size, undecided

    target = max(rows, key=fit)
    flagged = max(candidates, key=fit) if candidates else target
    noted[target] |= reasons
    noted[flagged] |= {f"Also linked to campaign {i}, kept separate because it was already {r['status']}"
                       for i, r in rows.items() if i != flagged and r["status"] != "candidate"}
    noted[flagged] |= {f"Also linked to campaign {i}, not merged because the link runs through a decided campaign"
                       for i in candidates if i != flagged and linked(i)}
    for campaign_id in {target, flagged}:
        db.execute("UPDATE campaigns SET reasons=? WHERE id=?", (json.dumps(sorted(noted[campaign_id])), campaign_id))
    db.execute("UPDATE campaigns SET last_seen=? WHERE id=?", (_now(), target))
    return target


def _members(db, campaign_id: str) -> list[dict]:
    return [_report(r) for r in db.execute("SELECT * FROM reports WHERE campaign_id=?", (campaign_id,)).fetchall()]


def _common_indicators(members: list[dict]) -> list[str]:
    # An indicator must appear in two reports before it can reach a warning.
    counts: dict[str, int] = {}
    for member in members:
        for indicator in set(member["indicators"]):
            counts[indicator] = counts.get(indicator, 0) + 1
    return sorted(i for i, c in counts.items() if c >= 2)


def _template(indicators: list[str]) -> dict:
    domains = [i.split(":", 1)[1] for i in indicators if i.startswith("domain:")]
    title = ("Warning: messages linking to " + ", ".join(domains) if domains
             else "Warning: a wave of similar scam messages")
    return {"title": title[:120], "advice": ADVICE}


def save_rehearsal(db, campaign_id: str, result: dict) -> None:
    """Only the counts of the latest rehearsal are kept, for ordering the staff queue."""
    db.execute("INSERT OR REPLACE INTO rehearsals VALUES(?,?,?,?,?)",
               (campaign_id, result["at_risk"], result["still_at_risk"], result["answered"], _now()))


def priority(db, campaign_id: str, report_count: int) -> dict:
    """One point per report, plus up to ten for the share of synthetic members at risk in the rehearsal."""
    row = db.execute("SELECT * FROM rehearsals WHERE campaign_id=?", (campaign_id,)).fetchone()
    points = round(EXPOSURE_POINTS * row["at_risk"] / row["answered"]) if row and row["answered"] else 0
    return {"score": report_count + points, "report_points": report_count, "rehearsal_points": points,
            "at_risk": row["at_risk"] if row else None, "answered": row["answered"] if row else None}


def list_campaigns(db, status: str | None = None) -> list[dict]:
    rows = db.execute("SELECT * FROM campaigns WHERE ?1 IS NULL OR status=?1 ORDER BY last_seen DESC",
                      (status,)).fetchall()
    day_ago = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat(timespec="seconds")
    result = []
    for row in rows:
        members = _members(db, row["id"])
        common = _common_indicators(members)
        domains = [i.split(":", 1)[1] for i in common if i.startswith("domain:")]
        result.append({"id": row["id"], "status": row["status"], "report_count": len(members),
                       "recent_reports": sum(m["created_at"] >= day_ago for m in members),
                       "title": "Messages linking to " + ", ".join(domains) if domains else "Similar scam messages",
                       "indicators": [_label(i) for i in common],
                       "shared_indicators": [public_indicator(i) for i in common],
                       "reasons": json.loads(row["reasons"]),
                       "channels": sorted({m["channel"] for m in members}),
                       "draft_alert": _template(common),
                       "created_at": row["created_at"], "first_seen": min(m["created_at"] for m in members),
                       "last_seen": row["last_seen"], "priority": priority(db, row["id"], len(members))})
    # Open work first, highest score on top; equal scores keep the most recently seen first.
    result.sort(key=lambda c: (c["status"] not in ("candidate", "held"), -c["priority"]["score"]))
    return result


def unclustered_count(db) -> int:
    return db.execute("SELECT COUNT(*) FROM reports WHERE campaign_id IS NULL").fetchone()[0]


def draft_facts(db, campaign_id: str) -> tuple[dict, dict]:
    """(what the model may see, fallback wording). No message words, numbers or account fingerprints."""
    if not db.execute("SELECT 1 FROM campaigns WHERE id=?", (campaign_id,)).fetchone():
        raise KeyError(campaign_id)
    members = _members(db, campaign_id)
    common = _common_indicators(members)
    facts = {"web_addresses": [i.split(":", 1)[1] for i in common if i.startswith("domain:")],
             "also_shared": sorted({i.split(":", 1)[0] for i in common if not i.startswith("domain:")}),
             "kinds_of_request": sorted({r.replace("_", " ") for m in members for r in m["requests"]}),
             "channels": sorted({CHANNEL_NAMES.get(m["channel"], m["channel"]) for m in members})}
    return facts, _template(common)


def published_overlap(db, campaign_id: str) -> list[str]:
    """Titles of approved warnings that already name an address, number or account seen in this campaign."""
    seen = set(_common_indicators(_members(db, campaign_id)))
    return [row["title"] for row in db.execute("SELECT * FROM alerts WHERE campaign_id<>?", (campaign_id,))
            if seen & set(json.loads(row["indicators"]))]


def decide(db, campaign_id: str, decision: str, reason: str, alert: dict | None = None) -> dict:
    db.execute("BEGIN IMMEDIATE")
    row = db.execute("SELECT status FROM campaigns WHERE id=?", (campaign_id,)).fetchone()
    if not row:
        raise KeyError(campaign_id)
    if row["status"] in ("approved", "rejected"):
        raise Conflict(f"Campaign is already {row['status']}")
    status = {"approve": "approved", "reject": "rejected", "hold": "held"}[decision]
    db.execute("UPDATE campaigns SET status=? WHERE id=?", (status, campaign_id))
    db.execute("INSERT INTO decisions VALUES(?,?,?,?)", (campaign_id, decision, reason, _now()))
    alert_id = None
    if status == "approved":
        members = _members(db, campaign_id)
        indicators = _common_indicators(members)
        text = alert or _template(indicators)
        patterns = [{"tokens": m["tokens"], "requests": m["requests"]} for m in members if m["requests"]]
        alert_id = "alt-" + uuid.uuid4().hex[:12]
        db.execute("INSERT INTO alerts(id, campaign_id, title, advice, indicators, patterns, approved_at) "
                   "VALUES(?,?,?,?,?,?,?)",
                   (alert_id, campaign_id, text["title"], text["advice"], json.dumps(indicators),
                    json.dumps(patterns), _now()))
    return {"id": campaign_id, "status": status, "alert_id": alert_id}


def save_translations(db, alert_id: str, translations: dict) -> None:
    db.execute("UPDATE alerts SET translations=? WHERE id=?", (json.dumps(translations, ensure_ascii=False), alert_id))


def _localised(row, language: str) -> dict:
    found = json.loads(row["translations"]).get(language)
    return {"title": found["title"] if found else row["title"], "advice": found["advice"] if found else row["advice"],
            "language": language if found else "en", "machine_translated": bool(found)}


def _source(db, origin: str) -> dict | None:
    row = db.execute("SELECT source, url FROM trends WHERE id=?", (origin,)).fetchone()
    return {"name": row["source"], "url": row["url"]} if row else None


def list_alerts(db, language: str = "en") -> list[dict]:
    result = []
    for row in db.execute("SELECT * FROM alerts ORDER BY approved_at DESC").fetchall():
        indicators = json.loads(row["indicators"])
        result.append({"id": row["id"], "campaign_id": row["campaign_id"], **_localised(row, language),
                       "indicators": [_label(i) for i in indicators],
                       "shared_indicators": [public_indicator(i) for i in indicators],
                       "report_count": len(_members(db, row["campaign_id"])),
                       "checks_warned": row["checks_warned"], "source": _source(db, row["campaign_id"]),
                       "origin": "agency_trend" if row["campaign_id"].startswith("wat-") else "member_reports",
                       "approved_by": "demo analyst", "approved_at": row["approved_at"]})
    return result


def match_alerts(db, indicators: list[str], tokens: list[str], signals: list[str],
                 language: str = "en") -> list[dict]:
    matches = []
    for row in db.execute("SELECT * FROM alerts").fetchall():
        shared = sorted(set(indicators) & set(json.loads(row["indicators"])))
        similar = not shared and any(similarity(tokens, p["tokens"]) >= SIMILARITY and set(p["requests"]) & set(signals)
                                     for p in json.loads(row["patterns"]))
        if not shared and not similar:
            continue
        reasons = {lang: t(lang, "match.indicator", what=", ".join(describe(i, lang) for i in shared)) if shared
                   else t(lang, "match.similar") for lang in ("en", language)}
        matches.append({"alert_id": row["id"], "shared_indicator": bool(shared),
                        "title": _localised(row, language)["title"], "title_en": row["title"],
                        "reason": reasons[language], "reason_en": reasons["en"]})
    return matches


def published_schemes(db, limit: int = 10) -> list[dict]:
    """Newest approved warnings with the facts the model needs to recognise a repeat of the scheme."""
    result = []
    for row in db.execute("SELECT * FROM alerts WHERE campaign_id NOT LIKE 'trd-%' ORDER BY approved_at DESC LIMIT ?",
                          (limit,)).fetchall():
        members = _members(db, row["campaign_id"])
        result.append({"id": row["id"], "title": row["title"], "advice": row["advice"],
                       "kinds_of_request": sorted({r.replace("_", " ") for m in members for r in m["requests"]}),
                       "example_channels": sorted({m["channel"] for m in members})})
    return result


def alert_title(db, alert_id: str, language: str) -> str:
    return _localised(db.execute("SELECT * FROM alerts WHERE id=?", (alert_id,)).fetchone(), language)["title"]


def count_warned(db, alert_ids: list[str]) -> None:
    """An anonymous tally: nothing about the checked message is stored."""
    db.executemany("UPDATE alerts SET checks_warned=checks_warned+1 WHERE id=?", [(i,) for i in alert_ids])


def report_status(db, report_id: str, language: str = "en") -> dict:
    """What became of one report. The unguessable report id is the only key."""
    report = db.execute("SELECT * FROM reports WHERE id=?", (report_id,)).fetchone()
    if not report:
        raise KeyError(report_id)
    result = {"report_id": report_id, "status": "waiting", "related_report_count": 1, "alert": None,
              "checks_warned": 0}
    if not report["campaign_id"]:
        own = _report(report)
        others = db.execute("SELECT * FROM reports WHERE id<>?", (report_id,)).fetchall()
        result["related_report_count"] += sum(bool(link_reason(own, _report(o))) for o in others)
        return result
    result["related_report_count"] = len(_members(db, report["campaign_id"]))
    state = db.execute("SELECT status FROM campaigns WHERE id=?", (report["campaign_id"],)).fetchone()[0]
    result["status"] = {"candidate": "under_review", "held": "under_review", "rejected": "not_published",
                        "approved": "warning_published"}[state]
    alert = db.execute("SELECT * FROM alerts WHERE campaign_id=?", (report["campaign_id"],)).fetchone()
    if alert:
        result["alert"] = {"id": alert["id"], "title": _localised(alert, language)["title"]}
        result["checks_warned"] = alert["checks_warned"]
    return result
