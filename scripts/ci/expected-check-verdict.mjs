#!/usr/bin/env node
// SHADOW G+11 expected-check manifest evaluator (V22.3 WS-G+11, design V223_EXPECTED_CHECK_MANIFEST_DESIGN_2026-12-27.md sections 2-3, 5-6).
// NOT WIRED INTO ANYTHING: no workflow, aggregate.sh, ci-required-aggregate.mjs or exact-head-gate.mjs calls this file. Shadow only, zero spend.
// Polarity: fail closed. Unknown conclusion, missing required job, unexpected job, skipped selected job, non-boolean/missing recomputed selector,
// untrusted manifest source, malformed manifest and unreadable CLI input/manifest all fail. Nothing ever defaults to a permissive skip.
// Exclusions are validated for schema (check/when/reason/approvedBy) and NEVER excuse a required failure or skip in this shadow version.
// Protected-path review requires fileList array (mandatory in needs mode and in CLI), exact 40-hex headSha, known non-author author (both input.author and reviewRecord.author checked, trim+case-folded) and >=2 distinct non-author reviewers.
//
// Pure API:
//   validateManifest(manifest) -> { ok, errors }
//   evaluateProtectedPaths({ fileList, manifest, reviewRecord, headSha, author }) -> { ok, reasonCode, touchedProtected, problems }
//   evaluateExpectedChecks(input) -> { ok, reasonCode, codes, problems, missing, unexpected, policyVersion }
// CLI:
//   node expected-check-verdict.mjs --input <input.json> (--base-ref <git-ref> [--manifest-path scripts/ci/expected-checks.json] | --manifest <trusted-file>)
//   Exit 0 = ok:true, exit 1 = verdict ok:false, exit 2 = usage or unreadable/malformed input, manifest or git base ref (never exits 0 on error).
import { readFileSync, realpathSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { pathToFileURL } from 'node:url';

export const SCHEMA = 'kiorly.expected-checks/1';
export const REASON = Object.freeze({
  SCHEMA_INVALID: 'MANIFEST_SCHEMA_INVALID',
  UNTRUSTED_SOURCE: 'UNTRUSTED_MANIFEST_SOURCE',
  SPECULATIVE_DISABLED: 'SPECULATIVE_NOT_ENABLED',
  SPECULATIVE_EFFECT: 'SPECULATIVE_EFFECT_FORBIDDEN',
  SELECTOR_NOT_RECOMPUTED: 'SELECTOR_NOT_RECOMPUTED',
  SELECTOR_SPOOF_OR_SKIP: 'SELECTOR_SPOOF_OR_SELECTED_AND_SKIPPED',
  SELECTED_AND_SKIPPED: 'SELECTED_AND_SKIPPED',
  MISSING: 'MISSING_REQUIRED_CHECK',
  UNEXPECTED: 'UNEXPECTED_CHECK',
  REQUIRED_SKIPPED: 'REQUIRED_SKIPPED',
  UNKNOWN_CONCLUSION: 'UNKNOWN_CONCLUSION',
  STALE_POLICY: 'STALE_POLICY',
  PROTECTED_REVIEW: 'PROTECTED_PATH_REVIEW_REQUIRED',
  NEEDS_INVALID: 'NEEDS_MISSING_OR_INVALID',
  BINDING_INVALID: 'BINDING_MISMATCH',
  EVALUATOR_ERROR: 'EVALUATOR_ERROR',
});

const SHA40 = /^[0-9a-f]{40}$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const nonEmptyStr = (v) => typeof v === 'string' && v.trim().length > 0;
const normId = (s) => String(s).trim().toLowerCase();

export function validateManifest(m) {
  const errors = [];
  if (!isObj(m)) return { ok: false, errors: ['manifest is not an object'] };
  if (m.schema !== SCHEMA) errors.push(`schema must be ${SCHEMA}`);
  if (!Number.isInteger(m.policyVersion) || m.policyVersion < 1) errors.push('policyVersion must be an integer >= 1');
  if (!nonEmptyStr(m.requiredAggregate)) errors.push('requiredAggregate must be a non-empty string');
  if (!Array.isArray(m.always) || !m.always.every(nonEmptyStr) || new Set(m.always).size !== m.always.length) errors.push('always must be an array of unique non-empty strings');
  if (!isObj(m.selectable)) errors.push('selectable must be an object');
  else {
    for (const [k, spec] of Object.entries(m.selectable)) {
      if (!nonEmptyStr(k) || !isObj(spec) || !nonEmptyStr(spec.selector)) errors.push(`selectable.${k} must have a non-empty selector string`);
    }
  }
  if (!Array.isArray(m.exclusions)) errors.push('exclusions must be an array');
  else {
    m.exclusions.forEach((e, i) => {
      if (!isObj(e) || !nonEmptyStr(e.check) || !nonEmptyStr(e.when) || !nonEmptyStr(e.reason) || !nonEmptyStr(e.approvedBy)) {
        errors.push(`exclusions[${i}] requires non-empty check, when, reason and approvedBy`);
      }
    });
  }
  if (m.unknownConclusion !== 'fail') errors.push('unknownConclusion must be "fail"');
  if (!Array.isArray(m.protectedPaths) || !m.protectedPaths.every(nonEmptyStr)) errors.push('protectedPaths must be an array of non-empty strings');
  if (m.speculativePolicy !== undefined && (!isObj(m.speculativePolicy) || typeof m.speculativePolicy.enabled !== 'boolean')) errors.push('speculativePolicy.enabled must be a boolean when present');
  return { ok: errors.length === 0, errors };
}

function globToRegExp(glob) {
  let out = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') { out += '.*'; i++; } else out += '[^/]*';
    } else if ('\\^$+?.()|{}[]'.includes(c)) out += '\\' + c;
    else out += c;
  }
  return new RegExp('^' + out + '$');
}

