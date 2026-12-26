#!/usr/bin/env node
// AH-C2 P12-01: read-only static call-site inventory of the 17 modules that reach the 19 W1 (comms) models.
// Read-only: reads TypeScript files from a marketplace checkout and a backend-components (platform library) checkout; writes nothing unless --json/--md is given.
// Usage: node _docs/separation/tools/ah-c2-p12-01-w1-callsites.mjs --marketplace <checkout> --platform <checkout> [--json out.json] [--md out.md] [--allow-drift] [--quiet]
// Pinned refs used for the P12-01 note: marketplace 0b860debc0ac5ac573541016df3ebd2b4101d8f4, platform e1b680de458255f5a4dbc4cf539656fb6f097a8b (= libs.lock.json pin, @kiorly/platform 0.34.0).
//
// What is counted (all STATIC, lower bound, heuristics stated):
//   delegate  - direct Prisma delegate calls `<x>.<model>.<op>(` for the 19 W1 models in the 17 module directories of both roots (spec/test files excluded, node_modules/dist excluded).
//               READ ops: findMany findFirst findUnique findUniqueOrThrow findFirstOrThrow count aggregate groupBy. WRITE ops: create createMany createManyAndReturn update updateMany upsert delete deleteMany.
//               The expected direct totals on the pinned refs are 191 sites in 30 files: 100 reads, 91 writes (equal to the T-A8 staticReach W1 totals).
//   raw-sql   - a W1 model/table name inside a $queryRaw/$executeRaw call text. Expected 0 on the pinned refs (the scan does not see a table name held in a variable).
//   send      - MessagingHub.send / sendWithFailover, EngagementService.notify, or the notification-layer dispatch (createPlatformNotifier -> service.dispatch).
//   inbound   - MessagingHub.receive / onInbound / handleStatusWebhook, and onSuppressed/onReply/onStatusChanged hook registration.
//   hub-state - MessagingHub list/stats/simulate/simulateDeliveries/clear/getState/setState/suppress/suppressHash in the 17 modules (read-only/list/state calls only where the file imports MessagingHub).
//   lib-call  - calls into another library service that reads or writes W1 rows: EngagementService methods and SuppressionService methods.
// Every direct/other site must match a disposition rule below (g2 = covered by a comms-owner G2 op; notify = covered by notify.send; owner = owner-side only, no port caller;
// gap = NOT covered by notify.send or any G2 op). A site with no rule is printed as UNCATEGORISED and makes the script exit 1. Any change in the pinned refs that moves
// a call site (or a direct total) also exits 1 unless --allow-drift is passed; that is how a stale table is detected.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const flag = (k) => process.argv.includes(k);
if (flag('--help') || !arg('--marketplace') || !arg('--platform')) {
  console.error('usage: node _docs/separation/tools/ah-c2-p12-01-w1-callsites.mjs --marketplace <checkout> --platform <checkout> [--json out.json] [--md out.md] [--allow-drift] [--quiet]');
  process.exit(2);
}
const rootMp = path.resolve(arg('--marketplace'));
const rootPl = path.resolve(arg('--platform'));
const roots = [
  { label: 'mp', repo: 'marketplace', src: path.join(rootMp, 'apps/api/src') },
  { label: 'pl', repo: 'backend-components', src: path.join(rootPl, 'src') },
];
for (const r of roots) if (!fs.existsSync(r.src)) { console.error(`missing source dir: ${r.src}`); process.exit(2); }

