# Patient relationships and reversible merge

REVIEW_STATUS: HUMAN_REVIEW_PENDING
GUIDE_GROUP: patient-relationships
LOCALE: en
DIRECTION: ltr

## Who uses it
Receptionist and facility administrator

## Steps
1. Record the relationship between two people (parent, guardian, caregiver...) with its purpose and scope.
2. A relationship alone grants no access: a live grant named by the relationship is also required, and nothing passes through a third person.
3. When two files are merged, relationships move to the surviving file and grants about the merged file are revoked so they are granted again.

## When it is refused or unavailable
If there is no live grant or the relationship was revoked, access is refused at once, with no cached answer.

## How to recover
Unmerging puts relationships back and revokes grants created during the merge. Each merge is reconciled once.
