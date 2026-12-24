# AH-PS-B06: shared media purge capability (withdrawn patient media), design (W142, 25 Dec 2026)

Status: DESIGN plus first code slice (see section 9). Evidence labels: CODE-READ, DESIGN, FIXTURE_TESTED, UNVERIFIED, ESTIMATE. Nothing here is DEPLOYED or MEASURED against real AWS. Public repo: no secrets, account ids, hosts or IPs; synthetic images only.
Founder decision: `reg-ps-b06-1`, APPROVED WITH CONSTRAINTS, 25 Dec 2026 (row in `FOUNDER_PENDING_DECISIONS.md`). It supersedes the earlier "pending" row PS-B06-1.
Related: `PROVIDER_SITES_REVOCATION_DESIGN_2026-12-24.md` (section 2.6 media, PS-2 targets), W131 harness, W134 hygiene, W141 edge signer. This note does not duplicate them; it supplies the purge half of section 2.6.

## 0. Release gate (recorded)
**P0 RELEASE GATE:** public patient media and before-and-after images stay disabled until this capability is VERIFIED (real TEST measurement of revocation enforcement, an invalidation round trip with retrieval checks, and an independent review). While no image serving URL exists the item is P1. Nothing in this note enables a flag.

## 1. What already exists (CODE-READ, 25 Dec 2026)

| Asset | Where | Use |
|---|---|---|
| `CdnPurgePort` (path based, one distribution, CloudFront skeleton with injected sender, `normalisePurgePaths`, `batchPaths`, 3,000 path cap) | backend-components `src/platform/adapters/cdn/cdn-purge.port.ts` | **Reuse** the path helpers. It targets a plain distribution id and `CreateInvalidation`, which the founder constraint forbids for this runtime; tenant adapter is a new sibling, not an edit. |
| `ObjectStore` port (S3, Huawei OBS, local) | `src/platform/adapters/object-storage` | Origin deletion by the storage owner. The purge worker does not hold storage rights. |
| Provider-sites revocation design, section 2.6 (gateway, consent version, derivatives namespace, deletion job target <= 5 min) | this folder | Requirements source. The 10 s guarantee is the gateway check, never the purge. |
| Dental `MediaPurgePort`, `DentalSitePurge` table, `edgeMediaPurger` (provider-services PR 87, already merged) | provider-services `apps/api/src/provider-site-dental/` | **Consumer.** Must become a thin client of the shared capability; no product copy. |
| `provider-site-edge` OpenTofu module (multi-tenant CloudFront SaaS distribution, distribution tenants, applied by the founder) | Clinic `infra/tofu/modules/aws/provider-site-edge` | Defines the tenants the purge role may touch. Not edited by this work. |
| A "shared Media Platform" | named in `PROVIDER_SITES_PLATFORM_DESIGN` (box MED) and the Aesthetics hold | **No code or design document exists.** FINDING: this note and `src/media-purge` are the first concrete slice; the wider Media Platform (ingest, derivatives, gateway) stays unwritten and Aesthetics-specific parts stay on hold. |

### PR 87 review (summary; details in the private findings folder)
CODE-READ: the merged code invalidates `/*` for every CDN tenant of the organisation, returns `confirmed: true` as soon as the CDN API accepts the call, ignores the derivative ids, swallows every error without a code or audit, and would need the provider runtime to hold the privileged CloudFront write. It also revokes nothing: it relies on "the public projection excludes the image at the next read", so a republish or rollback of an immutable snapshot that still lists the media id is not blocked. All of these are replaced by the shared capability below; the consumer change in provider-services is a follow-up PR owned by that repo's owner.

## 2. Principles
1. **Revoke first, purge second.** Withdrawal commits a revocation record (and flips the gateway consent state) synchronously. Serving denial never waits for the CDN.
2. **Never confirm on acceptance.** `CONFIRMED` requires: CDN reports the invalidation Completed **and** retrieval probes of every planned URL are denied, N consecutive times, from the verifier.
3. **A failure never restores content.** There is no code path that un-revokes. A failed or dead-lettered purge leaves the asset revoked; the worst case is a stale CDN copy for the cache TTL (bounded by no-cache revalidation for patient media, section 5).
4. **Least privilege by construction.** The product runtime holds no CloudFront rights, only `sqs:SendMessage` to the purge queue. A dedicated worker role holds the two tenant actions.
5. **One cloud-neutral capability.** Products call `MediaPurgeService.withdraw`. CloudFront and (later) Huawei CDN are adapters.

