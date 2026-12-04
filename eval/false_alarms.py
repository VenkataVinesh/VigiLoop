"""False alarms on hard legitimate messages, with one parcel-scam warning already published.

    .venv\\Scripts\\python -X utf8 -m eval.false_alarms            rules only
    .venv\\Scripts\\python -X utf8 -m eval.false_alarms --model    with Apertus (uses your key)
"""
import json
import os
import sys
import tempfile
from collections import Counter
from pathlib import Path

os.environ["VIGILOOP_DB"] = os.path.join(tempfile.mkdtemp(), "false_alarms.db")

from backend import campaigns, store  # noqa: E402
from backend.normalize import normalize  # noqa: E402
from backend.schemas import AnalysisRequest  # noqa: E402
from backend.verdict import analyze  # noqa: E402
from eval.legit_cases import LEGIT  # noqa: E402
from scripts.demo_messages import REPORTS  # noqa: E402


def main() -> None:
    use_model = "--model" in sys.argv
    for text in REPORTS:
        n = normalize("sms", text)
        with store.connect() as db:
            campaign = campaigns.add_report(db, n.indicators, n.tokens, n.signals)[2]
    with store.connect() as db:
        campaigns.decide(db, campaign, "approve", "evaluation", {
            "title": "Beware of fake parcel fees",
            "advice": "Messages ask you to pay a small parcel fee through a link. Do not pay; check with the carrier."})
    verdicts, statuses, warned, flagged = Counter(), Counter(), [], []
    for channel, language, text in LEGIT:
        with store.connect() as db:
            result, _ = analyze(AnalysisRequest(channel=channel, text=text, allow_external_model=use_model), db)
        verdicts[result.verdict] += 1
        statuses[result.model_status] += 1
        if result.matched_alerts:
            warned.append(text)
        if result.verdict == "suspicious":
            flagged.append(text)
    summary = {"mode": "rules+Apertus" if use_model else "rules", "messages": len(LEGIT),
               "no_indicators_detected": verdicts["no_indicators_detected"], "uncertain": verdicts["uncertain"],
               "suspicious_false_alarms": verdicts["suspicious"], "false_warning_matches": len(warned),
               "model_status": dict(statuses)}
    name = "false_alarms_model.json" if use_model else "false_alarms_rules.json"
    (Path(__file__).parent / "results" / name).write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summary, indent=2))
    for text in flagged:
        print("FLAGGED:", text)
    for text in warned:
        print("MATCHED WARNING:", text)


if __name__ == "__main__":
    main()
