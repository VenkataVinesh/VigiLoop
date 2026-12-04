# VigiLoop | Canonical Hackathon Context and Master Decision Brief

**Version:** 1.0 | **Updated:** Friday, 4 December 2026 | **Status:** Prepared documentation, **NOT implemented or deployed**

> **Read this first in a new Claude session.** This is the complete project context for continuity; `CLAUDE.md` is the short always-loaded instruction sheet. Where this document and an official on-site briefing disagree, the official briefing wins. Update `docs/SOURCES_AND_DECISIONS.md` with evidence and a dated decision.

## A. Identity and goal

- Proposed brand: **VigiLoop**, tagline **One report. A safer community.** The name is provisional until team approval and any naming conflicts are checked. No affiliation endorsement from TCS is implied.
- Event: Swiss {ai} Weeks Lausanne Hackathon, 4-5 Dec 2026, Unlimitrust Campus, Route des Flumeaux 42, 1008 Prilly, Switzerland.
- Challenge: TCS, *Building Switzerland's Collective Digital Defense*.
- Goal: deliver a competitive, demonstrably functional prototype for **member-submitted scam investigation + community early-warning**, with a reproducible three-minute pitch. Aim to win; do not guarantee winning.
- Audience: TCS members (including older/non-technical people) and TCS analysts/reviewers.
- Human team of three: Venkat, Ebrima, William. Ebrima is already implementing UI; Venkat proposed backend, AI and integration; William proposed campaigns, data and evaluation. Confirm William's ownership.
- Tooling available: Claude, ChatGPT, Gemini, Cursor/Copilot/other coding assistance, but API quotas/availability/permissions are unknown. No automatic paid purchases. User can consider EUR 20-30 for a demonstrated blocker if needed.

## B. Primary challenge evidence (and its limits)

User-provided participant handoff (compiled from official handbook/emails, Nov 30 TCS Q&A) says:
- TCS vision: suspicious email, WhatsApp, SMS and links are assessed; voluntary reports feed collective warning systems.
- Cautious wording: never promise 'safe'; show clear next best action and what was or was not checked.
- TCS reaches roughly 1.65 million members; non-technical and older participants need accessible UI; English is a starter language; DE, FR, IT are desirable.
- Partner director wants clear submission-to-assessment flow.
- Official event judging is said to consider Technical Functionality & AI, User Experience, Agentic Depth, Originality & Fun Factor, Potential & Market Impact. Weights unknown; qualitative judging.
- A newly supplied live slide **'Build an honest verdict and a reason to report again'** shows four stages: (1) Member submits *email, SMS, link, screenshot, or call description*; (2) Verdict Engine gives an honest, easy-to-act-on assessment; (3) Community Layer treats each check as a reportable participation event and shows impact; (4) Early Warning surfaces waves before other members are targeted.
- Participant handoff reports Friday 12:00 hacking start, Saturday 14:00 repository/code freeze, 15:00 science-fair table visits, 16:15 three-minute pitch + two-minute Q&A. **Reconfirm** latest schedule and submission URL; public event listing separately gives Friday 10:00 start.
- TCS may provide scam examples, mostly email; allowed use and format must be verified at the venue. No raw partner samples in public git without permission.
- Swiyu e-ID integration and access requirements are **not confirmed**. It verifies digital credentials, not the truthfulness of arbitrary messages; do not imply otherwise.
- 8m45s live briefing audio was shared but has **not been reliably transcribed/verified**. Do not assert details from it. Collect accurate notes if permitted.

**Our design choices (not organizer mandates):** Next.js+Tailwind frontend (Ebrima already working; inspect actual stack), Python FastAPI backend, SQLite initially, a bounded evidence tool orchestrator, Apertus via Public AI if tested, indicator+text similarity, consented reduced reports, TCS analyst review, synthetic demo cases, offline fallback. Exact interfaces are proposed until Ebrima agrees.

## C. Product contract / judge story

> A member receives a suspicious delivery-payment message. VigiLoop extracts observable evidence and checks available approved sources. It returns `suspicious`, `uncertain` or `no_indicators_detected` with evidence status and a practical next action. The member can choose whether a minimized version contributes to collective defense. Three related reports appear in a candidate campaign with **why they're related**; a TCS analyst reviews it and approves a warning. A fourth, differently worded message can then match that **approved** alert. One legitimate lookalike must *not* automatically trigger a confirmed alert.

The candidate campaign detector is the main differentiator over generic chat-based scam analysis. If there is time, show community impact feedback after approval, with observed numbers only. No invented 'protecting 40,000 members' metric.

