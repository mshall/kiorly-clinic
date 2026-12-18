#!/usr/bin/env node
// V3 hosted probes against AWS TEST. Unauthenticated, read-only (GET, plus POSTs that must be refused before any state is read or written).
// No credentials, no synthetic tenant touched, no flag changed. Refuses any host that is not *.test.kiorly.com.
// Usage: node tools/passport-qualify/v3/hosted-run.mjs --expect-marketplace <sha> [--expect-clinic <sha>]
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const UA = { 'user-agent': 'Mozilla/5.0 (kiorly-passport-qualify)' };
const OK_HOST = /^https:\/\/([a-z-]+\.)?test\.kiorly\.com(\/|$)/;
const get = async (url, init = {}) => {
  if (!OK_HOST.test(url)) throw new Error(`refusing non-TEST url ${url}`);
  const r = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(20000), ...init, headers: { ...UA, ...(init.headers ?? {}) } });
  const body = await r.text(); let json = null; try { json = JSON.parse(body); } catch { /* not json */ }
  return { status: r.status, headers: Object.fromEntries(r.headers), body, json };
};
const API = 'https://api.test.kiorly.com/api/v1';
const rows = [];
const rec = (id, tests, ok, evidence, note, status = ok ? 'PASS' : 'FAIL') => rows.push({ id, tests, status, evidence, note });
const probe = async (id, tests, fn) => { try { await fn(id, tests); } catch (e) { rec(id, tests, false, null, `probe error: ${e.message}`); } };

await probe('V3H01.marketplace.build', ['T04', 'T12'], async (id, t) => {
  const r = await get('https://admin.test.kiorly.com/build-id.json'); const want = arg('--expect-marketplace');
  rec(id, t, r.json?.buildId === want, 'https://admin.test.kiorly.com/build-id.json', `buildId ${r.json?.buildId} built ${r.json?.builtAt}; expected ${want}`);
});
await probe('V3H02.marketplace.health', ['T03'], async (id, t) => { const r = await get(`${API}/health/ready`); rec(id, t, r.status === 200, `${API}/health/ready`, `HTTP ${r.status}`); });
await probe('V3H03.clinic.build', ['T01'], async (id, t) => {
  const r = await get('https://clinics.test.kiorly.com/build-id.json'); const want = arg('--expect-clinic');
  rec(id, t, want ? r.json?.buildId === want : /^[0-9a-f]{40}$/.test(r.json?.buildId ?? ''), 'https://clinics.test.kiorly.com/build-id.json', `buildId ${r.json?.buildId}${want ? `; expected ${want}` : ''}`);
});
// authentication is enforced on every patient and ops V3 route; refused before any read or write
const AUTH = [['GET', 'me/passport-v3/navigation'], ['GET', 'me/passport-v3/coming-soon'], ['POST', 'me/passport-v3/coming-soon/subscriptions'], ['POST', 'me/passport-v3/coming-soon/withdraw-all'], ['POST', 'me/passport-v3/links/redeem'], ['POST', 'me/passport-v3/push/bind'], ['POST', 'me/passport-v3/app-growth/events'], ['GET', 'me/passport-v2/app-control/config'], ['POST', 'me/passport-v2/app-control/recheck'], ['POST', 'me/passport-v2/app-control/marketplace/opt-in'], ['GET', 'admin/passport-v2/app-control/versions'], ['POST', 'admin/passport-v2/app-control/kill'], ['GET', 'admin/passport-v3/app-growth/view'], ['GET', 'admin/passport-scale/v3/g2/settings'], ['GET', 'ops/passport-v3/route-registry'], ['GET', 'ops/passport-v3/association']];
await probe('V3H04.auth-enforced', ['T08', 'T06'], async (id, t) => {
  const bad = [];
  for (const [m, p] of AUTH) { const r = await get(`${API}/${p}`, { method: m, ...(m === 'POST' ? { headers: { 'content-type': 'application/json' }, body: '{}' } : {}) }); if (r.status !== 401 && r.status !== 403) bad.push(`${m} ${p} -> ${r.status}`); }
  rec(id, t, bad.length === 0, `${AUTH.length} routes under ${API}`, bad.length ? `NOT refused: ${bad.join('; ')}` : `${AUTH.length} routes refuse an anonymous caller (401/403)`);
});
await probe('V3H05.links-default-off', ['T08'], async (id, t) => {
  const a = await get(`${API}/public/passport-v3/links/zzzz-synthetic-unknown-ref/preview`);
  const b = await get(`${API}/partner/passport-v3/link-intents`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  const off = a.status === 403 && a.json?.code === 'FEATURE_DISABLED' && b.status === 403 && b.json?.code === 'FEATURE_DISABLED';
  rec(id, t, off && /noindex/.test(a.headers['x-robots-tag'] ?? ''), `${API}/public/passport-v3/links/:ref/preview`, `links flag ${a.json?.key ?? '?'} is OFF on TEST: preview ${a.status} ${a.json?.code}, issue ${b.status} ${b.json?.code}; x-robots-tag ${a.headers['x-robots-tag']}; safe default confirmed, link behaviour behind the flag is NOT exercised here`);
});
await probe('V3H06.association-files', ['T08'], async (id, t) => {
  const a = await get('https://app.test.kiorly.com/.well-known/apple-app-site-association'); const g = await get('https://app.test.kiorly.com/.well-known/assetlinks.json');
  const txt = `${a.body}\n${g.body}`; const hasPlaceholder = /TODO_NEEDS_HUMAN/.test(txt); const patient = /com\.kiorly\.app/.test(txt);
  rec(id, t, false, 'https://app.test.kiorly.com/.well-known/{apple-app-site-association,assetlinks.json}', `served (HTTP ${a.status}/${g.status}) but placeholders=${hasPlaceholder} and com.kiorly.app listed=${patient}; Apple Team ID and Android SHA-256 fingerprints missing, so Universal Links/App Links are not verifiable`, 'BLOCKED');
});
await probe('V3H07.security-headers', ['T08'], async (id, t) => {
  const r = await get(`${API}/me/passport-v3/navigation`); const h = r.headers;
  rec(id, t, h['referrer-policy'] === 'no-referrer' && /noindex/.test(h['x-robots-tag'] ?? ''), `${API}/me/passport-v3/navigation`, `referrer-policy ${h['referrer-policy']}, x-robots-tag ${h['x-robots-tag']}`);
});
const ev = { schema: 1, label: 'VERIFIED_TEST for the rows marked PASS (unauthenticated hosted probes only); authenticated journeys, flag-on behaviour, native app and devices are NOT covered', at: new Date().toISOString(), expect_marketplace: arg('--expect-marketplace'), expect_clinic: arg('--expect-clinic'), rows };
mkdirSync(resolve(here, 'evidence'), { recursive: true });
writeFileSync(resolve(here, 'evidence/hosted-v3.json'), JSON.stringify(ev, null, 1) + '\n');
for (const r of rows) console.log(`${r.status.padEnd(8)} ${r.id}: ${r.note}`);
process.exit(rows.some((r) => r.status === 'FAIL') ? 1 : 0);
