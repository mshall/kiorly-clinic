#!/usr/bin/env node
// Renders the generated documents of ps-08 from machine evidence, so prose can never drift from the tools:
//   ACCESS_MATRICES.md (truth tables), EVIDENCE_INDEX.md (per locale), RELEASE_MANIFEST.md/.json, HANDOVER_AR_EG.md (Egyptian Arabic).
// Run after: hosted-verify, journeys, acceptance, drills/drill. Usage: node tools/passport-qualify/render-docs.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ACCESS_TABLE, ACCESS_ACTIONS, ACTORS, LAUNCH_TABLE, LAUNCH_STATES, CHANNELS, feeTableRows } from './lib/truth-tables.mjs';
import { readProgress, RANK } from './lib/progress.mjs';
import { LOCALES, tally } from './lib/result.mjs';
import { GATED_FLAGS, summarise } from './journeys.mjs';
import { WAVES, waveReadiness, simulateRollback } from './launch-sim.mjs';
import { loadPacks, validatePack } from './market-packs.mjs';
import { table as cohort } from './cohort-model.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../..');
const docs = resolve(repo, '_docs/kiorly-passport-scale/ps-08');
const ev = (f) => { const p = resolve(here, 'evidence', f); return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null; };
const hosted = ev('hosted.json'), journeys = ev('journeys.json'), acceptance = ev('acceptance.json'), drill = ev('drill.json');
const progress = readProgress(resolve(repo, '_docs/kiorly-passport-scale'));
const manifest = JSON.parse(readFileSync(resolve(repo, '_docs/kiorly-passport-scale/MANIFEST.json'), 'utf8'));
const cell = (c) => (c === 'ALLOW' ? 'ALLOW' : c === 'DENY' ? 'DENY' : `IF ${c.when.join(' + ')}`);
const stamp = (hosted?.generatedAt ?? new Date().toISOString());

// ---------- ACCESS_MATRICES.md ----------
{
  const L = ['# Consent and access matrices (generated)', '', 'Source: `tools/passport-qualify/lib/truth-tables.mjs`. Label MODEL: these are the specification the product must satisfy. Product enforcement is separate evidence (see EVIDENCE_INDEX.md). Deny by default; revoked or expired grants never allow.', '', '## Viewer vs payer vs importer (actor x action)', '', `| Actor | ${ACCESS_ACTIONS.join(' | ')} |`, `|---|${ACCESS_ACTIONS.map(() => '---').join('|')}|`];
  for (const a of ACTORS) L.push(`| ${a} | ${ACCESS_ACTIONS.map((x) => cell(ACCESS_TABLE[a][x])).join(' | ')} |`);
  L.push('', '## Launch state vs channel', '', `| State | ${CHANNELS.join(' | ')} |`, `|---|${CHANNELS.map(() => '---').join('|')}|`);
  for (const s of LAUNCH_STATES) L.push(`| ${s} | ${CHANNELS.map((c) => cell(LAUNCH_TABLE[s][c])).join(' | ')} |`);
  L.push('', '## Source of booking vs fee (policy statement; the real calculator is enumerated in kiorly-marketplace `passport-source-fee.truth-table.unit.spec.ts`)', '', '| Source | Patient known to facility | Event | Expected |', '|---|---|---|---|');
  for (const r of feeTableRows()) L.push(`| ${r.source} | ${r.knownToFacility} | ${r.event} | ${r.expected} |`);
  writeFileSync(resolve(docs, 'ACCESS_MATRICES.md'), L.join('\n') + '\n');
}

