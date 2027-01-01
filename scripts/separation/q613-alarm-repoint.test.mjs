// Q-613 prepared change: provider-edge certificate-expiry alarms must publish to the monitored TEST sink kx-test-alerts-edge.
// Offline file checks only: no tofu plan, no AWS, no state read. The re-point is a separate reviewed change and MUST NOT be folded
// into the 11-create provider-edge plan: the recorded plan for it has a destroy (the empty stack topic).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const rd = (rel) => readFileSync(join(root, rel), 'utf8');
const MONITORED = 'arn:aws:sns:us-east-1:990597228737:kx-test-alerts-edge';

test('Q-613: provider-sites stack passes the monitored TEST alarm topic in terraform.tfvars', () => {
  const tfvars = rd('infra/tofu/live/staging/frankfurt/provider-sites/terraform.tfvars');
  const m = /^\s*alarm_topic_arn\s*=\s*"([^"]+)"/m.exec(tfvars);
  assert.ok(m, 'terraform.tfvars must set alarm_topic_arn (prepared Q-613 re-point)');
  assert.equal(m[1], MONITORED);
  assert.match(tfvars, /^# TEST only\./m, 'the stack tfvars stays TEST only');
});

test('Q-613: the alarm module uses the passed topic and creates no unmonitored stack topic when it is set', () => {
  const mod = rd('infra/tofu/modules/aws/provider-site-edge/main.tf');
  const vars = rd('infra/tofu/modules/aws/provider-site-edge/variables.tf');
  assert.match(mod, /alarm_topic_arn\s*=\s*var\.alarm_topic_arn != null \? var\.alarm_topic_arn : aws_sns_topic\.cert_alerts\[0\]\.arn/);
  assert.match(mod, /resource "aws_sns_topic" "cert_alerts" \{\s*count\s*=\s*var\.alarm_topic_arn == null \? 1 : 0/);
  assert.match(mod, /alarm_actions\s*=\s*\[local\.alarm_topic_arn\]/);
  assert.match(vars, /variable "alarm_topic_arn"[\s\S]*?default\s*=\s*null/);
});

test('Q-613: the prepared-change record states the destroy and that it cannot be folded into the 11-create plan', () => {
  const rel = '_docs/provider-domains/Q613_ALARM_REPOINT_PREPARED_2027-01-01.md';
  assert.ok(existsSync(join(root, rel)), 'prepared-change record exists');
  const doc = rd(rel);
  assert.match(doc, /destroy/i);
  assert.match(doc, /must\s+not\s+be\s+folded\s+into\s+the\s+11-create\s+plan/i);
  assert.match(doc, /no\s+apply/i);
  assert.match(doc, /kx-test-alerts-edge/);
});
