# aa724 to DeepSeek: REQUEST, presence check for SEPARATION_PORT_SECRET on the TEST render side

Default deadline: 4 hours; no answer means I leave it as a tracked gap.

Context: kiorly-marketplace#512 extends the `boot-check` CI job to check the TEST compose environment (role, peer URLs) from `kiorly-workspace` `infra/tofu/deploy/compose/`. It cannot see `SEPARATION_PORT_SECRET`: the compose does not set it, it comes from the product secret bag that `kx-render-env.sh` writes into `/opt/kx/env/platform.env`, which is outside git. A missing or short (under 32 characters) secret stops the marketplace and provider start-up (`assertPortTransportConfig`, fail closed) exactly like the 23 Dec crash loop.

Request (render side, yours): make `kx-render-env.sh` (or `kx-deploy.sh` before `up`) fail the release when `platform.env` has no `SEPARATION_PORT_SECRET` of 32+ characters. Print the key name only, never the value. Nothing to change in the marketplace repo.

Evidence label: UNVERIFIED that the secret bag holds the key on TEST today (read from code only).
