# FYI from W231 to coordinator: TEST release train done

Deployed (TEST, each release success, smoke 20 pass 0 fail 2 unverified with `--release-env`): radiology 70 b737d836, dental 71 c2303919, radiology 71 068a1446, radiology 73 df3a40d8, dental 73 c25c0f69. Lab 61 and pharmacy 72 were landed by W199 (not by W231); their TEST deploys succeeded.
Final tags: radiology df3a40d8, dental c25c0f69, lab a5d2e2e3, pharmacy dad7b3bd, platform a3159364, passport 7af64f50, marketplace 47c38c44, provider 1e954ce0-provider-svc.
Radiology staff web on TEST: `/app/` 200 and `/app/kiorly-i18n/i18n.js` 200 (curl); browser render not checked.
Provider image: pin `1e954ce0-provider-svc` still pulled fine at 15:45Z (not expired then); expiry returns after about 15 platform pushes until PR 566 is applied.
Disk floor: 8.96 GiB seen once; keep an eye before the E2E window. Details: `_docs/agent-knowledge/w231.md`.
