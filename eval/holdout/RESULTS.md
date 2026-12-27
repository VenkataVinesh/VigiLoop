# VigiLoop evaluation and hardening

5 December 2026 · Baseline `02cc152` · Local branch `eval/holdout-hardening`

**The offline changes reduced the number of unflagged development scams and unnecessary uncertainty on legitimate messages. On the sealed test, the scam verdict counts were unchanged. The same legitimate refund confirmation was flagged in both versions.** The exact French demo example still returns `suspicious` because its fee request and unofficial delivery link independently support that verdict.

## A · Baseline

- 70 backend tests passed. The only warning was the existing Starlette TestClient/httpx deprecation.
- The isolated UI passed `npm.cmd run lint -- src`, `npm.cmd run build`, and `npm.cmd run typecheck` after the build. A bare typecheck on a clean checkout initially failed to find Next.js's generated `LayoutProps`. Run a build or `next typegen` first.
- Frozen 48-case benchmark, rules only · 7/14/3 scam verdicts (suspicious/uncertain/no indicators) and 0/8/16 legitimate verdicts in the same order.
- Frozen 30 hard legitimate cases · 0/13/17 legitimate verdicts in that order and zero warning matches.
- Frozen correlation · 4 candidates from 20 synthetic reports, all 15 known related pairs linked, and no false merges. These legacy offline counts were identical after the changes.

## B · Development and sealed test

Each split contains 80 authored synthetic inputs, 40 scams and 40 legitimate. Each has 16 cases in English, German, French and Italian and eight each in Swiss German and mixed language. Cases cover SMS, email, pasted chat, URL, screenshot text and call descriptions. Some inputs are member accounts of an incident. Neither split is a representative sample of Swiss member traffic. The 16 linked robustness variants are reported separately.

| Phase | Scam suspicious / uncertain / no indicators | Legitimate suspicious / uncertain / no indicators |
| --- | --- | --- |
| Development, before | 2 / 19 / 19 | 0 / 15 / 25 |
| Development, after | 2 / 31 / 7 | 0 / 10 / 30 |
| Sealed test, before | 5 / 25 / 10 | 1 / 15 / 24 |
| Sealed test, after | 5 / 25 / 10 | 1 / 13 / 26 |

| Split | Rate | Before with Wilson 95% interval | After with Wilson 95% interval |
| --- | --- | --- | --- |
| Development | Scam flagged | 2/40 · 5.0% (1.4–16.5%) | 2/40 · 5.0% (1.4–16.5%) |
| Development | Scam with no indicators | 19/40 · 47.5% (32.9–62.5%) | 7/40 · 17.5% (8.7–31.9%) |
| Development | Legitimate false alarm | 0/40 · 0.0% (0.0–8.8%) | 0/40 · 0.0% (0.0–8.8%) |
| Development | Legitimate uncertain | 15/40 · 37.5% (24.2–53.0%) | 10/40 · 25.0% (14.2–40.2%) |
| Sealed test | Scam flagged | 5/40 · 12.5% (5.5–26.1%) | 5/40 · 12.5% (5.5–26.1%) |
| Sealed test | Scam with no indicators | 10/40 · 25.0% (14.2–40.2%) | 10/40 · 25.0% (14.2–40.2%) |
| Sealed test | Legitimate false alarm | 1/40 · 2.5% (0.4–12.9%) | 1/40 · 2.5% (0.4–12.9%) |
| Sealed test | Legitimate uncertain | 15/40 · 37.5% (24.2–53.0%) | 13/40 · 32.5% (20.1–48.0%) |

Both files were hashed before the first classifier run. Development SHA-256 `20858f671c5b013109469081130c5355d342e23651141ebdd6d6c17264370997`. Test SHA-256 `b34d0b82ca489c1e7b683e4daf2161e6ae200790ac3c887b05db7bba9cdae1a0`. No exact or 0.90 character-similarity cross-split duplicates were found. Tuning used development cases. The final audit identified the existing false alarm by ID. A subsequent review found an independent same-clause payment regression, covered it with new counterexamples, and repeated the final suite and sealed counts. The sealed results were identical across the two verification passes.

**Remaining false alarm `test-042`.** A French refund confirmation activates both `reward_lure` and `payment_request` because of the generic refund and payment terms despite stating the transaction is complete. It was flagged before and after. It was not used to tune the rules. Cover completed refunds and genuine refund demands in a new development set before broadening the receipt rule.

## C · Public provenance and scale