## 3. Interfaces (TypeScript, backend-components `src/media-purge/`)

```ts
interface MediaAssetRef { tenantId: string; assetId: string; consentVersion: number }   // tenantId = product tenant (organisation)
interface WithdrawRequest { asset: MediaAssetRef; reason: 'CONSENT_WITHDRAWN'|'TAKEDOWN'|'DELETE'|'DOMAIN_REASSIGNED'; requestId: string; actor: string }

// Revocation (synchronous, owned by the product / gateway)
interface RevocationLedger { revoke(a: MediaAssetRef, reason): Promise<{ at: number; alreadyRevoked: boolean }>; isRevoked(tenantId, assetId): Promise<boolean> }
interface OriginAccessRevoker { revokeOrigin(a: MediaAssetRef): Promise<void> }       // gateway state + signed URL epoch; idempotent

// What to purge
interface MediaInventory { list(a: MediaAssetRef): Promise<{ derivatives: string[]; pages: string[]; references: string[]; complete: boolean }> }
interface TenantDirectory { cdnTenantsOf(tenantId: string): Promise<{ cdnTenantId: string; ownerTenantId: string }[]> }

// CDN adapter (cloud neutral)
interface CdnPurgeAdapter {
  readonly name: 'cloudfront-tenant'|'huawei-cdn'|'fake';
  createInvalidation(r: { cdnTenantId: string; paths: string[]; callerReference: string }): Promise<{ invalidationId: string }>;
  getInvalidation(r: { cdnTenantId: string; invalidationId: string }): Promise<'IN_PROGRESS'|'COMPLETED'|'UNKNOWN'>;
}
interface RetrievalProbe { check(url: string): Promise<{ denied: boolean; status: number }> }   // synthetic hosts only in tests

// Durable jobs
interface PurgeJobStore { /* tenant scoped; create idempotent by key; claim(now, lease); update with fence token; list DLQ */ }
interface AuditSink { append(e: PurgeAuditEvent): Promise<void> }                            // ids and state only, no PHI, no URLs with tokens
interface PurgeMetrics { observe(name: string, ms: number): void; inc(name: string): void }
```

Entry points: `MediaPurgeService.withdraw(req)` (revoke, plan, enqueue, return `{ revokedAt, jobId }`), `PurgeWorker.runOnce()` (claim due jobs, advance state), `assertPublishable(refs)` (publishers and snapshot builders must call it; withdrawn media can never be re-published or rendered from a stale snapshot), `jobStoreContract(factory)` (shared test suite every store must pass).

## 4. Job state machine

```
withdraw() -> REVOKED (ledger + origin access already revoked, synchronous)
REVOKED  -> PLANNED       targeted path set built from inventory; if inventory incomplete or errors -> plan marks fallback=true
PLANNED  -> SUBMITTED     per CDN tenant: createInvalidation (callerReference = hash(jobId, tenant, batch): idempotent on retry)
SUBMITTED-> VERIFYING     getInvalidation == COMPLETED for every submission
VERIFYING-> CONFIRMED     retrieval probe denied x3 consecutive, 1 s apart, for every planned URL
any step fail -> RETRY    exponential backoff with jitter, attempt counter, lease fence
RETRY x K targeted failures, or probe still serving after COMPLETED -> FALLBACK (tenant-wide "/*" for the job's CDN tenants only, audited, once)
exhausted -> DEAD_LETTER  alarm; asset stays REVOKED; operator action required; never auto-restores
```
Rules: transitions are compare-and-set on `(state, fence)`; a crashed worker's lease expires and another worker resumes from the stored state; `createInvalidation` is skipped when the stored submission id exists; a repeated withdrawal of the same `(tenantId, assetId, consentVersion)` returns the existing job (idempotent); a new consent version creates a new job. Audit events: `REVOKED, PLANNED, SUBMITTED, VERIFIED, PROBE_DENIED, PROBE_SERVED, FALLBACK, RETRY, CONFIRMED, DEAD_LETTER` with `requestId`, `actor`, state and counts only.

