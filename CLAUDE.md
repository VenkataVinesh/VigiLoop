# VigiLoop project instructions

Read [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) before planning a change. VigiLoop is a docs-only design for the TCS hackathon challenge. Obtain Venkat's authorization before implementing application features. Record official briefing or rule changes in [Sources and decisions](docs/SOURCES_AND_DECISIONS.md).

## Ownership and contracts

- **Venkat** owns FastAPI, normalization, evidence tools, AI orchestration and integration.
- **Ebrima** owns the existing frontend. Preserve his work and agree integration with him before changing UI or shared API fields.
- **William** is the proposed owner of reports, storage, campaign detection and evaluation. Confirm his scope and use exact GitHub handles for invitations.
- Read the relevant [architecture](docs/ARCHITECTURE.md), [proposed API contract](docs/API_CONTRACT.md), [contract review](docs/REPOSITORY_SETUP_REVIEW.md) and [milestone gates](docs/MILESTONES.md). Obtain the affected owners' review before changing a shared schema and check compatibility with existing consumers.
- Use a feature branch or worktree for each independent edit and a narrow pull request. Follow [Contributing](CONTRIBUTING.md) for review and handoff. Use genuine contributor attribution and follow organizer AI-use disclosure rules. Omit AI co-author trailers and promotional signatures.

## Investigation invariants

- Return `suspicious`, `uncertain` or `no_indicators_detected`. Show the evidence, unverified checks and a practical next step. Never promise that a message is safe.
- Report only real observations, provider statuses, timings, test results and analyst decisions. Label fixtures and cached results. Describe features such as OCR, swiyu and provider checks as available only after implementation and testing.
- Treat submitted material as untrusted data. Bound tools and model calls. The model may interpret evidence. Only authorized humans can approve warnings or modify trusted policy. Never give the model arbitrary URL or shell access.
- Minimize sensitive data before model calls, storage and logs. Distinguish model processing disclosure from community opt-in. Never commit credentials, raw private submissions or personal member data.
- Use an evidence-only fallback on provider failure and return `uncertain` when evidence is insufficient. Keep the four-message demo reproducible offline. Obtain approval from Venkat before using paid services.

## Work and verification

1. Inspect the current implementation, working tree and applicable contracts. State a short plan with goal, owner, files, dependencies and pass/fail acceptance checks.
2. Make the smallest authorized, testable change. Use specialized subagents from [Team and agents](docs/TEAM_AND_AGENTS.md) only for clearly independent work such as read-only evidence, security or test review. Keep parallel edits in separate worktrees with disjoint file ownership.
3. Run relevant checks and inspect failures. Review security, privacy, correctness and integration, including applicable negative and fallback cases from [Security and tests](docs/SECURITY_AND_TESTS.md). Use `/verify-gate` for milestone verification and `/security-review` for relevant data or permission changes.
4. Correct failures and rerun affected checks. If repeated attempts fail, change the approach. Continue until acceptance checks pass or identify the precise blocker. Report changed files, actual commands and outcomes, and remaining gaps.
5. Update the decision log and affected contracts or handoff docs when requirements change. Prioritize intake → evidence → verdict → consent → campaign → analyst approval → later match.
