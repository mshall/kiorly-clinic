# FOUNDER-MFA-SESSION-1: run sheet for S04 (and the S10 and S11 pointers) (W641, 26 Dec 2026)

PREPARATION ONLY. Nothing here was executed: no AWS call, no invoke, no host call, no credential created, no flag touched. Labels: the preflight script is `FIXTURE_TESTED` (12 unit tests, offline); every Demo fact is as recorded by W596 and W620 (not re-measured here).
Scope of this sheet: **S04 on the Demo stack** is fully specified. S10 and S11 are listed with their preconditions only (section 9): their exact commands live in the W529 window document and need work that is not built yet.

## 0. STOP: the deployed Demo image cannot do S04 yet (read this first)
| Fact | Evidence | Consequence |
|---|---|---|
| The Demo function was deployed by W620 (run `51944071822`, handler `demo-seed-v2.handler`, CodeSha256 `e171c1bd5314639114e05706f2e0a6716334ea4babd8ee8b471541849b6b0dee`). Its allowed operations are exactly `demo.seed,fixture.kx-test-only-plan,fixture.kx-e2e-org` (`infra/tofu/modules/product-stack/demo_seed.tf` line 41; the "fixture.*" in the W620 note is shorthand). | `demo_seed.tf`, `infra/lambda/demo-seed/run.mjs` (no `fixture.kx-s04-reviewer` branch), `_docs/agent-knowledge/w620.md` | The founder helper `founder-s04-reviewer.sh` (guards: exact operation `fixture.kx-s04-reviewer` in `SEED_ALLOWED_OPERATIONS`) **refuses** `ensure`, `status`, `retire` and `dry` on this image. The preflight script reports `OPERATION_ALLOWED` as refused. This is the safe behaviour. |
| Gate 3 of the W596 runbook (register the operation in the Demo handler, Demo function only; password only through the child environment; the W609 F3 negative test: password absent from plan, result, command line and every log line; redaction test for child output) is **not built**. | W596 runbook section 3 and 6 | Needs a small engineering PR (it is written by an owner lane, reviewed by another, then a governed Demo deploy window). **The founder MFA session for S04 must not be scheduled before that deploy.** |
| Gate 6: the founder's e2e-seed role session must be allowed `lambda:GetFunctionConfiguration` (and `lambda:ListFunctions` unless `KX_DEMO_SEED_FN` is set) on the Demo function. | W596 runbook gate 6 | UNVERIFIED (policy copies are private). Setting `KX_DEMO_SEED_FN` avoids the list call. |

So the real order is: (1) gate 3 PR, independent review, merge; (2) governed Demo deploy; new CodeSha256 recorded; (3) this run sheet with that new value. Section 2 therefore takes the expected CodeSha256 from the **new** deploy record (there is deliberately no default in the script: a stale default would let an old image pass).

## 1. Who does what (one session)
| Actor | Does | Never does |
|---|---|---|
| Founder | AWS MFA to open the scoped `kiorly-test-e2e-seed` session; types the new reviewer password (hidden, twice); scans and types the authenticator code on the Demo site; clicks approve and reject in the product | shares a password, MFA code or secret with an agent or in chat |
| Agent (before) | prepares the config file name and the exact commands; runs the offline preflight on values the founder pasted (non-secret) | calls AWS, invokes the seed, holds any credential |
| Agent (after) | runs the S04 provider half of the journey against the Demo API with the synthetic fixture credential; records evidence | touches the pilot host `clinics.test.kiorly.com`, any production-class host, or an MFA-gated flag |

## 2. Before the session (agent prepares, founder pastes two read-only values)
Terminal of the founder, inside the scoped session (read-only calls):
```bash
export AWS_REGION=eu-central-1
export KX_DEMO_SEED_FN="<exact Demo function name: kiorly-clinics-management-demo-DbSeedFn...>"   # from the Deploy Demo run summary
aws lambda get-function-configuration --function-name "$KX_DEMO_SEED_FN" --query '{sha:CodeSha256,handler:Handler}' --output json
aws lambda get-function-configuration --function-name "$KX_DEMO_SEED_FN" --query 'Environment.Variables' --output json > "$HOME/s04-fnenv.json"
chmod 600 "$HOME/s04-fnenv.json"
```
The file holds ARNs and tags only (no secret value). Delete it at the end (section 6).
Then, from the repo root (offline, no AWS):
```bash
node scripts/business-only/s04-reviewer/s04-founder-session-preflight.mjs \
  --founder-session-id FOUNDER-MFA-SESSION-1 \
  --function-name "$KX_DEMO_SEED_FN" \
  --expected-code-sha256 <CodeSha256 from the new Demo deploy record> \
  --observed-code-sha256 <sha printed above> \
  --observed-handler demo-seed-v2.handler \
  --config-file "$HOME/s04-fnenv.json" \
  --host https://d1ah2uwlpk1js0.cloudfront.net
```
Expected: every line `PASS`, last line `PREFLIGHT OK (offline)`, exit 0. Any `REFUSE` line: stop, do not open the session. Exit 2 = usage error (the script refuses by name any option that looks like a secret). Exit 3 = a precondition failed.

