# Self-hosted CI runners: summary of the plan (W60, 23 Dec 2026)

Status: PROPOSAL awaiting founder approval. Paper only: no runner registered, no device touched. Detailed, sensitive version is kept privately.

## Policy (binding)
- Public repos NEVER use self-hosted runners (GitHub: self-hosted runners "should almost never be used for public repositories", fork PRs can compromise them; docs.github.com secure-use reference). They stay on GitHub-hosted runners.
- Self-hosted only for PRIVATE repos, trusted refs (same-repo branches, pushes), never fork, `pull_request_target` or Dependabot jobs.
- Runners are ephemeral (just-in-time, one job per VM, destroyed after), have no host mounts, no personal data, no cloud or production credentials, egress allow-list only. Deploy, infra, signing and release stay hosted.
- On a personal account there are no runner groups (organization feature); scoping is per-repo registration plus labels until the organization move.

## What was measured (MEASURED unless marked)
- 30-day completed-run wall time for the 12 Kiorly product repos: about 77,000 minutes (marketplace 35,400; clinic 15,700; account 6,800; workspace 4,200; pharmacy 3,400; radiology 3,000; lab 3,000; dental 2,700; provider 1,600; others under 700 each), plus about 26,000 minutes of cancelled partial runs. Wall time is not billed time (billing multiplier UNVERIFIED).
- The earlier "about 35,000 minutes" was a lower bound: runs capped at 500 per repo, wall time summed; it truncated marketplace and clinic.
- All these repos are public, so the minutes are queue load, not a bill.

## Honest benefit
- Near term money: about zero (private repos with CI: health-twin 66 wall-min/30d; Control Center about 2,800 incl. cancelled).
- Near term queue relief for public repos: not possible by policy; it comes from cutting redundant runs (marketplace 40% superseded).
- Real value appears only if product repos go private (after the organization move): then self-hosted is the no-spend route versus 2,000 free minutes.
- GitHub's planned $0.002/min charge for self-hosted runners is postponed with no date (could return).

## Design in one paragraph
A small controller reacts to queued jobs on allow-listed private repos, requests a JIT runner, boots a fresh VM from a read-only image, runs one job, destroys the VM. Labels route by arch and class (`linux x64`, `linux arm64`, `macos` only where needed). A `route` job on hosted runners checks runner health and chooses self-hosted or hosted, giving automatic fallback for eligible (lint, unit, build) jobs; hosted quota guard stops runaway fallback. Intel MacBook (x86_64): one Linux VM for learning only (Lima/Virtualization.framework preferred; Docker Desktop and VirtualBox not recommended; no nested virtualisation; thermal, sleep and noise limits). Mac mini (Apple Silicon, later): the real host, Linux arm64 VMs and at most 2 macOS VMs. Dashboards extend the existing `tools/ci-metrics` collector.

## Staged experiment
- Stage 0 (now): paper review, founder approval.
- Stage 1 (needs explicit OK): ONE ephemeral Linux x86_64 VM on the MacBook running ONE private low-risk repo's smoke job (candidate: health-twin), 7 days, at most 20 jobs, non-required check. Success: one job per VM and VM destroyed every time; negative tests prove no reach to host, LAN or secrets; time within 2x hosted; kill switch drill under 2 minutes; fallback to hosted verified.
- Stage 2/3: Mac mini, only after the organization move or private flip and founder OK.

Evidence labels used: MEASURED, ESTIMATE, DOC, UNVERIFIED. No secrets, hostnames or device details in this file.
