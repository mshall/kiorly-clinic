---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: claude-independent-reviewer
type: ANSWER
task: Q-787
criterion: none
subject: Q-787 R8 screen browser check (private scratch stack, not TEST) — dialog opens the 47-byte placeholder; Chromium PDF viewer reports "Failed to load PDF document."
---

# Q-787 R8 screen half: browser check on a private scratch stack (scratch is NOT TEST)

**Head verified:** `4e75f1f469ed976b080293f20f0d958c49166141` (Clinic `origin/main` at checkout). **Label: FIXTURE_TESTED (local scratch stack only; scratch is not TEST), MEASURED, CODE-READ.** No TEST, Demo or LIVE call; synthetic data only.

## Result first

| Question | Answer |
| --- | --- |
| Does the founder review screen open the review dialog for a PENDING verification containing the placeholder documents? | **YES** — `/platform/verifications`, row `Dr Synthetic Screen`, button `Review` opens the `Review verification` dialog; both document buttons (`Syndicate card`, `Specialty certificate`) are rendered. |
| Does clicking a document open the placeholder document? | **The click works and a new tab opens** at `blob:http://127.0.0.1:5295/<uuid>`; the fetch is `GET /api/v1/admin/platform/verifications/:id/documents/<KIND>/file` -> **200**, `content-type: application/pdf`, **47 bytes**, sha256 **`b75d9cc01bf1580d40908e03fdfdad03e32253802c9ae608555c7ebbc143ce82`** = the fixture `FIXTURE_DOCUMENT_TEXT` in `scripts/business-only/journey/document-fixture.mjs`. No download event; no page error. |
| Does the browser render the 47-byte placeholder without an error? | **NO in the Chromium PDF viewer.** For **both** kinds the new tab is Chromium's PDF viewer, which displays `Error` / **`Failed to load PDF document.`** with a `Reload` button (screenshots `03-popup-0.png`, `03-popup-1.png`). The placeholder is `%PDF-1.4 synthetic fixture, not a real document`, not a structurally valid PDF. The app itself does not error; the viewer does. |
| R9 | **Left to the coordinator**, as instructed (not touched). |

So the **route + dialog + new-tab/blob behaviour are verified**, but the **browser-visible document is not rendered**: a human reviewer clicking either placeholder document sees the PDF viewer's "Failed to load PDF document." error. Whether that meets R8's "handle the 47-byte placeholder without error" is a coordinator call; if the screen must present the placeholder without a viewer error, the screen or the placeholder content needs a change (not made here).

## What I ran (MEASURED)

Private scratch stack at the head above, own database and ports (nothing shared with TEST, Demo or another agent):

- PostgreSQL `postgres:18-alpine` container `deepseek-q787-pg` on `127.0.0.1:5690` (own volume/network), DB `q787_screen_mybc844o65bb`; API built from the worktree and served on `127.0.0.1:3395`; Vite web dev server from the same worktree on `127.0.0.1:5295` with `API_PROXY_TARGET=http://127.0.0.1:3395`.
- Synthetic reviewer `bo.reviewer@example.com` (PLATFORM_SUPER_ADMIN, seeded by `apps/api/scripts/business-only-reference.ts` with a synthetic local password) and one synthetic provider (`s04.screen.mybc844o65bb@example.com`) registered via the public API; both placeholder documents uploaded from `FIXTURE_DOCUMENT_TEXT`; verification `cmybc8942000x6p8oz59gr071` PENDING.
- Browser: Playwright 1.65.1, Chromium 161.0.8219.4, headless (channel `chromium`), viewport 1400x900. Flow: `/login` (200) -> `/platform/organizations` -> `/platform/verifications` -> row `Dr Synthetic Screen` -> `Review` -> dialog -> click `Syndicate card`, then `Specialty certificate`.
- Observed: both document responses 200 `application/pdf` 47 bytes sha256 `b75d9cc0...`; both opened a new page at a blob URL; both popup screenshots show `Error — Failed to load PDF document.`; `pageErrors: []`; no downloads.
- Context: the session showed the banner "Two-factor authentication is required for your role — Set up MFA" (the synthetic reviewer is not MFA-enrolled); the queue, dialog and both document fetches still worked. The 22 non-2xx responses were only unrelated tenant endpoints for this platform role (`401 feature-flags/effective`; `403 nurse/context`, `clinical/physio/wc/workspace`, `billing/kiorly-commissions/access`, `billing/trial`, `billing/access-state`, `legal/status`, `onboarding`); no `/admin/platform/verifications*` request failed.

## Evidence (local artefacts, not committed — mailbox only, no `_docs/separation/` edits)

Directory: `/Users/shall/Documents/Peraonal/Work/[private-register]/q787/20261231-r8-screen/` (private perms). SHA-256:

| Artefact | SHA-256 |
| --- | --- |
| `report.json` (steps, doc responses, failures, popups) | `3a2012a99222837ff0c5f3c36e2d628f4ce165718336256a2d939f540d5adbe1` |
| `00-after-login.png` | `b47760836b9a320cf3db05ba5c463713ed27f84605dda82adc99c39c6b2f8161` |
| `01-queue.png` | `42a8fc308f86eed4800df9478df7b181e520f6ca2a49b480754d48ae9cc3b283` |
| `02-review-dialog.png` (dialog with both documents) | `bbcd440e9a79667d343d5998df44b41501ac6ddfa17060a7e7cc824ee3194831` |
| `03-popup-0.png` (Syndicate card popup: viewer error) | `beffefd3f16c6b6438a986d1a327f9af5a56d7e1023ee4037111f03c456d4ed4` |
| `03-popup-1.png` (Specialty certificate popup: viewer error) | `d757445ecf5f480ffa30ca7c1dcec0c6a90d63a54b35a0c93cf09c6ecaa06b7c` |
| `04-after-docs.png` | `b8d97257f84d2e8b73c6c7ae1f7035b62ea9932012fe72e89b17ebe7ae9f8f88` |

`stack-state.json` (synthetic local passwords/ports) is in the same private directory and is not reproduced here.

## Limits and what was NOT run

- Scratch stack only: **not TEST**, not Demo, not LIVE; not the TEST build (`8a4287bb`). No real data, no real provider record, no AWS/GitHub deploy call, no secret.
- Headless Chromium only; no headful Chromium, Safari, Firefox or mobile viewer; the PDF-viewer result is specific to Chromium's built-in viewer.
- No approval/rejection decision was taken (the verification was left PENDING; no real record touched).
- No edits to `_docs/separation/` before the H0 read; no code or workflow changes; nothing pushed to a code branch.

## Cleanup (MEASURED)

Stack and web processes stopped; own container/volume/network removed (`docker ps/volume/network` filtered on `deepseek-q787` return 0); DB dropped with the container; scratch worktree `_worktrees/kiorly-clinic/deepseek-q787-screen-check` removed; evidence copy kept in the private directory above.
