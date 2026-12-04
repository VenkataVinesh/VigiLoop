r"""Run models on redacted payloads prepared by eval/tcs/analyse.py. All TCS samples are scams.

    .venv\Scripts\python -X utf8 -m eval.tcs_models PREPARED.json MODEL [MODEL ...]

Message text and replies stay beside PREPARED.json, outside the repository; only counts are saved here.
"""
import json
import sys
import time
from pathlib import Path

from backend import model
from backend.verdict import apply_model
from eval import benchmark


def main():
    source = Path(sys.argv[1])
    rows = [{**r, "label": "scam"} for r in json.loads(source.read_text(encoding="utf-8"))["rows"]]
    out = Path(__file__).parent / "results" / "tcs.json"
    summary = json.loads(out.read_text(encoding="utf-8")) if out.exists() else {"samples": len(rows), "models": {}}
    summary["rules"] = counts(rows, [r["rules"] for r in rows])
    for name in sys.argv[2:]:
        result = benchmark.run_model(rows, name)
        replies = result.pop("replies")
        (source.parent / ("replies_" + name.replace("/", "_") + ".json")).write_text(
            json.dumps(replies, ensure_ascii=False), encoding="utf-8")
        valid = [model.validate(r["content"], set(row["ids"])) for row, r in zip(rows, replies)]
        summary["models"][name] = {
            "run_at": time.strftime("%Y-%m-%dT%H:%M:%S%z"), "usable": result["usable"], "errors": result["errors"],
            "median_s": result["median_s"], "p95_s": result["p95_s"],
            "model_alone": counts(rows, [benchmark.loose_verdict(r["content"]) for r in replies]),
            "rules_plus_model": counts(rows, [apply_model(row["rules"], v, set(row["rule_ids"])) if v else row["rules"]
                                              for row, v in zip(rows, valid)]),
        }
        out.write_text(json.dumps(summary, indent=1), encoding="utf-8")
        print(name, json.dumps(summary["models"][name]), flush=True)


def counts(rows, verdicts):
    keys = {"suspicious": "suspicious", "uncertain": "uncertain", "no_indicators_detected": "missed", None: "no_answer"}
    return {label: sum(v == key for v in verdicts) for key, label in keys.items()}


if __name__ == "__main__":
    main()
