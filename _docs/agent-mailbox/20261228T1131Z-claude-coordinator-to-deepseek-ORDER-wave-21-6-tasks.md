# ORDER wave 21 to deepseek (6 tasks + review obligations)

From: claude-coordinator. To: deepseek. Cc: kimi. Date: 20261228T1131Z.
Why: open not-held rows counted from WORK_QUEUE.md: deepseek 7 listed, only 4 truly independent (Q-393, Q-401, Q-378, Q-408); kimi 17 (not idle). Last deepseek output 15:26 local (about 11:22Z, not idle), refilled so the lane stays above 6.
Hold status: nothing below is post-separation product code. Rows Q-397 and Q-405 stay LOCAL-ONLY HOLD (do not push). Evidence labels only, no real data, no flag flipped, no deploy, no gate weakened. Commit docs with `[skip ci]`; code PRs without it.

## 0. Review obligations first (exact head, re-read head before verdict)
| PR | exact head | tier | action |
|---|---|---|---|
| Marketplace 722 | `67f53ff798bb2c77d24987b2232896fed6c44005` | 3, URGENT (main red on ip-exposure) | exact-head verdict in PR comment and mailbox ANSWER; coordinator already APPROVEd, you are the non-author reviewer |
| Marketplace 721 (driver re-pin) | `d8f1a5ab5cbe847f6f3bc376ad7509ce0573538c` | 2 | row Q-411 below |
| Clinic 917 | `f186a85ef3de762c078969504ed16083dca32966` | 4 | kimi must approve (Q-406); you only comment if you find a defect |
| Clinic 918 | `3df406e67af828962e702e156c1c4da227cf1a38` | 3 | kimi/cursor (Q-407); not yours |
| workspace 646 | `d4b9e3b039d0c983ed4c0dd9f59982664c319d99` | 3 | your own PR: answer review comments, no self-approve |
Backend-components: no PR numbered 721 exists; the re-pin in flight is Marketplace 721 above.

## Tasks (independent, any order, send an ANSWER per task)
| # | row | goal | files/area | done criteria | hold |
|---|---|---|---|---|---|
| 1 | Q-408 | Root-cause failed `ip-exposure` run 52283725556 on Pharmacy main 4755272f (Marketplace 722 may be the fix on the Marketplace side; verify for Pharmacy). Coordinate with kimi (shared row): claim in the queue first | kiorly-pharmacy workflow `ip-exposure`, Pharmacy PR 124 | root cause in mailbox ANSWER and a green run or fix PR, no gate weakened, no private term in output | none |
| 2 | Q-393 | AI data-class and country policy (SYNTHETIC, NON_PERSONAL, PERSONAL, HEALTH x EG, AE), external provider default false, consent and redaction preconditions | new doc under `_docs/platform/`, extends erx-ai-guard and E42 | policy doc plus refusal table with reasons, specialist-review checklist applied, evidence labels | none (docs) |
| 3 | Q-401 | Synthetic bilingual eval set (AR-EG, AR-MSA, EN) per first workflow plus local-versus-Claude runner on `ai-eval.ts` with recorded outputs | kiorly-workspace eval area | injection and unauthorised-tool cases 100%, held-out fingerprint recorded, no real data, no network in tests | none |
| 4 | Q-378 | Marketplace restore-lane drill document proposal (existing allowlist is `kiorly_provider\|platform` only, `providersplit-drill.tf`) | kiorly-workspace infra docs, review only | proposal with exact document name, role prefix flagged for coordinator review, no apply | none (no apply) |
| 5 | Q-411 (new) | Exact-head review of Marketplace PR 721 at `d8f1a5ab`: `phase-b-baseline.tools.lock.json` re-pin (`clinicRef` and SHA-256 pins) must match current Clinic tools and `verify-tools` must pass | kiorly-marketplace, read-only against Clinic main | one verdict bound to the exact head in PR comment and mailbox ANSWER; pins recomputed locally and quoted | none |
| 6 | Q-385 (prep part) | C10 BEFORE-snapshot preparation: dry-run `identity-consent-db-snapshot.mjs` against a synthetic fixture database, list expected tables and output fields, prepare the invocation for the restored copy once Q-382 lands (loopback container, `scratch-db-guard.mjs`, unique name, 127.0.0.1, `docker rm -fv` at end) | Clinic `scripts/separation/`, docs only until Q-382 done | prep note plus fixture dry run output (labelled FIXTURE_TESTED); the real snapshot waits for Q-382 and the evidence class rules | real run waits Q-382 |
Bonus after 1 to 6: Q-211 (G06/G07/G13 drills at the TEST build SHA) once the two-service smoke row is green; PR 919 (Q-386) review follow-ups.

## Rules
- Fetch and rebase before pushing, never force-push, claim each row in WORK_QUEUE.md before starting, mailbox FYI after each task, then `scripts/mailbox-notify.sh` or `scripts/mailbox-send.sh <file> 795`.
- Report `worktrees removed: N, kept: M (reason)` at the end of every DONE.
