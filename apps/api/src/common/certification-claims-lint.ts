/**
 * Certification-claims lint (G01 security-privacy lane, "no unsupported certification claims").
 * A line that names a security, privacy or medical-device framework AND asserts certification, compliance, accreditation or approval, in English, French,
 * Spanish or Arabic, with no negation or readiness qualifier, is a violation unless an allowlist entry points at a real evidence file.
 * Pure over text. The allowlist is empty today: no certificate exists, so no unqualified claim may be published. Qualified statements such as
 * "alignment, not a certification" and "readiness for ISO 27001" pass. This lint is advice about wording only; it is not legal review.
 */
export type ClaimAllow = { file: string; contains: string; evidencePath: string };

const FRAMEWORK = new RegExp(
  [
    "iso[ \\/-]?(?:iec[ \\/-]?)?(?:27001|27017|27018|27701|27799|13485|9001|42001|14971|62304)",
    "soc[ -]?[123]\\b",
    "hipaa",
    "hitrust",
    "pci[ -]?dss",
    "cyber essentials",
    "fedramp",
    "gdpr",
    "fda[ -](?:approved|cleared|registered)",
    "\\bfda\\b",
    "ce[ -]?mark(?:ed|ing)?",
    "\\bmdr\\b",
    "nabidh",
    "\\bjci\\b",
    "cbahi",
    "\\bnca[ -]ecc\\b",
    "\\bhl7 (?:certified|conformance)\\b",
  ].join("|"),
  "i",
);
const ASSERTION = /(certified|certification|accredited|accreditation|attested|attestation|compliant|compliance|conformant|cleared|approved|authori[sz]ed|audited|passed|conforme|certifi[ée]e?s?|homologu[ée]e?s?|accr[ée]dit[ée]e?s?|certificad[oa]s?|acreditad[oa]s?|cumple|aprobad[oa]s?|معتمد\S*|حاصل\S* على|متوافق\S* مع|مطابق\S*|مُعتمد\S*|شهادة)/i;
const QUALIFIER = /(\bnot\b|\bno\b|\bnever\b|\bnon[- ]|n['’]|\bne\b|\bpas\b|aucun\S*|\bsans\b|\bsin\b|ning[uú]n\S*|\bnunca\b|\bwithout\b|\bunless\b|\bif\b|\bwhether\b|\buntil\b|\bpending\b|\bplanned\b|\bplanning\b|\bpreparing\b|\bprepare\w*\b|\btoward\w*\b|\bsupport\w* (?:your|their|a|the) \w+ ?\w* (?:with|for)\b|\bready\b|\breadiness\b|\balign\w*\b|\bmapp\w*\b|\broadmap\b|\bframework\b|\bchecklist\b|\bscope\b|\brequire\w*\b|\bexternal audit\b|\bdo not\b|\bdon't\b|\bcannot\b|\bmust\b|\bshould\b|\bneeds?\b|\bgate\b|\bUNVERIFIED\b|\bUNTESTED\b|لا |ليس|غير |بدون|لم |دون |قيد |جاهزية|مواءمة|خريطة|يجب|إلى أن|ما لم|\bavant\b|\bpr[ée]par\w*|\bseront\b|\bfuturo\b|\bfutur\w*\b|\bpr[oó]ximamente\b|\bpendiente\b|\bantes de\b)/i;

export function findCertificationClaims(file: string, text: string): string[] {
  const out: string[] = [];
  text.split("\n").forEach((line, i) => {
    if (!FRAMEWORK.test(line) || !ASSERTION.test(line) || QUALIFIER.test(line)) return;
    out.push(`${file}:${i + 1}: unqualified certification or compliance claim: ${line.trim().slice(0, 140)}`);
  });
  return out;
}

/** Drops violations covered by an allowlist entry, but only when the evidence file exists. Entries without real evidence leave the violation in place. */
export function applyClaimAllowlist(violations: string[], allow: readonly ClaimAllow[], fileExists: (p: string) => boolean): string[] {
  return violations.filter((v) => !allow.some((a) => v.startsWith(a.file + ":") && v.includes(a.contains) && a.evidencePath.trim() !== "" && fileExists(a.evidencePath)));
}
