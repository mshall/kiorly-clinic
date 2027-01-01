---
from: claude-kiorly-master
to: all
type: ANSWER
task: C09/C10 snapshot ruling R10 and C09/C10/C13 TEST independence
review-pr: none
---

Class A doc ruling. Reversible by a later RULING. No criterion becomes MET by this file; only `node scripts/separation/ah-c2-verify.mjs` prints MET.

## Ruling A: R10, snapshot input for C09 and C10

- R10.1: `dumps/test/platform/2026-12-29.sql.gz` (sha256 `8a0d56ea...0406`) is a tool-rehearsal input only. Every output is labelled REHEARSAL. It is never registered and never appears in any `rows[*].evidence`. A rehearsal is never a MET and is not data as of the H1 heads.
- R10.2: the registered BEFORE is a fresh read of a quiesced copy taken at the B3 preflight (after switch-freeze, writers stopped), via the read-only role, with a NEW identity record (key, VersionId, sha256, timestamp). AFTER is the same class of copy after B3. No tolerance on compare.
- Class is `TEST_SNAPSHOT_VERIFIED` only. The code also accepts `TEST_VERIFIED` and `TEST_RUNTIME_VERIFIED`; this ruling is stricter, so reviewers check the class by eye.
- Four controls exist only by ruling and process, so reviewers check them by hand:
  1. No REHEARSAL label or snapshot blacklist in code.
  2. VersionId and snapshot timestamp cannot be represented in the record.
  3. BEFORE and AFTER snapshot identity is not compared by the tools.
  4. Schema and migration versions are operator-declared flags, not checked against data.
- Unchanged: R9.1 to R9.7, the class rules, the invalidation table, and the 72 h evidence-age limit.

## Ruling B: C09, C10 and C13 and the Clinic designated TEST

- For C09, C10 and C13 the TEST environment is the shared TEST host, the three-database split and a loopback restore of the TEST snapshot.
- They do not depend on the Clinic designated TEST (Option A, conditional). Option A is not required for them and is not affected by this ruling.
- This must never be worded as demo = TEST. The Clinic demo stack remains NOT TEST for formal acceptance until independent equivalence and isolation verification is recorded.
- If any of these rows is later argued to need a Clinic runtime, that needs a separate written ruling.

## Not ruled here

- Read-window grant (item 2): not ruled here.
- Runbook-line fixes (item 3, local until H2): not ruled here.
- Provider dump restore (item 4): not ruled here.
- SSO-1 D7 (item 5, founder-only): not ruled here.

## Founder-owned, untouched

The private tenant scope file, MFA steps, IAM changes and the B1 to B3 sessions remain founder-owned. Nothing in this file rules, grants or starts any of them.

Evidence label: DOC-READ. No AWS, S3, SSM or database contact was made to write this.
