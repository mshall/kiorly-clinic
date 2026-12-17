import i18n from "@/lib/i18n";

/** Wording of the Twinlit overview on the home dashboard, merged at runtime under `dashtw` so the pinned locale files stay byte-identical. French and Spanish show English until reviewed. */
const EN = {
  "note": "Figures from this clinic's own records, as of the last refresh.",
  "label": "Clinic overview",
  "visitsPerDay": "Visits per day",
  "vsPrevious": "vs the previous {{n}} days",
  "previousDays": "Previous {{n}} days",
  "today": "Today",
  "yesterday": "Yesterday",
  "attention": "Needs attention",
  "open": "open",
  "attentionLine": "Waiting now {{a}} · No-shows today {{b}}",
  "items": "patients",
  "waitingNow": "Waiting now",
  "booked": "Booked today",
  "checkedIn": "Checked in",
  "noShows": "No-shows",
  "sentence": "Today so far",
  "andWaiting": " visits finished, and ",
  "tail": " patients are waiting now.",
  "widget": "Widget",
  "range": "Range",
  "chart": "chart",
  "gauge": "Not shown",
};
const AR = {
  "note": "أرقام من سجلات هذه العيادة نفسها حتى آخر تحديث.",
  "label": "نظرة عامة على العيادة",
  "visitsPerDay": "الزيارات يوميًا",
  "vsPrevious": "مقارنة بالأيام الـ{{n}} السابقة",
  "previousDays": "الأيام الـ{{n}} السابقة",
  "today": "اليوم",
  "yesterday": "أمس",
  "attention": "يحتاج انتباهك",
  "open": "مفتوح",
  "attentionLine": "بالانتظار الآن {{a}} · عدم حضور اليوم {{b}}",
  "items": "مرضى",
  "waitingNow": "بالانتظار الآن",
  "booked": "محجوز اليوم",
  "checkedIn": "تم تسجيل الوصول",
  "noShows": "لم يحضروا",
  "sentence": "اليوم حتى الآن",
  "andWaiting": " زيارة منتهية، و",
  "tail": " مريضًا بالانتظار الآن.",
  "widget": "عنصر",
  "range": "المدى",
  "chart": "رسم",
  "gauge": "غير معروض",
};
i18n.addResourceBundle("en", "translation", { dashtw: EN }, true, false);
i18n.addResourceBundle("ar", "translation", { dashtw: AR }, true, false);
export const twinlitStrings = { EN, AR };
