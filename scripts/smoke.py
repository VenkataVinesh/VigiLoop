"""End-to-end run over real HTTP with synthetic messages and a throwaway database.

    .venv\\Scripts\\python -m scripts.smoke            rules only
    .venv\\Scripts\\python -m scripts.smoke --model    also calls Apertus (uses your key)
"""
import json
import os
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request

os.environ["VIGILOOP_DB"] = os.path.join(tempfile.mkdtemp(), "smoke.db")
os.environ.setdefault("ANALYST_TOKEN", "smoke-demo-token")  # in-process server, throwaway database

import uvicorn  # noqa: E402

from backend import config, model  # noqa: E402
from backend.main import app  # noqa: E402
from scripts.demo_messages import FOURTH, LOOKALIKE, REPORTS  # noqa: E402

PORT = 8765
USE_MODEL = "--model" in sys.argv


def call(path, body=None, analyst=False):
    headers = {"Content-Type": "application/json"}
    if analyst:
        headers["X-Analyst-Token"] = config.get("ANALYST_TOKEN")
    request = urllib.request.Request(f"http://127.0.0.1:{PORT}{path}", headers=headers,
                                     data=None if body is None else json.dumps(body).encode())
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


def analyse(name, text):
    result = call("/api/v1/analyses", {"channel": "sms", "text": text, "allow_external_model": USE_MODEL})
    print(f"{name:10} verdict={result['verdict']:22} model={result['model_status']:14} "
          f"alerts={len(result['matched_approved_alert_ids'])} ms={result['elapsed_ms']}")
    if result["model_explanation"]:
        print("           model says:", result["model_explanation"])
    return result


def check_model():
    payload = {"channel": "sms", "redacted_text": "Pay the fee now at [link: parcel-check.example]",
               "evidence": [{"id": "ev-1", "status": "observed", "description": "The message asks for a payment."}]}
    started = time.perf_counter()
    try:
        content = model._call(payload)
    except urllib.error.HTTPError as error:
        print("Apertus HTTP error", error.code, error.read()[:300].decode(errors="replace"))
        return
    except Exception as error:
        print("Apertus call failed:", type(error).__name__, error)
        return
    print(f"Apertus replied in {time.perf_counter() - started:.1f}s, "
          f"passes validation: {model.validate(content, {'ev-1'}) is not None}")
    print("raw reply:", content[:600])


def main():
    server = uvicorn.Server(uvicorn.Config(app, port=PORT, log_level="warning"))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    while not server.started:
        time.sleep(0.05)
    try:
        print(call("/health"))
        if USE_MODEL:
            check_model()
        campaigns = []
        for number, text in enumerate(REPORTS, 1):
            analysis = analyse(f"report {number}", text)
            shared = call("/api/v1/reports", {"analysis_id": analysis["analysis_id"], "consent": True})
            campaigns = shared["candidate_campaign_ids"]
        print("candidate campaign:", campaigns)
        analyse("4th before", FOURTH)
        decision = call(f"/api/v1/campaigns/{campaigns[0]}/decisions",
                        {"decision": "approve", "reason": "Demo: shared domain"}, analyst=True)
        print("decision:", decision["status"])
        analyse("4th after", FOURTH)
        analyse("lookalike", LOOKALIKE)
    finally:
        server.should_exit = True
        thread.join(5)


if __name__ == "__main__":
    main()
