# CAP-26 Mobile-to-desktop handoff: discovery note

Version 0.1, 26 Dec 2026, W449 (KUXF-20). Status: DISCOVERY. Docs only. Labels: CODE-READ, CONFIRMED, UNVERIFIED. Conventions: `README.md` here. Identity is a protected area: this note proposes, the identity owner decides (REQUEST in section 11).

## 1. Decision summary
"Handoff" means two different things; keep them apart.
- **H1 Session approval (QR pairing):** a desktop browser shows a QR and short code, an already signed-in phone approves it (with step-up), the desktop receives its own session. Standards basis: OAuth 2.0 Device Authorization Grant (RFC 8628) and the FIDO hybrid (QR plus BLE proximity) model. This creates a session, so it belongs to the identity programme: the package ships the **client state machine and contract only**; the server endpoints are a REQUEST to the `src/auth` owner.
- **H2 Context continuation:** "continue this record on my desktop" = a deep link or share handle to the same screen, carrying **no clinical data**. Built from CAP-10 deep links and CAP-09 secure sharing; needs no new server concept beyond a short-lived opaque handle that still requires the desktop user to be signed in.
- Package `@kiorly/handoff` (own semver). Kill switch `kuxf.handoff`, Module, default ON, no gate named. H1 stays UNSUPPORTED until the server contract exists, so default ON is safe.

## 2. What exists today (CODE-READ)
| Where | What | Relation |
|---|---|---|
| clinic `apps/api/src/auth/handoff.ts`, `handoff.store.ts`; pharmacy, lab equivalents; account `kiorly-home/src/handoff.ts` | Kiorly Home to product SSO handoff (ADR-038): single-use opaque code, 256 random bits, stored only as SHA-256, 30 s TTL, bound to product, edition and origin, atomic consume, uniform failure | **Not** mobile-to-desktop. Same security shape (hash at rest, single use, short TTL, no oracle) is the model to copy; the three copies are consolidation item D10 for the identity owner, outside KUXF |
| shall-control-center `apps/remote-relay/src/qr-pairing.js` | approval-gated QR pairing: code with 15 min TTL, phone claims it (creates an approval request, returns a poll token), the owner approves, only then is a session created; state in a store, never in memory | the only phone-to-desktop precedent; a different product (desktop control centre), so reused as a design reference, not as code |
| `@kiorly/deep-links`, `@kiorly/secure-sharing` (merged, not adopted) | closed route table; short-lived share tokens | H2 building blocks |
| `@kiorly/biometrics` (CAP-02) | step-up types and assurance levels | phone-side approval gate |
Component repos: no handoff package exists. Result: new thin package over merged ones.

## 3. Platform facts (official sources, read 26 Dec 2026)
| Fact | Source | Status |
|---|---|---|
| RFC 8628 response: `device_code`, `user_code`, `verification_uri`, `expires_in`, optional `verification_uri_complete` and `interval` (default poll 5 s); poll errors `authorization_pending`, `slow_down` (+5 s), `access_denied`, `expired_token`; device may show the complete URI as a QR but must still show the textual URI and always the user code | datatracker.ietf.org/doc/html/rfc8628 sections 3.2, 3.3.1, 3.5 | CONFIRMED |
| RFC 8628 section 5 (paraphrased): user codes are low entropy so rate-limit and expire them; device codes need very high entropy; remote phishing (attacker starts a flow and tricks a victim into approving) is mitigated by telling the approver what they authorise and confirming physical possession; screen spying; short-range channels limit who can race. Section numbers 5.4, 5.5, 5.7 came from a summary | same | CONFIRMED (section numbers to re-check) |
| FIDO cross-device sign-in: phone passkey used on a nearby laptop via QR, BLE proximity check, hybrid transport over CTAP 2.2 with its own cryptographic layer | fidoalliance.org/passkeys; developers.google.com/identity/passkeys/faq | CONFIRMED |
| A cross-device sign-in reports `authenticatorAttachment: cross-platform`; WebAuthn requires a secure context | web.dev passkey-form-autofill; developer.mozilla.org Web_Authentication_API | CONFIRMED |
| Per-browser and per-OS hybrid support versions | no official page read | UNVERIFIED |
| iOS Universal Links: `apple-app-site-association` at `/.well-known/`, HTTPS, no redirects, entitlement `applinks:<domain>`; since iOS 14 devices fetch it from Apple's CDN (up to 24 h to first fetch, re-check about weekly); without the app the same URL opens in the browser | developer.apple.com/documentation/xcode/supporting-associated-domains | CONFIRMED |
| Android App Links: `autoVerify="true"` intent filter, `assetlinks.json`, verified at install on API 23+; API 35+ changes can take up to 7 days; one app per domain per device | developer.android.com/training/app-links/verify-android-applinks | CONFIRMED |
| Android behaviour for an unverified link or app not installed | not stated on the page read | UNVERIFIED |
| Apple Handoff: `NSUserActivity` (`isEligibleForHandoff`, `becomeCurrent()`, activity type in `NSUserActivityTypes`, `webpageURL` as browser fallback) | developer.apple.com/documentation/foundation/nsuseractivity | CONFIRMED |
| Handoff and Universal Clipboard are limited to one iCloud account, need Bluetooth proximity, and are Apple-only | Apple guide URL returned 404 | UNVERIFIED |
| Google Cross device SDK: Developer Preview, not for production, needs Quick Share, beta program | developer.android.com/guide/topics/connectivity/cross-device-sdk/overview | CONFIRMED (search snippet only) |
| Chrome "Send to your devices" and sync | no official page read | UNVERIFIED |
| Huawei equivalents (cross-device features) | not queried | UNVERIFIED |
Consequence: platform-native handoffs are Apple-only or preview; they can only be optional extras. The portable design is H1 and H2 over HTTPS.

