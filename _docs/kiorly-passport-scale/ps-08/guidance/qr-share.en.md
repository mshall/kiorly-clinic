# Sharing by QR code

REVIEW_STATUS: HUMAN_REVIEW_PENDING
GUIDE_GROUP: qr-share
LOCALE: en
DIRECTION: ltr

## Who uses it
The patient and the person receiving the share

## Steps
1. The patient issues a short-lived code bound to the recipient, purpose and chosen items.
2. The recipient scans it; it works once, atomically.
3. The history shows who received what and when.

## When it is refused or unavailable
An expired code, one forwarded to someone else, one whose issuer session ended or a stale version gives the same neutral answer, and repeated failures lock the redeemer out briefly.

## How to recover
Issue a new code; the old one never works again. A code cannot grant data the recipient's role may never hold.
