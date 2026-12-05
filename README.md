# VigiLoop

> **One report. A safer community.**

A submission for the **TCS "Building Switzerland's Collective Digital Defense" challenge**, Swiss {ai} Weeks
Lausanne Hackathon, 4–5 December 2026. An independent hackathon prototype, not an official TCS service.

A member checks a suspicious email, SMS, link, screenshot or phone call and gets a cautious verdict, the
evidence behind it and what to do next. If the member agrees, a reduced report is shared. Related reports
form a candidate campaign, a human analyst approves a warning, and the next person is warned, even when the
scam returns in another language with a new address.

## The loop

```mermaid
flowchart LR
  M[Member submits] --> N[Mask personal data] --> E[Rules and published warnings]
  E --> A[Apertus reads masked text, with consent]
  A --> V[Verdict, evidence, next step]
  V -->|member consents| R[Reduced report]
  R --> C[3 related reports: candidate campaign]
  C --> H[Analyst approves; Apertus drafts]
  H --> W[Warning in EN, DE, FR, IT] --> E
```

## What it does

| For members | For analysts |
|---|---|
| One screen: paste a message or add a screenshot; a scam meter and one next step | Candidate campaigns with the reason they are grouped |
| Verdict `suspicious`, `uncertain` or `no_indicators_detected`, never "safe"; no invented percentage | Approve, hold for more reports, or reject |
| Warning signs marked in their own message; what could not be checked; the steps that ran | Warning wording drafted by Apertus, edited by a human |
| Read the result aloud, or send it (not the message) to someone they trust | Reports grouped only on evidence they share |
| "Already clicked or paid?" steps, and the latest approved warning on the start page | Count of reports behind each warning |
| Screenshots read on the member's own device | Nothing is published without approval |
| Separate consents: AI reading, web address check, report sharing; a one-tap deeper check | Approved warnings translated into DE, FR, IT |
| "Your reports": what your report led to | Count of later checks each warning matched |
| | **Agency trends**: daily news from 14 security agencies, grouped by scam type; "close to Switzerland" signals |
| | A 24-month horizon (trends next door, agency outlooks, yearly peaks, a staff calendar), each with its basis |
| | Warnings prepared before a scam arrives; an alert when member checks start to match |

**How Apertus is used:** it reads masked text and explains it in the member's language, recognises a
published scheme in a new language, drafts warnings and translates them. It can only make a verdict more
cautious, under fixed conditions, and the app still answers if it is unavailable.

## Quick start

Needs Python 3.12 and Node 22 or newer.

### API (Windows PowerShell, from the project root)

```powershell
python -m venv .venv
```
```powershell
.\.venv\Scripts\python -m pip install -r requirements.txt
```
```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Set `ANALYST_TOKEN` in `.env`. For the AI features also set the model key, base URL and model name
(settings in [`backend/README.md`](backend/README.md)). Without a key the rules still work.

```powershell
.\.venv\Scripts\python -m uvicorn backend.main:app --port 8000
```

On macOS or Linux use `.venv/bin/python`.

### Web UI (second terminal)

```powershell
Set-Content -Encoding ascii ui\.env.local "NEXT_PUBLIC_API_BASE_URL=http://localhost:8000"
```
```powershell
npm --prefix ui ci
```
```powershell
npm --prefix ui run dev
```

Open http://localhost:3000. Without `ui/.env.local` the UI runs in a clearly labelled demo mode.

### Try the loop

1. On `/`, open the demo examples. Check examples 1, 2 and 3 and share each report. Tick the Apertus box for the AI reading.
2. On `/analyst` (linked in the page footer), enter your analyst token, draft the warning, edit it and approve.
3. Check example 4 (a French variant with a new address), then open `/alerts`.
4. On `/analyst/trends`, prepare a warning from a trend (for example parcels), check example 1 on `/`, and
   see "Arrived in Switzerland" on the trends page. Publish it to warn members.

All demo messages are synthetic.

The analyst can also **rehearse** a candidate: Apertus imagines how 30 synthetic members would react, asks those
at risk again with and without a warning, and may rewrite it once. It is advisory, not a measurement, and the
warning comparison is weak ([details](MASTER.md)).

The analyst page also ranks the queue by reports and rehearsal exposure, keeps a staff scam list of reported
addresses, and has an Agency trends page from which an analyst can publish a prepared warning.
Another motoring club plugs in with [one profile file](clubs/README.md).

### Tests

```powershell
.\.venv\Scripts\python -m pytest -q
```
```powershell
npm --prefix ui run build
```

## Offline hardening evaluation (5 December 2026)

| Set | Rules before → after |
|---|---|
| 80 development cases | Scam cases with no indicators 19 → 7 of 40. Legitimate uncertain 15 → 10 of 40. Zero false alarms in both runs. |
| 80 sealed synthetic cases | 5 of 40 scams marked suspicious and 10 of 40 with no indicators in both runs. Legitimate uncertain 15 → 13 of 40. The same refund confirmation was falsely flagged in both runs. |
| UCI legitimate SMS, 4,493 deduplicated English texts | 0 false alarms in both runs. 95% Wilson interval 0–0.085%. This measures old English SMS and does not cover real legitimate email. |

With Apertus on the same sealed set (single run), scams were 13 suspicious, 26 uncertain and 1 with no indicators
both with and without the hardening; legitimate messages were 3/21/16 without it and 3/22/15 with it. The
hardening is not a detection gain when the model is on.

The French demo variant still returns `suspicious` on local evidence. With a scripted model resemblance it shows one possible warning match in both versions. A resemblance without independent evidence now stays at `uncertain`. The full report gives counts, intervals, limitations and live-model replay commands. [Evaluation report](eval/holdout/RESULTS.md)

## Earlier measured results (single runs, 4–5 December 2026)

| Test | Result |
|---|---|
| 50 real phishing mails provided by TCS (rules were adjusted after seeing them) | Rules alone: 12 `suspicious`. Rules + Apertus: 38 `suspicious`, 11 `uncertain`, 1 with no indicators |
| 24 scam + 24 legitimate synthetic messages, with Apertus | Scams: 15 `suspicious`, 9 `uncertain`, 0 with no indicators; 0 false alarms |
| 30 hard legitimate synthetic messages | 1 false alarm, 1 wrong warning match |

False alarms on real legitimate mail have **not** been measured. Method, comparison with other models, and
what was changed after seeing results: [`MASTER.md`](MASTER.md#evaluation).

## Limits

A prototype: keyword rules that are easy to evade, pattern-based masking that misses names and postal
addresses, reputation only from one DNS block list, one shared analyst token, no rate limiting, machine translations not
reviewed by a native speaker. No submitted link is ever opened.

## Repository

| Path | Content |
|---|---|
| `backend/` | FastAPI service ([details](backend/README.md)) |
| `ui/` | Next.js web app ([details](ui/README.md), [integration notes](ui/INTEGRATION.md)) |
| `tests/`, `eval/`, `scripts/` | Tests, evaluation harnesses and count-only results, demo tools |
| `MASTER.md` | Architecture, policy, evaluation, limits |

## Team

Venkata Vinesh Kumar Reddy Atluri (backend, AI, integration), Ebrima Tunkara (UI and member experience),
William Dan.
