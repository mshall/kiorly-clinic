// Lambda entry shim (W613 F1): `seed-v2.handler` exists ONLY in images that carry the strict db-seed handler.
// The infrastructure points the function at this name, so an older image (which has no such file) fails to load instead of running its default migrate + full seed.
export { handler } from "./infra/lambda/db-seed/run.mjs";
