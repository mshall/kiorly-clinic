// AH-C6 PR plan 3: report-only scanners behind F-11 (RLS hygiene) and F-13 (no replication).
// Pure functions over text; no database, no runtime import. Findings are data, never thrown.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

export interface Finding {
  rule: string;
  file: string;
  subject: string;
  detail: string;
}

const strip = (sql: string) => sql.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/--(?!\s*rls-owner-bypass:)[^\n]*/g, " ");
const ident = String.raw`"?([a-zA-Z_][\w.]*)"?`;

/** RLS hygiene over migration SQL: ENABLE without FORCE, and policies without WITH CHECK. */
export function scanRlsHygiene(files: ReadonlyArray<{ file: string; sql: string }>): Finding[] {
  const enabled = new Map<string, string>();
  const forced = new Set<string>();
  const bypass = new Set<string>();
  const out: Finding[] = [];
  for (const { file, sql } of files) {
    for (const m of sql.matchAll(/--\s*rls-owner-bypass:[ \t]*\S[^\n]*\n\s*alter\s+table\s+(?:only\s+)?"?([\w.]+)"?/gi)) bypass.add(m[1].toLowerCase());
    const text = strip(sql);
    for (const m of text.matchAll(new RegExp(String.raw`alter\s+table\s+(?:only\s+)?${ident}\s+enable\s+row\s+level\s+security`, "gi"))) {
      if (!enabled.has(m[1].toLowerCase())) enabled.set(m[1].toLowerCase(), file);
    }
    for (const m of text.matchAll(new RegExp(String.raw`alter\s+table\s+(?:only\s+)?${ident}\s+force\s+row\s+level\s+security`, "gi"))) forced.add(m[1].toLowerCase());
    for (const m of text.matchAll(new RegExp(String.raw`create\s+policy\s+${ident}\s+on\s+${ident}([^;]*);`, "gi"))) {
      const body = m[3];
      if (/\bfor\s+select\b/i.test(body)) continue;
      if (!/with\s+check\s*\(/i.test(body)) {
        out.push({ rule: "policy-without-with-check", file, subject: m[2].toLowerCase(), detail: `policy ${m[1]} has no WITH CHECK` });
      }
    }
  }
  for (const [table, file] of enabled) {
    if (!forced.has(table) && !bypass.has(table)) {
      out.push({ rule: "rls-enabled-without-force", file, subject: table, detail: "ENABLE ROW LEVEL SECURITY without FORCE or an rls-owner-bypass note" });
    }
  }
  return out.sort((a, b) => (a.subject + a.rule).localeCompare(b.subject + b.rule));
}

const REPLICATION = [
  /replication_configuration/,
  /aws_db_instance_automated_backups_replication/,
  /replicate_source_db/,
  /\bcross_region\w*/i,
  /\bcrossRegion\w*/,
  /\breplicationRegions\b/,
  /\bcreateReadReplica\b|\bDatabaseInstanceReadReplica\b/,
];

/** Cross-region replication resources in IaC text. Baseline is zero (AH-C6 F8). */
export function scanReplication(files: ReadonlyArray<{ file: string; text: string }>): Finding[] {
  const out: Finding[] = [];
  for (const { file, text } of files) {
    const lines = text.split("\n");
    lines.forEach((line, i) => {
      if (/^\s*(#|\/\/|\*)/.test(line)) return;
      for (const re of REPLICATION) {
        const m = re.exec(line);
        if (m) out.push({ rule: "cross-region-replication", file: `${file}:${i + 1}`, subject: m[0], detail: "replication resource in IaC" });
      }
    });
  }
  return out;
}

export function walk(root: string, exts: readonly string[], skip: readonly string[] = ["node_modules", "cdk.out", ".terraform", "dist"]): string[] {
  const out: string[] = [];
  const rec = (dir: string) => {
    for (const name of readdirSync(dir)) {
      if (skip.includes(name)) continue;
      const p = join(dir, name);
      const st = statSync(p);
      if (st.isDirectory()) rec(p);
      else if (exts.some((e) => name.endsWith(e))) out.push(p);
    }
  };
  rec(root);
  return out.sort();
}

export const readAll = (paths: string[]) => paths.map((p) => ({ file: p, text: readFileSync(p, "utf8") }));
