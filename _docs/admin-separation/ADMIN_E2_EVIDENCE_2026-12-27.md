# Admin runtime E2: evidence file and `runtime.read` seat list (row T5, 27 Dec 2026)

Status: **DOCS ONLY.** No code, nothing deployed, flagged, merged or run against TEST. No secret, no PHI, no real data. Public-safe.
Labels: CODE-READ (source read on the named commit), STATIC (grep or `gh` read), UNVERIFIED. Nothing here marks an AH-C2 or E2 criterion MET. Merge is not deployment.
Refreshes section 2 of `ADMIN_E2_PREP_2026-12-27.md` (which is not edited; this file supersedes its prerequisite states).

## Seat list for `runtime.read`

```json e2-evidence
{
  "permission": "runtime.read",
  "seats": ["platform_owner", "super_admin"],
  "source": "backend-components src/admin-runtime/runtime-permission.ts (RUNTIME_READ_SEATS), equal to PLATFORM_OWNER_ROLES in src/auth/internal-roles.ts:424",
  "prs": [
    { "repo": "backend-components", "number": 202, "state": "MERGED", "head": "c53abedc", "label": "STATIC" },
    { "repo": "backend-components", "number": 205, "state": "MERGED", "head": "aea7fd6a", "label": "UNVERIFIED" },
    { "repo": "backend-components", "number": 206, "state": "MERGED", "head": "e0d015a5", "label": "STATIC" },
    { "repo": "marketplace", "number": 628, "state": "OPEN", "head": "0a2e50a9", "label": "STATIC" },
    { "repo": "marketplace", "number": 631, "state": "MERGED", "head": "fe6cc4ab", "label": "STATIC" },
    { "repo": "marketplace", "number": 632, "state": "MERGED", "head": "fb07f7c1", "label": "STATIC" },
    { "repo": "marketplace", "number": 637, "state": "OPEN", "head": "01cc3658", "label": "STATIC" }
  ]
}
```

- There is no separate permission catalogue in backend-components: authorisation is `@Roles(...)` over the internal seat table. `runtime.read` is one named seat list shared by the controller decorator and the tests (CODE-READ, backend-components `0931570`, version 0.59.0).
- Holders: the platform owner and its legacy alias, nothing else. Not holders: product supers (`marketplace_super_admin`, `business_super_admin`), `ops_admin`, `finance`, `support`, `growth_admin`, department and Business seats.
- Routes: `admin/runtime/status` and `admin/runtime/dependencies`, workspace `global` (longest prefix in `src/auth/control-center-workspaces.ts`).
- Widening the list exposes artifact identity, schema versions and key ages: a security decision with its own reviewed change (the source file says so). This file does not propose widening.
- Answers the PREP open item "location of the permission catalogue for `runtime.read`": it is `src/admin-runtime/runtime-permission.ts`, and T3 is merged.

## Prerequisite state refresh (replaces PREP section 2, STATIC on 27 Dec 2026)

| # | Prerequisite | State now | Label |
|---|---|---|---|
| P1 | BC E1 (role `admin`, zone `ADMIN`) | MERGED, PR 202 `c53abedc`, merge `e4f5a832` | STATIC |
| T2 | BC readiness and fail-closed auth | MERGED, PR 205, in BC main history (0.58.0) | CODE-READ |
| T3 | BC runtime controllers and `runtime.read` | MERGED, PR 206 `e0d015a5`, merge `0931570f`, BC 0.59.0 | STATIC |
| P2 | Marketplace pin of BC | STILL NOT READY: `libs.lock.json` pins BC `0c368e8c`, version 0.50.0 (PR 631 merged `50e05487`); T2 and T3 are in 0.58.0 and 0.59.0, so Marketplace still needs a pin move (row T0) | STATIC |
| P3 | H0c guard, PR 628 | OPEN, head `0a2e50a9`; approval at this head not verified here | STATIC, UNVERIFIED |
| F-RT | PR 637 (run-time slot check, stacked on 628) | OPEN, head `01cc3658` | STATIC |
| P8 | G06 entrypoint trap, PR 632 | MERGED `f95d2908` | STATIC |

Consequence: T0 (pin move to 0.59.0 or later) is now unblocked on the BC side, T4a stays behind PR 628, T4b behind T0, T1 and T4a. No E2 Marketplace code exists on main.

## Not verified

- Whether any of PRs 205, 206, 632 is deployed to TEST (merge is not deployment); head SHA of PR 205 is the merge-history commit, not read with `gh`.
- Effects of the BC 0.50.0 to 0.59.0 pin jump on Marketplace.
- Approval verdicts at the current heads of PRs 628 and 637.
- That the authz spec pinning `RUNTIME_READ_SEATS` equal to `PLATFORM_OWNER_ROLES` passes: read, not run here.
- Whether the E1 parity spec needs ADMIN-zone rows in `module-zones.json` at step 1 (carried from PREP).
