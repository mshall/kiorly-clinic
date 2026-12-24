import { applyPayStatus, type CollectionRecord, type CollectionRepo } from "./collection.core";
import { PayError, type PayPort } from "./pay-port";
import type { InstalmentPlan } from "./instalment-schedule.core";

export type ReconcileFinding =
  | { kind: "OWNER_UNREACHABLE"; key: string }
  | { kind: "AMOUNT_MISMATCH"; key: string; recordMinor: number; ownerMinor: number }
  | { kind: "MISSING_PAY_ID"; key: string }
  | { kind: "MIXED_MERCHANT_MODEL"; planId: string; models: string[] }
  | { kind: "STATE_DRIFT"; planId: string; seq: number; instalment: string; record: string };

export type ReconcileReport = Readonly<{
  checked: number;
  applied: number;
  /** Counts grouped by merchant model (D2 memo PR-10: two paths, group by model). */
  byMerchantModel: Readonly<Record<string, { records: number; succeededMinor: number }>>;
  findings: readonly ReconcileFinding[];
}>;

/**
 * Reconciliation hook against the Pay owner (mock PSP in synthetic runs). Fail closed: an unreachable or unknown owner leaves
 * the record as it is and reports a finding; it never turns an unknown into a success or a new attempt.
 */
export async function reconcile(plans: ReadonlyMap<string, InstalmentPlan>, repo: CollectionRepo, pay: PayPort): Promise<{ plans: Map<string, InstalmentPlan>; report: ReconcileReport }> {
  const out = new Map(plans);
  const findings: ReconcileFinding[] = [];
  let applied = 0;
  const records = repo.all();

  for (const r of records) {
    if (r.status === "SUCCEEDED" || r.status === "FAILED") continue;
    if (!r.payId) { if (r.status !== "REQUESTED") findings.push({ kind: "MISSING_PAY_ID", key: r.key }); continue; }
    const plan = out.get(r.planId);
    if (!plan) continue;
    try {
      const s = await pay.getStatus(r.payId);
      if (s.status === "SUCCEEDED" && s.amountMinor !== r.amountMinor) findings.push({ kind: "AMOUNT_MISMATCH", key: r.key, recordMinor: r.amountMinor, ownerMinor: s.amountMinor });
      const res = applyPayStatus(plan, r, s.status, repo, s.amountMinor);
      if (res.record.status !== r.status) applied++;
      out.set(r.planId, res.plan);
    } catch (e) {
      if (e instanceof PayError) findings.push({ kind: "OWNER_UNREACHABLE", key: r.key });
      else throw e;
    }
  }

  const byMerchantModel: Record<string, { records: number; succeededMinor: number }> = {};
  const modelsByPlan = new Map<string, Set<string>>();
  for (const r of repo.all()) {
    const g = (byMerchantModel[r.merchantModel] ??= { records: 0, succeededMinor: 0 });
    g.records++;
    if (r.status === "SUCCEEDED") g.succeededMinor += r.amountMinor;
    (modelsByPlan.get(r.planId) ?? modelsByPlan.set(r.planId, new Set()).get(r.planId)!).add(r.merchantModel);
  }
  for (const [planId, models] of modelsByPlan) if (models.size > 1) findings.push({ kind: "MIXED_MERCHANT_MODEL", planId, models: [...models].sort() });

  for (const r of repo.all()) {
    const plan = out.get(r.planId);
    const ins = plan?.instalments.find((x) => x.seq === r.seq);
    if (ins && r.status === "SUCCEEDED" && ins.state !== "COLLECTED") findings.push({ kind: "STATE_DRIFT", planId: r.planId, seq: r.seq, instalment: ins.state, record: r.status });
  }
  return { plans: out, report: { checked: records.length, applied, byMerchantModel, findings } };
}
