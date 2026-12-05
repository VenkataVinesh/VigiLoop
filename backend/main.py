import hmac
import threading
import time
from typing import Literal

from fastapi import Depends, FastAPI, Header, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from . import campaigns, config, model, panel, store
from .i18n import t
from .normalize import normalize
from .schemas import (MAX_EMAIL, MAX_TEXT, AnalysisRequest, AnalysisResponse, DecisionRequest, RehearsalRequest,
                      ReportRequest)
from .verdict import analyze

TTL_SECONDS = 30 * 60
MAX_PENDING = 1000
pending: dict[str, tuple[float, list, list, list, str, str]] = {}  # analysis_id -> minimised data, memory only
pending_lock = threading.Lock()

app = FastAPI(title="VigiLoop API", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origin_regex=r"http://(localhost|127\.0\.0\.1)(:\d+)?",
                   allow_methods=["GET", "POST"], allow_headers=["Content-Type", "X-Analyst-Token"])


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str):
        self.status, self.code, self.message = status, code, message


def _error(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse({"error": {"code": code, "message": message}}, status_code=status)


@app.exception_handler(ApiError)
def api_error(request: Request, exc: ApiError):
    return _error(exc.status, exc.code, exc.message)


@app.exception_handler(RequestValidationError)
def invalid_input(request: Request, exc: RequestValidationError):
    fields = sorted({str(e["loc"][-1]) for e in exc.errors()})  # never echo submitted values
    return _error(422, "INVALID_INPUT", "Invalid or missing: " + ", ".join(fields))


@app.exception_handler(HTTPException)
def http_error(request: Request, exc: HTTPException):
    return _error(exc.status_code, "HTTP_ERROR", str(exc.detail))


def analyst(x_analyst_token: str = Header(default="")):
    """Demo-only authorisation with one shared token."""
    expected = config.get("ANALYST_TOKEN")
    if not expected:
        raise ApiError(503, "ANALYST_NOT_CONFIGURED", "Set ANALYST_TOKEN in .env")
    if not hmac.compare_digest(x_analyst_token.encode(), expected.encode()):
        raise ApiError(401, "UNAUTHORIZED", "Analyst token required")


@app.get("/health")
def health():
    return {"status": "ok", "service": "vigiloop-api", "model_configured": model.configured(),
            "analyst_configured": bool(config.get("ANALYST_TOKEN"))}


@app.post("/api/v1/analyses", response_model=AnalysisResponse)
def create_analysis(body: AnalysisRequest):
    limit = MAX_EMAIL if body.channel == "email" else MAX_TEXT
    if len(body.text) > limit:
        raise ApiError(413, "PAYLOAD_TOO_LARGE", f"Text is limited to {limit} characters.")
    if not body.text.strip():
        raise ApiError(422, "INVALID_INPUT", "Text is empty.")
    with store.connect() as db:
        response, n = analyze(body, db)
        if not body.repeat:
            campaigns.count_warned(db, response.matched_approved_alert_ids)
    if response.report_eligible:
        with pending_lock:
            now = time.monotonic()
            for key in [k for k, v in pending.items() if v[0] < now]:
                del pending[key]
            while len(pending) >= MAX_PENDING:
                del pending[next(iter(pending))]
            pending[response.analysis_id] = (now + TTL_SECONDS, n.indicators, n.tokens, n.signals, body.channel,
                                             response.display_language)
    return response


@app.post("/api/v1/reports")
def create_report(body: ReportRequest):
    if body.consent is not True:
        raise ApiError(400, "CONSENT_REQUIRED", "Nothing was shared.")
    with pending_lock:
        entry = pending.get(body.analysis_id)
    if not entry or entry[0] < time.monotonic():
        raise ApiError(404, "ANALYSIS_NOT_FOUND", "This analysis is unknown or expired. Please submit it again.")
    indicators, tokens, signals, channel, language = entry[1:]
    with store.connect() as db:
        report_id, status, campaign_id = campaigns.add_report(db, indicators, tokens, signals, channel,
                                                              body.consent_text_version)
        related = campaigns.report_status(db, report_id)["related_report_count"]
    return {"report_id": report_id, "status": status, "community_message": t(language, f"report.{status}"),
            "related_report_count": related, "candidate_campaign_ids": [campaign_id] if campaign_id else []}


@app.get("/api/v1/reports/{report_id}")
def get_report(report_id: str, language: Literal["en", "de", "fr", "it"] = "en"):
    try:
        with store.connect() as db:
            return campaigns.report_status(db, report_id, language)
    except KeyError:
        raise ApiError(404, "REPORT_NOT_FOUND", "Unknown report")


@app.get("/api/v1/campaigns", dependencies=[Depends(analyst)])
def get_campaigns(status: str | None = None):
    with store.connect() as db:
        return {"campaigns": campaigns.list_campaigns(db, status),
                "unclustered_reports": campaigns.unclustered_count(db)}


@app.post("/api/v1/campaigns/{campaign_id}/draft", dependencies=[Depends(analyst)])
def post_draft(campaign_id: str):
    """Apertus proposes warning wording from shared facts. Nothing is published."""
    try:
        with store.connect() as db:
            facts, fallback = campaigns.draft_facts(db, campaign_id)
    except KeyError:
        raise ApiError(404, "CAMPAIGN_NOT_FOUND", "Unknown campaign")
    draft = model.draft_warning(facts)
    return {**(draft or fallback), "source": "apertus" if draft else "template"}


@app.post("/api/v1/campaigns/{campaign_id}/rehearsal", dependencies=[Depends(analyst)])
def post_rehearsal(campaign_id: str, body: RehearsalRequest):
    """Synthetic personas react to the campaign and its warning. Nothing is stored or published."""
    if not model.configured():
        raise ApiError(503, "MODEL_NOT_CONFIGURED", "The rehearsal needs the AI model.")
    try:
        with store.connect() as db:
            facts, fallback = campaigns.draft_facts(db, campaign_id)
            published = campaigns.published_overlap(db, campaign_id)
    except KeyError:
        raise ApiError(404, "CAMPAIGN_NOT_FOUND", "Unknown campaign")
    sample = ""
    if body.sample.strip():
        sample = normalize("email" if "email" in facts["channels"] else "sms", body.sample).redacted
    result = panel.rehearse(facts, fallback, sample, body.warning.model_dump() if body.warning else None,
                            body.allow_domain_lookup, published)
    if not result:
        raise ApiError(502, "REHEARSAL_FAILED", "The AI model did not answer. Try again shortly.")
    return result


def _translate(alert: dict) -> list[str]:
    languages = list(model.LANGUAGE_NAMES)
    # One at a time: the model endpoint rejects bursts, and a rejected translation leaves the warning in English.
    results = [model.translate_warning(alert["title"], alert["advice"], lang) for lang in languages]
    found = {lang: text for lang, text in zip(languages, results) if text}
    if found:
        with store.connect() as db:
            campaigns.save_translations(db, alert["id"], found)
    return sorted(found)


@app.post("/api/v1/campaigns/{campaign_id}/decisions", dependencies=[Depends(analyst)])
def post_decision(campaign_id: str, body: DecisionRequest):
    try:
        with store.connect() as db:
            result = campaigns.decide(db, campaign_id, body.decision, body.reason,
                                      body.alert.model_dump() if body.alert else None)
            alert = next((a for a in campaigns.list_alerts(db) if a["id"] == result["alert_id"]), None)
    except KeyError:
        raise ApiError(404, "CAMPAIGN_NOT_FOUND", "Unknown campaign")
    except campaigns.Conflict as conflict:
        raise ApiError(409, "INVALID_TRANSITION", str(conflict))
    # Only the approved public wording is sent for translation, after the decision is stored.
    result["translated_to"] = _translate(alert) if alert else []
    return result


@app.get("/api/v1/alerts")
def get_alerts(language: Literal["en", "de", "fr", "it"] = "en"):
    with store.connect() as db:
        return {"alerts": campaigns.list_alerts(db, language)}
