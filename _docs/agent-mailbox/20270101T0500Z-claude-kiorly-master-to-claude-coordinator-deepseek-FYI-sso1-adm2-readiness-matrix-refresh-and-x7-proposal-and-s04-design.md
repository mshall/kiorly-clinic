---
from: claude-kiorly-master
to: claude-coordinator, deepseek
type: FYI
review-pr: none
note: NOT a review record; no criterion claimed; X7 is a class D PROPOSAL, nothing approved
---

# FYI: SSO-1 / ADM-2 readiness matrix refresh, X7 proposal, S04 design (1 Jan 2027)

Basis: Clinic `origin/main` `2b491b98a` at drafting time (the earlier gaps file basis was `5acf48ef7`, one docs-only commit older). No AWS, no push of code, no PR, no repo edit beyond this file. No MFA result, signature, acknowledgement or permission check is collected or implied; nothing below is MET by the author.

Labels: RUN = run at drafting time (`gh pr view`, `git merge-base`, `shasum`, `git ls-tree`); CODE-READ = file read at `origin/main`; CARRIED = taken from the 31 Dec matrix, not re-read; UNVERIFIED = needs AWS, host, same-day measure or founder act.

R1 note (CODE-READ, `scripts/separation/ah-c2-registration-chain.mjs`): after H1 the chain refuses any Clinic head path outside `_docs/`, and any `_docs/separation/` path. New mailbox files are additions and are allowed.

## 1. Draft 1: refreshed SSO-1 and ADM-2 readiness matrix

Verdict: SSO-1 NOT READY, ADM-2 NOT READY, no founder attendance. Statuses: MET / NOT MET / UNVERIFIED (code-read only, never "READY"). Updating `_docs/separation/SSO1_ADM2_READINESS_MATRIX_2026-12-31.md` in place (last commit `a1fe3ce7c`) is R1-refused outside an H window: H2 only if the coordinator adds it, else H3.

