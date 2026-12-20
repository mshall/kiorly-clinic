# تقرير تنفيذي موجز — إطلاق المؤسسات V4 (مصر أولاً)

**الوقت (آسيا/دبي):** 2026-12-15 ≈ 08:40  
**النطاق:** منتجات كيورلي على AWS TEST · **Migration Hub خارج النطاق**

## الحكم الحالي (صادق — ليس إطلاقًا عامًا)

| الادعاء | القرار | السبب الموجز |
|--------|--------|---------------|
| عروض توضيحية داخلية | **CONDITIONAL** | Clinic أسعار API موجودة؛ PRELAUNCH محمي؛ هوية/دفعات غير مفتوحة |
| اكتساب مقدّمي خدمة | **CONDITIONAL** | صفحات الأعمال حيّة؛ أسعار Pharmacy/Lab غير منشورة رقميًا |
| تجريب Clinic | **CONDITIONAL** | سلامة مالية محلية مثبتة؛ رحلات مُضيفَة كاملة تحتاج أوراق اعتماد |
| تجريب Dental / Lab / Radiology / Pharmacy / Nursing | **NO-GO / CONDITIONAL** | فجوات أسعار منشورة / DNS / أجهزة |
| سوق المرضى العام بمصر | **NO-GO** | `bookingOpen=false` على TEST (مثبت) — لا فتح سوق بهذا الأمر |
| مدفوعات حقيقية / إنتاج مصر | **NO-GO** | Gate D + Ops نشر أسعار تحت TEST_EG_UNDERCUT_20 |

## ما تم إثباته الآن

1. **PRELAUNCH مصر:** `GET https://test.kiorly.com/api/v1/availability/decision?market=EG` → `state=PRELAUNCH`, `bookingOpen=false`, `cta=NOTIFY`. بحث المعادي/أطفال يُرجع صفر عناصر مع نفس القرار.
2. **سلامة مالية (محلي):** رفض OVER_REFUND / NEGATIVE_MINOR / مجاميع غير آمنة — PR Clinic #227 · 36 اختبار PASS.
3. **رحلات مصاحبة L2:** 23 PASS / 4 SKIPPED بعد دمج #225 (أجهزة POS، نشر PlanPrice، DR، تحكم مركزي).
4. **أسعار Clinic المنشورة عبر API:** 699 / 1,599 / 2,999 شهريًا · Solo سنوي 6,990 EGP. Pharmacy/Lab `TO_BE_ANNOUNCED` بلا أرقام. Dental/Nursing/Radiology غير موجودة في عقد الخطط العامة هذا.
5. **مسح السوق مصر:** أهداف −20٪ كما في 08A (Clinic 160 …) — **لم يُنشر** على TEST (يحتاج Ops maker-checker).
6. **ROI الأشعة:** منطق الساعات≠نقود منشور عبر Account #84 (إعادة تحقق مُضيفَة معلّقة إن لزم).
7. **الهوية:** Cognito افتراضي مثبت · Keycloak cutover **OFF** (Account #89) · اكتشاف Passport على `passport.test.kiorly.com` HTTP 200.
8. **مصفوفة E01–E20:** 12 PASS L2 / 8 SKIPPED (رحلات مُضيفَة ببيانات اعتماد ما زالت BLOCKED).

## عيوب مفتوحة على TEST (P0)

- واجهة Marketplace HTML ما زالت `canonical`/`og` على **kiorly.com** — إصلاح #292 يحتاج دمج ثم نشر CDN.
- موقع الأعمال كان يتصل بـ `api.test.kiorly.com` — إصلاح bake عبر `test.kiorly.com` في Account #90 (بعد الدمج والنشر).
- نشر PlanPrice لـ TEST_EG_UNDERCUT_20 · SMOKE_LOGIN/Passport للرحلات E01–E20 المُضيفَة · أجهزة POS · DNS لـ pharmacy/lab/nurse.
- Keycloak على TEST: قابل للعكس لكن **غير مكتمل** (BLOCKED وليس PASS).

## روابط الأدلة

- السجل: `_docs/enterprise-launch-v4/CLOSURE_REGISTER.md`
- المصفوفة: `CAPABILITY_MATRIX.md` · `E01_E20_SUMMARY.json`
- PRELAUNCH: `HOSTED_PRELAUNCH_PROBE.json` · الخطط: `HOSTED_PLANS_PROBE.json`
- PRs: Clinic #227 · Account #88/#89/#90 · Marketplace #291/#292 · Pharmacy #31 · Lab #24 · Dental #34 · Radiology #27 · Workspace #192 مدمج · Clinic #225 مدمج

**لا يُفتح سوق ولا إنتاج ولا مدفوعات حقيقية بهذا التقرير.**

## تحديث 2026-12-15T08:53:13+04:00
- workspace#193 و lab#24 **دُمجا**.
- account#91 عمق `/try/` قيد CI.
- marketplace#292 إصلاح أنواع `share-origin` دُفع؛ بانتظار CI.
- POS-01: فصل الاختيار عن التنفيذ **LOCALLY_PROVEN** على clinic#227.
