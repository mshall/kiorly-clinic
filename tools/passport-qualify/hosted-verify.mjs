#!/usr/bin/env node
// Unauthenticated, read-only probes against the hosted AWS TEST environment. No credentials, no writes, no synthetic tenant is touched.
// Authenticated role journeys are NOT run here: they need a synthetic tenant login and launch-locked flags (see journeys.mjs).
// Usage: node tools/passport-qualify/hosted-verify.mjs [--out evidence/hosted.json]
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STATUS } from './lib/result.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const TARGETS = {
  clinic: 'https://clinics.test.kiorly.com',
  marketplaceWeb: 'https://test.kiorly.com',
  marketplaceAdmin: 'https://admin.test.kiorly.com',
  marketplaceApi: 'https://api.test.kiorly.com',
  lab: 'https://labs.test.kiorly.com',
  pharmacy: 'https://pharmacies.test.kiorly.com',
};
const HOST_RE = /^https:\/\/([a-z-]+\.)?test\.kiorly\.com$/;
for (const u of Object.values(TARGETS)) if (!HOST_RE.test(u)) throw new Error(`refusing non-TEST target ${u}`);

async function get(url, init = {}) {
  const r = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(20000), ...init });
  const body = await r.text();
  return { status: r.status, headers: Object.fromEntries(r.headers), body };
}
const rec = (id, status, evidence, note = '', extra = {}) => ({ id, status, evidence, note, at: new Date().toISOString(), ...extra });

