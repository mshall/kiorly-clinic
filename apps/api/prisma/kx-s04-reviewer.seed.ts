/**
 * S04 Demo-only synthetic platform reviewer (W596, founder P0 of 26 Dec 2026).
 *
 * Purpose: let ONE human (the founder) complete the S04 review step of the Business-only journey on the synthetic Demo stack with a platform identity that
 * exists only there. Nothing here creates, reads or changes a real record, a tenant, a flag, a provider setting or a secret.
 *
 * Controls, all enforced in code and covered by tests:
 *   - Demo only. The action refuses unless the process declares a non-production environment AND DEMO_SEED_ALLOWED=true (set only on the Demo stack's seed function),
 *     AND the database already holds the synthetic S04 fixture (market TEST_ONLY, tenant `[TEST_ONLY] ...`, applicant user), which exists only on the Demo database.
 *     It is wired ONLY into the Demo seed handler (infra/lambda/demo-seed), never into the pilot or LIVE seed handler.
 *   - MFA is not bypassed and not relaxed. The account has the privileged role, so the existing privileged-MFA policy applies unchanged. The account is created with its
 *     enrolment grace ALREADY EXPIRED (mfaGraceStartedAt in the past): the first protected call answers 401 MFA_SETUP_REQUIRED and only the enrolment routes (/auth/mfa/*) work
 *     until the founder enrols an authenticator himself. PRIVILEGED_MFA_SMOKE_EMAILS is never touched.
 *   - No secret in this code. The password is chosen and typed by the founder, travels in the invocation payload through the child environment only, is hashed (bcrypt) and is
 *     never logged or returned. A TOTP secret is created by the product's own enrolment and is never visible here.
 *   - Revocable. `retire` deactivates the account, replaces the password hash with an unknown random value, removes the authenticator and recovery codes and revokes every session.
 *     Rows stay (append-only history); a later `ensure` can re-create access on purpose.
 *   - `status` is read-only: booleans, counts, and a tenant-scoped audit summary (count and latest timestamp per one of three actions, plus the
 *     latest approved row's checklist KEY NAMES and reviewDurationMs only; never metadata free text, never another tenant).
 * Idempotent. Synthetic data only.
 */
import { randomBytes } from "node:crypto";
import { Prisma, PrismaClient, UserRole, VerificationStatus } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { checkDemoSeedAllowed, declaredEnvironment } from "../src/common/demo-seed-guard";

export const S04_REVIEWER_EMAIL = "s04.reviewer@kx-test-only.kiorly.test";
export const S04_REVIEWER_NAME = "[TEST_ONLY] S04 Platform Reviewer (Demo only, removable)";
export const S04_FIXTURE_MARKET_CODE = "TEST_ONLY";
export const S04_FIXTURE_TENANT_PREFIX = "[TEST_ONLY]";
export const S04_FIXTURE_APPLICANT_EMAIL = "applicant@kx-test-only.kiorly.test";
export const S04_MIN_PASSWORD_LENGTH = 16;
/** The grace is set this many days before now: always past the longest configurable grace (30 days), so enrolment is forced at once. */
export const S04_GRACE_BACKDATE_DAYS = 45;

/**
 * Environment guard (pure): the SHARED Demo seed guard (src/common/demo-seed-guard.ts, one source of truth: allow-list of non-production names, production names,
 * no override, DATABASE_URL production check) plus this action's own stricter rule that the environment MUST be declared. Throws a short reason, never a value.
 */
export function assertDemoSeedEnvironment(env: Record<string, string | undefined> = process.env): void {
  if (env.DEMO_SEED_ALLOWED !== "true") throw new Error("kx-s04-reviewer: refused, DEMO_SEED_ALLOWED=true is not set (this action exists on the Demo stack only)");
  if (declaredEnvironment(env) === null) throw new Error("kx-s04-reviewer: refused, the environment is not declared (KIORLY_ENV / ENV_TAG)");
  try {
    checkDemoSeedAllowed(env);
  } catch (e) {
    throw new Error(`kx-s04-reviewer: refused, ${(e as Error).message}`);
  }
}

