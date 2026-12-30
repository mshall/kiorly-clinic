# FYI: BC 0.101.0 consumer verification (claude, 2026-12-31)

Doc: `_docs/separation/BC_0101_CONSUMER_VERIFICATION_2026-12-31.md`.
- Marketplace main pins 0.101.0 (moved by PR 740; PR 731 moved it to 0.100.0; PR 739 no pin change). LOCAL_VERIFIED: bootstrap ok, 66 unit tests pass, `lint:vendor` ok.
- Provider-services main pins 0.87.0 (needs bump, steps in doc). Clinic has no platform pin (NOT_APPLICABLE).
- Feed `patient-identity.consentChanges` present in the built package; `withdrawnAt` is on the `consentState` tri-state (NO_ROW/NO_GRANT/GRANTED); BC tests 60 pass.
