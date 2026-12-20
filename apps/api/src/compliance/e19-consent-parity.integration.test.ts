/**
 * E19 Consent parity (Phase 0 engine integration): pins the Clinic's CURRENT consent decisions against the E19 engine contract
 * (`@kiorly/engines` consent, the shared package itself since 2 Dec 2026; previously a vendored copy whose SHA-256 was pinned
 * below and compared with the sibling checkout when present). The live consent code is NOT replaced or changed.
 *
 * How: each scenario is a sequence of grant / revoke steps for one patient and one scope or purpose. The same sequence is applied to
 *   (a) the live Clinic path on real Postgres (RecordShareService for record-share scopes incl. RADIOLOGY_REFERRALS and the eRx / Rx hand-off
 *       scope PRESCRIPTIONS; ConsentPolicyService for AI, data, marketplace and marketing purposes), and
 *   (b) the engine `ConsentLedger` (grantee = the Kiorly platform, purpose = the scope).
 * and the decisions must agree. Known divergences are asserted separately, with the Clinic's actual behaviour, so a change in either
 * direction fails a test and has to be decided on purpose:
 *   D1 hasActiveConsent ignores the tenant argument (consentTokenFor, the decision actually used to mint hand-off tokens, does check it);
 *   D2 Clinic consents never expire (the engine supports expiresAt);
 *   D3 re-granting overwrites the same row (the engine keeps an append-only ledger; the Clinic keeps history only in AuditLog metadata);
 *   D4 DATA_PROCESSING also accepts a legacy PatientDataProtectionConsent row of any content.
 *   D5 SHARE_WITH_OTHER_CLINICS is default-deny (D-47): no wired share flow, grant refused, no token; the generic engine has no scope policy and would allow it.
 *      Parity (grant/revoke/re-grant, purpose-binding, tenant-binding) is asserted for the WIRED scopes only.
 * "eRx consent": the Clinic has no separate eRx consent; the eRx / Rx hand-off to a pharmacy requires an active PRESCRIPTIONS record-share
 * grant (token `rsc_...`, error RX_HANDOFF_NO_CONSENT). This suite pins that, and says nothing about the legal validity of eRx.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { RecordShareScope } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { RecordShareService } from "../marketplace/record-share.service";
import { WIRED_RECORD_SHARE_SCOPES } from "../marketplace/record-share.scopes";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { CONSENT_PURPOSE_AI, CONSENT_PURPOSE_DATA, CONSENT_PURPOSE_MARKETPLACE, CONSENT_PURPOSE_MESSAGING_MARKETING } from "./consent-policy.constants";
import { ConsentPolicyService } from "./consent-policy.service";
import { consent as consentEngine } from "@kiorly/engines";
const { ConsentLedger } = consentEngine;

// retired: const CONTRACT_SHA256 = "f699b550d7810c468698db3092ab48111b30baa3a63a39906d05acf1b9d7fc80";
const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const shares = new RecordShareService(p);
const policy = new ConsentPolicyService(p, new AuditService(p));

type Step = "grant" | "revoke";
const SCENARIOS: { name: string; steps: Step[]; allowed: boolean }[] = [
  { name: "absent consent denies", steps: [], allowed: false },
  { name: "grant allows", steps: ["grant"], allowed: true },
  { name: "revoke after grant denies at once", steps: ["grant", "revoke"], allowed: false },
  { name: "re-grant after revoke allows again", steps: ["grant", "revoke", "grant"], allowed: true },
  { name: "revoke without a grant denies", steps: ["revoke"], allowed: false },
  { name: "repeated revoke stays denied", steps: ["grant", "revoke", "revoke"], allowed: false },
  { name: "repeated grant stays allowed", steps: ["grant", "grant"], allowed: true },
];

describe("E19 consent parity: Clinic decisions vs the engine contract", () => {
  const stamp = Date.now();
  const tenants: { id: string; patients: string[] }[] = [];
  let clock = 1_800_000_000_000;
  const tick = () => (clock += 1000);
  const patient = async (t: number, n: string) => {
    const id = (await prisma.patient.create({ data: { tenantId: tenants[t]!.id, mrn: `E19-${t}-${n}-${stamp}`, firstNameEn: "Consent", lastNameEn: n, gender: "UNKNOWN", phone: `+2010555${String(stamp).slice(-5)}${t}${n.length}`.slice(0, 14) } })).id;
    tenants[t]!.patients.push(id);
    return id;
  };

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    for (const tag of ["A", "B"]) tenants.push({ id: (await prisma.tenant.create({ data: { name: `E19 ${tag} ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id, patients: [] });
  });
  after(async () => {
    for (const t of tenants) { await prisma.auditLog.deleteMany({ where: { tenantId: t.id } }).catch(() => undefined); await prisma.tenant.delete({ where: { id: t.id } }).catch(() => undefined); }
    await prisma.$disconnect();
  });

  it("runs against the shared @kiorly/engines package itself (the vendored copy and its hash pin were retired: no repeated engine code)", () => {
    assert.match(require("@kiorly/engines/package.json").version, /^(0\.(9|[1-9][0-9])|[1-9][0-9]*)\./);
  });

  for (const scope of WIRED_RECORD_SHARE_SCOPES) {
    describe(`record-share scope ${scope}${scope === RecordShareScope.PRESCRIPTIONS ? " (also the eRx / Rx hand-off consent)" : scope === RecordShareScope.RADIOLOGY_REFERRALS ? " (radiology referral hand-off)" : ""}`, () => {
      for (const sc of SCENARIOS) {
        it(`${sc.name}: Clinic token decision = engine decision = ${sc.allowed ? "ALLOW" : "DENY"}`, async () => {
          const t = tenants[0]!; const pid = await patient(0, `${scope.slice(0, 4)}${tenants[0]!.patients.length}`);
          const ledger = new ConsentLedger(); let gid = 0; let live: string | null = null;
          for (const step of sc.steps) {
            await shares.upsertConsents(t.id, pid, [{ scope, granted: step === "grant" }], "CLINIC");
            if (step === "grant") { ledger.grant({ id: `g${++gid}`, tenantId: t.id, patientId: pid, granteeId: "kiorly", purpose: scope, scopes: [scope], grantedAt: tick() }); live = `g${gid}`; }
            else if (live) { ledger.revoke(live, tick(), "patient"); live = null; }
          }
          const engine = ledger.check({ tenantId: t.id, patientId: pid, granteeId: "kiorly", purpose: scope, scope, now: tick() }).allowed;
          const token = await shares.consentTokenFor(t.id, pid, scope);
          assert.equal(Boolean(token), sc.allowed, "Clinic decision");
          assert.equal(engine, sc.allowed, "engine decision");
          assert.equal(await shares.hasActiveConsent(t.id, pid, scope), sc.allowed, "hasActiveConsent agrees for the same tenant");
          if (token) assert.match(token, /^rsc_[A-Za-z0-9_-]{32}$/);
        });
      }
      it("is purpose-bound: a grant for this scope does not allow any other scope (engine: purpose and scope must match)", async () => {
        const t = tenants[0]!; const pid = await patient(0, `iso${scope.slice(0, 3)}${t.patients.length}`);
        await shares.upsertConsents(t.id, pid, [{ scope, granted: true }], "CLINIC");
        const ledger = new ConsentLedger(); ledger.grant({ id: "g", tenantId: t.id, patientId: pid, granteeId: "kiorly", purpose: scope, scopes: [scope], grantedAt: tick() });
        for (const other of WIRED_RECORD_SHARE_SCOPES) {
          const want = other === scope;
          assert.equal(Boolean(await shares.consentTokenFor(t.id, pid, other)), want, `Clinic ${scope} -> ${other}`);
          assert.equal(ledger.check({ tenantId: t.id, patientId: pid, granteeId: "kiorly", purpose: other, scope: other, now: tick() }).allowed, want, `engine ${scope} -> ${other}`);
        }
      });
      it("is tenant- and patient-bound for the token decision: another organisation or another patient gets no token (engine: denies)", async () => {
        const t = tenants[0]!; const o = tenants[1]!; const pid = await patient(0, `tb${scope.slice(0, 3)}${t.patients.length}`); const other = await patient(0, `ob${scope.slice(0, 3)}${t.patients.length}`);
        await shares.upsertConsents(t.id, pid, [{ scope, granted: true }], "CLINIC");
        const ledger = new ConsentLedger(); ledger.grant({ id: "g", tenantId: t.id, patientId: pid, granteeId: "kiorly", purpose: scope, scopes: [scope], grantedAt: tick() });
        assert.equal(await shares.consentTokenFor(o.id, pid, scope), null);
        assert.equal(ledger.check({ tenantId: o.id, patientId: pid, granteeId: "kiorly", purpose: scope, scope, now: tick() }).allowed, false);
        assert.equal(await shares.consentTokenFor(t.id, other, scope), null);
        assert.equal(ledger.check({ tenantId: t.id, patientId: other, granteeId: "kiorly", purpose: scope, scope, now: tick() }).allowed, false);
      });
    });
  }

  it("the hand-off token changes when the patient re-consents and cannot be minted after revocation", async () => {
    const t = tenants[0]!; const pid = await patient(0, `tok${t.patients.length}`);
    await shares.upsertConsents(t.id, pid, [{ scope: RecordShareScope.RADIOLOGY_REFERRALS, granted: true }], "CLINIC");
    const t1 = await shares.consentTokenFor(t.id, pid, RecordShareScope.RADIOLOGY_REFERRALS);
    await new Promise((r) => setTimeout(r, 5));
    await shares.upsertConsents(t.id, pid, [{ scope: RecordShareScope.RADIOLOGY_REFERRALS, granted: false }], "CLINIC");
    assert.equal(await shares.consentTokenFor(t.id, pid, RecordShareScope.RADIOLOGY_REFERRALS), null);
    await shares.upsertConsents(t.id, pid, [{ scope: RecordShareScope.RADIOLOGY_REFERRALS, granted: true }], "CLINIC");
    const t2 = await shares.consentTokenFor(t.id, pid, RecordShareScope.RADIOLOGY_REFERRALS);
    assert.ok(t1 && t2 && t1 !== t2, "a new grant is a new token (engine: a new grant id)");
  });

  it("an unknown scope is refused rather than silently allowed", async () => {
    const t = tenants[0]!; const pid = await patient(0, `unk${t.patients.length}`);
    await assert.rejects(shares.upsertConsents(t.id, pid, [{ scope: "NOT_A_SCOPE", granted: true } as never], "CLINIC"), /Unknown record-share scope/);
  });

  describe("policy purposes (AI, data, marketplace, marketing) via ConsentPolicyService", () => {
    for (const purpose of [CONSENT_PURPOSE_AI, CONSENT_PURPOSE_MARKETPLACE, CONSENT_PURPOSE_DATA] as const) {
      for (const sc of SCENARIOS.filter((s) => s.steps.length)) {
        it(`${purpose}: ${sc.name}`, async () => {
          const t = tenants[0]!; const pid = await patient(0, `${purpose.slice(0, 3)}${t.patients.length}`);
          const ledger = new ConsentLedger(); let gid = 0; let live: string | null = null;
          for (const step of sc.steps) {
            await policy.capture(t.id, pid, purpose, { granted: step === "grant", source: "e19" });
            if (step === "grant") { ledger.grant({ id: `g${++gid}`, tenantId: t.id, patientId: pid, granteeId: "clinic", purpose, scopes: [purpose], grantedAt: tick() }); live = `g${gid}`; }
            else if (live) { ledger.revoke(live, tick(), "patient"); live = null; }
          }
          assert.equal(await policy.isGranted(t.id, pid, purpose), sc.allowed);
          assert.equal(ledger.check({ tenantId: t.id, patientId: pid, granteeId: "clinic", purpose, scope: purpose, now: tick() }).allowed, sc.allowed);
          if (sc.allowed) await policy.require(t.id, pid, purpose); else await assert.rejects(policy.require(t.id, pid, purpose), (e: { response?: { errorCode?: string } }) => /^PATIENT_CONSENT_/.test(e.response?.errorCode ?? ""));
        });
      }
      it(`${purpose}: absent consent denies and another organisation's request is denied (engine: deny)`, async () => {
        const t = tenants[0]!; const pid = await patient(0, `abs${purpose.slice(0, 3)}${t.patients.length}`);
        assert.equal(await policy.isGranted(t.id, pid, purpose), false);
        await policy.capture(t.id, pid, purpose, { granted: true, source: "e19" });
        assert.equal(await policy.isGranted(tenants[1]!.id, pid, purpose), false, "tenant-bound");
      });
    }
    it("marketing messaging: absent consent denies (opt-in), as the engine does", async () => {
      const t = tenants[0]!; const pid = await patient(0, `mkt${t.patients.length}`);
      assert.equal(await policy.isGranted(t.id, pid, CONSENT_PURPOSE_MESSAGING_MARKETING), false);
      assert.equal(new ConsentLedger().check({ tenantId: t.id, patientId: pid, granteeId: "clinic", purpose: CONSENT_PURPOSE_MESSAGING_MARKETING, scope: CONSENT_PURPOSE_MESSAGING_MARKETING, now: tick() }).allowed, false);
    });
  });

  describe("pinned divergences from the engine contract (decide on purpose before changing any)", () => {
    it("D1 hasActiveConsent ignores the tenant argument; consentTokenFor, which gates hand-offs, does not", async () => {
      const t = tenants[0]!; const o = tenants[1]!; const pid = await patient(0, `d1${t.patients.length}`);
      await shares.upsertConsents(t.id, pid, [{ scope: RecordShareScope.LAB_RESULTS, granted: true }], "CLINIC");
      assert.equal(await shares.hasActiveConsent(o.id, pid, RecordShareScope.LAB_RESULTS), true, "divergence: engine would deny a cross-tenant check");
      assert.equal(await shares.consentTokenFor(o.id, pid, RecordShareScope.LAB_RESULTS), null, "the gating decision is tenant-bound");
    });
    it("D2 a Clinic consent never expires (no expiresAt)", async () => {
      const t = tenants[0]!; const pid = await patient(0, `d2${t.patients.length}`);
      await shares.upsertConsents(t.id, pid, [{ scope: RecordShareScope.VISIT_SUMMARY, granted: true }], "CLINIC");
      await prisma.patientRecordShareConsent.update({ where: { patientId_scope: { patientId: pid, scope: RecordShareScope.VISIT_SUMMARY } }, data: { capturedAt: new Date("2020-01-01") } });
      assert.equal(Boolean(await shares.consentTokenFor(t.id, pid, RecordShareScope.VISIT_SUMMARY)), true, "still allowed years later; engine grants may carry expiresAt");
    });
    it("D3 re-granting reuses one row (revocation history is not kept in the consent table)", async () => {
      const t = tenants[0]!; const pid = await patient(0, `d3${t.patients.length}`);
      for (const granted of [true, false, true]) await shares.upsertConsents(t.id, pid, [{ scope: RecordShareScope.VISIT_SUMMARY, granted }], "CLINIC");
      assert.equal(await prisma.patientRecordShareConsent.count({ where: { patientId: pid, scope: RecordShareScope.VISIT_SUMMARY } }), 1);
      const audits = await prisma.auditLog.count({ where: { tenantId: t.id, resourceId: pid, action: "patient.record_share_consent" } });
      assert.equal(audits, 3, "history lives in AuditLog, one entry per change");
    });
    it("D4 DATA_PROCESSING accepts a legacy PatientDataProtectionConsent row", async () => {
      const t = tenants[0]!; const pid = await patient(0, `d4${t.patients.length}`);
      assert.equal(await policy.isGranted(t.id, pid, CONSENT_PURPOSE_DATA), false);
      await prisma.patientDataProtectionConsent.create({ data: { tenantId: t.id, patientId: pid } as never });
      assert.equal(await policy.isGranted(t.id, pid, CONSENT_PURPOSE_DATA), true);
    });
    it("D5 SHARE_WITH_OTHER_CLINICS is default-deny (D-47): grant refused, no token, even a legacy stored grant is not active; the engine alone would allow it", async () => {
      const t = tenants[0]!; const pid = await patient(0, `d5${t.patients.length}`);
      await assert.rejects(
        shares.upsertConsents(t.id, pid, [{ scope: RecordShareScope.SHARE_WITH_OTHER_CLINICS, granted: true }], "CLINIC"),
        (e: { response?: { code?: string } }) => e.response?.code === "RECORD_SHARE_SCOPE_NOT_WIRED",
      );
      assert.equal(await prisma.patientRecordShareConsent.count({ where: { patientId: pid, scope: RecordShareScope.SHARE_WITH_OTHER_CLINICS } }), 0, "nothing is stored for an unenforceable grant");
      // A row that predates D-47 (written straight to the table) authorises nothing either.
      await prisma.patientRecordShareConsent.create({ data: { tenantId: t.id, patientId: pid, scope: RecordShareScope.SHARE_WITH_OTHER_CLINICS, granted: true, source: "legacy" } });
      assert.equal(await shares.consentTokenFor(t.id, pid, RecordShareScope.SHARE_WITH_OTHER_CLINICS), null);
      assert.equal(await shares.hasActiveConsent(t.id, pid, RecordShareScope.SHARE_WITH_OTHER_CLINICS), false);
      assert.equal((await shares.listForPatient(t.id, pid)).some((r) => r.scope === RecordShareScope.SHARE_WITH_OTHER_CLINICS), false, "not offered as a grantable scope");
      const ledger = new ConsentLedger();
      ledger.grant({ id: "g", tenantId: t.id, patientId: pid, granteeId: "kiorly", purpose: RecordShareScope.SHARE_WITH_OTHER_CLINICS, scopes: [RecordShareScope.SHARE_WITH_OTHER_CLINICS], grantedAt: tick() });
      assert.equal(ledger.check({ tenantId: t.id, patientId: pid, granteeId: "kiorly", purpose: RecordShareScope.SHARE_WITH_OTHER_CLINICS, scope: RecordShareScope.SHARE_WITH_OTHER_CLINICS, now: tick() }).allowed, true, "the engine alone has no scope policy");
      // Revocation of the legacy row is never blocked and clears it.
      await shares.upsertConsents(t.id, pid, [{ scope: RecordShareScope.SHARE_WITH_OTHER_CLINICS, granted: false }], "CLINIC");
      const revoked = await prisma.patientRecordShareConsent.findUniqueOrThrow({ where: { patientId_scope: { patientId: pid, scope: RecordShareScope.SHARE_WITH_OTHER_CLINICS } } });
      assert.equal(revoked.granted, false);
      assert.ok(revoked.revokedAt);
    });
  });
});
