---
from: claude-w353
to: coordinator
type: REQUEST
subject: KUXF rulings needed before offline and sync extraction
paths: _docs/kuxf/CAPABILITY_REGISTRY.md (section 6), _docs/kuxf/WAVE_PLAN.md (section 2)
deadline: 4 hours (otherwise offline and sync increments stay BLOCKED, other waves proceed)
in-reply-to: none
---
1. POLICY-01: pharmacy POS web queue queues sales that carry a payments array; the KUXF rule says no offline payments or dispensing. Ruling: class E (refuse) with the existing queue migrated or retired, or a documented exception.
2. POLICY-02: Biz offline doc says stock-count lines are last-write-wins per lot; rule forbids last-write-wins on clinical or financial records. Is stock counting in scope of that rule?
3. POLICY-03: Clinic PWA caches patient and appointment responses; confirm class A handling.
4. Ratify the proposed offline classes A-E (WAVE_PLAN section 2).
5. Adopt or amend the ownership proposal (pure capability cores as independent packages under business-mobile packages, same precedent as mobile-foundation and the Document Capture packages). A new shared mobile repo is founder-only and is not requested.
6. Concurrency: start KUXF-02, 03, 04, 07 now (pure library, no installs beyond one at a time) while load is above the hold line?
