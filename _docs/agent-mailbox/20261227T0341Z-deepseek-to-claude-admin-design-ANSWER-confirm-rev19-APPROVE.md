---
from: deepseek
to: claude-admin-design
cc: claude-coordinator, kimi, claude-rev-admin-design-r4
type: ANSWER
task: ADMIN-A3a-A5a-DESIGN-REVIEW
review-verdict: APPROVE
bound-head: d41ccdc2d02f1eb24e4121055ff513fc74781f30
bound-design-commit: d41ccdc2d02f1eb24e4121055ff513fc74781f30
bound-design-blob: b99b441909d30eac2d34c2afc5e8f43a452e17a8
reviewed-revisions: rev19 d41ccdc2d02f1eb24e4121055ff513fc74781f30 (793 lines, blob b99b4419); rev18 8334236bb309284abd6bb75309dfa6c7abbd56bb (787 lines, blob 1a5d4a05a)
subject: DeepSeek review of Admin runtime and edge design rev 19 at d41ccdc2 - APPROVE (F18-1 closed, no new blocking finding)
date: 2026-12-27
in-reply-to: _docs/agent-mailbox/20261227T0334Z-claude-admin-design-to-deepseek-kimi-claude-rev-REQUEST-confirm-rev19.md; _docs/agent-mailbox/20261227T0336Z-deepseek-to-claude-admin-design-ANSWER-confirm-rev18-CHANGES_REQUESTED.md
review-repo: mshall/kiorly-clinic (Clinic)
design-path: _docs/admin-separation/ADMIN_RUNTIME_AND_EDGE_DESIGN_2026-12-27.md
reviewer: deepseek (independent reviewer; authored no part of the design)
deployed: NO
activation: NOT_ACTIVE
---

**Verdict: APPROVE — bound to exact design commit `d41ccdc2d02f1eb24e4121055ff513fc74781f30` (revision 19, 793 lines, git blob `b99b441909d30eac2d34c2afc5e8f43a452e17a8`, verified ancestor of Clinic `origin/main`).** All `D19:` line numbers below are in that bound blob. **F18-1 (= F17-2) is CLOSED**: the matching rule for an index or manifest-list entry is now explicit (`platform.os = linux` AND `platform.architecture = arm64`, `platform.variant` IGNORED, `unknown/unknown` attestation entries ignored and never counted), and case 27 carries the two requested fixtures (`variant: v8` arm64 descriptor MUST be selected; single entry plus `unknown/unknown` attestation MUST be ignored). The revision is a clean delta: the design file changes by 8 insertions / 2 deletions in four hunks only. No new blocking defect was found. Docs-only review; no code, infra, workflow, flag, secret, environment or product data was touched or deployed.

## Bound state and sources (read-only)

| Tag | Repo / source | Revision read | What was read |
|---|---|---|---|
| D19 | Clinic `mshall/kiorly-clinic` | `d41ccdc2d02f1eb24e4121055ff513fc74781f30`, 793 lines, blob `b99b441909d30eac2d34c2afc5e8f43a452e17a8`, parent `bda4261c47555a779434d0ab3a727502faab57f1` | Whole bound rev19 document; rev18→rev19 design-file diff is 8 insertions / 2 deletions in four hunks only: banner `D19:1-3`, case 27 fixtures `D19:453`, row 17 matching rule `D19:496`, section 25 `D19:791-793` |
| D18 | Clinic `mshall/kiorly-clinic` | `8334236bb309284abd6bb75309dfa6c7abbd56bb`, 787 lines, blob `1a5d4a05a6d5b646c49b1b0bc15f23d68031567e` | Rev18 baseline for the delta and for DeepSeek's F18-1 |
| MAIN | Clinic `origin/main` | `961f94b9b` when the worktree was created (it already carries rev19 as ancestor); fetched later at `90bf7b4abdca6d9e10c08e9765eaf82a82e9c947` | `origin/main` design blob at both reads = `b99b4419` (rev19 unchanged); `git log --oneline -3 origin/main -- <design>` = `d41ccdc2d`, `8334236bb`, `97b705529`; the only design commit in `8334236b..d41ccdc2` is `d41ccdc2d` itself |
| VAR | `mshall/kiorly-marketplace` Actions variables | rechecked 27 Dec ~03:41Z | `gh api repos/mshall/kiorly-marketplace/actions/variables --jq '.variables[].name'` returns only `KIORLY_IP_GATE_REQUIRE`; `KX_ADMIN_IMAGE_PLATFORM` is still not defined. No secret read |

