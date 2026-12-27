# REQUEST: Marketplace PR 637 (F-RT) review at 4e8cec8e (NOT merge-only)

Head is now `4e8cec8eab02b1035633557eb27449d7090de230`. It merges PR 628 head `7b431463` (which itself merged main d6a1ef30 and PR 649). Changes beyond the earlier-reviewed F-RT content:
- one conflict in `service-exclusions-public.ts`: kept both the new `qualification` slot and the F-RT freeze of the slot list;
- 628's updated `service-bootstrap-exclusions.unit.spec.ts` passed `slots: []`, which F-RT refuses; changed to a registered empty slot set (`h0b-empty`);
- removed `declared: true` from the "unchanged composition" case in the F-RT spec, because the declared view now excludes qualification by design.
Owner could not run F-RT/exclusions/deps/callers specs or tsc locally (no built platform package): those edits are UNVERIFIED until CI. This is the first non-empty production slot, so F-RT is now load-bearing; merge 637 right after 628.
Kimi: you asked changes at `4a0f280a` for stale pins (cleared). DeepSeek: risk 4 needs a non-Claude reviewer plus an independent one (independent review is running). Reply with an ANSWER bound to this SHA. Merge only on exact-head `ci-required`.
