// V4 lane B (brief sections 05 and 06): store-metadata validator. Reads version-controlled drafts only; never calls a store, never truncates.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LADDER, eligibleCopy } from '../geo-rollout.mjs';

export const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
export const BASE = `${ROOT}_docs/kiorly-global-mobile-brand/v4/b-store/`;
const json = (p) => JSON.parse(readFileSync(p, 'utf8'));
export const load = (base = BASE) => ({
  common: json(`${base}source/common.json`),
  products: ['patient', 'business'].map((p) => json(`${base}source/${p}.json`)),
  blockers: json(`${base}source/blockers.json`).blockers,
});

/** Section 04 literals. Names never change by locale except where listed. */
export const NAMES = Object.freeze({
  patient: { launcher: 'Kiorly', testLauncher: 'Kiorly TEST', apple: { ar: 'Kiorly – كيورلي', default: 'Kiorly' }, google: { en: 'Kiorly – Your Health', ar: 'Kiorly – كيورلي', default: 'Kiorly' } },
  business: { launcher: 'Kiorly Biz', testLauncher: 'Biz TEST', apple: { ar: 'Kiorly Business – كيورلي أعمال', default: 'Kiorly for Business' }, google: { ar: 'Kiorly Business – كيورلي أعمال', default: 'Kiorly for Business' } },
});
export const expectedName = (product, platform, locale) => NAMES[product][platform][locale] ?? NAMES[product][platform].default;

const PROHIBITED = {
  en: ['guarantee', 'cure', 'certified', 'hipaa', 'gdpr', '#1', 'best', 'free', 'diagnos', 'worldwide', 'everywhere', 'any doctor', 'encrypted'],
  ar: ['مضمون', 'أفضل', 'شفاء', 'مجاني', 'معتمد', 'تشخيص', 'كل مكان', 'أي طبيب'],
  fr: ['garanti', 'guéri', 'certifié', 'meilleur', 'gratuit', 'diagnosti', 'partout'],
  es: ['garantiz', 'curar', 'certificad', 'mejor', 'gratis', 'diagnóst', 'en todo el mundo'],
};
const hex = (c) => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`;
export const measure = (value, unit = 'codepoints') => (unit === 'bytes' ? Buffer.byteLength(value, 'utf8') : [...value].length);

/** One field. `disclaimer` allows negated medical wording; `multiline` allows LF only. */
export function checkField(value, { max, min = 0, unit = 'codepoints', locale = 'en', multiline = false, disclaimer = false } = {}) {
  const errors = []; const warnings = [];
  if (typeof value !== 'string' || !value.length) return { errors: ['missing-or-not-a-string'], warnings, length: 0, max, unit, remaining: max };
  if (!value.isWellFormed()) errors.push('unpaired-surrogate');
  if (value !== value.normalize('NFC')) errors.push('not-NFC');
  const scan = multiline ? value.replaceAll('\n', ' ') : value;
  // Controls, format/bidi controls, private use, non-ASCII spaces, line separators, variation selectors, replacement char.
  const bad = scan.match(/[\p{Cc}\p{Cf}\p{Co}\p{Zl}\p{Zp}�︀-️͏ᅟᅠㅤﾠ]|(?! )\p{Zs}/gu);
  if (bad) errors.push(`invisible-or-control:${[...new Set(bad.map(hex))].join(',')}`);
  if (/ {2}|^\s|\s$| \n|\n /u.test(value)) errors.push('untidy-whitespace');
  if (/\p{Extended_Pictographic}/u.test(value)) errors.push('emoji-or-pictograph');
  if (/[ﭐ-﷿ﹰ-﻾]/u.test(value)) errors.push('arabic-presentation-form');
  if (/ـ/u.test(value)) errors.push('tatweel');
  if (/([!?.,،؛*_~-])\1/u.test(value)) errors.push('repeated-punctuation');
  if (/https?:|www\.|\p{L}@\p{L}|\b[\w-]+\.(com|net|org|app|io)\b/iu.test(value)) errors.push('url-or-email-in-copy');
  for (const w of value.match(/[\p{L}\p{M}]+/gu) ?? []) {
    if (/\p{Script=Latin}/u.test(w) && /[\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Arabic}]/u.test(w)) errors.push(`mixed-script-word:${w}`);
    if (/^(kio|kiu|kyo)/i.test(w) && w !== 'Kiorly') errors.push(`brand-misspelled:${w}`);
    if (w.includes('كيور') && !w.endsWith('كيورلي')) errors.push(`brand-misspelled:${w}`);
  }
  const hasArabic = /\p{Script=Arabic}/u.test(value);
  if (locale !== 'ar' && hasArabic) errors.push('arabic-text-in-non-arabic-locale');
  if (locale === 'ar') {
    if (!hasArabic) errors.push('no-arabic-text');
    if (value.split('\n').some((l) => /^[^\p{L}]*\p{Script=Latin}/u.test(l))) warnings.push('line-starts-left-to-right: check bidi on device');
    if (/\p{Mn}/u.test(value)) warnings.push('combining-marks: check Arabic search spelling');
  }
  const lower = value.toLowerCase();
  if (!disclaimer) for (const p of PROHIBITED[locale] ?? []) {
    const re = new RegExp(`(?<!\\p{L})${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'u');
    if (re.test(lower)) errors.push(`prohibited-claim:${p}`);
  }
  const length = measure(value, unit);
  if (max !== undefined && length > max) errors.push(`over-limit:${length}/${max} ${unit}`);
  if (length < min) errors.push(`under-minimum:${length}/${min}`);
  return { errors, warnings, length, max, unit, remaining: max - length };
}

