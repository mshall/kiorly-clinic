// Q-736 founder command hygiene follow-up (ORDER 20261230T0432Z item 3; RULING 20261230T0452Z):
// static guard for `_docs/provider-domains/FOUNDER_APPLY_COMMANDS.md`. The founder is asked to paste only the Plan block,
// the script line and the read-only checks. No fenced block may carry `#` comments (default interactive zsh has no
// interactive comments: a trailing `#` becomes arguments and a `#` line is a parse/command error), no block may run
// `tofu apply`/`tofu plan`/`-target`, and the old fresh-account targeted-apply sequence and the unlabelled journey
// targeted apply must stay retired. Pure file reads plus `bash -n` on each block; no AWS, no tofu, no database, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const runbook = readFileSync(join(root, '_docs/provider-domains/FOUNDER_APPLY_COMMANDS.md'), 'utf8');
const doc = readFileSync(join(root, '_docs/provider-domains/PROVIDER_EDGE_PLAN_CHECK_2026-12-30.md'), 'utf8');

function blocksOf(text) {
  return [...text.matchAll(/```(\w*)\n([\s\S]*?)```/g)].map((m) => ({ lang: m[1], body: m[2] }));
}
const blocks = blocksOf(runbook);

test('Q-736 hygiene: every runbook block is bash, comment-free, and parses under bash -n', () => {
  assert.ok(blocks.length >= 4, `expected at least 4 founder blocks, found ${blocks.length}`);
  for (const [i, b] of blocks.entries()) {
    assert.equal(b.lang, 'bash', `block ${i + 1} must be a bash block`);
    assert.equal(b.body.includes('#'), false, `block ${i + 1} must not contain a # comment (breaks default zsh)`);
    const syntax = spawnSync('bash', ['-n'], { input: b.body, encoding: 'utf8' });
    assert.equal(syntax.status, 0, `block ${i + 1} bash -n: ${syntax.stderr}`);
  }
});

