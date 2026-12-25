#!/usr/bin/env node
// D09 wave 6 step P5 (W531): READ-ONLY lint of a candidate P5 migration file (it never connects to a database and never runs the SQL).
//   node scripts/separation/vertical-booking-p5-migration-lint.mjs <migration.sql> --stage rename|drop|direct
// The allowlist is ONE table. Stages (design in _docs/separation/VERTICAL_BOOKING_P5_READINESS_2026-12-25.md section 2):
//   rename  P5a quarantine: ALTER TABLE "VerticalBooking" RENAME TO "VerticalBooking_p5_retired" (instantly reversible, a hidden reader fails loudly)
//   drop    P5b contract:   DROP TABLE "VerticalBooking_p5_retired"
//   direct  one step:       DROP TABLE "VerticalBooking" (what `data-split migration-new` generates for the placement flip)
// Rules: the file lives in the MARKETPLACE split history (never the legacy single-database history, never a provider path); after stripping comments it holds exactly the shared-database
// guard block and ONE allowlisted statement; no CASCADE, TRUNCATE, DELETE, DROP SCHEMA or any other identifier. Exit 0 pass, 1 violations, 2 usage.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const GUARD_TABLES = ['RegistryFacility', 'BookingIntent'];
const STATEMENT = {
  rename: /^ALTER TABLE "VerticalBooking" RENAME TO "VerticalBooking_p5_retired"$/,
  drop: /^DROP TABLE "VerticalBooking_p5_retired"$/,
  direct: /^DROP TABLE "VerticalBooking"$/,
};

export function lint(path, text, stage) {
  const v = [];
  if (!STATEMENT[stage]) return ['unknown stage'];
  const p = path.replaceAll('\\', '/');
  if (!/(^|\/)prisma\/split\/marketplace\/migrations\/[^/]+\/migration\.sql$/.test(p)) v.push('the file must be apps/api/prisma/split/marketplace/migrations/<name>/migration.sql (marketplace split history only)');
  if (/provider/i.test(p.replace(/marketplace/g, ''))) v.push('a provider path is never a P5 target');
  const body = text.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((l) => l.replace(/--.*$/, '')).join('\n').trim();
  const guard = /^DO \$\$\s*BEGIN\s*IF ([\s\S]*?) THEN\s*RAISE EXCEPTION '([^']*)'[^;]*;\s*END IF;\s*END \$\$;/.exec(body);
  if (!guard) v.push('the shared-database guard block (DO $$ ... RAISE EXCEPTION ... $$;) must come first');
  else {
    for (const t of GUARD_TABLES) if (!guard[1].includes(`to_regclass('public."${t}"') IS NOT NULL`)) v.push(`the guard must refuse when provider-owned table ${t} exists in the same database`);
    if (!/shared database/i.test(guard[2])) v.push('the guard message must say "shared database"');
  }
  const rest = (guard ? body.slice(guard[0].length) : body).trim();
  const stmts = rest.split(';').map((s) => s.trim()).filter(Boolean);
  if (stmts.length !== 1) v.push(`exactly one statement after the guard is allowed, found ${stmts.length}`);
  else if (!STATEMENT[stage].test(stmts[0].replace(/\s+/g, ' '))) v.push(`the statement is not the allowlisted ${stage} statement`);
  if (/\b(CASCADE|TRUNCATE|DELETE|UPDATE|INSERT|DROP SCHEMA|DROP DATABASE|DROP OWNED)\b/i.test(rest)) v.push('forbidden keyword after the guard');
  return v;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file, flag, stage] = process.argv.slice(2);
  if (!file || flag !== '--stage' || !STATEMENT[stage]) { console.error('usage: <migration.sql> --stage rename|drop|direct'); process.exit(2); }
  const v = lint(file, readFileSync(file, 'utf8'), stage);
  if (v.length) { for (const x of v) console.log(`FAIL ${x}`); process.exit(1); }
  console.log(`PASS ${file} (${stage})`); process.exit(0);
}
