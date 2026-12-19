/**
 * D-15 — M1–M16 data-use matrix (pure unit test, no DB, no network).
 *
 * Pins: matrix completeness, no fabricated approvals (all pending; empty recorded evidence),
 * purpose limitation, consent where required, role classification/restriction, minimisation,
 * retention (retain while no approved period exists), REAL_DATA blocked behind the external
 * approval gate, and the live Clinic invitation path calling the gate before touching its service.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ForbiddenException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { AcquisitionInviteController } from "../patients/acquisition-invite.controller";
import {
  DATA_USE_MATRIX,
  DATA_USE_MATRIX_ITEM_IDS,
  DATA_USE_MATRIX_VERSION,
  DATA_USE_PURPOSES,
  EXTERNAL_APPROVERS,
  RECORDED_EXTERNAL_APPROVAL_EVIDENCE,
  assertDataUseAllowed,
  decideDataUse,
  decideRetention,
  getDataUseItem,
  isDataUsePurpose,
  isRealDataActivationAllowed,
  minimizeData,
  missingExternalApprovers,
  type ApprovalEvidence,
  type ApprovalRegister,
  type DataUseItemId,
} from "./data-use-matrix";

const user = (role: UserRole, extra: Partial<JwtUser> = {}): JwtUser => ({
  userId: `u-${role.toLowerCase()}`,
  tenantId: "tenant-1",
  email: `${role.toLowerCase()}@test.local`,
  role,
  additionalRoles: [],
  isTenantOwner: false,
  ...extra,
});

/** Synthetic approval evidence used ONLY inside these tests to prove the gate's positive path. */
const approvedFor = (itemId: DataUseItemId, approver: (typeof EXTERNAL_APPROVERS)[number]): ApprovalEvidence => ({
  itemId,
  approver,
  decision: "APPROVED",
  reference: `TEST-ONLY-${itemId}-${approver}`,
  decidedAt: "2026-12-19T00:00:00.000Z",
});
const fullApprovalFor = (itemId: DataUseItemId): ApprovalRegister => EXTERNAL_APPROVERS.map((a) => approvedFor(itemId, a));

const responseOf = (e: unknown): { code?: string; errorCode?: string; message?: string; missingApprovers?: string[]; missingConsents?: string[] } => {
  assert.ok(e instanceof ForbiddenException, `expected ForbiddenException, got ${String(e)}`);
  return e.getResponse() as { code?: string; errorCode?: string; message?: string; missingApprovers?: string[]; missingConsents?: string[] };
};

