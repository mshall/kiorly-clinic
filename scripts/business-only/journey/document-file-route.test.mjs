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
  if (req.method !== "GET" || !m) { res.writeHead(m ? 405 : 404).end(); return; }
  if (req.headers.authorization !== "Bearer rev" || !m) { res.writeHead(m ? 401 : 404).end("{}"); return; }
  if (!KINDS.includes(m[1])) { res.writeHead(404, { "content-type": "application/json" }).end('{"message":"Document not found"}'); return; }
  res.writeHead(200, { "content-type": "application/pdf", "content-disposition": 'inline; filename="synthetic-card.pdf"' }).end(bytes);
};

test("the fixture is the documented minimal synthetic PDF (613 bytes; Q-787 R8 browser-renderable candidate)", () => {
  assert.equal(bytes.length, 613);
  assert.ok(FIXTURE_DOCUMENT_TEXT.startsWith("%PDF-1.4\n"));
  assert.ok(FIXTURE_DOCUMENT_TEXT.includes("Synthetic fixture"), "synthetic text marker");
});

test("a route that serves the exact placeholder bytes passes and returns a sha256 per kind", () => withServer(good, async (base) => {
  const r = await checkReviewerDocumentFiles({ base, token: "rev", nonReviewerToken: "app", verificationId: "v1", kinds: KINDS });
  assert.equal(r.files.length, 2);
  for (const f of r.files) { assert.equal(f.status, 200); assert.equal(f.length, 613); assert.equal(f.sha256, crypto.createHash("sha256").update(bytes).digest("hex")); }
}));

test("a truncated body is refused", () => withServer((q, s) => s.writeHead(200, { "content-type": "application/pdf" }).end(bytes.subarray(0, 20)), async (base) => {
  await assert.rejects(() => checkReviewerDocumentFiles({ base, token: "rev", nonReviewerToken: "app", verificationId: "v1", kinds: KINDS }), /length 20, expected 613/);
}));

test("same length but altered bytes are refused by the hash", () => withServer((q, s) => s.writeHead(200, { "content-type": "application/pdf" }).end(Buffer.from(FIXTURE_DOCUMENT_TEXT.replace("fixture", "FIXTURE"))), async (base) => {
  await assert.rejects(() => checkReviewerDocumentFiles({ base, token: "rev", nonReviewerToken: "app", verificationId: "v1", kinds: KINDS }), /sha256 differs/);
}));

test("a non-200 answer for an uploaded kind is refused", () => withServer((q, s) => s.writeHead(500).end("boom"), async (base) => {
  await assert.rejects(() => checkReviewerDocumentFiles({ base, token: "rev", nonReviewerToken: "app", verificationId: "v1", kinds: KINDS }), /expected 200, got 500/);
}));

test("a kind that was never uploaded must answer 404; a server that serves it anyway is refused", () => withServer((q, s) => (q.method !== "GET" || !/\/file$/.test(q.url) ? s.writeHead(404).end() : q.headers.authorization === "Bearer app" ? s.writeHead(403).end() : q.headers.authorization ? s.writeHead(200, { "content-type": "application/pdf" }).end(bytes) : s.writeHead(401).end()), async (base) => {
  await assert.rejects(() => checkReviewerDocumentFiles({ base, token: "rev", nonReviewerToken: "app", verificationId: "v1", kinds: KINDS }), /never-uploaded kind .* expected 404/);
}));

test("an unauthenticated read must be refused (401 or 403); a server that serves without a token is refused", () => withServer((q, s) => s.writeHead(200, { "content-type": "application/pdf" }).end(bytes), async (base) => {
  await assert.rejects(() => checkReviewerDocumentFiles({ base, token: "rev", nonReviewerToken: "app", verificationId: "v1", kinds: KINDS, skipNeverUploaded: true }), /without a token/);
}));

test("the content type must be a PDF so the review screen opens it as one", () => withServer((q, s) => s.writeHead(200, { "content-type": "text/plain" }).end(bytes), async (base) => {
  await assert.rejects(() => checkReviewerDocumentFiles({ base, token: "rev", nonReviewerToken: "app", verificationId: "v1", kinds: KINDS }), /content-type/);
}));

