import test from 'node:test';
import assert from 'node:assert/strict';
import { NAMES, ORDER, checkField, checkKeywords, eligibility, fieldReport, load, measure, recommended, sharedServices, validate } from '../validate.mjs';
import { drift, exportable } from '../render.mjs';

const data = load();
const clone = () => structuredClone(data);
const [patient, business] = data.products;
const has = (r, code) => r.errors.some((e) => e.startsWith(code));

test('M03: the committed source is valid and generated files have no drift', () => {
  assert.deepEqual(validate(data), []);
  assert.deepEqual(drift(data), []);
});
test('approved literals: titles, subtitles and short copy of sections 04 and 05', () => {
  assert.equal(patient.locales.en.googleTitle, 'Kiorly – Your Health');
  assert.equal(business.locales.ar.appleName, 'Kiorly Business – كيورلي أعمال');
  assert.equal(patient.locales.en.variants.A.subtitle.t, 'Your health in one place');
  assert.equal(patient.locales.ar.variants.B.shortDescription.t, 'احجز دكتور وابحث عن المعامل والصيدليات وتابع صحتك في تطبيق واحد.');
  assert.equal(business.locales.en.variants.full.shortDescription.t, 'Manage patients, appointments, billing, inventory and daily operations.');
  for (const l of ['fr', 'es']) { assert.equal(patient.locales[l].googleTitle, 'Kiorly'); assert.equal(business.locales[l].appleName, 'Kiorly for Business'); }
  assert.equal(NAMES.business.launcher, 'Kiorly Biz');
});
test('exact fit: the two full-length literals use all 30 and pass', () => {
  for (const [v, l] of [['Kiorly Business – كيورلي أعمال', 'ar'], ['Book care & manage your health', 'en']]) {
    const r = checkField(v, { max: 30, locale: l });
    assert.deepEqual(r.errors, []); assert.equal(r.remaining, 0);
  }
  assert.deepEqual(checkField('a'.repeat(80), { max: 80 }).errors, []);
  assert.deepEqual(checkKeywords(`${'a'.repeat(49)},${'b'.repeat(50)}`, 'en', { max: 100, unit: 'bytes' }).errors, []);
});
test('over limit is reported with the real length and never truncated', () => {
  const v = 'Book care & manage your health!';
  assert.deepEqual(checkField(v, { max: 30 }).errors, ['over-limit:31/30 codepoints']);
  assert.ok(has(checkField('a'.repeat(81), { max: 80 }), 'over-limit'));
  assert.ok(has(checkKeywords(`${'ص'.repeat(25)},${'ح'.repeat(25)}`, 'ar', { max: 100, unit: 'bytes' }), 'over-limit:101/100 bytes'));
  assert.equal(measure('صحة', 'bytes'), 6);
  const bad = clone(); bad.products[0].locales.en.variants.A.subtitle.t = v;
  assert.ok(validate(bad).some((e) => e.includes('over-limit:31/30')));
  assert.equal(bad.products[0].locales.en.variants.A.subtitle.t, v);
});
test('malformed input', () => {
  for (const v of [undefined, null, 7, '', []]) assert.ok(has(checkField(v, { max: 30 }), 'missing'));
  assert.ok(has(checkField('ab\uD800', { max: 30 }), 'unpaired-surrogate'));
  assert.ok(has(checkField('Sante\u0301', { max: 30, locale: 'fr' }), 'not-NFC'));
  assert.ok(has(checkField('two  spaces', { max: 30 }), 'untidy-whitespace'));
  assert.ok(has(checkField('line\nbreak', { max: 30 }), 'invisible-or-control'));
  assert.ok(has(checkField('A', { max: 30, min: 2 }), 'under-minimum'));
  assert.ok(has(checkKeywords('ab,health', 'en', { max: 100, unit: 'bytes' }), 'keyword-too-short'));
  assert.ok(has(checkKeywords('health, records', 'en', { max: 100, unit: 'bytes' }), 'space-around-comma'));
  assert.ok(has(checkKeywords('Kiorly,health', 'en', { max: 100, unit: 'bytes' }), 'keyword-repeats'));
  assert.ok(has(checkKeywords('صحة،ملفات', 'ar', { max: 100, unit: 'bytes' }), 'arabic-comma'));
  const missing = clone(); delete missing.products[0].locales.fr.variants.partial;
  assert.ok(validate(missing).some((e) => e.endsWith('variant-missing')));
});
test('invisible characters and bidi controls are rejected, not stripped', () => {
  for (const c of ['\u200B', '\u200C', '\u200D', '\u200E', '\u200F', '\u061C', '\u202E', '\u2067', '\u2069', '\uFEFF', '\u00A0', '\u00AD', '\u2028', '\uFE0F']) {
    assert.ok(has(checkField(`Kiorly${c}app`, { max: 30 }), 'invisible-or-control'), `U+${c.codePointAt(0).toString(16)}`);
  }
});
test('bidi, script mixing, brand spelling and banned claims', () => {
  const ar = checkField('Kiorly – كيورلي', { max: 30, locale: 'ar' });
  assert.deepEqual(ar.errors, []); assert.ok(ar.warnings.some((w) => w.startsWith('line-starts-left-to-right')));
  assert.ok(has(checkField('Your health', { max: 30, locale: 'ar' }), 'no-arabic-text'));
  assert.ok(has(checkField('Health صحة', { max: 30, locale: 'en' }), 'arabic-text-in-non-arabic'));
  assert.ok(has(checkField('Kiоrly', { max: 30 }), 'mixed-script-word')); // Cyrillic o
  assert.ok(has(checkField('Kiorley health', { max: 30 }), 'brand-misspelled'));
  assert.ok(has(checkField('كيورلى للصحة', { max: 30, locale: 'ar' }), 'brand-misspelled'));
  assert.ok(has(checkField('The best health app', { max: 30 }), 'prohibited-claim:best'));
  assert.ok(has(checkField('See kiorly.com', { max: 30 }), 'url-or-email'));
});
test('M04: stage B and partial copy are rejected while no service is active', () => {
  for (const l of data.common.locales) {
    assert.equal(recommended(patient, l, data.common.activeServices), 'A');
    assert.equal(eligibility(patient, 'B', l, data.common.activeServices).ok, false);
    assert.equal(eligibility(patient, 'partial', l, data.common.activeServices).ok, false);
    assert.equal(recommended(business, l, data.common.activeServices), 'limited');
    assert.match(eligibility(business, 'full', l, data.common.activeServices).reasons.join(), /claim-partial:billing/);
  }
});
test('a shared language listing needs the service in every one of its markets', () => {
  const egOnly = { ...data.common.activeServices, EG: ['doctors', 'lab', 'pharmacy'] };
  assert.equal(eligibility(patient, 'B', 'ar', egOnly).ok, false);
  const { markets } = sharedServices('ar', egOnly);
  const all = { ...data.common.activeServices, ...Object.fromEntries(markets.map((m) => [m, ['doctors', 'lab', 'pharmacy']])) };
  assert.equal(recommended(patient, 'ar', all), 'B');
  const doctors = { ...data.common.activeServices, ...Object.fromEntries(markets.map((m) => [m, ['doctors']])) };
  assert.equal(recommended(patient, 'ar', doctors), 'partial');
  assert.equal(ORDER.patient.at(-1), 'A');
});
test('export holds only eligible variants, no URLs or console ids, and is never submittable', () => {
  const out = exportable(data); const text = JSON.stringify(out);
  assert.equal(out.listings.length, 16); assert.equal(out.submittable, false); assert.equal(out.publicRelease, 'NO');
  assert.ok(out.listings.every((x) => ['A', 'limited'].includes(x.variant)));
  assert.doesNotMatch(text, /https?:|appleId|packageName|bundleId/);
  assert.doesNotMatch(text, /billing|Book doctors|احجز/);
});
test('unreviewed translations stay labelled; no screenshot is claimed as captured', () => {
  for (const p of data.products) {
    for (const l of ['fr', 'es']) assert.equal(p.locales[l].review.status, 'unreviewed-translation');
    for (const l of data.common.locales) { assert.equal(p.locales[l].review.nativeReviewed, false); assert.equal(p.locales[l].review.legalReviewed, false); }
    assert.ok(p.storyboard.every((s) => s.capture === 'PENDING'));
  }
  const fake = clone(); fake.products[0].storyboard[0].capture = 'CAPTURED';
  assert.ok(validate(fake).some((e) => e.includes('without an asset')));
});
test('a changed source shows up as drift; a changed name fails', () => {
  const changed = clone(); changed.products[0].locales.en.variants.A.releaseNotes = 'Fixes.';
  assert.ok(drift(changed).includes('previews/patient.en.md'));
  const renamed = clone(); renamed.products[1].locales.ar.googleTitle = 'Kiorly Business – كيورلي للأعمال';
  assert.ok(validate(renamed).some((e) => e.includes('approved literal')));
  assert.equal(fieldReport(data).length, 104 + 76 + 3); // every name, variant field, caption and expansion subtitle
});