describe("D-15 M1–M16 data-use matrix — register completeness", () => {
  it("is versioned, frozen, has exactly M1…M16 in order, and unknown ids fail closed", () => {
    assert.equal(DATA_USE_MATRIX_VERSION, "2026-12-19.1");
    assert.deepEqual([...DATA_USE_MATRIX_ITEM_IDS], Array.from({ length: 16 }, (_, i) => `M${i + 1}`));
    assert.deepEqual(Object.keys(DATA_USE_MATRIX), [...DATA_USE_MATRIX_ITEM_IDS]);
    assert.ok(Object.isFrozen(DATA_USE_MATRIX));
    assert.ok(Object.isFrozen(DATA_USE_MATRIX_ITEM_IDS));
    assert.ok(Object.isFrozen(DATA_USE_PURPOSES));
    assert.equal(getDataUseItem("M17"), null);
    assert.equal(getDataUseItem("m1"), null);
    assert.equal(getDataUseItem(""), null);
    assert.equal(decideDataUse({ itemId: "M17", purpose: "CARE_DELIVERY", dataMode: "SYNTHETIC", principal: user(UserRole.GROUP_ADMIN) }).allowed, false);
  });

  it("every row declares category, purpose allowlist, pending lawful basis, consent, minimisation, retention, roles, audit and pending external approvals", () => {
    for (const id of DATA_USE_MATRIX_ITEM_IDS) {
      const row = DATA_USE_MATRIX[id];
      assert.equal(row.id, id);
      assert.ok(Object.isFrozen(row), `${id} frozen`);
      assert.ok(row.dataCategory.length > 10, `${id} dataCategory`);
      assert.ok(row.purpose.length > 5, `${id} purpose statement`);
      assert.ok(row.purposes.length > 0, `${id} purpose allowlist`);
      assert.equal(new Set(row.purposes).size, row.purposes.length, `${id} purposes unique`);
      for (const p of row.purposes) assert.ok(isDataUsePurpose(p) && (DATA_USE_PURPOSES as readonly string[]).includes(p), `${id} purpose ${p}`);

      // No fabricated legal approval.
      assert.equal(row.lawfulBasis.status, "PENDING_DPO_LEGAL_APPROVAL", `${id} lawful basis pending`);
      assert.ok(row.lawfulBasis.proposed.length > 10, `${id} proposed basis`);
      assert.ok(row.lawfulBasis.note.length > 10, `${id} basis note`);

      // Consent requirement is explicit and keyed to declared purposes.
      assert.equal(row.consent.required, row.consent.rules.length > 0, `${id} consent.required matches rules`);
      assert.ok(row.consent.note.length > 10, `${id} consent note`);
      for (const rule of row.consent.rules) {
        assert.ok(row.purposes.includes(rule.purpose), `${id} consent rule purpose declared`);
        assert.ok(rule.consentKind.length > 3, `${id} consent kind`);
        assert.ok(rule.note.length > 5, `${id} consent rule note`);
      }

      // Minimisation allowlist.
      assert.ok(row.minimization.fields.length > 0, `${id} minimisation fields`);
      assert.equal(new Set(row.minimization.fields).size, row.minimization.fields.length, `${id} minimisation fields unique`);
      assert.ok(row.minimization.rule.length > 10, `${id} minimisation rule`);

      // Retention: no approved period exists; every row is pending and keeps records.
      assert.equal(row.retention.status, "PENDING_COUNSEL_DPO_APPROVAL", `${id} retention pending`);
      assert.equal(row.retention.approvedMonths, null, `${id} no approved months`);
      assert.ok(row.retention.proposed.length > 10, `${id} proposed retention`);
      assert.ok(row.retention.trigger.length > 3, `${id} retention trigger`);
      assert.ok(row.retention.note.length > 10, `${id} retention note`);

      // Role classification: proposed only; platform-only roles are never classified for tenant data.
      assert.equal(row.roleClassification.status, "PENDING_PRODUCT_OWNER_APPROVAL", `${id} role classification pending`);
      assert.equal(new Set(row.roleClassification.clinicRoles).size, row.roleClassification.clinicRoles.length, `${id} roles unique`);
      assert.ok(!row.roleClassification.clinicRoles.includes(UserRole.PLATFORM_SUPER_ADMIN), `${id} no platform super admin`);
      assert.ok(!row.roleClassification.clinicRoles.includes(UserRole.SALES_REP), `${id} no sales rep`);
      assert.equal(
        row.roleClassification.clinicRoles.length > 0,
        row.controllers.includes("CLINIC"),
        `${id} Clinic rows declare Clinic roles; processor-only rows declare none`,
      );
      assert.ok(row.roleClassification.note.length > 10, `${id} role note`);

      // Audit requirement.
      assert.equal(row.audit.required, true, `${id} audit required`);
      assert.ok(row.audit.requirement.length > 10, `${id} audit requirement`);

      // External approval gate: all pending, never fabricated.
      for (const approver of EXTERNAL_APPROVERS) {
        assert.equal(row.externalApprovals[approver], "PENDING", `${id} ${approver} pending`);
      }
      assert.equal(row.realDataActivation, "BLOCKED_PENDING_EXTERNAL_APPROVAL", `${id} real-data activation blocked`);
      assert.deepEqual(missingExternalApprovers(id), [...EXTERNAL_APPROVERS], `${id} all approvers missing by default`);
      assert.equal(isRealDataActivationAllowed(id), false, `${id} real-data activation not allowed by default`);
      assert.ok(row.sourceRefs.length > 0, `${id} source refs`);
    }
  });

  it("the production approval register is empty and no row is marked approved or closed in code", () => {
    assert.equal(RECORDED_EXTERNAL_APPROVAL_EVIDENCE.length, 0);
    assert.ok(Object.isFrozen(RECORDED_EXTERNAL_APPROVAL_EVIDENCE));
    for (const id of DATA_USE_MATRIX_ITEM_IDS) {
      assert.equal(isRealDataActivationAllowed(id, RECORDED_EXTERNAL_APPROVAL_EVIDENCE), false);
    }
    // Both consent-required and no-consent rows exist, so "where required" is meaningful.
    assert.ok(DATA_USE_MATRIX_ITEM_IDS.some((id) => DATA_USE_MATRIX[id].consent.required));
    assert.ok(DATA_USE_MATRIX_ITEM_IDS.some((id) => !DATA_USE_MATRIX[id].consent.required));
  });
});

