/**
 * Business-only profile static check (founder directive V20.2 s09, W163). FIXTURE_TESTED, no database, no network.
 * The real profile files must pass; a committed negative fixture and one mutation per rule must FAIL, so the gate cannot go vacuous.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, it } from "node:test";

const REPO = path.resolve(__dirname, "../../../..");
type Finding = { rule: string; file: string; detail: string };
type Checker = { checkProfile: (root: string) => Finding[] };
const load = async (): Promise<Checker> => (await import(pathToFileURL(path.join(REPO, "scripts/business-only/profile-check.mjs")).href)) as Checker;

const FILES = [
  "infra/business-only/profile.json",
  "infra/business-only/env.business-only.example",
  "infra/business-only/docker-compose.business-only.yml",
  "infra/config/kx-test.business-only.json",
  "apps/api/package.json",
];
function tree(mutate: (rel: string, text: string) => string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bo-"));
  for (const rel of FILES) {
    const out = path.join(dir, rel);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, mutate(rel, fs.readFileSync(path.join(REPO, rel), "utf8")));
  }
  return dir;
}
const rules = (fs: Finding[]) => new Set(fs.map((f) => f.rule));

describe("Business-only profile: static no-Marketplace check", () => {
  it("the real profile, env, compose, deploy manifest and package list have zero findings", async () => {
    const { checkProfile } = await load();
    assert.deepEqual(checkProfile(REPO), []);
  });

  it("the profile names the minimum services and none is a Marketplace service", () => {
    const p = JSON.parse(fs.readFileSync(path.join(REPO, "infra/business-only/profile.json"), "utf8")) as { services: { id: string }[] };
    const ids = p.services.map((s) => s.id);
    for (const need of ["clinic-api", "clinic-web", "passport", "identity", "pay", "provider-services", "provider-sites", "postgres"]) assert.ok(ids.includes(need), need);
    assert.ok(!ids.some((i) => /marketplace|platform-api|platform-jobs/.test(i)));
  });

  it("NEGATIVE FIXTURE: the committed leak fixture fails with every expected rule", async () => {
    const { checkProfile } = await load();
    const dir = path.join(REPO, "scripts/business-only/fixtures/negative/marketplace-leak");
    const expect = JSON.parse(fs.readFileSync(path.join(dir, "expect.json"), "utf8")) as { rules: string[] };
    const got = rules(checkProfile(dir));
    for (const r of expect.rules) assert.ok(got.has(r), `fixture must trigger ${r}; got ${[...got].join(",")}`);
  });

  const cases: [string, string, (rel: string, t: string) => string][] = [
    ["marketplace-host", "a Marketplace API host in the env file", (rel, t) => (rel.endsWith(".example") ? `${t}\nKIORLY_IDENTITY_URL_X=https://api.test.kiorly.com/api/v1\n` : t)],
    ["marketplace-env-key", "the outbox webhook key in the env file", (rel, t) => (rel.endsWith(".example") ? `${t}\nKIORLY_OUTBOX_WEBHOOK_URL=\n` : t)],
    ["marketplace-database", "a Marketplace database in a compose connection string", (rel, t) => (rel.endsWith(".yml") ? t.replace("/kiorly_provider", "/kiorly_marketplace") : t)],
    ["marketplace-db-role", "a Marketplace database role", (rel, t) => (rel.endsWith(".yml") ? t.replace("provider_app:", "marketplace_app:") : t)],
    ["marketplace-service-id", "a platform-api service in compose", (rel, t) => (rel.endsWith(".yml") ? t.replace("  edge:\n", "  platform-api:\n    profiles: [business-only]\n    image: x/api:1\n  edge:\n") : t)],
    ["marketplace-image", "a platform image", (rel, t) => (rel.endsWith(".yml") ? t.replace("caddy:2-alpine", "registry/platform:1") : t)],
    ["marketplace-alias", "a Marketplace network alias", (rel, t) => (rel.endsWith(".yml") ? t.replace("  clinic-web:\n    profiles: [business-only]\n    image: ${KX_REGISTRY:?}/clinic-web:${CLINIC_WEB_TAG:?}\n    networks: [business]", "  clinic-web:\n    profiles: [business-only]\n    image: ${KX_REGISTRY:?}/clinic-web:${CLINIC_WEB_TAG:?}\n    networks:\n      business:\n        aliases: [marketplace]") : t)],
    ["network-not-internal", "a non-internal network", (rel, t) => (rel.endsWith(".yml") ? t.replace("internal: true", "internal: false") : t)],
    ["marketplace-queue", "a Marketplace queue", (rel, t) => (rel.endsWith(".example") ? `${t}\nOUTBOX_QUEUE=marketplace-outbox\n` : t)],
    ["marketplace-package", "the full platform package", (rel, t) => (rel === "apps/api/package.json" ? t.replace('"dependencies": {', '"dependencies": {\n    "@kiorly/platform": "*",') : t)],
    ["marketplace-env-key", "a Marketplace secret reference in the deploy manifest", (rel, t) => (rel.endsWith("kx-test.business-only.json") ? t.replace('"secrets": {', '"secrets": {\n    "KIORLY_MARKETPLACE_CLIENT_KEY": { "secretName": "/kx/test/clinic", "key": "K" },') : t)],
    ["marketplace-host", "a Marketplace origin in the deploy manifest CORS list", (rel, t) => (rel.endsWith("kx-test.business-only.json") ? t.replace("https://clinics.test.kiorly.com,", "https://app.test.kiorly.com,https://clinics.test.kiorly.com,") : t)],
    ["profile-env-missing", "the profile switch removed from the env file", (rel, t) => (rel.endsWith(".example") ? t.replace("KIORLY_DEPLOYMENT_PROFILE=business-only", "") : t)],
    ["service-not-in-profile", "an extra service not in the profile", (rel, t) => (rel.endsWith(".yml") ? t.replace("  edge:\n", "  extra:\n    profiles: [business-only]\n    image: x/y:1\n  edge:\n") : t)],
    ["minimum-service-missing", "a required service removed from the profile", (rel, t) => (rel.endsWith("profile.json") ? t.replace('"id": "provider-sites"', '"id": "provider-sitez"') : t)],
  ];
  for (const [rule, what, mut] of cases) {
    it(`NEGATIVE: ${what} fails with ${rule}`, async () => {
      const { checkProfile } = await load();
      const got = rules(checkProfile(tree(mut)));
      assert.ok(got.has(rule), `expected ${rule}; got ${[...got].join(",") || "nothing"}`);
    });
  }

  it("NEGATIVE: the unchanged TEST manifest (with Marketplace values) is rejected as a Business-only manifest", async () => {
    const { checkProfile } = await load();
    const got = rules(checkProfile(tree((rel, t) => (rel.endsWith("kx-test.business-only.json") ? fs.readFileSync(path.join(REPO, "infra/config/kx-test.json"), "utf8").replace('"environment"', '"profile": "business-only", "environment"') : t))));
    for (const r of ["marketplace-env-key", "marketplace-host"]) assert.ok(got.has(r), r);
  });
});
