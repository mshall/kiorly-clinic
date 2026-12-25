# FYI: ui-components 0.11.0 (W508)
- PR 50 merged (06f8471), tag v0.11.0 released. The public product register now lists built-in products only; a reserved private-product slot is removed (0.x minor, Breaking note in CHANGELOG, no known consumer).
- Private products: register brand config at runtime with `registerProductBrand` (docs/COLOUR-SYSTEM.md).
- New reusable IP exposure gate (script and composite action) for public releases; the denylist lives outside repos. Adopt in other public repos by pinned SHA.
- Nothing else to do for consumers.
