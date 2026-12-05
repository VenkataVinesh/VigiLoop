"""Fetches the listed agency feeds and turns them into short items. Nothing outside sources.json is fetched.

Feed text is untrusted: it is stripped to plain text, cut short, and never followed. Only the title, link, date and
the feed's own short summary are kept; full articles are read by the analyst at the source.
"""
import hashlib
import html
import json
import re
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.parse import urlsplit

SOURCES_FILE = Path(__file__).resolve().parent / "sources.json"
MAX_BYTES = 3_000_000
TIMEOUT_SECONDS = 10
MAX_TITLE, MAX_SUMMARY = 200, 280
USER_AGENT = "VigiLoop-intel/0.1 (hackathon prototype; reads public feeds once a day)"


def sources() -> list[dict]:
    return json.loads(SOURCES_FILE.read_text(encoding="utf-8"))["sources"]


def source(source_id: str) -> dict | None:
    return next((s for s in sources() if s["id"] == source_id), None)


class FeedError(Exception):
    pass


def _site(host: str) -> str:
    return ".".join(host.lower().split(".")[-2:])


def download(feed: dict) -> bytes:
    """One listed feed. Refuses redirects to another site and anything larger than MAX_BYTES."""
    url = feed["url"]
    if urlsplit(url).scheme != "https":
        raise FeedError("not https")
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT,
                                                   "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml"})
    with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
        final = urlsplit(response.geturl())
        if final.scheme != "https" or _site(final.hostname or "") != _site(urlsplit(url).hostname or ""):
            raise FeedError("redirected to another site")
        body = response.read(MAX_BYTES + 1)
    if len(body) > MAX_BYTES:
        raise FeedError("feed too large")
    return body


def text(value: str | None, limit: int) -> str:
    """Plain text from feed HTML: tags removed, entities decoded, cut at a word boundary."""
    plain = html.unescape(re.sub(r"<[^>]+>", " ", html.unescape(value or "")))
    plain = re.sub(r"\s+", " ", plain).strip()
    if len(plain) <= limit:
        return plain
    return plain[:limit].rsplit(" ", 1)[0].rstrip(" ,.;:") + "…"


def parse_date(value: str | None) -> datetime | None:
    value = (value or "").strip()
    if not value:
        return None
    try:
        moment = parsedate_to_datetime(value)
    except (TypeError, ValueError, IndexError):
        try:
            moment = datetime.fromisoformat(value.replace("Z", "+00:00").replace(" ", "T", 1))
        except ValueError:
            return None
    return moment.astimezone(timezone.utc) if moment.tzinfo else moment.replace(tzinfo=timezone.utc)


def _local(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def _child(element, *names: str):
    for child in element:
        if _local(child.tag) in names:
            return child
    return None


def _link(entry) -> str:
    for child in entry:
        if _local(child.tag) == "link":
            href = child.get("href") or (child.text or "").strip()
            if href and child.get("rel", "alternate") == "alternate":
                return href.strip()
    return ""


def parse(body: bytes, feed: dict, now: datetime | None = None) -> list[dict]:
    """Items from an RSS 2.0 or Atom document. Entity declarations are refused outright."""
    if b"<!ENTITY" in body:
        raise FeedError("entity declarations are not accepted")
    body = re.sub(rb"<!DOCTYPE[^>]*>", b"", body, count=1)
    try:
        root = ET.fromstring(body)
    except ET.ParseError as error:
        raise FeedError(f"unreadable feed: {error}") from None
    now = now or datetime.now(timezone.utc)
    entries = [e for e in root.iter() if _local(e.tag) in ("item", "entry")]
    items = []
    for entry in entries:
        title = text(getattr(_child(entry, "title"), "text", ""), MAX_TITLE)
        link = _link(entry)
        if not title or urlsplit(link).scheme not in ("http", "https"):
            continue
        summary_node = _child(entry, "description", "summary", "content")
        summary = text(getattr(summary_node, "text", ""), MAX_SUMMARY)
        date_node = _child(entry, "pubDate", "published", "updated", "date")
        published = parse_date(getattr(date_node, "text", None))
        guid = (getattr(_child(entry, "guid", "id"), "text", None) or link).strip()
        items.append({
            "id": hashlib.sha256(f"{feed['id']}|{guid}".encode()).hexdigest()[:16],
            "source": feed["id"],
            "title": title,
            "link": link,
            "summary": "" if summary == title else summary,
            # A feed without dates gets the day it was first seen, and says so.
            "published_at": (published or now).isoformat(timespec="seconds"),
            "date_estimated": published is None,
        })
    return items