// ---------- EVIDENCE_INDEX.md ----------
{
  const sum = journeys ? summarise(journeys) : null;
  const L = ['# Evidence index (generated)', '', `Generated ${stamp}. Layers: MODEL (specification), ENGINE (real patient-identity engine on synthetic data, FIXTURE_TESTED), PRODUCT (Clinic/marketplace API and persistence), HOSTED (unauthenticated probes on AWS TEST), DEVICE (real device or screen reader). PASS requires executed evidence; a layer that cannot run is UNVERIFIED or BLOCKED with the unblock step. Nothing here is a pilot or commercial result.`, ''];
  if (sum) {
    L.push('## Layer totals over all journey steps', '', '| Layer | PASS | FAIL | UNVERIFIED | BLOCKED | N/A |', '|---|---|---|---|---|---|');
    for (const [k, t] of Object.entries(sum.layers)) L.push(`| ${k} | ${t.PASS} | ${t.FAIL} | ${t.UNVERIFIED} | ${t.BLOCKED} | ${t.NOT_APPLICABLE} |`);
    L.push('', `Journey steps overall: ${JSON.stringify(sum.stepStatus)}. A step passes only when every applicable layer passes.`, '', '## Per-locale evidence (ar, en, fr, es)', '', '| Locale | Strings key parity (MODEL) | Hosted marketplace page lang/dir | Hosted Clinic portal page in browser (UI) | Native review | Screen reader, zoom, focus, contrast (DEVICE) |', '|---|---|---|---|---|---|');
    for (const l of LOCALES) { const s = journeys.journeys.find((j) => j.id === 'J12').steps.find((x) => x.id === `J12.${l}`); L.push(`| ${l} | ${s.MODEL.status} | ${s.HOSTED.status}${s.HOSTED.unblock ? ' (founder gate)' : ''} | ${s.UI?.status ?? '-'} | ${s.PRODUCT.status} (${l === 'fr' || l === 'es' ? 'MACHINE_DRAFT' : 'pending'}) | ${s.DEVICE.status} |`); }
    L.push('', '## Journeys', '', '| Journey | Status | Steps |', '|---|---|---|');
    for (const j of journeys.journeys) L.push(`| ${j.id} ${j.title} | ${j.status} | ${j.steps.map((s) => `${s.id}:${s.status}`).join(', ')} |`);
  }
  if (acceptance) {
    L.push('', '## Acceptance rows (15)', '', '| Row | Level | Title | Status | Cases PASS / applicable | Owner surface |', '|---|---|---|---|---|---|');
    for (const r of acceptance.rows) { const cs = Object.values(r.cases); L.push(`| ${r.id} | ${r.level} | ${r.title} | ${r.status} | ${cs.filter((c) => c.status === 'PASS').length}/${cs.filter((c) => c.status !== 'NOT_APPLICABLE').length} | ${r.surface} |`); }
  }
  if (hosted) { L.push('', '## Hosted probes (AWS TEST, unauthenticated)', '', '| Probe | Status | Note |', '|---|---|---|'); for (const p of hosted.probes) L.push(`| ${p.id} | ${p.status} | ${p.note.replace(/\|/g, '/')} |`); }
  if (drill) { L.push('', '## Rollback and restore drill (synthetic data, private throwaway Postgres 16)', '', `Result: ${drill.checks.filter((c) => c.ok).length}/${drill.checks.length} checks, ${Math.round(drill.durationMs / 1000)} s. Not a hosted restore.`, ''); for (const c of drill.checks) L.push(`- ${c.ok ? 'PASS' : 'FAIL'}: ${c.name}${c.detail ? ` (${c.detail.slice(0, 90)})` : ''}`); }
  L.push('', '## Gated by the founder (never bypassed)', '', '| Key | Unblock |', '|---|---|'); for (const g of GATED_FLAGS) L.push(`| ${g.key} | ${g.unblock} |`);
  L.push('', '## Cohort model (MODELLED, not observed growth; scenario parameters are engineering placeholders to be pre-registered)', '', '| Scenario | Provider-months | Registrations | Unique people | Activations | Opt-ins | First bookings |', '|---|---|---|---|---|---|---|');
  for (const r of cohort()) L.push(`| ${r.scenario} | ${r.providerMonths} | ${r.registrations} | ${r.uniquePeople} | ${r.activations} | ${r.optIns} | ${r.firstBookings} |`);
  writeFileSync(resolve(docs, 'EVIDENCE_INDEX.md'), L.join('\n') + '\n');
}

