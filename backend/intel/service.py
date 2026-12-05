"""Daily refresh of agency feeds, optional Apertus tagging, and the saved snapshot for offline demos."""
import json
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

from .. import config, store
from . import feeds, tagging

RETENTION_DAYS = 730
MODEL_DAYS = 120  # only recent items are worth a model call
SNAPSHOT_FILE = Path(__file__).resolve().parent / "snapshot.json"

_refresh_lock = threading.Lock()
_model_lock = threading.Lock()
model_progress = {"running": False, "done": 0, "total": 0, "finished_at": None}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _fetch_one(feed: dict) -> tuple[dict, list[dict], str, str, int]:
    started = time.monotonic()
    try:
        items = feeds.parse(feeds.download(feed), feed)
        status, detail = ("ok" if items else "empty"), ""
    except Exception as error:  # unreachable, refused, unreadable: say so, never guess
        if isinstance(error, TimeoutError) or isinstance(getattr(error, "reason", None), TimeoutError):
            items, status, detail = [], "timed_out", "No answer within 10 seconds"
        else:
            code = getattr(error, "code", None)
            items, status = [], "failed"
            detail = f"HTTP {code}" if code else type(error).__name__ + (f": {error}" if isinstance(error, feeds.FeedError) else "")
    return feed, items, status, detail, int((time.monotonic() - started) * 1000)


def store_items(db, feed: dict, items: list[dict], fetched_at: str, snapshot: bool = False) -> int:
    """Inserts items not seen before, tagged by the keyword rules. Returns how many were new."""
    oldest = (_now() - timedelta(days=RETENTION_DAYS)).isoformat()
    new = 0
    for item in items:
        if item["published_at"] < oldest:
            continue
        tags, tagged_by = item.get("tags"), item.get("tagged_by")
        if not tags:
            tags, tagged_by = tagging.by_rules(item, feed), "rules"
        cursor = db.execute(
            "INSERT OR IGNORE INTO intel_items(id, source, title, link, summary, published_at, date_estimated, "
            "fetched_at, tags, tagged_by, snapshot) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
            (item["id"], feed["id"], item["title"], item["link"], item["summary"], item["published_at"],
             int(item["date_estimated"]), fetched_at, json.dumps(tags), tagged_by, int(snapshot)))
        new += cursor.rowcount
    return new


def refresh() -> dict:
    """Fetches every listed feed once. Returns a per-source summary; never raises on a failing feed."""
    if not _refresh_lock.acquire(blocking=False):
        return {"status": "busy", "sources": []}
    try:
        fetched_at = _now().isoformat(timespec="seconds")
        with ThreadPoolExecutor(6) as pool:
            results = list(pool.map(_fetch_one, feeds.sources()))
        summary = []
        with store.connect() as db:
            for feed, items, status, detail, ms in results:
                new = store_items(db, feed, items, fetched_at)
                db.execute("INSERT INTO intel_fetches VALUES(?,?,?,?,?,?,?)",
                           (feed["id"], fetched_at, status, len(items), new, ms, detail[:200]))
                summary.append({"source": feed["id"], "status": status, "items": len(items), "new_items": new, "ms": ms})
        return {"status": "done", "fetched_at": fetched_at, "sources": summary}
    finally:
        _refresh_lock.release()


def tag_with_model(limit: int | None = None) -> int:
    """Re-tags recent rule-tagged items with Apertus, newest first. Returns how many were re-tagged."""
    if not tagging.enabled() or not _model_lock.acquire(blocking=False):
        return 0
    try:
        since = (_now() - timedelta(days=MODEL_DAYS)).isoformat()
        with store.connect() as db:
            rows = [dict(r) for r in db.execute(
                "SELECT id, source, title, summary FROM intel_items WHERE tagged_by='rules' AND published_at>=? "
                "ORDER BY published_at DESC LIMIT ?", (since, limit or tagging.max_items()))]
        known = {f["id"]: f for f in feeds.sources()}
        rows = [r for r in rows if r["source"] in known]
        model_progress.update(running=True, done=0, total=len(rows), finished_at=None)
        done = 0
        for start in range(0, len(rows), tagging.BATCH):
            batch = rows[start:start + tagging.BATCH]
            tags = tagging.by_model(batch, known)
            if tags:
                with store.connect() as db:
                    db.executemany("UPDATE intel_items SET tags=?, tagged_by='apertus' WHERE id=?",
                                   [(json.dumps(t), item_id) for item_id, t in tags.items()])
            done += len(tags)
            model_progress["done"] = start + len(batch)
        return done
    finally:
        model_progress.update(running=False, finished_at=_now().isoformat(timespec="seconds"))
        _model_lock.release()


def refresh_and_tag() -> dict:
    result = refresh()
    if tagging.enabled():
        threading.Thread(target=tag_with_model, daemon=True, name="intel-tagging").start()
    return result


