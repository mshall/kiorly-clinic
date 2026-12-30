# Q-787 R8 and R9 scratch-stack result (31 Dec 2026)

Docs only. Local scratch stack, synthetic data, no AWS, no Demo or TEST call, no secret. **This is NOT S04/C12 acceptance evidence: a scratch stack is not the designated TEST env, and Demo/scratch is not TEST.** Label: FIXTURE_TESTED (local). Four statuses: implementation = PR 1067 draft OPEN (not merged); TEST = NOT_RUN; LIVE = NO; activation = NOT_ACTIVE. This file marks no AH-C2 criterion MET (only `scripts/separation/ah-c2-verify.mjs` does).

## 1. What R8 and R9 require (CODE-READ, `Q786_Q787_S04_UNBLOCK_PLAN_2026-12-31.md` 3.2 and 3.3, pack R8/R9)

| Gap | Requirement |
|---|---|
| R8 | `GET /admin/platform/verifications/:id/documents/:kind/file` and the founder review screen handle the 47-byte placeholder (`%PDF-1.4 synthetic fixture, not a real document`) without error |
| R9 | Name one read-only capability that requires `VERIFIED` for a post-approval test |

## 2. What PR 1067 already covers (head `f86daa8c`, MEASURED by this run)

New `document-file-route.mjs` plus V13 call in `s04-review.mjs`: reviewer raw-byte GET of both kinds, 200, `application/pdf`, 47 bytes, sha256 equals the fixture, no token and applicant token refused, wrong methods and path variants 4xx, never-uploaded kind 404. Its unit test `document-file-route.test.mjs`: **15 of 15 pass** (`node --test`, local). On `origin/main` the journey V13 does **not** GET the document file.

## 3. What the scratch-stack check added

Full API journey (real built API, private database) with the PR 1067 journey files overlaid on `origin/main`, checked out locally and discarded (nothing pushed to 1067 or 1068).

| Run | Code | Command | Result |
|---|---|---|---|
| Baseline | `origin/main` `8c94ada1a` | `JOURNEY_PG_URL=postgresql://postgres@127.0.0.1:5671/postgres node scripts/business-only/journey/s04-review.mjs --report ...` | GREEN: 12 pass, 2 finding (F-1, F-2 pre-existing), 0 fail |
| R8 | `origin/main` plus `scripts/business-only/journey` from `f86daa8c` (merge-base `2361661a1`, older than main) | same | GREEN: 12 pass, 2 finding, 0 fail. V13: 2 kinds 200 `application/pdf`, 47 bytes, sha256 `b75d9cc01bf1...` equals the fixture, no-token and applicant-token refused, wrong methods and path variants 4xx, unuploaded kind 404 |

Artefact SHA-256 (scratch copies, not committed): baseline report `52165ba37d7e19d4e9495240d586ada0ea21fabf2baac269bba8d6e7557f2459`; R8 report `c205f939a7b6df151015835e329851b4c447bf19ef99d89214e4b52bc34ac52e`; R8 log `b2e88395cf7d9a370d2ccd4cd1ce3b79c068cd3f3b1773b9758d8fec4314d50c`.

Stack: `postgres:18-alpine` container `claude-q787-pg` on `127.0.0.1:5671`, network `claude-q787-net`, volume `claude-q787-pgdata`; the API built from the worktree (`npm ci`, `npm run build -w api`); per-run private database `s04_journey_<stamp>`. Ports 5671 free beforehand; no other container touched.

## 4. R8 verdict

- Route: **verified on the scratch stack** (FIXTURE_TESTED): the reviewer route serves the exact placeholder bytes.
- Screen: **UNVERIFIED.** `platform-verification-review-dialog.tsx:103-109` fetches the blob and opens it via `window.open(blobUrl)`; whether a browser PDF viewer renders the pseudo-PDF without an error was not checked (no browser run). R8 is not closed on the screen half.
- Merge of the test pending PR 1068 then PR 1067 (cold-cache CI).

## 5. R9 verdict

No read-only capability gated on `VERIFIED` was found (targeted grep only; UNVERIFIED that none exists). The baseline journey V04 re-proves the write boundary: lab-order issue 403 `PRACTITIONER_NOT_VERIFIED` before approval, gate no longer blocking after (409), 403 again after rejection. Proposed R9 name (coordinator to decide): lab-order issue boundary, labelled "synthetic write, not read-only". A true read-only one would need new product code (an eligibility read), not built.

## 6. Honest limits

Scratch stack only; Demo and TEST untouched; browser render not done; the overlay used a PR head older than main (its copy of `aws-test-journey.test.sh` differs, not exercised); 15/15 unit count differs from the PR body's 8/8 (PR text may be stale, UNVERIFIED). S04 acceptance evidence stays UNVERIFIED on the designated TEST.

## 7. Cleanup (MEASURED)

Own container, volume and network removed; `docker ps -a`, `docker volume ls`, `docker network ls` filtered on `claude-q787` return nothing. Worktree `claude-q787` removed at the end. Disk (`df -g /`): 187 GiB free before, 186 after the run, before worktree removal.
