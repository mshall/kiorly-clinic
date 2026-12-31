/**
 * S04 provider half (W529): a synthetic applicant (PHYSICIAN of the `[TEST_ONLY]` fixture organisation, see kx-test-only-plan.seed.ts) uploads synthetic
 * documents, submits for verification and lands in PENDING; the platform review queue is refused to the provider. The REVIEW decision itself needs a
 * platform super admin, a privileged human identity with step-up MFA: on TEST it stays a human step and this function never performs it. Locally (run.mjs)
 * a synthetic reviewer without MFA exists and the caller passes `review` to complete the loop.
 * Public routes only. The fixture documents are a few synthetic bytes, never a real document.
 */
import { check, expectStatus } from "./lib.mjs";

export const APPLICANT_EMAIL = "applicant@kx-test-only.kiorly.test";
/** Build a minimal STRUCTURALLY VALID synthetic PDF (one page, Helvetica text, correct object offsets, xref table, trailer and startxref) from ASCII text.
 *  Q-787 R8 candidate: the previous 47-byte pseudo-PDF (`%PDF-1.4 synthetic fixture, not a real document`) was opened by the review screen but Chromium's PDF viewer
 *  showed "Failed to load PDF document." (browser check 20261231T0906Z); this document is still synthetic text only and never a real document. */
export function syntheticPdf(text = "Synthetic fixture - not a real document") {
  const ascii = String(text).replace(/[^\x20-\x7e]/g, "?").replace(/[\\()]/g, (c) => `\\${c}`);
  const content = `BT /F1 12 Tf 24 80 Td (${ascii}) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 320 160] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(content, "utf8")} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  const byteLen = (t) => Buffer.byteLength(t, "utf8");
  let out = "%PDF-1.4\n";
  const offsets = [];
  objects.forEach((body, i) => { offsets.push(byteLen(out)); out += `${i + 1} 0 obj\n${body}\nendobj\n`; });
  const xrefOff = byteLen(out);
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) out += `${String(off).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOff}\n%%EOF\n`;
  return out;
}
/** The synthetic fixture document body (minimal valid PDF, one page of synthetic text). Q-787 R8 asserts the review file route returns exactly these bytes. */
export const FIXTURE_DOCUMENT_TEXT = syntheticPdf("Synthetic fixture - not a real document");

/**
 * `withNationalId: false` skips the national id field. MEASURED on the TEST Demo stack (25 Dec 2026): submitting WITH a national id answered 500 while the same submission
 * without it answered 201 PENDING; the encrypted-field path is not configured there (finding, recorded in the W529 separation page). A re-run finds the applicant already PENDING and reports it.
 * Q-785: when a national id is sent it is the marked synthetic value `SYN-NID-000000` (the DTO accepts any string up to 32 chars), never a
 * well-formed Egyptian id.
 */
export async function runDocumentSubmission({ makeHttp, email = APPLICANT_EMAIL, password, stamp, review, withNationalId = true }) {
  const http = makeHttp();
  const login = expectStatus(await http.call("POST", "/auth/login", { email, password }), 200, "applicant login");
  http.token = login.accessToken;
  const fd = () => { const f = new FormData(); f.append("file", new Blob([FIXTURE_DOCUMENT_TEXT], { type: "application/pdf" }), "synthetic-card.pdf"); return f; };
  check((await http.call("POST", "/clinicians/me/verification/documents/NOT_A_KIND", fd())).status === 400, "an unknown document kind must be 400");
  const before = await http.call("GET", "/clinicians/me/verification");
  if (before.status === 200 && ["PENDING", "VERIFIED"].includes(before.json?.status)) {
    check((await http.call("GET", "/admin/platform/verifications")).status === 403, "a provider must not list the platform review queue");
    return `applicant already ${before.json.status} from an earlier run (documents uploaded and submitted before); review queue refused to the provider; the review decision is a human platform step (privileged MFA): NOT performed`;
  }
  for (const kind of ["SYNDICATE_CARD", "SPECIALTY_CERTIFICATE"]) expectStatus(await http.call("POST", `/clinicians/me/verification/documents/${kind}`, fd()), 201, `upload ${kind}`);
  const sub = expectStatus(await http.call("POST", "/clinicians/me/verification", { syndicateNumber: `SYN-${stamp}`, specialty: "GENERAL_MEDICINE", ...(withNationalId ? { nationalId: "SYN-NID-000000" } : {}), submit: true }), 201, "submit");
  check(sub.status === "PENDING", `a submitted verification must be PENDING, got ${sub.status}`);
  check((await http.call("GET", "/admin/platform/verifications")).status === 403, "a provider must not list the platform review queue");
  if (!review) return `synthetic documents uploaded, submitted, PENDING, review queue refused to the provider; the review decision is a human platform step (privileged MFA): NOT performed`;
  await review(sub.id, http.token);
  const mine = expectStatus(await http.call("GET", "/clinicians/me/verification"), 200, "own verification");
  check(mine.status === "VERIFIED", `expected VERIFIED after review, got ${mine.status}`);
  return "synthetic documents uploaded, submitted, queue refused to the provider, reviewer approved, provider VERIFIED";
}