| Refusal id | Meaning | Action |
|---|---|---|
| `FOUNDER_SESSION_ID` | no explicit `--founder-session-id` | the founder states the session id; never inferred |
| `DEMO_FUNCTION_NAME` | not exactly `kiorly-clinics-management-demo-DbSeedFn...` | wrong function: stop |
| `CODE_SHA_MATCH` | deployed image differs from the expected deploy record | wrong or old image: stop, ask the coordinator |
| `HANDLER` | handler is not `demo-seed-v2.handler` | stop |
| `HOST` / `TEST_HOST` | pilot, production-class, `kiorly.com`, http, unknown host | remove it; a TEST host only with `--test-host` and a written reason |
| `PROTOCOL_2`, `OPERATION_ALLOWED`, `ENV_*`, `DEMO_SEED_ALLOWED`, `DB_IDENTITY`, `ARTIFACT_VERSION` | the function does not declare the seed contract, the S04 operation or a non-production Demo identity | `OPERATION_ALLOWED` today means gate 3 is not deployed (section 0) |

## 3. Founder steps (copy-paste, own terminal and browser)
URLs (Demo stack only): site `https://d1ah2uwlpk1js0.cloudfront.net`; readiness `https://d1ah2uwlpk1js0.cloudfront.net/api/v1/health/ready` (expect `{"status":"ok","database":"ok"}`). No TEST host is needed for S04.
1. Open the scoped e2e-seed session with your own helper and your AWS MFA prompt (the single AWS MFA interaction). Same terminal for all following commands.
2. `export KX_DEMO_SEED_FN="..."` (as in section 2), then `bash scripts/business-only/s04-reviewer/founder-s04-reviewer.sh dry`. Expected: `target: <fn> (Demo, environment demo, artifact <version>)`, `result: OK`. Nothing is written.
3. `bash scripts/business-only/s04-reviewer/founder-s04-reviewer.sh status`. Expected before: reviewer does not exist yet (booleans and counts only).
4. `bash scripts/business-only/s04-reviewer/founder-s04-reviewer.sh ensure`. Type a new password of at least 16 characters twice (hidden). Expected: `result: OK`, then the hint to sign in. Never share the password.
5. Open `https://d1ah2uwlpk1js0.cloudfront.net`, sign in as `s04.reviewer@kx-test-only.kiorly.test` with that password. Expected: the authenticator enrolment page (`MFA_SETUP_REQUIRED` is the first protected answer). Scan the code, type the 6-digit code yourself (the single Demo MFA interaction).
6. Menu "Doctor verification": open only applicants whose organisation name starts with `[TEST_ONLY]`. Approve one with the four checklist items (`documents_readable`, `syndicate_card`, `specialty_match`, `national_id_present`). Optionally reject another with a reason to see the rejection path. Do not decide anything that is not `[TEST_ONLY]`.
7. Tell the coordinator "done" in chat (no secrets). Keep the terminal session open.
8. After the agent confirms evidence (section 4): `bash scripts/business-only/s04-reviewer/founder-s04-reviewer.sh retire`, then `... status` (expected `reviewerActive:false`). If you stop early, run `retire` anyway.

## 4. Agent steps after the founder says done (no AWS session needed)
| # | Step | Command or action | Expected |
|---|---|---|---|
| 1 | Health | `curl -s https://d1ah2uwlpk1js0.cloudfront.net/api/v1/health/ready` | `{"status":"ok","database":"ok"}` |
| 2 | Provider half of S04 on the Demo API | `node scripts/business-only/journey/remote-journey.mjs S04 --base-url https://d1ah2uwlpk1js0.cloudfront.net/api/v1 --evidence-dir <outside the repo> --run-id w641-s04 --state <file outside the repo> --execute` with `BO_OWNER_EMAIL` and `BO_OWNER_PASSWORD` set from the existing synthetic TEST_ONLY fixture credential already used by W568 (never printed, never created here; if it is not available, stop and report) | provider status `VERIFIED` and the provider receives 403 on the platform queue |
| 3 | Record | evidence JSON outside the repo, then a short line in `_docs/agent-knowledge/<agent>.md` | see section 7 |
| 4 | Tell the founder | "evidence recorded, run `retire`" | |
Never run any of this against `clinics.test.kiorly.com` or any production-class host; `remote-journey.mjs` is pointed only at the Demo `--base-url` above.

## 5. Rollback
| Situation | Action |
|---|---|
| Any doubt, early stop, enrolment problem | `founder-s04-reviewer.sh retire` (idempotent: deactivates the account, random unknown password, removes authenticator and recovery codes, revokes sessions; rows stay, audit rows `s04.reviewer.retired`) |
| Authenticator entry on the phone | delete the Demo entry after `retire` |
| Wrong decision on a `[TEST_ONLY]` applicant | none needed (synthetic Demo data); `fixture.kx-test-only-plan` `retire` deactivates its users, do not run it before the review |
| The seed image | normal governed Demo deploy of a revert (the reviewer action is inert without a payload) |
| Temp files | `rm -P "$HOME/s04-fnenv.json"` (or `rm`) and close the scoped session |

