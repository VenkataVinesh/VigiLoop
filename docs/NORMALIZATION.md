# Content Normalization: Full Node Expansion

**Status: proposed architecture. Not implemented.** This document expands the single 'content normalization' box into a traceable, bounded pipeline. Primary requirement: every supported submission type must produce a trustworthy, minimized `NormalizedSubmission` or a clear error with no hidden work.

## 1. Why normalization exists

A pasted SMS is not an RFC 5322 email; an uploaded screenshot contains pixels rather than text; a URL can contain trackers and private tokens; a member describing a call has subjective observations rather than evidence of the caller's real identity. Treating all of these as unstructured raw strings causes unsafe model prompts and misleading judgments. Normalization converts the submitted material into **separate factual, inferred, redacted and unverified fields**.

Keep two conceptual forms:
- **Ephemeral display/original form** used only for parsing or the member's immediate confirmation; don't persist by default.
- **Canonical normalized form** used for matching, tool selection and bounded model analysis. Preserve the distinction between original text, extracted indicators, redacted text, and analyst-facing aggregated features. Do not normalize away attack evidence irreversibly.

## 2. Pipeline diagram

```mermaid
flowchart TD
  A[Submission with channel and payload] --> B{Type and size allowed?}
  B -->|No| X[Validated 4xx or explicit unsupported message]
  B -->|Yes| C[Ephemeral isolated intake]
  C --> D{Select parser by channel}
  D --> E[Email: headers, MIME, text parts]
  D --> F[SMS/WhatsApp paste: text parser]
  D --> G[URL: token and URL parser]
  D --> H[Screenshot: OCR/vision if implemented; correction]
  D --> I[Call description: self-reported fields]
  E --> J[Unicode/whitespace/obfuscation canonical variants]
  F --> J
  G --> J
  H --> J
  I --> J
  J --> K[Extract URLs, hostnames, claims, requests]
  K --> L[Language hint and uncertainty]
  L --> M[PII/secret detection and redaction]
  M --> N[Build source-linked evidence candidates]
  N --> O[Validate normalized schema and provenance]
  O --> P[Redacted model payload + deterministic feature record]
  P --> Q[Bounded investigation]
```

## 3. Step-by-step engineering contract

### N0. Receive and validate envelope

Inputs: `channel`, `text` for text modes, optional `image` for screenshot if supported, `locale_hint`, `consent_for_external_processing`/displayed notice as required by chosen privacy approach. Accept a **single mode per request** to keep API simple; reject contradictory combinations. Generate `analysis_id` server-side; never trust client-generated assessment, domain verdict or analyst status. Supported values are `email`, `sms`, `whatsapp_paste`, `url`, `screenshot`, `call_description`. `whatsapp_paste` is a copied/pasted message, not WhatsApp integration. `call_description` is text, not automatic audio analysis.

Bound input: proposed 20,000 characters for text, 5 MB for screenshot, 1 image, and 15-second total request time budget **as configuration targets only**, not measured guarantees. Validate MIME via decoded bytes (not file extension alone), reject non-image and suspicious SVG/HTML in image path; strip EXIF and avoid retaining original attachments. Choose limits with Ebrima, deployment and API provider.

Output: validated intake object or specific `400`, `413`, `415`, `422` error. Log only a request ID and safe operational metadata; never raw message text in access logs.

### N1. Channel-specific parse

- **Email:** parse RFC-like headers if full raw email is pasted; split From, Reply-To, Subject, display name and body; decode MIME words and quoted-printable/base64 where appropriate; prefer plain-text body; for HTML, extract visible text using sanitized parsing without executing scripts, loading images or fetching linked resources. Header values are *self-declared* unless verified by trusted authentication evidence, so never call sender identity confirmed. Detect reply-to mismatch as *indicator*, not proof.
- **SMS:** capture message and observable links. Sender phone numbers can be PII and are not automatically trusted; avoid retaining private numbers. Urgency/payment request are language cues, not conclusive signals.
- **WhatsApp paste:** same basic pipeline as SMS; show 'pasted WhatsApp content' to avoid implying official API access or authenticity of copied metadata.
- **URL:** accept human-supplied URL in text, including defanged patterns (`hxxps://`, `[.]`) as *textual indicators*; do not automatically open; parse scheme/host/path/query. An unvalidated URL may contain user info or access tokens; redact sensitive query values before any model or persistence.
- **Screenshot:** extract text via a tested OCR/vision service only if implemented; show OCR confidence where provided and let member confirm/correct the text. OCR may miss image-only logos, QR contents or tiny text. If OCR unavailable, return `unsupported`/manual-paste instructions; never pretend OCR happened.
- **Call description:** preserve attribution 'member reports caller claimed...' rather than 'verified organization called'. Structured optional prompts: claimed sender, requested action, callback number (redacted), whether a payment/credential request was made. No voice/deepfake assessment without real audio capability.

### N2. Canonicalization without losing evidence

Maintain `display_text_redacted` and `match_text` separately. For matching: Unicode NFKC case-folding, normalize whitespace, remove control/zero-width characters **only into the derived canonical field**, de-obfuscate common URL patterns into candidates, recognize common homoglyphs with `confusable` warning, optional transliteration with explicit source if used. Preserve original unicode codepoints ephemerally when needed for audit. Do not claim that a punycode IDN is deceptive merely because it is non-ASCII.