/** Password policy (pure): the founder's own value, at least 16 characters, not the account name. Never echoes the value. */
export function assertAcceptablePassword(password: string): void {
  if (typeof password !== "string" || password.length < S04_MIN_PASSWORD_LENGTH) throw new Error(`kx-s04-reviewer: a password of at least ${S04_MIN_PASSWORD_LENGTH} characters is required`);
  if (password.toLowerCase().includes("reviewer") || password.toLowerCase().includes("kiorly")) throw new Error("kx-s04-reviewer: the password must not contain the account or product name");
  if (/^\s|\s$/.test(password)) throw new Error("kx-s04-reviewer: the password must not start or end with whitespace");
}

/** Database guard: the synthetic S04 fixture must be present (only the Demo database has it) and the reviewer address must not belong to a tenant. */
export async function assertDemoFixtureDatabase(prisma: PrismaClient): Promise<{ tenantId: string }> {
  const market = await prisma.market.findFirst({ where: { code: S04_FIXTURE_MARKET_CODE }, select: { id: true, status: true } });
  if (!market) throw new Error("kx-s04-reviewer: refused, the synthetic TEST_ONLY market is absent (not the Demo database)");
  const tenant = await prisma.tenant.findFirst({ where: { marketId: market.id, name: { startsWith: S04_FIXTURE_TENANT_PREFIX } }, select: { id: true } });
  if (!tenant) throw new Error("kx-s04-reviewer: refused, the synthetic fixture tenant is absent (not the Demo database)");
  const applicant = await prisma.user.findFirst({ where: { tenantId: tenant.id, email: S04_FIXTURE_APPLICANT_EMAIL }, select: { id: true } });
  if (!applicant) throw new Error("kx-s04-reviewer: refused, the synthetic fixture applicant is absent (run the TEST_ONLY fixture first)");
  const clash = await prisma.user.findFirst({ where: { email: S04_REVIEWER_EMAIL, NOT: { tenantId: null } }, select: { id: true } });
  if (clash) throw new Error("kx-s04-reviewer: refused, the reviewer address is already used by a tenant user");
  return { tenantId: tenant.id };
}

async function note(prisma: PrismaClient, tenantId: string, actorId: string | null, action: string, metadata: Record<string, unknown>): Promise<void> {
  await prisma.auditLog.create({ data: { tenantId, actorId, clinicId: null, action, resource: "S04Reviewer", resourceId: null, metadata: metadata as never } });
}

export async function ensureS04Reviewer(prisma: PrismaClient, password: string, env: Record<string, string | undefined> = process.env, now = new Date()): Promise<{ userId: string; created: boolean }> {
  assertDemoSeedEnvironment(env);
  assertAcceptablePassword(password);
  const { tenantId } = await assertDemoFixtureDatabase(prisma);
  const passwordHash = await bcrypt.hash(password, 12);
  const backdated = new Date(now.getTime() - S04_GRACE_BACKDATE_DAYS * 86_400_000);
  const existing = await prisma.user.findFirst({ where: { email: S04_REVIEWER_EMAIL, tenantId: null } });
  if (existing) {
    // A new password is a deliberate re-provision by the person who holds AWS access to this Demo function. An enrolled authenticator is kept (MFA is never removed by ensure).
    const user = await prisma.user.update({ where: { id: existing.id }, data: { passwordHash, deactivatedAt: null, role: UserRole.PLATFORM_SUPER_ADMIN, ...(existing.mfaEnabled ? {} : { mfaGraceStartedAt: backdated }) } });
    await prisma.userSession.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: now } });
    await note(prisma, tenantId, null, "s04.reviewer.reprovisioned", { mfaEnabled: user.mfaEnabled });
    console.log(`kx-s04-reviewer: re-provisioned (password replaced, sessions revoked, mfaEnabled=${user.mfaEnabled}). Demo stack only.`);
    return { userId: user.id, created: false };
  }
  const user = await prisma.user.create({
    data: { tenantId: null, email: S04_REVIEWER_EMAIL, passwordHash, displayName: S04_REVIEWER_NAME, role: UserRole.PLATFORM_SUPER_ADMIN, mfaEnabled: false, mfaGraceStartedAt: backdated },
  });
  await note(prisma, tenantId, user.id, "s04.reviewer.provisioned", { role: user.role, graceBackdatedDays: S04_GRACE_BACKDATE_DAYS });
  console.log("kx-s04-reviewer: created. The first protected call answers MFA_SETUP_REQUIRED until the holder enrols an authenticator. Demo stack only.");
  return { userId: user.id, created: true };
}