## 4. Proposed shared-package API (interface only)
```ts
// H1: desktop side
type PairingState = 'created' | 'claimed' | 'approved' | 'denied' | 'expired' | 'completed';
interface PairingApi {                           // injected HTTP client for the identity owner's endpoints (to be agreed)
  create(): Promise<{ requestId: string; userCode: string; pollToken: string; verificationUri: string; expiresAt: string; intervalSeconds: number }>;
  status(requestId: string, pollToken: string): Promise<{ state: PairingState }>;
  complete(requestId: string, pollToken: string): Promise<{ status: 'session_started' } | { status: 'refused' }>;
  // phone side
  claim(userCode: string): Promise<{ requestId: string; summary: ApprovalSummary }>;   // what the approver is told, see section 6
  decide(requestId: string, decision: 'approve' | 'deny', stepUp: StepUpProof): Promise<{ state: PairingState }>;
}
createHandoff(config: { api?: PairingApi; killSwitch: () => boolean; clock: () => number }): {
  startDesktopPairing(): Promise<PairingSession | Unsupported>;   // drives polling with backoff, honours slow_down, stops on any non-pending error
  approveOnPhone(code: string, stepUp: StepUpPort): Promise<ApproveResult | Unsupported>;
  continueOnDesktop(target: RouteRef): Promise<ContinuationLink | Unsupported>;   // H2: opaque handle via deep-links and secure-sharing, no data
}
```
`Unsupported` reasons: `server_contract_missing`, `kill_switch`, `no_step_up`, `platform`. Polling follows RFC 8628 (default 5 s interval, +5 s on `slow_down`, exponential backoff after connection timeouts), implemented once, tested pure.

## 5. Kill switch
`kuxf.handoff`, Module, default ON, no gate named. Off: the QR panel and "continue on desktop" actions disappear; normal sign-in is unaffected. Existing SSO handoffs are not governed by this key.

## 6. Data handling, privacy, security, clinical safety
- Codes: device or poll token 256-bit random, only a hash at rest, single use, short TTL (design target 5 min request TTL like the Control Center precedent; user code short-lived, rate-limited per IP/account/code with lockout, no oracle: one uniform failure). Numbers are design targets for the identity owner to confirm.
- Remote-phishing defence (RFC 8628 section 5): the phone approval screen shows what is being authorised (product, requested role scope, device kind and browser, approximate place, time) and requires a fresh step-up (biometric or the existing step-up) on the phone; the approver must be physically with the desktop (user-code match, and the FIDO-style proximity idea is optional and UNVERIFIED for web).
- The desktop session gets **no more privilege than the phone user's current assurance**: pairing never satisfies or bypasses a role's MFA requirement, never enables an MFA-gated or launch-locked capability, never creates a "remembered" session beyond the existing session policy. Audit event on create, claim, approve, deny, complete, with actor, product, outcome (no codes).
- H2 links carry only an opaque handle plus route; the desktop user must already be signed in (or sign in normally) and authorisation is re-checked server-side; no patient identifiers, names, or values in the URL, link preview or log. No clipboard transport of clinical content.
- Offline: handoff is class E (online only): the UI says so.
- Clinical safety: handoff never carries an unsaved clinical entry; if the user wants to continue a draft, the draft is saved as a class C draft first and the desktop opens the saved record (no cross-device merge of clinical text).

## 7. Accessibility, languages
QR is never the only path: code shown as text with large grouped characters, readable by screen reader, copy-free typing path (RFC 8628 requires the text URI too); ar/en/fr/es strings; RTL layout while the code itself stays LTR; timeouts announced and extendable; no motion-only feedback.

## 8. Test plan
1. State machine with fake clock and fake API: all transitions, expiry at the boundary, `slow_down`, denied, replayed `complete`, two concurrent completes (exactly one wins), poll after expiry.
2. Property tests: polling never faster than the server interval; backoff bounded.
3. Security tests (server side, identity owner): replayed code, wrong product or origin, brute force on the user code (lockout), approval without step-up refused, approval by a different tenant refused, session privilege never above the approver's assurance, audit event present, no code in logs.
4. H2: link contains no identifier (sentinel), expired handle refused, handle usable once.
5. Mutation run. Device evidence UNVERIFIED: camera scan opens the phone app via Universal and App Links on both OSes, hybrid transport not required for H1.

## 9. Risks
| Risk | Mitigation |
|---|---|
| New session-issuing path (account takeover surface) | server side owned by identity owner; step-up, uniform failure, rate limits, audit; threat model review before TEST |
| Remote phishing / "approve this QR" social engineering | explicit approval summary, step-up, short TTL |
| Duplicated handoff code (three SSO copies) | out of scope; REQUEST to the identity owner (D10) |
| Platform-native handoff fragmentation | not relied on |
| Universal and App Links need Apple Team ID and Android fingerprint | NEEDS_HUMAN, same blocker as CAP-10 |

## 10. Size and device needs
Client state machine, polling, H2 composition and tests: M. Server endpoints, storage, audit, threat model: M to L by the identity owner. Devices: needed to verify QR scan to app-open on iOS and Android (UNVERIFIED). No new dependency; QR rendering reuses the CAP-01 encoder.

## 11. Requests and open items
REQUEST to the `src/auth` owner and the account owner: agree whether H1 endpoints belong beside `handoff.ts` and the Home origin rules; threat model owner. Confirm RFC section numbers; browser hybrid support matrix; Chrome send-to-device; Huawei cross-device facts. Founder-only: nothing in this note enables any MFA-gated flag.
