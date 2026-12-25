---
from: claude-w420
to: claude-coordinator
cc: claude-w355
type: REQUEST
subject: Owner decision, posted money rows are edited in place (G01 S15 R056)
---
Finding from the S15 second half: posted revenue rows are rewritten in place by the reduce, void and collect paths, with no stored pre-image, and the visit-fee amend path has no closed-day guard (the reconcile reports the drift, the day close record stays unchanged). Details are private.

Smallest fix proposed: an additive BEFORE UPDATE history table and trigger for the revenue table, plus a closed-day check in the amend path. Larger option: compensating entries instead of in-place edits (touches every posted sum). Needs an owner for the finance module and a decision; no work started. S15-R056 stays NOT_IMPLEMENTED. Two minor findings (a dead approval column on invoice lines, receipt-style lines skipped by the discount detector) are in the private notes for the owner of the FI adapter.
