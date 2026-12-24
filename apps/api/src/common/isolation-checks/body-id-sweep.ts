// AH-C6 T-02: body/query foreign-id sweep, discovery half. Pure functions over the committed OpenAPI document and
// prisma/schema.prisma text. No database, no runtime import. The integration half is
// `apps/api/src/e03b-body-id-sweep.integration.test.ts`; both consume THIS inventory, so a new route that accepts a
// tenant-owned id in its body or query is swept automatically, and one whose id field cannot be mapped to a model
// fails `body-id-sweep.node.test.ts` until it is mapped or (shrink-only) allow-listed with a reason.

export type IdLocation = "body" | "query";
export interface IdField { location: IdLocation; /** dotted path inside the body, or the query parameter name */ path: string; name: string }
export interface SweepOp { method: string; path: string; fields: IdField[] }
export interface ModelInfo { name: string; tenantKeyed: boolean }

type Schema = { $ref?: string; type?: string; properties?: Record<string, Schema>; items?: Schema; allOf?: Schema[]; oneOf?: Schema[]; anyOf?: Schema[]; required?: string[]; enum?: unknown[]; format?: string; minimum?: number; additionalProperties?: boolean | Schema };
export interface OpenApiDoc { paths: Record<string, Record<string, { parameters?: { name: string; in: string }[]; requestBody?: { content?: Record<string, { schema?: Schema }> } } | undefined>>; components?: { schemas?: Record<string, Schema> } }

export const ID_NAME = /(^id$|Ids?$)/;
const MUTATING = ["post", "put", "patch", "delete"] as const;
const ALL = ["get", ...MUTATING] as const;

export function resolve(doc: OpenApiDoc, s: Schema | undefined): Schema | undefined {
  let cur = s; let guard = 0;
  while (cur?.$ref && guard++ < 10) cur = doc.components?.schemas?.[cur.$ref.split("/").pop()!];
  return cur;
}

function collect(doc: OpenApiDoc, s: Schema | undefined, prefix: string, depth: number, out: IdField[]): void {
  const r = resolve(doc, s);
  if (!r || depth > 4) return;
  if (r.type === "array" || r.items) { collect(doc, r.items, prefix, depth + 1, out); return; }
  for (const [k, v] of Object.entries(r.properties ?? {})) {
    if (ID_NAME.test(k)) out.push({ location: "body", path: prefix + k, name: k });
    else collect(doc, v, `${prefix}${k}.`, depth + 1, out);
  }
  for (const x of [...(r.allOf ?? []), ...(r.oneOf ?? []), ...(r.anyOf ?? [])]) collect(doc, x, prefix, depth + 1, out);
}

/** Every operation that accepts an id-shaped field (`id`, `*Id`, `*Ids`) in its JSON body or query string. Sorted, stable. */
export function discoverIdOps(doc: OpenApiDoc): SweepOp[] {
  const ops: SweepOp[] = [];
  for (const [path, item] of Object.entries(doc.paths)) {
    for (const m of ALL) {
      const op = item[m]; if (!op) continue;
      const fields: IdField[] = [];
      for (const p of op.parameters ?? []) if (p.in === "query" && ID_NAME.test(p.name)) fields.push({ location: "query", path: p.name, name: p.name });
      if (m !== "get") collect(doc, op.requestBody?.content?.["application/json"]?.schema, "", 0, fields);
      const seen = new Set<string>();
      const uniq = fields.filter((f) => { const k = `${f.location}:${f.path}`; if (seen.has(k)) return false; seen.add(k); return true; });
      if (uniq.length) ops.push({ method: m.toUpperCase(), path, fields: uniq });
    }
  }
  return ops.sort((a, b) => (a.path + a.method).localeCompare(b.path + b.method));
}

export function parseModels(schemaText: string): Map<string, ModelInfo> {
  const out = new Map<string, ModelInfo>();
  for (const m of schemaText.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) out.set(m[1]!.toLowerCase(), { name: m[1]!, tenantKeyed: /^\s*tenantId\s/m.test(m[2]!) });
  return out;
}

/** Names that mean "a staff user" or "a clinic" in this schema (there are no Clinician or Branch models). */
const SYNONYM: Record<string, string> = { clinician: "user", doctor: "user", physician: "user", staff: "user", practitioner: "user", assignee: "user", branch: "clinic", type: "appointmenttype", catalogitem: "servicecatalogitem", series: "appointmentseries", nurse: "user", actor: "user", territory: "bgterritory", lead: "bglead", opportunity: "bgopportunity", hold: "slothold", paymentmethod: "kiorlypaymentmethod", libraryitem: "exerciselibraryitem", scopenode: "orgstructurenode", preferredlab: "labdirectoryentry", batch: "claimbatch", proposal: "claimremittanceproposal", visit: "appointment", booking: "appointment", rx: "prescription", order: "laborder" };

const splitCamel = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().split(" ");

/** Candidate model names for a field, most specific first: whole name, then every camelCase suffix, each with its synonym. */
export function candidateModels(field: string, pathBefore: string): string[] {
  const base = field.replace(/Ids?$/, "");
  const cand: string[] = [];
  if (base && base.toLowerCase() !== "id") {
    const parts = splitCamel(base);
    for (let i = 0; i < parts.length; i++) { const suf = parts.slice(i).join(""); cand.push(suf, SYNONYM[suf] ?? ""); }
  }
  const seg = pathBefore.split("/").filter((s) => s && !s.startsWith("{")).pop()?.replace(/[^a-z]/gi, "").toLowerCase() ?? "";
  if (/^id$/i.test(field) || cand.length === 0) for (const s of [seg, seg.replace(/ies$/, "y"), seg.replace(/s$/, ""), seg.replace(/es$/, "")]) cand.push(s, SYNONYM[s] ?? "");
  return cand.filter(Boolean);
}

