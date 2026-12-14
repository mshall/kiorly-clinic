# §08E Dr Ahmed Shall — read-only study (no mutations)

**Scope:** AWS TEST / pilot observability only. **No** patient PHI export, **no** merges, **no** seed, **no** S3 deletes.

## Allowed in this agent run

| Probe | Result | Evidence |
|-------|--------|----------|
| `GET https://clinics.test.kiorly.com/api/v1/health/ready` | `{"status":"ok","database":"ok"}` | Authless ready |
| Live org mutations | **NOT PERFORMED** | Standing order: Dr Ahmed read-only |
| Aggregate PHI queries | **NOT PERFORMED** | No approved read-only aggregate credential in agent |

## Required to complete §08E properly

1. Platform-admin **read-only** AWS role (or TEST replica) with SELECT-only on non-PHI operational metrics.
2. Explicit founder approval string for any tenant-scoped aggregate that could include Dr Ahmed Shall Group.
3. Output limited to counts / rates — never names, phones, MRNs, document keys.

## Status

**BLOCKED** — agent has public health only; no approved RO aggregate path. Label: `NOT_RUN` for tenant metrics.