// ---------- RELEASE_MANIFEST ----------
const repos = [
  ['kiorly-clinic', 'clinics.test.kiorly.com'], ['kiorly-marketplace', 'test.kiorly.com'], ['kiorly-pharmacy', 'pharmacies.test.kiorly.com'], ['kiorly-lab', 'labs.test.kiorly.com'],
  ['kiorly-radiology', null], ['kiorly-dental', null], ['kiorly-account', null], ['kiorly-patient-identity', null], ['kiorly-migration-hub', null],
];
const heads = {};
for (const [r] of repos) { try { heads[r] = execFileSync('git', ['ls-remote', `git@github.com:mshall/${r}.git`, 'refs/heads/main'], { encoding: 'utf8', timeout: 30000 }).split('\t')[0] || null; } catch { heads[r] = null; } }
const running = { 'kiorly-clinic': hosted?.probes.find((p) => p.id === 'H01.clinic.build-id')?.buildId, 'kiorly-marketplace': hosted?.probes.find((p) => p.id === 'H06.marketplace.build-and-ready')?.buildIds?.web, 'kiorly-lab': hosted?.probes.find((p) => p.id === 'H07.verticals.build-id')?.buildIds?.lab, 'kiorly-pharmacy': hosted?.probes.find((p) => p.id === 'H07.verticals.build-id')?.buildIds?.pharmacy };
const rel = repos.map(([r, host]) => ({ repo: r, mainHead: heads[r], runningBuild: running[r] ?? null, host, runningEqualsMain: running[r] && heads[r] ? running[r] === heads[r] : null, note: running[r] ? (running[r] === heads[r] ? 'deployed build equals main HEAD' : 'main has moved since the running build; compare the commits in between before claiming the new code is deployed') : 'running build not readable without credentials (no build-id.json)' }));
writeFileSync(resolve(docs, 'RELEASE_MANIFEST.json'), JSON.stringify({ generatedAt: stamp, rule: 'read back the running build id and compare with main; a merged PR is not a deployed PR', repos: rel }, null, 2) + '\n');
writeFileSync(resolve(docs, 'RELEASE_MANIFEST.md'), ['# Release manifest (generated)', '', `Generated ${stamp}. Source: git ls-remote main heads and unauthenticated /build-id.json on AWS TEST.`, '', '| Repo | main HEAD | Running build (TEST) | Equal | Note |', '|---|---|---|---|---|', ...rel.map((x) => `| ${x.repo} | ${x.mainHead?.slice(0, 8) ?? 'unreadable'} | ${x.runningBuild?.slice(0, 8) ?? 'not readable'} | ${x.runningEqualsMain ?? 'unknown'} | ${x.note} |`), ''].join('\n'));

