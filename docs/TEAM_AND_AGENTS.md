# Human Team, Claude Code Agent Workflow and Iterative Verification

**Human team of 3; AI agents are assistants, not GitHub contributors.** Build parallelism around ownership and stable interfaces. A coding assistant cannot replace the owner's responsibility to test and explain code to judges.

## 1. Ownership and separate worktrees

| Human | Suggested workstream | Main files | Outputs | Boundary |
|---|---|---|---|---|
| Ebrima (confirmed UI) | UI / usability / analyst screens | Existing frontend files, UI tests | Accessible submission, result, opt-in, analyst demo | Don't overwrite his existing work |
| Venkat | API, normalizer, evidence/orchestrator, integration | `backend/api`, `backend/normalization`, `backend/investigator`; contracts after agreement | Verified evidence-backed API and integration | Must explain model vs rules |
| William (proposed, confirm) | Reports, storage, campaign matching, tests | `backend/reports`, `backend/campaigns`, `tests/fixtures` | Opt-in reports, match reasons, analyst flow | No changes to Ebrima's UI without coordination |

Suggested future directories only. The current deliverable has **no backend/frontend source code**. Keep one verified default branch. Work on `feat/member-ui`, `feat/investigation-core`, `feat/campaign-intelligence`, and `integration/demo` with owner-created PRs, not AI-generated force pushes. If all work in one machine, use `git worktree add ../vigiloop-investigation -b feat/investigation-core` after repo exists. Another person with their own clone should simply branch/pull normally.

### Human decision ownership

- Venkat proposes contracts and coordinates integration, but Ebrima must sign off the actual UI's needs.
- William owns his module only if he agrees.
- Team resolves schema disagreements quickly with an explicit one-line entry in `SOURCES_AND_DECISIONS.md`.
- Do not create collaborator invitations with guessed usernames.

## 2. Choosing the right Claude technique

Official Anthropic materials distinguish **project memory (`CLAUDE.md`)**, **skills for reusable workflows**, **subagents for isolated read/research/test tasks**, and **agent teams** for multi-instance collaboration. Agent teams remain experimental/opt-in as of the checked documentation; they consume additional tokens and are not necessary to ship this prototype. Use explicit human task ownership first.

| Need | Smallest effective option | When to escalate |
|---|---|---|
| Understand requirements | `CLAUDE.md` + linked file | New constraints in decision log |
| Implement one bounded module | One Claude Code session on owner's branch | Split independent files only |
| Review evidence or security | Read-only subagent with narrow file scope | Separate test reviewer if needed |
| Research tool integration | Research subagent, sourced conclusion | Verify API key and demo time budget |
| Two independent code modules on same machine | Worktrees + separate sessions | Agent teams only for hard coordination |
| Repeatable pre-commit check | Shell test command / CI | Hooks once tests are stable |

**Avoid:** 10 uncoordinated agents consuming budget, editing shared files, treating subagent praise as passing tests, repeated auto-prompts with no test oracle, or an 'autonomous scam hunter' with arbitrary network permission.

## 3. Best-practice development loop (harness engineering)

**Phase A: Spec / acceptance.** For a task, write goal, owning files, input schema, expected output, negative case, latency/error behavior and acceptance checks. Identify what would disprove success.

**Phase B: Build minimal slice.** Implement only that behavior, preferably an end-to-end request rather than isolated abstractions. Do not simultaneously rewrite model policy and database schema without tests.

**Phase C: Observe.** Execute real commands and capture exit code, error stack, request, response and environment (without secrets). Prove app behavior with both a valid and failing case.

**Phase D: Adversarial review.** Ask a different subagent to challenge false positives, missing privacy filters, invented external results, SSRF, prompt-injection and broken fallback. A reviewer cannot self-certify a runtime test it didn't run.

**Phase E: Correct and retest.** Write a regression test for the discovered failure. Change one significant variable at a time. After two ineffective loops, simplify scope or isolate root cause with a targeted reproduction. Do not endlessly reroll prompts.

**Phase F: Merge carefully.** Contract test with Ebrima's real UI and William's report handler; check negative test, security and startup. Update README and handoff. Tag known-good demo commit.

Use a tiny evidence-based scorecard per ticket: `acceptance_passed_count`, `tests_run`, `tests_failed`, `unknowns`, `demo_impact`, `remaining_risk`. Never fill these with guesses.

## 4. Suggested specialized project subagents

Three included definitions under `.claude/agents/` are intended for Claude Code if available:

- **`evidence-auditor`**: read-only review of every evidence status, policy verdict and response claim; returns file/line references, expected vs actual.
- **`security-reviewer`**: inspect PII exposure, unsafe URL processing, model prompt injection, approval authorization and secret leaks; don't alter files.
- **`test-designer`**: produce a small adversarial/held-out regression plan and distinguish proposed from executed tests.

Do not spawn three agents for each 5-line change. Use them only on material changes; no agent may modify files if another developer owns them without approval. Current subagent definitions are instructions; **none has been run** as part of this documentation pack.

## 5. Two reusable team skills

- `.claude/skills/verify-gate/SKILL.md`: prove a milestone against fixtures and real commands.
- `.claude/skills/security-review/SKILL.md`: independently inspect risk controls and report evidence.

These are optional procedures, not software dependencies.

## 6. Suggested Claude startup prompt after implementation approval

> Read `CLAUDE.md`, `PROJECT_CONTEXT.md`, `docs/API_CONTRACT.md`, and the one document relevant to your task. The UI belongs to Ebrima and already exists. Start by inspecting the current repository and reporting precise state. Propose an M1 implementation plan for Venkat-owned backend files only, with acceptance tests and a fallback if Apertus is unavailable. Do not edit the frontend, don't invent measurements, don't spawn editing agents into overlapping files, and stop at the agreed scope. Only implement after Venkat says to start.

## 7. Git commits and contribution identity

Each human developer commits only work they are responsible for under their genuine Git identity. Do not insert AI co-author trailers or promotional footers. If a competition or software license requires disclosure of AI assistance, provide it appropriately in project documentation. Never claim a human personally authored code they did not review or understand. Keep PRs small, documented, and easily reverted. Do not force push shared branches.

## 8. Official technical references

- https://code.claude.com/docs/en/best-practices
- https://code.claude.com/docs/en/memory
- https://code.claude.com/docs/en/sub-agents
- https://code.claude.com/docs/en/agent-teams
- https://code.claude.com/docs/en/skills