def sources_status(db) -> list[dict]:
    """Every listed source with its latest fetch, so a broken or empty feed is visible."""
    result = []
    for feed in feeds.sources():
        last = db.execute("SELECT * FROM intel_fetches WHERE source=? ORDER BY fetched_at DESC LIMIT 1",
                          (feed["id"],)).fetchone()
        stored = db.execute("SELECT COUNT(*), MAX(published_at) FROM intel_items WHERE source=?", (feed["id"],)).fetchone()
        result.append({"id": feed["id"], "name": feed["name"], "org": feed["org"], "country": feed["country"],
                       "language": feed["language"], "kind": feed["kind"], "home": feed["home"],
                       "status": last["status"] if last else "never", "fetched_at": last["fetched_at"] if last else None,
                       "fetched_items": last["items"] if last else 0, "new_items": last["new_items"] if last else 0,
                       "ms": last["ms"] if last else None, "detail": last["detail"] if last else "",
                       "stored_items": stored[0], "newest_item": stored[1]})
    return result


def item_counts(db) -> dict:
    rows = db.execute("SELECT tagged_by, snapshot, COUNT(*) FROM intel_items GROUP BY tagged_by, snapshot").fetchall()
    counts = {"total": 0, "from_snapshot": 0, "tagged_by_apertus": 0, "tagged_by_rules": 0}
    for tagged_by, snapshot, count in rows:
        counts["total"] += count
        counts["from_snapshot"] += count if snapshot else 0
        counts["tagged_by_apertus" if tagged_by == "apertus" else "tagged_by_rules"] += count
    return counts


def tagging_status() -> dict:
    return {"model_enabled": tagging.enabled(), "running": model_progress["running"], "done": model_progress["done"],
            "total": model_progress["total"], "finished_at": model_progress["finished_at"]}


def last_refresh(db) -> str | None:
    row = db.execute("SELECT MAX(fetched_at) FROM intel_fetches").fetchone()
    return row[0] if row else None


# --- Saved snapshot: lets the demo run without a network, clearly labelled as cached ---------------------------

def write_snapshot(path: Path = SNAPSHOT_FILE) -> dict:
    """Saves the stored items: title, link, date and tags. Feed summaries are not copied into the repository."""
    with store.connect() as db:
        items = [dict(r) for r in db.execute("SELECT * FROM intel_items WHERE snapshot=0 ORDER BY published_at DESC")]
        captured = last_refresh(db)
    data = {"_note": "Cached copy of public agency feeds for offline demos. Titles and links belong to the "
                     "publishing agencies; open the link to read the item at its source.",
            "captured_at": captured,
            "items": [{"id": i["id"], "source": i["source"], "title": i["title"], "link": i["link"],
                       "summary": "",
                       "published_at": i["published_at"], "date_estimated": bool(i["date_estimated"]),
                       "tags": json.loads(i["tags"]), "tagged_by": i["tagged_by"]} for i in items]}
    path.write_text(json.dumps(data, ensure_ascii=False, indent=0), encoding="utf-8")
    return {"items": len(data["items"]), "captured_at": captured}


def snapshot_info() -> dict | None:
    if not SNAPSHOT_FILE.exists():
        return None
    data = json.loads(SNAPSHOT_FILE.read_text(encoding="utf-8"))
    return {"captured_at": data.get("captured_at"), "items": len(data.get("items", []))}


def load_snapshot_if_empty(db) -> int:
    """Fills an empty store from the saved snapshot. Items stay marked as coming from the snapshot."""
    if db.execute("SELECT 1 FROM intel_items LIMIT 1").fetchone() or not SNAPSHOT_FILE.exists():
        return 0
    data = json.loads(SNAPSHOT_FILE.read_text(encoding="utf-8"))
    known = {f["id"]: f for f in feeds.sources()}
    fetched_at = data.get("captured_at") or _now().isoformat(timespec="seconds")
    new = 0
    for item in data.get("items", []):
        if item.get("source") in known:
            new += store_items(db, known[item["source"]], [item], fetched_at, snapshot=True)
    return new


# --- Daily schedule ---------------------------------------------------------------------------------------------

_scheduler_started = False


def refresh_hours() -> float:
    try:
        return float(config.get("INTEL_REFRESH_HOURS", "0"))
    except ValueError:
        return 0.0


def _due() -> bool:
    with store.connect() as db:
        last = last_refresh(db)
    if not last:
        return True
    return datetime.fromisoformat(last) < _now() - timedelta(hours=refresh_hours())


def _schedule_loop() -> None:
    while True:
        try:
            if _due():
                refresh()
                tag_with_model()
        except Exception:  # a failed run is retried at the next check; the API keeps serving stored items
            pass
        time.sleep(600)


def start_scheduler() -> bool:
    """Starts the daily refresh in the background when INTEL_REFRESH_HOURS is above 0."""
    global _scheduler_started
    if _scheduler_started or refresh_hours() <= 0:
        return False
    _scheduler_started = True
    threading.Thread(target=_schedule_loop, daemon=True, name="intel-schedule").start()
    return True
