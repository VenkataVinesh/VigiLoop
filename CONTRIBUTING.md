# Contributing to VigiLoop

Start with [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md), the [proposed API contract](docs/API_CONTRACT.md), the [contract review](docs/REPOSITORY_SETUP_REVIEW.md), and the [milestone plan](docs/MILESTONES.md). Keep the existing frontend in Ebrima's workspace. Align on fields and review ownership before integrating it.

## Parallel work

| Owner | Start here after implementation approval | First integration |
| --- | --- | --- |
| Venkat | `feat/backend-analysis` for FastAPI, normalization and evidence. Then `feat/backend-evidence` for orchestration and the model fallback. | Share tested analysis fixtures, statuses and the local API origin with Ebrima. |
| Ebrima | Continue on the existing UI branch. If it has no integration branch, create `feat/member-ui-integration` from the existing UI branch in its current checkout. | Map real components to the agreed API. Use explicitly labeled fixtures while the API is being built. |
| William (proposed) | Confirm scope first. Use `feat/consented-reports` and then `feat/campaign-detection` for storage, matching and evaluation. | Agree the minimized report schema with Venkat and the candidate/alert payload with Ebrima. |

For work beginning in this repository, clone `https://github.com/VenkataVinesh/VigiLoop.git`, run `git switch main` and `git pull --ff-only`, then run `git switch -c <branch>`. Use `docs/<topic>` for docs and `fix/<topic>` for fixes. Use separate worktrees when handling multiple tasks. The M0 issue tracks cross-team contract agreement.

## Pull requests

- Link the issue. State what changed, which contract or boundary changed, and the acceptance checks and results.
- Keep changes scoped to the named owner. Ask each affected owner to review changes to API fields, fixtures, schema or permissions. Coordinate shared files before editing.
- Run the relevant positive, negative and failure cases. For reporting, verify both opt-in and opt-out. Label synthetic fixtures and describe any check still pending.
- Review the diff for secrets, personal information, generated output and unintended UI changes. Use genuine contributor attribution and preserve any organizer-required AI-use disclosure.
- Ask for review before merging to `main`. Venkat coordinates merges and the freeze. Use the [local setup and deployment guide](docs/SETUP.md) for verification.

For Claude Code, read [CLAUDE.md](CLAUDE.md). In Cursor or ChatGPT, give the assistant links to the same project context, contract and issue, and state the owner and files it may edit. Keep each assistant on its assigned branch or worktree.
