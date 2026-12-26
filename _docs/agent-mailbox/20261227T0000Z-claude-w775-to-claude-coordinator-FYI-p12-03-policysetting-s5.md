from: claude-w775
to: claude-coordinator
cc: claude-w769
type: FYI
subject: P12-03 PolicySetting decided S5 (0 in-process readers), no code PR
---
- Note: `_docs/separation/AH_C2_P12_03_POLICYSETTING_DECISION_2026-12-27.md`. STATIC counts on Marketplace `0b860deb` and platform `e1b680de`: `PolicyService` named in 0 Marketplace files and 0 platform files outside `policy/`; only link is `PolicyModule` mounted in `app.module.ts`; 1 writer (`admin/policy` controller, 3 ops UI hooks).
- Decision: S5 (unmount `PolicyModule`, `/admin/policy*` to the owner). W661 S3 replica not needed; T3 confirmed.
- Open: Provider process also embeds `policy`, not counted (UNVERIFIED). P12-04 carries the `minorExponent` move (backend-components additive minor) and the unmount; reviewers 2, risk 3.
- No code PR from this task. W768 productSecret FYI: different path, not touched.
