"""SQLite storage. Only minimised, consented data is ever written; never raw message text."""
import sqlite3
from contextlib import contextmanager

from . import config

SCHEMA = """
CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY, dedupe_key TEXT UNIQUE NOT NULL, indicators TEXT NOT NULL,
  tokens TEXT NOT NULL, requests TEXT NOT NULL, created_at TEXT NOT NULL, campaign_id TEXT,
  channel TEXT NOT NULL, consent_text_version TEXT);
CREATE TABLE IF NOT EXISTS campaigns(id TEXT PRIMARY KEY, status TEXT NOT NULL, reasons TEXT NOT NULL,
  created_at TEXT NOT NULL, last_seen TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS decisions(campaign_id TEXT NOT NULL, decision TEXT NOT NULL, reason TEXT NOT NULL,
  decided_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS alerts(id TEXT PRIMARY KEY, campaign_id TEXT UNIQUE NOT NULL, title TEXT NOT NULL,
  advice TEXT NOT NULL, indicators TEXT NOT NULL, patterns TEXT NOT NULL, approved_at TEXT NOT NULL,
  translations TEXT NOT NULL DEFAULT '{}', checks_warned INTEGER NOT NULL DEFAULT 0);
"""


def path() -> str:
    return config.get("VIGILOOP_DB", str(config.ROOT / "vigiloop.db"))


@contextmanager
def connect():
    db = sqlite3.connect(path(), timeout=10)
    db.row_factory = sqlite3.Row
    try:
        db.executescript(SCHEMA)
        with db:  # commit on success, roll back on error
            yield db
    finally:
        db.close()
