#!/usr/bin/env node
/**
 * GitHub Actions: after a failed AWS deploy, run Cursor (cloud by default) to analyze
 * diagnostics and open a PR with fixes. Requires CURSOR_API_KEY and GITHUB_TOKEN with
 * contents:write + pull-requests:write (see workflow job permissions).
 *
 * Uses Agent.create + send + wait (not Agent.prompt) so SIGTERM/SIGINT from "Cancel workflow"
 * can call run.cancel() and dispose the SDK client; avoids needing a second force-cancel.
 * @see https://cursor.com/docs/sdk/typescript
 */
import fs from "node:fs";
import { classifyDeployFailure } from "./deploy-failure-class.mjs";

const logPath = process.env.DIAGNOSTICS_LOG || "diagnostics.log";
let diagnostics = "(missing diagnostics.log — artifact or collect step may have failed)";
try {
  diagnostics = fs.readFileSync(logPath, "utf8");
} catch {
  /* keep default */
}

function appendSummary(md) {
  const p = process.env.GITHUB_STEP_SUMMARY;
  if (p) fs.appendFileSync(p, `${md}\n`);
}

const failureClass = classifyDeployFailure(diagnostics);
if (failureClass.skipAutoFix) {
  const body = `## Cursor SDK deploy post-mortem

_Skipped auto-fix PR._ ${failureClass.reason}

The launch guard stayed fail-closed. Clinic live-pilot deploys stay refused until G01–G20 are a current PASS and the founder approves this exact candidate.
`;
  console.log(`::notice::${failureClass.reason}`);
  console.log(body);
  appendSummary(body);
  process.exit(0);
}

const apiKey = process.env.CURSOR_API_KEY?.trim();
if (!apiKey) {
  console.log("::notice::CURSOR_API_KEY not set — skipping Cursor SDK post-mortem.");
  process.exit(0);
}

const { Agent } = await import("@cursor/sdk");

/** Prefer fine-grained/classic PAT in secret CURSOR_CLOUD_GITHUB_TOKEN if org blocks `github.token` pushes. */
const ghToken = (process.env.CURSOR_CLOUD_GITHUB_TOKEN || process.env.GITHUB_TOKEN || "").trim();
const useLocal = process.env.CURSOR_SDK_RUNTIME === "local";

if (!useLocal && !ghToken) {
  console.log("::notice::No GitHub token — skipping cloud agent (set job permissions + GITHUB_TOKEN or CURSOR_CLOUD_GITHUB_TOKEN, or CURSOR_SDK_RUNTIME=local).");
  process.exit(0);
}

function repoCloneUrl() {
  const explicit = process.env.CURSOR_CLOUD_REPO_URL?.trim();
  if (explicit) return explicit;
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo) {
    throw new Error("GITHUB_REPOSITORY is required for cloud agent (e.g. owner/repo)");
  }
  return `https://github.com/${repo}.git`;
}

function startingRef() {
  return (
    process.env.GITHUB_REF_NAME?.trim() ||
    process.env.GITHUB_HEAD_REF?.trim() ||
    "main"
  );
}