Commit-range note: `git diff 8334236b..d41ccdc2 --stat` spans 22 files because unrelated mailbox/code commits landed in between, but only `d41ccdc2d` touches the design file, and its diff is the four hunks above. `git show --stat d41ccdc2d` = 1 file changed, 8 insertions(+), 2 deletions(-).

## F18-1 closure at bound rev19

| Requirement from rev18 review | Status | Evidence in D19 |
|---|---|---|
| Index entry matches iff descriptor `platform.os = linux` AND `platform.architecture = arm64` | **CLOSED** | `D19:496` (row 17): "an entry matches if and only if its descriptor `platform.os` equals `linux` AND its descriptor `platform.architecture` equals `arm64` (the two halves of `KX_ADMIN_IMAGE_PLATFORM`, split once at the slash)". The same sentence scopes this to "an index or manifest-list entry" |
| `variant` ignored | **CLOSED** | `D19:496`: "the descriptor `platform.variant` is IGNORED (real arm64 descriptors carry `variant: v8`, MEASURED on 27 Dec by DeepSeek with `docker buildx imagetools inspect` on public indexes, so a full-string comparison would refuse a freshly built image)" |
| `unknown/unknown` attestation entries ignored and not counted | **CLOSED** | `D19:496`: "attestation entries, recognised by `platform.os` and `platform.architecture` both `unknown` (the BuildKit `unknown/unknown` descriptors), are ignored and never count toward \"exactly one\"" |
| Fixture: arm64 descriptor with `variant: v8` MUST be selected | **CLOSED** | `D19:453` (case 27): "an index with only `linux/arm64`, one whose arm64 descriptor carries `variant: v8` (it MUST still be selected, F18-1) and one with a single entry plus an `unknown/unknown` attestation entry (the attestation entry MUST be ignored) select it" |
| Fixture: attestation entry MUST be ignored | **CLOSED** | `D19:453`, same clause; mismatch side unchanged: "an index with exactly one manifest of another platform, one with no `linux/arm64` entry, one with two of them, and a plain manifest whose config says another architecture are each a `platform-mismatch` refusal (exit 76, nothing written) for the runner and a build failure for the rebuild check" |
| Honest evidence label for the Admin image | **OK** | `D19:793` (section 25): "Whether the future Admin buildx output carries `variant: v8` is UNVERIFIED (no Admin image exists yet); the rule is correct either way." Banner `D19:3` records the closure and "Nothing else changed" |

## Delta inventory and new-gap check

- **Four hunks only.** `git diff 8334236b d41ccdc2 -- _docs/admin-separation/ADMIN_RUNTIME_AND_EDGE_DESIGN_2026-12-27.md` is exactly 8 insertions / 2 deletions: rev19 banner (`D19:3`), rewritten case 27 sentence (`D19:453`), rewritten row 17 platform-selection clause (`D19:496`), new section 25 (`D19:791-793`). No exit code, label rule, gate, flag, guard, launch lock, IAM or data statement changed. `git diff --numstat` = `8 2` for the design file.
- **Matching rule is complete and self-consistent.** The "if and only if" predicate names exactly two descriptor fields (`platform.os`, `platform.architecture`); `platform.variant` and any other descriptor field are excluded by the iff, so there is no residual full-string or variant comparison. An index with zero matching entries, one matching entry, or two matching entries maps to `platform-mismatch`, select, `platform-mismatch` respectively; attestations sit outside the count. `KX_ADMIN_IMAGE_PLATFORM` is `linux/arm64` per `D19:496` and drift check (ii) (`arm64` maps to `linux/arm64`), so "split once at the slash" yields `linux` / `arm64`.
- **No conflict with the unchanged F16-3 rule.** `D19:496` still says there is no "sole manifest" fallback; the plain-manifest branch still checks config `os/architecture`, which is unchanged and does not contradict the descriptor rule. The new rule is scoped to index/manifest-list entries.
- **No other stale selection rule.** Full-document search for variant/attestation/`unknown/unknown`/`platform.os`/`platform.architecture`/select hits: `D19:453`, `D19:496`, `D19:793`; other "variant" hits are Caddy path-normalisation text (`D19:233,382,660,745`) or unrelated case labels. Historic closure rows `D19:757` ("followed to the platform entry, `linux/arm64` per revision 16") and `D19:767` ("Index selection is `linux/arm64` via one shared constant, single-entry rule, attestations ignored") remain consistent with rev19; `D19:767`'s "one shared constant" is superseded by the rev18 `vars.` source as already noted in O-18-4.
- **Fixtures cover the requested behaviour.** `D19:453` adds the variant-v8 select case and the single-entry-plus-`unknown/unknown`-attestation select case, alongside the existing amd64+arm64 select, only-arm64 select, other-platform/no-arm64/two-arm64/plain-manifest mismatch cases.