export function checkKeywords(value, locale, rule) {
  const r = checkField(value, { ...rule, locale });
  const words = typeof value === 'string' ? value.split(',') : [];
  if (value?.includes('،')) r.errors.push('arabic-comma-is-not-a-separator');
  if (words.some((w) => [...w.trim()].length <= 2)) r.errors.push('keyword-too-short');
  if (words.some((w) => w !== w.trim())) r.errors.push('space-around-comma');
  if (new Set(words.map((w) => w.toLowerCase())).size !== words.length) r.errors.push('duplicate-keyword');
  if (/kiorly|كيورلي/iu.test(value ?? '')) r.errors.push('keyword-repeats-app-name');
  return r;
}

export const description = (variant) => variant.description.map((l) => l.t).join('\n');
export const claimsOf = (variant) => [...new Set([variant.subtitle, variant.shortDescription, ...variant.description].flatMap((l) => l.claims))];

/** Markets sharing a store language, and the services every one of them has (conservative shared listing). */
export function sharedServices(locale, activeServices, ladder = LADDER) {
  const markets = ladder.filter((m) => m.languages.includes(locale)).map((m) => m.country);
  const active = markets.length ? (activeServices[markets[0]] ?? []).filter((s) => markets.every((c) => (activeServices[c] ?? []).includes(s))) : [];
  return { markets, active };
}

export function eligibility(product, key, locale, activeServices) {
  const variant = product.locales[locale]?.variants?.[key];
  if (!variant) return { ok: false, reasons: ['variant-missing'], markets: [] };
  const reasons = []; const services = new Set(product.variants[key].requires);
  for (const id of claimsOf(variant)) {
    const c = product.claims[id];
    if (!c) { reasons.push(`unknown-claim:${id}`); continue; }
    if (c.status === 'market-gated') services.add(c.service === 'doctors' ? 'doctors' : c.service);
    else if (!['code-evidenced', 'disclaimer'].includes(c.status)) reasons.push(`claim-${c.status}:${id}`);
  }
  const { markets, active } = sharedServices(locale, activeServices);
  if (services.size) {
    const state = key === 'B' ? 'active' : 'limited-launch';
    const r = eligibleCopy(state, { advertised: [...services], active });
    if (!r.ok) reasons.push(r.reason);
  }
  return { ok: !reasons.length, reasons, markets };
}

/** Preference order: richest first. The last entry is the conservative fallback. */
export const ORDER = { patient: ['B', 'partial', 'A'], business: ['full', 'limited'] };
export const recommended = (product, locale, activeServices) => ORDER[product.product].find((k) => eligibility(product, k, locale, activeServices).ok) ?? null;