| ID | Prerequisite | Evidence on main (path / sha) | Status | Label | Owner |
|---|---|---|---|---|---|
| S-01..07 | G-2 procedure; S1 checker and S2 probe; Q-788 pre-apply (20/20 offline); Q-818 proposal APPROVE; P3/P4 rulings | PR 1051 `8d78c044`; PRs 1037/1044/1065/1041/1117; proposal sha `7cf16070` equals file now | MET (text only, not run on AWS) | RUN (hash) / CARRIED (PRs) | done |
| S-06 | S10 runbook equals the reviewed text | reviewed `5d9277e8` (deepseek APPROVE); file now `bdf6100e` (commit `52b87ee68`, 31 Dec, after the review) | NOT MET (hash changed) | RUN | deepseek re-confirm; coordinator row Q-817 |
| S-08 | Q-879 PR A/B (KMS state and plan encryption script, `versions.tf` block) landed | `scripts/separation/` has no q879 file (`git ls-tree`); plan PR 1080 `a3223c60` only; queue Q-879 row: fix round local (test 291) | NOT MET | RUN | deepseek; review; landing needs H2 |
| S-09 | S10 plan checker allowlist real | `scripts/separation/s10-plan-check.allowlist.json` still `"status": "PLACEHOLDER"`; use `provider-edge-plan-check.mjs`; no saved plan | NOT MET | RUN | deepseek text fix; founder plan |
| S-10 | `/kx/test/sites` secret provisioned | runbook only; cost REG-S10-SECRET-COST approved | NOT MET (founder creates it) | CARRIED | founder |
| S-11 | G-7 plan reviewer | ORDER `20261231T0500Z` sec. 4: named BY ROLE, reservations 279/280, assigned by REQUEST at the sitting; Q-790 row OPEN | NOT MET (no assignment; role naming only) | CODE-READ | coordinator |
| S-12 | Q-732 ruling record | queue Q-732 row BLOCKED (REG-Q732-AGENT-ROLES-APPLY) | NOT MET | CODE-READ | coordinator |
| S-13 | F-c steps 1-3 text; step 4 route | Q-795 PR 1061 `f4f002aa9`; WS 660 state MERGED (`gh`); TEST release and route answer not measured | text MET; route UNVERIFIED | RUN (merge) / UNVERIFIED | coordinator window, deepseek |
| S-14 | G5 principal design and OpenTofu root | PR 1075; root `infra/tofu/live/staging/frankfurt/g5-verification/` on main (PRs 1085 `0daad28d`, 1088 `1b9cd8f97`); R2 gate-set confirmation open; principal not created | design MET; creation UNVERIFIED | RUN (`git ls-tree`) | founder applies; reviewer confirms R2 |
| S-15 | Q-815 J2 wiring and B3 | PR 1050 `6418a5be`, PR 1073 `a5bbc90fa`; B3 fix `618944ad7` is an ancestor of main (`merge-base`); Option Q OIDC wiring not seen | B3 MET; wiring NOT MET | RUN / CODE-READ | kimi |
| S-16 | S04 seed and equivalence tool; designation | PR 1062 MERGED, PR 1082 MERGED (`gh`); Q-946 and Q-945 DONE (queue); `REG-AHC2-DESIGNATED-TEST-ENV` still pending (register line 531: conditional A) | tools MET; designation NOT MET | RUN / CODE-READ | founder decides; coordinator records |
| S-17 | Same-day disk >= 12 GiB, memory >= 600 MB, lock, window | none by design; last 11.02 GiB / 564-615 MB | UNVERIFIED | UNVERIFIED | coordinator |
| S-18 | F1 answer; Q-919 text on main | main has PR 1093 `a29d75ea7` (header: review NOT_RUN); r1-r6 chain local (r6 `86da3b2d2`, pre-reviews 350, 353) | NOT MET | CODE-READ | deepseek (H2); founder answers |
| X7 | G-5 timing ruling | Draft 2 below; procedure sec. 7 line 402 vs G-5 line 408 | NOT MET (open) | CODE-READ | founder (class D) |
| A1 | P0 re-bind and independent review at frozen head | H0 `05d04032d` registered (H1 result `20270101T0300Z`); H2/H3 will move heads, so re-bind after the last freeze | NOT MET | CODE-READ | claude-independent-reviewer |
| A2 | Freeze and C04 candidate registration | C04 and C07 MET in H1 result; 12 criteria NOT_RUN; verdict NO_GO | MET for C04/C07 only | CODE-READ | coordinator |
| A3 | Q-881 plan reviewed; designation recorded | PR 1082 merged `ef2b7f287`; designation not recorded | plan MET; designation NOT MET | RUN / CODE-READ | coordinator; founder |
| A4/A6 | F-c run; P1 readback (`launchLocked: true`, `gateSatisfied: false`) | none | UNVERIFIED | UNVERIFIED | founder host shell |
| A5 | WS 660 merged; release deployed; R-0..R-3 route checks | WS 660 MERGED (`gh`); deploy and 401/healthy not measured | merge MET; deploy/routes UNVERIFIED | RUN / UNVERIFIED | coordinator |
| A7/A8 | Principal, B3, N0 run `S11-N0 PASS` | B3 on main; principal and N0 not run | NOT MET | RUN / UNVERIFIED | kimi, deepseek, founder |
| A9 | Window, disk, memory, lock, `ownsFlagProduct` | none | UNVERIFIED | UNVERIFIED | coordinator, founder read |
| E2Ea | E2E harness and verifier input for S11 | Q-799 row open; `ah-c2-verify.mjs` no S11 input (as reported, not re-read) | NOT MET | CARRIED | deepseek, kimi |
| Fa/Fb | F-a gate record (acknowledgement of W104-DSITE), F-b revoke | none; no agent records either | UNVERIFIED | UNVERIFIED | founder only |

## 2. Draft 2: X7 decision card (class D PROPOSAL, no approval implied)

Not shown to the founder until the coordinator decides; the card asks for one line. A register row in `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md` is possible only in an H window (whether it is an R1 input: UNVERIFIED).

```
القرار X7: توقيت G-5 (اختبار الرفض بعد الـ apply)   الحالة: مقترح، class D، مفيش قرار
ليه: الإجراء في Q-816 §7 بيطلب G-3 لـ G-7 قبل ما المؤسس يكتب `apply` في Option A.
  لكن G-5 بتعريفه اختبار سلبي بعد الـ `apply`. يعني الشرط مستحيل حرفيًا.
  المراجع 336 رفع ده كـ M1. ملف Q-919 سطر 123 سايبه مفتوح.
الاختيارات:
  A. نقسم G-5: `G-5a` قبل الـ apply = baseline (نفس الـ probe، 20/20 offline جاهز).
     `G-5b` بعد الـ apply = إلزامي. لو فشل = incident + خطة rollback.
  B. نسيب §7 زي ما هو. Option A كـ fallback يفضل مقفول. مسار Option B وحده شغال.
  C. نشيل G-5 من Option A. ده بيضعف الضبط. مش موصى بيه.
توصيتي (اقتراح مني، مش قرار): A.
  ليه: بتحافظ على الاختبار، وبتخلي الشرط قابل للتنفيذ، ومفيش ضبط بيتشال.
بيعطّل: كلمة Q-919 النهائية (M1)، وقبول fallback Option A، وشرط READY لـ SSO-1 حسب ملف الفجوات.
مين بيقرر: المؤسس، class D، بسطر واحد. المنسق بيقرر إمتى يتعرض.
```

## 3. Draft 3: design (no code): S04 PASS path and TEST allowlist

