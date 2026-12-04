# Architecture and contract review

The archive covers the four challenge stages across five technical lanes. The [project context](../PROJECT_CONTEXT.md) connects member intake, evidence-backed verdicts, consent-based reporting, and analyst-approved early warnings. This review records open decisions found during setup. Resolve them with the affected owners in M0 and record decisions in [Sources and decisions](SOURCES_AND_DECISIONS.md).

| Area | What the archive specifies | Open decision |
| --- | --- | --- |
| Analysis route | [API Contract](API_CONTRACT.md) proposes `POST /api/v1/analyses`. [Milestones](MILESTONES.md) uses `POST /analyses` for M1. | Venkat and Ebrima confirm the versioned route or record any compatibility alias before either side wires the request. |
| Contract status | [README](../README.md) calls the proposed contract frozen. The [contract checklist](API_CONTRACT.md#8-contract-freeze-checklist) still requires owner agreement and a frontend integration check. | Track the contract as proposed pending agreement in M0. Track the runtime frontend check in M3. |
| Input privacy and language | [Normalization](NORMALIZATION.md) mentions `locale_hint` and an external-processing notice or consent. The proposed request specifies `response_language` and lacks a model-processing field. | Agree the distinct input hint and output language semantics, the model-processing disclosure or consent mechanism, and the value/error behavior. Keep community opt-in separate. |
| Images and OCR | The [API](API_CONTRACT.md) makes multipart OCR optional. [Normalization](NORMALIZATION.md) calls for member correction or manual text paste. | Agree the correction flow, size limits, fallback payload and error codes before promising screenshot support. |
| Evidence and model status | [Evidence tools](EVIDENCE_TOOLS.md) and [Normalization](NORMALIZATION.md) describe internal signal states. The [API](API_CONTRACT.md) shows illustrative wire states and an evidence-only failure path. | Lock the allowed enums and map heuristic, timeout, disabled and malformed-output states to UI behavior. Verify provider access and model identifiers before enabling Apertus. |
| Reports and warning lifecycle | The [architecture](ARCHITECTURE.md) discusses idempotency, source provenance and revocation. The [API](API_CONTRACT.md) leaves idempotency semantics, TTL and revocation operations open. | Agree report retry behavior, data retention/deletion, analyst authorization, audit fields, and a workflow for revocation or expiration. A candidate must never enter the feed. |
| Cross-language similarity | [Architecture](ARCHITECTURE.md#candidate-campaign-algorithm-v0) starts with shared indicators across DE/FR/IT/EN and leaves semantic embeddings optional. | Test multilingual variants with a shared signal and benign similar messages. If the agreed scope includes cross-language semantic matches without a shared indicator, define the method, threshold and test cases before claiming support. |
| Contribution feedback | [Project context](../PROJECT_CONTEXT.md) proposes a member-facing receipt and optional measured impact feedback. The [API](API_CONTRACT.md) specifies a receipt message. | Confirm whether receipt alone meets the briefing requirements and whether a follow-up experience needs an agreed field or endpoint. |
| Release and integration | [Milestones](MILESTONES.md) requires a clean release and offline fallback. The archive contains no runtime configuration, prerequisites or verified deployment. | Confirm component commands, environment names, hosts, event times and submission rules. Follow the [setup guide](SETUP.md) as those details become available. |

## In-scope acceptance checks

- Cover email, SMS, URL, screenshot fallback and call-description intake. Preserve provenance through parsing, normalization and redaction.
- Verify adaptive evidence checks, real status records, honest verdicts and a reproducible disabled or failed model path.
- Require explicit report opt-in and prove opt-out and repeat submissions behave correctly. Keep raw private content out of persistent reports and logs.
- Show explainable campaign grouping and a benign negative control. Require human approval and verify a subsequent investigation can cite the approved alert with its limits. Verify revoked or expired warnings remain excluded.
- Test prompt-injection handling and unauthorized analyst actions with synthetic cases. Record reproducibility, integration results, known limitations and measured figures in M8–M10.
