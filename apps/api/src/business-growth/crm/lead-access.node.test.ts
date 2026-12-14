import assert from "node:assert/strict";
import { test } from "node:test";
import { assertLeadAccess, leadListScope } from "./lead-access.core";

test("sales rep cannot mutate another portfolio lead", () => {
  const r = assertLeadAccess(
    { userId: "u1", salesRepId: "sr1", isPlatformSuperAdmin: false },
    { id: "l1", ownerUserId: "u2", ownerSalesRepId: "sr2" },
  );
  assert.equal(r.ok, false);
});

test("sales rep may mutate own lead", () => {
  const r = assertLeadAccess(
    { userId: "u1", salesRepId: "sr1", isPlatformSuperAdmin: false },
    { id: "l1", ownerUserId: "u1", ownerSalesRepId: null },
  );
  assert.equal(r.ok, true);
});

test("default list scope is portfolio, not global", () => {
  const s = leadListScope({ userId: "u1", salesRepId: "sr1", isPlatformSuperAdmin: false });
  assert.equal(s.unrestricted, false);
  assert.equal(s.ownerUserId, "u1");
});

test("platform may request unrestricted list", () => {
  const s = leadListScope({ userId: "admin", salesRepId: null, isPlatformSuperAdmin: true }, { allPortfolios: true });
  assert.equal(s.unrestricted, true);
});