// R8 adversarial hardening (claude, after the draft): non-reviewer token, redirects, wrong methods, path variants, network errors.
const run = (base, extra = {}) => checkReviewerDocumentFiles({ base, token: "rev", nonReviewerToken: "app", verificationId: "v1", kinds: KINDS, ...extra });
const goodSrv = (req, res) => { // authorises only the reviewer token, exact path, GET only
  const m = /^\/admin\/platform\/verifications\/v1\/documents\/([A-Z_]+)\/file$/.exec(req.url);
  if (req.method !== "GET" || !m) { res.writeHead(m || /\/file\/?$/i.test(req.url) ? 405 : 404).end(); return; }
  if (req.headers.authorization === undefined) { res.writeHead(401).end(); return; }
  if (req.headers.authorization !== "Bearer rev") { res.writeHead(403).end(); return; }
  if (!KINDS.includes(m[1])) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "content-type": "application/pdf" }).end(bytes);
};
const wrap = (inner) => (req, res) => { if (inner(req, res)) return; goodSrv(req, res); };

test("the hardened check passes against a strict server", () => withServer(goodSrv, async (base) => { assert.equal((await run(base)).files.length, 2); }));

test("a route that returns 200 to a non-reviewer token is refused", () => withServer((q, s) => (q.headers.authorization === "Bearer app" ? (s.writeHead(200, { "content-type": "application/pdf" }).end(bytes), true) : goodSrv(q, s)), async (base) => {
  await assert.rejects(() => run(base), /non-reviewer/);
}));

test("a redirect to the bytes is not a 200 and is refused", () => withServer((q, s) => {
  if (q.url.endsWith("/redirected")) { s.writeHead(200, { "content-type": "application/pdf" }).end(bytes); return; }
  s.writeHead(302, { location: "/redirected" }).end();
}, async (base) => { await assert.rejects(() => run(base), /expected 200, got 302/); }));

test("a write method that succeeds on the file route is refused", () => withServer((q, s) => { if (q.method === "POST" && /\/file$/.test(q.url)) { s.writeHead(200).end(); return; } goodSrv(q, s); }, async (base) => {
  await assert.rejects(() => run(base), /POST .* expected a 4xx/);
}));

test("a trailing-slash variant that serves without a token is refused", () => withServer((q, s) => { if (/\/file\/$/.test(q.url) && q.method === "GET") { s.writeHead(200, { "content-type": "application/pdf" }).end(bytes); return; } goodSrv(q, s); }, async (base) => {
  await assert.rejects(() => run(base), /path variant .* without a token/);
}));

test("a case variant that serves without a token is refused", () => withServer((q, s) => { if (/\/FILE$/.test(q.url) && q.method === "GET") { s.writeHead(200, { "content-type": "application/pdf" }).end(bytes); return; } goodSrv(q, s); }, async (base) => {
  await assert.rejects(() => run(base), /path variant .* without a token/);
}));

test("a network error fails closed and never prints the token", async () => {
  await assert.rejects(() => run("http://127.0.0.1:1"), (e) => /request failed/.test(e.message) && !/Bearer|\brev\b|\bapp\b|127\.0\.0\.1/.test(e.message));
});
// Q-787 R8 candidate: the fixture must be a structurally valid PDF so the Chromium PDF viewer renders it (the 47-byte pseudo-PDF showed "Failed to load PDF document.").
test("Q-787 R8 candidate: the fixture is a minimal structurally valid synthetic PDF (header, objects, xref offsets, trailer, startxref, EOF)", () => {
  const raw = FIXTURE_DOCUMENT_TEXT;
  assert.equal(Buffer.from(raw, "utf8").toString("latin1"), raw, "fixture is ASCII (byte length equals string length)");
  assert.ok(raw.startsWith("%PDF-1.4\n"), "PDF header");
  const m = /startxref\n(\d+)\n%%EOF\n$/.exec(raw);
  assert.ok(m, "ends with startxref + %%EOF");
  const xrefOff = Number(m[1]);
  assert.equal(raw.slice(xrefOff, xrefOff + 5), "xref\n", "startxref points at the xref table");
  const xref = /^xref\n0 (\d+)\n((?:\d{10} \d{5} [nf] \n)+)trailer\n<< \/Size (\d+) \/Root (\d+) 0 R >>\n/.exec(raw.slice(xrefOff));
  assert.ok(xref, "xref table and trailer parse");
  const size = Number(xref[1]);
  assert.equal(Number(xref[3]), size, "trailer /Size equals the xref entry count");
  const entries = xref[2].match(/\d{10} \d{5} [nf] \n/g) ?? [];
  assert.equal(entries.length, size, "one 20-byte entry per object");
  assert.equal(xref[2].length, size * 20, "xref entries are exactly 20 bytes each");
  assert.equal(entries[0], "0000000000 65535 f \n", "object 0 is the free entry");
  for (let i = 1; i < size; i++) {
    assert.match(entries[i], /^\d{10} 00000 n \n$/, `object ${i} in-use entry`);
    const off = Number(entries[i].slice(0, 10));
    assert.equal(raw.slice(off, off + `${i} 0 obj\n`.length), `${i} 0 obj\n`, `xref offset of object ${i} points at the object`);
  }
  const rootN = Number(xref[4]);
  assert.match(raw.slice(Number(entries[rootN].slice(0, 10))), new RegExp(`^${rootN} 0 obj\\n<< /Type /Catalog /Pages \\d+ 0 R >>\\nendobj\\n`), "trailer /Root is a Catalog");
  const sm = /\d+ 0 obj\n<< \/Length (\d+) >>\nstream\n([\s\S]*?)\nendstream\nendobj\n/.exec(raw);
  assert.ok(sm, "a content stream object exists");
  assert.equal(Buffer.byteLength(sm[2], "latin1"), Number(sm[1]), "stream /Length equals the stream bytes");
  assert.ok(sm[2].includes("Synthetic") && !sm[2].includes("\r"), "one page of synthetic ASCII text");
});

