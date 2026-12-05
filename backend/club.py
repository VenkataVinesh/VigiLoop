"""The club this deployment serves. Another club plugs in with one JSON file named by CLUB_PROFILE."""
import json
from pathlib import Path

from . import config

DEFAULT_FEEDS = [
    {"name": "UK National Cyber Security Centre", "url": "https://www.ncsc.gov.uk/api/1/services/v1/all-rss-feed.xml"},
    {"name": "Europol", "url": "https://www.europol.europa.eu/rss.xml"},
    {"name": "Which? (UK consumer group)", "url": "https://www.which.co.uk/news/feed"},
]


def profile() -> dict:
    """The configured profile, or {} for the built-in TCS setup. A broken file stops the service: never guess."""
    path = config.get("CLUB_PROFILE")
    if not path:
        return {}
    file = Path(path)
    return json.loads((file if file.is_absolute() else config.ROOT / file).read_text(encoding="utf-8"))


def name() -> str:
    return profile().get("name", "Touring Club Switzerland (prototype)")


def feeds() -> list[dict]:
    return profile().get("feeds", DEFAULT_FEEDS)