test('Q-736 hygiene: no block runs tofu apply/plan or a targeted apply; the only apply path is the checked-plan script', () => {
  for (const [i, b] of blocks.entries()) {
    assert.equal(/\btofu\s+(apply|plan)\b/.test(b.body), false, `block ${i + 1} must not run tofu apply/plan`);
    assert.equal(b.body.includes('-target'), false, `block ${i + 1} must not carry a -target`);
  }
  // whole file: no apply/destroy target command and no old fresh-account section left
  assert.equal(/`?tofu apply -target/.test(runbook), false, 'no tofu apply -target anywhere in the runbook');
  assert.equal(runbook.includes('FRESH-ACCOUNT ONLY from here'), false, 'old fresh-account targeted-apply section is retired');
  assert.match(runbook, /The old fresh-account `-target` bootstrap sequence is retired/);
  // journey targeted apply block is retired and points to the checked plan
  const journey = runbook.slice(runbook.indexOf('## Patient journey behaviour'), runbook.indexOf('## Rollback'));
  assert.equal(/tofu apply/.test(journey), false, 'journey section has no targeted apply');
  assert.match(journey, /part of the 11-add plan/);
  assert.match(journey, /Apply them through the same checked plan/);
  assert.match(journey, /do not run a targeted apply/);
  // the one documented apply path
  assert.match(runbook, /bash scripts\/separation\/provider-edge-apply\.sh/);
  assert.match(runbook, /Edge apply: apply the saved plan that was checked/);
  // the rollback section stays clearly labelled
  assert.match(runbook, /## Rollback \(nothing below is run by an agent\)/);
});

test('Q-736 hygiene: the founder-pasted setup and read-only blocks are intact and clean', () => {
  const all = blocks.map((b) => b.body).join('\n---\n');
  assert.match(all, /export AWS_PROFILE=aws-kiorly-profile/);
  assert.match(all, /tofu init -backend-config="bucket=\$STATE_BUCKET" -backend-config="key=staging\/frankfurt\/provider-sites\/terraform\.tfstate" -backend-config="region=eu-central-1"/);
  assert.match(all, /tofu state list \| sort/);
  // wildcard-record check (matches both octal-escaped 052. and a literal *) and distribution check
  assert.match(all, /contains\(Name, '052\.'\) \|\| starts_with\(Name, '\*'\)/);
  assert.match(all, /aws cloudfront list-distributions/);
  // reserved-name read-only check
  assert.match(all, /www\.test\.kiorly\.com/);
  assert.match(all, /mail\.test\.kiorly\.com/);
  // journey checks: expectations now in prose, block itself comment-free
  assert.match(all, /curl -sS -i -X POST "\$J\/session"/);
  assert.match(all, /\| grep -i '\^x-cache'/);
  assert.match(runbook, /Expected answers \(the block carries no comments/);
  // the plan block expectations live in prose (not as a trailing # on tofu plan)
  assert.match(runbook, /Do not run `tofu plan` by hand/);
  assert.equal(/^tofu plan/m.test(runbook), false);
});

test('Q-736 hygiene: the separate plan-check document founder block is still only the bash line', () => {
  const docBlocks = blocksOf(doc);
  const founder = docBlocks.find((b) => /provider-edge-apply\.sh/.test(b.body));
  assert.ok(founder, 'plan-check doc must point at the apply script');
  assert.equal(founder.body.trim(), 'bash scripts/separation/provider-edge-apply.sh');
  assert.equal(founder.body.includes('#'), false);
});

test('Q-736 hygiene (IR B1 on 2735ce25): retirement text says only the certificate/SNS/alarms were applied on 18 Dec; the rest is not applied yet', () => {
  // exactly what was applied on 18 Dec 2026; the edge/KVS/etc stay pending in the 11-add plan
  assert.match(runbook, /Only the certificate, the SNS topic and the three expiry alarms were applied on 18 Dec 2026/);
  assert.match(runbook, /KVS\/function\/policies, connection group, wildcard tenant and wildcard DNS are \*\*not applied yet\*\* — they are still the 11-add plan/);
  // the retired paragraph must NOT claim the seven steps were run
  assert.equal(/seven targeted `tofu apply` steps[^.]*were run on 18 Dec 2026/.test(runbook), false);
  assert.equal(runbook.includes('**Not applied**: plan is **11 add, 0 change, 0 destroy**'), true, 'state table still says the edge is not applied');
  // no stale claim about -target steps below (B3)
  assert.equal(runbook.includes('The `-target` steps below are FRESH-ACCOUNT ONLY'), false);
  assert.equal(runbook.includes('FRESH-ACCOUNT ONLY** (labelled per command)'), false);
});

test('Q-736 hygiene (IR B2 on 2735ce25): key rotation and custom tenants have no checked apply path yet; no pre-rotation secret change is advised', () => {
  assert.equal((runbook.match(/no checked apply path exists yet/g) || []).length, 2, 'rotation and custom tenants both say no checked apply path yet');
  assert.match(runbook, /an update of `aws_cloudfrontkeyvaluestore_key\.ingress_secret` is refused with STOP/);
  assert.match(runbook, /A reviewed checker change for an update plan is needed before rotation is run/);
  assert.match(runbook, /do not put `<new>` in Secrets Manager and do not remove `<old>` from the origin/);
  assert.match(runbook, /adding a key to `custom_tenants` produces an extra create that the current checker refuses with STOP/);
  assert.match(runbook, /a reviewed checker change is needed before a custom tenant is added/);
  // neither paragraph tells the founder to apply through the script as if it worked today
  assert.equal(/then put `<new>` in Secrets Manager and apply the checked plan through `bash scripts\/separation\/provider-edge-apply\.sh`/.test(runbook), false);
  assert.equal(/then create a new checked plan through `bash scripts\/separation\/provider-edge-apply\.sh`/.test(runbook), false);
});
