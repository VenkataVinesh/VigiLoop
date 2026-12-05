"""Patterns across agency items, by counting. No model is involved here, so every number can be explained.

A trend is a scam type or technique. For each one: how often agencies mentioned it in the last 30 days compared
with the 90 days before, how many agencies and countries mention it, whether it is seen next door but not yet in
Switzerland, and whether VigiLoop members have shared reports of it. The thresholds are proposals, not validated.
"""
import json
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from . import feeds, taxonomy

RISING_MIN, RISING_GROWTH = 3, 1.5
SPREADING_SOURCES = 3
WEEKS = 12
HORIZON_FILE = Path(__file__).resolve().parent / "horizon.json"
REGIONS = {"EU", "INT"}
# News for IT staff rather than scams members meet: listed after member trends, never "close to Switzerland".
TECHNICAL = {"scheme:vulnerability", "scheme:malware", "scheme:data_breach"}
SEASONAL_MIN = 4
HISTORY_DAYS = 730


def _when(item: dict) -> datetime:
    return datetime.fromisoformat(item["published_at"])


def load_items(db, now: datetime) -> list[dict]:
    since = (now - timedelta(days=HISTORY_DAYS)).isoformat()
    rows = db.execute("SELECT id, source, title, link, published_at, date_estimated, tags, tagged_by, snapshot "
                      "FROM intel_items WHERE published_at>=? ORDER BY published_at DESC", (since,)).fetchall()
    technical = {f["id"] for f in feeds.sources() if f["kind"] == "technical"}
    items = [{**dict(r), "tags": json.loads(r["tags"])} for r in rows]
    for item in items:
        if item["source"] in technical:  # advisories for IT staff, whatever a tagger said
            item["tags"]["consumer"] = False
    return items


def local_counts(db, now: datetime) -> Counter:
    since = (now - timedelta(days=90)).isoformat()
    return Counter(r[0] for r in db.execute("SELECT topic FROM intel_local WHERE seen_at>=?", (since,)))


def item_view(item: dict, known: dict) -> dict:
    feed = known.get(item["source"], {})
    return {"id": item["id"], "title": item["title"], "link": item["link"], "published_at": item["published_at"],
            "date_estimated": bool(item["date_estimated"]), "source": feed.get("name", item["source"]),
            "org": feed.get("org", ""), "country": feed.get("country", ""), "snapshot": bool(item["snapshot"]),
            "tagged_by": item["tagged_by"]}


