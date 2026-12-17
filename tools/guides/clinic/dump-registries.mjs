#!/usr/bin/env node
/** Dumps the flag registry, plan matrix, nav presets and endpoint-entitlement policy straight from the API source (Node type stripping). */
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const outDir = path.join(root, "Docs/guides/clinic/inventory");
mkdirSync(outDir, { recursive: true });
const imp = (p) => import(pathToFileURL(path.join(root, "apps/api/src", p)).href);
const flags = await imp("feature-flags/feature-flag-keys.ts");
const plans = await imp("entitlements/plans-matrix.ts");
writeFileSync(path.join(outDir, "flags.json"), JSON.stringify(flags.CLINIC_FLAG_DEFINITIONS.map((f) => ({ key: f.key, product: f.product, class: f.class, scopes: f.scopes, launchLocked: f.launchLocked, gate: f.gate, edition: f.edition, orgScope: f.orgScope, dependsOn: f.dependsOn, whenOffEn: f.whenOffEn })), null, 1));
writeFileSync(path.join(outDir, "plans.json"), JSON.stringify({ navTabEntitlement: plans.NAV_TAB_ENTITLEMENT, navPresets: plans.PLAN_NAV_TAB_PRESETS, minPlan: plans.ENTITLEMENT_MIN_PLAN, matrix: plans.PLAN_MATRIX, controllerPolicies: plans.CONTROLLER_ENTITLEMENT_POLICIES }, null, 1));
console.log("flags", flags.CLINIC_FLAG_DEFINITIONS.length, "plans", Object.keys(plans.PLAN_MATRIX));
