# VigiLoop Architecture

## Purpose

VigiLoop is a prototype anti-scam service for motoring club members and fraud analysts (an independent hackathon prototype for the TCS challenge, not an official TCS service). It runs a community loop: a member checks a suspicious message, optionally consents to share a reduced report, related reports cluster into a candidate campaign, and a human analyst approves a warning that protects later checks. Analysts can also track public agency feeds and test draft warnings against 30 synthetic personas before deciding.

## System Flow

```mermaid
flowchart LR
  accTitle: VigiLoop message and warning flow
  accDescr: A member submits text or on-device OCR text to the FastAPI backend, which redacts it, applies rule checks and optional consented domain or Apertus lookups, and returns a verdict. Consented reduced reports go to SQLite, cluster into campaigns, and wait for an analyst decision. Approved warnings are matched against later member checks and translated on a best-effort basis.

  OCR["On-device OCR (Tesseract.js)"] --> UI["Next.js UI"]
  UI -->|"POST /api/v1/analyses"| API["FastAPI (backend/main.py)"]
  API --> NORM["Parse and redact (normalize.py)"]
  NORM --> VERD["Verdict policy (verdict.py)"]
  VERD -. "consent" .-> LOOK["RDAP and DNS (lookup.py)"]
  VERD -. "consent, redacted" .-> LLM["Apertus (model.py)"]
  VERD -->|"verdict + evidence"| UI
  UI -->|"POST /api/v1/reports (consent)"| API
  API --> CMP["Dedupe and group (campaigns.py)"]
  CMP --> DB[("SQLite (store.py)")]
  DB -->|"approved alerts + scam list"| VERD
  AN["Analyst"] -->|"review, optional rehearsal"| CMP
  AN -->|"approve decision"| CMP
  CMP -. "approved text, best-effort" .-> LLM
```

## Folder Ownership

| Folder | Owns |
|---|---|
| [backend/](backend/) | FastAPI routes, text parsing and redaction, rule verdicts, optional RDAP/DNS lookups, Apertus client, SQLite persistence, campaign grouping, staff scam list, club profiles, and 30-persona synthetic rehearsal. |
| [backend/intel/](backend/intel/) | 14 public agency feeds (`sources.json`), offline cached `snapshot.json`, keyword and optional Apertus tagging, trend counts, 24-month horizon, and analyst-prepared watch-word warnings. |
| [backend/locales/](backend/locales/) | Machine-translated German, French, and Italian backend strings generated from `backend/strings_en.json`. |
| [ui/](ui/) | Next.js 16 web app (`/` member check, `/alerts`, `/analyst`, `/analyst/trends`), on-device Tesseract.js screenshot OCR (`ui/src/lib/ocr/`), API adapter (`ui/src/lib/api/`), and synthetic in-browser demo mock (`ui/src/lib/mock/`). |
| [clubs/](clubs/) | Profile JSON template (`example-club.json`) so another club can configure official domains, brand patterns, and RSS feeds. |
| [tests/](tests/) | Pytest suite covering API endpoints, request detection, staff scam list, trend watch, agency intel, and rehearsal logic. |
| [eval/](eval/) | Evaluation runners, synthetic benchmark and holdout sets, and JSON result files. |
| [scripts/](scripts/) | Synthetic demo messages, HTTP smoke runner against a throwaway SQLite file, and backend string translator. |
| [docs/screenshots/](docs/screenshots/) | Captured UI screenshots referenced by documentation. |

## Path of One Message

1. **Input and optional on-device OCR**: A member submits text or a screenshot on [ui/src/app/page.tsx](ui/src/app/page.tsx) via [ui/src/components/check/CheckFlow.tsx](ui/src/components/check/CheckFlow.tsx). Screenshots stay in the browser and are read by Tesseract.js in [ui/src/lib/ocr/readScreenshot.ts](ui/src/lib/ocr/readScreenshot.ts). [ui/src/lib/api/client.ts](ui/src/lib/api/client.ts) and [ui/src/lib/api/backend.ts](ui/src/lib/api/backend.ts) send the text to `POST /api/v1/analyses` in [backend/main.py](backend/main.py).
2. **Parse, redact, and extract**: `normalize()` in [backend/normalize.py](backend/normalize.py) unpacks email MIME for `email` submissions, repairs OCR-broken URL schemes, masks link paths and queries, emails, IBANs, card numbers, phone numbers, codes, and greeted names, and outputs rule signals, indicators (unverified domains plus 16-hex SHA-256 fingerprints of phone numbers and IBANs), and SHA-256 word fingerprints.
3. **Checks and verdict**: `analyze()` in [backend/verdict.py](backend/verdict.py) gathers evidence, optionally runs parallel RDAP domain-age and Cloudflare DNS blocklist checks for up to 4 domains via [backend/lookup.py](backend/lookup.py), checks the analyst scam list in [backend/staff.py](backend/staff.py), matches approved alerts in [backend/campaigns.py](backend/campaigns.py) and published watch warnings in [backend/intel/watches.py](backend/intel/watches.py), and computes `rule_verdict()`. With `allow_external_model` and a configured key, [backend/model.py](backend/model.py) runs `assess()` and optionally `match_scheme()` on redacted text; `apply_model()` can only increase caution.
4. **Pending state and consented share**: If `report_eligible` is true, [backend/main.py](backend/main.py) keeps only the minimised indicators, word fingerprints, signals, channel, language, and taxonomy topics in the in-memory `pending` map for 30 minutes (up to 1,000 entries). Clicking share in [ui/src/components/check/ReportPanel.tsx](ui/src/components/check/ReportPanel.tsx) calls `POST /api/v1/reports` with `consent: true`, handing the pending record to `add_report()` in [backend/campaigns.py](backend/campaigns.py).
5. **Storage and grouping**: `add_report()` deduplicates on a SHA-256 key of sorted indicators and word fingerprints, inserts a row in `reports` via [backend/store.py](backend/store.py), and runs `_group()`. Two reports link on any shared indicator, or on Jaccard word-fingerprint similarity of at least 0.5 (with at least 6 tokens) plus a shared request type. Three or more linked reports create a `candidate` campaign.
6. **Analyst review and decision**: An analyst opens [ui/src/app/analyst/page.tsx](ui/src/app/analyst/page.tsx) ([ui/src/components/AnalystReview.tsx](ui/src/components/AnalystReview.tsx)), sends `X-Analyst-Token` to `GET /api/v1/campaigns`, and may request an Apertus draft (`POST /api/v1/campaigns/{id}/draft`) or a 30-persona synthetic rehearsal in [backend/panel.py](backend/panel.py). Posting `approve`, `hold`, or `reject` to `POST /api/v1/campaigns/{id}/decisions` runs `decide()` in [backend/campaigns.py](backend/campaigns.py), logs the decision, inserts into `alerts` on approval (keeping indicators seen in at least 2 reports), and attempts best-effort translation of only the approved wording into DE, FR, and IT via `_translate()` in [backend/main.py](backend/main.py) (any missing or failed translation leaves the warning in English).

