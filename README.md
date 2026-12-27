# VigiLoop

VigiLoop helps motoring club members check suspicious messages for warning signs and lets human analysts turn consented, reduced reports into shared warnings.

[![CI](https://github.com/VenkataVinesh/VigiLoop/actions/workflows/ci.yml/badge.svg)](https://github.com/VenkataVinesh/VigiLoop/actions/workflows/ci.yml)
![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs)
![Apertus 1.5 70B](https://img.shields.io/badge/Apertus-1.5%2070B-FF0000)
![Languages](https://img.shields.io/badge/languages-EN%20·%20DE%20·%20FR%20·%20IT-FFEB00)

An independent hackathon prototype for the TCS challenge "Building Switzerland's Collective Digital Defense" (Swiss {ai} Weeks Lausanne, 4-5 December 2026), not an official TCS service.

![VigiLoop member check result showing warning signs, next steps, and reduced report fields](docs/screenshots/member-check.jpg)

*The message and `.example` address shown in the screenshot are synthetic.*

```bash
npm --prefix ui ci
npm --prefix ui run dev
```

Starts the web app at `http://localhost:3000` in synthetic demo mode (requires Node 22+). See [Quick start](#quick-start) to run the FastAPI backend and optional Apertus model calls.

For the system map, message path, invariants, and trade-offs, read [ARCHITECTURE.md](ARCHITECTURE.md).

[Architecture](ARCHITECTURE.md) | [How it works](#how-it-works) | [Screens](#screens) | [Quick start](#quick-start) | [Results](#measured-results) | [Trust](#built-to-be-trusted) | [Limits](#limits)

---

## The problem

Scams change faster than warnings spread. A member who gets a suspicious message has to guess, and what one person
works out rarely protects the next.

## What VigiLoop does

A member checks an email, SMS, WhatsApp message, link, screenshot or phone call and gets a cautious verdict, the
evidence behind it and one next step. If the member agrees, a reduced report is shared. Related reports form a
campaign, a human analyst approves a warning, and the next person is warned, including when the scam returns in
another language with a new address (shown as a *possible* match).

| 🔎 Check | 🤝 Share | ✅ Approve | 📣 Warn | 🔭 Anticipate |
|---|---|---|---|---|
| A verdict with evidence, never “safe” | With consent, reduced data only | A person approves every warning | Warnings in four languages | News from 14 official sources |

## Screens

**Member: one screen, a meter without invented percentages, and what to do now**

<p align="center"><img src="docs/screenshots/member-check.jpg" width="720" alt="Check result: warning signs found, what to do now, and what sharing would include"></p>

| Analyst queue | Agency trends |
|---|---|
| <img src="docs/screenshots/analyst-queue.jpg" alt="Analyst queue with ordering, grouped reports and the reason for grouping"> | <img src="docs/screenshots/agency-trends.jpg" alt="Agency trends with rising scam types, sources and latest items"> |

*All messages and addresses in the screenshots of reports are synthetic.*

## How it works

```mermaid
flowchart LR
  subgraph Member
    A[Message or screenshot] --> B[Mask personal data]
    B --> C[Rules and approved warnings]
    C --> D[Verdict, evidence, next step]
  end
  C -. consent .-> L[Address check]
  C -. consent .-> M[Apertus reads masked text]
  D -- consent --> R[Reduced report]
  subgraph Analyst
    R --> K[3 related reports: campaign]
    K --> P[Optional rehearsal]
    P --> H{Analyst decides}
    T[Agency trends] --> H
  end
  H -- approve --> W[Warning in EN, DE, FR, IT]
  W --> C
```

### Where Apertus works

| Job | Limit on its power |
|---|---|
| Reads the masked message and explains it in the member's language | Can only make a verdict more cautious, under fixed conditions |
| Recognises a published scheme in a new language or with a new address | Shown as “possible”, never as proof |
| Drafts a campaign warning and translates the approved wording | An analyst edits and approves; translations are labelled |
| Imagines how 30 invented members would react to a campaign | Analyst only, advisory, not a measurement |

If the model is unavailable, the rules still answer and the screen says so.

## Features

| For members | For analysts |
|---|---|
| Paste text or add a screenshot, read on the device | Campaigns with the reason their reports are grouped |
| `suspicious`, `uncertain` or `no_indicators_detected` | Approve, hold for more reports, or reject |
| Warning signs marked in the message, and what could not be checked | Order the queue by priority, reports, last 24 hours, age or rehearsal exposure |
| Read the result aloud, or ask someone you trust | Rehearsal with 30 invented members, so a risky scam with fewer reports can move up |
| “Already clicked or paid?” steps and the latest approved warning | Staff list of reported addresses, numbers and accounts |
| “Your reports”: what your report led to | Agency trends: scam types from official sources, warnings prepared in advance |

**Other motoring clubs** can run their own copy with [one profile file](clubs/README.md) and their own database.
Sharing indicators between clubs is a possible next step and is **not built**.

## Quick start

Needs **Python 3.12** and **Node 22** or newer. Commands are for Windows PowerShell, from the project root; on
macOS or Linux use `.venv/bin/python`.

**1. API**

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Set `ANALYST_TOKEN` in `.env`. For AI features also set the model key, base URL and model name
([settings](backend/README.md)). No key is included in this repository. Without one the rules and the demo loop
still work; the Apertus reading, possible matches, the rehearsal and machine translation need a key.

```powershell
.\.venv\Scripts\python -m uvicorn backend.main:app --port 8000
```

**2. Web app** (second terminal)

```powershell
Set-Content -Encoding ascii ui\.env.local "NEXT_PUBLIC_API_BASE_URL=http://localhost:8000"
npm --prefix ui ci
npm --prefix ui run dev
```

Open http://localhost:3000. Without `ui/.env.local` the app runs in a clearly labelled demo mode.

### Try the loop in two minutes

1. On `/`, open **Demo examples**. Check examples 1, 2 and 3 and share each report.
2. On `/analyst` (linked in the footer), enter your token, draft the warning, edit it and approve.
3. Check example 4, a French variant with a new address (with a model key, tick the Apertus box for a possible match), then open `/alerts`.
4. On `/analyst/trends`, prepare a warning from a trend and publish it. Use specific watch words.

### Tests

```powershell
.\.venv\Scripts\python -m pytest -q
npm --prefix ui run build
```

117 backend tests; CI runs the tests, the UI build and lint on every pull request.

## Measured results

Single runs on 4–5 December 2026. **No model was trained**: we use Apertus as it is, with our own rules around it.

### 50 real phishing mails provided by TCS

| Setup | Suspicious | Uncertain | No indicators |
|---|---:|---:|---:|
| Rules only | 12 | 35 | 3 |
| **Rules + Apertus 1.5 70B** | **38** | **11** | **1** |
| Rules + Gemma 4 31B | 35 | 13 | 2 |
| Rules + Mistral Small 4 | 35 | 14 | 1 |

Rules were adjusted after seeing these mails, they are all scams (so false alarms cannot be measured), and these
runs predate the final hardening pass. The mails are not part of this repository.

### Harder, unseen and legitimate data

| Set | Result |
|---|---|
| 40 scam + 40 legitimate sealed synthetic messages, rules + Apertus | Scams: 13 suspicious, 26 uncertain, 1 with no indicators. Legitimate: 3 flagged, 22 uncertain, 15 clear |
| 4,493 deduplicated legitimate English SMS (UCI), rules only | 0 false alarms, 1,476 uncertain |

### Real official emails (one inbox, 5 December)

11 genuine emails (Google security alert, Google Play receipts, GitHub receipt, PayPal, LinkedIn, the event
organisers). Rules + Apertus: 0 suspicious, 9 uncertain, 2 no indicators. Before a fix found in this test
(“Refund Policy” in a footer counted as a refund lure), 3 were marked suspicious. Single run, small sample,
fix made after seeing these emails; the model's judgement can vary between runs.

Reading: VigiLoop rarely clears a scam, but is often unsure. Tuning on the development set did not change the
scam verdicts on the sealed set. False alarms on real legitimate **email** have not been measured.
Full method, intervals and model comparison: [`MASTER.md`](MASTER.md#evaluation) ·
[holdout report](eval/holdout/RESULTS.md).

## Built to be trusted

- **Three separate consents**, all off: AI reading, web address check, report sharing.
- **Data minimisation:** personal data is masked before any model call; reports hold indicators and fingerprints,
  not the message. Screenshots are read in the browser.
- **Submitted content is hostile data:** no submitted link is ever opened or fetched.
- **Human in the loop:** no warning is published without an analyst.
- **No false certainty:** no “safe” verdict and no invented probability. The meter places the needle in the
  TCS band that matches the kind of evidence found, without a number, because nothing we built measures a
  probability.

## Limits

This is a prototype. Keyword rules are easy to evade; pattern-based masking misses names and postal addresses;
address reputation relies on one DNS block list; there is one shared analyst token and no rate limiting;
translations are machine-made and not reviewed by a native speaker, and newer analyst screens are partly English
only. Agency news ships as a saved snapshot and is fetched on request. The rehearsal is imagined by a model, and
its warning comparison is too weak to show that a warning works.

## Repository

| Path | Content |
|---|---|
| [`backend/`](backend/README.md) | FastAPI service: masking, rules, verdicts, campaigns, rehearsal |
| `backend/intel/` | Agency sources, trends and prepared warnings |
| [`ui/`](ui/README.md) | Next.js app for members and analysts ([integration notes](ui/INTEGRATION.md)) |
| `tests/` | Automated backend tests |
| `eval/` | Benchmarks, sealed test set, count-only results |
| `scripts/` | Demo messages and helper tools |
| [`clubs/`](clubs/README.md) | Profile file for another club |
| [`MASTER.md`](MASTER.md) | Architecture, policy, evaluation and limits |

## Team

| | |
|---|---|
| **Venkata Vinesh Kumar Reddy Atluri** | Backend, AI and integration |
| **Ebrima Tunkara** | UI, member experience and agency trends |
| **William Dan** | Staff portal ideas and interface work |

---

<div align="center">

**One report. A safer community.**

</div>
