# UI ↔ backend integration: what changed and how D1–D11 were answered

Existing screens and styling are kept;
demo (mock) mode still works when `NEXT_PUBLIC_API_BASE_URL` is unset.

## Run against the backend

1. Start the API from the project root (see `backend/README.md`). Set `ANALYST_TOKEN` in `.env`.
2. Create `ui/.env.local` with `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000`.
3. `npm run dev` in `ui/`, then open http://localhost:3000.

## Decisions

| # | Answer in the backend |
|---|---|
| D1 | `channel: "screenshot"` with on-device text and optional `screenshot_ocr`. No image is uploaded. |
| D2 | Two separate checkboxes, both off: `allow_external_model` and `allow_domain_lookup`. Sharing a report is a third consent. The notice wording in the UI is a draft for you to adjust. |
| D3 | Evidence carries a localised `label`. `status` is limited to the five agreed values. |
| D4 | Option B: `matched_alerts[{id, title, reasons[], possible}]`. `possible: true` means only Apertus judged a resemblance. |
| D5 | Not added. Translated warnings are flagged with `machine_translated` on `GET /alerts`. |
| D6 | `shareable_indicators[{type, value}]`, computed by the same code that stores the report. |
| D7 | Codes include `INVALID_INPUT`, `PAYLOAD_TOO_LARGE`, `CONSENT_REQUIRED`, `ANALYSIS_NOT_FOUND`, `REPORT_NOT_FOUND`, `CAMPAIGN_NOT_FOUND`, `INVALID_TRANSITION`, `UNAUTHORIZED`, `ANALYST_NOT_CONFIGURED`. Report `status`: `accepted` or `duplicate`. |
| D8 | `related_report_count` is returned and shown. |
| D9 | No `status` filter returns every state, with `shared_indicators`, `first_seen`, `title`, `channels`, `draft_alert`. |
| D10 | `alert {title, advice}` is accepted on approve. If omitted, a fixed template is used. |
| D11 | `indicators[]` (strings), `shared_indicators[]` (objects) and `report_count`. |

## New calls the UI uses

| Call | Purpose |
|---|---|
| `POST /api/v1/campaigns/{id}/draft` (analyst) | Apertus proposes warning wording; nothing is published. |
| `GET /api/v1/reports/{id}` | A member follows their own report: waiting, under review, published, not published. |
| `GET /api/v1/alerts?language=de` | Approved warnings in the member's language. |
| `GET /api/v1/intel/overview` and other `/api/v1/intel/*` calls (analyst) | Agency trends page `/analyst/trends`: trends, 24-month horizon, prepared warnings, sources. Backend mode only. |

## Files

New: `src/lib/api/backend.ts` (wire adapter), `src/lib/myReports.ts`, `src/components/MyReports.tsx`.

Changed: `src/lib/api/client.ts`, `types.ts`, `errors.ts`, `src/i18n/errorText.ts`, the four message files,
`src/components/AlertsFeed.tsx`, `AnalystReview.tsx`, `check/CheckForm.tsx`, `check/CheckFlow.tsx`,
`check/ReportPanel.tsx`, `check/VerdictResult.tsx`.

## Combined with the minimal check screen (`feat/minimal-check-ui`)

Kept from it: the single narrow check screen, type chips, screenshot drop, the scam meter, one dark
"what to do now" box with sharing inside it, and warning signs marked in the member's own message.

Changed while combining, and why:

- Text can be pasted again; a screenshot fills the same box (phone calls and links have nothing to photograph).
- The meter shows no percentage. The engine computes none, so the needle has fixed positions.
- The list of what gets shared sits above an "Agree and share" button.
- "What we could not check" and the Apertus consent box are back.
- The Warnings page stays in a two-item menu; the analyst page is linked in the footer and gained "Hold".
- Added: read aloud, "ask someone I trust", "already clicked or paid?", latest warning on the start page.

## Visible additions

- Two visible consent checkboxes, for Apertus and for the web address check, backend mode only.
- "Run a deeper check" on a result without warning signs when a check was left off; the text above the button
  says what is sent, and pressing it allows both.
- Web addresses broken by screenshot reading (for example "hups://") are repaired before the member sees the text.
- "How we investigated": the steps that ran, with measured milliseconds.
- "Your reports": what happened to what the member shared, and how many later checks matched the warning.
- "Warn someone": shares the approved warning text with the device share sheet or clipboard.
- Analyst: token sign-in (kept in the tab's session storage) and "Draft with Apertus".

German, French and Italian strings are machine translated and not reviewed by a native speaker.
