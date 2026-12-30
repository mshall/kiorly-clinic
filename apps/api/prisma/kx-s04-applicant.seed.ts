/**
 * S04 Demo-only fresh synthetic verification applicant (Q-786).
 *
 * Purpose: the existing `fixture.kx-test-only-plan` fixture seeds ONE fixed applicant (`applicant@kx-test-only.kiorly.test`) and never resets a
 * decided verification, so a repeat run or a reject-path run has no applicant left to decide. This action creates a NEW synthetic applicant
 * `applicant-<stamp>@kx-test-only.kiorly.test` in the `[TEST_ONLY]` fixture tenant: one decision per applicant, rows stay, nothing is reset or deleted.
 *
 * Controls (all enforced in code and covered by tests):
 *   - Demo only: shares the S04 Demo seed guard (non-production declared environment AND DEMO_SEED_ALLOWED=true) plus the existing fixture database
 *     guard (the synthetic TEST_ONLY market, the `[TEST_ONLY]` tenant and the synthetic fixture applicant must exist; only the Demo database has them).
 *   - No reset, no delete: only `user.create` (one new applicant) and `auditLog.create` (one `s04.applicant.created` row) are written, in ONE
 *     transaction so a failed audit insert leaves no orphan user; no existing user, verification, session or audit row is updated or removed. The
 *     e-mail carries a UTC timestamp plus a random suffix and a collision check.
 *   - No secret in this code: the password is chosen by the caller (founder helper / coordinator-authorised invoke), >= 16 characters, travels only in
 *     the child environment, is hashed with bcrypt, and is never logged, returned or put into the audit metadata. The e-mail is synthetic and logged.
 *   - Audit: `s04.applicant.created`, tenant-scoped to the `[TEST_ONLY]` tenant, metadata { synthetic: true, role, stamp } only (no password, no e-mail).
 * Synthetic data only. Nothing here creates a real record, tenant, flag, provider setting or secret.
 */
import { randomBytes } from "node:crypto";
import { PrismaClient, UserRole } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { assertDemoFixtureDatabase, assertDemoSeedEnvironment, S04_FIXTURE_TENANT_PREFIX } from "./kx-s04-reviewer.seed";

export const S04_APPLICANT_DOMAIN = "kx-test-only.kiorly.test";
export const S04_APPLICANT_EMAIL_PREFIX = "applicant-";
export const S04_APPLICANT_MIN_PASSWORD_LENGTH = 16;
export const S04_APPLICANT_AUDIT_ACTION = "s04.applicant.created";

/** Pure: a fresh synthetic applicant e-mail `applicant-<UTC stamp>-<random>@kx-test-only.kiorly.test` (never a real address; `.test` cannot resolve). */
export function freshS04ApplicantEmail(now: Date = new Date(), randomSuffix: string = randomBytes(3).toString("hex")): string {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) throw new Error("kx-s04-applicant: a valid timestamp is required");
  if (!/^[0-9a-f]{6}$/.test(randomSuffix)) throw new Error("kx-s04-applicant: the random suffix must be 6 lowercase hex characters");
  const base = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  return `${S04_APPLICANT_EMAIL_PREFIX}${base}-${randomSuffix}@${S04_APPLICANT_DOMAIN}`;
}

/** The stamp part of a fresh applicant e-mail (between `applicant-` and `@`); pure and bounded, used for the display name and audit metadata. */
export function freshApplicantStamp(email: string): string {
  const m = /^applicant-([A-Za-z0-9-]{1,48})@kx-test-only\.kiorly\.test$/.exec(email);
  if (!m) throw new Error("kx-s04-applicant: unexpected synthetic applicant e-mail shape");
  return m[1]!;
}

/** Password policy (pure): caller-chosen, at least 16 characters, not the account or product name, no leading/trailing whitespace. Never echoes the value. */
export function assertAcceptableApplicantPassword(password: string): void {
  if (typeof password !== "string" || password.length < S04_APPLICANT_MIN_PASSWORD_LENGTH) {
    throw new Error(`kx-s04-applicant: a password of at least ${S04_APPLICANT_MIN_PASSWORD_LENGTH} characters is required`);
  }
  if (password.toLowerCase().includes("applicant") || password.toLowerCase().includes("kiorly")) {
    throw new Error("kx-s04-applicant: the password must not contain the account or product name");
  }
  if (/^\s|\s$/.test(password)) throw new Error("kx-s04-applicant: the password must not start or end with whitespace");
}

export type FreshS04Applicant = { userId: string; email: string };

/**
 * Creates ONE new synthetic verification applicant in the `[TEST_ONLY]` fixture tenant (Demo only). Returns `{ userId, email }`; the password is never
 * returned or logged. No reset, no delete, no update of any existing row; the only writes are the new user and its `s04.applicant.created` audit row.
 */
export async function createFreshS04Applicant(
  prisma: PrismaClient,
  password: string,
  env: Record<string, string | undefined> = process.env,
  now: Date = new Date(),
): Promise<FreshS04Applicant> {
  assertDemoSeedEnvironment(env);
  assertAcceptableApplicantPassword(password);
  const { tenantId } = await assertDemoFixtureDatabase(prisma);
  const passwordHash = await bcrypt.hash(password, 12);
  let email = "";
  for (let attempt = 0; attempt < 3 && !email; attempt += 1) {
    const candidate = freshS04ApplicantEmail(now);
    const clash = await prisma.user.findFirst({ where: { email: candidate }, select: { id: true } });
    if (!clash) email = candidate;
  }
  if (!email) throw new Error("kx-s04-applicant: could not allocate a unique synthetic applicant address; nothing was created");
  const stamp = freshApplicantStamp(email);
  // One transaction: the user row exists only together with its s04.applicant.created audit row (a failed audit insert rolls the user back).
  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: { tenantId, email, passwordHash, displayName: `[TEST_ONLY] Applicant ${stamp}`, role: UserRole.PHYSICIAN },
    });
    await tx.auditLog.create({
      data: {
        tenantId,
        actorId: null,
        clinicId: null,
        action: S04_APPLICANT_AUDIT_ACTION,
        resource: "S04Applicant",
        resourceId: null,
        metadata: { synthetic: true, role: created.role, stamp } as never,
      },
    });
    return created;
  });
  console.log(`kx-s04-applicant: created ${email} in the [TEST_ONLY] tenant (fresh synthetic verification applicant; one decision per applicant; no reset, no delete). Demo stack only.`);
  return { userId: user.id, email };
}

/** The `[TEST_ONLY]` tenant name prefix accepted by the shared fixture guard; re-exported for the CLI/tests' readability. */
export { S04_FIXTURE_TENANT_PREFIX };
