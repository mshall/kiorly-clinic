import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { seedRev23 } from "../../prisma/demo/seed-rev23";

/** I9 wiring: proves the reset call site inside seedRev23 is gated by nurseDemoPasswordResetAllowed, using a fake client (no database).
 *  The fake answers every read with a permissive stand-in, records user.updateMany, and stops the run at the first user.findMany (right after the reset line). */
const STOP = "STOP_AFTER_RESET_SITE";
const KEYS = ["PRISMA_SEED_ENSURE_DEMO_PASSWORDS", "KIORLY_ENV", "ENV_TAG", "SEED_TARGET_ENV"] as const;
const saved: Record<string, string | undefined> = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
afterEach(() => { for (const k of KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } });

function anything(): any {
  return new Proxy(function () {}, { get: (_t, k) => (k === "then" || typeof k === "symbol" ? undefined : k === "id" ? "x" : anything()), apply: () => anything() });
}

async function runSeed(env: Record<string, string | undefined>): Promise<Array<{ where: any; data: any }>> {
  for (const k of KEYS) delete process.env[k];
  for (const [k, v] of Object.entries(env)) if (v !== undefined) process.env[k] = v;
  const calls: Array<{ where: any; data: any }> = [];
  const user = new Proxy({} as any, {
    get: (_t, m: string) => {
      if (m === "updateMany") return async (a: any) => { calls.push(a); return { count: 0 }; };
      if (m === "findMany") return async () => { throw new Error(STOP); };
      return async () => anything();
    },
  });
  const prisma = new Proxy({} as any, { get: (_t, m: string) => (m === "user" ? user : anything()) });
  await assert.rejects(seedRev23(prisma, { at: () => new Date(0) }), (e: Error) => e.message === STOP);
  return calls;
}

describe("I9: seedRev23 reset call site is gated by nurseDemoPasswordResetAllowed", () => {
  it("flag unset: user.updateMany is NOT called", async () => {
    assert.equal((await runSeed({ KIORLY_ENV: "staging" })).length, 0);
  });
  it("flag true on a demo-marked environment: user.updateMany is NOT called", async () => {
    assert.equal((await runSeed({ PRISMA_SEED_ENSURE_DEMO_PASSWORDS: "true", KIORLY_ENV: "kiorly-clinics-management-demo" })).length, 0);
  });
  it("flag true on a non-demo environment: user.updateMany IS called once, scoped to nurse-demo users", async () => {
    const calls = await runSeed({ PRISMA_SEED_ENSURE_DEMO_PASSWORDS: "true", KIORLY_ENV: "local" });
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].where, { email: { endsWith: "@nurse-demo.kiorly.test" } });
  });
});
