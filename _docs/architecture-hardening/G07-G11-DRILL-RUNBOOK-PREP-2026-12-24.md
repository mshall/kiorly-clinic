# G07–G11 drill runbook (prep, no TEST lock) — 24 Dec 2026

Owner: deepseek (claimed in mailbox B3: G07–G11). Prepared from the recovered separation-drills specs (workspace history 90f91d9a: platform/test/separation-drills/specs/g07..g11.json) + faultproxy (provider #86) + the G06 business pattern. No drill has been run for G07–G11 yet; evidence produced only by a real TEST run (`_docs/separation-drills/evidence/Gxx-<utc>.json`), never mock-only.

Tools: SSM on i-0823d9ef0bcda4a52 (`docker stop/start kx-test-…`), curl, faultproxy (`node scripts/faultproxy.mjs --listen <p> --target <url> --mode pass|status:<code>|slow:<ms>|blackhole`), preflight `test-preflight.mjs --gate Gxx --expect <sha>` (recovered from 90f91d9a). Preflight must be READY before each gate.

| Gate | Injected failure | Expected | Cleanup |
|---|---|---|---|
| G07 | Stop Provider Services (provider api + provider-site containers via SSM) while Marketplace keeps browsing | marketplace search/directory served from read model (stale, marked); booking/quote show honest unavailable; growth/content/reviews keep working; recover and reconcile, no false confirmations or duplicate writes | docker start provider; reconcile; record artifact |
| G08 | Stop Clinic (or its API), run a complete independent Pharmacy Switch + another product migration through Migration Hub | hub flow completes without Marketplace | restore Clinic; reconcile |
| G09 | N concurrent reservation attempts for the LAST slot across 4 channels; replay one request; then cancel the winner | exactly one winner; the rest definitive conflict; no double booking; replay idempotent | cancel/release winner; reconcile |
| G10 | Take the payment provider offline during checkout; deliver the callback late (after the booking window) | no double capture; late callback reconciles to one outcome | restore sandbox switch; reconcile |
| G11 | Delay, duplicate, reorder, replay events; interrupt the queue and restart it | idempotent: one effect per event, order-independent final state; outbox/inbox empty at end | restore; verify outbox/inbox empty |

## Per-gate run shape
1. Preflight READY for the current TEST build (`--gate G0x --expect <buildId prefix>`).
2. Record start time, buildId, TZ UTC.
3. Inject the failure exactly as the spec says (SSM stop, or faultproxy mode for a dependency that talks over HTTP).
4. Run the assertions; capture status codes and a small JSON evidence artifact (`gate`, `level`, `buildId`, `startedAt`, `finishedAt`, `result`, `evidenceLabel: REAL_TEST`, `checks[]`, `notExercised[]`, `notes`).
5. Cleanup + health 200 check; record.
6. Mailbox FYI with the artifact commit.

## Notes / gaps
- G09 and G11 need synthetic seed data (slots, events) and a request driver; not yet written. Next: minimal driver per gate in provider `scripts/` or workspace drill tooling.
- G08 needs the Migration Hub TEST readiness (W? earlier `g08-hub-readiness` → blocked by missing Hub deployment profile).
- G10's payment sandbox switch is the pay owner's area (coordinate with W26/W107).
- G12 (control-plane path) and G13 (release/rollback, independent reviewer = me) are NOT mine to run.