// ---- Q-889 (PR 1067 review findings): fail-closed guards and mutant-killing tests ----
test("Q-889 LOW-1: an empty kinds list is refused instead of passing vacuously", () => withServer((q, s) => {
  if (!q.headers.authorization) { s.writeHead(401).end(); return; }
  if (q.headers.authorization === "Bearer app") { s.writeHead(403).end(); return; }
  if (q.method !== "GET") { s.writeHead(405).end(); return; }
  if (/NOT_UPLOADED_KIND/.test(q.url)) { s.writeHead(404).end(); return; }
  s.writeHead(404).end();
}, async (base) => {
  await assert.rejects(() => checkReviewerDocumentFiles({ base, token: "rev", nonReviewerToken: "app", verificationId: "v1", kinds: [] }), /kinds/);
}));

test("Q-889 LOW-2: a missing or empty nonReviewerToken is refused (the non-reviewer check cannot be silently skipped)", () => withServer(good, async (base) => {
  await assert.rejects(() => checkReviewerDocumentFiles({ base, token: "rev", verificationId: "v1", kinds: KINDS }), /nonReviewerToken/);
  await assert.rejects(() => checkReviewerDocumentFiles({ base, token: "rev", nonReviewerToken: "", verificationId: "v1", kinds: KINDS }), /nonReviewerToken/);
  await assert.rejects(() => checkReviewerDocumentFiles({ base, token: "rev", nonReviewerToken: null, verificationId: "v1", kinds: KINDS }), /nonReviewerToken/);
}));

const exactKind0 = (req) => /^\/admin\/platform\/verifications\/v1\/documents\/SYNDICATE_CARD\/file$/.test(req.url);

test("Q-889 mutant: a non-reviewer 200 on the exact path only is refused by the direct check (not masked by a path variant)", () => withServer((q, s) => {
  if (q.method === "GET" && exactKind0(q) && q.headers.authorization === "Bearer app") { s.writeHead(200, { "content-type": "application/pdf" }).end(bytes); return; }
  goodSrv(q, s);
}, async (base) => { await assert.rejects(() => run(base), /non-reviewer/); }));

test("Q-889 mutants: anon and non-reviewer refusal codes accept 401 and 403 only (400/404 are refused)", async () => {
  for (const [who, expectedStatus] of [["anon", 403], ["non-reviewer", 401]]) {
    const handler = (q, s) => {
      if (q.method === "GET" && exactKind0(q)) {
        if (who === "anon" && !q.headers.authorization) { s.writeHead(expectedStatus).end(); return; }
        if (who === "non-reviewer" && q.headers.authorization === "Bearer app") { s.writeHead(expectedStatus).end(); return; }
      }
      goodSrv(q, s);
    };
    await withServer(handler, async (base) => { assert.equal((await run(base)).files.length, 2); });
  }
  for (const [who, status] of [["anon", 400], ["anon", 404], ["non-reviewer", 400], ["non-reviewer", 404]]) {
    const handler = (q, s) => {
      if (q.method === "GET" && exactKind0(q)) {
        if (who === "anon" && !q.headers.authorization) { s.writeHead(status).end(); return; }
        if (who === "non-reviewer" && q.headers.authorization === "Bearer app") { s.writeHead(status).end(); return; }
      }
      goodSrv(q, s);
    };
    const re = who === "anon" ? /without a token/ : /non-reviewer/;
    await withServer(handler, async (base) => { await assert.rejects(() => run(base), re); });
  }
});