## 6. What must never happen
No seed call on the pilot host `clinics.test.kiorly.com` or any production-class host; no `ensure` by an agent; no password, TOTP secret or MFA code in argv, chat, logs, repo or evidence; no change to `PRIVILEGED_MFA_SMOKE_EMAILS`, `PRIVILEGED_MFA_ENFORCE` or any MFA-gated or launch-locked flag; no payload to an image that does not declare protocol 2 and the operation.

## 7. Evidence to record (labels only)
| Item | Label |
|---|---|
| Preflight output, exit 0, with expected and observed CodeSha256 and the function name | `FIXTURE_TESTED` for the script; the values `MEASURED` |
| `dry`, `status`, `ensure`, `retire` results (`result: OK`, request ids from the helper output) | Demo evidence |
| Reviewer sign-in reached the enrolment page; enrolment done by the founder; decision recorded | Demo evidence (founder-observed) |
| `remote-journey.mjs S04` result file hash and verdict | Demo evidence |
| `status` after `retire`: `reviewerActive:false` | Demo evidence |
Nothing is labelled `VERIFIED` for TEST or LIVE; S04 on TEST is not claimed.

## 8. English summary of the order
gate 3 PR merged, then governed Demo deploy, then preflight exit 0, then the founder's one session (sections 3 and 4), then `retire`, then evidence.

## 9. S10 and S11 (same session, pointers only; not specified or executed here)
| Step | What the register says | Preconditions not met yet | Hosts |
|---|---|---|---|
| S10 + D-AG: `tofu plan` then `apply` of the `kiorly.sites` additions only, role `kx-test-tofu-apply` through the founder MFA session helper (ROLE=apply); stop on any destroy | `FOUNDER_DECISION_RESOLUTION_2026-12-26.md` Part 3 item 1(a); W529 window document | plan output and expected counts must be aligned first (gap map action 3c); exact host names UNVERIFIED here | none from this sheet; a TEST host only via `--test-host` with a justification |
| S11 `clinic.direct_site_api_v1`: control-plane security approval of a launch-locked flag | Part 3 item 1(b) | the TEST-only `DirectSiteClientService.create` db-seed action (gap map action 3b) is not built; the flag stays `UNMANAGED_KEEP_LOCKED` until the founder's own approval | not specified |
Do not start either from this sheet.

---

# ورقة تشغيل جلسة MFA الواحدة للمؤسس: S04 (نسخة عربية مبسطة)

هذه الورقة تحضير فقط. لم يتم تنفيذ أي حاجة.

## الأول: ممنوع تبدأ الجلسة دلوقتي
- الـ image المنشورة على الـ Demo مفيهاش عملية `fixture.kx-s04-reviewer`.
- الـ helper هيرفض كل الأوامر على الـ image دي، وده السلوك الصح.
- لازم الأول: PR صغير للربط (`gate 3`) يتراجع ويتدمج، وبعدين deploy محكوم على الـ Demo.
- بعدها تتسجل قيمة `CodeSha256` الجديدة، وتتحط في الأمر تحت.

## قبل الجلسة (الـ agent بيجهز)
1. افتح الـ session بتاعتك بدور `kiorly-test-e2e-seed` (طلب الـ MFA بتاع AWS مرة واحدة).
2. شغل الأمرين اللي بيقروا بس (القسم 2 فوق) والصق الناتج غير السري.
3. الـ agent بيشغل `s04-founder-session-preflight.mjs` أوفلاين.
4. لازم يطلع `PREFLIGHT OK`. لو طلع `REFUSE` اقف.

## خطوات المؤسس
1. افتح التيرمنال بتاعك واعمل الـ session.
2. شغل `founder-s04-reviewer.sh dry` وبعدها `status`.
3. شغل `founder-s04-reviewer.sh ensure` واكتب كلمة سر جديدة طولها 16 حرف على الأقل، مرتين، من غير ما تتعرض.
4. افتح `https://d1ah2uwlpk1js0.cloudfront.net` وسجل دخول بالإيميل `s04.reviewer@kx-test-only.kiorly.test`.
5. هتظهر شاشة تفعيل الـ authenticator: امسح الكود واكتب الرقم بنفسك.
6. من قائمة "Doctor verification" افتح المتقدمين اللي اسمهم بيبدأ بـ `[TEST_ONLY]` بس.
7. وافق على واحد بالأربع بنود، ولو حابب ارفض واحد بسبب.
8. قول للـ coordinator "خلصت". من غير أي كلمة سر في الشات.
9. بعد ما الـ agent يأكد الأدلة، شغل `retire` وبعدها `status`.

## ممنوعات
- ممنوع أي استدعاء على `clinics.test.kiorly.com`.
- ممنوع تبعت كلمة سر أو كود MFA لأي agent.
- ممنوع تلمس أي flag مقفول بـ MFA.

## لو حصلت مشكلة
- شغل `retire` فورا، وهو آمن لو اتكرر.
- امسح خانة الـ authenticator من تليفونك بعدها.

## S10 وS11
- مش جزء من الورقة دي دلوقتي، وشروطهم لسه ناقصة (القسم 9).