## D. Exact product stages

1. **SUBMIT:** supported `email`, `sms`, `whatsapp_paste`, `url`, `screenshot`, `call_description`. Live WhatsApp provider integration and voice/audio recognition are not required for a paste/call-description prototype. For screenshot, OCR/vision only if implementation exists; always offer manual text correction and state limitations.
2. **NORMALIZE:** intake validation, content-type/size checks, extraction/parse, canonical and display forms, PII filtering, language hints, indicator extraction, metadata/evidence origins, OCR confidence where available, temporary analysis store and safe prompt payload. See `docs/NORMALIZATION.md`.
3. **INVESTIGATE:** deterministic indicators, safe passive URL/domain checks if available, optional allowlisted reputation adapters, approved-alert lookup, contextual AI interpretation using a strictly bounded call. Each signal is `observed`, `checked`, `not_checked`, `failed`, or `timed_out`. See `docs/EVIDENCE_TOOLS.md`.
4. **VERDICT:** evidence-limited decision engine and explanation. No 'safe', no pseudo-precise probability. One clear action, readable by non-technical members, plus limitations.
5. **REPORT:** optional community contribution uses explicit consent; the analysis and participation event are not necessarily shared raw. Minimize sensitive data before persistence; if declined, no community record is created.
6. **CORRELATE:** compare sanitized suspicious indicators and patterns to propose candidate campaign clusters, with reasons and negative controls. Similarity does not prove a campaign.
7. **REVIEW:** analyst (authorized in real deployment; explicitly demo-auth in hackathon) accepts/rejects; public warnings only on approval. Prevent AI from self-approving.
8. **WARN + LOOP:** approved alert appears in member feed and is searchable by later investigations. Feedback page explains actual contribution impact if stored.

## E. Core architecture

```mermaid
flowchart TD
  A["Member UI - Ebrima"] --> B["API intake + size/type validation"]
  B --> C["Content normalization and PII minimization"]
  C --> D["Investigation orchestrator"]
  D --> E["Evidence tools + approved alert lookup"]
  D --> F["Apertus model if available"]
  E --> G["Evidence validation + policy verdict"]
  F --> G
  G --> H["Honest verdict + next best action"]
  H --> I{"Opt-in report?"}
  I -->|No| J["No shared report"]
  I -->|Yes| K["Minimized reports DB"]
  K --> L["Candidate campaign matching"]
  L --> M["Analyst review"]
  M --> N{"Approve warning?"}
  N -->|Yes| O["Approved warnings feed"]
  N -->|No| P["Reject / hold"]
  O --> E
```

Editable diagrams: `docs/diagrams/01-system.mmd`, `02-normalization.mmd`, `03-evidence.mmd`, `04-campaign.mmd`, `05-workstreams.mmd`.

**Interfaces:** proposed `POST /api/v1/analyses`, `POST /api/v1/reports`, `GET /api/v1/campaigns`, `POST /api/v1/campaigns/{id}/decisions`, `GET /api/v1/alerts`, `GET /health`. For request/response fields, see `docs/API_CONTRACT.md`. Do not change without agreement with Ebrima; his frontend exists already.

## F. Team parallelism / ownership

- **Ebrima, UI:** continue existing code; member input, result, evidence status, reports consent, community feed, analyst demo view. His framework/branch may already differ from this proposal: integrate the existing UI and ask for actual endpoints. Prioritize accessible text, clear states and error handling.
- **Venkat, backend/AI/integration:** Pydantic schemas, normalization, orchestrator, evidence validation, transparent AI adapter, API endpoints, integration and deployment. Must be able to explain each model call and deterministic rule.
- **William, data/correlation/tests (proposed):** SQLite tables, report privacy boundary, similarity/campaign grouping, approval and alert retrieval, test fixtures, evaluation metrics and incident logging. Confirm scope and dependencies with him.
- Shared contract interface is the handoff point. Use individual branches/worktrees; no one rewrites another owner's files. Merge via reviewed PR, test full path after each merge.
- For AI engineering, Claude subagents review narrow independent concerns; do not have autonomous agents all edit the same code. See `docs/TEAM_AND_AGENTS.md`. Human ownership and authorship stay accurate.

## G. Milestone gates (proposed; re-check clock onsite)

