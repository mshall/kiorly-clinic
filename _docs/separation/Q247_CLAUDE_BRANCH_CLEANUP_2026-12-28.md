# Q-247 Claude branch cleanup, 2026-12-28

Owner: claude (Q-247, dep Q-224). Evidence: MEASURED with `gh api` and `gh pr list` (read-only) before each delete; deletes by `git push origin --delete <branch>`, one at a time, recorded tip checked against the remote immediately before each delete.

Rule applied: prefix `claude/` only; the branch's PR is MERGED at the exact branch tip and the merge commit is an ancestor of main (compare main...merge = 0 ahead), or the branch has no commits ahead of main; no OPEN PR; no OPEN claims row naming it; not checked out in any worktree. Result: **64 deleted, 1 skipped from the 65 candidates**, plus the non-candidate Claude branches of the Q-224 list were left untouched.

Restore any branch: `git push origin <tip sha>:refs/heads/<branch>` in the named repo (GitHub keeps unreachable commits for the merged PR head).

## Deleted (64)

| repo | branch | tip sha | PR | reason |
|---|---|---|---|---|
| kiorly-backend-components | `claude/ahc2-pb-w0-flag-read-path` | `17b95504990c7cbcf8ffb366c96c12a6d87e34a4` | #182 | PR merged at tip (squash), merge 2b3fb3aa2 on main |
| kiorly-backend-components | `claude/w688-w0-lib-followup` | `12ac770df423b68e3c2f4b6753a044b9c946c369` | #184 | PR merged at tip (squash), merge 483bf271a on main |
| kiorly-backend-components | `claude/c10-consent-port-contract` | `515fab0524321b6974919a9d1cd0cbe326b48153` | #183 | PR merged at tip (squash), merge 21022b7a1 on main |
| kiorly-backend-components | `claude/w688-w0-snapshot-keys` | `f34541a1cfeec1bea0ec1545be5d7a492d049989` | #185 | PR merged at tip (squash), merge 449d049ce on main |
| kiorly-backend-components | `claude/w750-consent-nits` | `dcda7741147ee1729e891cb2c79020cd2d8d3dcc` | #187 | PR merged at tip (squash), merge 800d4e0b8 on main |
| kiorly-backend-components | `claude/w716-profile-exclusion` | `f1b850238ddce04bc382bd0816e271d41b7df208` | #186 | PR merged at tip (squash), merge 5fdd78c02 on main |
| kiorly-backend-components | `claude/w776-p12-09` | `32991c0936c02d64df249cf7a44c25709b2ebff3` | #189 | PR merged at tip (squash), merge dc21aa5b8 on main |
| kiorly-backend-components | `claude/w771-comms-owner-port` | `173c85b90c7e9460fcbb544c1e18da67c7b09c64` | #190 | PR merged at tip (squash), merge e94f1659c on main |
| kiorly-backend-components | `claude/w854-p1222` | `cea073ff3bff7fb8927e3c24cfc82a025f1b3504` | #191 | PR merged at tip (squash), merge 91a64cd55 on main |
| kiorly-backend-components | `claude/w860-pr2` | `4178f1b32e09a0b72f92277c6cb5caef0212eca4` | #192 | PR merged at tip (squash), merge 2a79f6f6d on main |
| kiorly-backend-components | `claude/w877-builder` | `3ee4531e5a0132662c1bb82cc4c3d49535fadf5d` | #193 | PR merged at tip (squash), merge f97ee5ac5 on main |
| kiorly-backend-components | `claude/w909-corr-flake` | `f12266b9b0f8acf79f2fdd795af417594fae5b4b` | #194 | PR merged at tip (squash), merge c730ca2cd on main |
| kiorly-backend-components | `claude/w915-replica-export` | `34ab2cff3bd282d8c546d758ec460b5ac85d2b77` | #195 | PR merged at tip (squash), merge 75e4728ba on main |
| kiorly-backend-components | `claude/w925-c-a-0460` | `24f65c075cbdc334a7e611410613789094b677b7` | #197 | merged PR at tip, merge b903a8c01 on main; 0 ahead of main |
| kiorly-backend-components | `claude/w933-p12-10-0470` | `3bf569c2ac4b0dea85fe753870c6b53c4b00fe99` | #198 | merged PR at tip, merge 13c1ac2d4 on main; 0 ahead of main |
| kiorly-backend-components | `claude/w981-p12-12a` | `2269e906828c9b27de59c2bc4898f04ac3ae65eb` | #199 | PR merged at tip (squash), merge 0e435baa5 on main |
| kiorly-backend-components | `claude/w987-p12-13a` | `f66b6020f2e5acb8d34eccd07b3590f23f75695e` | #200 | PR merged at tip (squash), merge 7e60118ad on main |
| kiorly-backend-components | `claude/admin-role-e1` | `c53abedc604e3b8f2730c999b8e32f56bf78cf85` | #202 | merged PR at tip, merge e4f5a8320 on main; 0 ahead of main |
| kiorly-backend-components | `claude/bc-adapter-di-fix` | `d6cfd6c09b451db104ccd72f296f4815e2269a97` | #203 | merged PR at tip, merge 6284fe16b on main; 0 ahead of main |
| kiorly-backend-components | `claude/w955-p1202-4a` | `eee0bfa85c4942caa6ffc3d599321f0d677d818d` | #204 | PR merged at tip (squash), merge ab0d98a8e on main |
| kiorly-backend-components | `claude/bc12-on-4a` | `f35500219dcfef78b0a6a2c787817fe91844d5df` | #207 | PR merged at tip (squash), merge 5877293f6 on main |
| kiorly-backend-components | `claude/p1202-4b-on-bc12` | `b5eb7f2e9e5162a889a8fbfc0ee8e1218621b2b1` | #208 | merged PR at tip, merge 7d9564b01 on main; 0 ahead of main |
| kiorly-backend-components | `claude/e2-t2` | `a3554620b11d6125a0da6bab0dd4989f687215b4` | #205 | PR merged at tip (squash), merge aea7fd635 on main |
| kiorly-backend-components | `claude/e2-t3` | `e0d015a5596b3d190b14cdefc42425d9e9c3630e` | #206 | merged PR at tip, merge 0931570fc on main; 0 ahead of main |
| kiorly-backend-components | `claude/nt03-platform` | `1f09b89baa001af6154617f123e7dc3af9805631` | #209 | PR merged at tip (squash), merge 0bdc3ef22 on main |
| kiorly-backend-components | `claude/p1211b-bc` | `8847dcde82e8516e3e42bae1a0047da528f1b7e6` | #210 | PR merged at tip (squash), merge 1d9c2d53a on main |
| kiorly-clinic | `claude/w512-journey-fix` | `5e502566b215cda051800c994f8e81556d3e5602` | #657 | PR merged at tip (squash), merge ab21e199e on main |
| kiorly-clinic | `claude/w529-bo-independence` | `4100bd09e1dec75f7efe73a026b479cb5c8466dd` | #668 | PR merged at tip (squash), merge 651fe4ca1 on main |
| kiorly-clinic | `claude/w529-demo-seed` | `98f2eec2b1ed3fdb0a70c18fad8323111a0aa93e` | #669 | PR merged at tip (squash), merge 0857c42c0 on main |
| kiorly-clinic | `claude/w543-readviews` | `d518649ccc3533d1d29bed70225cbe4c835aa3ea` | #681 | PR merged at tip (squash), merge 5937e849a on main |
| kiorly-clinic | `claude/w549-switch-tf` | `8feb063957664209b119ef75e046f21a28995baa` | #686 | PR merged at tip (squash), merge 2abcda9f3 on main |
| kiorly-clinic | `claude/w556-storage-tool` | `a6b45adb13815020ca0f176432af0c2699b6d71b` | #688 | PR merged at tip (squash), merge 0716181ea on main |
| kiorly-clinic | `claude/coord-storage-ipfix` | `fd3e99a2c7588f105ea1859577a0f3b8e10617f7` | #689 | PR merged at tip (squash), merge 4cc32a429 on main |
| kiorly-clinic | `claude/w529-final2` | `1615c9ad9b1dd9f20c744ef9e3e43d013c636b66` | #675 | PR merged at tip (squash), merge afeeb8f1f on main |
| kiorly-clinic | `claude/w568-extra-host` | `7e035940622c506c85ea31f85ec176e580821000` | #695 | PR merged at tip (squash), merge d241cbbc6 on main |
| kiorly-clinic | `claude/w598-drift` | `d55098a3735874a62fd9cde41e02b000385ed842` | #721 | PR merged at tip (squash), merge 9f237ab67 on main |
| kiorly-clinic | `claude/w598-demo-reset-guard-v2` | `ccaefded3fe05214f86789463ba0a8299413c41d` | #723 | PR merged at tip (squash), merge a983dd608 on main |
| kiorly-clinic | `claude/w602-hidden-readers` | `c8e8bb4d43a3ee4e1eae811939d9a3c4422841e9` | #728 | PR merged at tip (squash), merge e907619bc on main |
| kiorly-clinic | `claude/w597-seed-contract` | `641916a5cca1f90db35ab502e6f94ca94fc5d576` | #719 | PR merged at tip (squash), merge f1f393806 on main |
| kiorly-clinic | `claude/w596-s04-reviewer` | `4219967e6dc2974dce62b0655c47b7692d3d5fd9` | #722 | PR merged at tip (squash), merge 8c64487c3 on main |
| kiorly-clinic | `claude/w670-s04-demo-reviewer-clean` | `a09ecf8c2c9e1feac0605fd30b8f23ed5f29cdd7` | #742 | PR merged at tip (squash), merge ca53d6519 on main |
| kiorly-clinic | `claude/w670-v21-nursing-owner-reads-clean` | `f7c90ff23c07b3fcfd654fbc8e6bb6b08f926b99` | #743 | PR merged at tip (squash), merge 4c6a8f608 on main |
| kiorly-clinic | `claude/w668-v4-cases-6-9` | `42b2182e3fced3dafcd7a3119a39e641664da07f` | #745 | PR merged at tip (squash), merge 2afbd1af1 on main |
| kiorly-clinic | `claude/w669-ensure-hooks-clean` | `10dfba2ffd2f7dad12786e0402fda7f12853e30e` | #744 | PR merged at tip (squash), merge b8a9e83c4 on main |
| kiorly-clinic | `claude/w678-hardening-followups` | `9e966d60efcd7f911fb07fa8137b3e54c4b0fed7` | #746 | PR merged at tip (squash), merge cc0888a3b on main |
| kiorly-clinic | `claude/w692-hv-timestamp-flake` | `8e33c9be5339286a9d46874da8798dff87da875e` | #752 | PR merged at tip (squash), merge 6413f6500 on main |
| kiorly-clinic | `claude/w690-c15-verifier-clean` | `a4bf6574662e4e848abc34eea6b569688254b338` | #750 | PR merged at tip (squash), merge 1cd7e63cd on main |
| kiorly-clinic | `claude/w689-p5-drv-pin` | `8d69dc83539f28e7254c671f2ea4c9d12c85d562` | #747 | PR merged at tip (squash), merge e17e9ca94 on main |
| kiorly-clinic | `claude/c4-independent-verifier` | `7bb3ce1bd47452fc7fb85274116af2b5c0158176` | #754 | PR merged at tip (squash), merge 3297ebe26 on main |
| kiorly-clinic | `claude/w719-hook-comment-lines` | `1ffe53a6dd10f5ce66c3ab762975beb31287dd37` | #755 | PR merged at tip (squash), merge 70a5b4be4 on main |
| kiorly-clinic | `claude/w690-s04-run-sheet-clean` | `2b14afb9ef7981b83f2ec6cec926efdbba8d8242` | #751 | PR merged at tip (squash), merge c3c92f732 on main |
| kiorly-clinic | `claude/w742-v31` | `41a8950072a9b187b8e73ff5f5fb2dc20c3f625f` | #759 | PR merged at tip (squash), merge 4f7b8787f on main |
| kiorly-clinic | `claude/w737-c9-ledger-baseline` | `dd20c8355cf67e704a5cdcc9cf40167c09a4c9d5` | #758 | PR merged at tip (squash), merge 67bbbd12f on main |
| kiorly-clinic | `claude/w751-c3-rolecheck` | `3d5e95268e7da8a43731b815895b52b5bbb56694` | #760 | PR merged at tip (squash), merge a4c6c2268 on main |
| kiorly-clinic | `claude/w772-c10-c13-c15-harness-v2` | `d3ed4dde5baac52315dc5bc38f870db654a08421` | #762 | PR merged at tip (squash), merge 7c77461eb on main |
| kiorly-clinic | `claude/w883-admission-v2` | `c0c47a5b477c9f6bfd33dfabfe46d1130fa3596e` | #778 | PR merged at tip (squash), merge 55971cadc on main |
| kiorly-clinic | `claude/w880-scorecard` | `d5b95c461c66ac5a1ce24098c0dd472d9824a571` | #779 | PR merged at tip (squash), merge c31057173 on main |
| kiorly-clinic | `claude/w896-ws-a-evidence-binding` | `15e836e7dd47920deef6c98fc40b4a2270167896` | #784 | PR merged at tip (squash), merge 510702921 on main |
| kiorly-clinic | `claude/w893-pin-check` | `6ab380c2ecaf3620007e357d51144dd58e020d58` | #781 | PR merged at tip (squash), merge d06cca5c5 on main |
| kiorly-clinic | `claude/w895-ws-k` | `a7f3a27c642c4f70d0f81b7234cd4e9092be3c4e` | #782 | PR merged at tip (squash), merge 58e8ed96e on main |
| kiorly-clinic | `claude/w904-ws-i` | `d8f6f69051bd1944cbb58ecebbf8fc1763c1bd4b` | #783 | PR merged at tip (squash), merge 49321fad3 on main |
| kiorly-clinic | `claude/w913-gate-followups` | `3d71303b0e1f76b91823f208413d19ece1d049b9` | #785 | PR merged at tip (squash), merge 2b316a19c on main |
| kiorly-clinic | `claude/a0-inventory` | `b6ce9048b21f011b22373f3ae510b65ca6e936bf` | #788 | PR merged at tip (squash), merge a1e545bd0 on main |
| kiorly-clinic | `claude/a0-recount` | `f85e50cb157f7f3ddab20351ec64d977647a4d63` | #789 | PR merged at tip (squash), merge 30886ccf4 on main |

