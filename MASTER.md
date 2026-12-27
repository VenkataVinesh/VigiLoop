# VigiLoop: master document

Swiss {ai} Weeks Lausanne, TCS challenge "Building Switzerland's Collective Digital Defense".
Updated Friday 4 December 2026. Backend and web UI.

## 1. What it is

A member submits a suspicious message and gets a verdict with the evidence behind it. If the member agrees,
minimised indicators are shared. Related reports form a candidate campaign. A human analyst approves a
warning. Later messages are checked against approved warnings, and reporters can see what their report led to.

Verdicts are `suspicious`, `uncertain` or `no_indicators_detected`. There is no "safe" state.

## How it works, explained simply

1. **You paste a message** (or a screenshot, which your own device turns into text).
2. **The server cleans it.** Names after greetings, numbers, account numbers, codes and the details inside
   links are masked. No link is opened.
3. **Fixed rules look for warning signs:** a request for money, sign-in details or remote access; pressure; an
   address that is disguised or imitates a brand.
4. **It compares with published warnings:** same web address, phone or account, or very similar wording.
5. **If you allow it, Apertus reads the masked text** and explains in your language. It can make the system more
   careful, never less. If it fails, the rules still answer and the screen says so.
6. **You get a verdict,** what to do now, what was found, what could not be checked, and the steps that ran.
7. **If you agree, a reduced report is shared:** the web address, fingerprints and the kind of request, not your
   message.
8. **Three related reports form a candidate.** Apertus can draft a warning; a human analyst edits and approves
   it. Nothing is published automatically.
9. **The next person is warned,** even if the scam returns in another language with a new address (shown as a
   possible match). The first reporters see that their report led to a warning.

**What it is not:** it does not prove a message is genuine, never opens a link, checks web addresses (only if
you allow it) against one registration directory and one DNS block list, and is a prototype with one shared analyst password and no rate limiting.

## 2. Architecture

```mermaid
flowchart TB
  UI[Next.js UI: member, alerts, analyst] -->|HTTP JSON| API[FastAPI: backend/main.py]
  OCR[Screenshot text, read on the device] --> UI
  API --> N[normalize.py: parse, redact, signals]
  N --> V[verdict.py: evidence and policy]
  V -->|domain consent| R[lookup.py: registration date and DNS block list]
  V -->|model consent, redacted text| M[model.py: Apertus]
  V --> AL[campaigns.py: match approved warnings]
  API -->|report consent| C[campaigns.py: dedupe and group]
  C --> DB[(SQLite)]
  AL --> DB
  AN[Analyst with token] -->|draft, approve, reject, hold| C
  C -->|approved wording only| M
```

### Where Apertus works (each step is checked and can fail without breaking the app)
| Job | Input | Limit on its power |
|---|---|---|
| Read a message and explain it in EN, DE, FR, IT | redacted text and evidence, with consent | may only add caution |
| Recognise a published scheme in a new language or with a new address | redacted text and published warnings, with consent | shown as "possible", never as proof |
| Rehearse a campaign on 30 synthetic members | shared facts, optional masked example, analyst only | imagined, advisory, stores nothing |
| Draft a community warning | shared web addresses, request types, channels | an analyst edits and approves |
| Translate an approved warning into DE, FR, IT | the public wording | labelled machine translated |
| Translate interface and backend strings (build time) | our own strings | not native-reviewed |

### Persona rehearsal: the investigating agent
On a candidate campaign the analyst can run a rehearsal (`backend/panel.py`). The agent:
1. gathers the shared facts and checks for approved warnings with the same address or number;
2. checks the web addresses, if the analyst ticks it;
3. asks Apertus how 30 invented members (four age bands, mixed habits) would react: ignore, check, open or
   reply, pay or give details;
4. asks those who would fall for it again, once without any warning and once after a warning (the analyst's
   draft, or one Apertus drafts);
5. rewrites the warning once if some still would, and keeps the rewrite only if it leaves fewer at risk than
   both;
6. reports an exposure level and the reasons. The analyst decides; nothing is published or stored.

The analyst may paste one example message; it is masked, used for that run only and not stored.

These are model-imagined reactions, **not** measurements of people, and the priority thresholds are unvalidated.
**The warning comparison is weak.** Asking the same people again lowers the count by itself: in two live runs
on a synthetic parcel scam, 14 of 30 were at risk, 12 when asked again without a warning, and 12 and 10 after a
warning. In earlier checks an unrelated warning did about as well as a relevant one. Do not present the
after-warning number as the effect of the warning. A run took about 45 to 50 seconds. The queue uses only the
first count.

