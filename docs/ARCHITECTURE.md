# Full Architecture: Five Lanes and All Nodes

**Design document, no implementation yet.** Project scope from the submitted TCS slide: submit -> honest verdict -> community layer -> early warning. VigiLoop connects early warnings back into new assessments.

## Layered system map

```mermaid
flowchart LR
  subgraph L1[1. Member experience - Ebrima]
    A[Email/SMS/URL/WhatsApp paste] --> C[Submission]
    B[Screenshot/call description] --> C
    R[Verdict card and next action] --> S[Opt-in community report]
    T[Member impact and warnings]
  end
  subgraph L2[2. Intake and normalization - Venkat]
    D[FastAPI input validation] --> E[Channel-specific parser]
    E --> F[Canonical forms / URL extraction]
    F --> G[PII minimization / provenance]
  end
  subgraph L3[3. Evidence-backed investigation - Venkat]
    H[Bounded orchestrator] --> I[Deterministic tools]
    H --> J[Approved alert lookup]
    H --> K[Apertus optional interpretation]
    I --> L[Evidence / source validator]
    J --> L
    K --> L
    L --> M[3-state policy verdict]
  end
  subgraph L4[4. Collective detection - William proposed]
    N[Consent-gated sanitized reports] --> O[SQLite report store]
    O --> P[Indicator + text matching]
    P --> Q[Candidate campaigns with reasons]
  end
  subgraph L5[5. TCS analyst review and warning]
    U[Review dashboard] --> V[Approve / reject]
    V --> W[Approved community warning feed]
  end
  C --> D
  G --> H
  M --> R
  S --> N
  Q --> U
  W --> T
  W --> J
```

### Detailed boundaries and data ownership

- **Frontend boundary:** member UI displays a result returned by backend, it does not generate security conclusions. It shows status of analysis, timeout, incomplete OCR, sharing permission, next action, and reviewed warnings distinctly. The analyst view is privileged or marked demo-only.
- **API boundary:** FastAPI validates Pydantic request schema and response schema. Use `Idempotency-Key` for community reports if needed to avoid duplicate clicks; generate IDs server-side. Document CORS origins.
- **Normalization boundary:** multiple inputs -> single trustworthy structured record. Normalization does not perform network checks. See `NORMALIZATION.md` for 8 internal nodes and precise failure modes.
- **Evidence boundary:** tools supply true observed/checked statuses and sources. Model proposes interpretation, validated against evidence ledger. All tool calls bounded. See `EVIDENCE_TOOLS.md`.
- **Verdict boundary:** policy, deterministic validation and language layer produce cautious user action. No unverified model claims become verified statuses.
- **Community boundary:** explicit participation permission; minimized threat indicators, no raw secret text. It's an opt-in *report* versus ordinary analysis. Show contribution count only when measured.
- **Campaign boundary:** link candidate reports with interpretable reasons and negative controls. Thresholds are not statistical guarantees. See matching below.
- **Analyst boundary:** real authorization needed for production; isolated demo mode may use explicitly simulated role. Approval and revocation are audited.
- **Public warning boundary:** only approved, non-private indicators and instructions are exposed. Approved match flows back into future investigations.

## Candidate campaign algorithm v0

1. Each community report supplies a minimal indicator set, `channel`, `kind`, `domain`, `coarsened normalized pattern`, and `evidence statuses` after consent.
2. Calculate features without full personal text: exact suspicious normalized domain match (stronger), related verified URLs or identifiers (strong), semantic/TF-IDF similarity of sanitized text templates (weaker), claimed brand/action family (weak).
3. Compute an interpretable weighted score from these **provisional** inputs. No number means probability of fraud. Record contributions and thresholds.
4. Require either exact substantive shared indicator or combined independent evidence before proposing campaign link; similar urgency language alone should not link unrelated messages.
5. Create candidate cluster and list visible reasons (`shared suspicious host`, `similar delivery-fee demand`) plus contradictory clues.
6. Analyst reviews positives and a legitimate lookalike. Approve/reject and record reason. Do not publish automatically.
7. Approved warnings become searchable by later analyses. Store source, approved timestamp, revocation and review metadata.

**Multilingual:** DE/FR/IT/EN messages could share domain even if language differs; semantic language embeddings are an optional later step only after tested. Start with deterministic host/indicator matching and honest limitations.

## Database outline (SQLite first)

- `analyses(id, created_at, channel, verdict, summary, tool_status, model_status, elapsed_ms, expires_at)` - avoid raw content storage.
- `reports(id, analysis_id, submitted_at, consent_at, minimized_indicators_json, sanitized_template, processing_policy_version)`.
- `report_evidence(report_id, evidence_id, source_type, status, observed_at, tool)` - retain only useful non-private provenance.
- `campaigns(id, status, created_at, updated_at, rationale, reviewed_at, reviewer_demo_id)`.
- `campaign_reports(campaign_id, report_id, similarity_score, reasons_json, evidence_ids_json)`.
- `alerts(id, campaign_id, title, member_advice, reviewed_at, published_at, revoked_at, reviewed_indicator_json)`.
- `audit_events(id, actor, type, target_id, at, metadata_json)` - no sensitive body content.

Indexes: reports by normalized domain, alerts by status + domain, campaigns by state. Avoid a vector database unless actual held-out tests justify one. Stable SQL migration plan when first implementation begins.

## API and event sequence

```mermaid
sequenceDiagram
  participant U as Member UI (Ebrima)
  participant A as API (Venkat)
  participant N as Normalizer
  participant E as Evidence tools
  participant M as Model if available
  participant D as Reports DB (William proposed)
  participant T as Analyst UI
  U->>A: POST /api/v1/analyses
  A->>N: Validate, parse, redact
  N-->>A: NormalizedSubmission
  A->>E: Run allowlisted checks
  E-->>A: Evidence ledger with statuses
  opt Model configured and budget remaining
    A->>M: Sanitized text + checked evidence
    M-->>A: Structured proposed assessment
  end
  A-->>U: Verdict + evidence + limits + action
  opt Member explicitly consents
    U->>A: POST /api/v1/reports
    A->>D: Save minimized indicators
    D-->>A: Report receipt + candidate details
    A-->>U: Contribution acknowledgement
  end
  T->>A: GET /api/v1/campaigns
  T->>A: POST /api/v1/campaigns/id/decisions
  A->>D: Approve reviewed warning
  D-->>A: Approved alert
  U->>A: GET /api/v1/alerts
  A-->>U: Approved warnings only
```

## Dependencies, release design and alternatives

**Preferred:** Ebrima's existing frontend + FastAPI + Pydantic + Python stdlib parsers + SQLite + optional Apertus connector + pytest. Hosting after local repeatability. Integrate with his existing code; never discard existing UI because this brief assumes Next.js.

**Fallback tier 1:** disable live reputation and keep deterministic parser + approved local alert lookup + model if available. **Tier 2:** disable model and return evidence-only `uncertain` with clear next action. **Tier 3:** if integration broken, show a working backend demo using real requests/CLI and label interface incomplete; do not pretend it is integrated.

Avoid enterprise services (Kafka, Kubernetes), unrestricted browsing, opaque LLM multi-agent loops, unnecessary provider accounts and dependence on internet access on presentation day.
