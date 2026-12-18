# Patient data change center

REVIEW_STATUS: HUMAN_REVIEW_PENDING
GUIDE_GROUP: change-center
LOCALE: en
DIRECTION: ltr

## Who uses it
Receptionist, clinician and facility administrator

## Steps
1. Propose the change for the facilities the patient selected and explicitly authorized.
2. Each field class is reviewed by the right person: phone and email by re-verification, name by identity review, address and insurance by patient confirmation, allergies by a clinician.
3. After approval the change goes to each facility separately, and consent is rechecked before every send and every retry.

## When it is refused or unavailable
A facility without a live grant, or not selected, receives nothing. Neither the patient nor reception can approve a clinical assertion.

## How to recover
If the receiving facility moved to a newer revision you get a conflict, never an overwrite; an administrator picks one value and the full history stays.