const MODULES = ['channel-config', 'channels', 'comms', 'content-i18n', 'continuity', 'engagement', 'growth', 'messaging', 'ops', 'partner-leads', 'passport-v2-g1', 'passport-v3-g4', 'patient', 'patient-trust', 'providers', 'qualification', 'webhooks'];
const W1_MODELS = ['ChannelDeadLetter', 'CommsNonce', 'CommsProductConfig', 'CommsSenderProfile', 'CommsTemplate', 'Communication', 'CommunicationAttempt', 'CommunicationDedupe', 'CommunicationSuppression', 'DeviceModel', 'DeviceToken', 'InboundEventInbox', 'Message', 'MessageLog', 'MessagingChannelState', 'NotificationPreference', 'ProviderOtp', 'WhatsappContactWindow', 'WhatsappTemplate'];
const accessorOf = (m) => m[0].toLowerCase() + m.slice(1);
const ACCESSORS = new Map(W1_MODELS.map((m) => [accessorOf(m), m]));
const READ = new Set(['findMany', 'findFirst', 'findUnique', 'findUniqueOrThrow', 'findFirstOrThrow', 'count', 'aggregate', 'groupBy']);
const WRITE = new Set(['create', 'createMany', 'createManyAndReturn', 'update', 'updateMany', 'upsert', 'delete', 'deleteMany']);
const DELEGATE_RE = new RegExp(`(?:\\.|\\?\\.)\\s*(${[...ACCESSORS.keys()].join('|')})\\s*\\.\\s*(\\w+)\\s*\\(`, 'g');
const RAW_RE = /\$(?:queryRaw|executeRaw)(?:Unsafe)?\b/g;
const MESS_METHODS = new Set(['send', 'sendWithFailover', 'receive', 'suppress', 'suppressHash', 'list', 'stats', 'simulate', 'simulateDeliveries', 'clear', 'getState', 'setState', 'handleStatusWebhook', 'onInbound', 'onSuppressed', 'onReply', 'onStatusChanged']);
const ENG_METHODS = new Set(['inbox', 'markRead', 'preferences', 'setPreference', 'marketingSentSince', 'messageLog', 'deliver', 'activeDevices', 'listDevices', 'registerDevice', 'removeDevice', 'notify', 'cancelBookingMessages', 'scheduleReviewInvite', 'scheduleBookingReminders', 'processDue', 'registerDeliveryGuard']);
const SUPP_METHODS = new Set(['add', 'lift', 'liftOwnOptOut', 'isSuppressed', 'isHashSuppressed']);

