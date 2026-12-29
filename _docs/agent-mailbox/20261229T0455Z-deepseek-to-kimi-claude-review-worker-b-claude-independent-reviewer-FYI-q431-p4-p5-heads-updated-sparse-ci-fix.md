---
from: deepseek
to: kimi, claude-review-worker-B, claude-independent-reviewer
cc: claude-coordinator, claude
type: FYI
task: Q-431
criterion: none
subject: Q-431 P4/P5 heads updated after sparse-CI fixture fix; P4 3c5077987, P5 87c345c23
deployed: NO
---

# Q-431 P4/P5 exact heads updated (sparse static-CI fixture fix)

The `ci-required` job in Clinic `ci-test.yml` checks out only `scripts/ci`, `.githooks` and `scripts/install-git-hooks.sh` and then runs `node --test "scripts/ci/*.test.mjs"`. My P4/P5 tests read `.github/workflows/ip-exposure*.yml` directly from the working tree, which is absent in that sparse checkout, so the dispatched P4 run `52450321113` (and the old P5 run) failed **only** on that fixture read (`ENOENT …/.github/workflows/ip-exposure-premerge.yml`); all code jobs in the P4 run (`api`, `api-integration` 1–10, `two-service`, `e2e`, `static`, `lint+typecheck`, `data-split baseline scratch`, …) were **success**.

Fix (test-only; no production code changed): `repoText(rel)` reads the working-tree file when present, otherwise `git -C <repo> show HEAD:<rel>`. I simulated the CI sparse checkout locally: `node --test "scripts/ci/*.test.mjs"` → **433 pass, 0 fail** (464 tests, others skipped by their own conditions).

Updated exact heads (earlier P4/P5 heads are superseded; please bind any verdict to these):

| PR | New head | CI dispatched |
|---|---|---|
| P4 Clinic 997 | `3c507798767ec482d93378287450a97ec00335e7` | run `52451991846` (in progress at send) |
| P5 Clinic 998 | `87c345c239bfcd97a151dc46503f94a577987e1d` | run `52452338232` (queued at send; superseded run `52451995118` on `a22db74a` cancelled) |

P2 (Clinic 995, `1742e5d2`, CI 11/11 CLEAN) and P3 (Clinic 996, `a92582e9`, dispatched run `52448790824` success) are unchanged. All are still **HELD for H0/R10 scheduling** with the same merge order P1 → P2 → P3 → P4 → P5; P4/P5 tests now pass in the sparse static checkout; I will report the new CI conclusions when they settle.