export function evaluateProtectedPaths({ fileList, manifest, reviewRecord, headSha, author } = {}) {
  const problems = [];
  if (!Array.isArray(fileList) || !fileList.every((f) => typeof f === 'string')) {
    return { ok: false, reasonCode: REASON.PROTECTED_REVIEW, touchedProtected: [], problems: ['fileList must be an array of changed file paths'] };
  }
  const patterns = (Array.isArray(manifest?.protectedPaths) ? manifest.protectedPaths : []).map(globToRegExp);
  const touchedProtected = fileList.filter((f) => patterns.some((re) => re.test(f)));
  if (!touchedProtected.length) return { ok: true, reasonCode: null, touchedProtected, problems };

  if (!isObj(reviewRecord)) problems.push('protected path touched without a review record');
  else {
    if (reviewRecord.risk !== 3) problems.push('protected path change requires risk 3 review record');
    const revs = reviewRecord.reviewers;
    if (!Array.isArray(revs) || revs.length < 2 || !revs.every(nonEmptyStr) || new Set(revs.map(normId)).size !== revs.length) {
      problems.push('protected path change requires at least two distinct reviewers (compared trimmed and case-folded)');
    } else {
      const normRevs = new Set(revs.map(normId));
      for (const cand of [author, reviewRecord.author]) {
        if (nonEmptyStr(cand) && normRevs.has(normId(cand))) problems.push(`review record includes an author as a reviewer (${normId(cand)})`);
      }
    }
  }
  if (!(nonEmptyStr(author) || (isObj(reviewRecord) && nonEmptyStr(reviewRecord.author)))) {
    problems.push('protected-path review requires a known author identity (input author or reviewRecord.author)');
  }
  const inputHeadOk = typeof headSha === 'string' && SHA40.test(headSha);
  if (!inputHeadOk) problems.push('candidate headSha must be a full 40-hex sha for exact-head review binding');
  if (isObj(reviewRecord)) {
    if (typeof reviewRecord.headSha !== 'string' || !SHA40.test(reviewRecord.headSha)) problems.push('review record headSha missing or malformed');
    else if (inputHeadOk && reviewRecord.headSha !== headSha) problems.push('review record is not bound to this exact headSha');
  }
  return { ok: problems.length === 0, reasonCode: problems.length ? REASON.PROTECTED_REVIEW : null, touchedProtected, problems };
}

const resultOf = (v) => (typeof v === 'string' ? v : isObj(v) ? v.result : undefined);

function finish(codesIn, problems, extra = {}) {
  const codes = [];
  for (const c of codesIn) if (!codes.includes(c)) codes.push(c);
  return { ok: codes.length === 0, reasonCode: codes[0] ?? null, codes, problems, missing: [], unexpected: [], ...extra };
}

