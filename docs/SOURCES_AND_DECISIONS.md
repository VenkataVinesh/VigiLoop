# Sources, Facts, Assumptions, and Decision Log

## 1. Evidence levels

- **[PRESENTATION]** Directly visible in member-provided December 4 live slide: 'Build an honest verdict and a reason to report again'; submits include email, SMS, link, screenshot, call description; verdict, community layer and early warning.
- **[HANDOFF]** User-supplied detailed Phase 0 organizer email/handbook/Q&A handoff. Likely useful but must defer to latest live partner statement; not independently transcribed against source.
- **[OFFICIAL PUBLIC]** Official Swiss {ai} Weeks listing: https://ai-weeks.ch/events/lausanne-hackathon , confirms date, venue, public Friday 10:00 event start.
- **[RESEARCH]** Official Anthropic documentation for Claude Code workflows, links below.
- **[DESIGN]** Our own proposed architecture/implementation, not a demand from organizers.
- **[UNKNOWN]** No evidence yet; never convert to fact.

## 2. Challenge facts and open questions

| Statement | Source | Status / required action |
|---|---|---|
| Member submission -> verdict -> community layer -> early warning | [PRESENTATION] | Confirmed from screenshot |
| Inputs include screenshot and described call | [PRESENTATION] | Capture in UI; actual OCR/audio is a separate implementation decision |
| Never promise 'safe' | [HANDOFF] from TCS Nov 30 Q&A | Treat as hard product requirement unless live partner changes it |
| 3-5 recommended team, qualitative judging, named criteria | [HANDOFF] | Verify final rules; actual team is exactly 3 |
| Fri 12:00 hacking, Sat 14:00 freeze, 15:00 fair, 16:15 pitch | [HANDOFF] | Reconfirm on-site; don't treat as immutable |
| Fri public event begins 10:00 | [OFFICIAL PUBLIC] | Current public listing |
| Swiyu mandatory | [UNKNOWN] | Ask TCS; don't mock as real integration |
| TCS private dataset format/license | [UNKNOWN] | Request approved sample access and scope |
| Final repo visibility/submission URL, pre-code and AI-use rules | [UNKNOWN] | Confirm before publishing |
| Claude Code Agent Teams feature availability | [RESEARCH] | Experimental, opt-in; not essential |
| One-shot model, exact APIs, campaign algorithm, database and architecture | [DESIGN] | Iterate against actual team constraints |
| Ebrima's frontend code/framework | User said UI is underway | Must inspect actual branch/files before integration |
| William's exact module responsibility | [DESIGN] proposal | Confirm with him |
| Live briefing 8m45s recording contents | [UNKNOWN] | Audio not reliably transcribed; do not attribute remarks |

## 3. Official research references

- Event page: https://ai-weeks.ch/events/lausanne-hackathon
- Participant handbook: https://sites.google.com/kickstart-innovation.com/lausannehackathon2026
- TCS Q&A: https://luma.com/qa-TCS-30Nov26
- Public AI / Apertus Q&A: https://luma.com/qa-Apertus-PublicAI-1Dec26
- Claude Code current best practices: https://code.claude.com/docs/en/best-practices
- Claude Code CLAUDE.md/memory: https://code.claude.com/docs/en/memory
- Claude Code subagents: https://code.claude.com/docs/en/sub-agents
- Claude Code agent teams: https://code.claude.com/docs/en/agent-teams
- Claude Code skills: https://code.claude.com/docs/en/skills

## 4. Decisions to record / update on site

| Date | ID | Decision | Rationale | Owner | Verify next |
|---|---|---|---|---|---|
| 2026-12-04 | D001 | Propose brand **VigiLoop** | Emphasizes feedback from reporting to warning | Team | Team approves name; check potential conflicts |
| 2026-12-04 | D002 | Documentation-first; no implementation | User requested contextual handoff and architecture before code | Venkat | Explicit implementation go-ahead |
| 2026-12-04 | D003 | Ebrima owns existing UI | Prevent conflicting parallel edits | Team | Inspect actual frontend contract |
| 2026-12-04 | D004 | SQLite + bounded FastAPI default | Simpler hackathon operation | Team | Confirm Ebrima and William needs |
| 2026-12-04 | D005 | Model optional, never fake checks | Endpoint failure and honesty risk | Team | Test actual Apertus quota/latency |
| 2026-12-04 | D006 | Explicit opt-in for shared community report | Privacy and TCS trust | Team | Confirm precise consent language |
| 2026-12-04 | D007 | Keep repository private pending submission rules | Partner sample/privacy/IP risk | Team | Confirm before GitHub publication |

Update format after a change: `YYYY-MM-DD | D008 | What changed | Why and evidence | Owner | Tests/next action`.