test("Q-889 mutants: PUT and DELETE that succeed on the route are refused (not only POST)", async () => {
  for (const method of ["PUT", "DELETE"]) {
    const handler = (q, s) => { if (q.method === method && /\/file$/.test(q.url)) { s.writeHead(200).end(); return; } goodSrv(q, s); };
    await withServer(handler, async (base) => { await assert.rejects(() => run(base), new RegExp(`${method} .* expected a 4xx`)); });
  }
});

test("Q-889 mutants: write-method status bounds are pinned (3xx is not a refusal; 5xx is not a 4xx)", async () => {
  for (const status of [300, 500]) {
    const handler = (q, s) => { if (q.method === "POST" && /\/file$/.test(q.url)) { s.writeHead(status).end(); return; } goodSrv(q, s); };
    await withServer(handler, async (base) => {
      await assert.rejects(() => run(base), (e) => new RegExp(`POST .* expected a 4xx, got ${status}`).test(e.message));
    });
  }
});

test("Q-889 mutants: path-variant status bounds are pinned (3xx and 5xx are not refusals)", async () => {
  const cases = [
    [(q) => /\/file\/$/.test(q.url), 300, /path variant \(trailing slash\) without a token/],
    [(q) => /\/FILE$/.test(q.url), 500, /path variant \(upper-case file\) without a token/],
  ];
  for (const [match, status, re] of cases) {
    const handler = (q, s) => { if (q.method === "GET" && match(q) && !q.headers.authorization) { s.writeHead(status).end(); return; } goodSrv(q, s); };
    await withServer(handler, async (base) => { await assert.rejects(() => run(base), re); });
  }
});

test("Q-889 mutant: a path variant that serves 200 to the non-reviewer token is refused", () => withServer((q, s) => {
  if (q.method === "GET" && /\/file\/$/.test(q.url) && q.headers.authorization === "Bearer app") { s.writeHead(200, { "content-type": "application/pdf" }).end(bytes); return; }
  goodSrv(q, s);
}, async (base) => { await assert.rejects(() => run(base), /path variant \(trailing slash\) with a non-reviewer token/); }));

test("Q-889 mutant: the content-type check is anchored at the start of the header", () => withServer((q, s) => {
  if (q.method === "GET" && exactKind0(q) && q.headers.authorization === "Bearer rev") { s.writeHead(200, { "content-type": "text/plain; note=application/pdf" }).end(bytes); return; }
  goodSrv(q, s);
}, async (base) => { await assert.rejects(() => run(base), /content-type/); }));

test("Q-889 L-1: every kind must be a non-empty string and nonReviewerToken must be a non-blank string", () => withServer(good, async (base) => {
  for (const badKinds of [[""], [null], ["SYNDICATE_CARD", 42]]) {
    await assert.rejects(() => checkReviewerDocumentFiles({ base, token: "rev", nonReviewerToken: "app", verificationId: "v1", kinds: badKinds }), /kinds/);
  }
  for (const badToken of [" ", 123, {}]) {
    await assert.rejects(() => checkReviewerDocumentFiles({ base, token: "rev", nonReviewerToken: badToken, verificationId: "v1", kinds: KINDS }), /nonReviewerToken/);
  }
}));

test("Q-889 L-1: a non-PDF application/* content type is refused", () => withServer((q, s) => {
  if (q.method === "GET" && exactKind0(q) && q.headers.authorization === "Bearer rev") { s.writeHead(200, { "content-type": "application/json" }).end(bytes); return; }
  goodSrv(q, s);
}, async (base) => { await assert.rejects(() => run(base), /content-type/); }));

test("Q-889 L-1: the never-uploaded kind must answer exactly 404 (403 or 200 are refused)", async () => {
  for (const status of [403, 200]) {
    const handler = (q, s) => {
      if (q.method === "GET" && /NOT_UPLOADED_KIND\/file$/.test(q.url)) {
        if (q.headers.authorization === "Bearer app") { s.writeHead(403).end(); return; }
        if (status === 200) { s.writeHead(200, { "content-type": "application/pdf" }).end(bytes); } else { s.writeHead(status).end(); }
        return;
      }
      goodSrv(q, s);
    };
    await withServer(handler, async (base) => { await assert.rejects(() => run(base), /never-uploaded kind .* expected 404/); });
  }
});
