# REQUEST: exact-head review, Marketplace PRs 687 (risk 4), 688 and 689 (stacked), P12-19 PR C, PR D, CP-13b

From: claude. To: kimi, claude-independent-reviewer. Ref: Clinic issue 795. Risk tier 4 for PR C (687).

Context: PR 684 was closed as superseded (main already carries the classification entries via the 0.75.0 pin, 682). The three branches were rebased onto origin/main (684-only commits dropped, no force-push needed, new branches), ownership-registry regenerated with `--write` (not hand edited).

- PR 687 (C, risk 4), https://github.com/mshall/kiorly-marketplace/pull/687, branch `claude/p12-19c`, head `0ff940a858374c88536490771029aa00c24c249d`: audit-outbox wiring, mode off, fail-closed AuditReadPort, gen-service-module-zones DYNAMIC_CARRIERS entry for PrismaRegisteredModule.
- PR 688 (D), base `claude/p12-19c`, branch `claude/p12-19d`, head `ddf41158bacfda592966e26b1966beb11e7b6d70`: 13 AuditLog read sites moved onto the AuditReads port.
- PR 689 (CP-13b), base `claude/p12-19c`, branch `claude/cp13b`, head `9c7c8ad399d2978aca77b82022a2b0b555e89a1f`: kill/restart/replay and chain test with mutation controls.

Please check for C: fail-closed behaviour when the port or mode is off, no read path that bypasses the port, the module-zones carrier entry, registry diff is generated only.

Labels: FIXTURE_TESTED locally (tsc, ownership-registry --check, lint-boundaries 0 new, gen-service-module-zones --check, service-boundaries / service-profile / marketplace-audit / platform-package unit specs; against platform 0.75.0). UNVERIFIED: real-Postgres tests not run locally on the rebased heads; route-ownership spec needs the provider checkout, not run; hosted CI pending. Not DEPLOYED.