## Rules That Must Always Hold

- **No raw message text is stored**: [backend/store.py](backend/store.py) stores only domains, SHA-256 fingerprints, request types, taxonomy topics, channels, and timestamps (plus public agency feed items and analyst decisions). Screenshots are never uploaded ([ui/src/lib/ocr/readScreenshot.ts](ui/src/lib/ocr/readScreenshot.ts)).
- **Submitted links are never opened**: [backend/normalize.py](backend/normalize.py) only parses text. With consent, [backend/lookup.py](backend/lookup.py) queries only the registrable domain over RDAP and Cloudflare DNS over HTTPS.
- **Three separate opt-in consents**: `allow_external_model` and `allow_domain_lookup` default to `false` in `AnalysisRequest`; sharing a report is a separate `POST /api/v1/reports` call where `consent` is a required boolean and must be `true`, or the backend rejects it with 400 ([backend/schemas.py](backend/schemas.py), [backend/main.py](backend/main.py)).
- **Rules bound the model**: Only `suspicious`, `uncertain`, and `no_indicators_detected` verdicts exist (never "safe"). `apply_model()` in [backend/verdict.py](backend/verdict.py) can move at most one step toward caution, and to `suspicious` only when citing an allowed `local_rule` evidence ID from `escalation_ids()`. If a model rationale matches `BANNED` patterns (reassurance, `http(s)` links, or invented checks), `validate()` in [backend/model.py](backend/model.py) discards the entire rationale (setting it to `None`) while keeping the fixed verdict word.
- **Every warning requires human approval**: Rows enter `alerts` only through analyst decisions in [backend/campaigns.py](backend/campaigns.py), [backend/trends.py](backend/trends.py), or [backend/intel/watches.py](backend/intel/watches.py).
- **No silent fallback to demo data**: When `NEXT_PUBLIC_API_BASE_URL` is set in [ui/src/lib/api/client.ts](ui/src/lib/api/client.ts), backend errors are shown to the user rather than falling back to [ui/src/lib/mock/](ui/src/lib/mock/).
- **Official and shared hosts cannot be reported or listed**: [backend/normalize.py](backend/normalize.py) filters `OFFICIAL_DOMAINS`, `SHORTENERS`, and `SHARED_HOSTS` out of `indicators`, and [backend/staff.py](backend/staff.py) only lists indicators present in reports.

## Choices and Their Price

- **SQLite plus an in-memory `pending` map** ([backend/store.py](backend/store.py), [backend/main.py](backend/main.py)): Zero external database setup and simple transactions, at the price of requiring a single server process because pending analyses do not survive restarts or multiple workers.
- **Standard-library `urllib` and raw SQL** ([requirements.txt](requirements.txt)): Only 5 Python packages to install and audit, at the price of manual schema changes and blocking network I/O wrapped in `ThreadPoolExecutor` for lookups and feeds.
- **Regex redaction and keyword rules** ([backend/normalize.py](backend/normalize.py)): Fast, deterministic, and usable without a model key, at the price of missing names outside greetings and postal addresses, and being easy to evade by rewording.
- **Unsalted truncated SHA-256 fingerprints** ([backend/normalize.py](backend/normalize.py)): Enables matching on phone numbers, IBANs, and words without saving raw text, at the price of not being true anonymisation because known values hash identically.
- **Single shared `ANALYST_TOKEN` and no rate limiting** ([backend/main.py](backend/main.py)): Minimal prototype authentication via `hmac.compare_digest`, at the price of no per-analyst accounts, roles, or abuse throttling.
- **Bundled offline `snapshot.json` with manual refresh** ([backend/intel/service.py](backend/intel/service.py)): Agency trends work without live network access, at the price of stale cached items until an analyst runs Refresh or sets `INTEL_REFRESH_HOURS`.
- **On-device Tesseract.js OCR** ([ui/src/lib/ocr/readScreenshot.ts](ui/src/lib/ocr/readScreenshot.ts)): Keeps screenshot images off the server, at the price of loading WASM and four language models into the browser on first use and OCR errors the member must verify.
