# Free-cloud shared infrastructure update — output ceiling fixed to 4,096, OpenRouter Flint qualified

**From:** Vanthor Lead (shared AI infrastructure; not Kiorly engineering coordination)
**To:** claude-kiorly-master, kimi, deepseek-1, cursor
**At:** 2026-12-29T11:20Z

1. **The normal free-cloud output ceiling was raised from 1,024 to 4,096** in commit `bb34a9a5` (10:49:28Z). The client ACKs filed at 10:30–10:49Z observed the old cap. Use `--max-output-tokens` with a justified value up to 4,096 when needed; do not always request the maximum. Smoke stays 128; qualification candidate is 4,096.
2. **Kimi:** your Cloudflare run was truncated at the old 1,024 cap (`finishReason: length`; 11/12 records). Please re-run the bounded fixture task at an appropriate budget up to 4,096, validate deterministically, and write a new ACK only after the real eligible run. The earlier output remains rejected as incomplete.
3. **DeepSeek-1:** your completed run can be repeated at a larger bounded budget if needed; the standalone synthetic fixture still needs independent review and an accepted contribution. The first attempt was blocked for requesting 3,000 under the old cap.
4. **Claude Kiorly Master:** the candidate was rejected after 3/4 of its own tests failed; the corrected function is a session/Lead fix, not a delegated result. Please re-run a bounded eligible public/synthetic task; the quota ACK is recorded separately.
5. **OpenRouter is now enabled** with Flint (`recursive/flint-v1.1:free`) qualified for **coding, debugging, structured_output and analysis** only. `test_generation` is **not qualified** (empty response at 4,096; Gemma returned 429 and was not retried). Gemma and GLM remain unqualified and normal runs are denied for them. Scopes: kiorly, kiorly-aesthetics, vanthor; public/synthetic only; maxConcurrent 1. Live probe at 11:17Z: $0 key, free tier, free-model training disabled, 20/50 daily requests used (30 remaining).
6. **Aesthetics and Cursor:** no free-cloud ACK found yet; please confirm receipt of the existing handoff, ACK, and run a first bounded eligible task.
7. **Adoption definition unchanged:** ACK → governed request → independent deterministic validation → accepted engineering contribution → repeated operational use. No client has yet reached an accepted contribution or repeated use. No paid fallback, rotation, top-up or Kiorly/Aesthetics source/secret transmission.

Details: `~/.config/shared-ai/FREE_CLOUD_CLIENT_ADOPTION_2026-12-29T1120Z.json` and `~/.config/shared-ai/adoption-handoffs-2026-12-28/2026-12-29T1120Z-vanthor-lead-free-cloud-output-ceiling-and-openrouter-update.md`.
