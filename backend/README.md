# VigiLoop backend

A member submits a suspicious message, gets a cautious verdict with evidence, and may opt in to share
minimised indicators. Related reports form a candidate campaign; an analyst approves a warning; later
messages are matched against approved warnings.

## Run (Windows PowerShell, from the project root)

```powershell
python -m venv .venv
```
```powershell
.\.venv\Scripts\python -m pip install -r requirements.txt
```
```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Fill in `.env`, then:

```powershell
.\.venv\Scripts\python -m uvicorn backend.main:app --port 8000
```

Interactive API docs: http://localhost:8000/docs. The web UI is in `ui/` (see `ui/INTEGRATION.md`).

| Setting | Meaning |
|---|---|
| `PUBLICAI_API_KEY` | Model key, for any OpenAI-compatible provider |
| `APERTUS_BASE_URL` | Provider base URL (use the event endpoint) |
| `APERTUS_MODEL` | `swiss-ai/Apertus-v1.5-70B` for the event setup |
| `APERTUS_TIMEOUT_SECONDS` | Default 8; 12 in the event setup |
| `ANALYST_TOKEN` | Demo analyst token |
| `VIGILOOP_DB` | Optional database path |
| `INTEL_REFRESH_HOURS` | Hours between automatic agency-feed refreshes; `0` (default) = only on request |
| `INTEL_MODEL_TAGGING` | `1` = Apertus tags recent agency items (costs model calls); default off: keyword rules |
| `INTEL_MODEL_MAX_ITEMS` | Most items Apertus tags per refresh (default 80, 8 per call) |

## Check

```powershell
.\.venv\Scripts\python -m pytest -q
```
```powershell
.\.venv\Scripts\python -X utf8 -m scripts.smoke --model
```

## Evaluate

```powershell
.\.venv\Scripts\python -X utf8 -m eval.benchmark
```
```powershell
.\.venv\Scripts\python -X utf8 -m eval.false_alarms
```
```powershell
.\.venv\Scripts\python -X utf8 -m eval.correlation
```

Add model names after `eval.benchmark` to compare models, or `--model` after `eval.false_alarms` (both use
your key). Architecture, results and limits: [MASTER.md](../MASTER.md#evaluation).

## API (base `http://localhost:8000`)

| Call | Body | Returns |
|---|---|---|
| `GET /health` | | status, `model_configured`, `analyst_configured` |
| `POST /api/v1/analyses` | `channel, text, response_language?, allow_external_model?, allow_domain_lookup?, screenshot_ocr?, repeat?` | `analysis_id, verdict, summary, reasons[], next_action, tip, evidence[], unverified[], model_status, model_explanation, redacted_text, redaction_summary, report_eligible, shareable_indicators[], matched_approved_alert_ids, matched_alerts[], steps[], elapsed_ms, display_language` |
| `POST /api/v1/reports` | `analysis_id, consent: true, consent_text_version?` | `report_id, status, community_message, related_report_count, candidate_campaign_ids` |
| `GET /api/v1/reports/{id}` | | `status, related_report_count, alert, checks_warned` |
| `GET /api/v1/campaigns` | header `X-Analyst-Token`; optional `status` | `campaigns[], unclustered_reports` |
| `POST /api/v1/campaigns/{id}/draft` | header | `title, advice, source` (`apertus` or `template`) |
| `POST /api/v1/campaigns/{id}/decisions` | header; `decision, reason?, alert?` | `id, status, alert_id, translated_to` |
| `GET /api/v1/alerts?language=en` | | approved warnings, with `checks_warned` and `machine_translated` |