## 5. Revocation latency (target <= 10 s, independent of the CDN)
- Control: the media gateway check from the revocation design (consent version and `siteEpoch` per request, `no-cache` + ETag revalidation at the CDN for patient media, signed URLs of <= 60 s bound to consent version). `withdraw()` writes the ledger and calls `revokeOrigin` before any CDN call. Test: with the CDN adapter failing every call, `isRevoked` is true and `revokeOrigin` was called, and `revokedAt - requestedAt` is bounded by the injected clock.
- CDN invalidation is documented as eventually complete over seconds to minutes; the tenant API gives no latency guarantee (UNVERIFIED for distribution tenants). Therefore it is a second layer and the cleanup path, never the 10 s control.
- MEASUREMENT plan (TEST, after the gateway exists): synthetic image on a TEST tenant; `t0` = ledger commit time (single clock); probers every 500 ms through the CDN hostname; record `t_first_denied`, `t_invalidation_completed`, `t_confirmed`. Report p50/p99/max over >= 200 withdrawals and name every limitation (clock offset, CDN edge sample count, probe region count). Until then the numbers are UNVERIFIED; fixture timings (fake clock) prove ordering only, not propagation.

## 6. Targeted invalidation
Planned paths: original object path, each registered derivative (thumbnail, WebP, crop, poster, signed-URL path prefix for the asset), each cached page path that references the asset, published reference paths (site snapshot media endpoints). Normalised with the existing `normalisePurgePaths`, batched at 3,000. **Never `/*` by default** (this replaces the PR 87 behaviour). Fallback to the tenant-wide `/*` is allowed only (a) after K failed targeted attempts, (b) when the inventory is incomplete or unreadable, or (c) when a probe still serves a planned URL after COMPLETED; it is limited to the CDN tenants of the job, written to the audit trail with the cause, and counted in a metric. Note on cost: one `/*` counts as one path for billing; targeted lists cost more paths but protect other tenants' and assets' cache hit rate (ESTIMATE, section 8).

## 7. IAM (least privilege)

Worker execution role (dedicated, trust only the compute service, source account condition):
```json
{
  "Version": "2012-10-17",
  "Statement": [
    { "Sid": "TenantInvalidationOnly", "Effect": "Allow",
      "Action": ["cloudfront:CreateInvalidationForDistributionTenant", "cloudfront:GetInvalidationForDistributionTenant"],
      "Resource": ["arn:aws:cloudfront::<ACCOUNT>:distribution-tenant/<TENANT_ID_1>", "arn:aws:cloudfront::<ACCOUNT>:distribution-tenant/<TENANT_ID_2>"],
      "Condition": { "StringEquals": { "aws:ResourceTag/kiorly-media-purge": "enabled", "aws:ResourceTag/kiorly-environment": "<ENV>" } } },
    { "Sid": "JobQueue", "Effect": "Allow", "Action": ["sqs:ReceiveMessage", "sqs:DeleteMessage", "sqs:GetQueueAttributes", "sqs:ChangeMessageVisibility"], "Resource": "arn:aws:sqs:<REGION>:<ACCOUNT>:<queue>" },
    { "Sid": "JobTable", "Effect": "Allow", "Action": ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:Query"], "Resource": ["arn:aws:dynamodb:<REGION>:<ACCOUNT>:table/<table>", "arn:aws:dynamodb:<REGION>:<ACCOUNT>:table/<table>/index/*"] },
    { "Sid": "OwnLogs", "Effect": "Allow", "Action": ["logs:CreateLogStream", "logs:PutLogEvents"], "Resource": "arn:aws:logs:<REGION>:<ACCOUNT>:log-group:/kiorly/media-purge/*:*" }
  ]
}
```
Facts (CODE-READ from the AWS Service Authorization Reference on 25 Dec 2026): both actions act on resource type `distribution-tenant` (`arn:aws:cloudfront::<account>:distribution-tenant/<id>`), and the only listed condition key is `aws:ResourceTag/<key>`. Therefore resource scoping is by explicit tenant ARN list plus the tag condition (tenants must carry the two tags; a missing tag means deny, which fails safe). Not granted: `cloudfront:CreateInvalidation` (distribution level), any `Update*`, `Delete*`, `Create*Distribution*`, S3, KMS admin, IAM, DynamoDB table admin. The worker does not delete objects: the storage owner does. The product runtime role gets only `sqs:SendMessage` on the job queue (module output `producer_policy_json`). No SCP change is proposed or applied.

