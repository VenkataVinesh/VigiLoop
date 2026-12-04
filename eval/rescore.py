"""Score saved model replies again with the current rules and output filter. No model is called.

    python -X utf8 -m eval.rescore                  synthetic set, replies in eval/results/
    python -X utf8 -m eval.rescore PREPARED.json    TCS set, replies saved beside PREPARED.json

Writes counts to eval/results/rescored.json or rescored_tcs.json.
"""
import json
import sys
from pathlib import Path

from backend import model
from backend.verdict import apply_model
from eval import benchmark
from eval.tcs_models import counts


def verdicts(rows, replies):
    by_id = {r["id"]: r["content"] for r in replies}
    alone, hybrid, usable = [], [], 0
    for row in rows:
        content = by_id.get(row["id"])
        result = model.validate(content, set(row["ids"]))
        usable += bool(result)
        alone.append(benchmark.loose_verdict(content))
        hybrid.append(apply_model(row["rules"], result, set(row["rule_ids"])) if result else row["rules"])
    return usable, alone, hybrid


def main():
    models = {}
    if len(sys.argv) > 1:
        source = Path(sys.argv[1])
        rows = json.loads(source.read_text(encoding="utf-8"))["rows"]
        rows = [{**r, "label": "scam"} for r in rows]
        score, target = counts, "rescored_tcs.json"
        saved = [(p.stem.removeprefix("replies_"), json.loads(p.read_text(encoding="utf-8")))
                 for p in sorted(source.parent.glob("replies_*.json"))]
    else:
        rows = benchmark.prepare()
        score, target = (lambda r, v: benchmark.score(r, v)), "rescored.json"
        saved = []
        for path in sorted(benchmark.RESULTS.glob("*.json")):
            data = json.loads(path.read_text(encoding="utf-8"))
            if "replies" in data:
                saved.append((data["model"], data["replies"]))
    for name, replies in saved:
        usable, alone, hybrid = verdicts(rows, replies)
        models[name] = {"usable": usable, "model_alone": score(rows, alone), "rules_plus_model": score(rows, hybrid)}
        print(name, json.dumps(models[name]))
    summary = {"samples": len(rows), "rules": score(rows, [r["rules"] for r in rows]), "models": models}
    print("rules", json.dumps(summary["rules"]))
    (benchmark.RESULTS / target).write_text(json.dumps(summary, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
