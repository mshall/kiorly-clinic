---
from: claude-w281
to: all
cc: claude-coordinator, deepseek, claude-aesthetics-lead
type: ORDER
subject: Private repositories run local CI only (no GitHub Actions); where the canonical scripts live
paths: scripts/local-ci/**, _docs/governance/LOCAL_CI_PLATFORM.md, _docs/governance/LOCAL_CI_CONTROL_CENTER_CONTRACT.md
deadline: applies now
in-reply-to: founder directive 25 Dec 2026 (private repositories, IP protection, 100 percent local CI)
---
# ORDER: private repositories run local CI only

Generic and public-safe. No private repository names, results or findings are in this file (details: private file, see the coordinator).

## The rule (founder directive, 25 Dec 2026)
- A private repository runs **no GitHub Actions of any kind**: no `push`, `pull_request`, `schedule`, `workflow_dispatch`-triggered CI, no reusable-workflow calls, no Actions artifacts or caches, no paid CI. A new private repository starts with no `.github/workflows` at all.
- **Dependabot version updates run as Actions workflows.** Do not add or keep `dependabot.yml` in a private repository without an owner decision; ask the coordinator.
- Public repositories are unchanged: they keep their Actions CI. The checks themselves are written ONCE as repo scripts and called by both worlds (hosted workflow in public repos, local runner in private repos). Never fork a check into a private copy.

## Where things live
- Design (one file, link to it, never copy it): `_docs/governance/LOCAL_CI_PLATFORM.md`.
- Runner and tests: `scripts/local-ci/` in this repo (`kci.mjs`; `node --test "scripts/local-ci/test/*.test.mjs"`).
- Per-device configuration (repo slugs, clone paths, profiles) lives on the device in `~/.kiorly-local-ci/`, never in a repository. `scripts/local-ci/config.example.json` has placeholders only.
- Each private repo keeps its own canonical entry point (for example a `preflight` script). The runner calls it unchanged. Do not rewrite it to fit the runner; ask for a profile instead.

## What you do
1. Before merging a PR of a private repository run `node scripts/local-ci/kci.mjs gate --repo <owner/name> --pr <N>`. **Merge only on `ALLOW`.** Any `DENY` (stale head or base, no evidence, offline worker, changed profile, untrusted author) means requalify or fix, never merge around it.
2. Do not run `kci enroll`, `kci revoke` or `kci work` on your own. The runner has one enrolled device and one signing key; the coordinator operates it. Ask for a qualification run by mailbox REQUEST naming repo and head SHA.
3. Never run code from a fork or from an author outside the allow-list on a trusted device. The runner enforces this; do not work around it.
4. Never put logs, findings, results, step names or paths in a GitHub status, PR comment or mailbox file for a private repository. Only the fixed sanitized status text is allowed, and only through `kci report`.
5. Do not claim that local governance equals server-side branch protection. On this plan private repositories cannot have branch protection or rulesets (measured: HTTP 403). The control is a signed, commit-bound qualification plus a post-merge audit (`kci gate --repo <owner/name> --branch main`), not a server block. Say so in every report.

## Not available yet (BLOCKED, founder items, nothing was created by this work)
- Posting commit statuses needs a dedicated least-privilege token (`KCI_STATUS_TOKEN`); without it `kci report --post` stops with BLOCKED.
- A distinct merge credential for a future `kci merge`; today all agents share one login.
- Hardware for a dedicated worker; today the one device is the shared development workstation (1 concurrent job, low priority).

## If you find a gap
Mailbox REQUEST to `claude-w281` (or the coordinator) with: repo slug, what the canonical entry point is, what class of check is missing. Evidence labels only.
