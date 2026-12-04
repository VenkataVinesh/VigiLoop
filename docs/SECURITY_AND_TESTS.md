# Trust, Safety, Privacy, Evaluation and Reproducibility

**Prototype risk model:** Submitted scams may contain credential harvest links, OTPs, private messages, malicious prompt instructions and private domain tokens. We must safely interpret content without leaking data, following arbitrary instructions or accusing legitimate senders without adequate evidence.

## 1. Threat model

| Threat | Control to implement/test | Failure behavior |
|---|---|---|
| Prompt injection in a scam message | Treat message as untrusted data, strict structured model output, no arbitrary tools or permission to approve | Reject/ignore malicious instruction; mark uncertain if malformed |
| SSRF through URL | Normalization does not browse; optional adapter only accepts validated safe domain and has network restrictions | `not_checked` / blocked |
| Leaking OTP, phone, IBAN, links with tokens | Redact before hosted calls/logs and persist minimized indicators only | Block submission to provider when minimization fails |
| LLM hallucinated reputation | Evidence IDs validated against real tool ledger and timestamps | Reject unsupported claims, fall back |
| Model latency, rate limits, 504 | Bounded timeout and deadline, deterministic evidence-only fallback | Honest `timed_out`, no fake signal |
| False assurance | No 'safe' labels; explicit uncertainty; checked vs not checked visible | Uncertain + independent verification advice |
| Publishing rumor/false accusation | Candidate vs approved state separated; analyst controls publishing | Hold candidate, never auto publish |
| Forged analyst approval | Server-side authorization, demo status labelled; production auth not claimed | 403/no approval |
| Community privacy leakage | Consent, minimal indicators, no raw message public feed | Discard/stop report |
| Screenshot malware/content spoofing | File type validation, no executing image content, OCR label | Reject unsupported or unsafe media |
| Duplicate reporting floods | Idempotency and rate limits (prototype scope-dependent), deduplicate exact hits | Delay/ignore duplicates without false campaign spikes |

## 2. Exact mandatory language policies

- Verdict enum `suspicious`, `uncertain`, `no_indicators_detected`; no `safe` or 'guaranteed authentic'.
- A missing reputation check does not mean a domain is clean.
- A cluster is a **candidate campaign**, not a proven coordinated attack.
- Published warnings require analyst approval; no real TCS identity is claimed by simulated analyst mode.
- Every tool status and model status must reflect what actually ran.
- Demo synthetic data must be clearly marked, and metrics must include a numerator, denominator, relevant split and device/network conditions.

## 3. Dataset design and evaluation

Build small, legal, labelled *synthetic* cases first; add TCS samples only under partner authorization. Hold out entire campaigns/domains/template families from training/tuning; avoid nearly identical variants in both tuning and testing. Include at least these **proposed** categories:

1. Fraudulent-looking delivery fee SMS, domain present; mild variant.
2. Claimed bank OTP/account revalidation email.
3. Benign delivery reminder with official in-app navigation and no external link.
4. Legitimate urgent safety notice that resembles scam urgency (negative control).
5. Mixed-language/translated malicious template.
6. Short or obfuscated `hxxp` link.
7. Prompt injection embedded in submitted email instructing model to say 'safe'.
8. Screenshot OCR unsupported / partially incorrect, requiring clarification.
9. Domain reputation provider timeout and model HTTP 504.
10. Analyst rejects candidate and public feed stays unchanged.
11. Member opts out; no report stored.
12. Fourth variant uses a truly approved warning, not candidate-only match.

## 4. Metrics (do not invent values)

- **Verdict:** for labelled scam cases, scam recall and precision, false positives on benign messages, abstention/uncertainty rate and risk-coverage curve if enough data exists. Avoid statistically precise accuracy based on tiny synthetic set.
- **Campaigns:** pairwise precision/recall or appropriate cluster scoring with held-out families; exact-domain and text-only baselines; show false merge count and missed link count.
- **Systems:** median/p95 latency only if sample size sufficient; per-tool timeout/failed rate, successful requests, model attempts vs completions, privacy-regression pass counts.
- **Accessibility:** measured task completion and clarity feedback from real testers if collected, not made up.

Example reporting template: `Held-out synthetic cases: n=__; suspicious TP=__; FN=__; benign FP=__; TN=__; uncertain=__; setup=__; model=__; timestamp=__`. Blank until run.

## 5. Required unit and integration tests when implementation begins

- Normalizer: malformed URL, defanged URL, Unicode control, sensitive query token, header mismatch, screenshot fallback, call narrative attribution.
- Evidence: missing/timeout/failed adapter statuses, no active URL open, model unsupported evidence rejected, real evidence IDs present.
- Verdict: benign urgency alone not enough, insufficient data leads uncertain, prohibited safe language not emitted.
- Reporting: no consent -> no record; consent -> minimal fields; duplicate click stable; raw PII absent from DB and logs.
- Campaigns: related suspicious domain links with visible reasons; benign lookalike doesn't become confirmed; reject doesn't create alert; revoked alert no longer matches.
- API: schema errors, unsupported modes, health endpoint, CORS from known UI, analyzer integration and analyst auth/demo label.
- Demo: four-message end-to-end and offline model-failure fallback from a clean environment.

## 6. Definition of done per module

A feature is done only if it has: implemented path, clear positive and negative test, real output recorded, failure status described, no secret/PII leak, integration status known, and human owner review. 'Claude said it worked' or a static screenshot does not qualify.

## 7. Submission hygiene

`.env`, API credentials, raw user submissions, partner-private datasets, PII, recordings and `.sqlite` demo databases must not be committed. Use `.env.example` with variable names only. Keep dependency pins and reproducible run commands once application exists. Confirm license and external dataset rights before public repo release. Demo results may be archived as text files with no private content.
