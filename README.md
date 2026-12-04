# VigiLoop

> **One report. A safer community.**

**Status: DESIGN / DOCUMENTATION ONLY. No application has been implemented.**

A proposed submission for the **TCS 'Building Switzerland's Collective Digital Defense' challenge**, Swiss {ai} Weeks Lausanne Hackathon, 4-5 December 2026. VigiLoop is an independent hackathon prototype, not an official TCS service.

VigiLoop helps a member check a suspicious email, SMS, URL, screenshot or description of a phone call; gives a cautious evidence-backed assessment and an actionable next step; and uses privacy-conscious reports to identify candidate scam campaigns. An analyst can review and approve an early warning that subsequent investigations may consult.

## Start here

1. **`CLAUDE.md`** - essential instructions automatically loaded by Claude Code.
2. **`PROJECT_CONTEXT.md`** - complete canonical context, assumptions, architectural decisions, team plan, deliverables and gates.
3. **`docs/ARCHITECTURE.md`** - comprehensive system and detailed node-by-node architecture.
4. **`docs/NORMALIZATION.md`** - complete content ingestion, parsing, normalizing and privacy process.
5. **`docs/EVIDENCE_TOOLS.md`** - verifiable evidence adapters and bounded agent orchestration.
6. **`docs/API_CONTRACT.md`** - frozen proposed HTTP contract for Ebrima's existing UI (coordinate changes before coding).
7. **`docs/MILESTONES.md`** - dependencies, scope cuts, event timing and ownership.
8. **`docs/TEAM_AND_AGENTS.md`** - human team roles, Claude subagents, worktrees, task and review loops.
9. **`docs/SECURITY_AND_TESTS.md`** - safety, evaluation, quality gates and incident handling.
10. **`docs/DEMO_AND_PITCH.md`** - live demonstration and judge Q&A.
11. **`docs/SOURCES_AND_DECISIONS.md`** - provenance, verified versus provisional statements and decision log.

The architecture diagrams are editable Mermaid files in `docs/diagrams/`. The JSON examples in `docs/contracts/` are **design contract examples, not real outputs**.

## Team

- **Venkat**: proposed backend / AI orchestration / integration and pitch technical defense.
- **Ebrima**: frontend / member experience (UI work already in progress). **Do not replace or overwrite Ebrima's UI.**
- **William**: proposed reports/campaign-matching/database/evaluation owner; confirm with William.

No GitHub usernames for Ebrima or William have been confirmed. Do not invent collaborators or add users without verified handles.

## Immediate action sequence

- Confirm TCS requirements, scope, demo data restrictions, source licenses, submission rules, repo visibility, and whether swiyu is mandatory.
- Exchange `docs/API_CONTRACT.md` with Ebrima **before backend implementation**; map the existing frontend to the contract.
- Assign non-overlapping ownership to each team member. Create feature branches/worktrees and avoid simultaneous edits to shared contracts.
- Prioritize a reliable member investigation, followed by explicit reporting, candidate campaign linking, analyst approval and fourth-message replay.
- Record only real test results. Keep an offline demo path.

## Non-goals for the first shipping slice

Real WhatsApp provider integration, live voice/deepfake classification, unrestricted web browsing, claiming swiyu verifies arbitrary messages, autonomous public warnings, custom ML model training, Kubernetes, Kafka and speculative accuracy scores.

## Event

- Public listing: 4 Dec 2026, 10:00 to 5 Dec 2026, 18:00, Unlimitrust Campus, Prilly. Participant handoff reports a **14:00 Saturday code freeze**, **15:00 science fair** and **16:15 pitch**. Reconfirm briefing-specific times at the venue.

## GitHub setup

Suggested new repository: `VenkataVinesh/vigiloop`, **private until the event's publication/submission rules are confirmed**. This folder is ready for the initial documentation commit; no remote push is implied by these files.

## Safety and honesty

Never state a suspicious message is guaranteed safe. Use `suspicious`, `uncertain`, `no_indicators_detected`, explicitly qualify incomplete checks, never fabricate model/tool outputs or human approvals, minimize personal data, and distinguish simulated fixtures from live results.
