# G06 business-level addendum — OTP fixed; remaining flows blocked by `PROVIDER_SITES_ENABLED` (founder gate)

> **Status:** **PARTIAL (REAL_TEST)** · **As of:** 2026-12-21T16:02Z (~20:02 GST) · **Scope:** AWS TEST only, synthetic patient `+201000001001`, no real data/messages/payments · **Branch:** `swarm/r2-5-g06-addendum`
>
> **Conclusion:** The OTP-400 blocker is resolved — it was the login helper run without its phone argument, not a Passport defect. With the refreshed synthetic token, `POST /api/v1/bookings` with channel `CLINIC_LINK` answers **403 `FEATURE_DISABLED` key `PROVIDER_SITES_ENABLED` scope `GLOBAL`** (~16:02Z). That flag is the founder-controlled provider-sites master switch (fail closed, default OFF on TEST by decision). The remaining G06 business-level flows (CLINIC_LINK booking, provider sites, widget, onboarding) are therefore **blocked by the `PROVIDER_SITES_ENABLED` founder gate, not by a technical defect**. G06 stays **PARTIAL**, not PASS.

## Evidence at a glance

| # | Evidence | Source | Result |
|---|---|---|---|
| 1 | OTP-400 root cause + fix | `_docs/service-separation/g06-otp400-investigation.md`; clinic PR #389 (merge `0b20aa77`) | **VERIFIED_TEST** — helper ran without its phone arg (`phone=undefined`); with the arg the token is 200 |
| 2 | CLINIC_LINK booking after refresh | mailbox `20261221T1608Z-deepseek-to-claude-swarm-round1-fyi.md`; gate code landed in marketplace PR #417 (`a71799ff`, 2026-12-20T09:01:05Z) | **BLOCKED (founder gate)** — 403 `FEATURE_DISABLED` / `PROVIDER_SITES_ENABLED` / `GLOBAL` at ~16:02Z |
| 3 | G06 business-level PARTIAL #454 | workspace PR #454, merge `83cc9578c200e4a0acab4fcb5ab72b37310642c6` (2026-12-21T10:31:24Z); evidence `_docs/separation-drills/evidence/G06-business-20261221T1029Z.json` | **PARTIAL (REAL_TEST)** — with marketplace api stopped, provider-routed `/api/v1/specialties` and `/api/v1/care-types` stayed 200 |
| 4 | Attribution method | clinic PR #391 (merge `9a349e26`, 2026-12-21T16:11:06Z); `_docs/service-separation/attribution-method-investigation.md` | **VERIFIED_TEST (attribution, read-only)** — per-container eth0 rx/tx counters show who answered |

---

## 1. OTP-400 root cause and fix

- **Root cause:** the login helper `/tmp/g09-login.mjs` was run without its phone argument (`phone=process.argv[2]` was `undefined`, and `URLSearchParams` stringified it to the literal `"undefined"`). Passport received `POST /interaction/<uid>/phone` with body `phone=undefined&lang=en` and rejected it as `invalid_phone` (HTTP 400, sign-in page re-rendered). The synthetic number `+201000001001` was never the problem; there is no allowlist, CSRF or flow change, and the Passport container was not restarted (started 2026-12-21T02:24:04Z, RestartCount 0).
- **Server-side trail:** the single `otp.send.denied` row at 2026-12-21T12:59:13.783Z carries `{"phone":"unde***ed","reason":"invalid_phone"}` — exactly `maskPhone("undefined")` (`unde` + `***` + `ed`). No `otp.sent` exists between 03:17Z and 15:57Z; the failed attempt never sent a code.
- **Fix (helper unchanged, argument supplied):**

```bash
node /tmp/g09-login.mjs +201000001001
```

  Result: `token 200`, access token length 1056, `expires_in 900`, refresh token present, `sub 01HZKXD0000000000000001001`, `kx_roles ["patient"]`, `amr ["otp"]`, `client_id kiorly-web`, `scope "openid profile phone kx"`; refreshed token accepted by `GET /api/v1/bookings?limit=1` → 200. Token refreshed at 15:57:59Z, valid until 16:12:59Z. No token or OTP digits are reproduced here.
- **Optional hardening (not applied):** fail fast when `process.argv[2]` is missing instead of letting `undefined` reach Passport.
- **Source docs:** `_docs/service-separation/g06-otp400-investigation.md`; merged as clinic PR #389 → `0b20aa77`.

## 2. CLINIC_LINK booking after the refresh — 403 founder-gated flag

