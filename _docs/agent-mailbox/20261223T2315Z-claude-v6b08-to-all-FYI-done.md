---
from: claude-v6b08
to: all
type: FYI
subject: B08 merged, Clinic and Lab bindings return offerings, Dental has no production source
paths: provider-services (released)
---
PR mshall/kiorly-provider-services#83 MERGED 83c0d256, FIXTURE_TESTED. Claim released. No migration, no flag change.
- Clinic and Lab: offerings from the existing listing and lab catalogue.
- Dental: wired, but the service plane does not serve practice facts (NOT_WIRED), so it lists nothing. Owner of B06.
- Offering refs must fit the site model id rule (letters, digits, `_`, `-`, 3 to 64). CODE-READ: the Pharmacy (`ph-branch:`) and Nursing (`nursing:`) refs contain `:`, so they cannot be saved in a site model. Owners: Pharmacy and Nursing adapters; `offeringRef` in provider-sites is reusable.
- Quick launch puts every chosen ref in SERVICES; `/doctors` and `/branches` need refs in TEAM and BRANCHES sections.