export type FieldClass =
  | { kind: "tenant-model"; model: string }
  | { kind: "global-model"; model: string }
  | { kind: "unmapped" };

export function classifyField(f: IdField, opPath: string, models: Map<string, ModelInfo>): FieldClass {
  for (const c of candidateModels(f.name, opPath)) {
    const m = models.get(c);
    if (m) return m.tenantKeyed ? { kind: "tenant-model", model: m.name } : { kind: "global-model", model: m.name };
  }
  return { kind: "unmapped" };
}

import { UNMAPPED_ALLOWLIST } from "./body-id-sweep-allowlist";
export { UNMAPPED_ALLOWLIST, UNMAPPED_ALLOWLIST_CEILING } from "./body-id-sweep-allowlist";

/** The model whose B-tenant row ids the sweep injects for this field: tenant-keyed models, plus Tenant itself (a body `tenantId` is the sharpest foreign id). */
export function sweepModel(c: FieldClass): string | undefined {
  if (c.kind === "tenant-model") return c.model;
  if (c.kind === "global-model" && c.model === "Tenant") return c.model;
  return undefined;
}

export interface GateInput { ops: SweepOp[]; models: Map<string, ModelInfo>; allowlist?: ReadonlyArray<{ key: string; reason: string }> }
/** Violations: an unmapped id field not on the allow-list (new route without coverage), and stale allow-list entries (mapped or gone: remove them). */
export function gateViolations({ ops, models, allowlist = UNMAPPED_ALLOWLIST }: GateInput): string[] {
  const allowed = new Set(allowlist.map((a) => a.key));
  const unmapped = new Set<string>(); const out: string[] = [];
  for (const o of ops) for (const f of o.fields) {
    if (classifyField(f, o.path, models).kind !== "unmapped") continue;
    const k = opKey(o.method, o.path, f.path); unmapped.add(k);
    if (!allowed.has(k)) out.push(`NEW uncovered id field (map it in body-id-sweep.ts, never add to the allow-list for convenience): ${k}`);
  }
  for (const a of allowlist) if (!unmapped.has(a.key)) out.push(`STALE allow-list entry (now mapped or route gone, delete it and lower the ceiling): ${a.key}`);
  return out;
}

export const opKey = (method: string, path: string, field: string) => `${method} ${path} :: ${field}`;

// ---------------------------------------------------------------------------------------------------------------- body builder
export interface BodyCtx {
  doc: OpenApiDoc;
  /** value for an id field that is NOT the injected one: the caller's own id of that model when known */
  ownId: (model: string | undefined, field: string) => string;
  classify: (fieldName: string) => string | undefined;
}

/** A schema-valid-ish synthetic JSON body: required fields filled, the injected field set to `foreign`. */
export function buildBody(ctx: BodyCtx, s: Schema | undefined, injectPath: string, foreign: string, prefix = "", depth = 0): unknown {
  const r = resolve(ctx.doc, s);
  if (!r || depth > 5) return {};
  if (r.type === "array") return [buildBody(ctx, r.items, injectPath, foreign, prefix, depth + 1)];
  const merged: Schema = { ...r, properties: { ...(r.properties ?? {}) }, required: [...(r.required ?? [])] };
  for (const x of [...(r.allOf ?? []), ...(r.oneOf ?? []).slice(0, 1), ...(r.anyOf ?? []).slice(0, 1)]) {
    const rx = resolve(ctx.doc, x);
    if (rx) { Object.assign(merged.properties!, rx.properties ?? {}); merged.required!.push(...(rx.required ?? [])); }
  }
  const body: Record<string, unknown> = {};
  const injectHere = injectPath.startsWith(prefix) ? injectPath.slice(prefix.length) : undefined;
  for (const [k, v] of Object.entries(merged.properties!)) {
    const here = `${prefix}${k}`;
    const isInject = here === injectPath;
    const onPath = injectHere !== undefined && injectHere.startsWith(`${k}.`);
    if (isInject) { body[k] = (resolve(ctx.doc, v)?.type === "array") ? [foreign] : foreign; continue; }
    if (!merged.required!.includes(k) && !onPath) continue;
    body[k] = synth(ctx, v, k, injectPath, foreign, `${here}.`, depth + 1);
  }
  return body;
}

function synth(ctx: BodyCtx, s: Schema | undefined, name: string, injectPath: string, foreign: string, prefix: string, depth: number): unknown {
  const r = resolve(ctx.doc, s);
  if (!r) return "x";
  if (r.enum?.length) return r.enum[0];
  if (r.type === "array") return [r.items && ID_NAME.test(name) ? ctx.ownId(ctx.classify(name), name) : synth(ctx, r.items, name, injectPath, foreign, prefix, depth + 1)];
  if (r.type === "object" || r.properties || r.allOf || r.oneOf || r.anyOf) return buildBody(ctx, r, injectPath, foreign, prefix, depth);
  if (r.type === "boolean") return false;
  if (r.type === "integer" || r.type === "number") return Math.max(1, r.minimum ?? 1);
  if (ID_NAME.test(name)) return ctx.ownId(ctx.classify(name), name);
  if (r.format === "date-time") return "2030-01-01T10:00:00.000Z";
  if (r.format === "date") return "2030-01-01";
  if (r.format === "email") return "w152-synthetic@example.test";
  if (r.format === "uuid") return "00000000-0000-4000-8000-000000000001";
  return "x";
}
