"""Trend watch: announcements about scams from other agencies, kept for the analyst.

Items come from the club profile's feeds or are typed in by staff. Apertus may draft a member advisory; only
an analyst publishes it. An advisory is a heads-up with its source, never used to match or judge a message.
"""
import json
import re
import urllib.request
import uuid
import xml.etree.ElementTree as ElementTree
from datetime import datetime, timezone

from . import club

# Scams aimed at people. Bare "fraud" or "fake" would also pull in tax, cargo and counterfeit-goods news.
SCAM_WORDS = re.compile(r"(?i)scam|phishing|smishing|vishing|quishing|impersonat|online fraud|payment fraud|"
                        r"fake (text|message|sms|e-?mail|call|website|web ?site|shop|invoice)|"
                        r"betrugsmasche|arnaque|truffa|escroquerie")
MAX_BYTES = 1_500_000
PER_FEED = 8


class Closed(Exception):
    pass


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _plain(text: str | None, limit: int) -> str:
    return " ".join(re.sub(r"<[^<>]*>", " ", text or "").split())[:limit]


def _download(url: str) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": "vigiloop/0.1"})
    with urllib.request.urlopen(request, timeout=8) as response:
        return response.read(MAX_BYTES + 1)


def parse_feed(data: bytes) -> list[dict]:
    """Scam-related entries of an RSS feed. Feeds are untrusted: no document types, bounded size."""
    if len(data) > MAX_BYTES or b"<!DOCTYPE" in data or b"<!ENTITY" in data:
        raise ValueError("feed refused")
    found = []
    for item in ElementTree.fromstring(data).iter("item"):
        title, link = _plain(item.findtext("title"), 200), (item.findtext("link") or "").strip()
        summary = _plain(item.findtext("description"), 1200)
        if title and link.startswith("https://") and SCAM_WORDS.search(f"{title} {summary}"):
            found.append({"title": title, "url": link[:500], "summary": summary,
                          "published": _plain(item.findtext("pubDate"), 40)})
    return found[:PER_FEED]


def add(db, source: str, title: str, url: str, summary: str, published: str = "") -> str | None:
    """Returns the new id, or None when the same announcement is already listed."""
    if db.execute("SELECT 1 FROM trends WHERE title=? AND url=?", (title, url)).fetchone():
        return None
    trend_id = "trd-" + uuid.uuid4().hex[:12]
    db.execute("INSERT INTO trends VALUES(?,?,?,?,?,?,?,?)",
               (trend_id, source, title, url, summary, published, "new", _now()))
    return trend_id


def fetch_feeds() -> tuple[list[tuple[str, dict]], list[str]]:
    """(source name, entry) pairs and the names of feeds that could not be read. No database is held open."""
    entries, failed = [], []
    for feed in club.feeds():
        try:
            entries += [(feed["name"], e) for e in parse_feed(_download(feed["url"]))]
        except Exception:
            failed.append(feed["name"])
    return entries, failed


def listing(db) -> list[dict]:
    rows = db.execute("SELECT * FROM trends WHERE status<>'dismissed' ORDER BY added_at DESC, rowid LIMIT 40")
    return [dict(r) for r in rows]


def get(db, trend_id: str) -> dict:
    row = db.execute("SELECT * FROM trends WHERE id=?", (trend_id,)).fetchone()
    if not row:
        raise KeyError(trend_id)
    return dict(row)


def decide(db, trend_id: str, decision: str, alert: dict | None) -> str | None:
    """"publish" stores the analyst's wording as an advisory and returns its alert id; "dismiss" hides the item."""
    db.execute("BEGIN IMMEDIATE")
    if get(db, trend_id)["status"] != "new":
        raise Closed("This item was already handled")
    status = "published" if decision == "publish" else "dismissed"
    db.execute("UPDATE trends SET status=? WHERE id=?", (status, trend_id))
    db.execute("INSERT INTO decisions VALUES(?,?,?,?)", (trend_id, decision, "", _now()))
    if decision != "publish":
        return None
    alert_id = "alt-" + uuid.uuid4().hex[:12]
    db.execute("INSERT INTO alerts(id, campaign_id, title, advice, indicators, patterns, approved_at) "
               "VALUES(?,?,?,?,?,?,?)",
               (alert_id, trend_id, alert["title"], alert["advice"], json.dumps([]), json.dumps([]), _now()))
    return alert_id