export function evaluateExpectedChecks(input) {
  try {
    if (!isObj(input)) return finish([REASON.SCHEMA_INVALID], ['input is not an object']);
    const v = validateManifest(input.manifest);
    if (!v.ok) return finish([REASON.SCHEMA_INVALID], v.errors, { policyVersion: undefined });
    const m = input.manifest;

    if (input.manifestSource !== 'base') return finish([REASON.UNTRUSTED_SOURCE], [`manifestSource must be "base", got ${JSON.stringify(input.manifestSource)}`], { policyVersion: m.policyVersion });
    if (input.baseSha !== undefined && input.manifestFromBaseSha !== input.baseSha) {
      return finish([REASON.UNTRUSTED_SOURCE], [`manifestFromBaseSha ${String(input.manifestFromBaseSha)} differs from baseSha ${String(input.baseSha)}`], { policyVersion: m.policyVersion });
    }

    const codes = [];
    const problems = [];
    let missing = [];
    let unexpected = [];

    const spEnabled = m.speculativePolicy?.enabled === true;
    if (input.candidateKind === 'speculative' && !spEnabled) { codes.push(REASON.SPECULATIVE_DISABLED); problems.push('speculative candidate presented while manifest speculativePolicy.enabled is false'); }
    if (input.attemptedEffect === 'skip-required-checks') { codes.push(REASON.SPECULATIVE_EFFECT); problems.push('attemptedEffect skip-required-checks is never allowed by manifest evaluator'); }

    if (input.needs === undefined) {
      // Explicit binding-only mode: requires BOTH record and current and a valid exact binding (never returns ok on an empty input).
      const r = input.record, c = input.current;
      const fields = ['headSha', 'baseSha', 'mergeTreeHash'];
      if (!isObj(r) || !isObj(c)) {
        codes.push(REASON.NEEDS_INVALID, REASON.BINDING_INVALID);
        problems.push('needs omitted and record/current binding objects not both supplied: no evidence to evaluate');
      } else {
        const valid = fields.every((f) => typeof r[f] === 'string' && SHA40.test(r[f]) && typeof c[f] === 'string' && SHA40.test(c[f]) && r[f] === c[f]);
        if (!valid) { codes.push(REASON.BINDING_INVALID); problems.push('record and current candidate fields do not match or are malformed'); }
      }
    } else if (!isObj(input.needs)) {
      codes.push(REASON.NEEDS_INVALID);
      problems.push('needs must be an object when supplied');
    } else if (!isObj(input.recomputedSelectors)) {
      codes.push(REASON.SELECTOR_NOT_RECOMPUTED);
      problems.push('recomputedSelectors must be an object of trusted boolean values');
    } else {
      const needs = input.needs;
      const rs = input.recomputedSelectors;

      const chOutCode = isObj(needs.changes) && isObj(needs.changes.outputs) ? needs.changes.outputs.code : undefined;
      const codeSpoof = rs.code === true && (chOutCode === 'false' || chOutCode === false);
      if (codeSpoof) { codes.push(REASON.SELECTOR_SPOOF_OR_SKIP); problems.push('selector spoof: trusted recomputed code=true while needs.changes.outputs.code is false'); }

      const alwaysSet = new Set(m.always);
      const selectableNames = new Set(Object.keys(m.selectable));
      const required = new Set(m.always);
      const selectedSelectable = new Set();
      for (const [job, spec] of Object.entries(m.selectable)) {
        const val = rs[spec.selector];
        if (val === true) { required.add(job); selectedSelectable.add(job); }
        else if (val !== false) { codes.push(REASON.SELECTOR_NOT_RECOMPUTED); problems.push(`selector ${spec.selector} for ${job} is not a recomputed boolean`); }
      }

      missing = [...required].filter((j) => !(j in needs) || needs[j] === undefined || needs[j] === null).sort();
      if (missing.length) { codes.push(REASON.MISSING); for (const j of missing) problems.push(`missing required job: ${j}`); }

      unexpected = Object.keys(needs).filter((j) => !alwaysSet.has(j) && !selectableNames.has(j) && j !== m.requiredAggregate).sort();
      if (unexpected.length) { codes.push(REASON.UNEXPECTED); for (const j of unexpected) problems.push(`unexpected job in needs: ${j}`); }

      for (const name of Object.keys(needs).sort()) {
        if (missing.includes(name)) continue;
        const res = resultOf(needs[name]);
        if (required.has(name)) {
          if (res === 'success') continue;
          if (res === 'skipped' && selectedSelectable.has(name) && !alwaysSet.has(name)) { codes.push(REASON.SELECTED_AND_SKIPPED); problems.push(`${name}: selected and skipped`); }
          else if (res === 'skipped') { codes.push(REASON.REQUIRED_SKIPPED); problems.push(`${name}: required always job skipped`); }
          else { codes.push(REASON.UNKNOWN_CONCLUSION); problems.push(`${name}: result ${String(res)} is not success`); }
        } else if (res !== 'skipped' && res !== 'success') {
          codes.push(REASON.UNKNOWN_CONCLUSION);
          problems.push(`${name}: unselected job has result ${String(res)} (only skipped or success allowed)`);
        }
      }
    }

    // Policy-version and protected-path checks run in EVERY mode (single finish below; only hard-fail early returns precede this).
    if (input.policyVersion !== undefined && input.policyVersion !== m.policyVersion) { codes.push(REASON.STALE_POLICY); problems.push(`input policyVersion ${String(input.policyVersion)} differs from manifest policyVersion ${m.policyVersion}`); }
    if (isObj(input.record) && input.record.policyVersion !== undefined && input.record.policyVersion !== m.policyVersion) { codes.push(REASON.STALE_POLICY); problems.push(`record policyVersion ${String(input.record.policyVersion)} differs from manifest policyVersion ${m.policyVersion}`); }

    if (input.fileList !== undefined && !Array.isArray(input.fileList)) {
      codes.push(REASON.PROTECTED_REVIEW);
      problems.push('fileList must be an array of changed file paths when supplied');
    } else if (input.fileList === undefined && input.needs !== undefined) {
      codes.push(REASON.PROTECTED_REVIEW);
      problems.push('fileList array of changed files is required in needs mode so protected paths cannot be skipped');
    } else if (Array.isArray(input.fileList)) {
      const pr = evaluateProtectedPaths({ fileList: input.fileList, manifest: m, reviewRecord: input.reviewRecord, headSha: input.headSha, author: input.author });
      if (!pr.ok) { codes.push(pr.reasonCode); problems.push(...pr.problems); }
    }

    return finish(codes, problems, { missing, unexpected, policyVersion: m.policyVersion });
  } catch (e) {
    return finish([REASON.EVALUATOR_ERROR], [`evaluator error: ${String(e?.message ?? e)}`]);
  }
}

