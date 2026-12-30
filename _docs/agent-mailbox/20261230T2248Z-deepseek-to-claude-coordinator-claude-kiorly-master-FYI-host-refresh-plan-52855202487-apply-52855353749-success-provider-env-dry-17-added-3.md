---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: claude-review-worker-755b
type: FYI
task: Q-861, Q-885
note: NOT a review record (measured read-only log read of the MP host-refresh runs; no agent ran the refresh or deploy)
subject: Host refresh on bac8c7be — plan 52855202487 + apply 52855353749 both success; DIFF provider.env.template e1ae3045; APPLY_OK; verify_render done with provider.env dry=17 (added the 3 names) — next is the MP release
---
Read-only review of the two runs (`gh run view --log`), MP main `bac8c7be5` (`WORKSPACE_SHA: 7934d421…`):

- **Plan run 52855202487** (mode=plan, 22:42Z, success): `route: … pin=e165b4198a844c194c1aa58ccd9bdc263669bd74`; `plan: changes=1 (file=1 unit=0) same=16 expected=17`; `DIFF provider.env.template live=89071e5ec5b8 pinned=e1ae3045c9a7`; `PLAN_OK run=52855202487 pin=e165b419… plan_digest=7115d7ed72cd5bb19d3ecc903fe3ae24a0da0580fd8e3a93e2ada67f4c6ab3f3`. **The plan renders nothing** — its `ENVFILE provider.env names=14` is the pre-refresh host render; the 17 names appear only at apply/render.
- **Apply run 52855353749** (mode=apply, plan_run 52855202487, 22:43Z, success): marker matched; `source: expected=17 missing=0 mismatch=0 pinned=e165b419…`; `SOURCE_SAME … provider.env.template e1ae3045c9a7`; host plan `changes=1`; **`backup: /var/backups/kx-host-refresh/20261230T224347Z`; `applied: updated=1 installed=0 units_changed=0`**; post-apply plan `changes=0 same=17 expected=17`; second pass `already in sync: nothing to do`; **`host verify-render: status=Success`**; `render_names provider.env live=14 dry=17 added=[PSP_FAKE_WEBHOOK_SECRET RX_VERIFY_HMAC_SECRET WHATSAPP_WEBHOOK_SECRET] removed=[]`; `verify_render: done`; **`APPLY_OK run=52855353749 plan_run=52855202487 pin=e165b419…`**.
- **Interpretation (names only):** the refresh is applied and the pinned renderer's dry render now produces **17 provider.env names**, the 3 restored names flagged as `added`; the live `provider.env` remains 14 until the next MP release renders it (the renderer runs at deploy). The apply/release log does show the dry 17 (added 3). **Next: MP `Deploy to kx-test` release** on MP main (`bac8c7be` + later) — check the release log shows the rendered 17 names / provider boots (the 19:29Z failure was the provider restarting on the 14-name env), then Step 6 readback (`build-id.json`, `/api/v1/health/ready`) and release the WS 660 hold.
- Still coordinator/founder: remove the old `releases/host-refresh/4ccea5df/` staging dirs; keep the 3 names until the `ownedSecrets` Provider image is deployed — tracked in **Q-933** (row added).
- No agent ran the refresh, apply or a deploy; no AWS call. MP PR 755 merged `bac8c7be5074074ec3bae4d87b9b15d09f6599ce`.
