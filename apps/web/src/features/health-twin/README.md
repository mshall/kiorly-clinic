# Health Twin 3D (shared engine E51) in Kiorly Clinic

This folder is only the product adapter. Rendering, anatomy, layers and UI come from `@kiorly/health-twin`.

- **How it is built in:** the engine is private (licensed source and anatomy) and this repository is public, so it is
  not in `package.json` or git. `scripts/build-web.sh` with `HEALTH_TWIN=1` (set in `deploy-aws.yml`) fetches the
  packed engine from a private S3 bucket in the AWS account, checks its SHA-256, builds, and removes it again. The route
  `/patients/:id/health-twin` exists only in such a build; every other build gets `src/health-twin-stub.ts`.
- **Turn off:** set `HEALTH_TWIN: "0"` in the workflow and redeploy.
- **Upgrade:** `npm run build && npm pack` in the engine repository, upload the tarball to the same bucket, then change
  `VERSION` and `SHA256` in the script.
- **Type check and tests:** the adapter is checked by `tsc -p tsconfig.health-twin.json` during that build; its tests
  are skipped where the engine is not installed.
- **CSP:** uses the WebAssembly-free model variant; the policy is unchanged.
- **Data:** `GET /patients/:id`, `/summary`, `/timeline` (visits, operations, documents). No money or messages.
- **Marks:** `GET /patients/:id/health-twin/marks` (flag `clinic.health_twin_marks`, off). It returns coded (FDI) and
  clinician-confirmed locations only, after role, clinic, consent and plan checks. Nothing else paints a structure; no
  anatomy is inferred from codes or text. The mode line says reference anatomy or patient records on reference anatomy.
- **List view:** every record as text with date, source and location; the fallback when WebGL2 is unavailable, and
  where a physician confirms or withdraws a location.

## Specialties

Off. `build-web.sh` builds with no specialty modules because there is no server-side authorization for them yet.

## Brain module (12 Dec 2026)

On in every build (`VITE_HEALTH_TWIN_SPECIALTIES=brain` in `scripts/build-web.sh`), founder decision. It shows generic reference anatomy with the BodyParts3D credit and receives no patient data or study. Turn it off by emptying that value. Other modules stay off.
