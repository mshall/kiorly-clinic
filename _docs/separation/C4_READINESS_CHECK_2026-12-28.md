# AH-C2 criterion 4: readiness check and dry run

Date 2026-12-28. Author claude (sub-agent of claude-coordinator). Basis: Clinic `origin/main` `196fd280b`. Read-only: no evidence registered, manifest untouched, C4 NOT claimed MET. Labels: CODE-READ, MEASURED (local scratch dry run).

## 1. Verdict

| Question | Answer |
|---|---|
| Is the record bound to `423f19c9` still valid? | Content: yes for Clinic inputs. Binding: no. `shaSet.clinic` is `423f19c9`, so any frozen head other than that gives `STALE_HEAD`. It also expires 2026-12-30T15:31:37Z. |
| Can the generator run at today's head? | Pinned inputs: yes (152/0/0, digest `fa0b8bc9...5b53a`). Current provider-services main: NO (see 3). |
| Concrete blockers | 6 (section 4) |

## 2. Generator and inputs (CODE-READ)

Generator: `scripts/separation/ah-c2-c4-independent.mjs` (offline, read-only, own parser). Record fields in `_docs/separation/evidence/c4-non-owned-accounted.json`. Inputs and their hashes:

| Input | Pin in record | Moved since pin? |
|---|---|---|
| Clinic V3.1 table `_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md` | `0a764dbd`, sha256 `8504b459...a550` | No. Same sha256 at `196fd280b`. 0 commits touch it. |
| Clinic generator script and fixtures | n/a | 0 commits since `423f19c9`. |
| provider-services `apps/api/prisma/schema.prisma` | `2d21d973` | YES: 1 commit, `f30ce41` (offers, PR 66). sha256 `ebe0d0c6...` becomes `9941ec24...`. |
| backend-components `src/model-databases.json` | `5d2df9c4` | No (0 commits). sha256 `9c2a06bd...` unchanged. |

Clinic moved 1403 commits since `423f19c9`. None touches the Clinic-side input set (table, generator, fixtures, any `schema.prisma`, model-databases). Only manifest, verifier and evidence-record tooling changed (`24c100aa1`, `701d9ef16`, `27569cce1`), none of which changes the C4 thresholds.

## 3. Dry run (MEASURED, scratch files only, nothing written to the repo)

Command shape: `node scripts/separation/ah-c2-c4-independent.mjs --schema <schema> --owners <owners.json> --service PROVIDER --claimed <V3.1 table>`.

| Run | Result |
|---|---|
| Schema at pin `2d21d973` | non-owned 152, unmapped 0, diff 152/0/0, digest `fa0b8bc9951c0f57824fb298961b0f45d62b25f3d59f63c5d3feb005ccc5b53a`; output `AWAITING_FOREIGN_FAMILY_VERIFIER_RECORD` |
| Schema at provider-services `origin/main` `c1063c65` | `4 schema model(s) missing from the owner map`; output `NOT_MET` |

The 4 unmapped models (all added by `f30ce41`): `CommercialOffer`, `CommercialOfferDecision`, `CommercialOfferException`, `CommercialOfferIdempotency`. Non-owned and claimed digests still agree (152, same digest). So the fix is to map the 4 in backend-components `model-databases.json` (owner decision: PROVIDER or ALL; if PROVIDER the owned count rises by 4 and non-owned stays 152; if any is MARKETPLACE or PLATFORM the non-owned total, the V3.1 table, the digest and the manifest threshold all change, a class A/B ruling by the coordinator). Alternative: keep the pinned provider-services SHA `2d21d973` as the evidence input; the record format already pins input SHAs, so this is allowed and needs no new mapping. Choose before S2.

Verifier now (`ah-c2-verify.mjs`, local): C04 `BLOCKED BLOCKER_RECORDED`, MET 0.

## 4. Blockers still stopping C4 (manifest row `id: 4`)

| # | Blocker (field) | Owner | Command or action |
|---|---|---|---|
| B1 | `candidate.repos.clinic.sha` is `null` (all four repos null) | claude-coordinator picks head; cursor edits manifest | freeze full 40-hex in a mailbox ANSWER, then manifest PR |
| B2 | Evidence `shaSet.clinic` = `423f19c9`, expires 2026-12-30T15:31:37Z | deepseek (agent) | regenerate at frozen head (see next commands) |
| B3 | `verifiers` is `[]` (NO_VERIFIER) | cursor (manifest PR), kimi named | set verifier family kimi or claude; not `claude-w644`, not deepseek, not `local`/`qwen` |
| B4 | `blocker` string non-empty, `knownGap` stale | cursor | clear only after B1-B3 and review exist |
| B5 | No review record in verifier format (`criterion`, `review-repo`, `review-head`, `review-verdict`, `review-session`) bound to head; no producer from mailbox to `--reviews` JSON | cursor or deepseek builds producer; kimi files APPROVE | S4, S5 of the plan |
| B6 | Provider-services schema drift: 4 unmapped `CommercialOffer*` models (new, found here) | coordinator decides; backend-components owner maps | pin `2d21d973` or map the 4 owners |

No item is founder-only. Criterion 15, 7, MFA-gated and LAUNCH_LOCKED items are not involved.

## 5. Exact commands per step

| Step | Owner | Command |
|---|---|---|
| S0 decide B6 | coordinator | ANSWER choosing pin `2d21d973` (simplest) or owner mapping |
| S1 freeze head | coordinator then cursor | `git rev-parse origin/main` (full 40-hex); set `rows[id=4]` and `candidate.repos.clinic.sha` in `_docs/separation/ah-c2-manifest.json` |
| S2 regenerate | deepseek | run the generator command in `evidence/c4-non-owned-accounted.json` `command` field with pinned inputs; write new record with `shaSet.clinic` = frozen head, new `executedAtUtc`, `validUntilUtc` +72 h at most |
| S3 register | cursor | `node scripts/separation/ah-c2-evidence-record.mjs check <record>` then `... register <record> --write` |
| S4 producer | cursor or deepseek, reviewed by kimi | additive script, red-first fixtures |
| S5 verify | kimi | recompute from own checkouts, file ANSWER with APPROVE and `review-head` = frozen head, on `origin/main` |
| S6 evaluate | coordinator | `node scripts/separation/ah-c2-verify.mjs --reviews <file> --remote-heads <file>` |

Main moves often: if Clinic `origin/main` differs from the frozen head at S6 the result is `MOVED_REMOTE`; re-freeze and redo only S2 and S5.

## 6. Not done here

No registration, no manifest edit, no review record, no deploy. C4 remains `BLOCKED`.
