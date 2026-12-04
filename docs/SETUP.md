# Local setup and deployment

The repository currently contains design documents and synthetic contract examples. The local step for reviewers is to clone the repository and open the Markdown files. See [Contributing](../CONTRIBUTING.md) for branch commands.

## When the first components land

1. Run the version-pinned installation and startup commands from the component PRs. Venkat supplies the FastAPI commands. Ebrima supplies the commands for the existing frontend. William or the confirmed data owner supplies migration and synthetic seed commands.
2. Review the placeholder names in [`.env.example`](../.env.example). Create a local ignored `.env` and activate only settings supported by the component. Keep backend model credentials in backend environment or host secrets. Set only the browser-readable API origin as `NEXT_PUBLIC_API_BASE_URL`.
3. Start FastAPI on the documented local origin `http://localhost:8000`. Check `GET /health` and exercise `POST /api/v1/analyses` after the contract is agreed and code exists. Configure CORS for Ebrima's actual frontend origin.
4. Use synthetic inputs to check the three verdict states, failed model fallback, report opt-in and opt-out, and the four-message walkthrough. Record the actual commands and outcomes. Follow [Security and tests](SECURITY_AND_TESTS.md).

## Hackathon release

Venkat coordinates release. Confirm the host, visibility and submission rules at the briefing. Verify a clean checkout or known-good local run before deployment. Keep live secrets in host configuration, use persistent storage if the approved hosting setup needs it, and use authenticated analyst actions for any non-demo deployment. Validate CORS, the health endpoint, the UI-to-API round trip and the approved-warning loop from the release environment.

Keep the local evidence-only demo path available. Document the tested release SHA, startup commands, host and any fixture/demo-only behavior in the release PR. See [Milestones](MILESTONES.md) and [Demo and pitch](DEMO_AND_PITCH.md).
