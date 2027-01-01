/**
 * Op `demo.counts` (gap R11): a READ-ONLY, counts-only view of the designated TEST database for the kit properties E5, E6, I5, I6.
 * Output is counts, names and booleans only: applied migration names vs the repo heads (pending), table / column / type / constraint names, extension and
 * parameter names, one COUNT(*) per table, synthetic-vs-total counts for Tenant and User, and the DB role names. Never a row value, never a secret.
 * Every statement is checked against the fixed allowlist in counts-allowlist.mjs (exact text) BEFORE it reaches the connection; anything else is refused.
 * No I/O here: the caller injects `query(sql) -> rows` (the handler wraps a read-only transaction around it).
 */
import { createHash } from "node:crypto";
import { EXTRA_SQL, collect, isAllowedSql, toCount } from "./counts-allowlist.mjs";

export const COUNTS_OPERATION = "demo.counts";
export const COUNTS_SCHEMA = "kiorly-demo-counts/1";
const MIGRATION = /^[0-9]{14}_[A-Za-z0-9_]{1,128}$/;
const PARAM = /^[A-Za-z0-9_.]{1,80}$/;
const ROLE = /^[A-Za-z_][A-Za-z0-9_$-]{0,62}$/;
const EXTENSION = /^[A-Za-z_][A-Za-z0-9_-]{0,62}$/;

/** Wraps a raw runner so that any SQL outside the allowlist is refused without being sent. */
export const guardedQuery = (raw) => async (sql) => {
  if (!isAllowedSql(sql)) throw new Error("statement is not allowlisted");
  return raw(sql);
};

class Refusal extends Error {}
const refuse = (code) => { throw Object.assign(new Refusal(code), { code }); };
const onlyKeys = (row, keys) => row !== null && typeof row === "object" && !Array.isArray(row) && Object.keys(row).length === keys.length && keys.every((k) => Object.hasOwn(row, k));
const column = (rows, key, ok, code) => {
  if (!Array.isArray(rows) || rows.length === 0) refuse(code);
  return rows.map((r) => { if (!onlyKeys(r, [key]) || typeof r[key] !== "string" || !ok(r[key])) refuse(code); return r[key]; });
};
const single = (rows, code) => {
  if (!Array.isArray(rows) || rows.length !== 1 || !onlyKeys(rows[0], ["n"])) refuse(code);
  const n = toCount(rows[0].n);
  if (n === null) refuse(code);
  return n;
};

/** @returns {Promise<{ok:true,...}|{ok:false,refusals:{code:string}[]}>} messages never echo values */
export async function runCounts({ query, repoHeads, target }) {
  const q = guardedQuery(query);
  try {
    const schema = await collect(q, target);
    if (!schema.ok) return { ok: false, refusals: schema.refusals.map((r) => ({ code: r.code })) };
    const migRows = await q(EXTRA_SQL.migrations);
    if (!Array.isArray(migRows) || migRows.length === 0) refuse("MIGRATIONS_EMPTY");
    const applied = [];
    const failed = [];
    for (const r of migRows) {
      if (!onlyKeys(r, ["migration_name", "applied", "rolled_back"]) || typeof r.migration_name !== "string" || !MIGRATION.test(r.migration_name)
        || typeof r.applied !== "boolean" || typeof r.rolled_back !== "boolean") refuse("ROW_DATA");
      if (r.applied && !r.rolled_back) applied.push(r.migration_name); else failed.push(r.migration_name);
    }
    if (!Array.isArray(repoHeads) || repoHeads.length === 0 || !repoHeads.every((m) => typeof m === "string" && MIGRATION.test(m))) refuse("BAD_REPO_HEADS");
    const appliedSet = new Set(applied);
    const headSet = new Set(repoHeads);
    const pending = [...headSet].filter((m) => !appliedSet.has(m)).sort();
    const notInRepo = applied.filter((m) => !headSet.has(m)).sort();
    const extensions = column(await q(EXTRA_SQL.extensions), "extname", (v) => EXTENSION.test(v), "ROW_DATA");
    const params = column(await q(EXTRA_SQL.params), "name", (v) => PARAM.test(v), "ROW_DATA");
    const roles = column(await q(EXTRA_SQL.roles), "rolname", (v) => ROLE.test(v), "ROW_DATA");
    const countOf = (name) => schema.evidence.tables.find((t) => t.name === name)?.count;
    const tenantsTotal = countOf("Tenant");
    const usersTotal = countOf("User");
    if (tenantsTotal === undefined || usersTotal === undefined) refuse("MISSING_TABLE");
    const tenantsSynthetic = single(await q(EXTRA_SQL.syntheticTenants), "BAD_COUNT");
    const usersSynthetic = single(await q(EXTRA_SQL.syntheticUsers), "BAD_COUNT");
    if (tenantsSynthetic > tenantsTotal || usersSynthetic > usersTotal) refuse("BAD_COUNT");
    const body = {
      format: COUNTS_SCHEMA,
      target,
      migrations: {
        appliedCount: applied.length, repoHeadCount: headSet.size, pendingCount: pending.length, pending,
        failed: failed.sort(), notInRepo, headsMatch: pending.length === 0 && notInRepo.length === 0 && failed.length === 0, applied: [...applied].sort(),
      },
      extensions,
      params,
      roles: [...roles].sort(),
      roleCount: roles.length,
      synthetic: {
        tenants: { total: tenantsTotal, synthetic: tenantsSynthetic, nonSynthetic: tenantsTotal - tenantsSynthetic },
        users: { total: usersTotal, synthetic: usersSynthetic, nonSynthetic: usersTotal - usersSynthetic },
        allSynthetic: tenantsSynthetic === tenantsTotal && usersSynthetic === usersTotal,
      },
      schemaDigest: schema.evidence.digest,
      schemaTool: schema.evidence.tool,
    };
    return { ok: true, ...body, schema: schema.evidence, digest: createHash("sha256").update(JSON.stringify(body)).digest("hex") };
  } catch (err) {
    // never echo the error text: a driver error can carry a host or a credential fragment
    return { ok: false, refusals: [{ code: err instanceof Refusal ? err.code : "RUNNER_ERROR" }] };
  }
}