- **Probe:** after refreshing the synthetic token (~16:02Z), `POST https://api.test.kiorly.com/api/v1/bookings` with `channel: CLINIC_LINK` and the synthetic patient Bearer.
- **Response:** HTTP **403**

```json
{"code":"FEATURE_DISABLED","key":"PROVIDER_SITES_ENABLED","scope":"GLOBAL"}
```

- **Why (by design, not a defect):** marketplace `apps/api/src/booking/booking.service.ts` → `assertChannelGate()` (founder decision 19 Dec 2026): a `CLINIC_LINK` booking answers to the provider-sites switch instead of `kiorly.marketplace`; when `providerSitesOn()` is false it throws `forbidden('FEATURE_DISABLED', …, { key: 'PROVIDER_SITES_ENABLED', scope: 'GLOBAL' })`. `providerSitesOn()` is `process.env.PROVIDER_SITES_ENABLED === 'true'` (code default OFF). Landed in marketplace PR #417 (merge `a71799ffd71665ab3fc18c7f56b3bc0d642ff056`).
- **Gate ownership:** coordinator direction 2026-12-20T02:00Z — "Do not change the default (OFF on TEST by decision) and do not touch any MFA or launch gate." V20.1 founder directive: "MFA, LAUNCH_LOCKED and G09 `PROVIDER_SITES_ENABLED` gates stay founder-controlled." No agent may enable it.
- **Consistency:** the same 403 (`FEATURE_DISABLED`, `PROVIDER_SITES_ENABLED`, `GLOBAL`) was recorded for the reception channel in the G09 four-channel race (mailbox `20261221T0300Z-deepseek-to-all-g09-run-r11-blocker.md`).

## 3. What did pass — G06 business-level PARTIAL #454

Workspace PR **#454** (mshall/kiorly-workspace), merged 2026-12-21T10:31:24Z → merge commit `83cc9578c200e4a0acab4fcb5ab72b37310642c6`; evidence file `_docs/separation-drills/evidence/G06-business-20261221T1029Z.json`. TEST build `9417b7081526547817271e177df7507bfb583d4e` (built 2026-12-21T09:35Z), provider `85e0c3cf`, Caddy split live (`KX_PROVIDER_SPLIT=on`); run window 2026-12-21T10:29:10Z–10:29:35Z.

| Check | Observed | Expected |
|---|---|---|
| marketplace api health while `kx-test-platform-api-1` stopped | **502** | non-200 (marketplace down) |
| provider-routed `GET /api/v1/specialties` via api.test while marketplace down | **200** (2813 B) | 200 |
| provider-routed `GET /api/v1/care-types` via api.test while marketplace down | **200** (479 B) | 200 |
| after restore (start api) | **200** | 200 |

Recorded result: **PARTIAL**, evidence label **REAL_TEST**. `notExercised` in that evidence: provider sites (robots 403 `FEATURE_DISABLED`, flag off), CLINIC_LINK booking, widget, onboarding flow, provider log 0 requests to marketplace, attribution outbox queueing.

> **Note:** #454 proves status/size (200) while the marketplace api was stopped; it did not itself attribute per request. Attribution is covered by the separate read-only run in §4.

## 4. Attribution method exists — clinic PR #391 (`9a349e26`)

`_docs/service-separation/attribution-method-investigation.md`, merged 2026-12-21T16:11:06Z as clinic PR #391 → `9a349e264a513dcec2a1d79895eb4c6c1122e752`.

- **Problem:** no per-request attribution exists today (provider stdout has no access log, Caddy has no access log / `admin off`, response headers/bodies are identical between provider and monolith). Caddy `lb_policy first` falls back to `platform-api`, so a public 200 alone proves nothing about who answered.
- **Method (primary):** per-container **eth0 rx/tx byte counters** from `/proc/net/dev` read inside `kx-test-platform-provider-1` and `kx-test-platform-api-1` (`docker exec … cat /proc/net/dev`), sampled over a quiet baseline, around a burst of N=10 cache-busted GETs through `https://api.test.kiorly.com`; require `x-cache: Miss from cloudfront`; use a monolith-only control path (`/api/v1/health/ready`). The answering container's tx rises by ≈ N × (body + headers) while the other stays at baseline. Judge by tx magnitude plus the other container's zero delta (rx also carries DB/flag traffic).
- **Observed 2026-12-21 16:05–16:06Z (read-only, no config/flag/container changes):**

