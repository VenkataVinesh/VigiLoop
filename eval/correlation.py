"""Pairwise check of campaign grouping on the synthetic reports. No model, no network.

    .venv\\Scripts\\python -X utf8 -m eval.correlation
"""
import itertools
import json
import os
import tempfile
from pathlib import Path

os.environ["VIGILOOP_DB"] = os.path.join(tempfile.mkdtemp(), "correlation.db")

from backend import campaigns, store  # noqa: E402
from backend.normalize import normalize  # noqa: E402
from eval.cases import CAMPAIGN_REPORTS  # noqa: E402


def main():
    ids = []
    with store.connect() as db:
        for _, text in CAMPAIGN_REPORTS:
            n = normalize("sms", text)
            ids.append(campaigns.add_report(db, n.indicators, n.tokens, n.signals)[0])
            db.commit()
        assigned = dict(db.execute("SELECT id, campaign_id FROM reports").fetchall())
    truth = [group for group, _ in CAMPAIGN_REPORTS]
    found = [assigned[i] for i in ids]
    count = {"true_pairs_linked": 0, "true_pairs_missed": 0, "false_merges": 0, "correctly_separate": 0}
    for a, b in itertools.combinations(range(len(ids)), 2):
        same = truth[a] == truth[b] != "-"
        linked = found[a] is not None and found[a] == found[b]
        key = ("true_pairs_linked" if linked else "true_pairs_missed") if same else (
            "false_merges" if linked else "correctly_separate")
        count[key] += 1
    summary = {"reports": len(ids), "true_campaigns": len(set(truth) - {"-"}),
               "candidates_formed": len({f for f in found if f}), **count}
    print(json.dumps(summary))
    out = Path(__file__).parent / "results"
    out.mkdir(exist_ok=True)
    (out / "correlation.json").write_text(json.dumps(summary, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
