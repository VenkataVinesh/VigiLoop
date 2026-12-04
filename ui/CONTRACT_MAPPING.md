# UI ↔ API contract: field-by-field comparison

**Status: for review by Venkat (and William for reports/campaigns). Nothing here changes `docs/API_CONTRACT.md`.**
Compares the proposed contract (`docs/API_CONTRACT.md`, `docs/EVIDENCE_TOOLS.md`, `docs/NORMALIZATION.md`,
`docs/contracts/*.json`) with what the UI actually uses today (`ui/src/lib/api/types.ts`, demo mode).

**Overall:** paths match (`/api/v1/...`). The verdict enum and the five evidence statuses match. Most other
differences are naming, and the UI will adapt to them. The UI keeps its internal types; a small adapter in
`ui/src/lib/api/client.ts` will map the backend's fields, so the screens don't change. A few things the UI
shows need a field the contract doesn't have yet. Those are listed under **Decisions needed** below.

Legend: **UI** = the UI adapts, no contract change · **Add** = UI asks for a new field · **Decide** = needs agreement.

## 1. `POST /api/v1/analyses` request

| Contract | UI today | Proposal | |
|---|---|---|---|
| `channel` | `submission_type` | Rename in UI. | UI |
| `text` | `content` | Rename in UI. | UI |
| `response_language`: `en\|de\|fr\|it\|auto` | `language`: `en\|de\|fr\|it` | Rename in UI. The UI always sends the member's chosen language, never `auto`. | UI |
| `screenshot` only with a multipart `POST /api/v1/analyses/images` | Text is read **on the device** (Tesseract.js); the member checks and corrects it; only text is sent, plus `has_screenshot` and `screenshot_ocr` `{engine, status, confidence, edited_by_member}` | Allow `channel: "screenshot"` with plain `text`, plus optional `screenshot_ocr`. No image endpoint is needed. This already meets NORMALIZATION's "show OCR confidence and let the member confirm/correct". | Decide (D1) |
| Not specified (review doc: model-processing notice/consent) | Privacy notice is shown before submitting; no field is sent | Agree the notice text for backend mode. Add a field only if consent for model processing is required. | Decide (D2) |

## 2. `POST /api/v1/analyses` response

| Contract | UI today | Proposal | |
|---|---|---|---|
| `analysis_id`, `verdict`, `next_action` | same | Match. | — |
| `summary` (one sentence) | `reasons[]` (list under "Why we say this") | The UI shows `summary` there. An optional `reasons[]` would be nicer if the engine has separate reasons. | UI (+ optional Add) |
| `evidence[].description` | `detail` | Rename in UI. | UI |
| `evidence[].type` (e.g. `url_observed`) | `label` (short heading such as "Links in the message") | The UI derives the heading from `type`, with its own DE/FR/IT text. **Needs the agreed list of `type` values.** | Decide (D3) |
| `evidence[].status`: `observed\|checked\|not_checked\|failed\|timed_out` | same five | Match. But the EVIDENCE_TOOLS table also uses `heuristic`, `no_match` and `parsed_only`. Please keep the wire values to these five (e.g. heuristic → `observed`, no match → `checked` with a description). | Decide (D3) |
| `evidence[].limitations[]`, `source` | not used | The UI shows per-item limitations under the item and accepts any `source` string. | UI |
| `unverified[]` | `limitations[]` ("What we could not check") | Rename in UI. | UI |
| `model_status`: `not_run\|success\|invalid_output\|failed\|timed_out` | not present (demo shows an "AI reading" evidence line) | The UI adds a calm status line, e.g. "AI reading: not run". Never alarming (contract §7). | UI |
| `report_eligible` | not present (report always offered) | The UI hides the report offer when it is `false`. | UI |
| `matched_approved_alert_ids[]` | `matched_alert {alert_id, title, reasons[]}` | The member needs the warning's **title and why it matched**. Option A: the UI looks up titles via `GET /alerts`, and the backend returns the `approved_alert_match` evidence item (EVIDENCE_TOOLS §7) with the matched indicators. Option B: add `matched_alerts[{id, title, matched_indicators[]}]`. | Decide (D4) |
| `display_language` | `language` | Rename in UI. If it differs from what was requested, the UI says the explanation is not available in that language. | UI |
| not present | `translation {provider, status, detail}` | Optional. It lets the UI label text as "translated by Apertus (machine translation)". Without it, the UI only shows the fallback notice. | Add, optional (D5) |
| not present | `shareable_indicators[]` | **Needed.** Before consent, the UI shows exactly what a report would store. The server should compute this with the same minimizer it uses for `POST /reports`. | Add (D6) |
| `elapsed_ms` | not used | Fine to omit or ignore. | — |
| not present | `created_at`, `engine` | The UI drops `created_at` and sets `engine` itself. | UI |

## 3. Errors

| Contract | UI today | Proposal | |
|---|---|---|---|
| `{"error": {"code", "message"}}` with `INVALID_INPUT`, `PAYLOAD_TOO_LARGE`, `UPSTREAM_UNAVAILABLE`, `RATE_LIMITED`, `UNSUPPORTED_MEDIA`, `UNSUPPORTED_CHANNEL`; `503` instead of a fake verdict | Expects FastAPI `{detail}`; codes only for demo errors | The UI adopts this format and shows each code in the member's language. This answers open question 8 in `API_PROPOSAL.md`. | UI |
| Report and decision errors not listed | Demo has: consent missing, analysis expired, already decided, campaign not found | Suggested codes: `CONSENT_REQUIRED`, `ANALYSIS_EXPIRED`, `ALREADY_DECIDED`, `NOT_FOUND`. | Decide (D7) |

