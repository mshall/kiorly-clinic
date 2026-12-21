# G06 probe blocker — Passport `/phone` returned 400: investigation

> **Status:** **VERIFIED_TEST (TEST, synthetic phone +201000001001 only)** · **As of:** 2026-12-21T16:00Z (20:00 GST) · **Branch:** `swarm/5-g06-otp` · **Base:** `9dcd1fc8`
>
> **Root cause (confirmed from Passport's own audit row):** the failing `POST /interaction/<uid>/phone` did **not** carry `+201000001001`. It carried the literal string **`undefined`** (`phone=undefined&lang=en`) because the probe was run without its phone argument (`process.argv[2]` was `undefined`). Passport rejected that as `invalid_phone` (HTTP **400**, sign-in page re-rendered with the error). The synthetic number is fine; the unmodified probe with the argument succeeds and `/tmp/g09-token.json` was refreshed.

## TL;DR

| Question | Answer | Evidence |
|---|---|---|
| Is `+201000001001` still accepted / allowlisted? | Yes. There is no allowlist on the phone step: it only checks E.164 format (`/^\+[1-9]\d{7,14}$/`), then phone/IP rate limits and lockouts. | `otp.ts:43`, `otp-sender/src/core.ts:51`; `otp_send_log` (+201000001001) and `audit_events` show `otp.sent` at 15:57Z |
| Did the flow / form change (CSRF, hidden fields)? | No CSRF token exists. The form has `phone` (required), hidden `lang` and `mode`; `name`/`consent` are register-only. Sending only `{phone, lang:'en'}` returns **200** (code page). | HTML in §2; live POST results §3 |
| What produced the 400? | `otp.send` → `invalid_phone`; the audit row records the masked phone `unde***ed`, which is exactly `maskPhone("undefined")`. | `audit_events` 2026-12-21T12:59:13.783Z; `maskPhone` = first 4 + `*`×(len−6) + last 2 |
| Rate limit / lockout? | No. Those return **429** (`phone_rate_limited` / `ip_rate_limited` / `locked`) with `Retry-After`, never 400. `otp_lockouts` active: 0. | `interactions.ts:287-291`; DB query §4 |
| Passport deploy/restart at the failure time? | No. `kx-test-passport-1` runs image `…/kx-test/passport:897f19bf`, started 2026-12-21T02:24:04Z, RestartCount 0. | `docker inspect` via SSM §4 |
| Fix | Run the probe **with the number**: `node /tmp/g09-login.mjs +201000001001` | Full pass output §5 |

## 1. What was checked (read-only)

- Worktree `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/swarm-5-g06-otp`, branch `swarm/5-g06-otp`, HEAD `9dcd1fc8` (clean before this file).
- `/tmp/g09-login.mjs` read (probe: `/auth` → `/interaction/<uid>` → `POST /phone` → `kx-test-otp.sh --last` → `POST /verify` → follow → `/token`).
- Live TEST endpoints: `GET /auth`, `GET /interaction/<uid>`, `POST /interaction/<uid>/phone`, `POST /interaction/<uid>/verify`, `POST /token`, `GET /healthz`, `GET /api/v1/bookings?limit=1` (Bearer).
- Passport source at the deployed SHA `897f19bf` (read via GitHub API, read-only): `apps/dev-idp/src/interactions.ts`, `views.ts`, `otp.ts`, `packages/otp-sender/src/core.ts`.
- kx-test host, read-only via the same SSM path `scripts/kx-test-otp.sh` uses: `docker ps` / `docker inspect kx-test-passport-1`, `docker logs -t … | grep "to=+201000001001 "` (codes masked), and read-only `SELECT`s through `docker exec … node` against Passport's Postgres (`audit_events`, `otp_send_log`, `otp_lockouts`, `otp_challenges`).
- No OTP digits, tokens or secrets are reproduced here. No TOTP step was reached or attempted (login `amr:["otp"]`, `acr urn:kiorly:acr:basic`, roles `["patient"]`).

## 2. Interaction page HTML (GET)

```
GET https://passport.test.kiorly.com/auth?client_id=kiorly-web&redirect_uri=https%3A%2F%2Ftest.kiorly.com%2Fauth%2Fcallback
    &response_type=code&scope=openid+profile+phone+kx+offline_access&state=<random>&code_challenge=<S256>&code_challenge_method=S256
  -> 303  Location: /interaction/<uid>
           Set-Cookie: _interaction, _interaction.sig, _interaction_resume, _interaction_resume.sig
GET https://passport.test.kiorly.com/interaction/<uid>   (same cookie jar)
  -> 200  text/html; charset=utf-8, 52,155 bytes
     <title>Sign in with Kiorly Passport - Kiorly Passport</title>
     <h1>Welcome back</h1>  /  <h1>Create your account</h1>
```

Form (verbatim structure, `<uid>` elided):

```html
<form method="post" action="/interaction/<uid>/phone">
  <input type="hidden" name="lang" value="en">
  <input type="hidden" name="mode" id="mode" value="login">
  <label for="phone">Mobile number</label>
  <input id="phone" class="phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" required dir="ltr" ... placeholder="+201000000001">
  <!-- register tab only: <input id="name" name="name" ...> and <input type="checkbox" id="consent" name="consent" value="1" required> -->
  <button type="submit">…</button>
</form>
<form id="kx-back" method="post" action="/interaction/<uid>/cancel" hidden><input type="hidden" name="lang" value="en"></form>
```

- **No CSRF token, no nonce, no extra hidden input.**
- Only `phone` is needed for the sign-in (login) tab; `lang` and `mode` are the hidden inputs the browser would submit. Omitting `mode` is accepted: `modeOf(undefined)` → `undefined`, and `otp.send` does not depend on it (`interactions.ts:274-297`).
- Error text observed for an invalid number (`views.ts:49`): *"Enter a valid mobile number in international format."* — rendered inside this same sign-in page, which is why the 400 body looked like the sign-in HTML.

## 3. Live POST results (TEST, synthetic)

| Request | Result |
|---|---|
| `POST /interaction/<uid>/phone` body `phone=%2B201000001001&lang=en` (exact probe form, no `mode`) — run at 15:57:16Z | **200**, `Enter your code` page (forms → `/verify`, `/resend`, `/change`); `otp.sent` audit row `+201*******01` |
| Same on a second fresh interaction | **200**, code page |
| `POST /interaction/<uid>/verify` `{code, lang:'en'}` with the code from `bash scripts/kx-test-otp.sh +201000001001 --last` | **303** → `/auth/<uid>` → **303** `https://test.kiorly.com/auth/callback?code=…&state=…` (probe's `follow()` handles the 303 chain; state matched) |
| `POST /token` (authorization_code + PKCE verifier) | **200**, access token len 1056, `expires_in: 900`, refresh token present |
| `GET https://api.test.kiorly.com/api/v1/bookings?limit=1` with new Bearer | **200**, JSON array (synthetic session accepted) |
| `POST /interaction/<uid>/phone` for non-E164 string (`phone=undefined`) | **400**, sign-in page + invalid-number error, audit `otp.send.denied {reason:"invalid_phone", phone:"unde***ed"}` |

## 4. Server-side trail that pins the root cause

Read-only queries at 15:58–15:59Z on kx-test (`docker exec -i kx-test-passport-1 node --input-type=module`, `pg` Pool on `DATABASE_URL`, `SELECT` only):

- `audit_events`, 2026-12-21T12:00Z…15:50Z, `type='otp.send.denied'`: **exactly one row**
  `2026-12-21T12:59:13.783Z  otp.send.denied  {"phone":"unde***ed","reason":"invalid_phone"}`
- `audit_events`, same window: `otp.sent` only at `03:17:07Z` from the earlier successful probe (`+201*******01`) plus `audit.seal` heartbeats. **No `otp.sent` between 03:17Z and 15:57Z** — the failing request never reached the code send.
- `docker logs -t kx-test-passport-1 | grep "to=+201000001001 "` (codes masked): sends at `02:41:20Z`, `03:17:07Z`, then `15:57:16Z`, `15:57:55Z`, `15:58:07Z` (my three TEST probes). Nothing at 12:59Z.
- `audit_events` after 15:45Z: `otp.sent` at 15:57:16Z / 15:57:55Z / 15:58:07Z and `login.success` at 15:57:28Z / 15:57:58Z, client `kiorly-web`.
- `otp_send_log` since 15:45Z: 3 rows, phone `+201000001001`, IP `94.203.245.180`. `otp_lockouts where until > now()`: **0 rows**. `otp_challenges` for the phone since 15:45Z: 3.
- `docker ps`: `kx-test-passport-1 | Up 14 hours (healthy) | …/kx-test/passport:897f19bf`. `docker inspect`: `StartedAt 2026-12-21T02:24:04Z`, `RestartCount 0`. `GET /healthz` → `{"status":"ok","env":"dev-only","providers":{"sms":"mock","whatsapp":"mock"},"issuer":"https://passport.test.kiorly.com","upstream_issuer":null}`.
- Old token (before refresh): `iat 2026-12-21T03:17:12Z`, `exp 03:32:12Z` → expired, so the saved-token 401 was expected. Refreshed token: `iat 2026-12-21T15:57:59Z`, `exp 2026-12-21T16:12:59Z`, `sub 01HZKXD0000000000000001001`, `kx_roles ["patient"]`, `amr ["otp"]`, `client_id kiorly-web`, `scope "openid profile phone kx"`, `expires_in 900`, refresh token present.

### Why `unde***ed` is the smoking gun

`@kiorly/otp-sender` `packages/otp-sender/src/core.ts:53-54`:

```ts
export function maskPhone(phone: string): string {
  return phone.length <= 6 ? '***' : `${phone.slice(0, 4)}${'*'.repeat(phone.length - 6)}${phone.slice(-2)}`;
}
```

- `maskPhone("undefined")` → `"unde"` + `***` + `"ed"` = **`unde***ed`** (9 chars → 3 stars).
- `maskPhone("+201000001001")` → `"+201"` + `*******` + `"01"` = `+201*******01` (13 chars → 7 stars), exactly the phone in the `otp.sent` rows.

And in `/tmp/g09-login.mjs`: `const phone=process.argv[2];` … `new URLSearchParams({phone, lang:'en'}).toString()`. When the script is invoked with no argument, JS `URLSearchParams` stringifies `undefined` to `"undefined"`, so the body becomes **`phone=undefined&lang=en`**; Passport's handler `westernDigits(form.phone ?? '')` sees `"undefined"`, `E164.test("undefined")` fails, `otp.send` returns `invalid_phone`, and the handler responds **400** with `phoneView({error:'Enter a valid mobile number in international format.'})` — the sign-in page again.

The earlier mailbox note (`_docs/agent-mailbox/20261221T1305Z-deepseek-to-claude-g06-probe-blocker-otp400.md`) says the probe got 400 "previously worked" and suspected the allowlist or a flow change. Neither is the case: the one denied attempt at 12:59:13Z carried a non-phone string. The probe must have been invoked without the number argument (or with it lost by the caller) on that run.

## 5. Exact fix — refresh the synthetic session

```bash
node /tmp/g09-login.mjs +201000001001
```

- The phone argument is **mandatory** and must be a single E.164 token starting with `+` (synthetic numbers only: `+201000001001`…`1012`). Quote it if the shell could touch `+`.
- Full pass output of the unmodified script at 15:57:59Z:

```
after authorize 303 https://passport.test.kiorly.com/interaction/Hts3k6K5WQVPjbe0nceOBe5YHf5OE8_eLTsfRN-rWUp
phone page 200
send otp 200
otp digits len 6
verify 303
callback 303 test.kiorly.com/auth/callback
token 200 access len 1056
sub 01HZKXD0000000000000001001 roles ["patient"]
```

- It overwrote `/tmp/g09-token.json` (valid `15:57:59Z` → `16:12:59Z`, 15 min). Re-run the command when it expires; there is no need for TOTP (patient role, basic ACR, `amr:["otp"]`).
- **Rate limits:** 5 codes per phone per hour, 20 per IP per hour; exhaustion returns **429** + `Retry-After` (`phone_rate_limited` / `ip_rate_limited`), never 400. Three sends were made for `+201000001001` between 15:57Z and 15:58Z, so at most two remain in that hour window (they roll off by ~16:57Z). `kx-test` runs SMS/WhatsApp in **mock** mode; codes are only readable with `bash scripts/kx-test-otp.sh +201000001001 --last` from the v6 workspace (AWS CLI on account 990597228737).
- **Optional probe hardening (not applied to `/tmp/g09-login.mjs`):** fail fast on a missing argument instead of letting `undefined` become the phone:

```js
const phone = process.argv[2] ?? '';
if (!/^\+[1-9]\d{7,14}$/.test(phone)) { console.error('usage: node /tmp/g09-login.mjs +<E164>'); process.exit(2); }
```

## 6. Notes / limits of this investigation

- The 400 was reproduced only as the `invalid_phone` path above; the denied audit row is the server-side record of the failing run (12:59:13Z) and names the masked phone `unde***ed`, which matches `"undefined"` exactly. The original failing command line itself was not captured, so "argument missing / lost at the caller" is inferred from the payload rather than observed; no allowlist, CSRF, hidden-field or deploy cause exists in the code, DB or container state.
- `/tmp/g09-login.mjs` was run unchanged; only the refreshed `/tmp/g09-token.json` was written by it. This document is the only repo change.
- Evidence labels: **VERIFIED_TEST** (live TEST, synthetic patient, mock OTP); source read at deployed SHA `897f19bf`; container and DB checks read-only on kx-test.
