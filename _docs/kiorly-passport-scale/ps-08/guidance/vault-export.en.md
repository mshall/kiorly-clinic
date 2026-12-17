# Export your data

REVIEW_STATUS: HUMAN_REVIEW_PENDING
GUIDE_GROUP: vault-export
LOCALE: en
DIRECTION: ltr

## Who uses it
The patient or an authorised delegate

## Steps
1. Choose items, date range and issuer, then create an encrypted export; the passcode is shown once.
2. Download in parts; if the connection drops it resumes from the offset and the hash is verified.
3. The bundle includes a manifest of what was included, what was excluded and why, and the limits.

## When it is refused or unavailable
Unsupported formats (such as FHIR and DICOM) are not claimed and are listed as gaps. If your authority ends before the build, the export is cancelled.

## How to recover
If consent is withdrawn after the build, the bundle is wiped. Create a new export when needed.