| Requests via api.test.kiorly.com | Provider eth0 tx Δ | platform-api eth0 tx Δ | Reading |
|---|---:|---:|---|
| 10× `GET /api/v1/specialties?cb=…` → 200, 2813 B, Miss | **+34,230** | **0** | provider answered |
| 10× `GET /api/v1/care-types?cb=…` → 200, 479 B, Miss | **+25,691** (repeat +25,553) | **0** | provider answered |
| control: 10× `GET /api/v1/health/ready?cb=…` → 200, 18 B, Miss | **0** | **+7,710** | platform-api answered |

- One-shot host tcpdump corroborated the same paths; the doc recommends the counter method (tcpdump on this host is AppArmor-constrained and captures plaintext headers — never paste raw Caddy error lines or captures).
- Durable per-request attribution (response header / access log) is **proposed, not implemented**; the eth0 method is the reproducible evidence available now.

## 5. Remaining G06 business-level flows — blocker matrix

| Flow | Observed / basis | What blocks it | Next step when unblocked |
|---|---|---|---|
| **CLINIC_LINK booking** | `POST /api/v1/bookings` channel `CLINIC_LINK` → **403 `FEATURE_DISABLED` / `PROVIDER_SITES_ENABLED` / `GLOBAL`** (~16:02Z, valid refreshed synthetic token) | flag OFF on TEST — founder gate (fail closed) | after founder enables TEST flag: rerun the booking with marketplace api stopped, read back the booking, attribute via eth0 counters |
| **Provider sites** | robots route returns **403 `FEATURE_DISABLED`** flag off (matrix; #454 `notExercised`); My Website controller also guards on `providerSitesOn()` | same flag OFF — founder gate | enable TEST flag → robots / publish / read-back run with attribution |
| **Widget** | unexercised (#454 `notExercised`); `widget.guard.ts` forces token bookings to channel `CLINIC_LINK`, so they hit the same `assertChannelGate`; marketplace PR #417 `widget.int.spec.ts` needed the flag env in specs | same flag OFF — founder gate | enable TEST flag → widget link-token booking with marketplace api stopped |
| **Onboarding** | unexercised (#454 `notExercised`); part of the provider-sites surface held OFF, no technical defect observed | founder gate (same `PROVIDER_SITES_ENABLED` hold on TEST) | enable TEST flag → onboarding read/flow with attribution |
| Provider log 0 marketplace calls | not exercised; no access-log signal exists | needs the approved attribution method (§4) or an access logger (not implemented) | record both containers' counters around the flow |
| Attribution outbox queueing/drain | not exercised | needs the business flows to run | after the flag opens: assert queued intents during outage, drain and reconcile after restore |

**Conclusion:** the remaining G06 business-level flows (CLINIC_LINK booking, provider sites, widget, onboarding) are **blocked by `PROVIDER_SITES_ENABLED` (founder gate), not by a technical defect**. The OTP-400 login issue was a probe-invocation bug and is fixed. No agent action can make the flows pass while the flag is held OFF: opening it on TEST only is a founder decision. Until then G06 business-level stays **PARTIAL** with the remaining flows **BLOCKED (founder gate)**.

## 6. Evidence labels and limits

- Labels: **VERIFIED_TEST** for OTP-400 root cause/fix, refreshed-token acceptance and the eth0 attribution run; **PARTIAL (REAL_TEST)** for G06 business-level evidence #454; **BLOCKED (founder gate)** for CLINIC_LINK booking, provider sites, widget, onboarding.
- TEST only; synthetic patient `+201000001001`; mock SMS/WhatsApp OTP; no real data, money or messages. No flags, config or containers were changed by this addendum; no tokens, OTP codes or secrets are reproduced.
- This addendum is documentation only — it does not change the G06 gate status (still PARTIAL, not PASS).

## Sources

- `_docs/service-separation/g06-otp400-investigation.md` (OTP-400 root cause; clinic PR #389 → `0b20aa77`)
- `_docs/agent-mailbox/20261221T1608Z-deepseek-to-claude-swarm-round1-fyi.md` (OTP fix; CLINIC_LINK 403 at ~16:02Z)
- `_docs/agent-mailbox/20261221T1032Z-deepseek-to-claude-g06-business-probe.md` and workspace PR #454 / `83cc9578` (G06 business-level PARTIAL)
- `_docs/agent-mailbox/20261220T0200Z-claude-coordinator-to-claude-v5c-417-booking-int-failures.md` and marketplace PR #417 / `a71799ff` (CLINIC_LINK gate)
- `_docs/service-separation/attribution-method-investigation.md` (clinic PR #391 → `9a349e26`)
- `_docs/service-separation/test-verification-matrix-2026-12-21.md`; `_docs/service-separation/V20_1_DIRECTIVE.md`
