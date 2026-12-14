# MIG-03 / OPS-02 status

## MIG-03 (Windows agent code signing)

| Need | Status |
|------|--------|
| Code-signing certificate in CI / Secrets Manager | **ABSENT** in this agent |
| Signed agent binary for Migration Hub | **BLOCKED** |
| Unsigned local harness | May run in TEST only with explicit `ALLOW_UNSIGNED_MIG_AGENT=1` (not production) |

## OPS-02 (integration contracts catalogue)

| Surface | Status |
|---------|--------|
| `GET /enterprise/interop/integration-contracts` | **BUILT** (partnerCertified=false) |
| Partner-certified contracts | **BLOCKED** until legal/partner packets exist |
| Catalogue expansion | Use interop list; do not mark certified |

Evidence: `apps/api/src/enterprise-interop/integration-contracts.core.ts` + controller.
