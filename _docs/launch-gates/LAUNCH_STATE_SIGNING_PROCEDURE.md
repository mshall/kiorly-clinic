# Launch state signing procedure (owner-controlled, Ed25519)

Status: procedure, founder-approved design (register row 8, 23 Dec 2026). Evidence labels: CODE-READ, FIXTURE_TESTED. No key exists yet; live stays closed until the ceremony below is done by the founder. No secrets in this file.

## Roles (least privilege)
| Actor | May | May never |
|---|---|---|
| CI and deploy workflows | VERIFY only: run the evaluator, the deploy guard, and the tests; ship the PUBLIC keyring | hold, request or use the private key; run `sign-launch-state.mjs` |
| Agents (any LLM identity) | build and test the code; prepare the manifest evidence | create the founder approval, hold the key, sign, edit the keyring or revocation list without the founder's merge |
| Founder (owner) | record the approval, run the signing step on a device they control, publish the PUBLIC keyring | delegate the key to CI or an agent |

G20 stays founder-explicit: the signed launch state IS the founder's own signature step. The approval in `launch-manifest.json` is unauthenticated data and never opens anything at runtime on its own (test: `launch-state.node.test.ts`, "G20 stays founder-explicit"). No agent identity can produce a valid state because none holds the key.

## What the private key must never touch
Repositories, prompts, chat, agent logs, CI logs and secrets, build artifacts, container images, shell history, screenshots, backups of the working tree. Images and apps embed PUBLIC verification material only (`apps/api/launch-state/launch-state.keyring.json`: key ids, validity windows, revocation list).

## Key storage options (evaluated)
| Option | Ed25519 | Verdict |
|---|---|---|
| macOS Secure Enclave | NO. It supports P-256 only, so it cannot hold an Ed25519 key. | Not usable for this scheme. |
| YubiKey / hardware token, OpenPGP or PIV applet | Ed25519 is supported by recent firmware (OpenPGP applet 5.2.3+, PIV 5.7+): UNVERIFIED for the founder's exact device, check its firmware first | Recommended: non-exportable, touch required per signature. |
| Offline signer machine (air-gapped laptop, encrypted disk, key generated there) | Yes (OpenSSL / `ssh-keygen -t ed25519` / `node:crypto`) | Acceptable fallback; backup the key on a second encrypted offline medium; never network-connect the machine while the key is mounted. |
| AWS KMS | YES, contrary to the earlier assumption: key spec `ECC_NIST_EDWARDS25519` with `ED25519_SHA_512` (message type RAW) and `ED25519_PH_SHA_512` (DIGEST), sign and verify only; the private key never leaves KMS. Source: https://docs.aws.amazon.com/kms/latest/developerguide/symm-asymm-choose-key-spec.html (read 23 Dec 2026). | Technically possible, NOT recommended as the first choice here: the signer would be an IAM principal in the same AWS account the agents' automation touches (SCP and role complexity, D-B). If used: a dedicated key, `kms:Sign` allowed only to a founder-MFA role, denied to every CI and agent role, CloudTrail alert on `Sign`. |
| Software key on the founder's everyday laptop | Yes | Rejected (exportable, malware exposure). |

Chosen default: hardware token, with an offline signer machine as the fallback. CI never signs.

## Key generation ceremony (founder, once)
1. Use the hardware token (or the offline machine). Generate the Ed25519 key ON the device; do not export the private key. Record the key id `kid` (for example `launch-2026-12-a`), the creation date and the intended expiry (maximum 12 months).
2. Export the PUBLIC key (SPKI PEM). Verify the fingerprint twice on the device.
3. Add the public key to the keyring file `apps/api/launch-state/launch-state.keyring.json`: `{"keys":[{"kid","publicKeyPem","notBeforeUtc","notAfterUtc"}],"revoked":[]}`. The `revoked` array must exist (empty is fine); a keyring without it fails closed. Merge by normal PR.
4. Store a sealed offline copy of the recovery material (token PIN reset, second token) in the founder's safe. Never in a repository or note-taking tool.

## Launch-day signing step (owner, not CI)
1. Preconditions: `node launch-gates/launch-eval.mjs` reports `ELIGIBLE_FOR_FOUNDER_REVIEW` (G01-G20 all PASS) and the founder has recorded the approval (target `clinic-live-pilot`, repo `kiorly-clinic`, exact candidate SHA, expiry) in the manifest on `main`.
2. On the owner's machine, check out that exact commit and run: `LAUNCH_STATE_KID=<kid> node launch-gates/tools/sign-launch-state.mjs --emit-canonical state.bytes --state state.json`. The tool re-evaluates and REFUSES unless every condition holds.
3. Sign `state.bytes` with the token/offline key (Ed25519, raw message), write the base64 signature to `sig.b64`.
4. `node launch-gates/tools/sign-launch-state.mjs --state state.json --signature sig.b64 --out apps/api/launch-state/launch-state.json` assembles the file. (In-process signing with `LAUNCH_STATE_SIGNING_KEY` exists for an offline machine only; never set it in CI.)
5. Commit the state file by PR; the deploy guard still runs on the deploy; the image opens only the NON-MFA locked flags for that build (state is bound to the build SHA and to the approval expiry). MFA-gated flags remain human-only in the Control Center.

## Public keyring change protocol (dual review)
Any change to `launch-state.keyring.json` (add, rotate, revoke) is a founder-owned change: (1) PR authored by anyone, but the diff touches only the keyring; (2) TWO approvals: the founder, plus one independent reviewer who verifies the new public key fingerprint against the one the founder reads out from the token over a separate channel (not the PR, not chat with an agent); (3) no agent identity may approve or merge it; (4) the PR states `kid`, fingerprint, validity window and reason; (5) after merge the founder checks the deployed keyring hash. Revocations skip the second approval only in an emergency and are reviewed afterwards.

## If the key is lost or the token is destroyed
Live stays closed (fail-closed; nothing opens without a valid state). Use the second token / sealed offline backup if it exists. If neither: run a new ceremony with a new `kid`, ship the new keyring by the dual-review protocol, revoke the lost `kid`, and re-sign. A lost key never weakens a gate; it only delays launch.

## Rotation
- Add the new key (new `kid`) to the keyring while the old one is still valid (overlapping windows); sign new states with the new key; remove the old key after its last state has expired.
- Keys have a validity window; a state signed outside its key's window is rejected.

## Revocation
- Add the `kid` to `revoked` in the keyring and ship it (normal PR, deploy). The verifier rejects any state signed by a revoked `kid` even if the signature is valid.
- The verifier requires the `revoked` array to be present; if it is absent, malformed or the keyring is missing, it fails closed (live stays closed).
- Compromise response: revoke, deploy the keyring (no state file means closed), investigate, run a new ceremony.

## Rollback (kill switch)
Explicit OFF at any scope still wins over an opened flag. Redeploy the previous image (no state file) or let the approval expire. Managed control-plane mode, when configured, takes precedence.

## Residual risks
- The keyring and the state file ship by normal PR to a repository whose administrator is also the agents' identity: an attacker with merge rights could replace the KEYRING with their own public key. Mitigation not yet in place: require the keyring to be pinned by a founder-held out-of-band fingerprint check at deploy (founder compares the fingerprint printed by the deploy log with the token's), or a signed-tag release by the founder. UNVERIFIED, open.
- Single-owner key: lost token and lost backup means no launch until a new ceremony (acceptable, fail-closed).
- The deploy guard and this verifier are procedural controls inside the same workflows/repo (see README residual bypass risk).
