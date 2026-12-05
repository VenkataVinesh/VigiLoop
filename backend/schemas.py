from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, StrictBool

MAX_TEXT = 20_000
MAX_EMAIL = 2_000_000  # real .eml files carry HTML and encoded attachments
Verdict = Literal["suspicious", "uncertain", "no_indicators_detected"]
EvidenceStatus = Literal["observed", "checked", "not_checked", "failed", "timed_out"]
ModelStatus = Literal["not_run", "success", "invalid_output", "failed", "timed_out"]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ScreenshotOcr(Strict):
    """How the member's own device read a screenshot. The image is never sent."""
    engine: str = Field(max_length=40)
    status: Literal["read", "no_text", "failed"]
    confidence: float | None = Field(default=None, ge=0, le=100)
    edited_by_member: StrictBool = False


class AnalysisRequest(Strict):
    channel: Literal["email", "sms", "whatsapp_paste", "url", "call_description", "screenshot"]
    text: str = Field(min_length=1)
    response_language: Literal["en", "de", "fr", "it", "auto"] = "en"
    # Consent to send *redacted* text to the hosted model. Separate from sharing a report.
    allow_external_model: StrictBool = False
    # Consent to send link domains (nothing else) to a public registration directory.
    allow_domain_lookup: StrictBool = False
    screenshot_ocr: ScreenshotOcr | None = None
    # True when the same message is only being explained again (language switch): not counted twice.
    repeat: StrictBool = False


class Evidence(BaseModel):
    id: str
    type: str
    label: str
    status: EvidenceStatus
    description: str
    source: str
    limitations: list[str] = []
    checked_at: str | None = None


class Indicator(BaseModel):
    type: Literal["domain", "phone", "iban", "pattern"]
    value: str


class MatchedAlert(BaseModel):
    id: str
    title: str
    reasons: list[str]
    # True when only the model judged a resemblance; no indicator or wording repeated.
    possible: bool = False


class Step(BaseModel):
    """One stage of the investigation, with its measured duration."""
    id: str
    label: str
    status: Literal["done", "skipped", "failed"]
    ms: int


class AnalysisResponse(BaseModel):
    analysis_id: str
    verdict: Verdict
    summary: str
    reasons: list[str]
    next_action: str
    tip: str | None = None
    evidence: list[Evidence]
    unverified: list[str]
    model_status: ModelStatus
    model_explanation: str | None = None
    redacted_text: str
    redaction_summary: list[str]
    report_eligible: bool
    shareable_indicators: list[Indicator]
    matched_approved_alert_ids: list[str]
    matched_alerts: list[MatchedAlert]
    steps: list[Step]
    elapsed_ms: int
    display_language: str = "en"


class ReportRequest(Strict):
    analysis_id: str = Field(max_length=64)
    consent: StrictBool
    consent_text_version: str | None = Field(default=None, max_length=40)


class AlertText(Strict):
    title: str = Field(min_length=3, max_length=120)
    advice: str = Field(min_length=3, max_length=500)


class RehearsalRequest(Strict):
    # Optional example of the message. Masked before use, sent to the model for this run only, never stored.
    sample: str = Field(default="", max_length=MAX_TEXT)
    allow_domain_lookup: StrictBool = False
    warning: AlertText | None = None  # the analyst's current draft, tested as written


class ListDecision(Strict):
    indicator: str = Field(min_length=3, max_length=300)
    action: Literal["add", "remove"]
    reason: str = Field(default="", max_length=500)


class TrendInput(Strict):
    source: str = Field(min_length=2, max_length=80)
    title: str = Field(min_length=5, max_length=200)
    url: str = Field(max_length=500, pattern=r"^https?://\S+$")
    summary: str = Field(default="", max_length=4000)


class TrendDecision(Strict):
    decision: Literal["publish", "dismiss"]
    alert: "AlertText | None" = None


class WatchRequest(Strict):
    """A warning the analyst prepares from an agency trend. Not shown to members until published."""
    topic: str = Field(max_length=60)
    title: str = Field(min_length=3, max_length=120)
    advice: str = Field(min_length=3, max_length=500)
    keywords: list[str] = Field(min_length=2, max_length=60)


class DecisionRequest(Strict):
    decision: Literal["approve", "reject", "hold"]
    reason: str = Field(default="", max_length=500)
    alert: AlertText | None = None
