/**
 * G-P1-01 / G-P1-03: the Clinic pins ONE @kiorly/contracts version (vendored tarball) and its event-schema copies are byte-identical to it.
 *  - apps/api/package.json pins vendor/kiorly-contracts-<v>.tgz, the installed package is <v>, openapi/events/CONTRACTS_VERSION is <v>;
 *  - `node scripts/sync-contract-events.mjs --check` passes (no copy drifted);
 *  - when the contracts repo is checked out next to this one, the pin lags its version by at most one minor;
 *  - every event type the Clinic puts on its outbox for Kiorex is registered in the pinned index (no unregistered wire name);
 *  - the telehealth payload builders produce exactly what the 1.29.0 schemas accept.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import { OUTBOX_EVENT, OUTBOX_EVENT_V23 } from "./messaging/outbox-event-types";
import { TELEHEALTH_EVENT, telehealthCreatedData, telehealthEndedData, telehealthMissedData, telehealthStartedData } from "./telehealth/telehealth-events";

const api = join(__dirname, "..");
const req = createRequire(join(api, "package.json"));
const contractsDir = dirname(req.resolve("@kiorly/contracts/package.json"));
const installed = JSON.parse(readFileSync(join(contractsDir, "package.json"), "utf8")).version as string;
const index = JSON.parse(readFileSync(join(contractsDir, "events", "index.json"), "utf8")) as { events: { type: string; aliases?: string[] }[] };
const minor = (v: string) => Number(v.split(".")[1]);

describe("contracts pin (G-P1-01)", () => {
  it("one version: package.json pin = installed package = CONTRACTS_VERSION stamp", () => {
    const pin = JSON.parse(readFileSync(join(api, "package.json"), "utf8")).dependencies["@kiorly/contracts"] as string;
    assert.equal(pin, `file:../../vendor/kiorly-contracts-${installed}.tgz`);
    assert.ok(existsSync(join(api, "../../vendor", `kiorly-contracts-${installed}.tgz`)));
    assert.equal(readFileSync(join(api, "openapi/events/CONTRACTS_VERSION"), "utf8").trim(), installed);
  });

  it("the event-schema copies are byte-identical to the pinned package (sync --check)", () => {
    execFileSync(process.execPath, [join(api, "scripts/sync-contract-events.mjs"), "--check"], { cwd: api, stdio: "pipe" });
  });

  it("lags the contracts repo by at most one minor when it is checked out alongside", () => {
    const candidates = [process.env.KIOREX_CONTRACTS_DIR, join(api, "../../../kiorex-v2/kiorex-contracts"), join(api, "../../../kiorex-contracts")].filter(Boolean) as string[];
    const sibling = candidates.find((c) => existsSync(join(c, "package.json")));
    if (!sibling) return; // CI: the pinned tarball is the guard
    const upstream = JSON.parse(readFileSync(join(sibling, "package.json"), "utf8")).version as string;
    assert.ok(minor(upstream) - minor(installed) <= 1, `pinned ${installed} lags ${upstream} by more than one minor: vendor a new tarball and run scripts/sync-contract-events.mjs`);
  });
});

describe("Clinic outbox wire names are registered (G-P1-03)", () => {
  const registered = new Set(index.events.flatMap((e) => [e.type, ...(e.aliases ?? [])]));
  it("every OUTBOX_EVENT, OUTBOX_EVENT_V23 and telehealth type is in the pinned index", () => {
    const missing = [...Object.values(OUTBOX_EVENT), ...Object.values(OUTBOX_EVENT_V23), ...Object.values(TELEHEALTH_EVENT)].filter((t) => !registered.has(t));
    assert.deepEqual(missing, []);
  });

  it("telehealth builders validate against the 1.29.0 schemas", () => {
    process.env.TELEHEALTH_LINK_SECRET ??= "test-only-telehealth-link-secret-0123456789"; // synthetic, test process only
    const dir = join(api, "openapi/events");
    const load = (n: string) => JSON.parse(readFileSync(join(dir, `${n}.schema.json`), "utf8"));
    const ajv = new Ajv2020({ strict: false, allErrors: true });
    addFormats(ajv);
    ajv.addSchema(load("envelope"));
    const s = { id: "ths_1", patientId: "p1", linkVersion: 1, status: "SCHEDULED", mode: "VIDEO" };
    const a = { id: "apt_1", clinicId: "c1", startsAt: new Date("2027-03-04T10:00:00Z"), endsAt: new Date("2027-03-04T10:30:00Z"), externalReference: "kx_bk_1" };
    const t = new Date("2027-03-04T10:05:00Z");
    const cases: [string, Record<string, unknown>][] = [
      [TELEHEALTH_EVENT.CREATED, telehealthCreatedData(s, a)],
      [TELEHEALTH_EVENT.STARTED, telehealthStartedData({ ...s, status: "ACTIVE" }, a, t)],
      [TELEHEALTH_EVENT.ENDED, telehealthEndedData({ ...s, status: "ENDED" }, a, { endedAt: t, endReason: "DISCONNECTED", attended: false })],
      [TELEHEALTH_EVENT.MISSED, telehealthMissedData({ ...s, status: "MISSED" }, a, { missedAt: t, absentParty: "CLINICIAN" })],
    ];
    for (const [type, data] of cases) {
      const v = ajv.compile(load(type));
      const env = { eventId: "e1", type, aggregateType: "TelehealthSession", aggregateId: "ths_1", target: "KIOREX", occurredAt: t.toISOString(), data: { ...data, aggregateType: "TelehealthSession", aggregateId: "ths_1" } };
      assert.ok(v(env), `${type}: ${JSON.stringify(v.errors)}`);
      assert.ok(!("patientId" in data), "no patient id in a telehealth event");
    }
  });
});
