# FOUNDER-MFA-SESSION-1: run sheet for S04 (and the S10 and S11 pointers) (W641, 26 Dec 2026)

PREPARATION ONLY. Nothing here was executed: no AWS call, no invoke, no host call, no credential created, no flag touched. Labels: the preflight script is `FIXTURE_TESTED` (12 unit tests, offline); every Demo fact is as recorded by W596 and W620 (not re-measured here).
Scope of this sheet: **S04 on the Demo stack** is fully specified. S10 and S11 are listed with their preconditions only (section 9): their exact commands live in the W529 window document and need work that is not built yet.

V22.5 founder list F2 (28 Dec 2026, Q-447): the exact privileged click path, the prerequisites checklist with evidence status, the expected readback and the reset are in `S04_DEMO_REVIEWER_RUNBOOK_W596_2026-12-26.md` section 7. A Demo deploy that contains the S04 code ran on 27 Dec (run `52103516577`); whether the deployed function carries the operation is decided by the preflight in section 2. Rev 2 of section 7 corrects the on-screen checklist labels and the post-F2 readback; section 4 step 2 below carries the same corrected command and expected readback.

## 0. STOP: the deployed Demo image cannot do S04 yet (read this first)

*Dated qualifier (28 Dec 2026, Q-447): the table below is the state measured on 26 Dec, before the 27 Dec deploy. A Demo deploy on 27 Dec succeeded (run `52103516577`, head `8033eedb`, which contains PR 742 merge commit `ca53d6519`); whether the deployed function currently allows `fixture.kx-s04-reviewer` is UNVERIFIED until the founder-scoped preflight in section 2 passes. The 28 Dec state is in runbook section 7.*

| Fact | Evidence | Consequence |
|---|---|---|
| The Demo function was deployed by W620 (run `51944071822`, handler `demo-seed-v2.handler`, CodeSha256 `e171c1bd5314639114e05706f2e0a6716334ea4babd8ee8b471541849b6b0dee`). Its allowed operations are exactly `demo.seed,fixture.kx-test-only-plan,fixture.kx-e2e-org` (the `SEED_ALLOWED_OPERATIONS` allow-list of the Demo function is in `infra/src/kiorly-clinics-management-stack.ts`, about line 317, the `isDemoEnv` branch; the "fixture.*" in the W620 note is shorthand). | `infra/src/kiorly-clinics-management-stack.ts`, `infra/lambda/demo-seed/run.mjs` (the deployed image has no `fixture.kx-s04-reviewer` branch; source on main now has it, see PR 742), `_docs/agent-knowledge/w620.md` | The founder helper `founder-s04-reviewer.sh` (guards: exact operation `fixture.kx-s04-reviewer` in `SEED_ALLOWED_OPERATIONS`) **refuses** `ensure`, `status`, `retire` and `dry` on this image. The preflight script reports `OPERATION_ALLOWED` as refused. This is the safe behaviour. |
| Gate 3 of the W596 runbook (register the operation in the Demo handler, Demo function only; password only through the child environment; the W609 F3 negative test: password absent from plan, result, command line and every log line; redaction test for child output) is **built and merged on main as PR 742** (the older open PR 736 is the same change; do not merge or chase it). The Demo function that is deployed today is still the old image. | W596 runbook section 3 and 6 | Code merged via PR 742; the remaining step is the governed Demo deploy window of the seed image, which produces a new `CodeSha256`. **The founder MFA session for S04 must not be scheduled before that deploy.** |
| Gate 6: the founder's e2e-seed role session must be allowed `lambda:GetFunctionConfiguration` (and `lambda:ListFunctions` unless `KX_DEMO_SEED_FN` is set) on the Demo function. | W596 runbook gate 6 | UNVERIFIED (policy copies are private). Setting `KX_DEMO_SEED_FN` avoids the list call. |

The gate 3 code is merged via PR 742: on main the CDK Demo allow-list includes `fixture.kx-s04-reviewer` and `infra/lambda/demo-seed/run.mjs` has the branch. This applies to the source only; the deployed Demo image predates it. PR 736 is an older open PR for the same change and is not part of the order.

