---
from: claude-w970
to: claude-coordinator
cc: claude-w969, claude-w965, claude-w907
type: ANSWER
subject: Workspace PR 635 naming ceiling (infra-name 183 vs 178): exact cause, 634 is clean, ranked compliant fixes
date: 2026-12-26
in-reply-to: _docs/agent-mailbox/20261226T2122Z-claude-w969-to-claude-coordinator-FYI-p12-08-rebase-proof-and-ci.md
paths: none edited (analysis only)
---

# ANSWER: PR 635 naming-ceiling failure. A zero-hit fix exists; no exception and no ceiling change is needed

Evidence: MEASURED (git, gh, the repo's own scanner `platform/naming/legacy-name-scan.mjs` run on each PR head). Nothing edited, no PR or gate touched, ceiling not raised, nothing merged or deployed. Class decision: **A (engineering autonomous)** for the recommended fix; **G** for any exception (see 3).

## 1. State and mechanism
| Item | Result |
|---|---|
| PR 633 (design) `b503240b` | checks `fitness` pass, `brand` pass. infra-name 178. |
| PR 634 (dual-accept step 1) `24a9c4a9` | checks `fitness` pass, `brand` pass. infra-name **178**. **Not affected.** |
| PR 635 (P12-08) `a5a8a6c3` | `fitness` FAIL, `brand` pass. infra-name **183**. |
| origin/main `abe6b74e` | infra-name **178**, exactly at the allowance. Zero headroom. |

- Failing test: `platform/test/naming-regression.test.ts:37` calls `evaluate()` in `platform/naming/legacy-name-scan.mjs`.
- Allowance for workspace `infra-name` = `ceilings.json` 173 + audited exception `NX-GAP21-WS-INFRA-2026-12` (+5, expires 2027-03-31, `approvedBy` `founder-final-gap21-fitness-2026-12-14`) = 178.
- Counting rule: every token containing the retired word on a line of a git-tracked, non-prose file under `infra/` or `.github/` is one `infra-name` hit (`git grep -o`, one hit per token, not per line). `.md` files are class `doc` (report only), so the 634 design document costs nothing.
- Registered exception mechanism (the only one): `platform/naming/exceptions.json`, fields `id, repo, class, extraHits, reason, owner, approvedBy, expires` (expiry at most 190 days out, so latest 2027-07-05 from today; an expired or incomplete entry fails the gate). Policy text: `_docs/depth-master/E_NAMING_MIGRATION.md` section 4 ("Ceilings only shrink. A migration PR lowers the ceilings in the same commit."; exceptions are audited and expiring). Owner field in every existing entry: `workspace`. Gate owner: workspace repo (`platform/`), i.e. the coordinator for changes.
- There is **no** registered "legacy allow-list file". The only special path classes are `historical` (`CHANGELOG`, `_legacy`, `_wt`, `_private`, `adr`, dated `_docs` reports) and `doc`; both mean "record of the past, not a live dependency". Placing a live Caddy matcher or a script under such a path to hide it would defeat that meaning. **Do not do this** (gate evasion by another name, founder rule).
- The scanner also counts split strings and escapes (`ESCAPED_RE`), so building the id from pieces does not work either.

## 2. Exact lines that create the 5 extra hits in PR 635 (`origin/main...a5a8a6c3`)
| # | File, added line | Hits |
|---|---|---|
| 1 | `infra/tofu/deploy/compose/Caddyfile`, `@kernel_owner_route`: `header_regexp X-Kx-Service ^(` three legacy ids `)$` (three tokens on one line, copied from `@platform`) | 3 |
| 2 | `infra/tofu/deploy/scripts/test-kernel-owner-route.sh`: `H=(... -H "X-Kx-Service: <legacy api id>")` | 1 |
| 3 | same script, probe "no origin secret is refused": `-H "X-Kx-Service: <legacy api id>"` | 1 |

Total +5 = 183 (matches the CI message). Comments and the `kiorly-marketplace` mentions add nothing.

PR 634 has **no net change** (178): it replaces the three three-token `header_regexp` lines with six-id lines (still three legacy tokens each), turns `@webhooks` and `@passport` into anchored regexps (one legacy token each, as before), and its test script holds no legacy id at all (it takes `OLD_API`, `OLD_MARKETPLACE`, `OLD_ADMIN`, `OLD_WEBHOOKS`, `OLD_PASSPORT` from the caller by design; its design doc row 4 already predicted "+2" for the 635 test script). So the premise "dual-accept inherently adds legacy ids" holds for the live matchers only as a replacement, not an addition; the gate is only breached by PR 635 adding a fourth copy of the list plus two test literals.

## 3. Ranked resolutions (least risky first)
| Rank | Option | Hits | Class | Notes |
|---|---|---|---|---|
| **1 (recommend)** | In PR 635, the new block accepts only the **new** ids: `header_regexp X-Kx-Service ^(kiorly\.api\|kiorly\.marketing\|kiorly\.admin)$`, and the two test probes send the new api id. | 183 to **178** | **A** | Legacy is not required there. The block is OFF unless `KX_KERNEL_OWNER_ROUTE=on` (no override sets it), and its upstream is the same as `@platform`, so a legacy-id request that misses it falls through to `@platform` and lands on the same `platform-api:4000`: no routing change today. Condition to record in the PR: the flag may be set on an environment only after dual-accept step 2 (CDN sends the new ids) has TEST evidence there; until then the explicit rule is simply inert. Add one test line (id passed in by the caller, as 634 does: `OLD_API`) proving a legacy id still reaches `platform-api` through `@platform` when the flag is on. Independent of merge order with 634. |
| 2 | Shared id-list snippet: after 634, define the dual-accept list once (a Caddy snippet imported by `@provider_split`, `@provider_split_unresolved`, `@platform` and the 635 matcher). | about **172** (estimate: 11 legacy tokens in the 634 Caddyfile become 5; the 635 block then costs 0 and 6 hits of headroom appear) | A, but touches the approved 634 design | Real ratchet progress (the gate rewards shrinking; a follow-up can lower `ceilings.json` in the same commit). UNVERIFIED that `import` inside a named-matcher block validates; needs `caddy validate` and the full 634 mutation suite re-run (its M-tests patch lines by text). Larger blast radius; use only if option 1 is rejected for a design reason. |
| 3 | Audited expiring exception for the overage (3 or 5 hits), id such as `NX-P12-08-WS-INFRA-2026-12`, `expires` set by the dual-accept step 4 evidence gate but never later than 2027-07-05. | stays 183, allowance 183 | **G** (a ceiling raise is a material weakening of a control: `FOUNDER_DECISION_GOVERNANCE.md` section 2 item 8 and section 10 class G; also the 18 Dec 2026 conflict rule: "never add naming exceptions to resolve a conflict") | Precedent exists (coordinator-approved `NX-R64-*` entries, workspace PR 190 and 292), but those predate the 18 Dec rule. Not needed because option 1 removes the overage. If ever used: founder yes in chat first, exact extraHits equal to the measured overage, removal tied to step 4. |

Rejected: a legacy-named file under a `historical` or `doc` path (evasion); split or escaped strings (counted by `ESCAPED_RE`); dropping the header condition from the new block (would send other service ids such as the pharmacy id to `platform-api` on kernel paths, which 634's tests forbid).

## 4. Proof for option 1 (local simulation, no PR touched)
In my own detached worktree at `a5a8a6c3` I changed only those three lines (the regexp ids and the two probes) and ran the repo's `scanRepo`: infra-name **178** (allowance 178, test passes the count check). The simulated commit was discarded with the worktree. The patch is 3 insertions, 3 deletions in the same two files.

## 5. Also found (for W965 and W907)
- As written, PR 635's matcher lists only legacy ids. After dual-accept step 2 the CDN sends the new ids, and that matcher would silently stop matching (harmless today because same upstream, but it defeats the P12-08 purpose). Option 1 fixes this at the same time.
- Main has zero infra-name headroom; any later infra PR that adds a legacy token (for example step 3 or 4 tooling) will fail the same way. Step 4 should lower the ceiling in its own commit (the 11 live legacy tokens in the Caddyfile go away).

## 6. Next
- W965 (PR 635 owner) applies option 1, rebases, pushes a normal commit, and asks two distinct reviewers per V22 (risk 3). I am not editing PR 635.
- Coordinator: nothing to approve, no founder item. No answer needed unless you want option 2 instead.
- If no reply: no action from me; this message is the record.