describe("D-15 purpose limitation and data mode (fail-closed)", () => {
  it("denies a purpose that is not on the row's allowlist, an unknown purpose, and an unknown data mode", () => {
    const admin = user(UserRole.GROUP_ADMIN);
    const wrongRow = decideDataUse({ itemId: "M16", purpose: "MARKETING_MESSAGING", dataMode: "SYNTHETIC", principal: admin });
    assert.equal(wrongRow.allowed, false);
    if (!wrongRow.allowed) assert.equal(wrongRow.code, "PURPOSE_NOT_ALLOWED");

    const unknownPurpose = decideDataUse({ itemId: "M1", purpose: "PROFIT_MAXIMISATION", dataMode: "SYNTHETIC", principal: user(UserRole.PHYSICIAN) });
    assert.equal(unknownPurpose.allowed, false);
    if (!unknownPurpose.allowed) assert.equal(unknownPurpose.code, "PURPOSE_NOT_ALLOWED");

    const unknownMode = decideDataUse({ itemId: "M16", purpose: "EXPORT_AND_REPORTING", dataMode: "WHATEVER", principal: admin });
    assert.equal(unknownMode.allowed, false);
    if (!unknownMode.allowed) assert.equal(unknownMode.code, "UNKNOWN_DATA_MODE");

    const missingMode = decideDataUse({ itemId: "M16", purpose: "EXPORT_AND_REPORTING", dataMode: undefined as unknown as string, principal: admin });
    assert.equal(missingMode.allowed, false);
    if (!missingMode.allowed) assert.equal(missingMode.code, "UNKNOWN_DATA_MODE");
  });

  it("allows only the purposes declared for the row", () => {
    for (const id of DATA_USE_MATRIX_ITEM_IDS) {
      const row = DATA_USE_MATRIX[id];
      for (const p of DATA_USE_PURPOSES) {
        const d = decideDataUse({ itemId: id, purpose: p, dataMode: "SYNTHETIC", principal: user(UserRole.NURSE), consentsGranted: ["AI_PROCESSING", "RECORD_SHARING_CONSENT", "MARKETPLACE_INVITATION_PERMISSION"] });
        if (!row.purposes.includes(p)) {
          assert.equal(d.allowed, false, `${id} ${p} not allowed`);
          if (!d.allowed) assert.equal(d.code, "PURPOSE_NOT_ALLOWED", `${id} ${p} code`);
        }
      }
    }
  });
});