### Staff queue, scam list, agency trends, other clubs
- **Queue order:** open campaigns first, scored as reports plus up to 10 points for the share of synthetic
  members at risk in the latest rehearsal. The weighting is a proposal, not validated. The analyst can instead
  order by reports, reports in the last 24 hours, newest report, longest waiting or rehearsal exposure, show
  open campaigns only, and rehearse all that have no rehearsal yet.
- **Scam list:** every unverified address, number or account that members shared, most reported first (numbers
  and accounts only as fingerprints). An analyst can list an entry; later checks containing it are
  `suspicious`. Official addresses and shared hosts cannot be listed. The idea of a staff list comes from
  William's staff portal work.
- **Agency trends** (`/analyst/trends`, Ebrima's work, `backend/intel/`): news from 14 official sources listed in
  `sources.json`, shipped with a saved snapshot and fetched when the analyst presses Refresh (scheduled fetching
  is off by default). An analyst can prepare and publish warnings with watch words; broad words also match
  harmless messages. The older trend-watch box was removed from the screen; its API remains.
- **Other clubs:** one JSON profile adds official domains and brand wording; one deployment per club.
  Sharing between clubs and club branding are not built.

### Community loop

```mermaid
stateDiagram-v2
  [*] --> Report: member consents
  Report --> Candidate: 3 or more linked reports
  Candidate --> Held: analyst holds
  Held --> Approved: analyst approves
  Held --> Rejected: analyst rejects
  Candidate --> Approved: analyst approves (Apertus may draft)
  Candidate --> Rejected: analyst rejects
  Approved --> Warning: translated, matched against later checks
  Warning --> Reporter: "your report led to a warning"
```

## 3. Stack and files

Backend: Python 3.12, FastAPI, pydantic 2, SQLite and `urllib` from the standard library, pytest.
UI: Next.js 16, React 19, Tailwind 4, tesseract.js for on-device screenshot reading (built by Ebrima).

| Path | Owns |
|---|---|
| `backend/main.py` | Routes, error format, CORS, analyst token, pending analyses (memory, 30 min, max 1000) |
| `backend/schemas.py` | Request and response models, size limits |
| `backend/normalize.py` | Email parsing, Unicode cleanup, link parsing, redaction, rule signals, indicators |
| `backend/verdict.py` | Evidence, rule verdict, how the model may change it, investigation steps |
| `backend/model.py` | Prompts, model calls, output validation, honest failure states |
| `backend/lookup.py` | Optional RDAP registration date and Cloudflare malware/phishing DNS block list |
| `backend/panel.py` | Persona rehearsal agent for the analyst |
| `backend/campaigns.py` | Dedupe, grouping, decisions, warnings, matching, report status |
| `backend/store.py` | SQLite schema |
| `backend/i18n.py`, `strings_en.json`, `locales/` | Backend wording in four languages |
| `ui/` | Web app; integration notes in `ui/INTEGRATION.md` |
| `tests/` | API and pipeline tests |
| `scripts/` | Smoke run, demo messages, string translation |
| `eval/` | Synthetic benchmark, false-alarm set, grouping check, TCS sandbox scripts, count-only results |

## 4. Pipeline details

### Parsing and redaction
- Email: recognised by its header block. Reads subject, text and HTML parts and link targets (at most 31
  parts). Attachments are noted, never opened. A broken MIME file falls back to plain text.
- Cleanup: NFKC, hidden and control characters removed, `hxxp` and `[.]` restored.
- Redacted: link paths and queries, email addresses, IBANs, card numbers, long numbers and phones, codes,
  and names that follow a greeting. Links become `[link: host]`. Nothing is opened or resolved.
- Screenshots: read in the member's browser; only the text, which the member can correct, is sent.

### Signals
| Group | Signals |
|---|---|
| Requests | payment, credentials or code, remote access |
| Pressure | urgency or threat, reward lure, secrecy |
| Link, sender, account | delivery fee asked through an unofficial link, "new number, send money", address that does not exist, address on the DNS block list, IP address link, `user@` in link, punycode, non-ASCII host, unusual port, shortened link, brand name in unofficial domain, imitation of a brand name (swapped characters, one typo), brand and link mismatch, reply-to mismatch, recently registered domain, non-Swiss IBAN |

Sentences such as "we will never ask for your password" do not count as requests.

### Verdict policy
| Condition | Verdict |
|---|---|
| Shares an indicator with an approved warning | `suspicious` |
| Address on the DNS malware and phishing block list (with consent) | `suspicious` |
| A request together with a link signal or pressure | `suspicious` |
| Similar to a warning, any signal, unlisted link, fewer than 3 words, or unsupported language | `uncertain` |
| Otherwise | `no_indicators_detected` |

The model can move `no_indicators_detected` to `uncertain`. It can move `uncertain` to `suspicious` only if it
cites a rule signal (including a non-existent or newly registered address) **and** the message has an unverified address, phone number or account, a disguised link,
pressure or a remote-access request. It can never lower a verdict.

After that, with model consent, if nothing matched by address or wording and the message asks for
something and carries an unverified indicator, Apertus can judge whether it repeats a published scheme.
A yes is shown as a **possible** match and can add uncertainty. A suspicious verdict still requires
independent rule evidence or an assessment that passes the existing evidence gate.

### Model contract
- OpenAI-compatible `/chat/completions`, temperature 0, timeout from `APERTUS_TIMEOUT_SECONDS`.
- The message is passed as untrusted data inside a JSON object.
- Reply must be JSON with a verdict, a rationale (500 characters at most) and existing evidence ids.
- Wording containing a link, a reassurance such as "safe" (four languages) or a claimed check is hidden;
  only the verdict word is used.
- `model_status`: `not_run`, `success`, `invalid_output`, `failed`, `timed_out`. Rules stand on any failure.

### Campaigns
- Reports link if they share an unofficial domain, phone or account fingerprint, or have word overlap of 0.5
  or more (at least 6 words each) with the same kind of request. Thresholds are unvalidated.
- Large providers, file hosts and shorteners never link reports.
- 3 linked reports make a candidate. Only an approval creates a warning. An indicator must appear in 2
  reports to enter a warning. Every decision is stored.
- Each warning counts how many later checks it matched (a number only).

### Stored data
Reports hold a dedupe hash, indicators, fingerprints of words, request types, channel, consent text version
and time. Campaigns, decisions and warnings (with translations) are stored. **No raw message text is
written.** Fingerprints are hashes, not anonymisation.

## 5. API and run

See [`backend/README.md`](backend/README.md) for calls and settings, and [`README.md`](README.md) to start
API and UI.

## 6. Security and privacy
- Submitted content is hostile data: parsed as text, never executed, opened or fetched.
- Three separate consents, all off: hosted model (redacted text), web address check (at most four domain names, to RDAP and Cloudflare's security DNS),
  report sharing (minimised indicators). Translation sends only approved public wording.
- Error messages never echo submitted values.
- Gaps: pattern redaction misses names and postal addresses; one shared analyst token; no rate limiting;
  single server process; report poisoning is only stopped by analyst review.

## <a id="evaluation"></a>7. Evaluation

### Offline hardening, 5 December 2026

| Cohort | Before → after |
|---|---|
| 80 development synthetic cases | Scam verdicts 2/19/19 → 2/31/7. Legitimate verdicts 0/15/25 → 0/10/30. |
| 80 sealed synthetic cases | Scam verdicts 5/25/10 in both runs. Legitimate verdicts 1/15/24 → 1/13/26. The same French refund confirmation was falsely flagged. |
| 4,493 deduplicated UCI legitimate English SMS | 0 false alarms and 1,476 uncertain in both runs. Wilson 95% interval for false alarms 0–0.085%. |

Counts are suspicious / uncertain / no indicators. The results in this table are rules-only. The 350-row
UCI subset and the advisory-derived synthetic set are reported separately. The unchanged French demo example is suspicious on
local evidence, with an optional possible warning match in the scripted replay. [Evaluation report](eval/holdout/RESULTS.md)

| Rules plus Apertus, single run | Scams | Legitimate |
|---|---|---|
| 80 sealed cases, without the hardening | 13/26/1 | 3/21/16 |
| 80 sealed cases, with the hardening | 13/26/1 | 3/22/15 |
| 80 development cases, with the hardening (used for tuning) | 9/31/0 | 0/16/24 |

With Apertus the hardening changed no scam verdict and no false alarm on the sealed set; one more legitimate
message was `uncertain`. The same three legitimate cases were flagged in both builds. In each 80-case run, 4 to
8 model answers failed or were invalid and the rules verdict stood. The table includes those cases, and it cannot
be split because the result of each case was not stored. Rehearsal variance is still not measured.

### Earlier runs

The results below were measured on 4 and 5 December 2026 before this hardening pass. Precision and recall
count only `suspicious`.

### Synthetic set: 24 scam and 24 legitimate messages, EN, DE, FR, IT
Written by the team, frozen before the first model run. Small and easy: read it as a comparison, not as
real-world accuracy.

| Setup | Scams: suspicious / uncertain / missed | Legit: clear / uncertain / false alarm |
|---|---|---|
| Rules only | 7 / 14 / 3 | 16 / 8 / 0 |
| Rules + Apertus 1.5 70B | 15 / 9 / 0 | 11 / 13 / 0 |
| Rules + Gemma 4 31B | 14 / 10 / 0 | 16 / 8 / 0 |
| Rules + Ministral 3 14B | 15 / 9 / 0 | 13 / 11 / 0 |
| Rules + Mistral Small 4 | 14 / 9 / 1 | 15 / 9 / 0 |
| Rules + Qwen 3.8 27B | 14 / 7 / 3 | 16 / 8 / 0 |

| Model alone | Scams: suspicious / uncertain / missed / no verdict | Legit false alarms | F1 |
|---|---|---|---|
| Apertus 1.5 70B | 23 / 1 / 0 / 0 | 4 | 0.90 |
| Gemma 4 31B | 24 / 0 / 0 / 0 | 0 | 1.00 |
| Ministral 3 14B | 24 / 0 / 0 / 0 | 4 | 0.92 |
| Mistral Small 4 | 19 / 2 / 3 / 0 | 2 | 0.84 |
| Qwen 3.8 27B | 18 / 0 / 0 / 6 | 3 | 0.80 |

Apertus replies and latency are from a fresh run with the current prompt (median 2.13 s, p95 4.82 s). The
other models' saved replies were scored again with the current rules. Qwen 3.5 397B and Kimi K2.6 mostly
timed out on the endpoint (3 and 14 usable replies of 48) and are left out.

Reading: Apertus alone raises more false alarms than the best model here (Gemma 4, none). Inside our policy it
causes none on this set and no scam is rated `no_indicators_detected`, but legitimate messages move to
`uncertain` more often. Apertus stays configured because it is the Swiss open model of the event; the model
is one setting.

### Hard legitimate messages: 30 synthetic, with a parcel-scam warning already published
Invoices, login codes, password notices, friends asking for money, real delivery notices.

| Setup | Clear / uncertain / false alarm | Wrong warning match |
|---|---|---|
| Rules only | 17 / 13 / 0 | 0 |
| Rules + Apertus, first policy | 12 / 11 / 7 | 1 |
| Rules + Apertus, current policy | 15 / 14 / 1 | 1 |

The remaining error is a shop notice saying a delivery fee "was already charged", with a link.

### TCS samples: 50 real phishing mails
All are scams, so only detection can be measured, not false alarms.

| Setup | Suspicious | Uncertain | Missed (no indicators) |
|---|---|---|---|
| Rules only | 12 | 35 | 3 |
| Rules + Apertus 1.5 70B | 38 | 11 | 1 |
| Rules + Gemma 4 31B | 35 | 13 | 2 |
| Rules + Mistral Small 4 | 35 | 14 | 1 |
| Rules + Ministral 3 14B | 33 | 16 | 1 |
| Apertus 1.5 70B alone | 44 | 4 | 2 |
| Gemma 4 31B alone | 45 | 1 | 4 |
| Mistral Small 4 alone | 42 | 4 | 4 |
| Ministral 3 14B alone | 44 | 5 | 1 |

Run with the finished rules and policy, 4 and 5 December. All four models returned 50 usable replies. Latency (median / p95
seconds): Apertus 1.80 / 3.31, Gemma 4 1.34 / 2.36, Mistral Small 4 1.17 / 1.58, Ministral 1.27 / 3.63.
With the first escalation policy, rules + Apertus marked 37 as `suspicious`; the tighter policy gave 34, and the
screenshot rules, written after seeing these samples, give 38.

Grouping on the 50 mails: 46 reports accepted, 4 duplicates, no candidate campaign.

### Three scam screenshots from TCS, typed by hand (first policy)
| Scam | Rules only | With Apertus |
|---|---|---|
| Instagram prize (DE) | `uncertain` | `suspicious` |
| Free emergency kit mail (DE) | `no_indicators_detected` | `uncertain` |
| Camping booking on WhatsApp (EN) | `suspicious` | `suspicious` |

### Grouping check: 20 synthetic reports, 4 true campaigns
4 candidates formed, 15 of 15 true pairs linked, 0 false merges. The set is easy (shared domains and phone).

### What changed after seeing data
| Seen | Change |
|---|---|
| Genuine post.ch message rejected or over-flagged | Prompt tightened (before the synthetic benchmark) |
| TCS mail headers read as text; false campaigns of 11 and 8 reports | Header detection fixed, provider domains never link |
| 25 of 50 TCS mails over the size limit | Email limit raised to 2 000 000 characters |
| Apertus replies discarded for words such as "legitimate" | Wording hidden, verdict kept |
| A German demo message not recognised | Added "zahlen" and "innert N Stunden" patterns |
| 7 false alarms with Apertus on the 30 legitimate messages | Escalation now needs something unverified or pressure; scheme prompt excludes receipts |

The last change cost recall: on the synthetic set, scams rated `suspicious` with Apertus went from 17 to 14
of 24 at that time (none became unflagged; 15 with the later screenshot rules) while false alarms went from 4 to 0. Both legitimate sets are therefore no
longer unseen data for this policy.

### Screenshot fix (Friday afternoon)
A teammate's friend got "can't tell yet" on scam screenshots. Reproduced on the five TCS screenshots with the
app's own text reader: no web address was recognised (it read "https://" as "hups://"). Added: repair of
broken and wrapped addresses, gift-lure plus claim wording, a sender name that does not match its address,
the DNS block list, visible consent and the deeper check. A second round made non-existent and very new
addresses count as evidence, and added the "new number, send money" and delivery-fee rules.

| Five TCS screenshots, marked `suspicious` | Before | After |
|---|---|---|
| Rules only | 1 | 4 |
| Rules + Apertus | 3 | 5 |

These rules were written after looking at the TCS screenshots and the rules also changed the 50-mail counts, so
the TCS results are not unseen data. On the legitimate synthetic sets the false-alarm counts did not change.

## 8. TCS sample handling
Source: <https://github.com/Swiss-ai-Weeks/tcs-2026-samples>. The material is real and may be dangerous.
- The mail archive stayed in a Docker volume. Parsing ran with no network, no capabilities, read-only.
- No sample code ran, no attachment was opened, no sample link was visited.
- Only redacted text went to the hosted models on the event endpoint, including the non-Apertus ones.
- Five screenshots were copied to a temporary folder outside the project to be read.
- Samples, redacted text and raw replies are not in the repository. Only counts are.

Reproduce (Git Bash, from the project folder; set `TCS_ZIP_PASSWORD` from the archive's `README.txt`,
and `OUT` to a folder outside the repository):

```bash
export MSYS_NO_PATHCONV=1
docker build -t vigiloop-box eval/tcs
docker run --rm -v tcs-samples:/samples -v "$(pwd -W)/eval/tcs:/code:ro" vigiloop-box python -B /code/fetch.py
docker run --rm --network none --cap-drop ALL --security-opt no-new-privileges --read-only --tmpfs /tmp \
  -e VIGILOOP_DB=/tmp/t.db -e TCS_ZIP_PASSWORD -v tcs-samples:/samples:ro \
  -v "$(pwd -W)/eval/tcs:/code:ro" -v "$(pwd -W)/backend:/app/backend:ro" -v "$OUT:/out" \
  vigiloop-box python -B /code/analyse.py
.venv/Scripts/python -X utf8 -m eval.tcs_models "$OUT/tcs.json" swiss-ai/Apertus-v1.5-70B
.venv/Scripts/python -X utf8 -m eval.rescore "$OUT/tcs.json"
```

## 9. Limits
- Keyword rules are English with partial German, French and Italian, and easy to evade.
- Reputation comes from one DNS block list, which new scam domains often are not on yet. Imitation detection
  covers a few Swiss brand names; many `.ch` domains return no registration data.
- False alarms have not been measured on real legitimate mail.
- German, French and Italian wording has not been checked by a native speaker.
- The reporting address in the tip (reports@antiphishing.ch) should be confirmed before real use.
- If one report links two existing campaigns, they are not merged.
