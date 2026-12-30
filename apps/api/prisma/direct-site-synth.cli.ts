/**
 * Q-440 G5: runs one action of the TEST-only DIRECT_SITE issuer and prints exactly one result line (body: runDirectSiteSynthCli in ./direct-site-synth.seed).
 * Env: DIRECT_SITE_SYNTH_ACTION=ensure|verify-pre|verify-post|retire|describe|issue, DIRECT_SITE_SYNTH_BASE_URL (verify, optional for describe),
 * DIRECT_SITE_SYNTH_SECRET_HASH (issue only: a bcrypt cost-12 hash, from the environment, never argv), DIRECT_SITE_SYNTH_RUN_ID (correlation).
 * Exit: 0 done (verify passed), 2 verify ran and an expectation failed, 3 refused (environment, host or allowlist), 1 failed.
 */
import { createPrismaClient } from "../src/prisma/create-prisma-client";
import { formatResultLine, runDirectSiteSynthCli } from "./direct-site-synth.seed";

runDirectSiteSynthCli(process.env, (line) => process.stdout.write(line), createPrismaClient).then(
  (code) => process.exit(code),
  () => {
    process.stdout.write(`${formatResultLine({ action: "unknown", ok: false, code: "FAILED" })}\n`);
    process.exit(1);
  },
);