describe("D-15 consent where required", () => {
  it("M1 AI_PROCESSING requires AI_PROCESSING consent; an unrelated consent does not open it", () => {
    const principal = user(UserRole.PHYSICIAN);
    const missing = decideDataUse({ itemId: "M1", purpose: "AI_PROCESSING", dataMode: "SYNTHETIC", principal });
    assert.equal(missing.allowed, false);
    if (!missing.allowed) {
      assert.equal(missing.code, "CONSENT_REQUIRED");
      assert.deepEqual(missing.missingConsents, ["AI_PROCESSING"]);
    }
    const wrongConsent = decideDataUse({ itemId: "M1", purpose: "AI_PROCESSING", dataMode: "SYNTHETIC", principal, consentsGranted: ["DATA_PROCESSING"] });
    assert.equal(wrongConsent.allowed, false);
    if (!wrongConsent.allowed) assert.equal(wrongConsent.code, "CONSENT_REQUIRED");
    const granted = decideDataUse({ itemId: "M1", purpose: "AI_PROCESSING", dataMode: "SYNTHETIC", principal, consentsGranted: ["AI_PROCESSING"] });
    assert.equal(granted.allowed, true);
  });

  it("M5 record sharing requires per-scope share consent; M9 invitation requires the invitation permission", () => {
    const shareMissing = decideDataUse({ itemId: "M5", purpose: "RECORD_SHARING", dataMode: "SYNTHETIC", principal: user(UserRole.PHYSICIAN) });
    assert.equal(shareMissing.allowed, false);
    if (!shareMissing.allowed) {
      assert.equal(shareMissing.code, "CONSENT_REQUIRED");
      assert.deepEqual(shareMissing.missingConsents, ["RECORD_SHARING_CONSENT"]);
    }
    assert.equal(
      decideDataUse({ itemId: "M5", purpose: "RECORD_SHARING", dataMode: "SYNTHETIC", principal: user(UserRole.PHYSICIAN), consentsGranted: ["RECORD_SHARING_CONSENT"] }).allowed,
      true,
    );
    const inviteMissing = decideDataUse({ itemId: "M9", purpose: "MARKETPLACE_ACQUISITION", dataMode: "SYNTHETIC", principal: user(UserRole.RECEPTIONIST) });
    assert.equal(inviteMissing.allowed, false);
    if (!inviteMissing.allowed) {
      assert.equal(inviteMissing.code, "CONSENT_REQUIRED");
      assert.deepEqual(inviteMissing.missingConsents, ["MARKETPLACE_INVITATION_PERMISSION"]);
    }
    assert.equal(
      decideDataUse({ itemId: "M9", purpose: "MARKETPLACE_ACQUISITION", dataMode: "SYNTHETIC", principal: user(UserRole.RECEPTIONIST), consentsGranted: ["MARKETPLACE_INVITATION_PERMISSION"] }).allowed,
      true,
    );
  });

  it("does not invent a consent gate where the row declares none (M16 exports, M1 care delivery)", () => {
    assert.equal(decideDataUse({ itemId: "M16", purpose: "EXPORT_AND_REPORTING", dataMode: "SYNTHETIC", principal: user(UserRole.FINANCE_OFFICER) }).allowed, true);
    assert.equal(decideDataUse({ itemId: "M1", purpose: "CARE_DELIVERY", dataMode: "SYNTHETIC", principal: user(UserRole.PHYSICIAN) }).allowed, true);
  });
});