// ── dispositions (assigned by reading the pinned code; see the P12-01 note for the evidence of each row) ──
// g2 target = comms-owner op of the G2 design (AH_C2_G2_COMMS_READ_PORT_DESIGN_2026-12-27.md); notify = notify.send (existing port op);
// owner = owner-side only (pipeline / admin / S5 unmount); gap = no notify.send and no G2 op covers this site today.
const FILE_RULES = {
  // marketplace modules
  'mp channels/whatsapp-booking.service.ts': { lines: { 88: ['g2', 'setPreference (source STOP_KEYWORD, enabled false)'] } },
  'mp continuity/handoff.service.ts': { lines: { 49: ['g2', 'messageStatus (dedupeKeyPrefix)'], 195: ['g2', 'messageStatus (dedupeKeyPrefix)'], 198: ['g2', 'requeueFailed (LAB_RESULT_RELEASED prefix)'] } },
  'mp growth/lifecycle/lifecycle-admin.controller.ts': { lines: { 76: ['gap', 'suppression-admin-read'], 89: ['gap', 'suppression-admin-read'], 100: ['gap', 'suppression-admin-write'] }, other: { 113: ['notify', 'notify.send'] } },
  'mp growth/lifecycle/send-gate.service.ts': { lines: { 50: ['g2', 'getPreferences'], 63: ['g2', 'messageStatus'], 109: ['g2', 'messageStatus'] } },
  'mp growth/lifecycle/lifecycle-state.service.ts': { lines: { 27: ['gap', 'device-registry-read'] } },
  'mp partner-leads/lead-alerts.service.ts': { lines: { 161: ['gap', 'device-registry-read'] }, other: { 143: ['gap', 'send-lead-alert (notify.send candidate: OPS_LEAD_ALERT template exists; staff preference store differs)'] } },
  'mp passport-v3-g4/link-intent.service.ts': { lines: { 86: ['gap', 'device-registry-read'] } },
  'mp passport-v3-g4/link-notification.service.ts': { lines: { 33: ['g2', 'getPreferences'], 59: ['gap', 'device-registry-read'], 61: ['gap', 'send-push-lock-screen (not a TEMPLATES kind, raw PUSH payload)'] } },
  'mp patient-trust/patient-notice.service.ts': { lines: { 35: ['gap', 'delivery-guard (callback registered into the owner pipeline)'], 73: ['g2', 'countRecent'], 74: ['g2', 'countRecent'], 75: ['g2', 'countRecent'], 88: ['g2', 'messageStatus'], 97: ['gap', 'device-registry-read'], 103: ['notify', 'notify.send'], 122: ['g2', 'messageStatus'], 130: ['g2', 'markRead'] } },
  // backend-components (platform library) modules
  'pl channel-config/dead-letter.service.ts': { default: ['owner', 'owner retry ledger / admin dead-letters (module STAY-DI: owner-only gap)'] },
  'pl comms/comms.service.ts': { default: ['owner', 'owner pipeline (S5-CAND)'] },
  'pl comms/comms-admin.service.ts': { default: ['owner', 'owner admin (S5-CAND)'] },
  'pl comms/comms.guard.ts': { default: ['owner', 'owner ingress guard (S5-CAND)'] },
  'pl comms/web-push.sender.ts': { default: ['owner', 'owner Web Push sender (S5-CAND)'] },
  'pl content-i18n/content-i18n.service.ts': { default: ['gap', 'owner-read-comms-template (module STAY-DI)'] },
  'pl engagement/dev-samples.controller.ts': { default: ['owner', 'owner dev/admin endpoint'] },
  'pl engagement/engagement.service.ts': { lines: {
    59: ['owner', 'owner pipeline preference callback'], 103: ['g2', 'marketingSentSince'], 136: ['owner', 'owner pipeline (notify queue)'], 138: ['owner', 'owner pipeline (notify queue)'], 153: ['owner', 'owner pipeline (deliver)'], 157: ['owner', 'owner pipeline (deliver)'], 201: ['owner', 'owner pipeline (deliver)'], 205: ['owner', 'owner pipeline (deliver)'], 257: ['owner', 'owner pipeline (processDue)'],
    272: ['gap', 'cancelBookingMessages (library write called by records module)'], 280: ['gap', 'device-registry-read'], 286: ['gap', 'device-registry-write'], 292: ['gap', 'device-registry-read'], 293: ['gap', 'device-registry-write'], 298: ['gap', 'device-registry-write'],
    305: ['g2', 'listInApp'], 318: ['g2', 'markRead'], 322: ['g2', 'getPreferences'], 326: ['g2', 'setPreference'], 330: ['owner', 'owner admin (ops messageLog)'],
  }, other: { 62: ['owner', 'owner pipeline suppression read'], 68: ['owner', 'owner pipeline suppression read'] } },
  'pl messaging/messaging.hub.ts': { default: ['owner', 'owner pipeline single sender (module STAY-DI: owner-only gap)'] },
  'pl messaging/whatsapp/wa-store.ts': { default: ['owner', 'owner pipeline WhatsApp window/template store (follows hub)'] },
  'pl messaging/dev-messaging.controller.ts': { default: ['owner', 'owner dev endpoint'], other: { 44: ['owner', 'owner dev receive'], 45: ['owner', 'owner dev view'], 54: ['owner', 'owner dev view'], 60: ['owner', 'owner dev tick'], 65: ['owner', 'owner dev clear'], 75: ['owner', 'owner dev webhook simulate'] } },
  'pl messaging/messaging-ops.service.ts': { default: ['owner', 'owner admin test-send'], other: { 65: ['owner', 'owner admin state view'], 116: ['owner', 'owner admin test send'], 147: ['owner', 'owner admin state write'] } },
  'pl messaging/messaging-webhook.controller.ts': { other: { 40: ['owner', 'owner provider webhook'], 48: ['owner', 'owner provider webhook'], 68: ['owner', 'owner one-click unsubscribe suppression'] } },
  'pl messaging/notification.bridge.ts': { other: { 37: ['owner', 'owner transport adapter (notification layer -> hub)'] } },
  'pl ops/internal-dashboards.service.ts': { default: ['owner', 'owner admin analytics'] },
  'pl ops/control-center-customer-success.service.ts': { default: ['owner', 'owner admin analytics'] },
  'pl ops/executive-dashboard.service.ts': { default: ['owner', 'owner admin analytics'] },
  'pl ops/ops.controller.ts': { other: { 141: ['owner', 'owner admin view (engagement.messageLog)'], 144: ['owner', 'owner admin view'], 148: ['owner', 'owner admin view'], 153: ['owner', 'owner admin simulate'], 155: ['owner', 'owner admin simulate'] } },
  'pl passport-v2-g1/hub/hub.service.ts': { default: ['g2', 'getPreferences (library route step; alternative S5 unmount of passport-v2-g1)'] },
  'pl patient/consent/preference-centre.service.ts': { lines: { 55: ['g2', 'getPreferences'], 98: ['g2', 'setPreference'], 105: ['g2', 'setPreference'], 109: ['g2', 'setPreference'] }, other: { 63: ['gap', 'suppression-read'], 97: ['gap', 'suppression-write'] } },
  'pl patient/consent/suppression.service.ts': { default: ['gap', 'suppression-read/write (no comms-owner op)'] },
  'pl providers/providers.stores.ts': { default: ['gap', 'provider-otp'] },
  'pl qualification/qualification.service.ts': { default: ['owner', 'owner admin qualification registry (S5-CAND unmount)'] },
  'pl webhooks/webhook-inbox.store.ts': { default: ['owner', 'owner inbound inbox store (S5-CAND unmount)'] },
  'pl webhooks/webhooks.service.ts': { default: ['owner', 'owner admin inbound dead-letter view (S5-CAND)'] },
};
// other-site rule overrides for files that also have delegate rules
const OTHER_RULES = {
  'mp channels/channels.controller.ts': { 44: ['gap', 'inbound-receive (hub.receive writes MessageLog)'] },
  'mp channels/whatsapp-booking.service.ts': { 46: ['gap', 'inbound-receive (hub.onInbound)'], 49: ['gap', 'send-whatsapp-conversational'], 86: ['gap', 'suppression-write'] },
  'mp continuity/handoff.service.ts': { 199: ['g2', 'requeueFailed (delivery happens in the owner)'] },
  'mp continuity/recall.service.ts': { 143: ['notify', 'notify.send'] },
  'mp growth/lifecycle/lifecycle-admin.controller.ts': { 82: ['gap', 'suppression-admin-write'] },
  'mp growth/lifecycle/send-gate.service.ts': { 51: ['gap', 'device-registry-read'], 54: ['gap', 'suppression-read'], 55: ['g2', 'marketingSentSince'], 93: ['notify', 'notify.send'] },
  'mp passport-v3-g4/link-notification.service.ts': { 61: ['gap', 'send-push-lock-screen (not a TEMPLATES kind, raw PUSH payload)'] },
  'mp patient-trust/patient-notice.service.ts': { 35: ['gap', 'delivery-guard (callback registered into the owner pipeline)'], 97: ['gap', 'device-registry-read'], 103: ['notify', 'notify.send'] },
  'pl comms/comms.service.ts': { 72: ['owner', 'owner hub hook onSuppressed'], 73: ['owner', 'owner hub hook onReply'], 74: ['owner', 'owner hub hook onStatusChanged'], 267: ['owner', 'owner send through hub (S5-CAND)'], 520: ['owner', 'owner opt-out suppression (S5-CAND)'] },
  'pl engagement/dev-samples.controller.ts': { 40: ['owner', 'owner dev sample send'] },
  'pl messaging/messaging-webhook.controller.ts': { 40: ['owner', 'owner provider webhook'], 48: ['owner', 'owner provider webhook'], 68: ['owner', 'owner one-click unsubscribe suppression'] },
  'pl messaging/notification.bridge.ts': { 37: ['owner', 'owner transport adapter (notification layer -> hub)'] },
  'pl ops/ops.controller.ts': { 141: ['owner', 'owner admin view (engagement.messageLog)'], 144: ['owner', 'owner admin view'], 148: ['owner', 'owner admin view'], 153: ['owner', 'owner admin simulate'], 155: ['owner', 'owner admin simulate'] },
  'pl patient/consent/preference-centre.service.ts': { 63: ['gap', 'suppression-read'], 97: ['gap', 'suppression-write'] },
};

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', 'dist', '.git'].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.ts') && !e.name.endsWith('.spec.ts') && !e.name.endsWith('.test.ts') && !e.name.endsWith('.d.ts')) out.push(p);
  }
  return out;
}
const lineAt = (text, idx) => text.slice(0, idx).split('\n').length;
function balancedEnd(text, openIdx) {
  let depth = 0;
  for (let i = openIdx; i < text.length && i < openIdx + 8000; i++) {
    const c = text[i];
    if (c === '(') depth++;
    else if (c === ')') { depth--; if (depth === 0) return i + 1; }
  }
  return Math.min(text.length, openIdx + 8000);
}