const prompt = `The GitHub Action "Deploy to AWS" (CDK) just failed. Diagnose from the evidence below; do **not** assume App Runner NotStabilized.

The bundle is the **authoritative** evidence (you do **not** have live AWS API access from this agent). It includes, when available:
- **LAUNCH GUARD LOG** and **FAILED GITHUB JOB LOG** (appended last so the tail keeps them),
- **App Runner describe-service** + **list-operations** JSON (status / failures),
- **CloudWatch** for \`/aws/apprunner/...\` (**aws logs tail**, plus expanded groups matching the service id),
- Lambda + RDS log prefixes,
- **FULL DEPLOY JOB LOG** (bash -x + CDK \`--verbose\` / Docker build + cdk deploy).

--- DIAGNOSTICS ---
${diagnostics.length > 220_000 ? diagnostics.slice(-220_000) : diagnostics}
--- END DIAGNOSTICS ---
(Note: when the bundle is large, the **tail** is included so post-deploy smoke / CDK / launch-guard errors are not truncated away.)

**You must:** (1) read the **LAUNCH GUARD LOG** and deploy-job tail first; (2) locate **application stderr** / Nest / Node stack traces and lines prefixed \`[boot]\` only if CDK/App Runner actually ran; (3) quote the **smallest verbatim snippets** that prove the root cause; (4) **implement** the minimal repo fix (Dockerfile, \`apps/api/docker-entrypoint.mjs\`, \`apps/api/src\`, \`infra/src\`, health/migrate/env, or deploy diagnostics).

**Hard limits:**
- Never weaken, skip, or bypass \`launch-gates/launch-guard.mjs\`, G01–G20, or \`clinic-live-pilot\` gating.
- If the log contains \`LAUNCH BLOCK: REFUSED\`, do **not** open a code-fix PR. The stack staying UPDATE_COMPLETE and App Runner RUNNING is expected.
- If \`deploy-full.log\` is missing, CDK did not run; stale App Runner JSON is not the failure.

**Requirements:**
- Commit with a message like \`fix(aws): address App Runner failure from CI diagnostics\`.
- In the PR body, lead with **Root cause (from logs):** citing the quoted lines.
- If application logs are empty (service torn down too fast), say so and rely on **FULL DEPLOY JOB LOG** + describe-service / operations JSON.

A pull request will be created automatically when you finish (\`autoCreatePR\`).`;

const agentOptionsBase = { apiKey, model: { id: "composer-2" } };

/** @type {import("@cursor/sdk").AgentOptions} */
const createOptions = useLocal
  ? { ...agentOptionsBase, local: { cwd: process.cwd(), settingSources: [] } }
  : {
      ...agentOptionsBase,
      cloud: {
        repos: [{ url: repoCloneUrl(), startingRef: startingRef() }],
        autoCreatePR: true,
        skipReviewerRequest: true,
        envVars: {
          GITHUB_TOKEN: ghToken,
          GH_TOKEN: ghToken,
        },
      },
    };

let shuttingDown = false;
/** @type {import("@cursor/sdk").Run | undefined} */
let activeRun;
/** @type {import("@cursor/sdk").SDKAgent | undefined} */
let sdkAgent;

async function disposeSdk() {
  if (!sdkAgent) return;
  const a = sdkAgent;
  sdkAgent = undefined;
  await a[Symbol.asyncDispose]().catch(() => {});
}

async function onWorkflowCancel(sig) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.error(`::notice::${sig} — cancelling Cursor run (workflow cancel).`);
  try {
    if (activeRun?.supports("cancel")) {
      await activeRun.cancel();
    }
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    console.error(`::warning::run.cancel failed: ${m}`);
  }
  await disposeSdk();
  process.exit(sig === "SIGINT" ? 130 : 143);
}

process.once("SIGTERM", () => {
  void onWorkflowCancel("SIGTERM");
});
process.once("SIGINT", () => {
  void onWorkflowCancel("SIGINT");
});

try {
  if (!useLocal) {
    console.log(`::notice::Cursor cloud agent: repo=${repoCloneUrl()} ref=${startingRef()} autoCreatePR=true`);
  }

  sdkAgent = await Agent.create(createOptions);
  try {
    activeRun = await sdkAgent.send(prompt);
    const result = await activeRun.wait();

    const prHint =
      result.git?.branches?.map((b) => b.prUrl).filter(Boolean)[0] ||
      result.result?.match(/https:\/\/github\.com\/[^)\s]+\/pull\/\d+/)?.[0] ||
      "_check Cursor dashboard / repo Pull requests_";

    const body = `## Cursor SDK deploy post-mortem

**Run status:** \`${result.status}\`
**PR / link:** ${prHint}

${result.result ?? "_no assistant text in result.result_"}
`;
    console.log(body);
    appendSummary(body);

    if (result.status !== "finished") {
      console.log(`::warning::Cursor run ended with status=${result.status}`);
    }
  } finally {
    if (!shuttingDown) {
      await disposeSdk();
    }
  }
} catch (e) {
  const msg = e instanceof Error ? e.message : String(e);
  console.log(`::warning::Cursor SDK error (non-fatal): ${msg}`);
  appendSummary(`## Cursor SDK deploy post-mortem\n\n_Skipped or error:_ ${msg}\n`);
  if (!shuttingDown) {
    await disposeSdk();
  }
}

if (!shuttingDown) {
  process.exit(0);
}
