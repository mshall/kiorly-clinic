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

## عيوب مفتوحة على TEST (P0)

- واجهة Marketplace HTML ما زالت `canonical`/`og` على **kiorex.com** رغم العنوان كيورلي.
- موقع الأعمال ما زال يتصل بـ `api.test.kiorex.com` (يعمل كاسم قديم؛ يحتاج ترحيل إعدادات إلى مضيف كيورلي).
- نشر PlanPrice لـ TEST_EG_UNDERCUT_20 · SMOKE_LOGIN/Passport للرحلات E01–E20 المُضيفَة · أجهزة POS · DNS لـ pharmacy/lab/nurse.

## روابط الأدلة

- السجل: `_docs/enterprise-launch-v4/CLOSURE_REGISTER.md`
- PRELAUNCH: `HOSTED_PRELAUNCH_PROBE.json`
- الخطط: `HOSTED_PLANS_PROBE.json`
- PRs: Clinic #227 · Account #88 · Marketplace #291 · Workspace #192 مدمج · Clinic #225 مدمج

**لا يُفتح سوق ولا إنتاج ولا مدفوعات حقيقية بهذا التقرير.**
