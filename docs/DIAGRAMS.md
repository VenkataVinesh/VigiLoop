# VigiLoop diagrams

The editable Mermaid sources are in [diagrams](diagrams/).

## System

[Editable source](diagrams/01-system.mmd)

```mermaid
flowchart TD
  U["Member UI - Ebrima"] --> I["FastAPI validated intake"]
  I --> N["Content normalization: parse, canonicalize, extract, minimize"]
  N --> O["Bounded investigation orchestrator"]
  O --> D["Deterministic evidence tools"]
  O --> A["Approved alerts lookup"]
  O --> M["Optional Apertus interpretation"]
  D --> V["Evidence status and provenance validator"]
  A --> V
  M --> V
  V --> R["Cautious verdict, reasons, limits, next action"]
  R --> U
  U --> C{"Member opts into sharing?"}
  C -->|No| Z["No shared report"]
  C -->|Yes| DB["Minimized reports DB"]
  DB --> CL["Campaign match + connection reasons"]
  CL --> ANA["Analyst review"]
  ANA --> DEC{"Approve?"}
  DEC -->|No| HOLD["Rejected or held"]
  DEC -->|Yes| PUB["Approved community alert"]
  PUB --> A
```

## Normalization

[Editable source](diagrams/02-normalization.mmd)

```mermaid
flowchart TD
  A["Submit: email/SMS/URL/screenshot/call text"] --> B["File, type, length and content checks"]
  B --> C["Ephemeral intake"]
  C --> D{"Channel parser"}
  D --> E["Email header/MIME/HTML text extraction"]
  D --> F["SMS/WhatsApp paste extraction"]
  D --> G["URL parsing and defang recognition"]
  D --> H["Screenshot OCR if available + manual correction"]
  D --> I["Call description: member-reported claims"]
  E --> J["Canonical matching text, preserving evidence"]
  F --> J
  G --> J
  H --> J
  I --> J
  J --> K["URL/hostname/claimed brand/payment cues"]
  K --> L["Language hint and source provenance"]
  L --> M["PII/secret minimization"]
  M --> N["Schema validation and redacted model payload"]
  N --> O["Investigation orchestrator"]
```

## Evidence and verdict

[Editable source](diagrams/03-evidence.mmd)

```mermaid
flowchart TD
  A["Normalized sanitized submission"] --> B["Initialize evidence ledger"]
  B --> C["Observed signals and heuristic rules"]
  C --> D{"Has eligible domain indicator?"}
  D -->|Yes| E["Allowlisted passive domain/reputation adapter"]
  D -->|No| F["Record not_checked + reason"]
  E --> G["Approved alert exact/controlled lookup"]
  F --> G
  G --> H{"Model enabled and time budget?"}
  H -->|Yes| I["One structured Apertus call"]
  H -->|No| J["Evidence-only explanation"]
  I --> K["Validate all claims against evidence IDs"]
  K --> L{"Output valid?"}
  L -->|No| J
  L -->|Yes| M["Deterministic verdict policy"]
  J --> M
  M --> N["Suspicious / Uncertain / No indicators detected"]
  N --> O["Next action + unverified facts + statuses"]
```

## Campaign review

[Editable source](diagrams/04-campaign.mmd)

```mermaid
flowchart TD
  A["Member consents to share"] --> B["Minimized report: non-private indicators"]
  B --> C["Indicator / sanitized template comparison"]
  C --> D{"Substantive corroboration?"}
  D -->|No| E["Keep standalone report"]
  D -->|Yes| F["Candidate campaign with link reasons"]
  F --> G["Analyst reviews evidence and negative controls"]
  G --> H{"Approve warning?"}
  H -->|No| I["Rejected or pending"]
  H -->|Yes| J["Approved alert index"]
  J --> K["Future fourth submission"]
  K --> L["Investigator queries approved alert"]
  L --> M["Shows verified source of match and limits"]
```

## Parallel workstreams

[Editable source](diagrams/05-workstreams.mmd)

```mermaid
flowchart TD
  A["M0: agree contract, owners and rules"] --> B["Venkat: intake + evidence + policy"]
  A --> C["Ebrima: existing member UI"]
  A --> D["William proposed: reports + campaigns + tests"]
  B --> E["M1: backend verified analysis"]
  C --> F["M3: working frontend integration"]
  D --> G["M4: consented sanitized reports"]
  E --> F
  E --> G
  G --> H["M5: candidate campaigns"]
  H --> I["Analyst review + alerts"]
  F --> J["M6: four-message demo"]
  I --> J
  J --> K["M8: test failures, privacy, latency"]
  K --> L["M9: clean README/reproducible release"]
  L --> M["M10: Saturday freeze + submit"]
```