function runCli(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 2) {
    const k = argv[i], v = argv[i + 1];
    if (!['--input', '--manifest', '--base-ref', '--manifest-path'].includes(k) || v === undefined || v.startsWith('-')) {
      process.stderr.write(JSON.stringify({ ok: false, reasonCode: 'USAGE', error: `bad or missing CLI argument near ${String(k)}` }) + '\n');
      process.exit(2);
    }
    opts[k.slice(2)] = v;
  }
  if (!opts.input || (Boolean(opts.manifest) === Boolean(opts['base-ref']))) {
    process.stderr.write(JSON.stringify({ ok: false, reasonCode: 'USAGE', error: 'require --input and exactly one of --base-ref or --manifest' }) + '\n');
    process.exit(2);
  }
  try {
    const inputJson = JSON.parse(readFileSync(opts.input, 'utf8'));
    if (!isObj(inputJson)) throw new Error('input JSON must be an object');
    if (!Array.isArray(inputJson.fileList)) { process.stdout.write(JSON.stringify({ ok: false, reasonCode: REASON.PROTECTED_REVIEW, problems: ['CLI input requires a fileList array of changed file paths'] }) + '\n'); process.exit(1); }
    let input;
    if (opts['base-ref']) {
      const relPath = opts['manifest-path'] || 'scripts/ci/expected-checks.json';
      const git = (args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
      const baseSha = git(['rev-parse', '--verify', `${opts['base-ref']}^{commit}`]);
      const manifest = JSON.parse(git(['show', `${baseSha}:${relPath}`]));
      input = { ...inputJson, manifest, manifestSource: 'base', manifestFromBaseSha: baseSha, baseSha };
    } else {
      const manifest = JSON.parse(readFileSync(opts.manifest, 'utf8'));
      input = { ...inputJson, manifest };
    }
    const verdict = evaluateExpectedChecks(input);
    process.stdout.write(JSON.stringify(verdict, null, 2) + '\n');
    process.exit(verdict.ok ? 0 : 1);
  } catch (e) {
    process.stderr.write(JSON.stringify({ ok: false, reasonCode: 'UNREADABLE_INPUT_OR_MANIFEST', error: String(e?.message ?? e) }) + '\n');
    process.exit(2);
  }
}

const isMain = (() => { try { return process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } })();
if (isMain) runCli(process.argv.slice(2));
