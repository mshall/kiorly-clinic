/**
 * Q-787 R8 (agent-side half): the platform reviewer's document file route returns the exact fixture bytes. Scratch or local use only; synthetic data; no secret is printed
 * (the token is only sent as a header). The route is `GET /admin/platform/verifications/:id/documents/:kind/file`. The founder review screen opens the same bytes as a
 * browser blob (`platform-verification-review-dialog.tsx` `openDoc`); how a browser renders the minimal synthetic PDF is checked separately (Q-787 R8 candidate browser check), not here.
 * `lib.mjs` `Http.call` reads the body as text, so this helper uses `fetch` directly to compare raw bytes.
 */
import crypto from "node:crypto";
import { FIXTURE_DOCUMENT_TEXT } from "./document-fixture.mjs";

const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const expected = Buffer.from(FIXTURE_DOCUMENT_TEXT);
const fail = (m) => { throw new Error(m); };

const ROUTE = (verificationId, kind) => `/admin/platform/verifications/${verificationId}/documents/${kind}/file`;

/** One request, never following redirects (a 3xx is not a 200). A network error fails closed with a message that carries no URL and no token. */
async function send(base, path, token, method = "GET") {
  let res;
  try { res = await fetch(`${base}${path}`, { method, redirect: "manual", headers: token ? { authorization: `Bearer ${token}` } : {} }); }
  catch (e) { fail(`request failed (${method} ${path.replace(/^.*\/documents\//, "documents/")}): ${e?.cause?.code ?? e?.name ?? "network error"}`); }
  return { res, body: Buffer.from(await res.arrayBuffer()) };
}
const get = (base, verificationId, kind, token) => send(base, ROUTE(verificationId, kind), token);
const refused = (s) => s === 401 || s === 403;

/**
 * Returns `{ files: [{ kind, status, length, sha256, contentType }], expectedSha256 }`; throws on the first deviation.
 * Q-889 (PR 1067 review LOW-1/LOW-2): a check request needs at least one kind and an explicit non-reviewer token, so the
 * run cannot pass vacuously or silently skip the non-reviewer refusal check while claiming it was done.
 */
export async function checkReviewerDocumentFiles({ base, token, verificationId, kinds, nonReviewerToken, skipNeverUploaded = false }) {
  if (!Array.isArray(kinds) || kinds.length === 0) fail("document kinds: at least one kind is required (an empty list would pass vacuously)");
  if (!kinds.every((k) => typeof k === "string" && k.length > 0)) fail("document kinds: every kind must be a non-empty string");
  if (typeof nonReviewerToken !== "string" || nonReviewerToken.trim() === "") fail("nonReviewerToken is required: the non-reviewer document check must not be skipped");
  const files = [];
  for (const kind of kinds) {
    const { res, body } = await get(base, verificationId, kind, token);
    if (res.status !== 200) fail(`review file ${kind}: expected 200, got ${res.status}`);
    if (body.length !== expected.length) fail(`review file ${kind}: length ${body.length}, expected ${expected.length}`);
    if (sha(body) !== sha(expected)) fail(`review file ${kind}: sha256 differs from the fixture bytes`);
    const contentType = res.headers.get("content-type") ?? "";
    if (!/^application\/pdf\b/i.test(contentType)) fail(`review file ${kind}: content-type ${contentType || "(none)"}, expected application/pdf`);
    files.push({ kind, status: res.status, length: body.length, sha256: sha(body), contentType });
  }
  const anon = await get(base, verificationId, kinds[0], null);
  if (anon.res.status !== 401 && anon.res.status !== 403) fail(`review file ${kinds[0]} without a token: expected 401 or 403, got ${anon.res.status}`);
  const other = await get(base, verificationId, kinds[0], nonReviewerToken);
  if (!refused(other.res.status)) fail(`review file ${kinds[0]} with a non-reviewer token: expected 401 or 403, got ${other.res.status}`);
  for (const method of ["POST", "PUT", "DELETE"]) {
    const w = await send(base, ROUTE(verificationId, kinds[0]), token, method);
    if (w.res.status < 400 || w.res.status > 499) fail(`${method} on the review file route: expected a 4xx, got ${w.res.status}`);
  }
  for (const [label, path] of [["trailing slash", `${ROUTE(verificationId, kinds[0])}/`], ["upper-case file", ROUTE(verificationId, kinds[0]).replace(/\/file$/, "/FILE")]]) {
    for (const [who, tok] of [["without a token", null], ["with a non-reviewer token", nonReviewerToken]]) {
      const v = await send(base, path, tok);
      if (v.res.status < 400 || v.res.status > 499) fail(`path variant (${label}) ${who}: expected a 4xx, got ${v.res.status}`);
    }
  }
  if (!skipNeverUploaded) {
    const never = await get(base, verificationId, "NOT_UPLOADED_KIND", token);
    if (never.res.status !== 404) fail(`review file for a never-uploaded kind NOT_UPLOADED_KIND: expected 404, got ${never.res.status}`);
  }
  return { files, expectedSha256: sha(expected) };
}
