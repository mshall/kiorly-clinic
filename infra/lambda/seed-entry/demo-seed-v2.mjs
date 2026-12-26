// Lambda entry shim (W613 F1): `demo-seed-v2.handler` exists ONLY in images that carry the strict demo-seed handler (non-production only).
export { handler } from "./infra/lambda/demo-seed/run.mjs";
