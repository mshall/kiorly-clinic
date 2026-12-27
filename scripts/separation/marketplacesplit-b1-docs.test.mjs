// AH-C2 Phase B window B1 (Marketplace): static guard for the inert role-split, rolecheck and rollback documents.
// Pure file reads: no AWS, no tofu, no database. Mirrors the Provider/platform document guards.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../../infra/tofu/live/staging/frankfurt/agent-roles');
const rd = (n) => readFileSync(join(dir, n), 'utf8');
const rolesTf = rd('marketplacesplit-roles.tf');
const split = rd('marketplacesplit-roles-split.sh');
const check = rd('marketplacesplit-roles-check.sh');
const rbTf = rd('marketplacesplit-b1-rollback.tf');
const rb = rd('marketplacesplit-b1-rollback.sh');
const apply = rd('marketplacesplit-roles-apply.sql');
const reverse = rd('marketplacesplit-roles-reverse.sql');
const code = (x) => x.split('\n').filter((l) => !/^\s*(#|--)/.test(l)).join('\n');
const all = [rolesTf, split, check, rbTf, rb, apply, reverse].join('\n');

test('three fixed T-11 documents under the marketplace-split prefix, no IAM or permission resource', () => {
  const names = [...(rolesTf + rbTf).matchAll(/name\s+=\s+"(kiorly-test-marketplace-split-[a-z0-9-]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(names, ['kiorly-test-marketplace-split-b1-rollback', 'kiorly-test-marketplace-split-rolecheck', 'kiorly-test-marketplace-split-rolesplit']);
  assert.equal(((rolesTf + rbTf).match(/Purpose = "T-11"/g) ?? []).length, 3);
  assert.doesNotMatch(rolesTf + rbTf, /aws_iam_|aws_ssm_(parameter|association)|aws_ssm_document_permission/);
});

test('the four roles are exactly owner, migrator, runtime, jobs, one fixed database', () => {
  for (const r of ['owner', 'migrator', 'runtime', 'jobs']) assert.match(apply, new RegExp(`kiorly_marketplace_${r}`));
  assert.equal((apply.match(/CREATE ROLE/g) ?? []).length, 2); // owner NOLOGIN + the three LOGIN roles in one statement
  assert.match(split, /^DB=kiorly_marketplace$/m);
  assert.match(check, /DB=kiorly_marketplace/);
});

test('rolesplit and rolecheck never DROP; DROP DATABASE exists only in the rollback, for the fixed name', () => {
  assert.doesNotMatch(code(split + check + apply + reverse), /\bDROP\s+(DATABASE|ROLE|SCHEMA)\b/i);
  const rbc = code(rb);
  assert.equal((rbc.match(/DROP DATABASE/g) ?? []).length, 1);
  assert.match(rbc, /DROP DATABASE \$DB"/);
  assert.match(rb, /^DB=kiorly_marketplace$/m);
  assert.doesNotMatch(code(rbTf), /DROP/);
});

test('rollback fails closed: confirm text, empty-database guards, exit 7, TEST host, deploy lock', () => {
  assert.match(rbTf, /allowedPattern = "\^\(check\|drop\)\$"/);
  assert.match(rbTf, /allowedPattern = "\^\(drop-empty-kiorly_marketplace\)\?\$"/);
  assert.match(rb, /\[ "\$CF" = "drop-empty-kiorly_marketplace" \]/);
  for (const g of ['user_tables', 'ledger_present', 'other_sessions', 'marketplace_container_on_this_db']) assert.match(rb, new RegExp(`g ${g} `));
  assert.match(rb, /exit 7/);
  assert.ok(code(rb).indexOf('exit 7') < code(rb).indexOf('DROP DATABASE'), 'guards before the drop');
  assert.match(rb, /\[ "\$KX_ENV" = "test" \]/);
  assert.match(rb, /flock -n 9/);
});

test('hash-checked SQL: placeholders, both hashes compared before any database work', () => {
  for (const p of ['@@APPLY_SQL@@', '@@REVERSE_SQL@@', '@@APPLY_SHA@@', '@@REVERSE_SHA@@']) assert.match(split, new RegExp(p));
  assert.match(rolesTf, /sha256\(local\.marketplace_roles_apply_sql\)/);
  assert.match(split, /exit 6/);
  assert.ok(split.indexOf('exit 6') < split.indexOf('kx_secret_get'));
});

test('jobs grants only OutboxEvent and InboxEvent; no money-table grant or revoke rule; pay ledger absence is asserted', () => {
  assert.match(apply, /ARRAY\['OutboxEvent','InboxEvent'\]/);
  assert.doesNotMatch(code(apply), /Payment|Ledger|PayLink|Payout/);
  assert.match(check, /c30 d 0 .*'LedgerEntry','LedgerTx'/);
  assert.equal((check.match(/'(LedgerEntry|LedgerTx|Payout|PaymentIntent|PaymentAttempt|PaymentDispute|PaymentMethodToken|Refund|PayLink|PayLinkIssue|PayRoutingDecision|PayWebhookInbox|PspSettlementFile|PspSettlementLine|PspSetting|PayKillSwitch|PayMatchSignal|PayOrgProviderPref|PayFraudAssessment)'/g) ?? []).length, 19);
});

test('rolecheck counts table-dependent checks separately on an empty database', () => {
  assert.match(check, /SKIP_TABLE_ABSENT/);
  assert.match(check, /skipped_table_absent=\$SKIP/);
});

test('no secret value, account id, principal or shell tracing; terraform interpolation not used in scripts', () => {
  assert.doesNotMatch(all, /\b\d{12}\b/);
  assert.doesNotMatch(all, /arn:aws/);
  assert.doesNotMatch(all, /(AKIA|ASIA)[A-Z0-9]{12,}/);
  assert.doesNotMatch(split + check + rb, /set -x|echo[^\n]*\$pw[mrj]\b|echo[^\n]*\$pg\b/);
  const strip = (s) => s.replace(/\$\{(KX_(LIB|LOCK|PG_CONTAINER|RUN|HOST_ENV)|5):-[^}]*\}/g, '');
  for (const s of [split, check, rb]) assert.doesNotMatch(strip(s), /\$\{/);
  assert.match(rolesTf, /file\("\$\{path\.module\}\/marketplacesplit-roles-check\.sh"\)/);
  assert.match(rbTf, /file\("\$\{path\.module\}\/marketplacesplit-b1-rollback\.sh"\)/);
});
