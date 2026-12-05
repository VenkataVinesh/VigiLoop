import json

from backend import model, panel
from scripts.demo_messages import REPORTS
from tests.test_api import AUTH, report, rows


def candidate(client):
    return [report(client, text) for text in REPORTS[:3]][-1]["candidate_campaign_ids"][0]


def fake_model(monkeypatch, answers, sent):
    """answers(persona_id, warning) -> action. Rewrites and drafts return fixed wording."""
    monkeypatch.setenv("PUBLICAI_API_KEY", "test-key")

    def complete(system, user, **options):
        sent.append(user)
        data = json.loads(user.removeprefix("DATA = "))
        if system == panel.REACT_SYSTEM:
            warning = data.get("warning_read_yesterday")
            return json.dumps({"reactions": [{"id": p["id"], "action": answers(p["id"], warning), "reason": "because"}
                                             for p in data["personas"]]})
        title = "Better warning" if system == panel.REWRITE_SYSTEM else "First draft"
        return json.dumps({"title": title, "advice": "Do not pay. Look up the sender yourself."})

    monkeypatch.setattr(model, "complete", complete)


def rehearse(client, campaign_id, **body):
    return client.post(f"/api/v1/campaigns/{campaign_id}/rehearsal", json=body, headers=AUTH)


def test_rehearsal_rewrites_the_warning_and_changes_no_decision(client, monkeypatch):
    campaign_id = candidate(client)
    sent = []

    def answers(persona, warning):
        if persona > "p12":
            return "ignore"
        if not warning:
            return "comply"
        return "check" if warning["title"] == "Better warning" else "engage"

    fake_model(monkeypatch, answers, sent)
    before = [rows(t) for t in ("reports", "campaigns", "alerts", "decisions")]
    response = rehearse(client, campaign_id, sample="Call Anna on +41 79 123 45 67 and pay now")
    assert response.status_code == 200, response.text
    result = response.json()
    assert result["answered"] == result["personas_total"] == 30
    assert (result["at_risk"], result["still_at_risk"], result["priority"]) == (12, 0, "high")
    assert result["warning"]["source"] == "rewritten" and result["control_at_risk"] == 12
    assert [s["id"] for s in result["steps"]] == ["facts", "published", "addresses", "reactions", "control", "warning_test", "rewrite"]
    assert not any("123 45 67" in message for message in sent)
    assert [rows(t) for t in ("reports", "campaigns", "alerts", "decisions")] == before


def test_analyst_draft_is_kept_when_a_rewrite_is_no_better(client, monkeypatch):
    campaign_id = candidate(client)
    fake_model(monkeypatch, lambda persona, warning: "engage" if persona == "p01" else "check", [])
    draft = {"title": "My own title", "advice": "My own advice for members."}
    result = rehearse(client, campaign_id, warning=draft).json()
    assert result["warning"] == {**draft, "source": "analyst"}
    assert (result["at_risk"], result["still_at_risk"], result["priority"]) == (1, 1, "medium")


def test_rewrite_must_also_beat_asking_again_without_a_warning(client, monkeypatch):
    campaign_id = candidate(client)
    asked = []

    def answers(persona, warning):
        if not warning:
            asked.append(persona)
            return "comply" if asked.count(persona) == 1 and persona <= "p10" else "check"
        return "check" if warning["title"] == "Better warning" else "engage"

    fake_model(monkeypatch, answers, [])
    result = rehearse(client, campaign_id).json()
    assert (result["at_risk"], result["control_at_risk"], result["still_at_risk"]) == (10, 0, 10)
    assert result["warning"]["source"] != "rewritten"


def test_rehearsal_fails_honestly(client, monkeypatch):
    campaign_id = candidate(client)
    assert rehearse(client, campaign_id).status_code == 503
    monkeypatch.setenv("PUBLICAI_API_KEY", "test-key")
    monkeypatch.setattr(model, "complete", lambda *a, **k: "not json")
    assert rehearse(client, campaign_id).status_code == 502
    assert rehearse(client, "cmp-unknown").status_code == 404
    assert client.post(f"/api/v1/campaigns/{campaign_id}/rehearsal", json={}).status_code == 401
