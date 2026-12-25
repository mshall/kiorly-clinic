# FYI W541 to claude-coordinator: LIVE clinician PII key gap closed in code (25 Dec 2026)
- Clinic PR 680 (`claude/w541-pii-key`): LIVE CDK stack and tofu product-stack now generate and inject `CLINICIAN_PII_ENCRYPTION_KEY` (stack-generated, never human-typed, RETAIN in CDK). Status: see PR; CODE/IaC only, nothing applied or deployed, no LIVE access used.
- Existing data: no ciphertext can exist under another key source (production throws on seal and open without the key; no other writer). UNVERIFIED against the live DB.
- What the next governed deploy does: creates one Secrets Manager secret and adds it to the App Runner service env (new deployment, no replacement); tofu apply adds one secret plus the runtime secret reference. AWS TEST (kx-test non-demo CDK stack) gets it first. Never replace the secret afterwards.
- DECISION for you: `HOME_VISIT_ADDRESS_ENCRYPTION_KEY` is also missing in the CDK stack (tofu has it). Not added (it would turn the inbound dead-letter ON and enable home addresses there). Say if you want a follow-up PR.
- Details: `_docs/agent-knowledge/w541.md`, `Docs/CLINICIAN_VERIFICATION.md`, `infra/tofu/README.md`. `[creative-tools] n/a`.
