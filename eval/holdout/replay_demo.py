"""Compare the exact UI example with a scripted, offline provider."""

import json
import re
import sqlite3
import sys
from pathlib import Path
from unittest.mock import patch

ROOT = Path.cwd()
if (ROOT / ".env").exists():
    raise SystemExit("Use a credential-free scratch checkout.")

sys.path.insert(0, str(ROOT))
from backend import campaigns, model
from backend.normalize import normalize
from backend.schemas import AnalysisRequest
from backend.store import SCHEMA
from backend.verdict import analyze


def example(id_):
    source = (ROOT / "ui/src/lib/demo/examples.ts").read_text(encoding="utf-8")
    match = re.search(fr'id: "{re.escape(id_)}"[^}}]*?type: "([^"]+)"[^}}]*?content:\s*("(?:[^"\\]|\\.)*")',
                      source)
    return match[1], json.loads(match[2])


def model_reply(system, user, **_):
    if "same scheme" in system:
        return '{"matching_warning_id":"w1"}'
    return '{"proposed_verdict":"uncertain","rationale":"Verify independently.","supported_evidence_ids":[]}'


def check(db, channel, text, model_enabled):
    response, normalized = analyze(AnalysisRequest(channel=channel, text=text, response_language="fr",
                                                     allow_external_model=model_enabled), db)
    return {
        "verdict": response.verdict,
        "matches": [{"title": match.title, "possible": match.possible} for match in response.matched_alerts],
        "model_status": response.model_status,
        "signals": normalized.signals,
    }


with sqlite3.connect(":memory:") as db:
    db.row_factory = sqlite3.Row
    db.executescript(SCHEMA)
    example_four = example("customs-sms-fr")
    before_approval = check(db, *example_four, False)
    for id_ in ("parcel-sms-en", "parcel-wa-de", "parcel-email-it"):
        channel, text = example(id_)
        n = normalize(channel, text)
        with db:
            campaign_id = campaigns.add_report(db, n.indicators, n.tokens, n.signals, channel)[2]
    with db:
        campaigns.decide(db, campaign_id, "approve", "Offline verification", {
            "title": "Synthetic parcel warning", "advice": "Check in the original carrier app.",
        })
    with patch.object(model, "configured", return_value=True), patch.object(model, "complete", side_effect=model_reply):
        results = {
            "example4_before_approval": before_approval,
            "example4_after_approval_model_off": check(db, *example_four, False),
            "example4_after_approval_scripted_match": check(db, *example_four, True),
            "scheme_only_control_scripted_match": check(
                db, "sms", "Vignette : des frais sont en attente pour votre véhicule. "
                "Payer ici : https://vignette-neuf.example/regler", True,
            ),
        }
    print(json.dumps(results, ensure_ascii=False, indent=2))
