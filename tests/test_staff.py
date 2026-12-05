from scripts.demo_messages import REPORTS
from tests.test_api import AUTH, analyse, report, types

MESSAGE = "Have a look at the photos from Sunday: https://holiday-pics.example/album"


def listing(client):
    return client.get("/api/v1/key-info", headers=AUTH).json()


def decide(client, indicator, action):
    return client.post("/api/v1/key-info/decisions", json={"indicator": indicator, "action": action}, headers=AUTH)


def test_listed_address_makes_later_checks_suspicious_until_removed(client):
    report(client, MESSAGE)
    item = listing(client)["items"][0]
    assert (item["indicator"], item["report_count"], item["listed"]) == ("domain:holiday-pics.example", 1, False)
    assert analyse(client, MESSAGE)["verdict"] == "uncertain"
    assert decide(client, item["indicator"], "add").status_code == 200
    result = analyse(client, "New pictures are at https://holiday-pics.example/new for you", response_language="de")
    assert result["verdict"] == "suspicious"
    assert "staff_listed" in types(result)
    assert "Betrugsliste" in result["reasons"][0]
    assert decide(client, item["indicator"], "remove").status_code == 200
    assert analyse(client, MESSAGE)["verdict"] == "uncertain"


def test_ranking_privacy_and_guards(client):
    for text in REPORTS[:3]:
        report(client, text)
    report(client, "Please call me back on +41 79 123 45 67 about https://holiday-pics.example/x today")
    data = listing(client)
    counts = [i["report_count"] for i in data["items"]]
    assert counts == sorted(counts, reverse=True)
    assert "123 45 67" not in str(data) and "791234567" not in str(data)
    assert "tcs.ch" in data["official_domains"]
    assert not any(i["value"] in data["official_domains"] for i in data["items"])
    assert decide(client, "domain:tcs.ch", "add").status_code == 404
    assert decide(client, "domain:never-reported.example", "add").status_code == 404
    assert decide(client, "domain:holiday-pics.example", "remove").status_code == 404
    assert client.get("/api/v1/key-info").status_code == 401