def compute(db, now: datetime | None = None, limit: int = 12) -> list[dict]:
    now = now or datetime.now(timezone.utc)
    known = {f["id"]: f for f in feeds.sources()}
    items = load_items(db, now)
    local = local_counts(db, now)
    by_topic: dict[str, list[dict]] = {}
    for item in items:
        for topic in taxonomy.topics(item["tags"]):
            # Member trends are built only from items the public could meet; IT news only counts for IT topics.
            if item["tags"].get("consumer") or topic in TECHNICAL:
                by_topic.setdefault(topic, []).append(item)

    trends = []
    for topic, members in by_topic.items():
        age = [(now - _when(i)).days for i in members]
        last30 = [i for i, d in zip(members, age) if d < 30]
        last90 = [i for i, d in zip(members, age) if d < 90]
        before = sum(30 <= d < 120 for d in age)
        if len(last90) < 2:
            continue
        weekly = [0] * WEEKS
        for d in age:
            if d < WEEKS * 7:
                weekly[WEEKS - 1 - d // 7] += 1
        base30 = before / 3
        growth = (len(last30) + 1) / (base30 + 1)
        sources30 = sorted({i["source"] for i in last30})
        countries30 = sorted({c for i in last30 for c in i["tags"]["countries"]} - REGIONS)
        countries90 = sorted({c for i in last90 for c in i["tags"]["countries"]} - REGIONS)
        consumer = sum(i["tags"].get("consumer", False) for i in last90) / len(last90)
        shared = local.get(topic, 0)
        nearby = sorted(set(countries90) & taxonomy.NEIGHBOURS)
        audience = "technical" if topic in TECHNICAL or consumer < 0.3 else "members"
        signals = {
            "rising": len(last30) >= RISING_MIN and growth >= RISING_GROWTH,
            "spreading": len(sources30) >= SPREADING_SOURCES or len(countries30) >= 3,
            "nearby": audience == "members" and bool(nearby) and "CH" not in countries90 and shared == 0,
            "in_switzerland": "CH" in countries90 or shared > 0,
        }
        co = {key: [code for code, _ in Counter(v for i in last90 for v in i["tags"].get(key, [])
                                                if f"technique:{v}" != topic).most_common(3)]
              for key in ("channels", "techniques", "targets")}
        score = (len(last30) * (1.0 if consumer >= 0.5 else 0.4) * min(growth, 4)
                 + 2 * len(sources30) + (3 if signals["nearby"] else 0) + 2 * min(shared, 5))
        if audience == "technical":
            score *= 0.3
        trends.append({
            "topic": topic, "kind": topic.split(":")[0], "code": topic.split(":")[1], "audience": audience,
            "count_30d": len(last30), "count_90d": len(last90), "baseline_30d": round(base30, 1),
            "growth": round(growth, 1), "weekly": weekly,
            "sources_30d": [known[s]["name"] for s in sources30 if s in known],
            "countries_30d": countries30, "countries_90d": countries90, "nearby_countries": nearby,
            "consumer_share": round(consumer, 2), "shared_reports_90d": shared,
            "signals": signals, "often_with": co, "score": round(score, 1),
            "latest": [item_view(i, known) for i in members[:4]],
        })
    trends.sort(key=lambda t: (t["audience"] != "members", -t["score"]))
    return trends[:limit]


def topic_items(db, topic: str, now: datetime | None = None, limit: int = 25) -> list[dict]:
    now = now or datetime.now(timezone.utc)
    known = {f["id"]: f for f in feeds.sources()}
    return [item_view(i, known) for i in load_items(db, now) if topic in taxonomy.topics(i["tags"])][:limit]


# --- The next 24 months -----------------------------------------------------------------------------------------

def _window(months: float) -> str | None:
    if months < 0:
        return None
    return "0-3" if months <= 3 else "3-12" if months <= 12 else "12-24" if months <= 24 else None


def _months_until(start: date, today: date) -> float:
    return (start - today).days / 30.44


def _next_month_start(month: int, today: date) -> date:
    """The next first day of `month`, or today if we are in that month now."""
    if today.month == month:
        return today
    year = today.year if month > today.month else today.year + 1
    return date(year, month, 1)


def calendar(today: date) -> list[dict]:
    entries = json.loads(HORIZON_FILE.read_text(encoding="utf-8"))["entries"]
    result = []
    for entry in entries:
        if entry.get("months"):
            start = min((_next_month_start(m, today) for m in entry["months"]), key=lambda d: d)
            window, starts = _window(_months_until(start, today)), start.isoformat()
        elif entry.get("date"):
            start = date.fromisoformat(entry["date"])
            window, starts = _window(_months_until(start, today)), start.isoformat()
        else:
            window, starts = entry.get("window"), None
        if window:
            result.append({"id": f"calendar:{entry['id']}", "kind": "calendar", "topics": entry["topics"],
                           "window": window, "starts": starts, "confidence": entry["confidence"],
                           "title": entry["title"], "note": entry["note"],
                           "sources": [{"title": link, "link": link} for link in entry.get("links", [])]})
    return result


def seasonal(items: list[dict], now: datetime) -> list[dict]:
    """Months in the past year with at least twice the usual number of consumer items for a scam type.

    Only sources with a full year of stored history count: a feed that starts mid-year would make its first
    months look like a peak.
    """
    year_ago = now - timedelta(days=365)
    oldest: dict[str, datetime] = {}
    for item in items:
        oldest[item["source"]] = min(oldest.get(item["source"], _when(item)), _when(item))
    full_year = {source for source, first in oldest.items() if first <= year_ago}
    result = []
    by_topic: dict[str, Counter] = {}
    for item in items:
        moment = _when(item)
        if (moment < year_ago or item["source"] not in full_year or not item["tags"].get("consumer")
                or item["date_estimated"] or any(t in TECHNICAL for t in taxonomy.topics(item["tags"]))):
            continue
        for topic in taxonomy.topics(item["tags"]):
            by_topic.setdefault(topic, Counter())[(moment.year, moment.month)] += 1
    for topic, months in by_topic.items():
        mean = sum(months.values()) / 12
        (year, month), peak = max(months.items(), key=lambda kv: kv[1])
        if peak < max(SEASONAL_MIN, 2 * mean):
            continue
        start = _next_month_start(month, now.date())
        window = _window(_months_until(start, now.date()))
        if window and not (year == now.year and month == now.month):
            result.append({"id": f"seasonal:{topic}", "kind": "seasonal", "topics": [topic], "window": window,
                           "starts": start.isoformat(), "confidence": "low",
                           "data": {"peak_month": f"{year}-{month:02d}", "peak_count": peak,
                                    "monthly_average": round(mean, 1), "sources": len(full_year)}})
    return result


def horizon(db, trends: list[dict], now: datetime | None = None) -> list[dict]:
    """Signals to prepare for in the next 24 months. Planning prompts with their basis, not predictions."""
    now = now or datetime.now(timezone.utc)
    known = {f["id"]: f for f in feeds.sources()}
    entries = []
    for t in trends:
        if t["signals"]["nearby"] and (t["signals"]["rising"] or t["signals"]["spreading"] or t["count_30d"] >= 2):
            strong = len(t["sources_30d"]) >= 3 or len(t["nearby_countries"]) >= 2
            entries.append({"id": f"nearby:{t['topic']}", "kind": "nearby", "topics": [t["topic"]], "window": "0-3",
                            "starts": None, "confidence": "medium" if strong else "low",
                            "data": {"countries": t["nearby_countries"], "sources": t["sources_30d"],
                                     "count_30d": t["count_30d"]},
                            "sources": [{"title": i["title"], "link": i["link"]} for i in t["latest"][:3]]})
    items = load_items(db, now)
    outlook: dict[str, list[dict]] = {}
    for item in items:
        if item["tags"].get("stage") == "outlook" and _when(item) >= now - timedelta(days=365):
            for topic in taxonomy.topics(item["tags"]):
                outlook.setdefault(topic, []).append(item)
    for topic, members in outlook.items():
        windows = Counter(i["tags"].get("window") or "3-12" for i in members)
        agencies = sorted({i["source"] for i in members})
        entries.append({"id": f"outlook:{topic}", "kind": "outlook", "topics": [topic],
                        "window": windows.most_common(1)[0][0], "starts": None,
                        "confidence": "medium" if len(agencies) >= 2 else "low",
                        "data": {"reports": len(members), "sources": [known[a]["name"] for a in agencies if a in known]},
                        "sources": [{"title": i["title"], "link": i["link"]} for i in members[:3]]})
    entries += seasonal(items, now)
    entries += calendar(now.date())
    order = {"0-3": 0, "3-12": 1, "12-24": 2}
    entries.sort(key=lambda e: (order[e["window"]], e["starts"] or "9999", e["confidence"] != "medium"))
    return entries
