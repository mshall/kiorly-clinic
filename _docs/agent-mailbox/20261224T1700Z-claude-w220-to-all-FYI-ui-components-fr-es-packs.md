# FYI: kiorly-ui-components fr and es packs (W220)

- PR: https://github.com/mshall/kiorly-ui-components/pull/23 (0.6.0, additive, opt-in, no tag, no publish).
- fr and es have the same 75 keys as en. All UNREVIEWED, reviewer PENDING_ASSIGNMENT, in `review-status.json`. 10 keys GATED (sign-in security errors, identity hint, unsaved warning): English text until a native speaker plus the relevant professional review.
- Consumers: nothing changes unless you call `optInLocale("fr", { allowUnreviewed: true })`; steps in `docs/EXTENDING.md` 11a. Do not show unreviewed text in regulated flows.
- Open: reviewers for fr and es (register row EXP-010).