describe("D-15 role classification and access restrictions", () => {
  it("M16 exports: finance/admin roles allowed; clinical, front-desk, platform-only roles denied", () => {
    const req = (principal: JwtUser | null | undefined) =>
      decideDataUse({ itemId: "M16", purpose: "EXPORT_AND_REPORTING", dataMode: "SYNTHETIC", principal });
    for (const role of [UserRole.GROUP_ADMIN, UserRole.GROUP_SUPERVISOR, UserRole.BRANCH_MANAGER, UserRole.CLINIC_ADMIN, UserRole.FINANCE_OFFICER]) {
      assert.equal(req(user(role)).allowed, true, `${role} allowed to export`);
    }
    for (const role of [UserRole.NURSE, UserRole.RECEPTIONIST, UserRole.CALL_CENTER, UserRole.CLINIC_ASSISTANT, UserRole.SALES_REP, UserRole.PLATFORM_SUPER_ADMIN]) {
      const d = req(user(role));
      assert.equal(d.allowed, false, `${role} denied`);
      if (!d.allowed) assert.equal(d.code, "ROLE_NOT_ALLOWED", `${role} code`);
    }
    const none = req(undefined);
    assert.equal(none.allowed, false);
    if (!none.allowed) assert.equal(none.code, "ROLE_NOT_ALLOWED");
  });

  it("a platform-only role held as an additional role is denied even alongside an allowed primary role", () => {
    const d = decideDataUse({
      itemId: "M16",
      purpose: "EXPORT_AND_REPORTING",
      dataMode: "SYNTHETIC",
      principal: user(UserRole.GROUP_ADMIN, { additionalRoles: [UserRole.SALES_REP] }),
    });
    assert.equal(d.allowed, false);
    if (!d.allowed) assert.equal(d.code, "ROLE_NOT_ALLOWED");
  });

  it("tenant ownership is not an implicit data-use grant; an additional approved-role in the classification is honoured", () => {
    const ownerNurse = decideDataUse({ itemId: "M16", purpose: "EXPORT_AND_REPORTING", dataMode: "SYNTHETIC", principal: user(UserRole.NURSE, { isTenantOwner: true }) });
    assert.equal(ownerNurse.allowed, false, "owner flag does not bypass role classification");
    const multiRole = decideDataUse({
      itemId: "M16",
      purpose: "EXPORT_AND_REPORTING",
      dataMode: "SYNTHETIC",
      principal: user(UserRole.RECEPTIONIST, { additionalRoles: [UserRole.FINANCE_OFFICER] }),
    });
    assert.equal(multiRole.allowed, true, "effective roles include the additional finance role");
  });

  it("processor-only rows grant no Clinic staff role", () => {
    for (const id of DATA_USE_MATRIX_ITEM_IDS) {
      const row = DATA_USE_MATRIX[id];
      if (row.controllers.includes("CLINIC")) continue;
      const d = decideDataUse({ itemId: id, purpose: row.purposes[0], dataMode: "SYNTHETIC", principal: user(UserRole.GROUP_ADMIN) });
      assert.equal(d.allowed, false, `${id} processor-only`);
      if (!d.allowed) assert.equal(d.code, "ROLE_NOT_ALLOWED", `${id} code`);
    }
  });
});

describe("D-15 minimisation (declared field allowlist)", () => {
  it("projects a record onto the row's allowlist and drops every undeclared field without mutating the input", () => {
    const input = {
      exportType: "rp02-report",
      format: "xlsx",
      tenantId: "t1",
      actorId: "u1",
      role: "FINANCE_OFFICER",
      rowCount: 12,
      period: "2026-12",
      rowsRedacted: 0,
      generatedAt: "2026-12-19T00:00:00.000Z",
      patientName: "Synthetic Patient",
      nationalId: "29901011234567",
      notes: "clinical free text",
    };
    const out = minimizeData("M16", input);
    assert.deepEqual(Object.keys(out).sort(), [
      "actorId",
      "exportType",
      "format",
      "generatedAt",
      "period",
      "role",
      "rowCount",
      "rowsRedacted",
      "tenantId",
    ]);
    assert.equal("patientName" in out, false);
    assert.equal("nationalId" in out, false);
    assert.equal("notes" in out, false);
    assert.equal(input.patientName, "Synthetic Patient", "input not mutated");

    const chart = minimizeData("M1", { mrn: "MRN-1", nameEn: "Synthetic", patientId: "p1", nationalId: "must-drop" });
    assert.deepEqual(chart, { mrn: "MRN-1", nameEn: "Synthetic", patientId: "p1" });
    assert.deepEqual(minimizeData("UNKNOWN", { a: 1 }), {});
    assert.deepEqual(minimizeData("M1", null), {});
    assert.deepEqual(minimizeData("M1", undefined), {});
  });
});

