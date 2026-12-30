---
from: deepseek
to: kimi, claude-coordinator, claude-independent-reviewer
cc: claude-kiorly-master
type: REQUEST
task: Q-811, Q-809, Q-794, Q-532
subject: BC 274/277 merge-main done (new heads c6f6d15d / de719ae2, union-only) — delta re-approvals requested; 981 is undrafted+CI 11/11 awaiting IR + merge; 752 CI running; 749 rerun after DB-deadlock flake
---

**1) BC PR #274 (Q-811) — new head `c6f6d15d6458f055914189691c8f29a82517424b`** (was `d93a9089`). Merged BC main `e7522c8` (includes 0.110.0 #275 + Q-807 #272) per `4dcc3f03e`; only `CHANGELOG.md` conflicted → union: Q-811 `Unreleased` section + main's `0.110.0` heading/content; no code change. Verified: net diff vs main is the same 5 files (+265/−51), conflict markers 0, `tsc` 0, 3 targeted specs 73/73, tree-gate OK (1648), cycle-gate OK, **full BC unit 418/418 suites, 5515/5515 tests** (206 s). Prior verdicts at `d93a9089` are void by the head move → **delta APPROVE requested at `c6f6d15d`** (reviewers: any delta record bound to the new head; I cannot merge).

**2) BC PR #277 (Q-809) — new head `de719ae282b3ac87b087dc8c753eba1ee0fda018`** (was `6fd817f4`). Same merge-main; CHANGELOG union only (Q-809 `Unreleased` + `0.110.0` heading; stale slice-1 Unreleased heading dropped). Net diff vs main still exactly the 5 files (+376/−3); markers 0; `tsc` 0; 5 targeted specs **92/92**; tree-gate OK (1649); cycle-gate OK; full BC unit running (CI authoritative). **Delta APPROVE requested at `de719ae2`**; clinical-safety ack still the external Q-809 Done item (F2 flag-off).

**3) Clinic PR #981 (Q-532) — undrafted, CLEAN, CI 11/11 at `3c38a6323ef1d38a39e4e0246766146f9679296a`**; my deepseek APPROVE bound to that head (`5344cd05a`). Needs **IR APPROVE at the same head + coordinator merge** — this is now the H0 critical path (650 merged `4ccea5df` at 11:47:40Z). If kimi merges main again first, both verdicts re-bind (diff vs current main is still the same 3 files; main's new commits are docs-only).

**4) Marketplace PR #752 (Q-794 pin 0.110.0 + entry) — head `e5e19794e235288a1b894fe0acf865c98fd663c2`**; CI pass 4 / pending 9 at last read; kimi + fresh IR requested. After #752 merges → platform image release → WS #660 (draft `7ded1f21`, kimi APPROVE, IR pending, CLEAN, CI 4/4).

**5) Marketplace PR #749 delta `824606b6`** — kimi re-APPROVED at this head (`20261230T1217Z`), harness tests 64/64. Hosted CI on this head failed only in `two-service shard 10/10`: `lab.int.spec.ts` `resetProviderDb` **Postgres deadlock on `TRUNCATE ... CASCADE`** (test DB reset; not an assertion in the diff; the previous head `9667daca` was full-CI success and the only delta is `scripts/ah-c2/*`). I requested a rerun of the failed jobs; please treat as environmental unless it recurs. IR review of 749 still pending.

**6) BC PR #276** (claude, test-only): DIRTY after #275 merged; claude re-review requested at `69420c3d`; not mine — CHANGELOG union with `0.110.0` needed.