- `channel`: `email`, `sms`, `whatsapp_paste`, `url`, `call_description`, `screenshot` (text read on the
  member's device; no image is accepted).
- Text limit: 20 000 characters; 2 000 000 for `email` (whole `.eml` files).
- `verdict`: `suspicious`, `uncertain`, `no_indicators_detected`. Never show a "safe" state.
- Errors: `{"error": {"code", "message"}}`. CORS allows any `localhost` port.
- A report that links several `candidate` campaigns merges them into the oldest one; the other ids are removed,
  along with their rehearsal counts, so run the rehearsal again if needed.
  A link that runs only through reports of a decided campaign, or reports matching one, does not merge candidates.
  A held, approved or rejected campaign is never merged. The new report joins the undecided campaign if their
  link does not rest only on reports that also match a decided one. Otherwise it joins the campaign where it
  matches the largest share of reports. This routing rule is a design choice, not tested on real reports.
  There is no separate review flag: the link is written
  into the `reasons` of the undecided campaign, or of the one the report joins if none is undecided. The decided
  campaign itself shows no note of it unless the report joins it.

## Analyst rehearsal

`POST /api/v1/campaigns/{id}/rehearsal` (analyst token) with `{"sample": "", "allow_domain_lookup": false,
"warning": null}`. Several model calls, about a minute. Returns imagined persona reactions; stores nothing.

## Staff queue, scam list and trend watch (analyst token)

- `GET /api/v1/campaigns` is ordered: open work first, then `priority.score` = number of reports plus up to 10
  points for the share of synthetic members at risk in the latest rehearsal (unvalidated weighting).
- `GET /api/v1/key-info`, `POST /api/v1/key-info/decisions` `{indicator, action: add|remove}`: a later check
  containing a listed entry is `suspicious`.
- `GET /api/v1/trends`, `POST /api/v1/trends` (typed in by staff), `POST /api/v1/trends/refresh` (reads the
  club profile's RSS feeds), `POST /api/v1/trends/{id}/draft`, `POST /api/v1/trends/{id}/decisions`
  `{decision: publish|dismiss, alert}`. Published advisories carry their source and never affect a verdict.

Other clubs: [clubs/README.md](../clubs/README.md).

## Agency trends (analyst)

Separate from the trend watch above, which lists individual announcements for a heads-up advisory: this
view counts patterns across many feeds and prepares warnings that are matched against member checks.

Public feeds from 14 Swiss, Austrian, French, Italian, EU, UK and US agencies (`backend/intel/sources.json`)
are fetched when an analyst presses Refresh, or on a schedule if
`INTEL_REFRESH_HOURS` is above 0. Only those addresses are ever fetched; no link inside them is opened. Each item keeps its
title, link and date and gets tags from a fixed list (scam type, channel, technique, target, country, "now" or
"outlook"): keyword rules always, Apertus for recent items when enabled. Trends are plain counts: last 30 days
against the 90 before, number of agencies and countries, "close to Switzerland" (seen in DE, AT, FR, IT or LI
but not in CH), shared member reports. Advisories for IT staff never feed a member trend.

The 24-month horizon combines trends seen next door (0–3 months), agency outlook items, yearly peaks (only
from sources with a full year of history) and a staff calendar (`backend/intel/horizon.json`). Each entry
states its basis and a confidence of low or medium; they are planning prompts, not predictions.

An analyst can prepare a warning from a trend (Apertus drafts title, advice and watch words). Members do
not see it. Member checks whose word fingerprints contain two watch words plus a request, pressure or unknown
link (or three watch words) are counted, keeping only the time and channel. When matches appear, the analyst
publishes it; it is then matched for members like any approved warning and translated.

| Call | Body | Returns |
|---|---|---|
| `GET /api/v1/intel/overview` | header | trends, horizon, prepared warnings, source status, counts |
| `GET /api/v1/intel/topics/{topic}` | header | agency items for one tag, e.g. `scheme:parcel_delivery` |
| `POST /api/v1/intel/refresh` | header | per-source fetch result |
| `POST /api/v1/intel/topics/{topic}/draft` | header | `title, advice, keywords, source` |
| `POST /api/v1/intel/watches` | header; `topic, title, advice, keywords` | prepared warning |
| `POST /api/v1/intel/watches/{id}/publish` | header; `title, advice` | published warning, `translated_to` |
| `POST /api/v1/intel/watches/{id}/dismiss` | header | dismissed warning |

```bash
.venv/bin/python -m backend.intel refresh     # fetch every feed now
.venv/bin/python -m backend.intel tag         # Apertus tagging (INTEL_MODEL_TAGGING=1)
.venv/bin/python -m backend.intel snapshot    # save backend/intel/snapshot.json for offline demos
```

An empty database is filled from `snapshot.json` (titles, links, dates and tags captured 5 December 2026;
no summaries), and each item from it is labelled as such.

## Limitations

- Keyword rules: English, with partial German, French and Italian. Easy to evade by rewording.
- Redaction is pattern based. Names outside greetings and postal addresses are not removed.
- No link is opened. Imitation of a few Swiss brand names is detected from the address and the sender name.
  With consent, at most four domain names are checked: registration date (RDAP, threshold 90 days,
  unvalidated) and Cloudflare's malware and phishing DNS block list. A new scam domain is often not listed yet.
- A match judged by Apertus is a resemblance, not proof, and is shown as possible.
- Translations are machine made and not reviewed by a native speaker.
- Fingerprints of words, phone numbers and accounts are hashes, not anonymisation.
- Demo authorisation is one shared token. No rate limiting. Pending analyses live in memory for 30 minutes,
  so run a single server process.
- Demo messages are synthetic.
- Agency trends count news items, not victims, and reflect what each agency chooses to publish. No usable
  feed was found for the Swiss NCSC (BACS), ENISA, Germany's BSI, the US FTC or CSIRT Italia. Keyword tags
  over-tag general articles. Trend and horizon thresholds are proposals, not validated.
