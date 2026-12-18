/**
 * Control-plane adoption safety diff (read-only, no network, no database, no secrets).
 *
 * For every flag in the Clinic registry it computes the effective value for an organisation that has no org-level
 * switch (a) while Clinic is UNMANAGED (today's pilot: code defaults + legacy local global/market layers) and
 * (b) once Clinic is MANAGED by the Control Center (platform flag-catalogue + a state you supply). It prints the
 * flags whose value would flip. Both modes use the real Clinic resolution rules (feature-flag-resolution.ts); the two
 * layer rules mirror FeatureFlagsService.layerValues / evalKey (unmanaged unlock sets, legacy layers, snapshot layers).
 *
 * Usage (from the Clinic repo root, with a checkout of the platform repo available):
 *   CP_CATALOGUE=/abs/path/to/kiorly-marketplace/apps/api/src/control-plane/flag-catalogue.ts \
 *   npx tsx scripts/flag-adoption-diff.mts [--state state.json] [--legacy legacy.json] [--out result.json]
 *
 * state.json  = what the control plane holds for this product: { "gates": ["key", ...], "globalOff": ["key", ...], "orgOff": ["key", ...],
 *               "marketOff": { "EG": ["key", ...] } }  (keys as Control Center shows them; kiorly.* or kiorex.*).
 *               Default = a control plane with no gate recorded and no OFF value (the safe worst case).
 * legacy.json = the pilot's LOCAL layers (read-only export by the operator): { "global": { "card_payments": true, ... },
 *               "marketEG": { "whatsapp_reminders": false, ... } }. Default = the migration seeds (everything ON, Egypt whatsapp_reminders OFF).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { CLINIC_FLAG_DEFINITIONS, CLINIC_FLAG_KEYS, FEATURE_FLAG_KEYS, getFlagDefinition } from "../apps/api/src/feature-flags/feature-flag-keys";
import { resolveFlag, type FlagValue } from "../apps/api/src/feature-flags/feature-flag-resolution";

type Cat = { key: string; product: string; class: string; scopes: string[]; dependsOn: string[]; launchLocked?: boolean; moneyPath?: boolean; gateIds?: string[] };
type State = { gates?: string[]; globalOff?: string[]; orgOff?: string[]; marketOff?: Record<string, string[]> };
type Legacy = { global?: Record<string, boolean>; marketEG?: Record<string, boolean> };

const arg = (n: string) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };
const cpPath = process.env.CP_CATALOGUE;
if (!cpPath) throw new Error("Set CP_CATALOGUE to the platform flag-catalogue.ts path");
const cp: any = await import(pathToFileURL(cpPath).href);
const CATALOGUE: Cat[] = cp.FLAG_CATALOGUE;
const wire: (k: string) => string = cp.wireFlagKey; // legacy kiorex.* names on the wire (current default)
const canon: (k: string) => string = cp.canonicalFlagKey;
const state: State = arg("--state") ? JSON.parse(readFileSync(arg("--state")!, "utf8")) : {};
const legacy: Legacy = arg("--legacy") ? JSON.parse(readFileSync(arg("--legacy")!, "utf8")) : {};
const gates = new Set((state.gates ?? []).map(canon));
const gOff = new Set((state.globalOff ?? []).map(canon));
const mOff = new Set(((state.marketOff ?? {}).EG ?? []).map(canon));

// ---- snapshot content the control plane would serve for product kiorly-clinic (flags.service.ts snapshot()) ----
const byKey = new Map(CATALOGUE.map((d) => [d.key, d]));
const own = CATALOGUE.filter((d) => ["kiorly-clinic", "all", "kiorly-nurse", "kiorly-dental"].includes(d.product)).map((d) => d.key);
const include = new Set<string>();
const visit = (k: string) => { if (include.has(k) || !byKey.has(k)) return; include.add(k); byKey.get(k)!.dependsOn.forEach((p) => visit(canon(p))); };
own.forEach(visit);
type Snap = { launchLocked: boolean; gateSatisfied: boolean; global: "OFF" | null; marketEG: "OFF" | null; dependsOn: string[]; moneyPath: boolean; cls: string };
const snap = new Map<string, Snap>();
for (const k of include) {
  const d = byKey.get(k)!;
  const needs = d.gateIds?.length ? d.gateIds : null;
  snap.set(wire(k), {
    launchLocked: !!d.launchLocked,
    gateSatisfied: !d.launchLocked ? false : gates.has(k), // gate evidence is recorded per flag key by a human; empty = unsatisfied
    global: gOff.has(k) ? "OFF" : null,
    marketEG: mOff.has(k) ? "OFF" : null,
    dependsOn: d.dependsOn.map((x) => wire(canon(x))),
    moneyPath: !!d.moneyPath,
    cls: d.class,
  });
  void needs;
}
const snapKey = (k: string) => snap.get(k) ?? snap.get(wire(canon(k)));

// ---- Clinic unmanaged unlock sets (copied from FeatureFlagsService; keep in sync) ----
const UNMANAGED_DEFAULT_ON = new Set(["clinic.ops_depth_v4", "clinic.branch_hours_v2", "clinic.patient_profile_v2", "clinic.insurance_v2", "clinic.invoice_lifecycle", "clinic.accountant_export", "clinic.credential_expiry_v2", "clinic.data_retention_v2", "clinic.workflow_automation", "clinic.prearrival_checkin", "clinic.queue_display_v2", "clinic.onboarding_provider_policy", "clinic.onboarding_engine", "clinic.credential_events", "clinic.org_import_receiver", "clinic.enterprise_org", "clinic.patient_crm_v1", "clinic.enterprise_mpi", "clinic.enterprise_interop", "clinic.business_growth_v1", "clinic.migration_hub_v1"]);
const KEEP_LOCKED = new Set(["clinic.ai_scribe", "clinic.whatsapp_ai_receptionist", "clinic.health_twin_marks", "clinic.kiorly_pay_gateway", "clinic.kiorly_pay_deposits", "clinic.pay_collections", "clinic.session_plans", "dental.kiorly_pay", "dental.messaging", "dental.comms_via_hub", "clinic.comms_via_hub", "clinic.continuity_events", "clinic.rx_clarification", "clinic.agency_requests"]);
const unlock = (key: string, def: { class: string }) => !KEEP_LOCKED.has(key) && def.class !== "AI" && (UNMANAGED_DEFAULT_ON.has(key) || def.class === "Module" || def.class === "Commercial");

const legacyGlobal = (k: string): FlagValue => (legacy.global?.[k] === false ? "OFF" : null);
const legacyMarket = (k: string): FlagValue => {
  const v = legacy.marketEG && k in legacy.marketEG ? legacy.marketEG[k] : k === "whatsapp_reminders" ? false : null; // seed: Egypt whatsapp_reminders OFF
  return v === false ? "OFF" : v === true ? "ON" : null;
};

function evalKey(key: string, managed: boolean, path: string[] = []): { effective: boolean; source: string } {
  if (path.includes(key)) return { effective: false, source: "dependency" };
  const def = getFlagDefinition(key);
  const s = managed ? snapKey(key) : undefined;
  let g: FlagValue = null; let m: FlagValue = null;
  if (managed) { if (s) { if (s.global === "OFF") g = "OFF"; if (s.marketEG === "OFF") m = "OFF"; } }
  else if (CLINIC_FLAG_KEYS.includes(key)) { g = legacyGlobal(key); m = legacyMarket(key); }
  const orgOff = managed && s && (state.orgOff ?? []).map(canon).includes(canon(key));
  const o: FlagValue = orgOff ? "OFF" : null;
  let launchLocked = (def?.launchLocked ?? false) || s?.launchLocked === true;
  let gateSatisfied = s?.gateSatisfied === true;
  if (!managed && def?.launchLocked && unlock(key, def)) { launchLocked = false; gateSatisfied = true; }
  const deps = def?.dependsOn ?? s?.dependsOn ?? [];
  const parents = deps.map((p) => { const r = evalKey(p, managed, [...path, key]); return { key: p, effective: r.effective }; });
  const r = resolveFlag({ globalValue: g, marketValue: m, orgValue: o, planEntitled: true, launchLocked, gateSatisfied, parents });
  return { effective: r.effective, source: r.source };
}

const MONEY = /(card_payments|fawry|instapay|commission|kiorly_pay|pay_|deposit|payment|billing|settlement|invoice|accountant)/;
const AI = /(^|[._])(ai|scribe|health_twin)/;
const MSG = /(whatsapp|messag|comms|sms)/;
const rows = CLINIC_FLAG_DEFINITIONS.filter((d) => !d.keyPattern).map((d) => {
  const un = evalKey(d.key, false); const mg = evalKey(d.key, true); const s = snapKey(d.key);
  const flip = un.effective === mg.effective ? "SAME" : !un.effective && mg.effective ? "OFF_TO_ON" : "ON_TO_OFF";
  const category = [MONEY.test(d.key) || s?.moneyPath ? "money" : "", AI.test(d.key) ? "ai" : "", MSG.test(d.key) ? "messaging" : "", d.launchLocked ? "launch-locked" : ""].filter(Boolean).join(",");
  return { key: d.key, class: d.class, launchLocked: d.launchLocked, inControlPlane: !!s, cpLocked: s?.launchLocked ?? null, unmanaged: un.effective, unmanagedSource: un.source, managed: mg.effective, managedSource: mg.source, flip, category, legacy: (FEATURE_FLAG_KEYS as readonly string[]).includes(d.key) };
});
const sum = (f: string) => rows.filter((r) => r.flip === f).length;
console.log(JSON.stringify({ total: rows.length, same: sum("SAME"), offToOn: sum("OFF_TO_ON"), onToOff: sum("ON_TO_OFF"), notInControlPlane: rows.filter((r) => !r.inControlPlane).length, snapshotFlags: snap.size, gatesAssumed: [...gates], globalOffAssumed: [...gOff] }));
const out = arg("--out");
if (out) writeFileSync(out, JSON.stringify(rows, null, 2));
else console.log(JSON.stringify(rows.filter((r) => r.flip !== "SAME"), null, 1));
