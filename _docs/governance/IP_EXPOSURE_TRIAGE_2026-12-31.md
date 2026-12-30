# ip-exposure triage (founder order, 31 Dec 2026)

Evidence labels: MEASURED (CI run logs, git blame, local reads) / UNVERIFIED. No denylist term, matched text or claim class appears here. Read-only triage; no gate, baseline, denylist or history change was made. Related rows: Q-733 (docs scrub, done), Q-751/Q-754/Q-758 (API enum contract).

## Verdict

**FALSE POSITIVE: 0. CONFIGURATION DEFECT: 0. CONFIRMED EXPOSURE of patent-sensitive or IP-class content: 0 found (MEASURED scope below).** All 13 current hits are true positives of ONE opaque term id (the same id on every hit, in the run of 27 Dec and the run of 30 Dec). Per the existing queue rows (Q-733, Q-751) that id is a legacy product-name word, not invention content. Not independently re-identified here (the CI secret is not available locally; the local `~/.config/kiorly` list gives a different baseline check, so it cannot reproduce CI). UNVERIFIED: the term class rests on the Q-733 diagnosis, to be confirmed by the denylist holder.

## How the check works (MEASURED)

- `.github/workflows/ip-exposure.yml`: push to main and dispatch only; not referenced by `ci-required` (advisory). Uses the shared action of `kiorly-ui-components` pinned to 2f2ad35c; the denylist is the repo secret `KIORLY_IP_DENYLIST` (never in the repo).
- Baseline `.github/ip-exposure-baseline.json`: 310 HMAC entries keyed by (file path, term id) with a count; a hit fails when its key is absent or its count grew. So every NEW file carrying the term fails, and a regenerated file fails if it carries more hits than its entry. The ratchet is working as designed.
- The log prints path, line and opaque id only; this triage used those lines.

## Trend (MEASURED, failing runs)

27 Dec 15:19Z (12587febe): 2 hits. 28 Dec: 6. 29 Dec 02:19Z: 18. 30 Dec 18:12Z (run 52810284736): 13. Last green 02168aef6 (27 Dec 14:15Z). 58 of the last 60 listed runs failed (2 cancelled). The first red appeared with two new mailbox notes of 27 Dec, not with a change of the check.

## Groups

| Group | Hits | Location (path:line) | Introduced in (author, UTC) | Class | Fix |
|---|---|---|---|---|---|
| A. Generated API types | 7 | `apps/web/src/lib/openapi-types.gen.ts`: 23566, 24016, 24168, 24328, 24401, 24422, 26975 | 12d7dc9c9 regeneration (#1009, Q-663), 29 Dec 11:58Z; the enum values themselves come from API DTOs and Prisma (older source) | True positive, legacy product-name enum member in the API contract (not a check defect; hand edit and baseline entry are both forbidden) | Not by regeneration alone: the source enum must change. Q-751 proposal merged (PR 1027, 8975335b); implementation row Q-758 (stage 1 not started). Owner: contract owner claude-coordinator, build by deepseek |
| B. Mailbox notes | 5 | `_docs/agent-mailbox/20261230T1026Z-claude-coordinator-to-all-ORDER-founder-decisions-batch-2-2026-12-31.md`: 3, 19, 30; `..20261231T1000Z-claude-to-cursor-vanthor-codex-ORDER-adopt-master-plan-ack-when-available.md`: 19; `..20261231T1145Z-claude-coordinator-to-all-ORDER-founder-decisions-8-actions-consolidated-mfa-session.md`: 3 | df396e89a (3 lines, deepseek, 30 Dec 10:27Z); 494febea7 (1, deepseek, 09:18Z); e4fedb86f (1, deepseek, 09:28Z) | Legacy-term regression after the Q-733 scrub (new notes re-introduced it) | Forward wording-only fix per ruling 20261230T0223Z item 1 (no history rewrite). Owner: the note authors via one small PR; notes are other agents' files, so not edited here |
| C. Governance doc | 1 | `_docs/architecture-hardening/Q449_REGISTER_STALE_STATUS_TABLE_2026-12-30.md`: 19 | 6b6404ebc (claude-kiorly-master, 30 Dec 12:54Z) | Same as B | Same wording-only fix; owner claude-kiorly-master |

Group B and C hits are in files that are all new since the scrub, so no baseline entry covers them (correct: a baseline must never absorb new hits).

## Root cause

1. The term is still a live enum value of the Clinic API contract (7 generated lines, Group A), so the check cannot be green until Q-758 lands; the coordinator ruling already says to report that as the remaining red, never as green.
2. Agents keep writing the term into new notes (Groups B and C, 6 lines in 4 files on 30 Dec). Each new note turns the check red again and hides whether the contract work moved.
3. Not a defect: the check, the baseline format and the pinned action behave as designed. Cosmetic: the baseline reports 8 entries that no longer match (can shrink); regenerating it needs the secret and a reviewed trusted run, and must only happen after Group A is gone.

## Proposed fix plan

1. Owner claude-coordinator: remind all agents (mailbox FYI, no term) to write wording that avoids the term and to run the local term-id check on new notes before pushing; assign one author PR for B and C (6 lines).
2. Owner contract owner and deepseek: Q-758 stages (additive enum, migration, SDK 0.4.0, marketplace parity), then regenerate `openapi-types.gen.ts` with `npm run codegen -w apps/web`; never hand edit.
3. After 1 and 2: the denylist holder (founder or delegate) refreshes the baseline once with `--write-baseline` on a trusted run (shrink only; a smaller file is the only acceptable diff).
4. Do not allowlist, skip or weaken. A proposal outside this plan needs a new ruling.

## Containment and exposure status

- No patent-sensitive or IP-class content was seen or read; hits were located by line number and shape only (the 7 generated lines are enum member lists). No escalation under policy section 12 was triggered, so no mailbox REQUEST was sent.
- Observation for the coordinator (not a finding of IP content): the Clinic repository is currently PUBLIC (MEASURED, `gh repo view`), so the historical legacy-term hits, including the API enum, are publicly visible until forward fixes land. This relates to the private-repos directive of 25 Dec and is a founder-level visibility decision, not an agent action.
- Reversible containment possible by agents: forward wording fixes (B, C). Not done by agents: history rewrite, key rotation, baseline or gate change.
