// Q-787 R8 (agent-side half): negative and positive controls of the reviewer document file-route check against a local stub server (no API, no database, no network beyond 127.0.0.1).
import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import { test } from "node:test";
import { FIXTURE_DOCUMENT_TEXT } from "./document-fixture.mjs";
import { checkReviewerDocumentFiles } from "./document-file-route.mjs";

const bytes = Buffer.from(FIXTURE_DOCUMENT_TEXT);
const KINDS = ["SYNDICATE_CARD", "SPECIALTY_CERTIFICATE"];

async function withServer(handler, fn) {
  const srv = http.createServer(handler);
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  try { return await fn(`http://127.0.0.1:${srv.address().port}`); } finally { await new Promise((r) => srv.close(r)); }
}
const good = (req, res) => {
  const m = /\/documents\/([A-Z_]+)\/file$/.exec(req.url);
  if (req.headers.authorization !== "Bearer rev" || !m) { res.writeHead(m ? 401 : 404).end("{}"); return; }
  if (!KINDS.includes(m[1])) { res.writeHead(404, { "content-type": "application/json" }).end('{"message":"Document not found"}'); return; }
  res.writeHead(200, { "content-type": "application/pdf", "content-disposition": 'inline; filename="synthetic-card.pdf"' }).end(bytes);
};

test("the fixture placeholder is the documented 47-byte pseudo-PDF", () => {
  assert.equal(bytes.length, 47);
  assert.ok(FIXTURE_DOCUMENT_TEXT.startsWith("%PDF-1.4"));
});

test("a route that serves the exact placeholder bytes passes and returns a sha256 per kind", () => withServer(good, async (base) => {
  const r = await checkReviewerDocumentFiles({ base, token: "rev", verificationId: "v1", kinds: KINDS });
  assert.equal(r.files.length, 2);
  for (const f of r.files) { assert.equal(f.status, 200); assert.equal(f.length, 47); assert.equal(f.sha256, crypto.createHash("sha256").update(bytes).digest("hex")); }
}));

test("a truncated body is refused", () => withServer((q, s) => s.writeHead(200, { "content-type": "application/pdf" }).end(bytes.subarray(0, 20)), async (base) => {
  await assert.rejects(() => checkReviewerDocumentFiles({ base, token: "rev", verificationId: "v1", kinds: KINDS }), /length 20, expected 47/);
}));

test("same length but altered bytes are refused by the hash", () => withServer((q, s) => s.writeHead(200, { "content-type": "application/pdf" }).end(Buffer.from(FIXTURE_DOCUMENT_TEXT.replace("fixture", "FIXTURE"))), async (base) => {
  await assert.rejects(() => checkReviewerDocumentFiles({ base, token: "rev", verificationId: "v1", kinds: KINDS }), /sha256 differs/);
}));

test("a non-200 answer for an uploaded kind is refused", () => withServer((q, s) => s.writeHead(500).end("boom"), async (base) => {
  await assert.rejects(() => checkReviewerDocumentFiles({ base, token: "rev", verificationId: "v1", kinds: KINDS }), /expected 200, got 500/);
}));

test("a kind that was never uploaded must answer 404; a server that serves it anyway is refused", () => withServer((q, s) => (q.headers.authorization ? s.writeHead(200, { "content-type": "application/pdf" }).end(bytes) : s.writeHead(401).end()), async (base) => {
  await assert.rejects(() => checkReviewerDocumentFiles({ base, token: "rev", verificationId: "v1", kinds: KINDS }), /never-uploaded kind .* expected 404/);
}));

test("an unauthenticated read must be refused (401 or 403); a server that serves without a token is refused", () => withServer((q, s) => s.writeHead(200, { "content-type": "application/pdf" }).end(bytes), async (base) => {
  await assert.rejects(() => checkReviewerDocumentFiles({ base, token: "rev", verificationId: "v1", kinds: KINDS, skipNeverUploaded: true }), /without a token/);
}));

test("the content type must be a PDF so the review screen opens it as one", () => withServer((q, s) => s.writeHead(200, { "content-type": "text/plain" }).end(bytes), async (base) => {
  await assert.rejects(() => checkReviewerDocumentFiles({ base, token: "rev", verificationId: "v1", kinds: KINDS }), /content-type/);
}));
