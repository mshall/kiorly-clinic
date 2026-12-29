import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { KIOSK_DEVICE_KEYS, KIOSK_IDLE_MS, KIOSK_WARN_MS, hasIdentityPair, idleApplies, idleStatus, tokenFromHash, wipeVisitorStorage } from "./kiosk-logic";

describe("kiosk idle reset", () => {
  it("is 120 seconds, warns in the last 10 and expires exactly at the limit (Q-664: longer window for slow readers)", () => {
    assert.equal(KIOSK_IDLE_MS, 120_000);
    assert.deepEqual(idleStatus(0, 1_000), { remainingMs: 119_000, warn: false, expired: false });
    assert.deepEqual(idleStatus(0, 110_000), { remainingMs: 10_000, warn: true, expired: false });
    assert.equal(idleStatus(0, 110_001).warn, true);
    assert.deepEqual(idleStatus(0, 120_000), { remainingMs: 0, warn: false, expired: true });
    assert.equal(idleStatus(0, 600_000).expired, true);
    assert.equal(KIOSK_WARN_MS < KIOSK_IDLE_MS, true);
  });
  it("touching the screen restarts the clock", () => {
    assert.equal(idleStatus(115_000, 200_000).expired, false);
    assert.equal(idleStatus(0, 200_000).expired, true);
  });
  it("the home screen has nothing to wipe", () => {
    assert.equal(idleApplies("home"), false);
    for (const s of ["new", "checkin", "appointment", "passport", "result"] as const) assert.equal(idleApplies(s), true);
  });
});

describe("kiosk reset leaves nothing of the visitor", () => {
  const store = (init: Record<string, string>) => {
    const m = new Map(Object.entries(init));
    return { get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null, removeItem: (k: string) => void m.delete(k), has: (k: string) => m.has(k), keys: () => [...m.keys()] };
  };
  it("keeps only the tablet's own secret", () => {
    const s = store({ "kiorly-kiosk-token": "kxk1_x", draft: "phone=0101", "cms-theme-session": "dark", other: "x" });
    const gone = wipeVisitorStorage(s);
    assert.deepEqual(s.keys(), [...KIOSK_DEVICE_KEYS]);
    assert.equal(gone.length, 3);
  });
});

describe("kiosk helpers", () => {
  it("an identity pair needs two kinds of evidence", () => {
    assert.equal(hasIdentityPair({ phone: "01012345678" }), false);
    assert.equal(hasIdentityPair({ phone: "01012345678", dob: "1990-01-01" }), true);
    assert.equal(hasIdentityPair({ nationalId: "29001011234567", dob: "1990-01-01" }), true);
    assert.equal(hasIdentityPair({ phone: "01012345678", nationalId: "29001011234567" }), true);
    assert.equal(hasIdentityPair({ bookingRef: "KXB-1", dob: "1990-01-01" }), true);
    assert.equal(hasIdentityPair({ dob: "1990-01-01" }), false);
    assert.equal(hasIdentityPair({ phone: "٠١٠١٢٣٤٥٦٧٨", dob: "1990-01-01" }), true);
  });
  it("reads the kiosk secret only from a well-formed fragment", () => {
    assert.equal(tokenFromHash("#kxk1_" + "a".repeat(43)), "kxk1_" + "a".repeat(43));
    assert.equal(tokenFromHash(""), null);
    assert.equal(tokenFromHash("#abc"), null);
    assert.equal(tokenFromHash("#kxk1_short"), null);
    assert.equal(tokenFromHash("#kxk1_" + "a".repeat(43) + "<script>"), null);
  });
});