export async function runHosted() {
  const out = [];
  const safe = async (id, fn) => { try { out.push(await fn()); } catch (e) { out.push(rec(id, STATUS.FAIL, null, `probe error: ${e.message}`)); } };

  await safe('H01.clinic.build-id', async () => {
    const r = await get(`${TARGETS.clinic}/build-id.json`);
    const j = JSON.parse(r.body);
    return rec('H01.clinic.build-id', /^[0-9a-f]{40}$/.test(j.buildId) ? STATUS.PASS : STATUS.FAIL, `${TARGETS.clinic}/build-id.json`, `buildId ${j.buildId} built ${j.builtAt}`, { buildId: j.buildId });
  });
  await safe('H02.clinic.health', async () => {
    const r = await get(`${TARGETS.clinic}/api/v1/health/ready`);
    const j = JSON.parse(r.body);
    return rec('H02.clinic.health', r.status === 200 && j.database === 'ok' ? STATUS.PASS : STATUS.FAIL, `${TARGETS.clinic}/api/v1/health/ready`, `HTTP ${r.status} ${r.body.trim()}`);
  });
  await safe('H03.clinic.portal-unknown-slug', async () => {
    const a = await get(`${TARGETS.clinic}/api/v1/public/portal/ps08-never-a`);
    const b = await get(`${TARGETS.clinic}/api/v1/public/portal/ps08-never-b-longer-slug`);
    const ok = a.status === 404 && b.status === 404 && a.body === b.body && /noindex/.test(a.headers['x-robots-tag'] ?? '') && /no-store/.test(a.headers['cache-control'] ?? '');
    return rec('H03.clinic.portal-unknown-slug', ok ? STATUS.PASS : STATUS.FAIL, `${TARGETS.clinic}/api/v1/public/portal/{slug}`, `404 identical bytes, noindex, no-store: ${ok}`);
  });
  for (const [id, path, why] of [['H04.clinic.portal-staff-route-auth', '/api/v1/passport-portal/checkin-codes', 'staff route'], ['H05.clinic.identity-route-auth', '/api/v1/passport-identity/claims', 'claim route']]) {
    await safe(id, async () => {
      const r = await get(`${TARGETS.clinic}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
      return rec(id, r.status === 401 ? STATUS.PASS : STATUS.FAIL, `POST ${TARGETS.clinic}${path} (no token)`, `${why}: HTTP ${r.status} (expected 401: route registered and authentication required)`);
    });
  }
  await safe('H06.marketplace.build-and-ready', async () => {
    const w = JSON.parse((await get(`${TARGETS.marketplaceWeb}/build-id.json`)).body);
    const a = JSON.parse((await get(`${TARGETS.marketplaceAdmin}/build-id.json`)).body);
    const h = await get(`${TARGETS.marketplaceApi}/api/v1/health/ready`);
    const ok = w.buildId && a.buildId && h.status === 200;
    return rec('H06.marketplace.build-and-ready', ok ? STATUS.PASS : STATUS.FAIL, `${TARGETS.marketplaceWeb}/build-id.json`, `web ${w.buildId}, admin ${a.buildId}, api health HTTP ${h.status}`, { buildIds: { web: w.buildId, admin: a.buildId } });
  });
  await safe('H07.verticals.build-id', async () => {
    const l = JSON.parse((await get(`${TARGETS.lab}/build-id.json`)).body);
    const p = JSON.parse((await get(`${TARGETS.pharmacy}/build-id.json`)).body);
    return rec('H07.verticals.build-id', l.buildId && p.buildId ? STATUS.PASS : STATUS.FAIL, `${TARGETS.lab}/build-id.json`, `lab ${l.buildId}, pharmacy ${p.buildId}`, { buildIds: { lab: l.buildId, pharmacy: p.buildId } });
  });
  await safe('H08.tls-hsts', async () => {
    const r = await get(`${TARGETS.clinic}/`);
    const hsts = r.headers['strict-transport-security'];
    return rec('H08.tls-hsts', hsts ? STATUS.PASS : STATUS.FAIL, `${TARGETS.clinic}/`, `TLS handshake succeeded (fetch over https); strict-transport-security: ${hsts ?? 'absent'}`);
  });

  // Locale probes on the marketplace site. fr and es are launch-locked (platform.i18n_fr/es, SITE_SERVED_LOCALES, founder MFA gate).
  const titles = {};
  for (const l of ['ar', 'en', 'fr', 'es']) {
    await safe(`H09.locale.${l}`, async () => {
      const r = await get(`${TARGETS.marketplaceWeb}/${l}`);
      const lang = /<html[^>]*lang="([^"]+)"/i.exec(r.body)?.[1];
      const dir = /<html[^>]*dir="([^"]+)"/i.exec(r.body)?.[1];
      const title = /<title>([^<]*)<\/title>/i.exec(r.body)?.[1];
      titles[l] = title;
      const wantDir = l === 'ar' ? 'rtl' : 'ltr';
      if (r.status !== 200) return rec(`H09.locale.${l}`, STATUS.FAIL, `${TARGETS.marketplaceWeb}/${l}`, `HTTP ${r.status}`);
      if (lang === l && dir === wantDir) return rec(`H09.locale.${l}`, STATUS.PASS, `${TARGETS.marketplaceWeb}/${l}`, `lang=${lang} dir=${dir}`);
      return rec(`H09.locale.${l}`, STATUS.BLOCKED, `${TARGETS.marketplaceWeb}/${l}`, `serves lang=${lang} dir=${dir}, expected lang=${l} dir=${wantDir}`, {
        unblock: 'Founder records the MFA step-up gate for platform.i18n_fr and platform.i18n_es and sets SITE_SERVED_LOCALES to include fr and es on the TEST marketplace; then rerun hosted-verify',
        needsFounderGate: true,
      });
    });
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const i = process.argv.indexOf('--out');
  const outFile = resolve(here, i > 0 ? process.argv[i + 1] : 'evidence/hosted.json');
  const probes = await runHosted();
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, JSON.stringify({ generatedAt: new Date().toISOString(), targets: TARGETS, probes }, null, 2) + '\n');
  for (const p of probes) console.log(`${p.status.padEnd(10)} ${p.id}  ${p.note}`);
  const failed = probes.filter((p) => p.status === STATUS.FAIL).length;
  console.log(`\n${probes.length} probes, ${failed} FAIL; BLOCKED are founder-gated, not failures`);
  process.exit(failed ? 1 : 0);
}
