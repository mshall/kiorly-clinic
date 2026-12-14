# ملخص تنفيذي — إطلاق كيورلي للمؤسسات (V2)

**التاريخ:** ١٤ ديسمبر ٢٠٢٦ (توقيت قطر)  
**الفرع / PR:** [`cursor/enterprise-launch-v2-p0-fin-3a4f`](https://github.com/mshall/kiorly-clinic/pull/220)

## ما اكتمل بأدلة (مستوى L2 محلي / جزئي L6)

- إصلاح تعارضات مالية بنفس الإصدار (عدم الإبقاء على ٣٠٠ بعد تعارض v2).
- رفض CSV بأعمدة خاطئة (`person,city,fee`) بلا إسقاط موضعي.
- تفعيل افتراضي للقدرات على TEST غير المُدار مع إبقاء الذكاء الاصطناعي والمدفوعات الحية والرسائل الحية مقفلة.
- مسح أسعار مصر (−٢٠٪) وأداة إعادة الحساب؛ نشر الأسعار عبر Ops لم يُنفَّذ بعد.
- مصفوفات العزل والمدفوعات×الحجز؛ رحلات مصاحبة J02–J10 كهيكل؛ J01.02 ناجح على test.kiorly.com.
- أسماء تجريبية كيوريكس → كيورلي؛ قبول `KIORLY_MARKETPLACE` قراءة متوافقة.

## أدلة

- [`EVIDENCE_INDEX.md`](./EVIDENCE_INDEX.md) · [`R01_R55_CROSSWALK.md`](./R01_R55_CROSSWALK.md) · [`08A_EGYPT_PRICING.md`](./08A_EGYPT_PRICING.md) · [`FLAG_EFFECTIVE_STATE.json`](./FLAG_EFFECTIVE_STATE.json)

## متبقٍ / قرارات مطلوبة

| بند | الحالة | قرار / ملكية |
|-----|--------|--------------|
| أسرار Passport + HMAC لـ J01.01–06 | BLOCKED | منصة / Secrets |
| SMOKE_LOGIN لمسار العيادة على TEST | BLOCKED هنا | GitHub Actions secrets |
| نشر أسعار `TEST_EG_UNDERCUT_20` | NOT_PUBLISHED | Ops maker-checker |
| nurse.test DNS | unreachable | Infra |
| MIG-03 توقيع Windows | BLOCKED | شهادة توقيع |
| OPS-02 كتالوج العقود | BLOCKED | contracts |
| دراسة د. أحمد قراءة فقط | BLOCKED | مسار مجمّع معتمد |
| دمج #220 → تحقق tip على clinics.test | قيد CI | مراجعة إلزامية |

## حكم إطلاق جزئي آمن

- **Clinic TEST (مالي):** CONDITIONAL — نواة مالية/استيراد/أعلام جاهزة L2؛ رحلة J01 كاملة غير مكتملة.
- **Pay حي / إنتاج مصر / هواوي:** NO-GO.
- **Marketplace متصل كامل:** NO-GO حتى Passport+HMAC.
