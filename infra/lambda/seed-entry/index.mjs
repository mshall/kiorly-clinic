// Lambda entry shim (W597): `index.handler` is the strict db-seed handler. The real code lives in infra/lambda/db-seed (mirrored into the image).
export { handler } from "./infra/lambda/db-seed/run.mjs";