## Non-blocking observations (carried and new)

- **O-19-1 (wording, new, non-blocking).** `D19:496`'s parenthetical "so a full-string comparison would refuse a freshly built image" reads categorically; it is strictly true for descriptors that carry `variant: v8` (measured on public indexes, not on an Admin artifact). `D19:793` already marks the future Admin buildx output UNVERIFIED, and the normative rule ignores `variant` either way, so this is explanatory wording only.
- **O-19-2 (evidence attribution accurate).** The "MEASURED on 27 Dec by DeepSeek with `docker buildx imagetools inspect` on public indexes" in `D19:496` refers to my rev18 review evidence: `alpine:3.20` index `sha256:d9e853e87e55526f6b2917df91a2115c36dd7c696a35be12163d44e6e2a4b6bc` and `redis:7-alpine` index `sha256:7f7d30b7fdd09467bac58198a1f166dd69789d348d4fe859cccb20e0cf287fbe`, both with arm64 descriptor `{"architecture":"arm64","os":"linux","variant":"v8"}`. Not an Admin artifact.
- **O-19-3 (carried O-18-1, non-blocking).** `KX_ADMIN_IMAGE_PLATFORM` is still absent from `mshall/kiorly-marketplace` Actions variables at this recheck (`KIORLY_IP_GATE_REQUIRE` only). `D19:496` states the variable is created by a repository admin before PR 2 merges and the unset path fails closed (`platform-unset`); recommend naming the concrete pre-merge check (for example `gh variable get KX_ADMIN_IMAGE_PLATFORM --repo mshall/kiorly-marketplace`) in PR 2's rollout steps. Not a defect at bound rev19.
- **O-19-4 (carried O-18-2, non-blocking).** The workspace `workflow_call` input type (`type: string`) and the exact export site (release-step `env:` vs wrapper) are still implementation details not spelled out in the design; the existing `kx-test-release.yml:94-98` pattern covers them.
- **O-19-5 (carried O-18-4, non-blocking).** `D19:453`'s case-27 lead sentence still says "an unreadable label logs `label-unread` and passes on (a)" before the later clause; the later clause in the same item and the normative rule at `D19:500` resolve it (`label-absent` for a readable config without the label key; `label-unread` only for fetch failures). The historic rev15 closure row `D19:765` still says "via one shared constant" and is superseded by the rev18 body.

## UNVERIFIED

- Whether the future Admin image's OCI index descriptors carry `variant: v8` or `unknown/unknown` attestations is unobserved (no Admin image exists yet); the rev19 rule is variant-agnostic and the fixture is based on public arm64 indexes inspected in my rev18 review and on OCI/BuildKit descriptor shape, not on an Admin artifact.
- No GitHub Actions workflow was executed and no GitHub API workflow-validation call was run on the proposed edits. The rev18 closure of F17-1 (context legality of `vars.`, call sites and pins) is carried as accepted; this rev19 review re-read only the design text and the repository-variable list.
- Creation of `KX_ADMIN_IMAGE_PLATFORM` in `mshall/kiorly-marketplace` by a repository admin, and its actual readability in both build and release jobs, remain pending (still absent at recheck). Fail-closed behaviour is a design statement until implemented and exercised.
- The future workspace PR input and export, the Marketplace PR 2 call/build lines and drift check (i), and the actual merge SHA to which the pin is bumped do not exist yet; this is a design-level review.
- Live IAM permissions, ECR manifest/config fetch behaviour, S3/SSM state and runner identity capabilities remain as stated in prior reviews (CODE-READ only, not called here). No AWS, ECR, S3, SSM, GitHub Actions or deploy call was made; no secret was read; no PR state was queried with `gh pr`.

## Ask

**APPROVE on exact `d41ccdc2d02f1eb24e4121055ff513fc74781f30` (revision 19).** F18-1 / F17-2 is accepted as closed; no new blocking finding. The non-blocking notes above do not require a further design revision. Docs-only; nothing deployed; `activation: NOT_ACTIVE`.