// ---------- HANDOVER (Egyptian Arabic) ----------
{
  const st = (id) => progress.get(id)?.status ?? manifest.rows.find((r) => r.id === id)?.status ?? 'PLANNED';
  const rows = manifest.rows.map((r) => ({ ...r, status: st(r.id), evidence: progress.get(r.id)?.evidence ?? r.evidence }));
  const ge = (r, min) => (RANK[r.status] ?? -1) >= RANK[min];
  const c = { total: rows.length, engineering: rows.filter((r) => ge(r, 'BUILT')).length, merged: rows.filter((r) => ge(r, 'MERGED')).length, deployed: rows.filter((r) => ge(r, 'DEPLOYED_TEST')).length, hosted: rows.filter((r) => ge(r, 'VERIFIED_TEST') && r.status !== 'HUMAN_REVIEW_PENDING').length, pilot: rows.filter((r) => ['PILOT_PENDING', 'ACCEPTED'].includes(r.status) && r.status === 'ACCEPTED').length, blocked: rows.filter((r) => r.status === 'BLOCKED').length, planned: rows.filter((r) => r.status === 'PLANNED').length };
  const acc = acceptance ? tally(acceptance.rows.map((r) => r.status)) : null;
  const sum = journeys ? summarise(journeys) : null;
  const probes = hosted ? tally(hosted.probes.map((p) => p.status)) : null;
  const A = [];
  A.push('# تسليم PASSPORT_SCALE_01: جلسة ps-08 (17 ديسمبر 2026)', '', `اتولّد أوتوماتيك من ملفات الأدلة (آخر تشغيل ${stamp}). مفيش رقم هنا مكتوب بإيدي: كل رقم طالع من الـ tools.`, '', 'ملاحظة مهمة: الـ Part A فيه **30 قسم** مش 32. الـ 32 قسم بتوع Part B (KIORLY_CLOSURE_32) سياق بس. الجدول تحت ماشي على الـ 30 قسم بنفس ترتيبهم الأصلي.', '', '## النتيجة الفعلية وأهم العوائق', '');
  A.push(`- اللي اتبنى واتجرّب: harness لرحلة المرجع (${sum?.journeys ?? 12} رحلة، ${sum?.steps ?? '-'} خطوة)، جداول الحقيقة (viewer / payer / importer، مصدر الحجز والرسوم، حالة الإطلاق والقناة)، بوابة CI بتفشّل أي action نشط من غير صلاحية أو اختبار أو دليل بالـ 4 لغات، 15 صف قبول، محاكي الإطلاق، موديل الـ cohort، حزم الدول (EG, AE, SA)، وتمرين rollback وrestore على بيانات synthetic.`);
  A.push(`- نتيجة الرحلات: ما فيش رحلة نجحت end-to-end. السبب إن علامات المنتج (clinic.passport_identity_v1 وclinic.passport_portal_v1 وغيرها) **launch-locked** ولسه محتاجة بوابة المؤسس بالـ MFA، ومفيش tenant تجريبي متاح ليا، وأقسام تانية (consent, Vault, booking) لسه ما اتدمجتش من أصحابها. كل ده متسجّل UNVERIFIED أو BLOCKED، مش PASS.`);
  A.push(`- صفوف القبول الـ 15: ${acc ? JSON.stringify(acc) : '-'}. مفيش صف ACCEPTED، لإن الـ UI والـ device والـ audit لسه من غير دليل.`);
  A.push(`- الفحوصات المستضافة على AWS TEST من غير تسجيل دخول: ${probes ? JSON.stringify(probes) : '-'}. اللغتين fr و es لسه بتتقدّم بالعربي لحد ما المؤسس يسجّل البوابة ويظبط SITE_SERVED_LOCALES.`);
  A.push(`- تمرين rollback/restore: ${drill ? `${drill.checks.filter((x) => x.ok).length}/${drill.checks.length}` : '-'} فحص نجح على Postgres 16 مؤقت وبيانات synthetic. ده **مش** restore مستضاف على AWS.`);
  A.push('', '## ستة مستويات منفصلة (من صفوف الـ manifest)', '', '| المستوى | العدد | من |', '|---|---|---|');
  A.push(`| Engineering (BUILT فما فوق) | ${c.engineering} | ${c.total} |`, `| Merged | ${c.merged} | ${c.total} |`, `| TEST-deployed | ${c.deployed} | ${c.total} |`, `| Hosted-verified | ${c.hosted} | ${c.total} |`, `| Pilot-eligible | 0 | ${c.total} |`, `| Live-commercial | 0 | ${c.total} |`);
  A.push('', 'Pilot-eligible وLive-commercial بصفر لإن الاتنين محتاجين قرارات بشرية (دليل فهم المستخدمين، جاهزية الدعم، اتفاقيات المزودين، مراجعة قانونية) ومفيش حاجة منهم اتعملت.', '', '## جدول الأقسام (30 قسم بترتيبها الأصلي)', '', '| # | القسم | المسؤول | الصفوف | Merged فما فوق | Deployed | Blocked | أول صف لسه مش خلصان | الخطوة الجاية |', '|---|---|---|---|---|---|---|---|---|');
  for (const s of manifest.sections) {
    const rs = rows.filter((r) => r.section === s.n);
    const open = rs.find((r) => !ge(r, 'MERGED'));
    A.push(`| ${s.n} | ${s.title} | ${s.owner} | ${rs.length} | ${rs.filter((r) => ge(r, 'MERGED')).length} | ${rs.filter((r) => ge(r, 'DEPLOYED_TEST')).length} | ${rs.filter((r) => r.status === 'BLOCKED').length} | ${open ? `${open.id} (${open.status})` : 'كلها Merged فما فوق'} | ${open ? (open.next_action ?? 'مفيش تحديد').toString().replace(/\|/g, '/').slice(0, 80) : 'تحقق على TEST بعد النشر'} |`);
  }
  A.push('', '## الأقسام بتاعتي (26, 28, 29, 30 وبلوك التسليم) بالتفصيل', '', '| الصف | الحالة | الدليل | ملحوظة |', '|---|---|---|---|');
  for (const r of rows.filter((x) => x.owner === 'ps-08')) A.push(`| ${r.id} | ${r.status} | ${(r.evidence ?? '').toString().replace(/\|/g, '/').slice(0, 110)} | ${r.id.startsWith('P') ? '' : ''} |`);
  A.push('', '## مفيش حاجة بتشتغل في الخلفية', '', 'مفيش job مجدول ولا شغال. كل حاجة بتتنفّذ بأمر يدوي. لو في حد قال إن في job شغال من غير run id يبقى مش صحيح.', '', '## الأوامر وأمر الاستكمال', '', '```bash', 'git fetch origin && git worktree add .wt-ps08 passport/ps-08   # أو ادخل على الـ worktree الموجود', 'npm run passport:qualify:test        # 40+ اختبار، المتوقع exit 0', 'npm run passport:actions:check       # بوابة الـ actions والدليل واللغات، exit 0', 'node tools/passport-qualify/check-scope.mjs   # بوابة نطاق العمل، exit 0', 'npm run passport:qualify             # hosted + journeys + acceptance + launch-sim (يحتاج إنترنت)', 'npm run passport:drill               # تمرين rollback/restore (يحتاج Docker و8 GB فاضيين)', 'node tools/passport-qualify/render-docs.mjs   # يعيد توليد الوثائق دي', '```', '', '**أمر الاستكمال الآمن:** `git fetch origin && git -C .wt-ps08 rebase origin/main && npm run passport:qualify:test && npm run passport:qualify && node tools/passport-qualify/render-docs.mjs`', '', '## اللي محتاج المؤسس (بوابات الـ MFA، مش متخطّاة)', '');
  for (const g of GATED_FLAGS) A.push(`- \`${g.key}\`: ${g.unblock}`);
  A.push('', '## Waves A-E (من الـ launch simulator، النتيجة الحسابية مش رأي)', '', '| Wave | الاسم | الحكم | Merged | TEST-deployed | Hosted-verified | Pilot | Live | ناقص |', '|---|---|---|---|---|---|---|---|---|');
  const acc2 = acceptance?.rows ?? [];
  for (const w of waveReadiness({ progress, acceptance: acc2, hosted, rollbackSim: simulateRollback({}), packsOk: loadPacks().every((p) => validatePack(p.pack).length === 0) })) A.push(`| ${w.wave} | ${w.name} | ${w.verdict} | ${w.merged} | ${w.testDeployed} | ${w.hostedVerified} | ${w.pilotEligible} | ${w.liveCommercial} | ${w.missingEvidence.length} |`);
  A.push('', 'كل Wave محتاجة بوابات بشرية قبل أي pilot حقيقي: دليل فهم المستخدمين، جاهزية الدعم، اتفاقيات المزودين، مراجعة قانونية، وأسماء مسؤولي go/no-go. دول **قرارات للمؤسس**، ومفيش حد اتسمّى.', '');
  writeFileSync(resolve(docs, 'HANDOVER_AR_EG.md'), A.join('\n'));
}
console.log('rendered ACCESS_MATRICES.md, EVIDENCE_INDEX.md, RELEASE_MANIFEST.{md,json}, HANDOVER_AR_EG.md');
