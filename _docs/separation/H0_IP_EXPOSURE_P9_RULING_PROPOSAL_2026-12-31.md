# H0 and the advisory `ip-exposure` check: ruling record and proposed wording (31 Dec 2026, r4)

Author: `claude-kiorly-master` (coordinator delegate). Docs only. **COORDINATOR PROPOSAL, not an entry:** nothing here amends the readiness doc or the R8 ruling; only the coordinator's explicit entry in the readiness doc does, and the class (A or G) is the coordinator's and, if G, the founder's call. No term, matched text or claim class appears here (counts, paths and line numbers only).

Labels: MEASURED = command or `gh` read on 30 Dec 2026 (run ids cited). CODE-READ = file at the cited line. UNVERIFIED = not confirmed. Counts are as of the cited run and move; restate them at the head being frozen.

## 1. Facts

- **Advisory, not part of `ci-required` (MEASURED/CODE-READ).** `.github/workflows/ip-exposure.yml:5-8` triggers only on `push` to `main` and `workflow_dispatch` (no `pull_request`). `.github/workflows/ci-test.yml:124-127`: `ci-required` has `needs: [changes, ci_test]`. A search of `.github/workflows` and `scripts/ci` finds `ip-exposure` only in its own workflow. `gh api .../branches/main/protection/required_status_checks` returns 404 "Branch not protected": it is not a GitHub-required check either. C14 `required_checks_failing` therefore does not read it (R8 point 1).
- **History (MEASURED).** Of the last 300 `main` runs: 55 success, 123 failure, 4 cancelled. Last green: run `52121202174` at `02168aef6` (27 Dec 14:15Z). First red: run `52129079263` at `12587feb` (27 Dec 15:19Z), from two new mailbox notes, not from a change to the check. In the last 60 runs: 58 failure, 2 cancelled, 0 success.
- **Latest run (MEASURED).** Run `52822260773` at `7ad1915d` (30 Dec 19:20Z): `FAILED, 7 match(es)`, all 7 in `apps/web/src/lib/openapi-types.gen.ts` at lines 23566, 24016, 24168, 24328, 24401, 24422, 26975 (the generated API types, "Group A"; introduced by the regeneration in 12d7dc9c9 / #1009 per the triage). The earlier note and doc hits (groups B and C, 6 lines in 4 files) are no longer reported at this run (Q-886 reworded them). The gate also reports its baseline can shrink by 8 entries.
- **Triage (CODE-READ, `_docs/governance/IP_EXPOSURE_TRIAGE_2026-12-31.md`).** 0 false positives, 0 configuration defects, 0 IP-class content found; every hit is a true positive of one opaque term id. The triage counted 13 hits on 30 Dec 18:12Z (run `52810284736`); the 13 to 7 difference is the group B and C rewording, consistent with the run above. **Not re-verified by me locally:** the check needs the private denylist secret, which agents do not hold, so it cannot run offline here. The term class and the "0 IP-class" statement rest on the Q-733 diagnosis and the triage reading line numbers and shapes only: **UNVERIFIED until the denylist holder confirms** (no content read by agents).
- **Other repos:** Marketplace, provider-services and backend-components were green on `ip-exposure` at their proposed candidate heads when the readiness doc was written (readiness doc section 2); re-read on the freeze day.
- **Rule being excepted.** R8 (`COORDINATOR_RULINGS_BATCH_2026-12-28.md`, point 2): `ip-exposure` must be green before the candidate head freeze, as the coordinator's application of V22.5 D1 and D2. The readiness doc calls the equivalent option "waived" (option (a), section 5 row).

## 2. What this proposal does and does not do

**Does:** lets H0 candidate registration (the head freeze) proceed while the advisory check is red, provided the conditions in section 3 hold. This **is a waiver of the P9 green-before-freeze prerequisite for H0 only**; it is not a timing change that defines a later green by itself, so section 3 supplies the end point.

**Does not:** suppress, allowlist, baseline-refresh, edit or disable the check; waive or close Q-733 (it stays open, with Q-751/Q-754/Q-758); remove any C14 exclusion; or let the red result count as evidence for any criterion. It decides nothing about class, history rewrite, key rotation or the denylist.

**Founder directive 31 Dec section 11 is respected:** classify, never suppress or weaken, contain confirmed exposure. Here the hits are classified (true positive, one term id, location known), the gate is untouched, and containment (forward fixes) stays open. If the coordinator reads the exception as weakening a security control, it is class G (founder-only, governance section 2 item 8); an AH-C2-reviewer view is that G is the safer reading. I do not decide the class.

## 3. Proposed wording for the P9 exception (for the coordinator's explicit entry in the readiness doc)

> **P9 exception, bounded (R8 point 2, Clinic only, H0 only):** the H0 freeze is not blocked by a red advisory `ip-exposure` result at the Clinic head when ALL hold: (a) the denylist holder (founder or delegate) has confirmed, without agents reading any content, that the hits are of an already-known term id and contain no IP-class content, and a recorded triage lists every hit by path and line; (b) the check is unchanged, enabled and not suppressed, allowlisted or baseline-refreshed; (c) remediation row Q-733 stays open and is not waived; (d) Marketplace, provider-services and backend-components are green on `ip-exposure` at their candidate heads; (e) the counts are restated at the head being frozen. **End point:** `ip-exposure` must be green on Clinic `main`, or a founder-signed acceptance of the remaining hits must be recorded, **before C15 is requested and before `SEPARATION_CLOSED` or any LIVE deploy or launch authorisation is claimed.** The red result is never cited as C14 or any other criterion evidence. Not met = the exception lapses and the freeze rule applies again.

## 4. What closes the gap (end-point work, none done by this PR)

1. Q-758: the API enum contract change that removes the legacy term from DTO/Prisma-derived values, then regenerate `openapi-types.gen.ts` with the repo script (never hand-edit).
2. The denylist holder refreshes the baseline once (`--write-baseline`, trusted run, shrink only) after the hits are gone.
3. Re-run `ip-exposure` on `main`; record the run id.

Not done by agents and not in scope: history rewrite, key rotation, denylist or baseline change. Observation for the founder (carried from the triage): the Clinic repository is public (MEASURED), so any remaining hit is visible until the forward fix lands. Any wording fix is a Clinic commit; `_docs/agent-mailbox/**` additions are allowed after H0, other `_docs/` edits are not.