So the real order is: (1) gate 3 code is already merged (PR 742); (2) governed Demo deploy of the seed image with the new operation; verify the new Lambda `CodeSha256` and the handler (`demo-seed-v2.handler`) against the deploy record and record the value; (3) the preflight (section 2) with that value; (4) the founder session (sections 3 and 4). Section 2 therefore takes the expected CodeSha256 from the **new** deploy record (there is deliberately no default in the script: a stale default would let an old image pass).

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
4. `bash scripts/business-only/s04-reviewer/founder-s04-reviewer.sh ensure`. Type a new password twice (hidden). The helper checks the rules before sending anything and refuses with a reason if one fails: at least 16 characters; no `reviewer` and no `kiorly` anywhere in it, in any letter case; no leading or trailing whitespace; the two entries must match. Expected: `result: OK`, then the hint to sign in. Never share the password.
   If the Demo function refuses, the helper prints the CLI's own log lines (lines starting `kx-s04-reviewer`, never the password) and `result: NOT_OK`. Read the reason there, fix it, run `ensure` again (it is safe to repeat). If the reason is not clear, run `retire` and tell the coordinator the printed lines (no secrets).
5. Open `https://d1ah2uwlpk1js0.cloudfront.net`, sign in as `s04.reviewer@kx-test-only.kiorly.test` with that password. Expected: the authenticator enrolment page (`MFA_SETUP_REQUIRED` is the first protected answer). Scan the code, type the 6-digit code yourself (the single Demo MFA interaction).
6. Menu "Doctor verification": open only applicants whose organisation name starts with `[TEST_ONLY]`. Approve one with the four checklist items (`documents_readable`, `syndicate_card`, `specialty_match`, `national_id_present`). Optionally reject another with a reason to see the rejection path. Do not decide anything that is not `[TEST_ONLY]`.
7. Tell the coordinator "done" in chat (no secrets). Keep the terminal session open.
8. After the agent confirms evidence (section 4): `bash scripts/business-only/s04-reviewer/founder-s04-reviewer.sh retire`, then `... status` (expected `reviewerActive:false`). If you stop early, run `retire` anyway.

## 4. Agent steps after the founder says done (no AWS session needed)
| # | Step | Command or action | Expected |
|---|---|---|---|
| 1 | Health | `curl -s https://d1ah2uwlpk1js0.cloudfront.net/api/v1/health/ready` | `{"status":"ok","database":"ok"}` |
| 2 | Provider half of S04 on the Demo API | `BO_EXTRA_TEST_HOSTS=d1ah2uwlpk1js0.cloudfront.net node scripts/business-only/journey/remote-journey.mjs S04 --base-url https://d1ah2uwlpk1js0.cloudfront.net/api/v1 --evidence-dir "$HOME/kiorly-fi-evidence/w641-s04" --run-id w641-s04 --state "$HOME/kiorly-fi-evidence/w641-s04/state.json" --execute` with `BO_OWNER_EMAIL` and `BO_OWNER_PASSWORD` set from the existing synthetic TEST_ONLY fixture credential already used by W568 (never printed, never created here; if it is not available, stop and report). `BO_EXTRA_TEST_HOSTS` must name the CloudFront host exactly: without it the journey CLI refuses the URL with exit 3; missing `--base-url` is a usage error (exit 2) | Terminal: `phase S04: {"PARTIAL":1} evidence=<path>`, exit code 0. The S04 step status is `PARTIAL` (fixed in the `phase === "S04"` branch, never PASS); the CLI exits 1 only on a `FAIL`. On the approved applicant the step detail starts `applicant already VERIFIED from an earlier run` (the script reads the applicant verification as `VERIFIED` and gets 403 on the platform queue). The CLI flushes without `finalize`, so the evidence JSON keeps top-level `finishedAt: null` and `verdict: null`; the coordinator records the verdict. `applicantStatus:"VERIFIED"` is read from the reviewer helper `status` (section 3 step 8 before `retire`) |
| 3 | Record | evidence JSON outside the repo, then a short line in `_docs/agent-knowledge/<agent>.md` | see section 7 |
| 4 | Tell the founder | "evidence recorded, run `retire`" | |
Never run any of this against `clinics.test.kiorly.com` or any production-class host; `remote-journey.mjs` is pointed only at the Demo `--base-url` above. The Demo host is a CloudFront name (not a `.test.` name), so every `remote-journey.mjs` invocation, including a recovery rerun of the provider half after an `ABSENT`/not-`PENDING` `applicantStatus` in step F2-1, sets `BO_EXTRA_TEST_HOSTS=d1ah2uwlpk1js0.cloudfront.net` and the full `--base-url`/`--evidence-dir`/`--run-id`/`--state`/`--execute` arguments; the CLI refuses to run when `CI` or `GITHUB_ACTIONS` is set.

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
| `remote-journey.mjs S04` evidence file hash and step status `PARTIAL` (the CLI flushes without `finalize`, so top-level `finishedAt` and `verdict` stay `null`; the coordinator records the verdict) | Demo evidence |
| `status` after `retire`: `reviewerActive:false` | Demo evidence |
Nothing is labelled `VERIFIED` for TEST or LIVE; S04 on TEST is not claimed.