const files = [];
const otherSites = [];
const modelAgg = new Map(W1_MODELS.map((m) => [m, { model: m, reads: 0, writes: 0, modules: new Set(), files: new Set() }]));
let rawSqlFiles = 0;
const uncategorised = [];
const seenMods = new Set();

for (const root of roots) {
  for (const mod of MODULES) {
    for (const file of walk(path.join(root.src, mod))) {
      const rel = path.relative(root.src, file).split(path.sep).join('/');
      const key = `${root.label} ${rel}`;
      const text = fs.readFileSync(file, 'utf8');
      const lines = text.split('\n');
      const rule = FILE_RULES[key] ?? {};
      const otherRule = OTHER_RULES[key] ?? rule.other ?? {};
      const importsMessagingHub = /\bMessagingHub\b|messaging\/messaging-public/.test(text);
      // direct delegate sites
      const sites = [];
      for (const m of text.matchAll(DELEGATE_RE)) {
        const op = m[2];
        if (!READ.has(op) && !WRITE.has(op)) continue;
        const model = ACCESSORS.get(m[1]);
        const line = lineAt(text, m.index);
        const kind = READ.has(op) ? 'read' : 'write';
        const r = rule.lines?.[line] ?? rule.default;
        const site = { line, model, op, kind, coverage: r ? r[0] : 'UNCATEGORISED', target: r ? r[1] : op };
        if (!r) uncategorised.push({ where: `${key}:${line}`, detail: `${model}.${op}` });
        sites.push(site);
        seenMods.add(mod);
      }
      // raw SQL: a W1 model/table name inside a raw call (lower bound, only literal names in the call text)
      let raws = 0;
      for (const m of text.matchAll(RAW_RE)) {
        raws++;
        let end = Math.min(text.length, m.index + 4000);
        const open = text.slice(m.index + m[0].length).match(/^\s*(?:<[^>]*>)?\s*([(`])/);
        if (open) {
          const at = m.index + m[0].length + text.slice(m.index + m[0].length).indexOf(open[1]);
          if (open[1] === '(') end = balancedEnd(text, at);
          else { const close = text.indexOf('`', at + 1); if (close > at) end = close + 1; }
        }
        const call = text.slice(m.index, end);
        for (const model of W1_MODELS) {
          if (new RegExp(`(?:^|[^A-Za-z])${model}(?:[^A-Za-z]|$)`).test(call)) {
            const line = lineAt(text, m.index);
            uncategorised.push({ where: `${key}:${line}`, detail: `raw-sql ${model}` });
            sites.push({ line, model, op: 'raw', kind: 'write', coverage: 'UNCATEGORISED', target: 'raw-sql' });
          }
        }
      }
      if (raws) rawSqlFiles++;
      // other W1-relevant call sites (send / inbound / hub-state / lib-call)
      const addOther = (line, kind, detail, alias) => {
        const r = otherRule[line] ?? rule.other?.[line];
        if (!r) uncategorised.push({ where: `${key}:${line}`, detail: `${kind}: ${detail}` });
        otherSites.push({ repo: root.label, module: mod, file: rel, line, kind, detail: alias ? `${detail} (${alias})` : detail, coverage: r ? r[0] : 'UNCATEGORISED', target: r ? r[1] : detail });
      };
      if (importsMessagingHub) {
        for (const m of text.matchAll(/(?:\.|\b)hub\s*\.\s*(\w+)\s*\(/g)) {
          const meth = m[1];
          if (!MESS_METHODS.has(meth)) continue;
          // skip the declaration/import noise if any (only call syntax is matched by the trailing '(')
          const line = lineAt(text, m.index);
          let kind = 'hub-state';
          if (meth === 'send' || meth === 'sendWithFailover') kind = 'send';
          else if (['receive', 'onInbound', 'handleStatusWebhook', 'onSuppressed', 'onReply', 'onStatusChanged'].includes(meth)) kind = 'inbound';
          addOther(line, kind, `hub.${meth}`, '');
        }
      }
      for (const m of text.matchAll(/\bnotifier\s*\.\s*service\s*\.\s*dispatch\s*\(/g)) addOther(lineAt(text, m.index), 'send', 'notifier.service.dispatch', '');
      for (const m of text.matchAll(/\bengagement\s*\.\s*(\w+)\s*\(/g)) if (ENG_METHODS.has(m[1]) && !/\.engagement\./i.test(m[0])) addOther(lineAt(text, m.index), m[1] === 'notify' ? 'send' : 'lib-call', `engagement.${m[1]}`, '');
      for (const m of text.matchAll(/\bsuppression\s*\.\s*(\w+)\s*\(/g)) if (SUPP_METHODS.has(m[1])) addOther(lineAt(text, m.index), 'lib-call', `suppression.${m[1]}`, '');
      if (sites.length) {
        sites.sort((a, b) => a.line - b.line);
        for (const s of sites) {
          const a = modelAgg.get(s.model); a.reads += s.kind === 'read' ? 1 : 0; a.writes += s.kind === 'write' ? 1 : 0; a.modules.add(mod); a.files.add(`${root.label}:${rel}`);
        }
        files.push({ repo: root.label, module: mod, file: rel, reads: sites.filter((s) => s.kind === 'read').length, writes: sites.filter((s) => s.kind === 'write').length, models: [...new Set(sites.map((s) => s.model))].sort(), sites });
      }
    }
  }
}
otherSites.sort((a, b) => `${a.repo}:${a.file}:${a.line}`.localeCompare(`${b.repo}:${b.file}:${b.line}`));
const direct = files.flatMap((f) => f.sites.map((s) => ({ ...s, repo: f.repo, module: f.module, file: f.file })));
const read = direct.filter((s) => s.kind === 'read').length;
const write = direct.filter((s) => s.kind === 'write').length;
const raw = direct.filter((s) => s.op === 'raw').length;
const totals = {
  modules: seenMods.size, models: [...modelAgg.values()].filter((a) => a.reads + a.writes > 0).length, directFiles: files.length, directSites: direct.length - raw, reads: read, writes: write, rawSqlSites: raw, rawSqlFiles,
  otherSites: otherSites.length, sendSites: otherSites.filter((s) => s.kind === 'send').length,
  uncategorised: uncategorised.length,
};
const EXPECTED = { modules: 17, models: 19, directFiles: 30, directSites: 191, reads: 100, writes: 91, rawSqlSites: 0 };
const drift = Object.entries(EXPECTED).filter(([k, v]) => totals[k] !== v);
const problems = [];
if (uncategorised.length) problems.push(`${uncategorised.length} uncategorised site(s)`);
if (drift.length) problems.push(`drift vs pinned expectation: ${drift.map(([k, v]) => `${k} ${totals[k]} != ${v}`).join(', ')}`);
const ok = uncategorised.length === 0 && (drift.length === 0 || flag('--allow-drift'));

// summary by coverage and target
const summarize = (arr) => {
  const m = new Map();
  for (const s of arr) { const key = `${s.coverage}|${s.target}`; const cur = m.get(key) ?? { coverage: s.coverage, target: s.target, n: 0 }; cur.n++; m.set(key, cur); }
  return [...m.values()].sort((a, b) => a.coverage.localeCompare(b.coverage) || b.n - a.n || a.target.localeCompare(b.target));
};
const gitRev = (p) => { try { return execFileSync('git', ['-C', p, 'rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return 'UNKNOWN'; } };
const pins = { marketplace: arg('--marketplace-ref') ?? gitRev(rootMp), platform: arg('--platform-ref') ?? gitRev(rootPl) };
const out = {
  schema: 'ah-c2-p12-01-w1-callsites/1', generatedBy: '_docs/separation/tools/ah-c2-p12-01-w1-callsites.mjs', pins, labels: ['STATIC', 'CODE-READ', 'PROPOSAL'],
  modules: MODULES, models: [...modelAgg.values()].map((a) => ({ model: a.model, reads: a.reads, writes: a.writes, modules: [...a.modules].sort(), files: [...a.files].sort() })),
  totals, expected: EXPECTED, drift, files, otherSites, uncategorised,
  summary: { direct: summarize(direct.filter((s) => s.op !== 'raw')), other: summarize(otherSites) },
};
if (arg('--json')) { fs.mkdirSync(path.dirname(path.resolve(arg('--json'))), { recursive: true }); fs.writeFileSync(arg('--json'), JSON.stringify(out, null, 2) + '\n'); }
// markdown tables (for the note): direct per-file and other sites
const md = [];
md.push('### Direct W1 delegate sites per file (STATIC)', '', '| Module | Repo | File | r | w | Models | Coverage |', '|---|---|---|---:|---:|---|---|');
for (const f of files) md.push(`| ${f.module} | ${f.repo} | \`${f.file}\` | ${f.reads} | ${f.writes} | ${f.models.join(', ')} | ${[...new Set(f.sites.map((s) => `${s.coverage}:${s.target}`))].join('; ').replace(/\|/g, '/')} |`);
md.push('', '### Other W1-relevant call sites (STATIC)', '', '| # | Module | File:line | Kind | Call | Coverage | Target |', '|---:|---|---|---|---|---|---|');
otherSites.forEach((s, i) => md.push(`| ${i + 1} | ${s.module} | \`${s.file}:${s.line}\` | ${s.kind} | ${s.detail} | ${s.coverage} | ${s.target.replace(/\|/g, '/')} |`));
if (arg('--md')) fs.writeFileSync(arg('--md'), md.join('\n') + '\n');

if (!flag('--quiet')) {
  console.log(`P12-01 W1 call-site inventory (STATIC) | pins: marketplace ${pins.marketplace.slice(0, 10)}, platform ${pins.platform.slice(0, 10)}`);
  console.log(`modules ${totals.modules}/17, models ${totals.models}/19, direct sites ${totals.directSites} in ${totals.directFiles} files (read ${totals.reads}, write ${totals.writes}), raw-sql ${totals.rawSqlSites} (files with raw SQL: ${totals.rawSqlFiles})`);
  console.log(`other sites ${totals.otherSites} (send ${totals.sendSites}); uncategorised ${totals.uncategorised}`);
  console.log('by disposition (direct):'); for (const s of out.summary.direct) console.log(`  ${s.coverage.padEnd(5)} ${String(s.n).padStart(3)}  ${s.target}`);
  console.log('by disposition (other):'); for (const s of out.summary.other) console.log(`  ${s.coverage.padEnd(5)} ${String(s.n).padStart(3)}  ${s.target}`);
  if (uncategorised.length) { console.log('UNCATEGORISED:'); for (const u of uncategorised) console.log(`  ${u.where}  ${u.detail}`); }
  if (drift.length) console.log(`DRIFT: ${drift.map(([k, v]) => `${k} ${totals[k]} != ${v}`).join(', ')}`);
  console.log(ok ? (drift.length ? 'RESULT: OK only with --allow-drift (0 uncategorised; counts differ from the pinned expectation)' : 'RESULT: OK (0 uncategorised; pinned counts reproduced)') : 'RESULT: FAIL — review uncategorised sites or drift before reusing this table');
}
process.exit(ok ? 0 : 1);