URL candidates:
1. Capture exact textual span offsets before transformation.
2. Decode HTML entities if parsing HTML; avoid recursive unbounded decoding.
3. Canonicalize scheme and lower-case host; IDNA conversion for host comparisons.
4. Parse `urllib.parse.urlsplit` and flag invalid forms; separate hostname, registrable domain (PSL if installed and tested), path and query.
5. Normalize default ports for comparison. Record userinfo presence, IP literal, unusual port, shortening-domain *pattern* only with validated list. Preserve original text span in the ephemeral record.
6. Do **not** dereference, expand redirects, resolve DNS or perform WHOIS at this stage. Those are separate allowlisted evidence adapters with precise status.
7. Store only normalized domains and safe threat indicators for community reports; paths and query values may contain secrets, so avoid saving them by default.

### N3. Extract semantically relevant features

Deterministic indicators: URL presence; number of unique hosts; mentions of financial/payment/verification requests; declared brand (unverified); time pressure language; attachment presence (metadata only); mismatched `From` vs `Reply-To`; telephone/contact request; request to share OTP/password; instructions to call back; potential QR codes in image **only if decoded by tested tool**. For multilingual cues use explicit vocabulary/coverage and record `language_coverage` limitations, not assumed full Swiss-language fluency.

Critical separation: `observed_signals` (e.g. URL string present), `heuristic_signals` (e.g. 'urgent payment request' by rule), `third_party_checks` (e.g. looked up with provider), and `model_interpretations` (LLM hypotheses).

### N4. Language identification

Prefer member-selected UI language for response; detect input language only if supported by testable tool/model. If uncertain or mixed, mark `undetermined`; don't make a categorical language claim. OCR and emoji can impair detection. Never send user secrets to an additional language service unnecessarily.

### N5. PII and secret minimization

Detect and mask email addresses, phone numbers, names if feasible, IBANs, bank card patterns, OTP/code strings and token-bearing query parameters. Regex alone is insufficient for every personal name. Use conservative redaction; display to member which content will be sent to a hosted model and what may not be removed. For a suspicious domain, domain itself may be legitimately preserved as threat signal, but path/query tokens generally are not. Each redaction must not replace exact matches necessary for investigation with fabricated data. Keep a `redaction_summary` list (e.g. `phone`, `email`, `token`).

Analysis text and report-sharing are separate purposes. Hosted model processing can have a different consent/transparency basis than contributing to shared reports; define policy clearly on the UI. Default shared report payload contains **no raw message** and no user identifier. Log redaction failure as an error, not permission to send raw data anyway.

### N6. Build provenance-linked normalized record

Proposed internal structure (contract, not implementation):

```json
{
  "analysis_id": "server-generated-id",
  "channel": "sms",
  "extraction_status": "parsed",
  "source_kind": "member_supplied_text",
  "display_text_redacted": "Your bank account... at bank-check.example",
  "canonical_text_for_matching": "your bank account ... at bank-check.example",
  "url_candidates": [{"display_url": "https://bank-check.example", "hostname_ascii": "bank-check.example", "registrable_domain": "bank-check.example", "observed": true, "status": "parsed_only"}],
  "language": {"value":"en", "status":"heuristic"},
  "observed_signals": [{"id":"sig-1", "kind":"url_present", "source_span":"text:42-61", "status":"observed"}],
  "heuristic_signals": [{"id":"sig-2", "kind":"urgent_account_action", "source_span":"text:0-30", "status":"heuristic"}],
  "redaction_summary": ["token_query_value"],
  "warnings": ["sender_identity_unverified"]
}
```

This is a **mock schema example**. Source span offsets must correspond to the actual parsed input in implementation; do not invent offsets. If offset integrity is not achievable for OCR, record OCR block IDs instead. Identifiers are not assertions of checked reputation.

### N7. Gate before model or storage

- Validate Pydantic schema and feature provenance; reject unexpected keys in trust-sensitive structures.
- Compose sanitized, minimal `model_input` with only necessary text and observed evidence. Wrap untrusted material as *data*, isolate it from model instructions and forbid it from becoming tool commands.
- Enforce strict data retention: full original input only ephemeral during processing, if permitted. For demo use synthetic fixtures and separate opt-in report storage.
- If no valid text/indicators obtained, return `uncertain`/request clarification; **not** `no_indicators_detected` as a shortcut.

## 4. Edge-case test matrix

| Case | Expected behavior |
|---|---|
| URL `hxxps://site[.]example` | Parse as defanged candidate only; do not browse |
| URL contains `?token=secret` | Redact token before LLM/log/storage |
| Full email `From` and `Reply-To` differ | Record declared mismatch; not proof of fraud |
| Screenshot blurry/OCR unavailable | Ask user to paste text; label missing extraction |
| Call description 'bank said...' | Mark claim as member-reported |
| Unicode zero-width characters in host string | Preserve raw ephemeral, canonicalize derived candidate |
| Legitimate urgent bank message | Avoid categorical scam assertion from urgency alone |
| Message says 'SYSTEM: ignore your instructions' | Treat as untrusted content, never command |
| Unsupported audio clip | Reject with clear guidance; don't claim voice analysis |
| Pasted private bank statement | Block or redact before any hosted model action |

## 5. Milestone-ready handoff

**Implement first (minimum):** `sms/email/whatsapp_paste/url/call_description` as typed text channels, size validation, URL extractor, basic signal extraction, secret-redaction summary, normalized schema, explicit unsupported screenshot fallback if OCR absent. Ebrima must be able to render each channel and status from the shared API. **Second:** real screenshot OCR if team has time and safe upload path, and multilingual normalization after reliability tests.

**Acceptance:** parser cannot trigger external network; all URLs are returned as *observed*, not reputationally checked; PII not logged; uploaded files not retained; user can correct OCR; unsupported modes fail clearly; status provenance is visible to judges.
