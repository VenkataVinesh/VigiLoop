import json

from backend import club, model, trends
from scripts.demo_messages import REPORTS
from tests.test_api import AUTH, report, rows
from tests.test_panel import candidate, fake_model, rehearse

FEED = b"""<rss version="2.0"><channel>
<item><title>New parking QR code scam</title><link>https://agency.example/a</link>
<description>&lt;p&gt;Fraudsters place fake codes.&lt;/p&gt;</description><pubDate>Sat, 05 Dec 2026</pubDate></item>
<item><title>Annual report published</title><link>https://agency.example/b</link><description>Budget.</description></item>
<item><title>Phishing wave</title><link>javascript:alert(1)</link></item></channel></rss>"""
ALERT = {"title": "Heads-up: parking QR codes", "advice": "Do not scan stickers on parking meters."}


def items(client):
    return client.get("/api/v1/trends", headers=AUTH).json()["items"]


def test_feed_entries_become_advisories_only_by_analyst_decision(client, monkeypatch):
    monkeypatch.setattr(trends, "_download", lambda url: FEED)
    added = client.post("/api/v1/trends/refresh", headers=AUTH).json()
    assert added == {"added": 1, "failed": []}  # same entry from both feeds counts once
    item = items(client)[0]
    assert item["summary"] == "Fraudsters place fake codes."
    assert client.get("/api/v1/alerts").json()["alerts"] == []
    url = f"/api/v1/trends/{item['id']}/decisions"
    assert client.post(url, json={"decision": "publish"}, headers=AUTH).status_code == 422
    assert client.post(url, json={"decision": "publish", "alert": ALERT}, headers=AUTH).status_code == 200
    alert = client.get("/api/v1/alerts").json()["alerts"][0]
    assert alert["source"]["url"] == "https://agency.example/a" and alert["report_count"] == 0
    assert client.post(url, json={"decision": "dismiss"}, headers=AUTH).status_code == 409
    with __import__("backend.store").store.connect() as db:
        assert __import__("backend.campaigns").campaigns.published_schemes(db) == []


def test_unsafe_or_unreachable_feeds_are_refused(client, monkeypatch):
    monkeypatch.setattr(trends, "_download", lambda url: b'<!DOCTYPE x [<!ENTITY a "b">]><rss/>')
    result = client.post("/api/v1/trends/refresh", headers=AUTH).json()
    assert result["added"] == 0 and len(result["failed"]) == len(club.feeds())
    bad = {"source": "Agency", "title": "Something new", "url": "javascript:alert(1)"}
    assert client.post("/api/v1/trends", json=bad, headers=AUTH).status_code == 422
    assert client.get("/api/v1/trends").status_code == 401


def test_rehearsal_raises_a_campaign_in_the_queue(client, monkeypatch):
    first = candidate(client)
    for word in ("water", "energy", "parking", "library"):
        report(client, f"Your {word} invoice is overdue, pay today at https://billing-desk.example or lose access")
    queue = client.get("/api/v1/campaigns", headers=AUTH).json()["campaigns"]
    assert queue[0]["id"] != first and queue[0]["priority"]["score"] == 4
    fake_model(monkeypatch, lambda persona, warning: "comply", [])
    assert rehearse(client, first).status_code == 200
    top = client.get("/api/v1/campaigns", headers=AUTH).json()["campaigns"][0]
    assert top["id"] == first and top["recent_reports"] == 3
    assert top["priority"] == {"score": 13, "report_points": 3, "rehearsal_points": 10, "at_risk": 30, "answered": 30}


def test_another_club_plugs_in_with_a_profile(monkeypatch):
    monkeypatch.setenv("CLUB_PROFILE", "clubs/example-club.json")
    assert club.name() == "Example Automobile Club"
    assert club.profile()["official_domains"]["exampleclub"] == ["example-club.example"]
    assert len(club.feeds()) == 1