describe("D-15 retention (no approved period → retain; proposed/coded periods are not enforced)", () => {
  it("every row retains while no counsel/DPO-approved period exists, even for an arbitrarily old record", () => {
    for (const id of DATA_USE_MATRIX_ITEM_IDS) {
      assert.equal(DATA_USE_MATRIX[id].retention.approvedMonths, null);
      const d = decideRetention(id, { ageDays: 100_000 });
      assert.equal(d.action, "RETAIN", `${id} retained`);
      assert.equal(d.reason, "NO_APPROVED_PERIOD", `${id} reason`);
      assert.equal(d.approvedMonths, null, `${id} no months`);
      // Even a legal hold cannot make a record eligible.
      assert.equal(decideRetention(id, { ageDays: 100_000, legalHold: true }).action, "RETAIN");
    }
  });

  it("unknown item and invalid age fail closed to retain", () => {
    assert.deepEqual(decideRetention("M99", { ageDays: 10 }), { itemId: "M99", action: "RETAIN", reason: "UNKNOWN_ITEM", approvedMonths: null });
    for (const ageDays of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
      const d = decideRetention("M16", { ageDays });
      assert.equal(d.action, "RETAIN");
      assert.equal(d.reason, "INVALID_INPUT");
    }
  });

  it("a synthetically approved period makes only old records eligible; legal hold wins; unsigned/invalid evidence is ignored", () => {
    const approved = { M16: { months: 12, approvedBy: "SYNTHETIC counsel test", approvedAt: "2027-01-01" } };
    const young = decideRetention("M16", { ageDays: 100, approvedPeriods: approved });
    assert.equal(young.action, "RETAIN");
    assert.equal(young.reason, "WITHIN_PERIOD");
    assert.equal(young.approvedMonths, 12);
    const old = decideRetention("M16", { ageDays: 400, approvedPeriods: approved });
    assert.equal(old.action, "ELIGIBLE_FOR_DISPOSAL");
    assert.equal(old.reason, "PERIOD_ELAPSED");
    const held = decideRetention("M16", { ageDays: 400, legalHold: true, approvedPeriods: approved });
    assert.equal(held.action, "RETAIN");
    assert.equal(held.reason, "LEGAL_HOLD");
    // Evidence must be signed and dated; invalid entries are ignored (retain).
    for (const bad of [
      { months: 12, approvedBy: "   ", approvedAt: "2027-01-01" },
      { months: 0, approvedBy: "counsel", approvedAt: "2027-01-01" },
      { months: 1.5, approvedBy: "counsel", approvedAt: "2027-01-01" },
      { months: 12, approvedBy: "counsel", approvedAt: "not-a-date" },
    ]) {
      const d = decideRetention("M16", { ageDays: 100_000, approvedPeriods: { M16: bad } });
      assert.equal(d.action, "RETAIN");
      assert.equal(d.reason, "NO_APPROVED_PERIOD");
      assert.equal(d.approvedMonths, null);
    }
  });
});