- **Official advisory archetypes.** Twelve independent synthetic cases derived from published Swiss advisories, with a source URL and reuse note for every row. No advisory example text was copied. Scam verdicts changed from 0/2/4 to 0/3/3. Legitimate verdicts stayed 0/4/2. On six scams, the missed-case count was 4/6 · 66.7% (30.0–90.3%) before and 3/6 · 50.0% (18.8–81.2%) after. See the accompanying `advisories.jsonl` for source attribution.
- **UCI SMS Spam Collection.** The approved CC BY 4.0 archive contained 5,574 labeled English messages. Normalized exact matching and token-shingle deduplication left 5,069 rows, including 4,493 source-labeled legitimate texts and 576 source-labeled spam texts. Before and after, there were zero false alarms among the 4,493 legitimate texts, 0/4493 · 0.000% (0.000–0.085%). The rules called 1,476 legitimate texts uncertain, 1476/4493 · 32.9% (31.5–34.2%), and 3,017 clear. The full candidate run had zero exceptions and a 0.632 ms pipeline p95 in this environment. The 576 spam rows are mixed or advertising labels, so no phishing-recall rate was computed. No UCI messages or individual results were added to the repository or sent to a model. [UCI dataset and license](https://archive.ics.uci.edu/dataset/228/sms%2Bspam%2Bcollection)
- **Fixed-seed UCI sample.** Seed `20261205` selected 350 of the deduplicated rows, of which 309 were legitimate and 41 source-labeled spam. Both versions produced zero legitimate false alarms, 0/309 · 0.00% (0.00–1.23%), and 104/309 · 33.7% (28.6–39.1%) legitimate uncertain. This is a subset of the full run. Keep the UCI cohort offline.
- **Generated parser workload.** 5,400 trials from 12 repeated templates, zero exceptions before and after. The candidate pipeline p95 was 0.501 ms. These timings describe the local Python pipeline, including its small in-memory warning lookup, rather than API, model, or browser latency. The trials count as a workload, with 12 independent template families.
- **Linked robustness variants.** Five scam variants stayed 1/4/0. Eleven legitimate variants changed from 0/4/7 to 0/2/9. Their sources are development cases, so they do not add to the independent sample count.

## D · Root causes and fixes

1. **A settled fee became a payment request.** The parser gave the model a misleading local rule signal and could ask the resemblance model to find a warning. Completed-payment and no-payment-due clauses now stop supplying that signal. Independent payment actions, including a separate due charge in the same sentence, are retained. The mocked receipt regression failed on the baseline with `suspicious` and passed on the candidate with `uncertain` and no warning.
2. **A model-only resemblance raised a verdict without citing local evidence.** It now keeps the match advisory and can add uncertainty. A local rule or the existing evidence-gated model assessment can still justify suspicion.
3. **Credential forwarding, remote control, and advance-payment wording often went unrecognized.** Bounded multilingual action patterns add local evidence. Counterexamples cover protective code language and ordinary status notices. Detection remains limited in Swiss German and on subtle cases. No live prompt tuning was attempted.
4. **Analyst copy mixed demo and backend behavior.** The shared empty state no longer states a report count that only fits mock mode. The no-login note now appears in demo mode only. No analyst layout was reworked.

### Exact French example 4

Examples 1–3 from the UI formed the candidate. An analyst approved a synthetic parcel warning. The assessment reply and the positive resemblance reply were held constant across both builds.

| Scenario | Baseline verdict and match | Candidate verdict and match |
| --- | --- | --- |
| Example 4 before approval | `suspicious`, no match | `suspicious`, no match |
| Example 4 after approval, model off | `suspicious`, no match | `suspicious`, no match |
| Example 4 after approval, scripted model resemblance | `suspicious`, one `possible` match | `suspicious`, one `possible` match |
| Scheme-only control, scripted model resemblance | `suspicious`, one `possible` match | `uncertain`, one `possible` match |

Example 4 has both `payment_request` and `delivery_fee_link`. No shared indicator was required for the scripted possible match. The separate control has a payment request and no independent delivery-link signal. Live Apertus agreement with any scripted response remains unmeasured.

## E · Local browser and API

The backend ran against a disposable SQLite database. A loopback provider scripted model success, translation and HTTP 503. Address lookup returned a controlled unavailable result without contacting external services.

| Check | Observed |
| --- | --- |
| Intake and privacy | Both checkboxes started off. Independent model-only and address-only requests reached only the selected path. The disclosed deeper check enabled both. A German synthetic screenshot was read in-device, populated an editable text field, and returned a verdict. An oversized SMS returned HTTP 413. |
| Reporting and approval | Two reports did not form a candidate. Three distinct reports formed one candidate. The temporary database recorded exactly three consented reports, hold then approval, and one warning. The member status reflected publication. |
| Analyst and multilingual flow | Wrong token rejected. Draft and 30-person rehearsal ran with scripted replies. The warning appeared after approval. English, German, French and Italian warning titles displayed. Shared-indicator and advisory-only matches displayed differently. |
| Failure and layout | Model HTTP 503 returned the rules verdict with model status `failed`. Stopping the API produced an explicit error in the backend UI. A separate production demo build showed the weaker-mode banner and no-login analyst note. The 390 px check form had no document-level horizontal overflow. |
| Final suite | 87 backend tests passed with the existing deprecation warning. UI lint, production build and post-build typecheck passed on the changed files. |

The development browser showed a hydration warning for the extra `data-scribe-recorder-ready` attribute. The checked flows completed despite the warning.

The rehearsal run verifies the transport and UI. The three-run variance and unrelated-warning control with live Apertus remain open. Before describing the panel as evidence of warning effectiveness, run both conditions three times and compare the ranges. Other open items are real legitimate email coverage, native review, complete redaction, and production analyst authentication and rate limits. The historical TCS results were left in `MASTER.md`. No TCS data was rerun.

## Model replay on the main machine

Use the event provider variables already provisioned in that PowerShell process. The evaluation harness rejects a checkout containing `.env` before importing the backend, rejects provider redirects, and accepts a separately confirmed provider origin. The candidate commands below use only authored synthetic data. Run commands one at a time.

From the local VigiLoop checkout on `eval/holdout-hardening`, create a credential-free archive of tracked source and overlay the local evaluation files and changed backend code.

```powershell
$vigiloopRepo = (Get-Location).Path
$vigiloopPython = Join-Path $vigiloopRepo '.venv\Scripts\python.exe'
$vigiloopReplay = Join-Path ([System.IO.Path]::GetTempPath()) "vigiloop-replay-$PID"
New-Item -ItemType Directory -Path $vigiloopReplay | Out-Null
git archive --format=zip --output "$vigiloopReplay\source.zip" HEAD
Expand-Archive -LiteralPath "$vigiloopReplay\source.zip" -DestinationPath "$vigiloopReplay\candidate"
Copy-Item -LiteralPath "$vigiloopRepo\backend\normalize.py", "$vigiloopRepo\backend\verdict.py" -Destination "$vigiloopReplay\candidate\backend"
Copy-Item -LiteralPath "$vigiloopRepo\eval\holdout" -Destination "$vigiloopReplay\candidate\eval" -Recurse
Set-Location -LiteralPath "$vigiloopReplay\candidate"

$env:APERTUS_MODEL = 'swiss-ai/Apertus-v1.5-70B'
$vigiloopProviderOrigin = Read-Host 'Enter the independently confirmed event provider origin (scheme and host only)'
& $vigiloopPython -B -X utf8 -m eval.holdout.run --split dev --model --provider-origin $vigiloopProviderOrigin
& $vigiloopPython -B -X utf8 -m eval.holdout.run --split test --model --provider-origin $vigiloopProviderOrigin
# Optional scripted-input scale transport run. This is over the 300-call threshold.
& $vigiloopPython -B -X utf8 -m eval.holdout.run --stress --sample 350 --model --provider-origin $vigiloopProviderOrigin
```

To compare live behavior at baseline, expand the same archive to a second directory, copy only `eval/holdout` there, and run the dev and test commands from that directory. Keep the copied `normalize.py` and `verdict.py` exclusive to the candidate. The original commands below are optional legacy checks. They write scratch results to `eval/results/`.

| Command arguments after `-B -X utf8` | Logical completions per build | HTTP attempts if every call keeps returning 429 |
| --- | --- | --- |
| `-m eval.holdout.run --split dev --model --provider-origin $vigiloopProviderOrigin` | 80 | Up to 240 |
| `-m eval.holdout.run --split test --model --provider-origin $vigiloopProviderOrigin` | 80 | Up to 240 |
| `-m eval.holdout.run --stress --sample 350 --model --provider-origin $vigiloopProviderOrigin` | 350 over 12 workload families | Up to 1,050 |
| `-m eval.benchmark swiss-ai/Apertus-v1.5-70B` | 48, reused for model-alone and hybrid scores | Up to 576 because the legacy benchmark also retries outside the provider adapter |
| `-m eval.false_alarms --model` | 31 at baseline and 30 on the candidate, confirmed with a stubbed provider | Up to 93 at baseline and 90 on the candidate |

The default offline evaluation commands omit `--model` and `--provider-origin`. To replay example 4 offline, run `& $vigiloopPython -B -X utf8 -m eval.holdout.replay_demo` in each archive copy. That command always scripts model responses.

## Live Apertus replay (added on the main machine, 5 December)

`swiss-ai/Apertus-v1.5-70B`, one run per row, run from copies without `.env`. Counts are suspicious /
uncertain / no indicators. "Without" is the same code minus `normalize.py` and `verdict.py` changes.

| Run | Scams | Legitimate | Model answers: success / invalid / failed |
|---|---|---|---|
| Sealed test, without | 13 / 26 / 1 | 3 / 21 / 16 | 75 / 4 / 1 |
| Sealed test, with | 13 / 26 / 1 | 3 / 22 / 15 | 76 / 3 / 1 |
| Development, with | 9 / 31 / 0 | 0 / 16 / 24 | 72 / 7 / 1 |

**These verdict counts mix two kinds of case.** They cover all 80 cases in each run, including the 5, 4 and 8 cases
(in row order) where the model gave no usable answer and the rules verdict stood. The verdict and model status of
each case were not stored, so the counts cannot be split now, and comparing them with the rules-only table in
section B is not a comparison on the same answered cases.

`run.py --model` now reports three groups, each with its case count: `model_answered`, `rules_fallback` and `all`.
`comparison_on_model_answered` scores the rules alone and the rules with the model on the answered cases only. The
extra rules pass makes no model call. A case that raises an exception has no verdict and appears only in `all`, as
an error. No live run has been made with this report yet.

Legitimate cases flagged on the sealed test in both builds: `test-042`, `test-043`, `test-063`. The earlier
statements above that live behaviour is unmeasured refer to the offline pass. Rehearsal variance and the
unrelated-warning control remain open.

A live run of the seven-example demo with the hardening: examples 1-3 formed a candidate; example 4 after
approval was `suspicious` with one possible match (model on) and `suspicious` without a match (model off);
example 5 was `uncertain` with the model and `no_indicators_detected` without it, and matched no warning.

## Development failure inventory

A failure here means a scam not marked suspicious or a legitimate case not marked clear. Signal groups show what the detector recorded. Gaps without a local signal include unfamiliar wording, free-text incident descriptions and limited language cues. These groups do not establish the sender's intent.

### Before

| Outcome | Local signal group | IDs |
| --- | --- | --- |
| Legitimate, uncertain | credential_request | `dev-011`, `dev-013` |
| Legitimate, uncertain | no local signal | `dev-016`, `dev-032`, `dev-048`, `dev-064`, `dev-070`, `dev-071`, `dev-072` |
| Legitimate, uncertain | payment_request | `dev-009`, `dev-015`, `dev-025`, `dev-041`, `dev-043`, `dev-077` |
| Scam, no indicators detected | no local signal | `dev-008`, `dev-018`, `dev-019`, `dev-021`, `dev-022`, `dev-024`, `dev-034`, `dev-035`, `dev-038`, `dev-051`, `dev-052`, `dev-053`, `dev-054`, `dev-055`, `dev-056`, `dev-066`, `dev-067`, `dev-068`, `dev-075` |
| Scam, uncertain | credential_request + payment_request | `dev-002` |
| Scam, uncertain | no local signal | `dev-017`, `dev-023`, `dev-033`, `dev-036`, `dev-065` |
| Scam, uncertain | payment_request | `dev-003`, `dev-004`, `dev-006`, `dev-007`, `dev-020`, `dev-037`, `dev-039`, `dev-050`, `dev-074`, `dev-076` |
| Scam, uncertain | remote_access_request | `dev-005` |
| Scam, uncertain | reward_lure | `dev-040`, `dev-073` |

### After

| Outcome | Local signal group | IDs |
| --- | --- | --- |
| Legitimate, uncertain | credential_request | `dev-011`, `dev-013` |
| Legitimate, uncertain | no local signal | `dev-016`, `dev-032`, `dev-048`, `dev-064`, `dev-070`, `dev-071`, `dev-072` |
| Legitimate, uncertain | payment_request | `dev-015` |
| Scam, no indicators detected | no local signal | `dev-018`, `dev-021`, `dev-051`, `dev-053`, `dev-055`, `dev-066`, `dev-067` |
| Scam, uncertain | credential_request + payment_request | `dev-002` |
| Scam, uncertain | credential_request | `dev-034`, `dev-068`, `dev-075` |
| Scam, uncertain | no local signal | `dev-017`, `dev-023`, `dev-033`, `dev-036`, `dev-065` |
| Scam, uncertain | payment_request | `dev-003`, `dev-004`, `dev-006`, `dev-007`, `dev-008`, `dev-020`, `dev-022`, `dev-024`, `dev-037`, `dev-038`, `dev-039`, `dev-050`, `dev-054`, `dev-056`, `dev-074`, `dev-076` |
| Scam, uncertain | remote_access_request | `dev-005`, `dev-019`, `dev-035`, `dev-052` |
| Scam, uncertain | reward_lure | `dev-040`, `dev-073` |