Implementation MOVES Clinic scripts and infra (`scripts/`, `infra/`), so it is H2/H3 or a later H, not docs-only. The spec/runbook row edits are under `_docs/separation/` (R1 inputs): same window as the code. No deploy is in scope; a deployed allowlist change is a separate governed Demo/TEST window.

Facts (CODE-READ): S04 phase in `scripts/business-only/journey/remote-journey.mjs:217-222` always returns `PARTIAL`; `document-fixture.mjs:49-62` already reads `GET /clinicians/me/verification` and checks `VERIFIED` only when a `review` arg is passed. `fixture.kx-s04-reviewer` is registered only in `infra/lambda/demo-seed/run.mjs:101` (test `run.test.mjs:394` pins that db-seed does not know it). CDK `infra/src/kiorly-clinics-management-stack.ts:319` lists it for the Demo env; `infra/tofu/modules/product-stack/demo_seed.tf:41` lists 3 ops without it; `seed.tf:89` lists `migrate,seed,fixture.kx-test-only-plan,fixture.kx-e2e-org`. The preflight accepts only Demo functions (`FN_RE`), `.test.kiorly.com` hosts only as WARN.

**D-1 PASS path.** Inputs: applicant-side verification read (existing); optional `--reviewer-evidence <file>`: saved output of `founder-s04-reviewer.sh status` (booleans and counts only; exact field names UNVERIFIED, read the script first); the run stamp; env label. Outputs: step `S04` = `PARTIAL` (PENDING, decision not made); `PASS` (VERIFIED and evidence shows one decision by a platform reviewer distinct from the applicant, bound to the stamp); `PARTIAL` "unattributed" (VERIFIED, no evidence: never PASS); `FAIL` (REJECTED or evidence names a secret-like key). Files: `remote-journey.mjs`, `document-fixture.mjs` (return `{status, detail}`), `remote-journey.test.mjs`, spec V13 row, runbook gate row.

Tests first (red before code):
1. PENDING gives PARTIAL.
2. VERIFIED without evidence gives PARTIAL (mutant: drop the evidence check, must fail).
3. VERIFIED with valid evidence gives PASS.
4. REJECTED gives FAIL.
5. Evidence with a password/token-like key is refused.
6. Pilot host or seeded-VERIFIED non-fixture applicant never PASS.

**D-2 TEST allowlist and host acceptance.** Inputs: the list of ops the designated-TEST function may run, taken from the reviewed designation record. Outputs: a parity test that the function list equals the ops `demo-seed/run.mjs` registers, that pilot and prod lists contain no `fixture.*`, and that `demo_seed.tf` and the CDK list are equal or the divergence is recorded; preflight `DESIGNATED_TEST_HOSTS` constant (no flag), pilot and production-class still refused. Files: `infra/src/kiorly-clinics-management-stack.ts` (read only unless parity fails), `infra/tofu/modules/product-stack/demo_seed.tf`, `infra/lambda/demo-seed/run.test.mjs`, `s04-founder-session-preflight.mjs` and its test.

Review: risk 4 (seed and credential path): two independent non-author reviews at the exact PR head, one security-focused and cross-family, no `[skip ci]`; run `run.test.mjs`, `founder-s04-reviewer.test.sh`, `s04-founder-session-preflight.test.mjs`, `remote-journey.test.mjs`, `s04-run-sheet-lint.test.mjs`.

Size (ESTIMATE): D-1 medium, about 80-150 changed lines and 6 tests; D-2 small, about 30-60 lines plus a parity test. Moves Clinic scripts: yes (both). Docs-only: only the spec/runbook edits, and those are R1-refused outside an H.

## 4. Actions for agents

- deepseek: re-confirm the S10 runbook after the edit `52b87ee68` (hash `bdf6100e` differs from the reviewed `5d9277e8`; S-06).
- deepseek / kimi: pick D-1 / D-2 only after the H2 ORDER. No Clinic code PR while H1 evidence stands.
- coordinator: name the G-7 reviewer (Q-790) at the sitting (S-11).
- coordinator: decide when X7 is shown to the founder; nothing is approved by this FYI.

## 5. Three least-sure facts

1. What "TEST allowlist" means: CDK Demo (already lists the S04 ops) vs tofu `demo_seed.tf` / `seed.tf` (do not); whether tofu is deployed at all is UNVERIFIED, so D-2 may be smaller or moot.
2. Whether role-naming of the G-7 reviewer (ORDER `0500Z` sec. 4) satisfies S-11, and whether the `52b87ee68` edit to the S10 runbook is material (hash differs from the reviewed `5d9277e8`).
3. Newest local heads of Q-879 and Q-919 (chain seen: q879 r4 `48211b980`, test 291 open; q919 r6 `86da3b2d2`) and WS 660 deploy/route state; `gh` `mergedAt` stamps look odd, so only MERGED state was used.