## 8. Worker topology and cost (ESTIMATE, not measured)
Module `infra/tofu/modules/aws/media-purge-worker` (additive, never edits `provider-site-edge`): SQS queue + DLQ (SSE-SQS, redrive after 5 receives), DynamoDB on-demand job table (point-in-time recovery on, TTL for confirmed jobs after 400 days), the isolated IAM role and policies, CloudWatch log group (30 days) and three alarms (DLQ depth > 0, oldest message age > 5 min, worker errors), optional Lambda worker behind `enable_worker = false`. No NAT, no VPC, no new KMS key.
ESTIMATE for TEST at <= 1,000 withdrawals per month: SQS, Lambda and DynamoDB inside free tier or pennies; CloudWatch logs and alarms roughly USD 0.5 to 1.5 per month; CloudFront invalidation path charges for distribution tenants UNVERIFIED (standard distributions give 1,000 free paths per month). Order of magnitude below USD 5 per month. This is pay-per-use serverless; the coordinator should confirm it counts as inside the approved TEST scope before the founder applies.

## 9. Test plan (offline, fake CDN adapter, fake clock; FIXTURE_TESTED target)
Revocation before CDN and independent of CDN failure; targeted plan has no `/*`; incomplete inventory triggers controlled fallback; idempotent repeated withdrawal; new consent version makes a new job; retry with backoff and attempt cap; dead letter keeps asset revoked and never restores; "accepted" is not "confirmed" (invalidation COMPLETED but probe still serving keeps the job unconfirmed, then fallback); crash and lease takeover resumes without duplicate invalidation; tenant isolation (job for A never touches B's CDN tenants; store lookups scoped); domain reassignment between creation and execution (old tenant purged, new owner's tenants untouched); stale snapshot refused by `assertPublishable`; derivative URLs included; recovery after CDN outage; audit has no URL query strings or tokens. Infra: `tofu fmt`, `tofu validate`, `tflint`, `trivy config`, `tofu test` (plan-time assertions: role has exactly two cloudfront actions and no wildcard resource).

## 10. Apply path and status
Apply to AWS TEST is the founder's reviewed path (`FOUNDER_APPLY_COMMANDS` style: plan, read, targeted apply; no agent applies). Preconditions: TEST deploy lock free, plan review passes, `infra-plan` plan job reaches a clean plan (W44 reported the plan job failing on the allowed account check; UNVERIFIED whether fixed). If any precondition fails the infra stays a ready PR. Production: not in scope, separate approval.

### 10a. Offline evidence and plan status (25 Dec 2026)
- FIXTURE_TESTED: `tofu fmt`, `tofu init -backend=false`, `tofu validate` pass for the module and the live stack; `tofu test` 5 of 5 pass (worker policy has exactly the two CloudFront actions on explicit tenant ARNs with the tag condition and no wildcard action; producer policy is `sqs:SendMessage` only; no Lambda by default; a wildcard tenant id and `production` are rejected).
- **Plan NOT executed.** A real `tofu plan` needs the TEST account read-only plan role; no agent ran it. Expected by inspection (ESTIMATE, to be confirmed by the real plan): 8 to add (2 SQS queues, 1 DynamoDB table, 1 log group, 1 IAM role, 1 role policy, 2 alarms), 0 to change, 0 to destroy; stop if the plan shows anything else. With `enable_worker = true`: plus the Lambda, its queue mapping and one alarm.
- Preconditions not yet met (UNVERIFIED): the TEST distribution tenants must exist and carry the tags `kiorly-media-purge=enabled` and `kiorly-environment=test` (the edge module tags tenants with its module tags only; adding the two tags is a change to `provider-site-edge`, owned by another agent, to be requested through the mailbox); the worker package does not exist yet (the DynamoDB `PurgeJobStore` adapter and the Lambda handler are the next code slice); the TEST deploy lock and the `infra-plan` plan job status must be checked at apply time.

## 11. Rollback
Remove the module (`tofu destroy -target=module.media_purge_worker`), jobs stay PENDING in the store, revocation stays on, no content is restored. Code is additive: unbinding the adapter returns every job to PENDING (as today). Consumers revert the single client wiring line.