export async function retireS04Reviewer(prisma: PrismaClient, env: Record<string, string | undefined> = process.env, now = new Date()): Promise<{ retired: boolean }> {
  assertDemoSeedEnvironment(env);
  const user = await prisma.user.findFirst({ where: { email: S04_REVIEWER_EMAIL, tenantId: null } });
  if (!user) { console.log("kx-s04-reviewer: nothing to retire."); return { retired: false }; }
  if (user.deactivatedAt) {
    await prisma.userSession.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: now } });
    console.log("kx-s04-reviewer: already retired (no change).");
    return { retired: false };
  }
  await prisma.user.update({
    where: { id: user.id },
    data: { deactivatedAt: now, passwordHash: await bcrypt.hash(randomBytes(32).toString("hex"), 12), mfaEnabled: false, mfaTotpSecret: null, mfaRecoveryHashes: Prisma.DbNull, mfaWhatsAppEnabled: false },
  });
  await prisma.userSession.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: now } });
  const fixture = await prisma.tenant.findFirst({ where: { name: { startsWith: S04_FIXTURE_TENANT_PREFIX } }, select: { id: true } });
  if (fixture) await note(prisma, fixture.id, null, "s04.reviewer.retired", {});
  console.log("kx-s04-reviewer: retired (deactivated, password replaced by an unknown value, authenticator removed, sessions revoked).");
  return { retired: true };
}

/** The three audit actions the read-only status summary reports (reprovisioned rows are deliberately not counted; Q-783 scope). */
export const S04_AUDIT_ACTIONS = ["clinician.verification.approved", "s04.reviewer.provisioned", "s04.reviewer.retired"] as const;
export type S04AuditAction = (typeof S04_AUDIT_ACTIONS)[number];
export type S04AuditActionSummary = { count: number; latestAt: string | null };
export type S04Audit = {
  /** Always the [TEST_ONLY] fixture tenant that owns the synthetic applicant; no other tenant is queried. */
  scope: "TEST_ONLY_TENANT";
  actions: Record<S04AuditAction, S04AuditActionSummary>;
  /** Latest approved verification: checklist KEY NAMES only and reviewDurationMs; never metadata free text (no reason, names, profession, dates). */
  approvedRow: { checklistKeys: string[]; reviewDurationMs: number | null } | null;
};
export type S04Status = { reviewerExists: boolean; reviewerActive: boolean; reviewerMfaEnabled: boolean; applicantStatus: VerificationStatus | "ABSENT"; pendingTotal: number; pendingSynthetic: number; audit: S04Audit };

const S04_AUDIT_KEY = /^[A-Za-z0-9_.:-]{1,80}$/;
const emptyAuditActions = (): Record<S04AuditAction, S04AuditActionSummary> => ({ "clinician.verification.approved": { count: 0, latestAt: null }, "s04.reviewer.provisioned": { count: 0, latestAt: null }, "s04.reviewer.retired": { count: 0, latestAt: null } });

/** Only the KEY NAMES of metadata.checklist cross (bounded, sorted, de-duplicated); values and every other metadata field are dropped. */
export function s04AuditChecklistKeys(metadata: unknown): string[] {
  if (metadata === null || typeof metadata !== "object" || Array.isArray(metadata)) return [];
  const checklist = (metadata as Record<string, unknown>).checklist;
  if (checklist === null || typeof checklist !== "object" || Array.isArray(checklist)) return [];
  return [...new Set(Object.keys(checklist as Record<string, unknown>).filter((k) => S04_AUDIT_KEY.test(k)))].sort().slice(0, 64);
}

