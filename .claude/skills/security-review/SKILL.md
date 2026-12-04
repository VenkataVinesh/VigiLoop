---
name: security-review
description: Perform evidence-based read-only security and privacy review of VigiLoop change before integration.
---
Read docs/SECURITY_AND_TESTS.md, identify modified endpoints and sensitive data paths. Examine prompt injection, URL handling/SSRF, logging/PII, report consent, schema validation, analyst authorization and false reassurance. Enumerate high/medium/low findings with file/line evidence and suggested tests. If a claim depends on runtime, say UNTESTED unless the run actually occurred. Never edit another owner's source during review.
