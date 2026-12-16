/**
 * T3 (clinical, consent, financial, legal) copy is never served in French or Spanish until it is NATIVE_CRITICAL_APPROVED: users see the
 * approved English source instead (contract fallback policy, `_docs/i18n-fr-es/critical-keys.json` of the workspace). Port of
 * `platform/i18n/critical.ts` for surface `clinic-web`. French and Spanish catalogues still carry a MACHINE_DRAFT translation of these keys
 * so the review queue has something to approve; `filterCritical` keeps them out of the live resource store.
 *
 * Removing a key from the critical set needs the domain owner (clinical lead, finance, counsel): do not add exceptions here.
 */

/** Top-level namespaces (flattened) of the clinic-web surface. Inline module prefixes are added next to their documented names. */
const CLINIC_NAMESPACES = ["lab-orders", "radiology-referrals", "identity", "plan-billing", "pay", "credits", "labOrders", "radiologyReferrals", "pid", "planBilling"];

const TOKEN_CLASSES: Record<string, string[]> = {
  consent: ["consent", "guardian", "majority", "privacy", "terms", "gdpr", "erasure", "deletion", "withdraw"],
  financial: ["price", "pricing", "invoice", "refund", "billing", "payment", "pay", "receipt", "deposit", "fee", "charge", "balance", "statement", "settlement", "commission", "tax", "vat", "credit", "topup", "subscription", "quote", "amountdue"],
  clinical: ["diagnosis", "prescription", "rx", "erx", "dose", "dosage", "allergy", "emergency", "discharge", "finding", "findings", "laterality", "medication", "dispense", "specimen", "referral", "abnormal", "vitals", "result", "results", "critical"],
  legal: ["legal", "liability", "disclaimer", "licence", "license", "compliance"],
};

const flat = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Lowercase word tokens of a key: split on dots, dashes, underscores and camelCase boundaries. */
export function keyTokens(key: string): string[] {
  return key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
}

const NS_FLAT = new Set(CLINIC_NAMESPACES.map(flat));

export function isCriticalKey(key: string): boolean {
  const first = flat(key.split(".")[0] ?? "");
  if (NS_FLAT.has(first)) return true;
  const tokens = new Set(keyTokens(key));
  const stems = new Set([...tokens, ...[...tokens].map((t) => t.replace(/s$/, ""))]);
  for (const list of Object.values(TOKEN_CLASSES)) if (list.some((t) => stems.has(t))) return true;
  return false;
}

type Tree = { [k: string]: string | Tree };

/** Returns the catalogue without critical keys plus the count of held keys. `prefix` is the dotted path the object is merged under. */
export function filterCritical(tree: Tree, prefix = ""): { tree: Tree; held: number } {
  const out: Tree = {};
  let held = 0;
  for (const [k, v] of Object.entries(tree)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object") {
      const r = filterCritical(v, full);
      held += r.held;
      if (Object.keys(r.tree).length) out[k] = r.tree;
    } else if (isCriticalKey(full)) held += 1;
    else out[k] = v;
  }
  return { tree: out, held };
}
