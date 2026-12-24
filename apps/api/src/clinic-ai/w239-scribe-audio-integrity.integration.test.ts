/**
 * W239: the chart scribe must never silently draft from partial audio, must not reopen a
 * closed session with a late chunk, and must not approve a session that has no draft.
 * Synthetic audio only (a few bytes of text), dev STT stub (no external AI call).
 */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { AuditService } from "../audit/audit.service";
import { ConsentPolicyService } from "../compliance/consent-policy.service";
import { CONSENT_PURPOSE_AI } from "../compliance/consent-policy.constants";
import type { PrismaService } from "../prisma/prisma.service";
import { UsageMeterService } from "../usage/usage-meter.service";
import { ClinicAiService } from "./clinic-ai.service";
import { createPrismaClient } from "../prisma/create-prisma-client";

const prisma = createPrismaClient();
const prismaSvc = prisma as unknown as PrismaService;
const chunk = Buffer.from("synthetic-audio-chunk").toString("base64");

async function rejectsWith(p: Promise<unknown>, status: number, code: string) {
  await assert.rejects(p, (e: unknown) => {
    const ex = e as { getStatus?: () => number; getResponse?: () => unknown };
    assert.equal(ex.getStatus?.(), status);
    assert.equal((ex.getResponse?.() as { code?: string } | undefined)?.code, code);
    return true;
  });
}

describe("W239 scribe audio integrity", () => {
  let tenantId: string;
  let encounterId: string;
  let svc: ClinicAiService;

  before(async () => {
    await prisma.$connect();
    const enc = await prisma.encounter.findFirst({
      where: { status: { not: "FINALIZED" } },
      orderBy: { createdAt: "desc" },
      select: { id: true, tenantId: true, patientId: true },
    });
    assert.ok(enc, "need a draft encounter");
    tenantId = enc.tenantId;
    encounterId = enc.id;
    const consent = new ConsentPolicyService(prismaSvc, new AuditService(prismaSvc));
    await consent.capture(tenantId, enc.patientId, CONSENT_PURPOSE_AI, { granted: true, source: "w239-test", signerName: "Test" });
    svc = new ClinicAiService(prismaSvc, consent, new UsageMeterService(prismaSvc));
  });

  beforeEach(async () => {
    await prisma.aiScribeSession.deleteMany({ where: { tenantId, encounterId } });
  });

  after(async () => {
    await prisma.aiScribeSession.deleteMany({ where: { tenantId, encounterId } });
    await prisma.$disconnect();
  });

  async function start() {
    return svc.startScribeSession(tenantId, encounterId, { patientConsent: true });
  }
  const up = (id: string, seq: number) => svc.uploadAudioChunk(tenantId, id, { seq, payloadB64: chunk });

  it("a complete, contiguous recording drafts normally and is not flagged incomplete", async () => {
    const s = await start();
    for (const q of [0, 1, 2]) await up(s.id, q);
    const r = await svc.stopScribeSession(tenantId, s.id, { audioSeconds: 12, expectedChunks: 3 } as never);
    assert.equal(r.status, "READY");
    assert.notEqual((r.draftNote as { audioIncomplete?: boolean }).audioIncomplete, true);
  });

  it("a gap in the chunk sequence is refused, not drafted", async () => {
    const s = await start();
    for (const q of [0, 1, 3]) await up(s.id, q);
    await rejectsWith(svc.stopScribeSession(tenantId, s.id, { audioSeconds: 16 }), 409, "SCRIBE_AUDIO_INCOMPLETE");
    const after = await svc.getScribeSession(tenantId, s.id);
    assert.equal(after.status, "RECORDING", "session stays open so the client can retry the missing chunk");
  });

  it("a missing tail chunk (client expected 3, server has 2) is refused", async () => {
    const s = await start();
    for (const q of [0, 1]) await up(s.id, q);
    await rejectsWith(
      svc.stopScribeSession(tenantId, s.id, { audioSeconds: 12, expectedChunks: 3 } as never),
      409,
      "SCRIBE_AUDIO_INCOMPLETE",
    );
  });

  it("zero chunks is refused (no draft from silence)", async () => {
    const s = await start();
    await rejectsWith(svc.stopScribeSession(tenantId, s.id, { audioSeconds: 5 }), 409, "SCRIBE_AUDIO_INCOMPLETE");
  });

  it("the missing chunk can be uploaded after the refusal and the retry succeeds", async () => {
    const s = await start();
    for (const q of [0, 1, 3]) await up(s.id, q);
    await rejectsWith(svc.stopScribeSession(tenantId, s.id, { audioSeconds: 16 }), 409, "SCRIBE_AUDIO_INCOMPLETE");
    await up(s.id, 2);
    const r = await svc.stopScribeSession(tenantId, s.id, { audioSeconds: 16, expectedChunks: 4 } as never);
    assert.equal(r.status, "READY");
  });

  it("explicit acknowledgement yields a draft that is permanently marked as built from incomplete audio", async () => {
    const s = await start();
    for (const q of [0, 1, 3]) await up(s.id, q);
    const r = await svc.stopScribeSession(tenantId, s.id, { audioSeconds: 16, acknowledgeIncomplete: true } as never);
    assert.equal(r.status, "READY");
    const note = r.draftNote as { audioIncomplete?: boolean; missingChunks?: number[] };
    assert.equal(note.audioIncomplete, true);
    assert.deepEqual(note.missingChunks, [2]);
    const approved = await svc.approveScribeDraft(tenantId, s.id, { subjective: "reviewed" });
    assert.equal(approved.sessionId, s.id);
    const stored = await prisma.aiScribeSession.findUniqueOrThrow({ where: { id: s.id } });
    assert.equal((stored.draftNote as { audioIncomplete?: boolean }).audioIncomplete, true, "flag survives approval");
  });

  it("a late chunk after stop does not reopen the READY session", async () => {
    const s = await start();
    for (const q of [0, 1]) await up(s.id, q);
    const stopped = await svc.stopScribeSession(tenantId, s.id, { audioSeconds: 8, expectedChunks: 2 } as never);
    assert.equal(stopped.status, "READY");
    await rejectsWith(up(s.id, 2), 409, "SCRIBE_SESSION_NOT_RECORDING");
    const after = await svc.getScribeSession(tenantId, s.id);
    assert.equal(after.status, "READY");
    assert.equal(after.audioChunkCount, 2);
  });

  it("approve is refused while the session has no draft yet (still recording)", async () => {
    const s = await start();
    await up(s.id, 0);
    await rejectsWith(svc.approveScribeDraft(tenantId, s.id, { subjective: "x" }), 409, "SCRIBE_DRAFT_NOT_READY");
  });

  it("provenance read lists the fields that were applied and whether the audio was incomplete", async () => {
    const s = await start();
    for (const q of [0, 1]) await up(s.id, q);
    await svc.stopScribeSession(tenantId, s.id, { audioSeconds: 8, expectedChunks: 2 } as never);
    assert.deepEqual((await svc.scribeProvenanceForEncounter(tenantId, encounterId)).fields, []);
    await svc.approveScribeDraft(tenantId, s.id, { subjective: "a", plan: "b" });
    const p = await svc.scribeProvenanceForEncounter(tenantId, encounterId);
    assert.deepEqual([...p.fields].sort(), ["plan", "subjective"]);
    assert.equal(p.audioIncomplete, false);
  });
});