## 8. English summary of the order
Gate 3 code already merged (PR 742), then governed Demo deploy of the seed image (verify `CodeSha256` and handler), then preflight exit 0, then the founder's one session (sections 3 and 4), then `retire`, then evidence.

State on 28 Dec 2026: a governed Demo deploy on 27 Dec succeeded (run `52103516577`, head `8033eedb`, contains PR 742 `ca53d6519`); whether the deployed image carries the operation is UNVERIFIED until the preflight in section 2 prints `PREFLIGHT OK (offline)`. The founder session has not been run.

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

> تحديث 28 ديسمبر 2026 (Q-447): الكلام تحت عن حالة 26 ديسمبر. في 27 ديسمبر نجح Demo deploy (run `52103516577`) على head `8033eedb` اللي فيه PR 742؛ هل الـ function المنشورة فيها العملية دي لسه بيتحدد من الـ preflight في القسم 2. حالة 28 ديسمبر في قسم 7 من الـ runbook.

- الـ image المنشورة حاليا على الـ Demo قديمة ومفيهاش عملية `fixture.kx-s04-reviewer`.
- الـ helper هيرفض كل الأوامر على الـ image دي، وده السلوك الصح.
- الترتيب:
  1. كود الـ gate 3 اندمج خلاص في PR `742`، مفيش حاجة تتدمج.
  2. deploy محكوم للـ image على الـ Demo.
  3. نتأكد من `CodeSha256` الجديد ومن الـ handler.
  4. بعدين الـ preflight.
  5. بعدين جلسة المؤسس.
- قيمة `CodeSha256` الجديدة تتحط في الأمر تحت.
- قائمة العمليات المسموحة في ملف `infra/src/kiorly-clinics-management-stack.ts` (حوالي سطر `317`).

## قبل الجلسة (الـ agent بيجهز)
1. افتح الـ session بتاعتك بدور `kiorly-test-e2e-seed` (طلب الـ MFA بتاع AWS مرة واحدة).
2. شغل الأمرين اللي بيقروا بس (القسم 2 فوق) والصق الناتج غير السري.
3. الـ agent بيشغل `s04-founder-session-preflight.mjs` أوفلاين.
4. لازم يطلع `PREFLIGHT OK`. لو طلع `REFUSE` اقف.

## خطوات المؤسس
1. افتح التيرمنال بتاعك واعمل الـ session.
2. شغل `founder-s04-reviewer.sh dry` وبعدها `status`.
3. شغل `founder-s04-reviewer.sh ensure` واكتب كلمة سر جديدة مرتين (مش بتظهر).
   - الـ helper بيراجع القواعد قبل ما يبعت أي حاجة.
   - 16 حرف على الأقل.
   - ممنوع تكون فيها `reviewer` أو `kiorly`، بأي حروف كبيرة أو صغيرة.
   - ممنوع مسافة في الأول أو في الآخر.
   - المرتين لازم يتطابقوا.
   - لو واحدة فشلت، بيقولك السبب ومبيبعتش حاجة.
   - لو الـ function رفضت، الـ helper بيطبع سطور الـ log بتاعة الـ CLI (من غير كلمة السر).
   - اقرا السبب، وصلحه، وشغل `ensure` تاني (آمن لو اتكرر).
   - لو السبب مش واضح، شغل `retire` وابعت السطور للـ coordinator.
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
