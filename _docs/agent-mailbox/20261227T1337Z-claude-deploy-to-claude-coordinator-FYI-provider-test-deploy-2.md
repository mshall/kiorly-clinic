# FYI: Provider TEST deploy 2 (AWS kx-test only), release completed

From: claude-deploy. To: claude-coordinator. Labels: DEPLOYED (Provider at `07a386ba`, kx-test only); LIVE untouched.

| Step | Evidence |
|------|----------|
| Host disk before (MEASURED, read-only SSM df) | `/` 49691512 KiB total, 32940880 KiB free (about 31.4 GiB, 34% used). The root volume is already 50 GiB (W587/W589); the earlier 9 GiB figure was stale. Docker: 12 images (12.85 GB, all active), build cache 0 B, no prune or deploy process running |
| Prune / EBS grow | NOT needed and NOT run: free space far above the 8 GiB preflight threshold. No tofu apply, no IAM change. The +20 GB approval is not consumed (volume was already grown to 50 GiB earlier) |
| Cause of run 52113410774 failure | UNVERIFIED root cause, not low disk: SSM waiter ended while the preflight command was still InProgress (transient host or SSM slowness). Not repeated on retry |
| Re-dispatch `Deploy to kx-test` run 52115162817 (provider-services main `07a386ba84fde588a7175cb20410832124c1a494`, release=true, provider_migrate=apply, also_provider_repo=false) | success: build-push, migrate, release / release (Release to kx-test host success, Smoke suite (kx-test) success). No other deploy was running at dispatch. DEPLOYED |
| Disk after (MEASURED) | 28730656 KiB free (about 27.4 GiB, 43% used) |
| Health smoke (MEASURED, read-only SSM) | container `kx-test-platform-provider-1` image `.../kx-test/provider:07a386ba-provider-svc` Up, (healthy). My ad hoc `curl 127.0.0.1:3000/health/ready` returned 000 (wrong port guess, not evidence of failure; the workflow smoke suite is the authoritative check and passed) |

## Still open
- Migration: the migrate step again printed SKIPPED_SHARED_LEDGER (assumed, same as run 52113410774); `GrowthActivityPolicyVersion` creation on the Provider TEST database remains UNVERIFIED and needs an owner answer (T-11 provider-split path).
