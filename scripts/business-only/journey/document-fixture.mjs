/**
 * S04 provider half (W529): a synthetic applicant (PHYSICIAN of the `[TEST_ONLY]` fixture organisation, see kx-test-only-plan.seed.ts) uploads synthetic
 * documents, submits for verification and lands in PENDING; the platform review queue is refused to the provider. The REVIEW decision itself needs a
 * platform super admin, a privileged human identity with step-up MFA: on TEST it stays a human step and this function never performs it. Locally (run.mjs)
 * a synthetic reviewer without MFA exists and the caller passes `review` to complete the loop.
 * Public routes only. The fixture documents are a few synthetic bytes, never a real document.
 */
import { check, expectStatus } from "./lib.mjs";

export const APPLICANT_EMAIL = "applicant@kx-test-only.kiorly.test";

export async function runDocumentSubmission({ makeHttp, email = APPLICANT_EMAIL, password, stamp, review }) {
  const http = makeHttp();
  const login = expectStatus(await http.call("POST", "/auth/login", { email, password }), 200, "applicant login");
  http.token = login.accessToken;
  const fd = () => { const f = new FormData(); f.append("file", new Blob(["%PDF-1.4 synthetic fixture, not a real document"], { type: "application/pdf" }), "synthetic-card.pdf"); return f; };
  check((await http.call("POST", "/clinicians/me/verification/documents/NOT_A_KIND", fd())).status === 400, "an unknown document kind must be 400");
  for (const kind of ["SYNDICATE_CARD", "SPECIALTY_CERTIFICATE"]) expectStatus(await http.call("POST", `/clinicians/me/verification/documents/${kind}`, fd()), 201, `upload ${kind}`);
  const sub = expectStatus(await http.call("POST", "/clinicians/me/verification", { syndicateNumber: `SYN-${stamp}`, specialty: "GENERAL_MEDICINE", nationalId: "29001011234567", submit: true }), 201, "submit");
  check(sub.status === "PENDING", `a submitted verification must be PENDING, got ${sub.status}`);
  check((await http.call("GET", "/admin/platform/verifications")).status === 403, "a provider must not list the platform review queue");
  if (!review) return `synthetic documents uploaded, submitted, PENDING, review queue refused to the provider; the review decision is a human platform step (privileged MFA): NOT performed`;
  await review(sub.id);
  const mine = expectStatus(await http.call("GET", "/clinicians/me/verification"), 200, "own verification");
  check(mine.status === "VERIFIED", `expected VERIFIED after review, got ${mine.status}`);
  return "synthetic documents uploaded, submitted, queue refused to the provider, reviewer approved, provider VERIFIED";
}
