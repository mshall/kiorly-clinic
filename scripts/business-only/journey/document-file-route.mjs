/**
 * Q-787 R8 (agent-side half): the platform reviewer's document file route returns the exact fixture bytes. Scratch or local use only; synthetic data; no secret is printed
 * (the token is only sent as a header). The route is `GET /admin/platform/verifications/:id/documents/:kind/file`. The founder review screen opens the same bytes as a
 * browser blob (`platform-verification-review-dialog.tsx` `openDoc`); how a browser renders a 47-byte pseudo-PDF is NOT checked here and stays UNVERIFIED.
 * `lib.mjs` `Http.call` reads the body as text, so this helper uses `fetch` directly to compare raw bytes.
 */
import crypto from "node:crypto";
import { FIXTURE_DOCUMENT_TEXT } from "./document-fixture.mjs";

const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const expected = Buffer.from(FIXTURE_DOCUMENT_TEXT);
const fail = (m) => { throw new Error(m); };

async function get(base, verificationId, kind, token) {
  const res = await fetch(`${base}/admin/platform/verifications/${verificationId}/documents/${kind}/file`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { res, body: Buffer.from(await res.arrayBuffer()) };
}

/** Returns `{ files: [{ kind, status, length, sha256, contentType }], expectedSha256 }`; throws on the first deviation. */
export async function checkReviewerDocumentFiles({ base, token, verificationId, kinds, skipNeverUploaded = false }) {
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
  if (!skipNeverUploaded) {
    const never = await get(base, verificationId, "NOT_UPLOADED_KIND", token);
    if (never.res.status !== 404) fail(`review file for a never-uploaded kind NOT_UPLOADED_KIND: expected 404, got ${never.res.status}`);
  }
  return { files, expectedSha256: sha(expected) };
}
