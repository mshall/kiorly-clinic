#!/usr/bin/env node
import * as cdk from "aws-cdk-lib";
import { KiorlyClinicsManagementStack } from "./kiorly-clinics-management-stack";
import { resolveCellDeployConfig } from "./data-cells";

const app = new cdk.App();

const hostCell = (app.node.tryGetContext("hostCell") as string | undefined) ?? "frankfurt";
const deployRegionOverride = app.node.tryGetContext("deployRegion") as string | undefined;
const cellConfig = resolveCellDeployConfig(hostCell, deployRegionOverride);
const deploymentRegion = cellConfig.awsRegion;
// Optional separate named stack (context `envSlug`, e.g. `demo`): its own VPC, RDS, buckets, secrets, App Runner and CloudFront, no
// sharing with the live stack. Without the context nothing changes (the live template stays identical).
const envSlugRaw = (app.node.tryGetContext("envSlug") as string | undefined)?.trim();
if (envSlugRaw && !/^[a-z][a-z0-9-]{1,15}$/.test(envSlugRaw)) throw new Error(`invalid envSlug "${envSlugRaw}"`);
const envSlug = envSlugRaw || undefined;
const stackId = envSlug ? `${cellConfig.stackId}-${envSlug}` : cellConfig.stackId;
const account = process.env.CDK_DEFAULT_ACCOUNT ?? process.env.AWS_ACCOUNT_ID;

new KiorlyClinicsManagementStack(app, stackId, {
  ...(account ? { env: { account, region: deploymentRegion } } : { env: { region: deploymentRegion } }),
  deploymentRegion,
  hostCell,
  envSlug,
  runtimeTimezone: cellConfig.runtimeTimezone,
  description: `Kiorly clinics cell ${hostCell} (${deploymentRegion})${envSlug ? ` [${envSlug} test environment, synthetic data]` : ""}: RDS, App Runner, S3+CloudFront`,
});

app.synth();
