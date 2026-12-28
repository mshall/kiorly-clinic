// Q-410 (SEPARATION-CRITERION C5, R8): pure checker for the plan row `marketplace_on_target_database` of the P5a document
// (infra/tofu/live/staging/frankfurt/agent-roles/providersplit-p5a.sh, row format of `row()` in providersplit-switch2-lib.sh).
// Design: _docs/separation/Q410_C5_R8_SCRIPT_GUARD_DESIGN_2026-12-28.md. PASS only when exactly one well-formed row reads
// `PASS <expect>` (default `platform`, the C5 window-5 target before B3); every other shape is a FAIL with a reason, never a PASS.
// Reads text only: no database, no docker, no AWS. Prints names and words only.
//   node scripts/separation/p5a-marketplace-target-check.mjs <plan-output.txt> [--expect platform|kiorly_marketplace]
//   exit 0 PASS, 1 FAIL, 2 usage or unreadable file
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const ROW = 'marketplace_on_target_database';
export const TARGETS = Object.freeze(['platform', 'kiorly_marketplace']);

const CANDIDATE = new RegExp(`^\\s*${ROW}(?![A-Za-z0-9_])`);
const STRICT = new RegExp(`^${ROW} +(PASS|FAIL|INFO)(?:[ \\t]+(.*?))?[ \\t]*$`);
const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const result = (verdict, value, reason) => Object.freeze({ verdict, value, reason });

/** planText: the full p5a plan output. Returns a frozen {verdict: 'PASS'|'FAIL', value: string|null, reason}. */
export function checkMarketplaceTarget(planText, opts = {}) {
  if (typeof planText !== 'string') return result('FAIL', null, 'bad-input');
  const expect = opts?.expect === undefined ? 'platform' : opts.expect;
  if (!TARGETS.includes(expect)) return result('FAIL', null, 'bad-expect');
  const rows = planText.split('\n').map((l) => l.replace(/\r$/, '')).filter((l) => CANDIDATE.test(l));
  if (rows.length === 0) return result('FAIL', null, 'missing');
  if (rows.length > 1) return result('FAIL', null, 'duplicate');
  const m = STRICT.exec(rows[0]);
  if (!m) return result('FAIL', null, 'malformed');
  const [, verdict, detail = ''] = m;
  if (detail.trim() === '') return result('FAIL', null, 'empty');
  const tokens = detail.trim().split(/[ \t]+/);
  if (verdict === 'INFO') return result('FAIL', null, 'not-pass');
  if (verdict === 'FAIL') return result('FAIL', NAME.test(tokens[0]) ? tokens[0] : null, 'row-fail');
  if (tokens.length !== 1 || !NAME.test(tokens[0])) return result('FAIL', null, 'malformed');
  return tokens[0] === expect ? result('PASS', tokens[0], 'ok') : result('FAIL', tokens[0], 'wrong-database');
}

function main(argv) {
  const args = argv.slice(2);
  let expect;
  const i = args.indexOf('--expect');
  if (i !== -1) { expect = args[i + 1]; args.splice(i, 2); }
  if (args.length !== 1 || (i !== -1 && expect === undefined)) { process.stderr.write('usage: p5a-marketplace-target-check.mjs <plan-output.txt> [--expect platform|kiorly_marketplace]\n'); return 2; }
  let text;
  try { text = readFileSync(args[0], 'utf8'); } catch { process.stderr.write('refused: the plan output file is not readable\n'); return 2; }
  const r = checkMarketplaceTarget(text, expect === undefined ? {} : { expect });
  process.stdout.write(`${ROW}_check=${r.verdict} ${r.value ?? 'none'} reason=${r.reason}\n`);
  return r.verdict === 'PASS' ? 0 : 1;
}

// Realpaths on both sides: Node resolves symlinks in import.meta.url but not in process.argv[1] (macOS /tmp, symlinked checkouts).
// A path that cannot be resolved is exit 2, never a skipped check with exit 0.
function isEntrypoint() {
  if (!process.argv[1]) return false;
  try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return null; }
}
const entry = isEntrypoint();
if (entry === null) { process.stderr.write('refused: the invoked script path cannot be resolved; the check did not run\n'); process.exitCode = 2; }
else if (entry) process.exitCode = main(process.argv);
