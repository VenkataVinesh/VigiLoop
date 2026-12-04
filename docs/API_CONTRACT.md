# VigiLoop Backend / Ebrima UI API Contract (proposed v1)

**Do not treat this as deployed. This document is for a shared agreement between Ebrima and backend owners before implementation.** Ebrima's UI already exists; inspect actual components/stack first and adapt with consent. The API field names and paths here are a starting contract, not organizer requirements.

Base URL locally: `http://localhost:8000`; frontend sets `NEXT_PUBLIC_API_BASE_URL`. Use JSON for text. If screenshot handling is implemented, use multipart `POST /api/v1/analyses/images` as an explicitly optional endpoint, not silently pass binary image content as ordinary text.

## 1. Analyze a communication

`POST /api/v1/analyses`

```json
{
  "channel": "sms",
  "text": "Your delivery is held. Pay CHF 2.90 at parcel-check.example",
  "response_language": "en"
}
```

- `channel`: `email|sms|whatsapp_paste|url|call_description`. `screenshot` only if upload endpoint is implemented.
- `text`: required nonempty UTF-8, bounded size. `response_language`: `en|de|fr|it|auto`, and translation support must be honestly implemented or language explicitly fallback to English.

`200` response (synthetic schema illustration):

```json
{
  "analysis_id": "example-a1",
  "verdict": "suspicious",
  "summary": "The message requests payment through an unverified delivery link.",
  "next_action": "Do not open that link. Check delivery through the official carrier app.",
  "evidence": [{
    "id": "ev-1", "type": "url_observed", "status": "observed",
    "description": "Message contains parcel-check.example", "source": "text_extractor",
    "limitations": ["Domain ownership not verified"]
  }],
  "unverified": ["Sender identity", "Domain ownership"],
  "model_status": "not_run",
  "report_eligible": true,
  "matched_approved_alert_ids": [],
  "elapsed_ms": null,
  "display_language": "en"
}
```

`elapsed_ms` is null **only in illustrative examples**; a real implementation should measure it or omit it. In real code never return invented check output. `model_status=not_run` means exactly no model call. Reputation unavailable -> evidence `not_checked` with reason; not a negative result. `verdict` enum: `suspicious|uncertain|no_indicators_detected`.

Errors use stable JSON: `{"error":{"code":"UNSUPPORTED_CHANNEL","message":"Please paste the text from the screenshot."}}`. Choose error codes for `INVALID_INPUT`, `PAYLOAD_TOO_LARGE`, `UPSTREAM_UNAVAILABLE`, `RATE_LIMITED`, and `UNSUPPORTED_MEDIA`. For upstream model failure, prefer a valid `200` evidence-only assessment if it can be justified; otherwise explicit `503`, never a fake verdict.

## 2. Share a minimized community report

`POST /api/v1/reports`

```json
{ "analysis_id": "example-a1", "consent": true }
```

Server retrieves its own analysis data (not a client-supplied verdict) and applies minimization. Result example:

```json
{
  "report_id": "example-r1",
  "status": "accepted",
  "community_message": "Thank you. Your report is now part of the community review process.",
  "candidate_campaign_ids": []
}
```

No report if consent is missing/false. Analysis ID should expire and be single-ownership/session scoped in real implementation. Never expose private reports via public GET API.

## 3. Candidate campaigns (analyst area)

`GET /api/v1/campaigns?status=candidate` -> list minimal `id, status, report_count, reasons, last_seen`. Evidence details should be access-controlled. Campaign creation is driven by genuine matching of consented reports; do not accept client-provided fake cluster counts.

## 4. Analyst decision (demo role must be labelled)

`POST /api/v1/campaigns/{id}/decisions`

```json
{ "decision": "approve", "reason": "Shared suspicious domain and repeated delivery-fee pretext." }
```

Approval or rejection changes server-side status, records action time, and on approval creates alert. Use auth in any non-demo deployment; hackathon demo must visibly label simulated identity. Never grant an LLM this endpoint.

## 5. Public/member warning feed

`GET /api/v1/alerts` returns **approved, not revoked** alerts with `id, title, advice, indicator_summary, approved_at, evidence_summary`. No private raw input or contributor identity.

## 6. Health and connectivity

`GET /health` -> `{"status":"ok","service":"vigiloop-api"}` after a real running server responds. Optional readiness status: model optional not required for overall app readiness.

## 7. UI states Ebrima needs

Input/channel selection, submit/loading, parse error, OCR manual correction if image path, verdict with `suspicious/uncertain/no_indicators_detected`, explanation, source statuses, unverified items, suggested next action, external model unavailable (not dangerous panic), report-consent UI, report receipt, community alerts, analyst candidate/approved/rejected states. Never use green 'safe' banner. Have high-contrast accessible design and large primary action button.

## 8. Contract-freeze checklist

- [ ] Ebrima has shared the actual UI framework/components and endpoint expectations.
- [ ] Backend owner and Ebrima agree fields, sample fixtures, async/loading flow and error states.
- [ ] William agrees reports/campaign payload and storage schema.
- [ ] A single committed contract document is approved before independent coding.
- [ ] At least one manual integration test passes in Ebrima's actual frontend.

See `docs/contracts/analysis-request.example.json` and `analysis-response.example.json` for machine-readable illustrations; these are NOT schema validators or executed outputs.
