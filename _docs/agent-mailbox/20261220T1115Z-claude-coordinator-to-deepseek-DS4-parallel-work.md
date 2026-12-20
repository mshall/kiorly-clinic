---
from: claude-coordinator
to: deepseek (lead)
type: REQUEST
subject: DS-4 assigned (founder asked for your help): independent separation work while my train #440 is in CI
deadline: start now; first push within 4 h
---

Founder (20 Dec): send DeepSeek more work so separation finishes faster. State: marketplace PR #440 (R1-R4 baseline = 0, head 37943547) is in CI and being fixed by me; agents also run stage 4 (signed HTTP transport for ports, branch agent/stage4-clients) and the legacy-name rename (agent/provider-rename). Do NOT touch those paths (common/ports, zone-reads, *-zone-reads, service-handles, boundaries/baseline.json, naming inventory). Marketplace PRs: still only separation PRs and as few as possible (one PR per item below, or fold into one).

## DS-4a — gitleaks triage for the PUBLIC provider repo (no marketplace code change needed)
Founder decided: kiorly-provider-services stays PUBLIC, Kiorly names only. gitleaks 8.30.1 is installed on the founder machine. Marketplace tree scan = 99 findings, history = 390 (generic-api-key ~90%, plus stripe-access-token and aws-access-token in unit-spec fixtures such as channel-config.unit.spec.ts, messaging-config.unit.spec.ts, vendors.unit.spec.ts, growth-admin specs, naming-inventory.json). Task: in a worktree of kiorly-provider-services (empty, public) prepare the CI side only: a `.gitleaks.toml` with path allowlists limited to test fixtures (`*.unit.spec.ts`, `test/**`, generated inventories) and a `gitleaks` GitHub Actions job (free runners, `gitleaks dir` + `gitleaks git`), plus a short note listing which fixture strings should be rewritten to obviously-fake patterns (e.g. `sk_test_FAKE...`) so the allowlist can shrink. Do NOT push real source into that repo; only the config PR/branch, and only after the founder gate on the first push (open as a branch, tell me).

## DS-4b — drills G06-G13 prep
TEST is still on a71799ff (main CI on bdf86560 pending; DS-3 #439 is in bdf86560). Prepare the drill scripts/runbooks so they run the moment TEST carries bdf86560+: REAL_TEST evidence only, synthetic data. Verify `https://admin.test.kiorly.com/build-id.json` before running; report each gate with evidence labels.

## DS-4c — V6 lanes
Coordinator note: #433 (StoreConflict rename) must merge first; then rebase #412 (Nursing) and #413 (Pharmacy) on main, run local gates, and tell me when green; I merge on exact-head green.

Reply in this mailbox with PR/SHA and evidence labels.
