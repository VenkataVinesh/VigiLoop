# UI → backend API proposal (for Venkat)

> **Field-by-field comparison with `docs/API_CONTRACT.md` and the decisions needed: see
> [CONTRACT_MAPPING.md](CONTRACT_MAPPING.md).** This file describes the UI's current demo-mode shapes.

**Status: proposal from the UI, not agreed.** Endpoints come from PROJECT_CONTEXT.md §E; field names are
the UI's suggestion. Source of truth for the shapes: `src/lib/api/types.ts`. Once `docs/API_CONTRACT.md`
is agreed, the UI changes only that file and `client.ts`.

| Method | Path | Request | Response |
|---|---|---|---|
| POST | `/api/v1/analyses` | `AnalysisRequest` | `AnalysisResponse` |
| POST | `/api/v1/reports` | `ReportRequest` | `ReportResponse` |
| GET | `/api/v1/campaigns` | – | `CampaignListResponse` |
| POST | `/api/v1/campaigns/{id}/decisions` | `CampaignDecisionRequest` | `CampaignDecisionResponse` |
| GET | `/api/v1/alerts` | – | `Alert[]` |
| GET | `/health` | – | `HealthResponse` |

## What the UI relies on

- `verdict` ∈ `suspicious | uncertain | no_indicators_detected` — the UI owns the headline text per verdict.
- `reasons[]`, exactly one `next_action`, `limitations[]` — plain-language, already redacted.
- `evidence[]` with `status` ∈ `observed | checked | not_checked | failed | timed_out`.
  `not_checked` items are shown under "What we could not check".
- `shareable_indicators[]` — **exactly** what a report would store; shown to the member before consent.
- `matched_alert` with `reasons[]` — why it matches an approved warning.
- `language` + `translation` (`provider: "apertus"`, `status: not_needed | translated | unavailable | failed`).
  The UI sends the member's `language`; please return reasons/next action in it via Apertus, or say it didn't.
- Errors: non-2xx with `{ "detail": "..." }` (FastAPI default). Timeout on the UI side: 20 s.
  The UI shows "The service answered with an error (code N)" in the member's language, followed by
  `detail` as sent, because it cannot translate free text.

## Open questions

1. Field names OK? Anything the verdict engine can't provide honestly?
2. CORS: allow `http://localhost:3000` (and the demo host).
3. Screenshots: the UI reads the text ON THE DEVICE (Tesseract.js) and sends only that text as `content`,
   checked and corrected by the member. The image is never uploaded, so no `multipart/form-data` is needed.
   New optional request field `screenshot_ocr` (see `ScreenshotOcr` in `src/lib/api/types.ts`):
   `{ engine: "tesseract.js", status: "read" | "no_text" | "failed", confidence?: 0–100, edited_by_member }`.
   Could the backend use it for the "Text read from the screenshot" evidence line, plus a limitation that
   recognition can misread letters in web addresses? OK to add to the schema?
4. Privacy text shown in backend mode: "Your message is sent to the VigiLoop service to be checked. It is
   not shared with other members unless you choose to afterwards." — please confirm it's true for your
   implementation (and add "personal details are removed before any AI call" once it is).
5. Consent: UI sends `consent_text_version` (`2026-12-04.v1`); store it with the report?
6. Analyst auth: demo only (banner says so). OK for the hackathon?
7. Live updates: the UI re-fetches on load/refresh; no push channel needed.
8. ~~Error codes~~ Answered: the contract already defines `{"error": {"code", "message"}}`; see CONTRACT_MAPPING.md §3.
   Original question: could errors also carry a machine-readable `code`, e.g. `{ "detail": "...", "code": "check_expired" }`?
   The UI already has DE/FR/IT text for `consent_required`, `check_expired`, `campaign_not_found`,
   `already_decided` and `approval_fields_required` (see `src/lib/api/errors.ts`).
