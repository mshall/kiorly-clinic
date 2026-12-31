// A15 (test-only): closes four surviving-mutant gaps in the foreign-secret audit reported by independent reviewer 311 for PR 1121.
//   S1 case-insensitive owner lookup, S2 owner lookup without hasOwnProperty, S3 `NAME#x` accepted without whitespace, S4 CR-only line endings.
// Synthetic text only: names, no values. The tool is not changed.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { EXIT, loadConfig, runAudit, parseBareNames, parseEnvNames } from './foreign-secret-audit.mjs';

const TMP = mkdtempSync(join(tmpdir(), 'fsa-mutgap-'));
after(() => rmSync(TMP, { recursive: true, force: true }));
let seq = 0;
const mkRoot = (files) => {
  const d = join(TMP, `r${++seq}`);
  mkdirSync(d, { recursive: true });
  for (const [p, t] of Object.entries(files)) { mkdirSync(dirname(join(d, p)), { recursive: true }); writeFileSync(join(d, p), t); }
  return d;
};

const MKT_TPL = 'infra/tofu/deploy/env/marketplace.per-domain.template';
const PRV_TPL = 'infra/tofu/deploy/env/provider.per-domain.template';
const OVERRIDE = 'infra/tofu/deploy/compose/test/docker-compose.override.yml';
const GOOD = 'FIELD_ENCRYPTION_KEY\nFIELD_ENCRYPTION_KEY_PREVIOUS\nKIORLY_CLIENT_KEY\nKIORLY_CLIENT_SECRET\n';
const COMPOSE = 'services:\n  platform-control-plane:\n    image: x\n    env_file: [/opt/kx/env/platform.env]\n    environment:\n      PORT: "4030"\n';
const shipped = loadConfig();
const SVC = 'workspace-marketplace-per-domain-template';

const cfg = ({ bare = true } = {}) => {
  const set = shipped.composeSets.find((s) => s.id === 'kx-test');
  const templates = shipped.templates
    .filter((t) => [MKT_TPL, PRV_TPL].includes(t.path))
    .map((t) => { if (bare) return t; const { bareNames, ...rest } = t; return rest; });
  return {
    ...shipped,
    composeSets: [{ id: 'kx-test', files: [{ root: 'workspace', path: OVERRIDE }], services: { 'platform-control-plane': set.services['platform-control-plane'] } }],
    templates,
    envFiles: { '/opt/kx/env/platform.env': shipped.envFiles['/opt/kx/env/platform.env'] },
  };
};
const audit = (mktBody, opts) => runAudit({
  config: cfg(opts),
  roots: { clinic: mkRoot({}), marketplace: mkRoot({}), provider: mkRoot({}), backend: mkRoot({}), workspace: mkRoot({ [OVERRIDE]: COMPOSE, [MKT_TPL]: mktBody, [PRV_TPL]: GOOD }) },
  discover: true,
});
const svcOf = (r) => r.coverage.services.find((s) => s.service === SVC);
const notAllowed = (r, name) => r.findings.filter((f) => f.kind === 'foreign_secret' && f.how === 'template_name_not_allowed' && f.name === name);

describe('A15 foreign-secret audit: surviving-mutant gaps (S1 to S4)', () => {
  test('S1: owner lookup is case-sensitive (a lower-case or mixed-case variant of a listed name is a foreign secret)', () => {
    for (const variant of ['field_encryption_key', 'Field_Encryption_Key', 'kiorly_client_secret']) {
      const r = audit(`${GOOD}${variant}\n`);
      assert.equal(svcOf(r).status, 'PARSED', variant);
      assert.equal(notAllowed(r, variant).length, 1, `${variant} must be reported as not allowed`);
      assert.equal(r.exit, EXIT.FOREIGN, variant);
    }
  });

  test('S2: owner lookup uses own properties only (Object.prototype names are foreign secrets, never owned)', () => {
    for (const name of ['constructor', 'toString', 'hasOwnProperty', 'valueOf', '__proto__']) {
      const r = audit(`${GOOD}${name}\n`);
      assert.equal(svcOf(r).status, 'PARSED', name);
      assert.equal(notAllowed(r, name).length, 1, `${name} must be reported as not allowed`);
      assert.equal(r.exit, EXIT.FOREIGN, name);
    }
  });

  test('S3: an inline comment needs whitespace before the #; NAME#x is an unparsable line (fail closed), NAME #x is the name', () => {
    assert.deepEqual(parseBareNames('FIELD_ENCRYPTION_KEY#x\n'), { names: [], bad: [1] });
    assert.deepEqual(parseBareNames('A\nB#c\nD\n'), { names: ['A', 'D'], bad: [2] });
    assert.deepEqual(parseBareNames('FIELD_ENCRYPTION_KEY #x\nFIELD_ENCRYPTION_KEY\t# y\n'), { names: ['FIELD_ENCRYPTION_KEY', 'FIELD_ENCRYPTION_KEY'], bad: [] });
    const r = audit(`${GOOD}KIORLY_CLIENT_KEY#x\n`);
    assert.equal(svcOf(r).status, 'UNKNOWN');
    assert.ok(svcOf(r).reasons[0].startsWith('UNPARSABLE_LINE:'));
    assert.notEqual(r.exit, EXIT.OK);
  });

  test('S3 (env template): a # without preceding whitespace is part of the value, a spaced # starts a comment', () => {
    assert.equal(parseEnvNames('A=${X}#c\n').get('A').kind, 'literal');
    assert.equal(parseEnvNames('A=${X} #c\n').get('A').kind, 'placeholder');
    assert.equal(parseEnvNames('A=${X}\t#c\n').get('A').kind, 'placeholder');
  });

  test('S4: CR-only and CRLF line endings are split into lines (bare names)', () => {
    assert.deepEqual(parseBareNames('A\rB\rC'), { names: ['A', 'B', 'C'], bad: [] });
    assert.deepEqual(parseBareNames('A\r\nB\r\nC\r\n'), { names: ['A', 'B', 'C'], bad: [] });
    assert.deepEqual(parseBareNames('A\rB bad\rC'), { names: ['A', 'C'], bad: [2] });
    assert.deepEqual(parseBareNames('# c\rA\r'), { names: ['A'], bad: [] });
  });

  test('S4: CR-only and CRLF line endings are split into lines (env template)', () => {
    assert.deepEqual([...parseEnvNames('A=1\rB=2\rC=3').keys()], ['A', 'B', 'C']);
    assert.deepEqual([...parseEnvNames('A=1\r\nB=2\r\n').keys()], ['A', 'B']);
    assert.deepEqual([...parseEnvNames('# c\rA=1').keys()], ['A']);
  });

  test('S4 (end to end): a CR-only template is parsed line by line, so a foreign name on a later line is found', () => {
    const r = audit(`${GOOD.replace(/\n/g, '\r')}DATABASE_URL\r`);
    assert.equal(svcOf(r).status, 'PARSED');
    assert.equal(svcOf(r).references, 5);
    assert.equal(notAllowed(r, 'DATABASE_URL').length, 1);
    assert.equal(r.exit, EXIT.FOREIGN);
  });

  test('S4 (content check): a CR-only template whose only content is not a name is UNKNOWN, not silently empty (hasContentLines)', () => {
    const r = audit('# header\rnot-a-name-line !!\r', { bare: false });
    assert.equal(svcOf(r).status, 'UNKNOWN');
    assert.ok(svcOf(r).reasons[0].startsWith('NO_NAMES_PARSED:'));
    assert.notEqual(r.exit, EXIT.OK);
  });
});