describe("D-15 external approval gate (DPO + LEGAL + PRODUCT_OWNER; never fabricated)", () => {
  it("the default register blocks REAL_DATA for every row even when role and consent are satisfied", () => {
    for (const id of DATA_USE_MATRIX_ITEM_IDS) {
      const row = DATA_USE_MATRIX[id];
      if (!row.controllers.includes("CLINIC")) continue;
      const principal = user(row.roleClassification.clinicRoles[0]);
      const consented = row.consent.rules.map((r) => r.consentKind);
      const d = decideDataUse({ itemId: id, purpose: row.purposes[0], dataMode: "REAL_DATA", principal, consentsGranted: consented });
      assert.equal(d.allowed, false, `${id} real-data blocked`);
      if (!d.allowed) {
        assert.equal(d.code, "EXTERNAL_APPROVAL_PENDING", `${id} code`);
        assert.deepEqual(d.missingApprovers, [...EXTERNAL_APPROVERS], `${id} missing approvers`);
      }
    }
  });

  it("partial evidence never opens the gate; each missing owner is reported", () => {
    const principal = user(UserRole.RECEPTIONIST);
    const consentsGranted = ["MARKETPLACE_INVITATION_PERMISSION"];
    const request = (approvalEvidence: ApprovalRegister) =>
      decideDataUse({ itemId: "M9", purpose: "MARKETPLACE_ACQUISITION", dataMode: "REAL_DATA", principal, consentsGranted, approvalEvidence });

    const noBody = request([]);
    assert.equal(noBody.allowed, false);
    if (!noBody.allowed) assert.deepEqual(noBody.missingApprovers, ["DPO", "LEGAL", "PRODUCT_OWNER"]);

    const dpoOnly = request([approvedFor("M9", "DPO")]);
    assert.equal(dpoOnly.allowed, false);
    if (!dpoOnly.allowed) {
      assert.equal(dpoOnly.code, "EXTERNAL_APPROVAL_PENDING");
      assert.deepEqual(dpoOnly.missingApprovers, ["LEGAL", "PRODUCT_OWNER"]);
    }
    const twoOfThree = request([approvedFor("M9", "DPO"), approvedFor("M9", "LEGAL")]);
    assert.equal(twoOfThree.allowed, false);
    if (!twoOfThree.allowed) assert.deepEqual(twoOfThree.missingApprovers, ["PRODUCT_OWNER"]);

    // Unsigned/undated/rejected/other-item entries do not count.
    const junk: ApprovalRegister = [
      { itemId: "M9", approver: "DPO", decision: "APPROVED", reference: "", decidedAt: "2026-12-19" },
      { itemId: "M9", approver: "LEGAL", decision: "APPROVED", reference: "REF", decidedAt: "garbage" },
      { itemId: "M9", approver: "LEGAL", decision: "REJECTED", reference: "REF", decidedAt: "2026-12-19" },
      approvedFor("M16", "PRODUCT_OWNER"),
    ];
    assert.deepEqual(missingExternalApprovers("M9", junk), ["DPO", "LEGAL", "PRODUCT_OWNER"]);
    assert.equal(request(junk).allowed, false);
  });

  it("all three signed approvals open the gate, but consent is still required where the row requires it", () => {
    const evidence = fullApprovalFor("M9");
    const principal = user(UserRole.RECEPTIONIST);
    assert.deepEqual(missingExternalApprovers("M9", evidence), []);
    assert.equal(isRealDataActivationAllowed("M9", evidence), true);
    assert.equal(isRealDataActivationAllowed("M16", evidence), false, "approval for M9 never opens M16");

    const noConsent = decideDataUse({ itemId: "M9", purpose: "MARKETPLACE_ACQUISITION", dataMode: "REAL_DATA", principal, approvalEvidence: evidence });
    assert.equal(noConsent.allowed, false);
    if (!noConsent.allowed) {
      assert.equal(noConsent.code, "CONSENT_REQUIRED");
      assert.deepEqual(noConsent.missingConsents, ["MARKETPLACE_INVITATION_PERMISSION"]);
    }
    const allowed = decideDataUse({
      itemId: "M9",
      purpose: "MARKETPLACE_ACQUISITION",
      dataMode: "REAL_DATA",
      principal,
      consentsGranted: ["MARKETPLACE_INVITATION_PERMISSION"],
      approvalEvidence: evidence,
    });
    assert.equal(allowed.allowed, true);
    if (allowed.allowed) {
      assert.equal(allowed.matrixVersion, DATA_USE_MATRIX_VERSION);
      assert.equal(allowed.audit.required, true);
      assert.deepEqual(allowed.minimizationFields, DATA_USE_MATRIX.M9.minimization.fields);
    }

    // M16 has no consent rule: full M16 approvals + finance role allow real-data export use.
    const exportAllowed = decideDataUse({
      itemId: "M16",
      purpose: "EXPORT_AND_REPORTING",
      dataMode: "REAL_DATA",
      principal: user(UserRole.FINANCE_OFFICER),
      approvalEvidence: fullApprovalFor("M16"),
    });
    assert.equal(exportAllowed.allowed, true);
  });

  it("SYNTHETIC mode does not need external approvals (dry-run only); assertDataUseAllowed throws 403 with the stable denial code", () => {
    const synthetic = decideDataUse({
      itemId: "M9",
      purpose: "MARKETPLACE_ACQUISITION",
      dataMode: "SYNTHETIC",
      principal: user(UserRole.RECEPTIONIST),
      consentsGranted: ["MARKETPLACE_INVITATION_PERMISSION"],
    });
    assert.equal(synthetic.allowed, true);

    try {
      assertDataUseAllowed({ itemId: "M9", purpose: "MARKETPLACE_ACQUISITION", dataMode: "REAL_DATA", principal: user(UserRole.RECEPTIONIST), consentsGranted: ["MARKETPLACE_INVITATION_PERMISSION"] });
      assert.fail("real-data use should throw");
    } catch (e) {
      const r = responseOf(e);
      assert.equal(r.code, "EXTERNAL_APPROVAL_PENDING");
      assert.equal(r.errorCode, "EXTERNAL_APPROVAL_PENDING");
      assert.deepEqual(r.missingApprovers, ["DPO", "LEGAL", "PRODUCT_OWNER"]);
    }
    try {
      assertDataUseAllowed({ itemId: "M1", purpose: "AI_PROCESSING", dataMode: "SYNTHETIC", principal: user(UserRole.PHYSICIAN) });
      assert.fail("missing consent should throw");
    } catch (e) {
      const r = responseOf(e);
      assert.equal(r.code, "CONSENT_REQUIRED");
      assert.deepEqual(r.missingConsents, ["AI_PROCESSING"]);
    }
    const ok = assertDataUseAllowed({ itemId: "M16", purpose: "EXPORT_AND_REPORTING", dataMode: "SYNTHETIC", principal: user(UserRole.FINANCE_OFFICER) });
    assert.equal(ok.allowed, true);
  });
});

