"""The staff list: unverified addresses, numbers and accounts members reported, ranked by how often.

An analyst may put one on the scam list; later checks that contain it are then marked suspicious. Official
addresses, shorteners and shared hosts never become report indicators, so they cannot be listed. Phone
numbers and accounts exist only as fingerprints.
"""
import json
from datetime import datetime, timezone

from .normalize import OFFICIAL_DOMAINS


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def key_info(db) -> dict:
    found: dict[str, dict] = {}
    for row in db.execute("SELECT indicators, channel, created_at, campaign_id FROM reports ORDER BY created_at"):
        for indicator in set(json.loads(row["indicators"])):
            kind, value = indicator.split(":", 1)
            item = found.setdefault(indicator, {
                "indicator": indicator, "type": kind,
                "value": value if kind == "domain" else "#" + value[:8],
                "report_count": 0, "channels": set(), "campaign_ids": set(), "first_seen": row["created_at"]})
            item["report_count"] += 1
            item["channels"].add(row["channel"])
            item["last_seen"] = row["created_at"]
            if row["campaign_id"]:
                item["campaign_ids"].add(row["campaign_id"])
    listed = {r["indicator"] for r in db.execute("SELECT indicator FROM scam_list")}
    items = [{**item, "channels": sorted(item["channels"]), "campaign_ids": sorted(item["campaign_ids"]),
              "listed": key in listed} for key, item in found.items()]
    items.sort(key=lambda i: (-i["report_count"], i["indicator"]))
    return {"items": items, "official_domains": sorted(set().union(*OFFICIAL_DOMAINS.values()))}


def decide(db, indicator: str, action: str, reason: str) -> dict:
    """Add or remove one entry. Only something members actually reported can be added."""
    if action == "add":
        if indicator not in {i["indicator"] for i in key_info(db)["items"]}:
            raise KeyError(indicator)
        db.execute("INSERT OR IGNORE INTO scam_list VALUES(?,?,?)", (indicator, reason, _now()))
    elif not db.execute("DELETE FROM scam_list WHERE indicator=?", (indicator,)).rowcount:
        raise KeyError(indicator)
    db.execute("INSERT INTO decisions VALUES(?,?,?,?)", (indicator, f"list_{action}", reason, _now()))
    return {"indicator": indicator, "listed": action == "add"}


def listed(db, indicators: list[str]) -> list[str]:
    known = {r["indicator"] for r in db.execute("SELECT indicator FROM scam_list")}
    return [i for i in indicators if i in known]
