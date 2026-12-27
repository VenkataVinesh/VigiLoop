"""The holdout runner with a scripted model and invented messages. No provider is contacted."""
import json
import sys

import pytest

from backend import model
from eval.holdout import run
from scripts.demo_messages import REPORTS

ORIGIN = "http://127.0.0.1:9"
MEETING = "Hi, are we still meeting for {} on Tuesday at the usual place?"
CASES = [
    ("scam", REPORTS[0]),
    ("scam", MEETING.format("coffee")),
    ("scam", MEETING.format("lunch")),
    ("legit", MEETING.format("dinner")),
    ("legit", MEETING.format("breakfast")),
]


@pytest.fixture
def run_split(tmp_path, monkeypatch, capsys, no_network):
    # A temporary folder, so the committed splits are not read and a local .env does not stop the test.
    here = tmp_path / "eval" / "holdout"
    here.mkdir(parents=True)
    (here / "dev.jsonl").write_text("\n".join(
        json.dumps({"id": f"case-{number}", "language": "en", "label": label, "channel": "sms", "text": text})
        for number, (label, text) in enumerate(CASES)), encoding="utf-8")
    monkeypatch.setattr(run, "HERE", here)
    # Both would outlive the test: an audit hook cannot be removed.
    monkeypatch.setattr(run, "install_opener", lambda opener: None)
    monkeypatch.setattr(sys, "addaudithook", lambda hook: None)

    def start(*options):
        monkeypatch.setattr(sys, "argv", ["run", "--split", "dev", *options])
        assert run.main() == 0
        assert not no_network
        return json.loads(capsys.readouterr().out)

    return start


def scripted_model(monkeypatch, failure, unanswered=("lunch", "dinner")):
    monkeypatch.setenv("PUBLICAI_API_KEY", "test-key")
    monkeypatch.setenv("APERTUS_BASE_URL", ORIGIN)
    monkeypatch.setenv("APERTUS_MODEL", "scripted")

    def reply(payload, language):
        if any(word in payload["redacted_text"] for word in unanswered):
            if isinstance(failure, Exception):
                raise failure
            return failure
        verdict = "no_indicators_detected" if "breakfast" in payload["redacted_text"] else "suspicious"
        return json.dumps({"proposed_verdict": verdict, "rationale": "Scripted.", "supported_evidence_ids": []})

    monkeypatch.setattr(model, "_call", reply)


def fraction(rates, name):
    return rates[name]["count"], rates[name]["total"]


@pytest.mark.parametrize("failure,status", [
    (TimeoutError(), "timed_out"), (RuntimeError(), "failed"), ("not json", "invalid_output")])
def test_unanswered_cases_are_reported_apart(run_split, monkeypatch, failure, status):
    scripted_model(monkeypatch, failure)
    report = run_split("--model", "--provider-origin", ORIGIN)
    assert report["model_statuses"] == {"success": 3, status: 2}

    groups = report["groups"]
    assert {name: group["cases"] for name, group in groups.items()} == {
        "model_answered": 3, "rules_fallback": 2, "all": 5}
    assert fraction(groups["model_answered"]["rates"], "scam_missed") == (0, 2)
    assert fraction(groups["rules_fallback"]["rates"], "scam_missed") == (1, 1)
    assert fraction(groups["all"]["rates"], "scam_missed") == (1, 3)
    assert fraction(groups["model_answered"]["rates"], "legit_false_alarm") == (0, 1)
    assert "rates" not in report  # no unlabelled rate that mixes the groups

    paired = report["comparison_on_model_answered"]
    assert paired["cases"] == 3
    assert fraction(paired["rules"]["rates"], "scam_missed") == (1, 2)
    assert fraction(paired["rules+model"]["rates"], "scam_missed") == (0, 2)


def test_a_run_where_the_model_never_answers_has_no_model_rate(run_split, monkeypatch):
    scripted_model(monkeypatch, TimeoutError(), unanswered=("",))  # "" is in every message
    report = run_split("--model", "--provider-origin", ORIGIN)
    assert report["groups"]["model_answered"] == {"cases": 0, "verdict_counts": {}, "rates": {}}
    assert report["groups"]["rules_fallback"]["cases"] == 5
    assert report["comparison_on_model_answered"]["cases"] == 0


def test_rules_only_report_keeps_its_shape(run_split):
    report = run_split()
    assert report["mode"] == "rules" and "groups" not in report
    assert report["verdict_counts"]["scam"] == {
        "suspicious": 1, "uncertain": 0, "no_indicators_detected": 2, "errors": 0}
    assert fraction(report["rates"], "scam_missed") == (2, 3)