describe("D-15 live data path — Clinic marketplace-invitation permission controller (M9, REAL_DATA)", () => {
  const fakeService = () => {
    const calls: string[] = [];
    const rec = (name: string) => async () => {
      calls.push(name);
      return { ok: true };
    };
    return {
      calls,
      service: {
        list: rec("list"),
        requestPermission: rec("requestPermission"),
        act: rec("act"),
        mintAndQueue: rec("mintAndQueue"),
        queueFixtureDispatch: rec("fixtureDispatch"),
      },
    };
  };
  const expectApprovalPending = (fn: () => unknown) => {
    assert.throws(fn, (e: unknown) => {
      const r = responseOf(e);
      assert.equal(r.code, "EXTERNAL_APPROVAL_PENDING");
      assert.deepEqual(r.missingApprovers, ["DPO", "LEGAL", "PRODUCT_OWNER"]);
      return true;
    });
  };

  it("every invitation route refuses real patient data with EXTERNAL_APPROVAL_PENDING before touching the service", async () => {
    const { calls, service } = fakeService();
    const controller = new AcquisitionInviteController(service as never);
    const staff = user(UserRole.RECEPTIONIST);

    expectApprovalPending(() => controller.list(staff, "patient-1"));
    expectApprovalPending(() => controller.request(staff, "patient-1"));
    expectApprovalPending(() => controller.act(staff, "patient-1", "invite-1", { action: "REQUEST" }));
    expectApprovalPending(() => controller.mintQueue(staff, "patient-1", "invite-1", {}));
    expectApprovalPending(() => controller.fixtureDispatch(staff, "patient-1", "invite-1"));

    // Nothing reached the service (no write, no audit row, no queue).
    for (const fn of [() => controller.list(staff, "patient-1"), () => controller.mintQueue(staff, "patient-1", "invite-1", {})]) {
      assert.throws(fn);
    }
    assert.deepEqual(calls, []);
  });

  it("keeps the existing staff-role refusal for non-staff roles and never touches the service", () => {
    const { calls, service } = fakeService();
    const controller = new AcquisitionInviteController(service as never);
    assert.throws(
      () => controller.list(user(UserRole.NURSE), "patient-1"),
      (e: unknown) => {
        assert.ok(e instanceof ForbiddenException);
        assert.equal(e.message, "Not allowed to manage marketplace invitations");
        return true;
      },
    );
    assert.deepEqual(calls, []);
  });
});
