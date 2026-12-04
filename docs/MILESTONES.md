# Milestones: Three-Person Delivery Plan and Scope Gates

**Dates Friday 4 / Saturday 5 December 2026. All listed build milestones are targets, not completed work.** Hacking start at 12:00 Friday and code freeze at 14:00 Saturday are from participant handoff; recheck at venue. Public event listing gives 10:00 start Friday.

## M0: Before adding code (all three, immediately)

- Confirm challenge choice, mandatory feature/integration requirements and swiyu relevance with actual TCS partner.
- Confirm allowed use of pre-event materials, dataset and screenshots, repository publicity, AI-use disclosures, deadlines and submission URL.
- Choose GitHub owner and visibility; add real team GitHub collaborators after obtaining correct handles.
- **Ebrima** shows existing UI and expected HTTP behavior; agree `API_CONTRACT.md`.
- **William** accepts or revises proposed data/campaign/evaluation scope.
- Define seed dataset policy: synthetic only initially, keep any partner material private and licensed.
- Acceptance: one agreed technical contract, named owners and one page of confirmed/unconfirmed requirements.

## Friday target slots

| Time | Gate | Owner and dependencies | Pass criterion | Recovery |
|---|---|---|---|---|
| 12:00-14:00 | M1: honest core analysis | Venkat; Ebrima can continue UI independently | `POST /analyses` returns real extracted indicators, 3-state verdict + action on scam and benign text | Deterministic Python only, no model |
| 14:00-16:30 | M2: bounded evidence/AI | Venkat | Tool statuses genuinely recorded; model if available, forced timeout fallback | Disable provider, keep truthful evidence-only result |
| 12:00-17:00 (parallel) | M3: connect member UI | Ebrima + Venkat at agreed integration slot | Existing UI makes real API request and renders all verdict/error states | API mocked *labelled as frontend fixture* until connected |
| 15:00-19:00 (parallel) | M4: report persistence | William proposed | Opt-in creates minimized report, opt-out does not; duplicate click handled | SQLite with simple schema |
| 18:00-21:00 | M5: candidate campaign + analyst | William proposed + Ebrima | 3 related reports show reasons; analyst approval creates warning | Same domain exact-match clustering first |
| 21:00-22:00 | M6: stitched four-message demo | All | New fourth variant matches approved alert; benign lookalike avoids false confirmed alarm | Cut optional visual effects/screenshots, don't fake |

The community system is a separate branch behind stable API; **do not block Ebrima's UI on William's clustering implementation**. Run first integration after M1, not Friday night.

## Saturday slots

| Time | Gate | Owner | Pass criterion |
|---|---|---|---|
| 09:00-10:30 | M7 mentor feedback | All | Write and resolve top 1-2 partner corrections |
| 10:30-12:00 | M8 test/quality | Venkat+William; Ebrima accessibility | Record actual held-out test cases, privacy, API failures and latency; failing tests visible |
| 12:00-13:15 | M9 release prep | All | Clean checkout/restart, .env example, dependencies, no secrets, README, demo labels |
| 13:15-14:00 | M10 freeze/submit | Team lead | Link, final SHA, submitted proof; check official deadline |
| ~15:00 | M11 science fair | Demo owner | 30-sec and 2-min walkthrough from real working app |
| ~16:15 | M12 pitch and Q&A | Venkat and team | 3-min story + 2-min technical Q&A within allotted timing |

## Dependency critical path

```mermaid
flowchart LR
  A[Agree shared contract] --> B[Working submission and verdict]
  B --> C[Consent-based report]
  C --> D[Candidate campaign]
  D --> E[Analyst approval]
  E --> F[Fourth-message match]
  F --> G[Adversarial test]
  G --> H[Freeze and submit]
```

**UI parallel path:** UI -> consume stable analysis endpoint -> connect report -> analyst UI. **AI parallel path:** evidence/model -> validate -> integrate verdict. **Data parallel path:** reports -> matching -> approval -> alerts. All converge before M6.

## Scope discipline and decision rules

- If M1 not genuinely working by 16:00 Friday, **stop expansions**, help API integration and prioritize reliable offline demo.
- If model unavailable/slow, use deterministic evidence and honest `uncertain`; do not buy services until a real blocker is identified.
- If campaign logic delayed, exact-domain matching and one transparent template-similarity check can support a cautious candidate grouping; do not invent a semantic 'AI swarm'.
- If OCR delayed, user can manually paste screenshot text, clearly marked as limitation; do not claim support beyond actual implementation.
- If full public hosting delayed, show known-good local app in person, with no counterfeit live network calls.
- Do not add untested features after Saturday 12:00 unless fixing a blocking bug and retesting.
- Preserve explicit consent, no safe-guarantee, real check statuses, and accurate demo claims even under time pressure.

## Three-person integration standup prompts (every 60-90 min or before major merge)

1. What changed? Show the exact commit/branch.
2. What is blocking your module? What precise field/endpoint do you need?
3. Which test actually passed? What still fails?
4. Does the newest build support the four-message story better than the last known-good build?
5. Who owns the next integration and cutoff?

## Win-target criteria (not official scores)

- Technical: deterministic evidence ledger plus bounded model interpretation, visible status/failure handling.
- UX: a non-technical member knows what to do next without reading tool traces.
- Agentic depth: conditional tool choice tied to input, authentic provenance, validated model output.
- Originality: explicit cross-report reasons, review and feedback into next investigation.
- Impact: plausible pilot for TCS; no speculative user claims or deployment guarantees.
