import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { Evidence } from "./evidence.mjs";
import { runPhase } from "./remote-journey.mjs";

/** W512: on TEST the public edge answers 403 INTERNAL_ONLY for GET /health/providers. S15 and S17 must then be BLOCKED (nothing paid or sent), never a product FAIL and never green. */
describe("remote journey: provider mode unreadable from outside", () => {
  it("S15 and S17 are BLOCKED, and no payment or message route is called", async () => {
    const calls = [];
    const srv = http.createServer((req, res) => {
      calls.push(`${req.method} ${req.url.split("?")[0]}`);
      res.setHeader("content-type", "application/json");
      if (req.method === "POST" && req.url === "/api/v1/auth/login") { res.end(JSON.stringify({ accessToken: "t" })); return; }
      if (req.url.startsWith("/api/v1/health/providers")) { res.statusCode = 403; res.end(JSON.stringify({ code: "INTERNAL_ONLY", message: "Provider status is available to internal callers only" })); return; }
      res.statusCode = 500; res.end("{}");
    });
    await new Promise((r) => srv.listen(0, "127.0.0.1", r));
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bo-rj-"));
    try {
      const ev = new Evidence({ dir, runId: "unit", environment: "LOCAL" });
      await runPhase("B", { base: `http://127.0.0.1:${srv.address().port}/api/v1`, owner: { email: "o@example.com", password: "x".repeat(20) }, ev, state: { stamp: "s", patientId: "p", clinicId: "c", clinicianId: "d", encounterId: "e", invoiceId: "i" } });
      const by = Object.fromEntries(ev.doc.steps.map((s) => [s.id, s.status]));
      assert.equal(by.S15, "BLOCKED"); assert.equal(by.S17, "BLOCKED");
      assert.ok(!calls.some((c) => /billing\/payments|messaging\/send/.test(c)), "no payment or message route may be called when the provider mode is unknown");
    } finally { srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  });
});
