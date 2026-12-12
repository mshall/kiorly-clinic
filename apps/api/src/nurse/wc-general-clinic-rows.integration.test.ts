/**
 * FC-WC (founder, 4 Dec 2026, contracts 1.62.0/1.63.0): the shared rows opened to general clinics, on the Nurse/Physio service widened by product CLINIC.
 *  S08: answers come only from the shared Kiorex survey page (signed link for a finished visit; the signed route records one answer per visit, replays the
 *       same responseId, refuses another with 409 ALREADY_ANSWERED, also in parallel); a low score opens a complaint; managers see the quality dashboard.
 *       Staff-recorded feedback stays Nurse/Physio.
 *  S12: credential expiry alerts for managers. S19: data requests (identity before release, one extension).
 *  Flags OFF give FEATURE_DISABLED; instalments and follow-ups stay Nurse/Physio only; existing Clinic data is untouched.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { verifySurveyToken } from "@kiorly/contracts";
import type { commsClient } from "@kiorly/engines";
import type { CommsHubService } from "../comms-hub/comms-hub.service";
import { AppointmentStatus, PlanKey } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { buildKit, buildWorld, cleanup, seedVisit, snapshotFor, type World } from "../home-visits/hv-test-kit";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { WcSharedRowsService } from "./wc-shared-rows.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const suffix = `${Date.now()}`.slice(-9);
const SECRET = "test-only-kiorex-webhook-secret-0123456789";
const code = async (x: Promise<unknown>) => {
  try {
    await x;
    return "OK";
  } catch (e) {
    const r = (e as { getResponse?: () => { code?: string } | string }).getResponse?.();
    return (typeof r === "object" && r?.code) || (e as { status?: number }).status || String(e);
  }
};

describe("general clinics: S08 quality from the Kiorly survey, S12 credential alerts, S19 data requests (FC-WC)", () => {
  let g: World, other: World;
  let svc: WcSharedRowsService, off: WcSharedRowsService;
  const prevSecret = process.env.KIOREX_OUTBOX_WEBHOOK_SECRET;
  const finished = async (w: World, hoursAgo = 2) => {
    const { appt } = await seedVisit(prisma, w, { start: new Date(Date.now() - hoursAgo * 3_600_000) });
    return prisma.appointment.update({ where: { id: appt.id }, data: { status: AppointmentStatus.COMPLETED } });
  };
  before(async () => {
    process.env.KIOREX_OUTBOX_WEBHOOK_SECRET = SECRET;
    await prisma.$connect();
    g = await buildWorld(prisma, `${suffix}gc`, { plan: PlanKey.ENTERPRISE });
    other = await buildWorld(prisma, `${suffix}go`, { plan: PlanKey.ENTERPRISE });
    svc = new WcSharedRowsService(p, new AuditService(p), (await buildKit(prisma)).flags);
    off = new WcSharedRowsService(p, new AuditService(p), (await buildKit(prisma, snapshotFor({ off: ["clinic.feedback", "clinic.credential_alerts", "clinic.data_requests"] }))).flags);
  });
  after(async () => {
    if (prevSecret === undefined) delete process.env.KIOREX_OUTBOX_WEBHOOK_SECRET;
    else process.env.KIOREX_OUTBOX_WEBHOOK_SECRET = prevSecret;
    for (const w of [g, other]) await cleanup(prisma, w.tenantId);
    await prisma.$disconnect();
  });

  it("flags OFF: every opened row answers FEATURE_DISABLED; instalments and follow-ups stay Nurse/Physio only; staff-recorded feedback stays Nurse/Physio", async () => {
    const t = g.tenantId;
    const r = await Promise.all([() => off.feedbackSummary(t), () => off.credentialAlerts(t, g.admin.jwt), () => off.dataRequests(t)].map((f) => code(f())));
    assert.deepEqual(r, Array(3).fill("FEATURE_DISABLED"));
    const appt = await finished(g);
    assert.deepEqual(
      await Promise.all([() => svc.instalmentsDue(t), () => svc.followupsDue(t), () => svc.feedbackSubmit(t, g.admin.jwt, appt.id, { nps: 9 })].map((f) => code(f()))),
      Array(3).fill("VERTICAL_SCOPE_REQUIRED"),
    );
  });

  it("S08: the signed survey link is for a finished visit only and carries an opaque survey reference, never a patient or visit id", async () => {
    const upcoming = (await seedVisit(prisma, g, { start: new Date(Date.now() + 86_400_000) })).appt;
    assert.equal(await code(svc.surveyLink(g.tenantId, upcoming.id)), "VISIT_NOT_COMPLETED");
    assert.equal(await code(svc.surveyLink(other.tenantId, upcoming.id)), 404);
    const appt = await finished(g);
    const l = await svc.surveyLink(g.tenantId, appt.id, { locale: "ar" });
    assert.match(l.surveyRef, /^sv-/);
    assert.equal((await svc.surveyLink(g.tenantId, appt.id)).surveyRef, l.surveyRef, "one survey per visit");
    const v = verifySurveyToken(l.token, [SECRET]);
    assert.ok(v.ok);
    if (v.ok) {
      assert.equal(v.claims.product, "CLINIC");
      assert.equal(v.claims.orgRef, g.tenantId);
      assert.equal(v.claims.surveyRef, l.surveyRef);
    }
    assert.equal(verifySurveyToken(l.token, ["another-secret-0123456789abcdef"]).ok, false);
    const decoded = Buffer.from(l.token.slice(3), "base64url").toString("latin1");
    assert.equal(decoded.includes(appt.id), false, "no visit id");
    assert.equal(decoded.includes(g.patient.id), false, "no patient id");
    assert.doesNotMatch(decoded, /Test|Patient|MRN|\+20/);
  });

  it("S08: the Kiorly answer is recorded once; the same responseId replays; another is ALREADY_ANSWERED (also in parallel); a low score opens a complaint the manager resolves", async () => {
    const appt = await finished(g);
    const ref = (await svc.surveyLink(g.tenantId, appt.id)).surveyRef;
    const body = { responseId: `resp_${suffix}_a`, nps: 3, comment: "Waited an hour", answeredAt: new Date().toISOString() };
    const par = await Promise.all([svc.surveyResponseForOrg(g.tenantId, ref, body), svc.surveyResponseForOrg(g.tenantId, ref, body), svc.surveyResponseForOrg(g.tenantId, ref, { ...body, responseId: `resp_${suffix}_b`, nps: 10 })].map((x) => x.then((r) => (r.replayed ? "REPLAY" : "NEW"), (e) => code(Promise.reject(e)))));
    assert.equal(par.filter((x) => x === "NEW").length, 1, JSON.stringify(par));
    assert.equal(await prisma.visitFeedback.count({ where: { appointmentId: appt.id } }), 1);
    const row = await prisma.visitFeedback.findUniqueOrThrow({ where: { appointmentId: appt.id } });
    const winner = row.responseId === body.responseId ? body : { ...body, responseId: `resp_${suffix}_b`, nps: 10 };
    assert.equal((await svc.surveyResponseForOrg(g.tenantId, ref, winner)).replayed, true);
    assert.equal(await code(svc.surveyResponseForOrg(g.tenantId, ref, { ...body, responseId: `resp_${suffix}_c` })), "ALREADY_ANSWERED");
    assert.equal(row.source, "KIOREX_SURVEY");
    assert.equal((await prisma.visitSurvey.findUniqueOrThrow({ where: { id: ref } })).state, "ANSWERED");

    // a clean low score on a second visit: ticket with SLA dates, then the manager's moves
    const appt2 = await finished(g);
    const ref2 = (await svc.surveyLink(g.tenantId, appt2.id)).surveyRef;
    const low = await svc.surveyResponseForOrg(g.tenantId, ref2, { responseId: `resp_${suffix}_d`, nps: 2, answeredAt: new Date().toISOString() });
    assert.equal(low.lowScore, true);
    const f = await prisma.visitFeedback.findUniqueOrThrow({ where: { appointmentId: appt2.id } });
    assert.equal(f.ticketState, "OPEN");
    assert.ok(f.ticketAckDue && f.ticketResolveDue);
    assert.equal(await code(svc.ticketMove(g.tenantId, g.clinician.jwt, f.id, "ACKNOWLEDGED")), "MANAGER_REQUIRED");
    await svc.ticketMove(g.tenantId, g.admin.jwt, f.id, "ACKNOWLEDGED");
    await svc.ticketMove(g.tenantId, g.admin.jwt, f.id, "RESOLVED", "Called the patient and apologised");
    const sum = await svc.feedbackSummary(g.tenantId);
    assert.ok(sum.responses.fromKiorexSurvey >= 2);
    assert.ok(sum.nps.n >= 2);
    assert.equal(sum.openTickets.some((x) => x.id === f.id), false);
  });

  it("S08: the signed route refuses an unknown organisation, another organisation's survey, a raw visit id and a bad score", async () => {
    const appt = await finished(g);
    const ref = (await svc.surveyLink(g.tenantId, appt.id)).surveyRef;
    const ok = { responseId: `resp_${suffix}_e`, nps: 8, answeredAt: new Date().toISOString() };
    assert.equal(await code(svc.surveyResponseForOrg("no-such-org", ref, ok)), "ORG_NOT_FOUND");
    assert.equal(await code(svc.surveyResponseForOrg(undefined, ref, ok)), "ORG_REF_REQUIRED");
    assert.equal(await code(svc.surveyResponseForOrg(other.tenantId, ref, ok)), "SURVEY_NOT_FOUND");
    assert.equal(await code(svc.surveyResponseForOrg(g.tenantId, appt.id, ok)), "SURVEY_NOT_FOUND", "a visit id is not a survey reference");
    assert.equal(await code(svc.surveyResponseForOrg(g.tenantId, ref, { ...ok, nps: 11 })), "INVALID_RESPONSE");
    assert.equal(await code(off.surveyResponseForOrg(g.tenantId, ref, ok)), "FEATURE_DISABLED");
    assert.equal(await prisma.visitFeedback.count({ where: { appointmentId: appt.id } }), 0);
  });

  it("S08 invitation: REVIEW_INVITATION through the hub with the sv1 link, once per visit; not for Kiorly marketplace bookings (Kiorly invites them); only when the hub is primary", async () => {
    const sent: commsClient.CommsRequest[] = [];
    const keys = new Set<string>();
    const hub = { modeFor: async () => "PRIMARY", queueRequest: async (r: commsClient.CommsRequest) => { const dup = keys.has(r.idempotencyKey); keys.add(r.idempotencyKey); if (!dup) sent.push(r); return { id: r.idempotencyKey, duplicate: dup }; } } as unknown as CommsHubService;
    const kit = await buildKit(prisma);
    const withHub = new WcSharedRowsService(p, new AuditService(p), kit.flags, hub);
    const appt = await finished(g);
    await prisma.patient.update({ where: { id: g.patient.id }, data: { phone: "+201001234567" } });
    assert.equal(await code(svc.feedbackInvite(g.tenantId, g.admin.jwt, appt.id)), "HUB_NOT_PRIMARY", "no hub, nothing is sent");
    assert.equal(await code(withHub.feedbackInvite(g.tenantId, g.clinician.jwt, appt.id)), "FRONT_DESK_REQUIRED");
    const a = await withHub.feedbackInvite(g.tenantId, g.admin.jwt, appt.id, { locale: "ar" });
    const b = await withHub.feedbackInvite(g.tenantId, g.admin.jwt, appt.id, { locale: "ar" });
    assert.equal(a.surveyRef, b.surveyRef);
    assert.equal(b.duplicate, true);
    assert.equal(sent.length, 1, "one invitation per visit");
    const r = sent[0]!;
    assert.equal(r.purpose, "REVIEW_INVITATION");
    assert.equal(r.recipient.kind, "PATIENT");
    assert.equal(r.deepLink?.kind, "SURVEY");
    const v = verifySurveyToken(r.variables!.link, [SECRET]);
    assert.ok(v.ok && v.claims.surveyRef === a.surveyRef);
    assert.equal(JSON.stringify(r.variables).includes(appt.id), false, "no visit id in the message");
    assert.ok((await prisma.visitSurvey.findUniqueOrThrow({ where: { id: a.surveyRef } })).invitedAt);
    const kx = await finished(g);
    await prisma.appointment.update({ where: { id: kx.id }, data: { bookingSource: "KIOREX_MARKETPLACE" } });
    assert.equal(await code(withHub.feedbackInvite(g.tenantId, g.admin.jwt, kx.id)), "INVITED_BY_KIOREX");
  });

  it("S08 for Nurse and physiotherapy organisations: the same survey with product NURSE or PHYSIO in the link", async () => {
    const n = await buildWorld(prisma, `${suffix}gn`, { edition: "NURSE", kind: "AGENCY", plan: PlanKey.NURSE_AGENCY });
    const ph = await buildWorld(prisma, `${suffix}gp`);
    await prisma.tenantEntitlementOverride.create({ data: { tenantId: ph.tenantId, key: "pack_physio", valueJson: true, reason: "test", createdBy: ph.admin.row.id } });
    try {
      for (const [w, product] of [[n, "NURSE"], [ph, "PHYSIO"]] as const) {
        const appt = await finished(w);
        const l = await svc.surveyLink(w.tenantId, appt.id);
        const v = verifySurveyToken(l.token, [SECRET]);
        assert.ok(v.ok && v.claims.product === product, product);
        const r = await svc.surveyResponseForOrg(w.tenantId, l.surveyRef, { responseId: `resp_${suffix}_${product}`, nps: 9, answeredAt: new Date().toISOString() });
        assert.equal(r.recorded, true);
      }
    } finally {
      for (const w of [n, ph]) await cleanup(prisma, w.tenantId);
    }
  });

  it("S12: managers of a general clinic see licence expiry alerts; clinicians do not", async () => {
    await prisma.clinicianVerification.updateMany({ where: { tenantId: g.tenantId, userId: g.clinician.row.id }, data: { nextReverifyAt: new Date(Date.now() + 6 * 86_400_000) } });
    assert.equal(await code(svc.credentialAlerts(g.tenantId, g.clinician.jwt)), "MANAGER_REQUIRED");
    const a = await svc.credentialAlerts(g.tenantId, g.admin.jwt);
    assert.equal(a.items.find((x) => x.staffRef === g.clinician.row.id)?.threshold, 7);
  });

  it("S19: a general clinic logs a data request; nothing is released before identity is verified; another organisation's patient is unknown", async () => {
    assert.equal(await code(svc.dataRequestReceive(g.tenantId, g.admin.jwt, { patientId: other.patient.id, kind: "ACCESS" })), 404);
    const r = await svc.dataRequestReceive(g.tenantId, g.admin.jwt, { patientId: g.patient.id, kind: "PORTABILITY" });
    assert.equal(await code(svc.dataRequestMove(g.tenantId, g.admin.jwt, r.requestId, { to: "FULFILLED", outcome: { fulfilled: ["VISIT_SUMMARY"], withheld: [] } })), "DATA_REQUEST_MOVE_REFUSED");
    await svc.dataRequestMove(g.tenantId, g.admin.jwt, r.requestId, { to: "IDENTITY_VERIFIED", identityMethod: "NATIONAL_ID_SEEN" });
    assert.equal((await svc.dataRequests(g.tenantId)).items[0]!.state, "IDENTITY_VERIFIED");
  });
});