/** Every field of every product, platform, locale and variant. */
export function fieldReport({ common, products }) {
  const rows = []; const { apple, google } = common.limits;
  for (const p of products) for (const locale of common.locales) {
    const L = p.locales[locale];
    const add = (platform, variant, field, value, r) => rows.push({ product: p.product, platform, locale, variant, field, value, ...r });
    add('apple', '-', 'name', L?.appleName, checkField(L?.appleName, { ...apple.name, locale: nameLocale(L?.appleName, locale) }));
    add('google', '-', 'title', L?.googleTitle, checkField(L?.googleTitle, { ...google.title, locale: nameLocale(L?.googleTitle, locale) }));
    for (const key of Object.keys(p.variants)) {
      const v = L?.variants?.[key];
      if (!v) { add('-', key, 'variant', '', { errors: ['variant-missing'], warnings: [] }); continue; }
      const d = description(v); const disclaimerFree = v.description.filter((l) => !l.claims.includes('disclaimer-medical')).map((l) => l.t).join('\n');
      const body = (rule) => {
        const all = checkField(d, { ...rule, locale, multiline: true, disclaimer: true });
        all.errors.push(...checkField(disclaimerFree, { locale, multiline: true }).errors.filter((e) => e.startsWith('prohibited-claim')));
        return all;
      };
      add('apple', key, 'subtitle', v.subtitle.t, checkField(v.subtitle.t, { ...apple.subtitle, locale }));
      add('apple', key, 'description', d, body(apple.description));
      add('apple', key, 'keywords', v.keywords, checkKeywords(v.keywords, locale, apple.keywords));
      add('google', key, 'shortDescription', v.shortDescription.t, checkField(v.shortDescription.t, { ...google.shortDescription, locale }));
      add('google', key, 'fullDescription', d, body(google.fullDescription));
      add('google', key, 'releaseNotes', v.releaseNotes, checkField(v.releaseNotes, { ...google.releaseNotes, locale }));
    }
    for (const s of p.storyboard) add('both', s.id, 'caption', s.captions[locale], checkField(s.captions[locale], { max: google.screenshotAltText.max, locale }));
  }
  for (const p of products) for (const [locale, x] of Object.entries(p.expansion)) rows.push({ product: p.product, platform: 'apple', locale, variant: 'expansion', field: 'subtitle', value: x.subtitle, ...checkField(x.subtitle, { ...apple.subtitle, locale }) });
  return rows;
}
// Latin-only store names are legitimate in every locale (the Arabic Apple and Google titles carry both scripts).
const nameLocale = (value, locale) => (locale === 'ar' && /\p{Script=Arabic}/u.test(value ?? '') ? 'ar' : 'en');

export function validate(data) {
  const errors = []; const { common, products, blockers } = data;
  for (const r of fieldReport(data)) for (const e of r.errors) errors.push(`${r.product}/${r.platform}/${r.locale}/${r.variant}/${r.field}: ${e}`);
  for (const p of products) {
    for (const k of ['launcher', 'testLauncher']) if (p[k] !== NAMES[p.product][k]) errors.push(`${p.product}: ${k} differs from the approved literal`);
    for (const locale of common.locales) {
      for (const [platform, f] of [['apple', 'appleName'], ['google', 'googleTitle']]) if (p.locales[locale]?.[f] !== expectedName(p.product, platform, locale)) errors.push(`${p.product}/${platform}/${locale}: name differs from the approved literal`);
      for (const key of Object.keys(p.variants)) for (const id of p.locales[locale]?.variants?.[key] ? claimsOf(p.locales[locale].variants[key]) : []) if (!p.claims[id]) errors.push(`${p.product}/${locale}/${key}: unknown claim ${id}`);
      if (!recommended(p, locale, common.activeServices)) errors.push(`${p.product}/${locale}: no truthful variant is eligible`);
    }
    for (const [id, c] of Object.entries(p.claims)) {
      if (!common.claimStatuses[c.status]) errors.push(`${p.product}: claim ${id} has unknown status`);
      if (!['disclaimer', 'future-only'].includes(c.status) && !c.evidence.length) errors.push(`${p.product}: claim ${id} has no evidence`);
    }
    for (const s of p.storyboard) {
      if (s.capture !== 'PENDING' && !s.asset) errors.push(`${p.product}: frame ${s.id} marked captured without an asset`);
      for (const id of s.claims) if (!p.claims[id]) errors.push(`${p.product}: frame ${s.id} unknown claim ${id}`);
      for (const v of s.variants) if (!p.variants[v]) errors.push(`${p.product}: frame ${s.id} unknown variant ${v}`);
    }
  }
  if (common.publicRelease !== 'NO') errors.push('publicRelease must be NO');
  if (new Set(blockers.map((b) => b.id)).size !== blockers.length) errors.push('duplicate blocker id');
  return errors;
}