/** Only a finite non-negative duration in ms (at most 24 h) crosses; anything else is null. */
export function s04AuditReviewDurationMs(metadata: unknown): number | null {
  if (metadata === null || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const v = (metadata as Record<string, unknown>).reviewDurationMs;
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 86_400_000 ? Math.round(v) : null;
}

/**
 * Read-only, tenant-scoped audit summary for the [TEST_ONLY] fixture tenant. Fail closed: without the fixture tenant id (or if its name does not
 * carry the [TEST_ONLY] prefix) NO audit query is issued and the summary is zeros/null. The only queries are a groupBy over the three actions
 * (count + max createdAt) and the latest `clinician.verification.approved` row's metadata, both filtered by that exact tenantId.
 */
export async function s04ReadOnlyAudit(prisma: PrismaClient, tenantId: string | null | undefined, tenantName: string | null | undefined): Promise<S04Audit> {
  const audit: S04Audit = { scope: "TEST_ONLY_TENANT", actions: emptyAuditActions(), approvedRow: null };
  if (!tenantId || typeof tenantName !== "string" || !tenantName.startsWith(S04_FIXTURE_TENANT_PREFIX)) return audit;
  const where = { tenantId, action: { in: [...S04_AUDIT_ACTIONS] } };
  const rows = await prisma.auditLog.groupBy({ by: ["action"], where, _count: { _all: true }, _max: { createdAt: true } });
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!(S04_AUDIT_ACTIONS as readonly string[]).includes(r.action)) continue;
    const at = r._max?.createdAt;
    const latestAt = at instanceof Date && !Number.isNaN(at.getTime()) ? at.toISOString() : at ? new Date(at).toISOString() : null;
    audit.actions[r.action as S04AuditAction] = { count: Number(r._count?._all ?? 0), latestAt };
  }
  const latest = await prisma.auditLog.findFirst({ where: { tenantId, action: "clinician.verification.approved" }, orderBy: { createdAt: "desc" }, select: { metadata: true } });
  if (latest) audit.approvedRow = { checklistKeys: s04AuditChecklistKeys(latest.metadata), reviewDurationMs: s04AuditReviewDurationMs(latest.metadata) };
  return audit;
}

/** Read-only: booleans and counts, plus the tenant-scoped audit summary (no free text, no other tenant). */
export async function s04ReviewerStatus(prisma: PrismaClient, env: Record<string, string | undefined> = process.env): Promise<S04Status> {
  assertDemoSeedEnvironment(env);
  const reviewer = await prisma.user.findFirst({ where: { email: S04_REVIEWER_EMAIL, tenantId: null }, select: { deactivatedAt: true, mfaEnabled: true } });
  const applicant = await prisma.clinicianVerification.findFirst({ where: { user: { email: S04_FIXTURE_APPLICANT_EMAIL } }, select: { status: true, tenantId: true, tenant: { select: { name: true } } } });
  const pendingTotal = await prisma.clinicianVerification.count({ where: { status: VerificationStatus.PENDING } });
  const pendingSynthetic = await prisma.clinicianVerification.count({ where: { status: VerificationStatus.PENDING, tenant: { name: { startsWith: S04_FIXTURE_TENANT_PREFIX } } } });
  const audit = await s04ReadOnlyAudit(prisma, applicant?.tenantId, applicant?.tenant?.name);
  const s: S04Status = { reviewerExists: Boolean(reviewer), reviewerActive: Boolean(reviewer && !reviewer.deactivatedAt), reviewerMfaEnabled: Boolean(reviewer?.mfaEnabled), applicantStatus: applicant?.status ?? "ABSENT", pendingTotal, pendingSynthetic, audit };
  console.log(`kx-s04-reviewer status: ${JSON.stringify(s)}`);
  return s;
}