## 4. `POST /api/v1/reports`

| Contract | UI today | Proposal | |
|---|---|---|---|
| `{analysis_id, consent: true}` | `consent: {share_minimized_report: true, consent_text_version}` | The UI sends `consent: true`. Suggest an optional `processing_policy_version` (the column already exists in ARCHITECTURE's `reports` table) carrying the consent text version the member saw (`2026-12-04.v1`). | UI (+ small Add) |
| `status: "accepted"` | not present | The UI shows the receipt on `accepted`. Which other values exist (duplicate/retry)? | Decide (D7) |
| `community_message` | not used | The UI shows its own receipt in the member's language. | UI |
| `candidate_campaign_ids[]` | `candidate_campaign_id` (unused) | Rename in UI. | UI |
| not present | `related_report_count` ("2 similar reports, including yours, are waiting for review") | Impact feedback (review doc: "Contribution feedback" is open). Without it, the UI says "grouped with similar reports" when the IDs are non-empty. | Decide (D8) |
| not present | `shared_indicators` (not used after sharing) | Drop. | UI |

## 5. `GET /api/v1/campaigns` (analyst)

| Contract | UI today | Proposal | |
|---|---|---|---|
| `?status=candidate`; items `id, status, report_count, reasons, last_seen` | All statuses in one list; `campaign_id` | Rename `id` in the UI. Proposal: no `status` parameter returns all states, since the analyst page shows candidate, approved and rejected. | UI + Decide (D9) |
| A "list" (exact shape not specified) | `{campaigns: [...], unclustered_reports}` | Accept a plain array. `unclustered_reports` is optional. | UI |
| not present | `shared_indicators[]` (analyst sees what links the reports), `first_seen`, `title` | **Needed for the analyst view:** the indicators (access-controlled analyst area) and `first_seen`. `title` can be built by the UI if missing. | Add (D9) |
| not present | `draft_alert {title, advice}`, `channels`, `languages` | The UI drafts the warning itself. Channels and languages already appear inside `reasons`. Drop all three. | UI |

## 6. `POST /api/v1/campaigns/{id}/decisions`

| Contract | UI today | Proposal | |
|---|---|---|---|
| `{decision, reason}` | `{decision, analyst_note?, alert?}` | Rename `analyst_note` → `reason` in the UI. | UI |
| Approval "creates alert" (text source not said) | Analyst writes or edits `alert {title, advice}` before approving | **Add `alert {title, advice}`, required on approve.** A human-reviewed warning text is what members see. | Add (D10) |
| Response not specified | `{campaign, alert}` | The UI only needs a 2xx and reloads the lists. | UI |

## 7. `GET /api/v1/alerts`

| Contract | UI today | Proposal | |
|---|---|---|---|
| `id, title, advice, approved_at` | `alert_id, title, advice, approved_at` | Rename `id` in the UI. | UI |
| `indicator_summary` | `indicators[]` (shown as chips) | Is it a string or a list? The UI can show either. | Decide (D11) |
| `evidence_summary` | not present | The UI shows it as small text. | UI |
| not present | `report_count` ("based on N reports"), `approved_by` | Optional `report_count`. The UI shows "demo analyst" itself. | Add, optional (D11) |

## 8. `GET /health`

The contract returns `{status, service}`. The UI's type has more fields, but no screen uses them, so the UI adopts the contract's shape.

## Decisions needed (for M0)

1. **D1 Screenshots:** OK to send `channel: "screenshot"` with on-device text and optional `screenshot_ocr`, with no image upload?
2. **D2 Privacy notice** for backend mode: exact wording, and whether a model-processing consent field is needed.
3. **D3 Evidence:** the list of `type` values, and the wire `status` limited to the five values.
4. **D4 Alert match details:** option A (look up by ID, plus an `approved_alert_match` evidence item) or option B (`matched_alerts[]` with title and matched indicators).
5. **D5 Translation info** (optional): `translation {provider, status}` in the response.
6. **D6 `shareable_indicators[]`** in the analysis response (needed for informed consent).
7. **D7 Error codes** for reports and decisions, and the possible report `status` values.
8. **D8 `related_report_count`** in the report receipt: show members a count, or only "grouped"?
9. **D9 Campaigns:** all statuses when there is no filter; add `shared_indicators[]` and `first_seen`.
10. **D10 Decisions:** `alert {title, advice}` required on approve.
11. **D11 Alerts:** format of `indicator_summary`; optional `report_count`.

Also open in `docs/REPOSITORY_SETUP_REVIEW.md`: confirm the versioned route (`/api/v1/analyses`, not `/analyses`), and CORS for the UI origin (`http://localhost:3000` in development).

## Contract §7 UI states: coverage today

All are covered except two. **External model unavailable** needs `model_status`, as in row 2 above. **Parse error** shows a generic message until `INVALID_INPUT` is mapped. Covered: channel selection, loading, OCR correction, the three verdicts (no green "safe"), explanation, source statuses, unverified items, next action, report consent and receipt, community alerts, and analyst candidate/approved/rejected.

## After agreement (UI work, no screen changes)

1. Add a wire-format adapter in `client.ts` for backend mode (renames, plus the defaults above).
2. Map the contract's error codes to DE/FR/IT text.
3. Add the `model_status` line and the `report_eligible` handling.
4. Test against Venkat's running API with the synthetic fixtures.
