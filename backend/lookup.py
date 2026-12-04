"""Optional passive domain-age lookup (RDAP). Sends only a registrable domain; never opens the submitted link."""
import json
import re
import urllib.error
import urllib.request
from datetime import datetime, timezone

from . import config

YOUNG_DAYS = 90  # proposed threshold, not validated
DOMAIN = re.compile(r"^(?:[a-z0-9-]{1,63}\.)+[a-z0-9-]{2,63}$")


def _fetch(domain: str) -> dict:
    base = config.get("RDAP_BASE_URL", "https://rdap.org/domain/")
    request = urllib.request.Request(base + domain, headers={"Accept": "application/rdap+json",
                                                             "User-Agent": "vigiloop/0.1"})
    with urllib.request.urlopen(request, timeout=4) as response:
        return json.loads(response.read(200_000))


def domain_age(domain: str) -> tuple[str, int | None, str]:
    """Returns (evidence status, age in days or None, description)."""
    if not DOMAIN.match(domain):
        return "not_checked", None, f"Registration age of {domain} was not looked up."
    try:
        events = _fetch(domain).get("events", [])
        registered = next(e["eventDate"] for e in events if e.get("eventAction") == "registration")
        moment = datetime.fromisoformat(registered.replace("Z", "+00:00"))
        if not moment.tzinfo:
            moment = moment.replace(tzinfo=timezone.utc)
        days = max(0, (datetime.now(timezone.utc) - moment).days)
    except TimeoutError:
        return "timed_out", None, f"The registration lookup for {domain} timed out."
    except urllib.error.URLError as error:
        if isinstance(error.reason, TimeoutError):
            return "timed_out", None, f"The registration lookup for {domain} timed out."
        return "failed", None, f"No registration data was available for {domain}."
    except Exception:
        return "failed", None, f"No registration data was available for {domain}."
    return "checked", days, f"The domain {domain} was registered {days} days ago."