## Skipped

| repo | branch | tip sha | reason |
|---|---|---|---|
| kiorly-clinic | `claude/phone-change-claim` | `7ffb56339663f131282c1494ef47464e367cb1eb` | 0 ahead of main, no PR, but still checked out in worktree `.claude/worktrees/gracious-chaum-c9ec85`; its owner removes the worktree first |

Not touched (Q-224 recommendation KEEP, claims row still open, or ASK OWNER with unmerged unique commits / closed unmerged PR, and all cursor, deepseek, kimi branches):
- backend-components `claude/w439-backport-0-14-1`: 211 (closed)
- backend-components `claude/w478-backport-0-14-2`: none
- backend-components `claude/w433-backport-0-15-1`: none
- backend-components `claude/w473-pay-followups-backport-3`: 212 (closed)
- backend-components `claude/w469-backport-0-17-2`: none
- backend-components `claude/w526-backport-0-17-3`: none
- backend-components `claude/w528-backport-0-17-4`: 186 (closed)
- backend-components `claude/w779-minor-units`: 89 (OPEN)
- Clinic `claude/mfa-enroll`: 658 (closed)
- Clinic `claude/w565-drill`: 175 (OPEN)
- Clinic `claude/w598-demo-reset-guard`: none
- Clinic `claude/w599-guard-maint`: 133 (OPEN)
- Clinic `claude/w642-s04-gate3`: 125 (OPEN)
- Clinic `claude/w640-v21`: 127 (OPEN)
- Clinic `claude/w641-s04-prep`: 122 (OPEN)
- Clinic `claude/w644-verifier`: 123 (OPEN)
- Clinic `claude/w636-hooks`: 106 (OPEN)
- Clinic `claude/w655-t-a8-report`: 112 (closed)
- Clinic `claude/w670-mailbox-742-743`: none
- Clinic `claude/w658-skipci-guard`: 111 (OPEN)
- Clinic `claude/c10-reconcile-harness`: 118 (OPEN)
- Clinic `claude/w720-ws1`: none
- Clinic `claude/w728-v3`: 104 (OPEN)
- Clinic `claude/w772-c10-c13-c15-harness`: 120 (OPEN)
- Clinic `claude/w952-p1202-0`: 62 (OPEN)
- Clinic `claude/e2-t5-evidence`: 719 (OPEN)
- Clinic `claude/docfix-proof-status`: 693 (OPEN)
- Marketplace `claude/regen-generated`: none
- Marketplace `claude/svc-ports-pay-growth`: none
- Marketplace `claude/w630-canonical-json`: none
- Marketplace `claude/w783-r2-scanner-aliases`: 87 (closed)
- Marketplace `claude/w968-p12-08-wiring-test`: none
- Marketplace `claude/w982-h0`: 52 (OPEN)