- **M0 (before code):** confirm required integrations, team ownership, sample permissions, API schema, no secrets in repo; Ebrima acknowledges contract.
- **M1 (Fri ~12-14):** typed message -> normalized indicators -> deterministic honest response; live manually tested, one benign example too.
- **M2 (Fri ~14-16):** evidence lookup, real statuses, bounded Apertus call if accessible, honest timeout fallback; model remains optional.
- **M3 (Fri ~16-18):** Ebrima UI connected, all agreed submission types represented, screenshot either working or plainly limited, call description text supported.
- **M4 (Fri ~18-20):** opt-in report -> minimized DB record; negative privacy test.
- **M5 (Fri ~20-21):** genuine candidate grouping with reasons, analyst review decision. No auto publishing.
- **M6 (Fri ~21-22):** first end-to-end 4-message demonstration, including a legitimate lookalike.
- **M7 (Sat ~09-10:30):** mentor feedback (check actual session), prioritized fixes.
- **M8 (Sat ~10:30-12):** held-out data, prompt-injection, latency, tool outage, privacy and correctness tests, record denominators.
- **M9 (Sat ~12-13:15):** docs, README instructions, recorded results, fresh local run and emergency backup.
- **M10 (Sat by reported 14:00):** final repo submission, verify URL + hash + timestamp; no last-minute scope growth.
- **M11/M12 (Sat ~15 and 16:15):** science-fair table demo, three-minute pitch + two-minute Q&A.

**Cut order if behind:** defer custom swiyu, paid reputation APIs, automatic email-in, advanced graph UI, multilingual output polish, live screenshots, additional LLM agents. Do *not* cut explicit privacy protection, honest statuses, a working verdict or basic integration. If campaigns incomplete, do not fake them; present reduced genuine functionality.

## H. Non-functional contract

- Security: untrusted content never drives shell commands, admin actions, browser navigation, privileged network calls or public alerts. Domain parsing alone is not active browsing.
- Privacy: remove PII before model use; avoid storing raw text; report sharing requires explicit consent and a separate endpoint. Public feed contains only approved indicators and advice.
- Reliability: bounded timeouts, independent of paid API availability; failed reputation checks are labelled as such; fallback is evidence-only / uncertain.
- Accessibility: older members, high contrast, large typography, consistent verb-led guidance, at most a few primary actions, no accidental 'safe'.
- Truthfulness: no simulated metrics disguised as observations; measure per-stage latency and actual checked cases; seeded synthetic examples labelled.
- Maintainability: minimal dependencies, stable schema, simple test harness, no speculative vector db or autonomous web crawler.

## I. What is not known / what cannot be claimed

- Prize stacking, exact jury names, judging weights, repository visibility, pre-event code and AI-use disclosure rules, data licenses, swiyu mandatory status, screenshot implementation, live model latency/quota, exact format of partner samples, whether TCS requires analyst or member login. Confirm at briefing.
- No guarantee that language-switch or screenshot OCR works; features only count once tested.
- No production compliance, accuracy certification or deployed services. Time estimates and performance targets are proposals only.
- No repo has been created or pushed by generating these local files. GitHub creation and collaborator invitations require correct access/action.

## J. One-page Claude execution protocol

**PLAN:** state task goal, affected contract, owner, risks, acceptance tests and fallback; make no unrelated refactor.

**BUILD:** (only after owner approval) implement minimal vertical slice with strict inputs and no unnecessary paid dependency.

**VERIFY:** run unit tests, integration fixture, negative case, privacy check; save actual command exit codes, samples and failures.

**CHALLENGE:** ask a read-only reviewer subagent to find weak evidence, accidental data retention, prompt injection and false certainty.

**ITERATE:** address concrete findings, rerun tests; if two attempts fail, isolate root cause and simplify. No infinite prompt retries.

**INTEGRATE:** obtain owner review for shared schema, merge non-overlapping PRs, retest from clean checkout; maintain a known-good demo state.

**REPORT:** precise files changed, tests actually executed, limitations, what to do next; never report a simulated integration as real.

## K. Quick references

- Official hackathon listing: https://ai-weeks.ch/events/lausanne-hackathon
- Organizer participant site: https://sites.google.com/kickstart-innovation.com/lausannehackathon2026
- TCS Q&A: https://luma.com/qa-TCS-30Nov26
- Apertus/Public AI Q&A: https://luma.com/qa-Apertus-PublicAI-1Dec26
- Claude Code best practices: https://code.claude.com/docs/en/best-practices
- Claude Code memory: https://code.claude.com/docs/en/memory
- Claude Code custom subagents: https://code.claude.com/docs/en/sub-agents
- Claude Code agent teams (experimental): https://code.claude.com/docs/en/agent-teams

`docs/SOURCES_AND_DECISIONS.md` explains which conclusions come from user-provided notes, observed presentation image, official web listing, and our own proposed engineering decisions.
