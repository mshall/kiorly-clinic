/**
 * FF01 — canonical feature-flag registry for Kiorly Clinic (KX-08 §09, KX-05 §08).
 *
 * Every capability that the Kiorly super admin can switch off has one entry here, with class, scopes,
 * dependencies and AR/EN copy. `ff01-registry.node.test.ts` fails CI when code references a key that is not
 * registered, when the registry drifts from `kiorly-contracts/flags/catalogue.json`, or when a safety control
 * (ADR-025) is gated.
 */

/** The five keys that existed before Kiorly v2 — stable, used by plan entitlements and the local admin UI. */
export const FEATURE_FLAG_KEYS = [
  "ai_assistant",
  "whatsapp_reminders",
  "instapay",
  "fawry",
  "card_payments",
] as const;

export type FeatureFlagKey = (typeof FEATURE_FLAG_KEYS)[number];

export type FlagScopeName = "global" | "market" | "org";
export type FlagClass = "Module" | "Commercial" | "Integration" | "AI" | "Launch-locked";
export type FlagProduct = "kiorly-clinic" | "kiorly-nurse" | "kiorly" | "kiorly-account" | "kiorly-pharmacy" | "kiorly-lab" | "kiorly-dental";

export type FlagDefinition = {
  key: string;
  product: FlagProduct;
  scopes: readonly FlagScopeName[];
  class: FlagClass;
  dependsOn: readonly string[];
  launchLocked: boolean;
  /** Human-readable gate that must be recorded in the super admin before a launch-locked flag is effective. */
  gate: string | null;
  /** True for `clinic.specialty_templates.<code>` style families. */
  keyPattern?: boolean;
  /** Set on nurse.* keys: effective only for organizations whose edition is NURSE (ADR-031). */
  edition?: "NURSE";
  /**
   * contracts 1.56.0: effective only for organisations of these editions or specialty packs (pack = plan entitlement, e.g. pack_physio).
   * Every other organisation (general clinics) evaluates the flag OFF ("out of org scope"); no organisation context = OFF (fail closed).
   */
  orgScope?: { readonly editions?: readonly ("NURSE" | "CLINIC")[]; readonly packs?: readonly string[] };
  descriptionEn: string;
  descriptionAr: string;
  whenOffEn: string;
  whenOffAr: string;
};

const GMO = ["global", "market", "org"] as const;
const GM = ["global", "market"] as const;

type ClinicInput = Omit<FlagDefinition, "product" | "launchLocked" | "gate"> &
  Partial<Pick<FlagDefinition, "launchLocked" | "gate">>;

function clinic(def: ClinicInput): FlagDefinition {
  return { product: "kiorly-clinic", launchLocked: false, gate: null, ...def };
}

/** Kiorly Nurse is an EDITION of Kiorly Clinic (ADR-031): its keys live in the same registry (KX-23 §07), `edition: "NURSE"`. */
function nurse(def: ClinicInput): FlagDefinition {
  return { product: "kiorly-nurse", launchLocked: false, gate: null, edition: "NURSE", ...def };
}

/** contracts 1.56.0 world-class rows: Nurse-edition-only module (orgScope editions NURSE). */
function nurseOnly(key: string, en: string, ar: string, offEn: string, offAr: string, x: Partial<FlagDefinition> = {}): FlagDefinition {
  return nurse({ key, scopes: GMO, class: "Module", dependsOn: [], descriptionEn: en, descriptionAr: ar, whenOffEn: offEn, whenOffAr: offAr, orgScope: { editions: ["NURSE"] }, ...x });
}

/** contracts 1.56.0 world-class rows: physiotherapy-pack-only module (orgScope packs pack_physio). Physio stays a Clinic pack (founder, 4 Dec 2026). */
function physioOnly(key: string, en: string, ar: string, offEn: string, offAr: string, x: Partial<FlagDefinition> = {}): FlagDefinition {
  return clinic({ key, scopes: GMO, class: "Module", dependsOn: [], descriptionEn: en, descriptionAr: ar, whenOffEn: offEn, whenOffAr: offAr, orgScope: { packs: ["pack_physio"] }, ...x });
}

/** FC-WC (contracts 1.62.0): a world-class row that is an ON Module for every clinic (no org scope, no gate). */
function generalModule(key: string, en: string, ar: string, offEn: string, offAr: string): FlagDefinition {
  return clinic({ key, scopes: GMO, class: "Module", dependsOn: [], descriptionEn: en, descriptionAr: ar, whenOffEn: offEn, whenOffAr: offAr });
}

/** Kiorly Dental (KDE, ADR-095): dental.* keys, launch-locked, effective OFF. Clinic keeps `pack_dental` and maps it to `dental.access` in `dental/kde-bridge.ts`. */
function dental(def: ClinicInput): FlagDefinition {
  return { product: "kiorly-dental", launchLocked: true, gate: "GDN1", ...def };
}

/** Flags owned by Kiorly Clinic. */
export const CLINIC_FLAG_DEFINITIONS: readonly FlagDefinition[] = [
  clinic({
    key: "clinic.kiorly_listing",
    scopes: GMO,
    class: "Module",
    dependsOn: ["kiorly.marketplace"],
    descriptionEn: "Doctor and clinic listings on the Kiorly marketplace",
    descriptionAr: "قوائم الأطباء والعيادات على سوق كيورلي",
    whenOffEn: "Listings paused on Kiorly; confirmed bookings honoured; booking link still works",
    whenOffAr: "تتوقف القوائم مؤقتًا على كيورلي؛ تُحترم الحجوزات المؤكدة؛ يظل رابط الحجز يعمل",
  }),
  clinic({
    key: "clinic.commission_settlement",
    scopes: GM,
    class: "Commercial",
    dependsOn: ["clinic.kiorly_listing"],
    descriptionEn: "Kiorly marketplace commission charges and monthly settlement",
    descriptionAr: "رسوم عمولة كيورلي والتسوية الشهرية",
    whenOffEn: "New commission charges stop; invoices are subscription only; confirmed charges still settle",
    whenOffAr: "تتوقف رسوم العمولة الجديدة؛ تقتصر الفواتير على الاشتراك؛ تُسوّى الرسوم المؤكدة",
  }),
  clinic({
    key: "clinic.kiorly_pay_deposits",
    scopes: GMO,
    class: "Commercial",
    dependsOn: [],
    descriptionEn: "Deposit requirements and deposit links for appointments",
    descriptionAr: "متطلبات العربون وروابط دفعه للمواعيد",
    whenOffEn: "No new deposit requirements or links; existing deposits refund or convert per policy",
    whenOffAr: "لا متطلبات أو روابط عربون جديدة؛ تُرد العرابين القائمة أو تُحوَّل وفق السياسة",
  }),
  clinic({
    key: "whatsapp_reminders",
    scopes: GMO,
    class: "Integration",
    dependsOn: [],
    descriptionEn: "Outbound WhatsApp appointment reminders",
    descriptionAr: "تذكيرات المواعيد الصادرة عبر واتساب",
    whenOffEn: "Reminders stop; manual call list shown",
    whenOffAr: "تتوقف التذكيرات؛ تظهر قائمة اتصال يدوية",
  }),
  clinic({
    key: "clinic.whatsapp_inbound",
    scopes: GMO,
    class: "Integration",
    dependsOn: ["whatsapp_reminders"],
    descriptionEn: "Inbound WhatsApp replies that confirm, cancel or reschedule appointments",
    descriptionAr: "ردود واتساب الواردة التي تؤكد المواعيد أو تلغيها أو تعيد جدولتها",
    whenOffEn: "Replies no longer change appointments; routed to the inbox",
    whenOffAr: "لا تغيّر الردود المواعيد؛ تُوجَّه إلى صندوق الوارد",
  }),
  clinic({
    key: "instapay",
    scopes: GMO,
    class: "Integration",
    dependsOn: [],
    descriptionEn: "InstaPay transfer collection at check-in and billing",
    descriptionAr: "تحصيل تحويلات إنستاباي عند الاستقبال والفوترة",
    whenOffEn: "Method hidden at cashier; cash and other methods remain",
    whenOffAr: "تُخفى الطريقة عند الكاشير؛ يبقى النقد وباقي الطرق",
  }),
  clinic({
    key: "fawry",
    scopes: GMO,
    class: "Integration",
    dependsOn: [],
    descriptionEn: "Fawry transfer collection",
    descriptionAr: "تحصيل تحويلات فوري",
    whenOffEn: "Method hidden at cashier; cash and other methods remain",
    whenOffAr: "تُخفى الطريقة عند الكاشير؛ يبقى النقد وباقي الطرق",
  }),
  clinic({
    key: "card_payments",
    scopes: GMO,
    class: "Integration",
    dependsOn: [],
    descriptionEn: "Card payment allocation at cashier",
    descriptionAr: "تخصيص مدفوعات البطاقات عند الكاشير",
    whenOffEn: "Method hidden at cashier; cash and other methods remain",
    whenOffAr: "تُخفى الطريقة عند الكاشير؛ يبقى النقد وباقي الطرق",
  }),
  clinic({
    key: "ai_assistant",
    launchLocked: true,
    gate: "Founder rule: AI features stay OFF until the founder approves each one (contracts 1.70.1); enabled only through a Kiorly snapshot with the gate recorded",
    scopes: GMO,
    class: "AI",
    dependsOn: [],
    descriptionEn: "In-product AI assistant (chat completions via the market AI provider)",
    descriptionAr: "المساعد الذكي داخل المنتج (عبر مزوّد الذكاء الاصطناعي للسوق)",
    whenOffEn: "Widget hidden; chat returns 403",
    whenOffAr: "يُخفى المساعد؛ تعيد المحادثة 403",
  }),
  clinic({
    key: "clinic.ai_scribe",
    launchLocked: true,
    gate: "Founder rule: AI features stay OFF until the founder approves each one (contracts 1.70.1); enabled only through a Kiorly snapshot with the gate recorded",
    scopes: GMO,
    class: "AI",
    dependsOn: [],
    descriptionEn: "AI scribe that drafts encounter notes from visit audio",
    descriptionAr: "الكاتب الذكي الذي يصوغ ملاحظات الزيارة من التسجيل الصوتي",
    whenOffEn: "Record button hidden; signed notes unaffected",
    whenOffAr: "يُخفى زر التسجيل؛ لا تتأثر الملاحظات الموقّعة",
  }),
  clinic({
    key: "clinic.whatsapp_ai_receptionist",
    scopes: GMO,
    class: "Launch-locked",
    dependsOn: ["clinic.whatsapp_inbound"],
    launchLocked: true,
    gate: "Meta approval + consent copy",
    descriptionEn: "WhatsApp AI receptionist (Egyptian Arabic)",
    descriptionAr: "موظف الاستقبال الذكي على واتساب (بالعامية المصرية)",
    whenOffEn: "Inbound messages go to the human inbox",
    whenOffAr: "تذهب الرسائل الواردة إلى صندوق الوارد البشري",
  }),
  clinic({
    key: "clinic.kiorly_pay_gateway",
    scopes: GMO,
    dependsOn: [],
    class: "Launch-locked",
    launchLocked: true,
    gate: "Kiorly Pay WS5 cut-over: product key and callback secret provisioned, the Clinic's callback registered in the Pay control plane, sandbox evidence, founder approval (NEEDS_HUMAN)",
    descriptionEn: "Kiorly subscription invoices paid by hosted checkout go through the Kiorly Pay gateway (WS5)",
    descriptionAr: "دفع فواتير اشتراك كيورلي عبر بوابة كيورلي باي",
    whenOffEn: "Subscription invoices use the existing Paymob or Fawry checkout; payments already made through Kiorly Pay are still confirmed and refunded there",
    whenOffAr: "تستخدم فواتير الاشتراك الدفع الحالي عبر باي موب أو فوري؛ والمدفوعات التي تمت عبر كيورلي باي تُؤكَّد وتُسترد من خلاله",
  }),
  clinic({
    key: "clinic.comms_via_hub",
    scopes: GMO,
    class: "Launch-locked",
    dependsOn: ["kiorly.comms_ingress"],
    launchLocked: true,
    gate: "ADR-101 cut-over: shadow-mode parity report, provider go-live of the routed channels in the hub, founder approval (NEEDS_HUMAN)",
    descriptionEn: "Send patient and staff messages through the Kiorly communication hub (ADR-101)",
    descriptionAr: "إرسال رسائل المرضى والفريق عبر مركز الاتصالات في كيورلي",
    whenOffEn: "The Clinic sends through its own messaging module (unchanged); nothing goes to the hub",
    whenOffAr: "ترسل العيادة عبر وحدة الرسائل الخاصة بها كما هي؛ لا يُرسل شيء إلى المركز",
  }),
  clinic({
    key: "clinic.no_show_risk",
    launchLocked: true,
    gate: "Founder rule: AI features stay OFF until the founder approves each one (contracts 1.70.1); enabled only through a Kiorly snapshot with the gate recorded",
    scopes: GMO,
    class: "AI",
    dependsOn: [],
    descriptionEn: "No-show risk scoring on appointments",
    descriptionAr: "تقدير خطر عدم الحضور للمواعيد",
    whenOffEn: "Risk chip hidden",
    whenOffAr: "تُخفى شارة الخطر",
  }),
  clinic({
    key: "clinic.waitlist_autofill",
    scopes: GMO,
    class: "Module",
    dependsOn: ["whatsapp_reminders"],
    descriptionEn: "Automatic waitlist offers when a slot frees up",
    descriptionAr: "عروض قائمة الانتظار التلقائية عند توفر موعد",
    whenOffEn: "Waitlist kept; no automatic offers",
    whenOffAr: "تبقى قائمة الانتظار؛ لا عروض تلقائية",
  }),
  clinic({
    key: "clinic.record_share_patient_app",
    scopes: GMO,
    class: "Module",
    dependsOn: ["kiorly.record_vault"],
    descriptionEn: "Consent-based record sharing with the patient app",
    descriptionAr: "مشاركة السجل بموافقة المريض مع تطبيق المريض",
    whenOffEn: "No new shares; existing shares stay visible to the patient",
    whenOffAr: "لا مشاركات جديدة؛ تبقى المشاركات القائمة ظاهرة للمريض",
  }),
  clinic({
    key: "clinic.eprescription_handoff",
    scopes: GMO,
    class: "Module",
    dependsOn: ["pharmacy.module"],
    descriptionEn: "e-Prescription handoff to Kiorly Pharmacy",
    descriptionAr: "تحويل الوصفة الإلكترونية إلى صيدلية كيورلي",
    whenOffEn: "Prescriptions are printed or sent by WhatsApp only",
    whenOffAr: "تُطبع الوصفات أو تُرسل عبر واتساب فقط",
  }),
  clinic({
    key: "clinic.lab_order_handoff",
    scopes: GMO,
    class: "Module",
    dependsOn: ["lab.module"],
    descriptionEn: "Lab order handoff to Kiorly Lab and result import",
    descriptionAr: "تحويل طلبات التحاليل إلى معمل كيورلي واستيراد النتائج",
    whenOffEn: "Lab orders are kept as records only",
    whenOffAr: "تبقى طلبات التحاليل كسجلات فقط",
  }),
  clinic({
    key: "clinic.radiology_referral_handoff",
    scopes: GMO,
    class: "Module",
    dependsOn: [],
    descriptionEn: "Electronic radiology referral handoff to an imaging centre (Kiorly Radiology)",
    descriptionAr: "تحويل إحالات الأشعة الإلكترونية إلى مركز الأشعة (كيورلي للأشعة)",
    whenOffEn: "Imaging orders are kept as records only; no electronic referral is issued",
    whenOffAr: "تبقى طلبات الأشعة كسجلات فقط؛ لا تصدر إحالة إلكترونية",
  }),
  clinic({
    key: "clinic.payers_tpa",
    scopes: GMO,
    class: "Module",
    dependsOn: [],
    descriptionEn: "Company contracts and TPA claims",
    descriptionAr: "عقود الشركات ومطالبات شركات إدارة التأمين",
    whenOffEn: "Contract prices kept; no new claims",
    whenOffAr: "تبقى أسعار العقود؛ لا مطالبات جديدة",
  }),
  clinic({
    key: "clinic.specialty_templates.<code>",
    scopes: GM,
    class: "Launch-locked",
    dependsOn: [],
    launchLocked: true,
    gate: "Specialty board sign-off (NH010); physio: GPR2",
    keyPattern: true,
    descriptionEn: "Built-in specialty encounter template (one flag per specialty code)",
    descriptionAr: "قالب الزيارة التخصصي المدمج (علم لكل تخصص)",
    whenOffEn: "Template hidden from new encounters",
    whenOffAr: "يُخفى القالب من الزيارات الجديدة",
  }),
  clinic({
    key: "clinic.referral_rewards",
    scopes: GM,
    class: "Commercial",
    dependsOn: [],
    descriptionEn: "Clinic referral codes and rewards",
    descriptionAr: "أكواد الإحالة ومكافآتها للعيادات",
    whenOffEn: "No new codes; earned credits honoured",
    whenOffAr: "لا أكواد جديدة؛ تُحترم الأرصدة المكتسبة",
  }),
  clinic({
    key: "clinic.field_rep_onboarding",
    scopes: GM,
    class: "Commercial",
    dependsOn: [],
    descriptionEn: "Field sales-rep onboarding codes at signup",
    descriptionAr: "أكواد مندوبي المبيعات الميدانيين عند التسجيل",
    whenOffEn: "Rep codes rejected at signup; earned commissions honoured",
    whenOffAr: "تُرفض أكواد المندوبين عند التسجيل؛ تُحترم العمولات المكتسبة",
  }),
  clinic({
    key: "clinic.business_growth_v1",
    scopes: GM,
    class: "Commercial",
    dependsOn: [],
    descriptionEn:
      "Kiorly for Business commercial ecosystem: provider acquisition CRM, territories, Kiorly Switch assessments, partner/ambassador/referral programs, sales commission milestones, and customer success health (no patient PHI)",
    descriptionAr:
      "منظومة كيورلي للأعمال: إدارة اكتساب مقدمي الخدمة والمناطق وتقييمات كيورلي سويتش وبرامج الشركاء والسفراء والإحالة ومعالم عمولات المبيعات وصحة نجاح العملاء (دون بيانات مرضى سريرية)",
    whenOffEn: "CRM/Switch/partner writes answer 403 FEATURE_DISABLED; public Switch landing and ROI calculators stay readable",
    whenOffAr: "عمليات الكتابة لإدارة العلاقات والنقل والشركاء ترد 403؛ تبقى صفحة كيورلي سويتش العامة وحاسبة العائد قابلة للقراءة",
  }),
  clinic({
    key: "clinic.overpayment_policy_v1",
    scopes: GMO,
    class: "Commercial",
    dependsOn: [],
    descriptionEn:
      "V5 FIN-05: per-clinic overpayment policy at payment recording (reject, credit on account, or refund pending), shown on receipts, patient balances and the daily close, per currency",
    descriptionAr:
      "V5 FIN-05: سياسة الدفع الزائد لكل عيادة عند تسجيل الدفعة (رفض أو رصيد دائن على الحساب أو استرداد معلّق) تظهر في الإيصالات وأرصدة المريض والإقفال اليومي لكل عملة",
    whenOffEn: "Every clinic rejects a payment larger than the balance (VISIT_BALANCE_EXCEEDED / OPERATION_BALANCE_EXCEEDED); policy changes answer 403 FEATURE_DISABLED",
    whenOffAr: "ترفض كل عيادة أي دفعة أكبر من الرصيد المستحق؛ وتغيير السياسة يرد 403 FEATURE_DISABLED",
  }),
  clinic({
    key: "clinic.period_adjustments_v1",
    scopes: GMO,
    class: "Commercial",
    dependsOn: [],
    descriptionEn:
      "V5 accounting periods: a correction to a closed clinic day is posted to the open day as a dated adjustment that references the original; closed days are never reopened or changed",
    descriptionAr:
      "الفترات المحاسبية V5: يُسجَّل تصحيح يخص يوماً مغلقاً في اليوم المفتوح كتسوية مؤرَّخة تشير إلى القيد الأصلي؛ ولا يُعاد فتح الأيام المغلقة ولا تُعدَّل",
    whenOffEn: "Adjustment endpoints answer 403 FEATURE_DISABLED; daily close behaves as before (reopen with a reason)",
    whenOffAr: "تردّ واجهات التسويات 403 FEATURE_DISABLED؛ ويعمل الإقفال اليومي كما كان (إعادة الفتح بسبب)",
  }),
  clinic({
    key: "clinic.terminal_dispatch_guard_v1",
    scopes: GMO,
    class: "Commercial",
    dependsOn: [],
    descriptionEn:
      "V5 POS-02b: a payment dispatch to a card terminal needs an open shift of the same clinic held by the same cashier, a money-desk role, matching identity and clinic access; refusals carry explicit codes and make zero provider calls",
    descriptionAr:
      "V5 POS-02b: يتطلب إرسال الدفع إلى جهاز البطاقة وردية مفتوحة لنفس العيادة بيد نفس أمين الصندوق ودور صندوق مناسباً وهوية مطابقة وصلاحية للعيادة؛ وتحمل حالات الرفض رموزاً صريحة دون أي نداء لمزوّد الدفع",
    whenOffEn: "The terminal dispatch authorisation endpoint answers 403 FEATURE_DISABLED; no terminal dispatch is wired in this product without it",
    whenOffAr: "تردّ واجهة تفويض الإرسال إلى الجهاز 403 FEATURE_DISABLED؛ ولا يوجد إرسال إلى الجهاز بدونها",
  }),
  clinic({
    key: "clinic.migration_hub_v1",
    scopes: GMO,
    class: "Commercial",
    dependsOn: [],
    descriptionEn:
      "TEMPORARY_FACADE (ADR-211): Clinic Nest Migration Hub soft-links ImportJob / OpsMigrationJob / BgSwitchProject. Durable ownership is mshall/kiorly-migration-hub (canonical flag migration.hub.enabled). Alias only until cutover; no patient DB uploads.",
    descriptionAr:
      "واجهة مؤقتة (ADR-211): مركز الترحيل في Clinic يربط ImportJob وOpsMigrationJob وBgSwitchProject. الملكية الدائمة لـ mshall/kiorly-migration-hub (العلم الأساسي migration.hub.enabled). اسم مستعار حتى الإكمال؛ دون رفع قواعد بيانات المرضى.",
    whenOffEn: "Migration Hub writes and gated reads answer 403 FEATURE_DISABLED; connector catalog status may stay readable for operators",
    whenOffAr: "عمليات الكتابة والقراءات المقيّدة لمركز الترحيل ترد 403؛ قد تبقى حالة كتالوج الموصلات قابلة للقراءة للمشغّلين",
  }),
  clinic({
    key: "clinic.direct_site_api_v1",
    scopes: GMO,
    class: "Launch-locked",
    dependsOn: [],
    launchLocked: true,
    gate: "Security approval (W104, founder decision 5): the first DIRECT_SITE client, its per-client secret and its clinic allowlist are reviewed and recorded in the control plane before any organisation is enabled (gate W104-DSITE)",
    descriptionEn:
      "Direct provider-site booking API (/direct/v1): a provider website reads slots and holds/confirms bookings with its OWN HMAC credential (scope DIRECT_SITE, per-client clinic allowlist), with no Kiorly Marketplace credential. Bookings are forced to the commission-free CLINIC_LINK source. New authentication scope: classified as security-sensitive access, so it is created OFF and never swept on",
    descriptionAr:
      "واجهة الحجز المباشر لموقع مقدّم الخدمة (/direct/v1): يقرأ الموقع المواعيد ويحجز ويؤكد بحجوزات باعتماده الخاص (نطاق DIRECT_SITE وقائمة عيادات مسموحة لكل عميل) دون أي اعتماد لسوق كيورلي. تُسجَّل الحجوزات دائماً على قناة CLINIC_LINK بلا عمولة. نطاق مصادقة جديد: يُصنَّف كوصول حساس أمنياً فيُنشأ مُعطَّلاً ولا يُفعَّل تلقائياً",
    whenOffEn: "Every /direct/v1 route answers 403 FEATURE_DISABLED; /marketplace/v1 is unchanged",
    whenOffAr: "كل مسارات /direct/v1 ترد 403 FEATURE_DISABLED؛ ولا يتغير /marketplace/v1",
  }),
  clinic({
    key: "clinic.free_forever_v1",
    scopes: GMO,
    class: "Launch-locked",
    dependsOn: [],
    launchLocked: true,
    gate: "Founder approval of the Free Forever limits and per-organisation enablement; no money is collected by this plan (payment stays behind clinic.kiorly_pay_gateway)",
    descriptionEn:
      "Free Forever plan: a limited free tier for small clinics (1 clinician, 100 patients, 60 appointments a month, clinical, front desk and invoice records, no messaging) with an upgrade intent and a never-delete downgrade rule",
    descriptionAr:
      "الخطة المجانية للأبد: باقة مجانية محدودة للعيادات الصغيرة (طبيب واحد و100 مريض و60 موعدا شهريا مع السجلات السريرية والاستقبال وسجل الفواتير دون مراسلات) مع طلب ترقية وقاعدة خفض لا تحذف أي بيانات",
    whenOffEn: "No Free Forever plan: entitlements, patient and appointment creation behave exactly as before; the /free-forever routes answer 403 FEATURE_DISABLED",
    whenOffAr: "لا توجد خطة مجانية: تعمل الصلاحيات وإنشاء المرضى والمواعيد كما كانت تماما؛ وتردّ مسارات الخطة المجانية 403",
  }),
  clinic({
    key: "platform.i18n_fr",
    scopes: GMO,
    class: "Launch-locked",
    dependsOn: [],
    launchLocked: true,
    gate: "Founder approval (admin, MFA step-up) of the French and Spanish rollout (KIORLY_I18N_FR_ES); the gate is recorded in the Kiorly control plane, never by a migration",
    descriptionEn: "French interface language (KIORLY_I18N_FR_ES): shows French in the language menu of Clinic, Nurse and Physio. The text is MACHINE_DRAFT; clinical, consent, billing and legal wording stays in approved English or Arabic until a native reviewer approves it",
    descriptionAr: "لغة الواجهة الفرنسية (KIORLY_I18N_FR_ES): تظهر الفرنسية في قائمة اللغات في كيورلي كلينك والتمريض والعلاج الطبيعي. النص مسودة آلية؛ وتبقى الصياغات السريرية والموافقات والفوترة والقانونية بالإنجليزية أو العربية المعتمدة إلى أن يعتمدها مراجع أصلي",
    whenOffEn: "French is not offered: the language menu shows Arabic and English only and a stored French preference falls back to English",
    whenOffAr: "لا تُعرض الفرنسية: تعرض قائمة اللغات العربية والإنجليزية فقط، وتعود أي لغة الفرنسية محفوظة إلى الإنجليزية",
  }),
  clinic({
    key: "platform.i18n_es",
    scopes: GMO,
    class: "Launch-locked",
    dependsOn: [],
    launchLocked: true,
    gate: "Founder approval (admin, MFA step-up) of the French and Spanish rollout (KIORLY_I18N_FR_ES); the gate is recorded in the Kiorly control plane, never by a migration",
    descriptionEn: "Spanish interface language (KIORLY_I18N_FR_ES): shows Spanish in the language menu of Clinic, Nurse and Physio. The text is MACHINE_DRAFT; clinical, consent, billing and legal wording stays in approved English or Arabic until a native reviewer approves it",
    descriptionAr: "لغة الواجهة الإسبانية (KIORLY_I18N_FR_ES): تظهر الإسبانية في قائمة اللغات في كيورلي كلينك والتمريض والعلاج الطبيعي. النص مسودة آلية؛ وتبقى الصياغات السريرية والموافقات والفوترة والقانونية بالإنجليزية أو العربية المعتمدة إلى أن يعتمدها مراجع أصلي",
    whenOffEn: "Spanish is not offered: the language menu shows Arabic and English only and a stored Spanish preference falls back to English",
    whenOffAr: "لا تُعرض الإسبانية: تعرض قائمة اللغات العربية والإنجليزية فقط، وتعود أي لغة الإسبانية محفوظة إلى الإنجليزية",
  }),
  // KUXF kill switches (contracts 2.7.0 / 2.9.0 / 2.13.0, product "all", class Module, default ON, no launch lock, no gate). The staff app reads them from the bootstrap `flags` map; absent or true = ON, only an explicit false turns the capability off. Registered here (pending contract parity, like platform.i18n_fr) so evaluate() knows them: an unregistered key would evaluate OFF.
  ...(
    [
      ["kuxf.deep_links", "Shared deep-link resolution (@kiorly/deep-links)", "حل الروابط العميقة المشترك (@kiorly/deep-links)", "Apps that adopted @kiorly/deep-links open Home for incoming open links (the sign-in redirect keeps its own handling); in-app navigation and notification taps are unchanged", "تفتح التطبيقات التي اعتمدت @kiorly/deep-links الصفحة الرئيسية للروابط الواردة (يحتفظ مسار تسجيل الدخول بمعالجته)؛ التنقل داخل التطبيق والنقر على الإشعارات دون تغيير"],
      ["kuxf.barcode", "Shared barcode and QR capability (@kiorly/barcode)", "قدرة الباركود ورمز QR المشتركة (@kiorly/barcode)", "Camera and hardware scanning is unavailable and the scan control falls back to typing the code; QR images, GS1 parsing and code routing keep working; no data is hidden or removed", "يتعذر المسح بالكاميرا والأجهزة ويعود زر المسح إلى كتابة الرمز؛ تستمر صور QR وتحليل GS1 وتوجيه الرموز؛ لا تُخفى أي بيانات ولا تُحذف"],
      ["kuxf.offline", "Shared offline saving (@kiorly/offline)", "الحفظ دون اتصال المشترك (@kiorly/offline)", "Apps that adopted @kiorly/offline accept no new offline write, draft or read-cache entry and show the online-only message; writes already stored on the device still replay and nothing is discarded", "لا تقبل التطبيقات التي اعتمدت @kiorly/offline أي كتابة أو مسودة أو نسخة قراءة جديدة دون اتصال وتعرض رسالة الاتصال المطلوب؛ تُعاد العمليات المخزنة على الجهاز ولا يُهمل شيء"],
      ["kuxf.wallet", "Wallet pass client (@kiorly/wallet)", "عميل بطاقات المحفظة (@kiorly/wallet)", "Add-to-wallet entry is hidden and the app shows the in-app code; passes already in the wallet and server records are untouched", "يُخفى زر الإضافة إلى المحفظة ويعرض التطبيق الرمز داخل التطبيق؛ البطاقات الموجودة في المحفظة وسجلات الخادم لا تتغير"],
      ["kuxf.nfc", "NFC tag reading (@kiorly/nfc)", "قراءة بطاقات NFC (@kiorly/nfc)", "NFC read entry is hidden and manual entry stays available; nothing is written to tags and stored handles are untouched", "يُخفى زر قراءة NFC ويظل الإدخال اليدوي متاحا؛ لا يُكتب أي شيء على البطاقات والمعرفات المحفوظة لا تتغير"],
    ] as const
  ).map(([key, en, ar, offEn, offAr]) =>
    clinic({ key, scopes: GMO, class: "Module", dependsOn: [], descriptionEn: `KUXF kill switch: ${en}. Default ON, no launch lock, no gate`, descriptionAr: `مفتاح إيقاف KUXF: ${ar}. مفعّل افتراضيا، دون قفل إطلاق ولا بوابة`, whenOffEn: offEn, whenOffAr: offAr }),
  ),
  clinic({
    key: "growth.provider_links",
    scopes: GMO,
    class: "Module",
    dependsOn: [],
    descriptionEn: "Provider referral links, QR codes and printable posters (growth engine, contracts 1.10.0)",
    descriptionAr: "روابط الإحالة ورموز QR والملصقات المطبوعة للمزوّد (محرك النمو، العقود 1.10.0)",
    whenOffEn: "No new links, QR codes or posters can be created; existing links keep resolving and counting; bookings through them stay provider-led and never carry a Kiorly marketplace fee",
    whenOffAr: "لا يمكن إنشاء روابط أو رموز QR أو ملصقات جديدة؛ تظل الروابط القائمة تعمل وتُحتسب؛ تبقى الحجوزات عبرها من المزوّد ولا تتحمل رسم كيورلي",
  }),
  clinic({
    key: "growth.provider_marketing_v2",
    scopes: GMO,
    class: "Module",
    dependsOn: [],
    descriptionEn: "Provider marketing portal v2 (GRW-P2-C): approved social templates, shareable slot cards, verification update requests, commission statements v2 (contracts 1.12.0)",
    descriptionAr: "بوابة تسويق المزوّد الإصدار 2: قوالب اجتماعية معتمدة وبطاقات المواعيد القابلة للمشاركة وطلبات تحديث التحقق وكشوف العمولة (العقود 1.12.0)",
    whenOffEn: "Share cards, slot cards, share counting and verification update requests are unavailable; statements, links, QR and existing data keep working",
    whenOffAr: "لا تتوفر بطاقات المشاركة وبطاقات المواعيد وطلبات تحديث التحقق؛ تظل الكشوف والروابط ورموز QR والبيانات القائمة تعمل",
  }),
  clinic({
    key: "clinic.provider_credit_v2",
    scopes: GMO,
    class: "Module",
    dependsOn: [],
    descriptionEn: "Provider credit v2: fee draw-down, dispute-win credit, grants and credit statements (growth Phase 2, contracts 1.12.0, Rev 2.6)",
    descriptionAr: "رصيد المزوّد الإصدار 2: خصم الرسوم وائتمان كسب النزاعات والمنح وكشوف الرصيد (النمو المرحلة 2، العقود 1.12.0)",
    whenOffEn: "Fee draw-down, dispute-win credit, grants and credit statements are hidden; the credit wallet itself is unchanged",
    whenOffAr: "تُخفى عمليات خصم الرسوم وائتمان كسب النزاعات والمنح وكشوف الرصيد؛ تبقى محفظة الرصيد نفسها دون تغيير",
  }),
  clinic({
    key: "clinic.sponsored_promotions",
    scopes: GMO,
    class: "Module",
    dependsOn: ["clinic.provider_credit_v2"],
    descriptionEn: "Provider-sponsored promotions: the editor, reserve and review routes (growth Phase 2, contracts 1.13.0; the Clinic mirror of growth.sponsored_promotions)",
    descriptionAr: "العروض الترويجية التي يموّلها المزوّد: المحرّر ومسارات الحجز والمراجعة (النمو المرحلة 2، العقود 1.13.0؛ نظير growth.sponsored_promotions في العيادة)",
    whenOffEn: "The provider-sponsored promotion editor, reserve and review routes are hidden and refuse; discounts already reserved are settled normally",
    whenOffAr: "يُخفى محرّر العروض الترويجية التي يموّلها المزوّد ومسارات الحجز والمراجعة وتُرفض؛ وتُسوّى الخصومات المحجوزة سابقاً بشكل طبيعي",
  }),
  clinic({
    key: "clinic.pay_collections",
    scopes: GMO,
    class: "Launch-locked",
    dependsOn: [],
    launchLocked: true,
    gate: "Finance and counsel review of the Kiorly Pay screens (mock providers only until LG-COM-18 funds-flow sign-off)",
    descriptionEn: "Kiorly Pay collections screens: invoice matching queue, payment links and status, refund requests, collections rollup",
    descriptionAr: "شاشات تحصيلات كيورلي باي: قائمة مطابقة الفواتير وروابط الدفع وحالتها وطلبات الاسترداد وملخص التحصيل",
    whenOffEn: "The Pay screens and the staff Pay routes (matching, links, status) are hidden and refuse; public payment links already issued keep working; invoices and payments are unchanged",
    whenOffAr: "تُخفى شاشات باي ومسارات الموظفين (المطابقة والروابط والحالة) وتُرفض؛ تبقى روابط الدفع العامة الصادرة سابقاً تعمل؛ لا تتغير الفواتير ولا المدفوعات",
  }),
  clinic({
    key: "patients.identity_match",
    scopes: GMO,
    class: "Module",
    dependsOn: [],
    descriptionEn: "Possible existing patients while registering: explainable identity match with masked identifiers (patient identity programme)",
    descriptionAr: "المرضى المحتمل وجودهم مسبقاً أثناء التسجيل: مطابقة هوية قابلة للتفسير مع إخفاء المعرّفات (برنامج هوية المريض)",
    whenOffEn: "The identity match panel and endpoint are unavailable; manual registration, search and the phone duplicate checks are unchanged",
    whenOffAr: "تتوقف لوحة المطابقة ونقطتها؛ يبقى التسجيل اليدوي والبحث وفحوص تكرار الهاتف دون تغيير",
  }),
  clinic({
    key: "patients.self_registration",
    scopes: GMO,
    class: "Module",
    dependsOn: [],
    descriptionEn: "Patient self-registration by QR code or link with a reception review inbox (patient identity programme)",
    descriptionAr: "تسجيل المريض بنفسه عبر رمز QR أو رابط مع صندوق مراجعة للاستقبال (برنامج هوية المريض)",
    whenOffEn: "New links, the public form and accepting requests answer 403; revoking links and rejecting requests still work; existing patients are untouched",
    whenOffAr: "تُرفض الروابط الجديدة والنموذج العام وقبول الطلبات بالرمز 403؛ يستمر إلغاء الروابط ورفض الطلبات؛ لا يتأثر المرضى الحاليون",
  }),
  clinic({
    key: "patients.voice_draft",
    launchLocked: true,
    gate: "Founder rule: AI features stay OFF until the founder approves each one (contracts 1.70.1); enabled only through a Kiorly snapshot with the gate recorded",
    scopes: GMO,
    class: "AI",
    dependsOn: [],
    descriptionEn: "Fill the registration form as an unconfirmed draft from a speech transcript (patient identity programme)",
    descriptionAr: "تعبئة نموذج التسجيل كمسودة غير مؤكدة من نص كلام المريض (برنامج هوية المريض)",
    whenOffEn: "The Fill from text helper for transcripts is unavailable; typing the form is unchanged",
    whenOffAr: "تتوقف أداة التعبئة من النص لنصوص الكلام؛ يبقى إدخال النموذج يدوياً دون تغيير",
  }),
  clinic({
    key: "patients.id_ocr_draft",
    launchLocked: true,
    gate: "Founder rule: AI features stay OFF until the founder approves each one (contracts 1.70.1); enabled only through a Kiorly snapshot with the gate recorded",
    scopes: GMO,
    class: "AI",
    dependsOn: [],
    descriptionEn: "Fill the registration form as an unconfirmed draft from recognised ID card or insurance card text (patient identity programme)",
    descriptionAr: "تعبئة نموذج التسجيل كمسودة غير مؤكدة من نص بطاقة الهوية أو بطاقة التأمين المقروء (برنامج هوية المريض)",
    whenOffEn: "The Fill from text helper for ID and insurance card text is unavailable; typing the form is unchanged",
    whenOffAr: "تتوقف أداة التعبئة من نص بطاقة الهوية والتأمين؛ يبقى إدخال النموذج يدوياً دون تغيير",
  }),
  clinic({
    key: "patients.kiosk",
    scopes: GMO,
    class: "Module",
    dependsOn: ["patients.self_registration"],
    descriptionEn: "Self-service patient kiosk on a branch tablet: new patient, check-in, appointment lookup and Health Passport scan, all reviewed by reception (patient identity programme)",
    descriptionAr: "كشك خدمة ذاتية للمرضى على جهاز لوحي في الفرع: مريض جديد وتسجيل وصول والاستعلام عن موعد ومسح جواز الصحة، وكلها يراجعها الاستقبال (برنامج هوية المريض)",
    whenOffEn: "New kiosk sessions and the public kiosk answer 403; ending a kiosk session still works; reception and QR registration are unchanged",
    whenOffAr: "تُرفض جلسات الكشك الجديدة والكشك العام بالرمز 403؛ يستمر إنهاء جلسة الكشك؛ لا يتأثر الاستقبال ولا التسجيل بالرمز",
  }),
  clinic({
    key: "patients.offline_drafts",
    scopes: GMO,
    class: "Module",
    dependsOn: [],
    descriptionEn: "Encrypted offline registration drafts that sync when the connection returns, for staff who may register patients (patient identity programme)",
    descriptionAr: "مسودات تسجيل مشفرة دون اتصال تتزامن عند عودة الاتصال، للموظفين المخوّلين بتسجيل المرضى (برنامج هوية المريض)",
    whenOffEn: "Offline drafts and the sync endpoint answer 403; registration online is unchanged and nothing is lost on this device that was already synced",
    whenOffAr: "تُرفض المسودات دون اتصال ونقطة المزامنة بالرمز 403؛ يبقى التسجيل المتصل دون تغيير",
  }),
  clinic({
    key: "patients.whatsapp_onboarding",
    scopes: GMO,
    class: "Integration",
    dependsOn: ["patients.self_registration", "whatsapp_reminders"],
    descriptionEn: "Send patients a secure registration link by WhatsApp, SMS or email, with delivery, reminder and completion tracking (patient identity programme)",
    descriptionAr: "إرسال رابط تسجيل آمن للمريض عبر واتساب أو رسالة نصية أو بريد، مع تتبع التسليم والتذكير والإكمال (برنامج هوية المريض)",
    whenOffEn: "Sending registration invites and the invite list are unavailable; QR and branch links, the reception inbox and manual registration are unchanged",
    whenOffAr: "يتوقف إرسال دعوات التسجيل وقائمتها؛ تبقى روابط QR والفروع وصندوق الاستقبال والتسجيل اليدوي دون تغيير",
  }),
  clinic({
    key: "patients.marketplace_acquisition",
    scopes: GMO,
    class: "Launch-locked",
    launchLocked: true,
    gate: "ADR-110: Egypt counsel (PDPL/e-comms) + 18-provider pilot approval + MessagingHub templates approved (NEEDS_HUMAN)",
    dependsOn: [],
    descriptionEn: "Consent-based Kiorly marketplace invitation after local patient registration (ADR-110). Never auto-creates accounts; never required for care",
    descriptionAr: "دعوة اختيارية لسوق كيورلي بعد تسجيل المريض محلياً (ADR-110). لا تنشئ حسابات تلقائياً ولا تُشترط للرعاية",
    whenOffEn: "No automated Kiorly marketplace invitations after registration; Mode A/B only; staff registration and care unaffected",
    whenOffAr: "لا تُرسل دعوات سوق كيورلي تلقائياً بعد التسجيل؛ يبقى التسجيل والرعاية دون تأثر",
  }),
  clinic({
    key: "patients.onboarding_analytics",
    scopes: GMO,
    class: "Module",
    dependsOn: [],
    descriptionEn: "Onboarding analytics: aggregate registration counts, completion, duration and duplicate-detection rates, no patient data (patient identity programme)",
    descriptionAr: "تحليلات التسجيل: أعداد مجمّعة للتسجيل والإكمال والمدة ومعدلات اكتشاف التكرار بدون بيانات مرضى (برنامج هوية المريض)",
    whenOffEn: "The analytics endpoint and page answer 403; events are still recorded so history is complete when it is switched back on",
    whenOffAr: "تعيد نقطة التحليلات وصفحتها 403؛ تستمر الأحداث بالتسجيل لتكتمل الصورة عند إعادة التشغيل",
  }),
  clinic({
    key: "clinic.usage_bundles",
    scopes: GMO,
    class: "Commercial",
    dependsOn: [],
    descriptionEn: "Prepaid usage bundle skeleton (growth Phase 2, contracts 1.12.0, Rev 2.6)",
    descriptionAr: "هيكل باقات الاستخدام المدفوعة مسبقاً (النمو المرحلة 2، العقود 1.12.0)",
    whenOffEn: "The prepaid usage bundle skeleton is hidden; no bundle can be bought",
    whenOffAr: "يُخفى هيكل باقات الاستخدام المدفوعة مسبقاً؛ لا يمكن شراء أي باقة",
  }),
  clinic({
    key: "clinic.profession.physiotherapy",
    scopes: GM,
    class: "Module",
    dependsOn: [],
    descriptionEn: "Physiotherapist sign-ups and physiotherapy practice (KX-05 section 06)",
    descriptionAr: "تسجيل أخصائيي العلاج الطبيعي وممارسة العلاج الطبيعي (KX-05 القسم 06)",
    whenOffEn: "No new physio sign-ups; existing physios keep working",
    whenOffAr: "لا تسجيلات جديدة لأخصائيي العلاج الطبيعي؛ يواصل الحاليون عملهم",
  }),
  clinic({
    key: "clinic.home_visits",
    scopes: GMO,
    class: "Launch-locked",
    dependsOn: [],
    launchLocked: true,
    gate: "GHV1 + GHV2",
    descriptionEn: "Home visits for clinicians (shared by the Clinic and Nurse editions)",
    descriptionAr: "الزيارات المنزلية للممارسين (مشتركة بين إصدارَي العيادة والتمريض)",
    whenOffEn: "Home visit types hidden for new bookings; booked visits honoured",
    whenOffAr: "تُخفى أنواع الزيارات المنزلية للحجوزات الجديدة؛ تُحترم الزيارات المحجوزة",
  }),
  clinic({
    key: "clinic.session_plans",
    scopes: GMO,
    class: "Launch-locked",
    dependsOn: [],
    launchLocked: true,
    gate: "GKN1",
    descriptionEn: "Session plans for clinics (physiotherapy): one visit, 1-3 weeks, monthly subscription or a number of sessions, at the clinic or at home",
    descriptionAr: "خطط الجلسات للعيادات (العلاج الطبيعي): زيارة واحدة أو أسبوع إلى ثلاثة أو اشتراك شهري أو عدد جلسات، في العيادة أو في المنزل",
    whenOffEn: "Single bookings only; active plans complete and do not renew",
    whenOffAr: "حجوزات مفردة فقط؛ تُستكمل الخطط النشطة ولا تتجدد",
  }),
  clinic({
    key: "clinic.home_route_view",
    scopes: GMO,
    class: "Module",
    dependsOn: ["clinic.home_visits"],
    descriptionEn: "Map and route view for the day's home visits",
    descriptionAr: "عرض الخريطة والمسار لزيارات اليوم المنزلية",
    whenOffEn: "List view only",
    whenOffAr: "عرض القائمة فقط",
  }),
  clinic({
    key: "clinic.home_dispatch",
    scopes: GMO,
    class: "Module",
    dependsOn: ["clinic.home_visits"],
    descriptionEn: "Zone-based assignment suggestions for home visits across clinicians",
    descriptionAr: "اقتراح إسناد الزيارات المنزلية بين الممارسين حسب المنطقة",
    whenOffEn: "Manual assignment",
    whenOffAr: "إسناد يدوي",
  }),
  /**
   * ADR-039 telehealth. The key is `telehealth.video` (founder, 23 Nov 2026), not `clinic.*`. It is registered locally first and
   * proposed to kiorly-contracts (Docs/contracts/telehealth-contract-change.md); until that lands the contracts drift test
   * tolerates it through PENDING_CONTRACT_FLAG_KEYS in ff01-registry.node.test.ts.
   */
  clinic({
    key: "clinic.health_twin_marks",
    scopes: GMO,
    class: "Launch-locked",
    launchLocked: true,
    gate: "Founder enables after clinical review of how records are shown on reference anatomy",
    dependsOn: [],
    descriptionEn: "Health Twin: show coded and clinician-confirmed record locations on the reference anatomy",
    descriptionAr: "التوأم الصحي: عرض مواضع السجلات المرمّزة أو المؤكدة من الطبيب على التشريح المرجعي",
    whenOffEn: "The anatomy view shows reference anatomy and a record list only; saved confirmations are kept",
    whenOffAr: "يعرض منظر التشريح النموذج المرجعي وقائمة السجلات فقط؛ تُحفظ التأكيدات السابقة",
  }),
  clinic({
    key: "telehealth.video",
    scopes: GMO,
    class: "Module",
    dependsOn: [],
    descriptionEn: "Telehealth video visits (peer-to-peer WebRTC, no recording)",
    descriptionAr: "زيارات الفيديو عن بُعد (اتصال مباشر بين الطرفين دون تسجيل)",
    whenOffEn: "No telehealth slots on Kiorly, no visit-type option, no new sessions; scheduled visits stay visible with a banner",
    whenOffAr: "لا مواعيد فيديو على كيورلي ولا خيار نوع الزيارة ولا جلسات جديدة؛ تبقى الزيارات المجدولة ظاهرة مع تنبيه",
  }),
  nurse({
    key: "nurse.edition",
    scopes: GM,
    class: "Module",
    dependsOn: [],
    descriptionEn: "Kiorly Nurse edition: sign-ups and the nurse workspace",
    descriptionAr: "إصدار كيورلي للتمريض: التسجيل ومساحة عمل الممرض",
    whenOffEn: "No new Nurse sign-ups; existing tenants read-only with export",
    whenOffAr: "لا تسجيلات جديدة للتمريض؛ المستأجرون الحاليون للقراءة فقط مع التصدير",
  }),
  nurse({
    key: "nurse.individual_tenants",
    scopes: GM,
    class: "Commercial",
    dependsOn: ["nurse.edition"],
    descriptionEn: "Solo nurse plans at sign-up",
    descriptionAr: "باقات الممرض المنفرد عند التسجيل",
    whenOffEn: "Solo plans hidden at sign-up; existing solos keep working",
    whenOffAr: "تُخفى باقات المنفرد عند التسجيل؛ يواصل الحاليون عملهم",
  }),
  nurse({
    key: "nurse.care_plans",
    scopes: GMO,
    class: "Launch-locked",
    dependsOn: [],
    launchLocked: true,
    gate: "GKN1",
    descriptionEn: "Nursing care plans that generate recurring home visits",
    descriptionAr: "خطط الرعاية التمريضية التي تولّد زيارات منزلية متكررة",
    whenOffEn: "Single visits only; active plans complete",
    whenOffAr: "زيارات مفردة فقط؛ تُستكمل الخطط النشطة",
  }),
  nurse({
    key: "nurse.mar",
    scopes: GMO,
    class: "Launch-locked",
    dependsOn: [],
    launchLocked: true,
    gate: "GKN1",
    descriptionEn: "Medication administration record against a doctor's order",
    descriptionAr: "سجل إعطاء الأدوية بناءً على أمر الطبيب",
    whenOffEn: "Medication recorded as free text in the visit record",
    whenOffAr: "تُسجَّل الأدوية كنص حر في سجل الزيارة",
  }),
  nurse({
    key: "nurse.replacement_suggestions",
    scopes: GM,
    class: "Launch-locked",
    dependsOn: ["nurse.edition"],
    launchLocked: true,
    gate: "V5.1 workforce: clinical safety review of eligibility rules + nursing coordinator pilot (NEEDS_HUMAN)",
    descriptionEn: "Ranked, credential-checked replacement suggestions for an uncovered home visit (proposal only, never auto-assigns)",
    descriptionAr: "اقتراحات بدلاء مرتبة ومفحوصة الاعتماد لزيارة منزلية غير مغطاة (اقتراح فقط ولا تعيين تلقائي)",
    whenOffEn: "Replacement suggestions endpoint answers 403; assignment unchanged",
    whenOffAr: "تُرجع نقطة اقتراحات البدلاء 403؛ التعيين دون تغيير",
  }),
  nurse({
    key: "nurse.payroll_draft",
    scopes: GM,
    class: "Launch-locked",
    dependsOn: ["nurse.edition"],
    launchLocked: true,
    gate: "V5.1 workforce: employer/accountant review; draft only, never pays or files payroll tax (NEEDS_HUMAN)",
    descriptionEn: "Payroll DRAFT report from completed shifts and finished visits (never pays, never files payroll tax)",
    descriptionAr: "مسودة تقرير الرواتب من الورديات المكتملة والزيارات المنتهية (لا تصرف ولا تقدّم ضرائب رواتب)",
    whenOffEn: "Payroll draft report answers 403; attendance and visits unchanged",
    whenOffAr: "يُرجع تقرير مسودة الرواتب 403؛ الحضور والزيارات دون تغيير",
  }),
  nurse({
    key: "nurse.private_duty_shifts",
    scopes: GMO,
    class: "Module",
    dependsOn: ["nurse.edition"],
    descriptionEn: "Private-duty shift booking (8, 12 and 24 hours)",
    descriptionAr: "حجز ورديات الرعاية الخاصة (8 و12 و24 ساعة)",
    whenOffEn: "Shift booking hidden",
    whenOffAr: "يُخفى حجز الورديات",
  }),
  nurse({
    key: "nurse.family_updates",
    scopes: GMO,
    class: "Integration",
    dependsOn: ["whatsapp_reminders"],
    descriptionEn: "Post-visit family updates by WhatsApp template (no clinical content in the message)",
    descriptionAr: "تحديثات الأسرة بعد الزيارة عبر قالب واتساب (دون محتوى سريري في الرسالة)",
    whenOffEn: "No family messages",
    whenOffAr: "لا رسائل للأسرة",
  }),
  nurse({
    key: "nurse.individual_kiorly_listing",
    scopes: GM,
    class: "Launch-locked",
    dependsOn: ["kiorly.home_visits"],
    launchLocked: true,
    gate: "GKN2",
    descriptionEn: "Listing of solo nurses on the Kiorly marketplace",
    descriptionAr: "إدراج الممرضين المنفردين على سوق كيورلي",
    whenOffEn: "Solo nurses not listed on Kiorly",
    whenOffAr: "لا يُدرج الممرضون المنفردون على كيورلي",
  }),  dental({
    key: "dental.enabled",
    scopes: GMO,
    class: "Launch-locked",
    dependsOn: [],
    descriptionEn: "Kiorly Dental engine (odontogram, periodontal chart, treatment plans, dental records)",
    descriptionAr: "محرك كيوريلي لطب الأسنان (مخطط الأسنان وفحص اللثة وخطط العلاج والسجلات السنية)",
    whenOffEn: "Dental engine hidden for new use; existing dental records, charts, plans and invoices stay readable and exportable",
    whenOffAr: "يُخفى محرك الأسنان للاستخدام الجديد؛ تبقى السجلات والمخططات والخطط والفواتير السنية القائمة قابلة للقراءة والتصدير",
  }),
  dental({
    key: "dental.marketplace",
    scopes: GM,
    class: "Launch-locked",
    dependsOn: ["kiorly.marketplace", "dental.enabled"],
    gate: "GDN2",
    descriptionEn: "Dental services on the clinic's single Kiorly listing",
    descriptionAr: "الخدمات السنية على قائمة العيادة الواحدة في كيورلي",
    whenOffEn: "Dental services not shown on the Kiorly listing; booked dental appointments honoured",
    whenOffAr: "لا تظهر الخدمات السنية في قائمة كيورلي؛ تُحترم المواعيد السنية المحجوزة",
  }),
  dental({
    key: "dental.imaging",
    scopes: GMO,
    class: "Launch-locked",
    dependsOn: ["dental.enabled"],
    descriptionEn: "Dental imaging requests through the Radiology referral contracts",
    descriptionAr: "طلبات التصوير السني عبر عقود الإحالة الإشعاعية",
    whenOffEn: "New dental imaging requests hidden; existing requests and reports stay readable",
    whenOffAr: "تُخفى طلبات التصوير السني الجديدة؛ تبقى الطلبات والتقارير القائمة قابلة للقراءة",
  }),
  dental({
    key: "dental.lab_work_orders",
    scopes: GMO,
    class: "Module",
    launchLocked: false,
    gate: null,
    dependsOn: ["dental.enabled"],
    descriptionEn: "Dental lab work orders to external vendors (crowns, dentures, aligners)",
    descriptionAr: "أوامر عمل معمل الأسنان إلى موردين خارجيين (تيجان وأطقم ومقوّمات)",
    whenOffEn: "New dental lab work orders cannot be created; existing work orders stay readable and finish their lifecycle",
    whenOffAr: "لا يمكن إنشاء أوامر عمل جديدة لمعمل الأسنان؛ تبقى الأوامر القائمة قابلة للقراءة وتُكمل دورتها",
  }),
  dental({
    key: "dental.staff_app",
    scopes: GMO,
    class: "Module",
    launchLocked: false,
    gate: null,
    dependsOn: ["dental.enabled"],
    descriptionEn: "Dental screens in the Kiorly staff app",
    descriptionAr: "شاشات الأسنان في تطبيق كيوريلي للعاملين",
    whenOffEn: "Dental screens hidden in the staff app; records stay readable on the web",
    whenOffAr: "تُخفى شاشات الأسنان في تطبيق العاملين؛ تبقى السجلات قابلة للقراءة على الويب",
  }),
  dental({
    key: "dental.ai",
    scopes: GMO,
    class: "Launch-locked",
    dependsOn: ["dental.enabled", "ai_assistant"],
    descriptionEn: "AI suggestions in the dental workflow",
    descriptionAr: "اقتراحات الذكاء الاصطناعي في سير عمل الأسنان",
    whenOffEn: "Dental AI suggestions hidden; signed dental records unaffected",
    whenOffAr: "تُخفى اقتراحات الذكاء الاصطناعي للأسنان؛ لا تتأثر السجلات السنية الموقّعة",
  }),
  // ---- contracts catalogue parity (Kiorly Dental owns and enforces these; mirrored here with the catalogue defaults) ----
  dental({ key: "dental.messaging", scopes: GMO, class: "Launch-locked", dependsOn: ["dental.enabled"], launchLocked: true, gate: "Messaging provider go-live: provider account, approved templates and sender registration (NEEDS_HUMAN, KX-24)", descriptionEn: "Appointment and recall messages to patients who agreed (Kiorly Dental)", descriptionAr: "رسائل المواعيد والتذكير للمرضى الموافقين (كيورلي لطب الأسنان)", whenOffEn: "Appointment and recall reminders are queued and logged, never sent; the front desk calls instead", whenOffAr: "تُسجَّل التذكيرات ولا تُرسل؛ تتصل الاستقبال بالمرضى بدلًا من ذلك" }),
  dental({ key: "dental.erx_handoff", scopes: GMO, class: "Launch-locked", dependsOn: ["dental.enabled"], launchLocked: true, gate: "GDN1 plus the Clinic eRx hand-off endpoint and the prescriber's legal framework confirmed by counsel (NEEDS_HUMAN)", descriptionEn: "Hand-off of dental prescription records to Kiorly Clinic eRx", descriptionAr: "تسليم سجلات وصفات الأسنان إلى الوصفة الإلكترونية في كيورلي كلينك", whenOffEn: "Prescription records stay in Kiorly Dental for printing; nothing is sent to Kiorly Clinic eRx", whenOffAr: "تبقى سجلات الوصفات في كيورلي لطب الأسنان للطباعة؛ لا يُرسل شيء إلى الوصفة الإلكترونية" }),
  dental({ key: "dental.patient_app", scopes: GMO, class: "Launch-locked", dependsOn: ["dental.enabled"], launchLocked: true, gate: "Counsel sign-off on sharing dental records with the patient app (NEEDS_HUMAN)", descriptionEn: "Dental care views in the Kiorly marketplace patient app", descriptionAr: "عرض رعاية الأسنان في تطبيق المريض من كيورلي", whenOffEn: "The dental care type, plan and visit views in the Kiorly marketplace patient app are hidden; the clinic's own records are unaffected", whenOffAr: "تُخفى عروض رعاية الأسنان في تطبيق المريض؛ لا تتأثر سجلات العيادة" }),
  dental({ key: "dental.comms_via_hub", scopes: GMO, class: "Launch-locked", dependsOn: ["kiorly.comms_ingress", "dental.enabled"], launchLocked: true, gate: "ADR-101 cut-over: shadow-mode parity report for the product, provider go-live of the routed channels in the hub, founder approval (NEEDS_HUMAN)", descriptionEn: "Dental messages sent through the Kiorly messaging hub", descriptionAr: "إرسال رسائل الأسنان عبر مركز الرسائل في كيورلي", whenOffEn: "Dental reminders use the existing Notifier port (simulated unless dental.messaging is on)", whenOffAr: "تستخدم تذكيرات الأسنان وسيلة الإرسال الحالية (محاكاة ما لم تُفعَّل الرسائل)" }),
  dental({ key: "dental.kiorly_pay", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Founder enables per organisation once kiorly-marketplace serves the product API (KX_PAY_ORCHESTRATION), the control plane has an ACTIVE STANDALONE merchant for the practice, the Dental product key and callback secret are set as secret references, and a sandbox run is on file (NEEDS_HUMAN)", descriptionEn: "Online invoice payments through Kiorly Pay (Kiorly Dental)", descriptionAr: "دفع الفواتير عبر الإنترنت من خلال كيورلي باي (كيورلي لطب الأسنان)", whenOffEn: "No new online invoice payment is started for the practice (FEATURE_DISABLED); payments already made through Kiorly Pay stay serviceable: their signed callbacks are applied and their refunds go through Kiorly Pay", whenOffAr: "لا يبدأ دفع إلكتروني جديد؛ تبقى المدفوعات السابقة قابلة للخدمة واستردادها عبر كيورلي باي" }),
  dental({ key: "dental.online_booking", scopes: GMO, class: "Module", dependsOn: [], launchLocked: false, gate: null, descriptionEn: "Online self-booking of dental visits with a held slot", descriptionAr: "الحجز الذاتي عبر الإنترنت لزيارات الأسنان مع حجز مؤقت للموعد", whenOffEn: "Bookings by staff only; booked visits are honoured", whenOffAr: "الحجز بواسطة الموظفين فقط؛ تُحترم الزيارات المحجوزة" }),
  dental({ key: "dental.waitlist", scopes: GMO, class: "Module", dependsOn: [], launchLocked: false, gate: null, descriptionEn: "Dental waitlist and freed-slot offers", descriptionAr: "قائمة انتظار الأسنان وعروض المواعيد المتاحة", whenOffEn: "No waitlist; existing entries are kept, no offers are sent", whenOffAr: "لا قائمة انتظار؛ تُحفظ القيود الحالية ولا تُرسل عروض" }),
  dental({ key: "dental.digital_forms", scopes: GMO, class: "Module", dependsOn: [], launchLocked: false, gate: null, descriptionEn: "Digital intake and consent forms for dentistry", descriptionAr: "نماذج الاستقبال والموافقة الرقمية لطب الأسنان", whenOffEn: "Paper or in-app staff entry only; submitted forms stay readable", whenOffAr: "إدخال ورقي أو بواسطة الموظفين فقط؛ تبقى النماذج المرسلة قابلة للقراءة" }),
  dental({ key: "dental.instalments", scopes: GMO, class: "Module", dependsOn: [], launchLocked: false, gate: null, descriptionEn: "Instalment plans recorded against dental invoices (no money moves)", descriptionAr: "خطط تقسيط مسجلة على فواتير الأسنان (دون تحريك أموال)", whenOffEn: "Single payments only; existing plans stay readable", whenOffAr: "دفعات مفردة فقط؛ تبقى الخطط الحالية قابلة للقراءة" }),
  dental({ key: "dental.insurance_claims", scopes: GMO, class: "Module", dependsOn: [], launchLocked: false, gate: null, descriptionEn: "Dental insurance eligibility, pre-authorisation and claims (manual or mock payers)", descriptionAr: "التحقق من تأمين الأسنان والموافقة المسبقة والمطالبات (جهات دفع يدوية أو تجريبية)", whenOffEn: "Self-pay only; recorded claims stay readable", whenOffAr: "الدفع الذاتي فقط؛ تبقى المطالبات المسجلة قابلة للقراءة" }),
  dental({ key: "dental.followup_reminders", scopes: GMO, class: "Module", dependsOn: [], launchLocked: false, gate: null, descriptionEn: "Recall and follow-up reminders for dental patients", descriptionAr: "تذكيرات المتابعة والاستدعاء لمرضى الأسنان", whenOffEn: "No recall reminders; recall dates stay recorded", whenOffAr: "لا تذكيرات؛ تبقى مواعيد الاستدعاء مسجلة" }),
  dental({ key: "dental.feedback", scopes: GMO, class: "Module", dependsOn: [], launchLocked: false, gate: null, descriptionEn: "Post-visit patient feedback (Kiorly Dental)", descriptionAr: "تقييم المريض بعد الزيارة (كيورلي لطب الأسنان)", whenOffEn: "No feedback requests; received feedback stays readable", whenOffAr: "لا طلبات تقييم؛ يبقى التقييم المستلم قابلًا للقراءة" }),
  dental({ key: "dental.analytics", scopes: GMO, class: "Module", dependsOn: [], launchLocked: false, gate: null, descriptionEn: "Operational dashboards for the dental practice", descriptionAr: "لوحات تشغيلية لعيادة الأسنان", whenOffEn: "No dashboards; reports and exports still work", whenOffAr: "لا لوحات؛ تعمل التقارير والتصدير كالمعتاد" }),
  dental({ key: "dental.inventory", scopes: GMO, class: "Module", dependsOn: [], launchLocked: false, gate: null, descriptionEn: "Dental consumables inventory with lots and expiry", descriptionAr: "مخزون مستهلكات الأسنان مع الدفعات وتواريخ الانتهاء", whenOffEn: "No stock tracking; recorded stock stays readable", whenOffAr: "لا تتبع للمخزون؛ يبقى المخزون المسجل قابلًا للقراءة" }),
  dental({ key: "dental.equipment", scopes: GMO, class: "Module", dependsOn: [], launchLocked: false, gate: null, descriptionEn: "Dental equipment register, maintenance and downtime", descriptionAr: "سجل معدات الأسنان وصيانتها وفترات توقفها", whenOffEn: "No equipment register; recorded items stay readable", whenOffAr: "لا سجل للمعدات؛ تبقى العناصر المسجلة قابلة للقراءة" }),
  dental({ key: "dental.credential_alerts", scopes: GMO, class: "Module", dependsOn: [], launchLocked: false, gate: null, descriptionEn: "Licence and credential expiry alerts (Kiorly Dental)", descriptionAr: "تنبيهات انتهاء التراخيص والاعتمادات (كيورلي لطب الأسنان)", whenOffEn: "No expiry alerts; the safety block still applies", whenOffAr: "لا تنبيهات انتهاء؛ يبقى الحظر الوقائي مطبقًا" }),
  dental({ key: "dental.telehealth", scopes: GMO, class: "Module", dependsOn: [], launchLocked: false, gate: null, descriptionEn: "Dental video visits through the existing telehealth", descriptionAr: "زيارات الأسنان بالفيديو عبر الرعاية عن بُعد الحالية", whenOffEn: "In-person visits only", whenOffAr: "زيارات حضورية فقط" }),
  dental({ key: "dental.vertical_events", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "VE-WC: the wc-e2e suite proves the Kiorly marketplace consumers of the six vertical events (contracts 1.59.0) end to end, plus founder approval", descriptionEn: "Send the vertical events of Kiorly Dental to Kiorly", descriptionAr: "إرسال أحداث القطاع من كيورلي لطب الأسنان إلى سوق كيورلي", whenOffEn: "The product records its vertical facts as today and emits none of the six vertical events to Kiorly", whenOffAr: "تُسجَّل الوقائع كما اليوم ولا يُرسل أي حدث إلى سوق كيورلي" }),
  dental({ key: "dental.data_requests", scopes: GMO, class: "Module", dependsOn: [], launchLocked: false, gate: null, descriptionEn: "Patient data access and export requests (Kiorly Dental)", descriptionAr: "طلبات المريض للاطلاع على بياناته وتصديرها (كيورلي لطب الأسنان)", whenOffEn: "Requests are handled by staff offline", whenOffAr: "يتعامل الموظفون مع الطلبات خارج النظام" }),
  dental({ key: "dental.referrer_portal", scopes: GMO, class: "Module", dependsOn: [], launchLocked: false, gate: null, descriptionEn: "Referring-provider portal with status and results", descriptionAr: "بوابة مقدمي الإحالة مع الحالة والنتائج", whenOffEn: "Referrers are updated by staff", whenOffAr: "يحدّث الموظفون جهات الإحالة" }),
  dental({ key: "dental.dictation", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Clinical-use and provider decision for dictation (always OFF: clinical AI) (AI-CLINICAL)", descriptionEn: "Speech dictation in the dental notes (clinical AI, always off)", descriptionAr: "الإملاء الصوتي في ملاحظات الأسنان (ذكاء اصطناعي سريري، متوقف دائمًا)", whenOffEn: "Typing only", whenOffAr: "الكتابة فقط" }),
  dental({ key: "dental.self_checkin", scopes: GMO, class: "Module", dependsOn: [], launchLocked: false, gate: null, descriptionEn: "Patient self check-in (QR or kiosk) for dental visits", descriptionAr: "تسجيل وصول المريض بنفسه (رمز QR أو جهاز خدمة ذاتية) لزيارات الأسنان", whenOffEn: "Front-desk check-in only", whenOffAr: "تسجيل الوصول عبر الاستقبال فقط" }),
  dental({ key: "dental.provider_splits", scopes: GMO, class: "Module", dependsOn: [], launchLocked: false, gate: null, descriptionEn: "Production per provider and provider split reports", descriptionAr: "الإنتاج لكل مقدم خدمة وتقارير توزيع الحصص", whenOffEn: "No split reports", whenOffAr: "لا تقارير توزيع" }),
  dental({ key: "dental.rx_templates", scopes: GMO, class: "Module", dependsOn: [], launchLocked: false, gate: null, descriptionEn: "Dental prescription templates", descriptionAr: "قوالب وصفات الأسنان", whenOffEn: "Free-text prescriptions only", whenOffAr: "وصفات بنص حر فقط" }),
  // ---- contracts 1.71.0: founder-approved Clinic modifications (CM list, 4 Dec 2026), launch-locked so they are OFF until enabled per organisation ----
  clinic({ key: "clinic.branch_hours_v2", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Founder-approved Clinic modification (CM list, 4 Dec 2026): OFF until enabled per organisation through a Kiorly snapshot with the gate recorded", descriptionEn: "Per-weekday branch hours and a holiday/closure calendar (CM03)", descriptionAr: "ساعات عمل لكل فرع حسب اليوم وتقويم للعطلات والإغلاق (CM03)", whenOffEn: "Opening and closing time for the whole week, as today", whenOffAr: "وقت فتح وإغلاق واحد لكل الأسبوع كما هو اليوم" }),
  clinic({ key: "clinic.patient_profile_v2", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Founder-approved Clinic modification (CM list, 4 Dec 2026): OFF until enabled per organisation through a Kiorly snapshot with the gate recorded", descriptionEn: "Optional patient address, emergency contact, preferred language and channel, insurance memberships (CM04)", descriptionAr: "عنوان المريض وجهة اتصال للطوارئ واللغة والقناة المفضلة وعضويات التأمين، اختيارية (CM04)", whenOffEn: "Patient record fields as today", whenOffAr: "حقول سجل المريض كما هي اليوم" }),
  clinic({ key: "clinic.insurance_v2", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Founder-approved Clinic modification (CM list, 4 Dec 2026): OFF until enabled per organisation through a Kiorly snapshot with the gate recorded", descriptionEn: "Insurance on the shared insurance core: plans, coded denials and a denial queue (CM06)", descriptionAr: "التأمين على النواة المشتركة: الخطط وأسباب الرفض المرمّزة وقائمة متابعة الرفض (CM06)", whenOffEn: "The existing payer and claims workspace only", whenOffAr: "مساحة جهات الدفع والمطالبات الحالية فقط" }),
  clinic({ key: "clinic.invoice_lifecycle", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Founder-approved Clinic modification (CM list, 4 Dec 2026): OFF until enabled per organisation through a Kiorly snapshot with the gate recorded", descriptionEn: "Invoice status and balance due, patient statement, void through a credit note (CM07)", descriptionAr: "حالة الفاتورة والرصيد المستحق وكشف حساب المريض والإلغاء عبر إشعار دائن (CM07)", whenOffEn: "Invoices as today (receipt-like, no status)", whenOffAr: "الفواتير كما هي اليوم (إيصال بلا حالة)" }),
  clinic({ key: "clinic.accountant_export", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Founder-approved Clinic modification (CM list, 4 Dec 2026): OFF until enabled per organisation through a Kiorly snapshot with the gate recorded", descriptionEn: "Accountant ledger export (invoices, credit notes, payments, VAT lines); no submission to any authority (CM10)", descriptionAr: "تصدير دفتر للمحاسب (الفواتير والإشعارات الدائنة والمدفوعات وبنود الضريبة)؛ دون أي تقديم لأي جهة (CM10)", whenOffEn: "Existing reports and exports only", whenOffAr: "التقارير والتصدير الحالية فقط" }),
  clinic({ key: "clinic.ops_depth_v4", scopes: GMO, class: "Module", dependsOn: [], launchLocked: false, gate: null, descriptionEn: "Finance daily close with export reconciliation guard, worklist and exceptions inbox APIs (V4/V6 ops depth)", descriptionAr: "إقفال يوم المالية مع مطابقة التصدير وقوائم العمل وصندوق الاستثناءات (عمق العمليات V4/V6)", whenOffEn: "Daily close writes answer 403 FEATURE_DISABLED; preview status stays readable", whenOffAr: "عمليات إقفال اليوم ترد 403؛ تبقى المعاينة والحالة قابلة للقراءة" }),
  clinic({ key: "clinic.enterprise_mpi", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Enterprise MPI lineage and controlled unmerge; OFF until enabled per org", descriptionEn: "Enterprise MPI merge lineage and demographics-only unmerge", descriptionAr: "فهرسة دمج المرضى المؤسسي وإلغاء الدمج للبيانات الديموغرافية فقط", whenOffEn: "Review queue readable; unmerge answers 403", whenOffAr: "قائمة المراجعة للقراءة؛ إلغاء الدمج يرد 403" }),
  clinic({ key: "clinic.enterprise_interop", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Enterprise interop synthetic adapters; not partner-certified", descriptionEn: "Enterprise interoperability previews and export manifest scaffolding", descriptionAr: "معاينات التشغيل البيني المؤسسي", whenOffEn: "Maturity catalog readable; previews answer 403", whenOffAr: "كتالوج النضج للقراءة؛ المعاينات ترد 403" }),
  clinic({ key: "clinic.credential_expiry_v2", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Founder-approved Clinic modification: OFF until the founder enables it per organisation through a Kiorly snapshot with the gate recorded", descriptionEn: "Licence-expiry notices at 60/30/7 days to the clinician and branch managers, and a warning before signing (CM08, warn only)", descriptionAr: "تنبيهات انتهاء الترخيص قبل ٦٠/٣٠/٧ أيام للطبيب ومديري الفروع وتحذير قبل التوقيع (تحذير فقط)", whenOffEn: "Licence-expiry notices work exactly as today", whenOffAr: "تنبيهات انتهاء الترخيص كما هي اليوم" }),
  clinic({ key: "clinic.data_retention_v2", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Founder-approved Clinic modification: OFF until the founder enables it per organisation through a Kiorly snapshot with the gate recorded", descriptionEn: "Retention per market and record type, legal holds and erasure plans; disposal stays disabled (CM09)", descriptionAr: "الاحتفاظ بالسجلات حسب السوق ونوع السجل والحجز القانوني وخطط المحو؛ الإتلاف معطل (CM09)", whenOffEn: "Records are kept and purged exactly as today", whenOffAr: "تُحفظ السجلات وتُحذف كما هي اليوم" }),
  clinic({ key: "clinic.workflow_automation", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Founder-approved V5.1 workflow runtime: OFF until enabled per organisation through a Kiorly snapshot with the gate recorded; creates internal front-desk tasks only after approval by a different person", descriptionEn: "V5.1 workflow automation: approved internal front-desk follow-up tasks", descriptionAr: "أتمتة سير العمل V5.1: مهام متابعة داخلية لمكتب الاستقبال بعد الموافقة", whenOffEn: "Automation writes answer 403 FEATURE_DISABLED; status and history stay readable", whenOffAr: "تعيد عمليات الكتابة 403؛ تبقى الحالة والسجل قابلين للقراءة" }),
  clinic({ key: "clinic.enterprise_org", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Enterprise organisation hierarchy, versioned policies, and deterministic approval hooks; OFF until enabled per organisation (Enterprise plan entitlement required)", descriptionEn: "Enterprise org hierarchy, policies with effective dates, discount/refund/PO approval hooks", descriptionAr: "التسلسل الهرمي المؤسسي والسياسات ذات تواريخ السريان وموافقات الخصم والاسترداد وأمر الشراء", whenOffEn: "Structure and policy writes answer 403; legacy Tenant→Clinic tree unchanged", whenOffAr: "عمليات الكتابة للهيكل والسياسة ترد 403؛ يبقى شجر Tenant→Clinic كما هو" }),
  clinic({ key: "clinic.passport_portal_v1", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Founder: PASSPORT_SCALE_01 front door (branded portal draft, check-in codes, patient inbox, activation invitations); OFF until enabled per organisation through the super-admin gate with MFA step-up", descriptionEn: "Branded provider portal draft, facility and personal check-in codes, patient inbox rules and optional activation invitations", descriptionAr: "مسودة بوابة المنشأة، رموز تسجيل الحضور للفرع وللمريض، قواعد صندوق المريض ودعوات التفعيل الاختيارية", whenOffEn: "Passport front door actions answer 403 FEATURE_DISABLED; the public portal route answers 404", whenOffAr: "إجراءات بوابة الجواز ترد 403 FEATURE_DISABLED ومسار البوابة العام يرد 404" }),
  clinic({ key: "clinic.passport_signin_v1", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Founder: CLINIC-PASSPORT-SIGNIN (Clinic phone sign-in and the physician second factor through Passport, no second verifier in Clinic); OFF until enabled per organisation through the super-admin gate with MFA step-up", descriptionEn: "Clinic phone-code sign-in is replaced by Passport, and the second factor of a Passport sign-in is read from the Passport token instead of a code checked in Clinic", descriptionAr: "يُستبدل دخول العيادة بالرمز الهاتفي بدخول Passport، ويُقرأ العامل الثاني لدخول Passport من رمز Passport بدلاً من رمز تتحقق منه العيادة", whenOffEn: "Clinic phone-code sign-in and the Clinic-held second factor work exactly as today", whenOffAr: "يعمل دخول العيادة بالرمز الهاتفي والعامل الثاني لدى العيادة كما هو اليوم" }),
  clinic({ key: "clinic.passport_identity_v1", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Founder: PASSPORT_SCALE_01 identity (claim of an existing profile, two-person review, dispute/freeze/unlink, account recovery); OFF until enabled per organisation through the super-admin gate with MFA step-up", descriptionEn: "Claim of an existing local profile with neutral responses and masked confirmation, restricted review, dispute, freeze and unlink with downstream revocation, and account recovery with a cooling period", descriptionAr: "المطالبة بملف محلي قائم باستجابات محايدة وتأكيد مقنّع، ومراجعة مقيّدة، والنزاع والتجميد وفك الربط مع سحب الوصول، واستعادة الحساب بفترة تهدئة", whenOffEn: "Passport identity actions answer 403 FEATURE_DISABLED", whenOffAr: "إجراءات هوية الجواز ترد 403 FEATURE_DISABLED" }),
  clinic({ key: "clinic.passport_consent_v1", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Founder: PASSPORT_SCALE_01 family workspace, Health Vault, portability export, consent center and QR sharing; OFF until enabled per organisation through the super-admin gate with MFA step-up", descriptionEn: "Family workspace with explicit context switch and delegation expiry, Health Vault with quarantine and correction requests, encrypted portability export, consent requests with approve-selected durations, opaque QR sharing challenges, access history and revocation", descriptionAr: "مساحة العائلة مع تبديل السياق الصريح وانتهاء التفويض، والخزنة الصحية مع الحجر وطلبات التصحيح، وتصدير البيانات المشفر، وطلبات الموافقة بمدد تختارها، ورموز المشاركة المعتمة، وسجل الوصول والسحب", whenOffEn: "Family, vault, export and consent-center actions answer 403 FEATURE_DISABLED", whenOffAr: "إجراءات العائلة والخزنة والتصدير ومركز الموافقات ترد 403 FEATURE_DISABLED" }),
  clinic({ key: "clinic.passport_v2_g2", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Founder: PASSPORT V2 g2 (guest conversion claims with enumeration and double-claim protection, registration timing P50/P90); OFF until enabled per organisation through the super-admin gate with MFA step-up", descriptionEn: "Guest conversion claim records with compare-and-set ownership and neutral answers, and registration timing samples with P50/P90 reports", descriptionAr: "سجلات مطالبة تحويل الضيف بملكية ذرية وردود محايدة، وعينات زمن التسجيل مع تقارير P50/P90", whenOffEn: "Passport V2 g2 actions answer 403 FEATURE_DISABLED", whenOffAr: "إجراءات Passport V2 g2 ترد 403 FEATURE_DISABLED" }),
  clinic({ key: "clinic.passport_v2_commerce_v1", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Founder: PASSPORT_V2 universal receipts, QR policy registry, Vault cards and packages/entitlements ledger; OFF until enabled per organisation through the super-admin gate with MFA step-up", descriptionEn: "Universal receipts (A4, thermal 58/80 mm, PDF, claim QR, refunds), QR policy registry with crawler-safe redemption, Vault cards, and a package and entitlements unit ledger kept apart from cash", descriptionAr: "إيصالات موحدة (A4 وطابعة حرارية 58/80 وPDF ورمز مطالبة واسترداد)، وسجل سياسات رموز QR مع استرداد آمن من معاينات الروابط، وبطاقات الخزنة، وسجل وحدات الباقات والاستحقاقات منفصل عن النقد", whenOffEn: "Passport V2 receipt, QR, card and package actions answer 403 FEATURE_DISABLED; public QR preview answers the neutral not-available response", whenOffAr: "إجراءات الإيصالات والرموز والبطاقات والباقات ترد 403 FEATURE_DISABLED ومعاينة الرمز العامة ترد بالرد المحايد" }),
  clinic({ key: "clinic.patient_crm_v1", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Patient CRM lifecycle segments (counts only); OFF until enabled per organisation (Enterprise plan entitlement required)", descriptionEn: "Privacy-safe patient lifecycle and acquisition-channel segment counts for CRM planning", descriptionAr: "أعداد شرائح دورة حياة المريض وقناة الاكتساب لتخطيط إدارة العلاقات، دون بيانات سريرية", whenOffEn: "Segment summary answers 403 FEATURE_DISABLED", whenOffAr: "ملخص الشرائح يرد 403 FEATURE_DISABLED" }),
  clinic({ key: "clinic.prearrival_checkin", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Founder-approved CM11 (7 Dec 2026): OFF until enabled per organisation through a Kiorly snapshot with the gate recorded", descriptionEn: "Pre-arrival e-check-in link with the reminder: confirm details, consent, forms due, and on my way (CM11)", descriptionAr: "رابط تسجيل الوصول قبل الحضور مع التذكير: تأكيد البيانات والموافقة والنماذج و«في الطريق» (CM11)", whenOffEn: "Reminders stay as today; there is no e-check-in link", whenOffAr: "التذكيرات كما هي اليوم؛ لا يوجد رابط لتسجيل الوصول قبل الحضور" }),
  clinic({ key: "clinic.continuity_events", scopes: GM, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Clinical operations confirm the result review protocol and recall wording; counsel (NEEDS_HUMAN)", descriptionEn: "Tell the Kiorly continuity queue when a released result is reviewed and when a clinician sets a follow-up recall (Depth Master 06.07, 06.08)", descriptionAr: "إبلاغ قائمة المتابعة في كيورلي عند مراجعة نتيجة صادرة وعند تحديد الطبيب لموعد متابعة", whenOffEn: "No ResultReviewed or RecallInstructionIssued event is sent", whenOffAr: "لا يتم إرسال أي حدث لمراجعة النتيجة أو لتعليمات الاستدعاء" }),
  clinic({ key: "clinic.rx_clarification", scopes: GM, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Clinical governance approves the pharmacy clarification flow (NEEDS_HUMAN)", descriptionEn: "Show pharmacy clarification requests on a prescription and let the prescriber answer with a closed outcome (Depth Master 06.06)", descriptionAr: "عرض طلبات توضيح الصيدلية على الوصفة وإتاحة رد الطبيب بنتيجة محددة", whenOffEn: "Clarification requests are neither shown nor answered; the prescription is unchanged", whenOffAr: "لا تُعرض طلبات التوضيح ولا يمكن الرد عليها؛ تبقى الوصفة كما هي" }),
  clinic({ key: "clinic.queue_display_v2", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Founder-approved CM12 (7 Dec 2026): OFF until enabled per organisation through a Kiorly snapshot with the gate recorded", descriptionEn: "Waiting-room display by clinician and room: ticket numbers and estimated wait only, no patient names (CM12)", descriptionAr: "شاشة غرفة الانتظار حسب الطبيب والغرفة: أرقام التذاكر ووقت الانتظار التقديري فقط، دون أسماء المرضى (CM12)", whenOffEn: "The waiting-room screen shows the last called ticket and the queue count, as today", whenOffAr: "شاشة غرفة الانتظار تعرض آخر تذكرة نُوديت وعدد المنتظرين كما اليوم" }),
  clinic({ key: "clinic.agency_requests", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Counsel sign-off on provider requests from medical travel agencies, plus founder approval, recorded per organisation through a Kiorly snapshot", descriptionEn: "Consultation and nursing visit requests from medical travel agencies, shown only after the patient agrees in Kiorly", descriptionAr: "طلبات الاستشارة وزيارات التمريض من وكالات السفر العلاجي، ولا تظهر إلا بعد موافقة المريض في كيورلي", whenOffEn: "There is no agency requests screen and its routes are refused", whenOffAr: "لا توجد شاشة لطلبات الوكالات ومساراتها مرفوضة" }),
  clinic({ key: "clinic.onboarding_provider_policy", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Founder: the provider-policy strip and document reading change an existing Clinic screen (rule 16); OFF until approved, and the document reading stays a FIXTURE that never verifies", descriptionEn: "Provider-policy strip on the ON-04 onboarding checklist and document reading (fixture) (OB-22)", descriptionAr: "شريط سياسة مقدم الخدمة في قائمة الإعداد وقراءة المستندات (تجريبية) (OB-22)", whenOffEn: "The onboarding checklist shows no provider-policy strip; document reading answers 403", whenOffAr: "قائمة الإعداد بدون شريط السياسة؛ قراءة المستندات ترد 403" }),
  clinic({ key: "clinic.onboarding_engine", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Founder: wave 3 onboarding changes existing Clinic and Nurse flows; OFF until enabled per organisation through a Kiorly snapshot with the gate recorded (contracts 1.74.0)", descriptionEn: "Onboarding state and gates in the shared engine workflow; a lapsed licence restricts only prescribing and listing for that clinician; invited clinicians need their licence before clinical privileges (wave 3)", descriptionAr: "حالة الإعداد وبواباته في محرك سير العمل المشترك؛ الترخيص المنتهي يقيّد الوصف والإدراج لذلك الطبيب فقط؛ الأطباء المدعوون يحتاجون الترخيص قبل الصلاحيات السريرية", whenOffEn: "Onboarding, verification and staff invites work exactly as today", whenOffAr: "الإعداد والتوثيق ودعوات الموظفين كما هي اليوم" }),
  clinic({ key: "clinic.credential_events", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Founder: wave 3 onboarding changes existing Clinic and Nurse flows; OFF until enabled per organisation through a Kiorly snapshot with the gate recorded (contracts 1.74.0)", descriptionEn: "Clinician credential changes are sent to Kiorly as ProviderCredentialStatusChanged events (OB-24)", descriptionAr: "تُرسل تغييرات اعتماد الأطباء إلى كيورلي كأحداث (OB-24)", whenOffEn: "No credential events leave the Clinic", whenOffAr: "لا تخرج أحداث الاعتماد من العيادة" }),
  clinic({ key: "clinic.org_import_receiver", scopes: GMO, class: "Launch-locked", dependsOn: [], launchLocked: true, gate: "Founder: wave 3 onboarding changes existing Clinic and Nurse flows; OFF until enabled per organisation through a Kiorly snapshot with the gate recorded (contracts 1.74.0)", descriptionEn: "Receiver for the platform organisation import (signed batches, import tags, MRN, dedupe) (OB-25)", descriptionAr: "مستقبل استيراد المنشأة من المنصة (OB-25)", whenOffEn: "The receiver answers 403; imports work as today", whenOffAr: "المستقبل يرد 403؛ الاستيراد كما هو اليوم" }),
  // ---- contracts 1.64.0: one launch-locked switch per product for emitting the six vertical events (contracts 1.59.0) to Kiorly ----
  clinic({
    key: "clinic.vertical_events",
    scopes: GMO,
    class: "Launch-locked",
    dependsOn: [],
    launchLocked: true,
    gate: "VE-WC: the wc-e2e suite proves the Kiorly consumers of the six vertical events (contracts 1.59.0) end to end, plus founder approval",
    descriptionEn: "Send the six vertical events (visits, plans, programmes, forms) of Nurse and physiotherapy organisations to Kiorly",
    descriptionAr: "إرسال أحداث القطاعات الستة (الزيارات والخطط والبرامج والنماذج) لمنشآت التمريض والعلاج الطبيعي إلى كيورلي",
    whenOffEn: "Nothing is sent to Kiorly; the Kiorly marketplace patient app reads through /vertical/v1 as before",
    whenOffAr: "لا يُرسل شيء إلى كيورلي؛ يقرأ تطبيق المريض في كيورلي عبر /vertical/v1 كما كان",
  }),
  // ---- contracts 1.56.0: world-class Nurse and Physio rows, org-scoped (never effective for general clinics) ----
  nurseOnly("nurse.online_booking", "Online self-booking of nurse visits with a held slot (deposits recorded, never charged)", "الحجز الذاتي عبر الإنترنت لزيارات التمريض مع حجز مؤقت للموعد (تُسجَّل العربون ولا تُخصم)", "Bookings by staff only; booked visits are honoured", "الحجز بواسطة الموظفين فقط؛ تُحترم الزيارات المحجوزة"),
  physioOnly("clinic.physio_online_booking", "Online self-booking of physiotherapy sessions with a held slot", "الحجز الذاتي عبر الإنترنت لجلسات العلاج الطبيعي مع حجز مؤقت للموعد", "Bookings by staff only; booked visits are honoured", "الحجز بواسطة الموظفين فقط؛ تُحترم الزيارات المحجوزة"),
  physioOnly("clinic.physio_waitlist", "Physiotherapy waitlist and freed-slot offers", "قائمة انتظار العلاج الطبيعي وعروض المواعيد المتاحة", "No waitlist; existing entries are kept, no offers are sent", "لا قائمة انتظار؛ تُحفظ القيود الحالية ولا تُرسل عروض"),
  nurseOnly("nurse.digital_forms", "Digital intake and consent forms for nursing", "نماذج الاستقبال والموافقة الرقمية للتمريض", "Paper or in-app staff entry only; submitted forms stay readable", "إدخال ورقي أو بواسطة الموظفين فقط؛ تبقى النماذج المرسلة قابلة للقراءة"),
  physioOnly("clinic.physio_digital_forms", "Digital intake and consent forms for physiotherapy", "نماذج الاستقبال والموافقة الرقمية للعلاج الطبيعي", "Paper or in-app staff entry only; submitted forms stay readable", "إدخال ورقي أو بواسطة الموظفين فقط؛ تبقى النماذج المرسلة قابلة للقراءة"),
  nurseOnly("nurse.instalments", "Instalment plans recorded against nursing invoices (no money moves)", "خطط تقسيط مسجلة على فواتير التمريض (دون تحريك أموال)", "Single payments only; existing plans stay readable", "دفعات مفردة فقط؛ تبقى الخطط الحالية قابلة للقراءة"),
  physioOnly("clinic.physio_instalments", "Instalment plans recorded against physiotherapy invoices (no money moves)", "خطط تقسيط مسجلة على فواتير العلاج الطبيعي (دون تحريك أموال)", "Single payments only; existing plans stay readable", "دفعات مفردة فقط؛ تبقى الخطط الحالية قابلة للقراءة"),
  physioOnly("clinic.physio_insurance", "Physiotherapy insurance: authorised sessions per episode, eligibility and claims (manual or mock payers)", "تأمين العلاج الطبيعي: الجلسات المعتمدة لكل حلقة علاجية والأهلية والمطالبات (جهات دفع يدوية أو تجريبية)", "Self-pay only; recorded claims stay readable", "دفع ذاتي فقط؛ تبقى المطالبات المسجلة قابلة للقراءة"),
  physioOnly("clinic.physio_followup_reminders", "Physiotherapy follow-up and recall reminders", "تذكيرات المتابعة والاستدعاء للعلاج الطبيعي", "No recall reminders; recall dates stay recorded", "لا تذكيرات استدعاء؛ تبقى تواريخ الاستدعاء مسجلة"),
  nurseOnly("nurse.feedback", "Post-visit patient feedback for nursing", "ملاحظات المريض بعد زيارة التمريض", "No feedback requests; received feedback stays readable", "لا طلبات ملاحظات؛ تبقى الملاحظات المستلمة قابلة للقراءة"),
  physioOnly("clinic.physio_feedback", "Post-visit patient feedback for physiotherapy", "ملاحظات المريض بعد جلسة العلاج الطبيعي", "No feedback requests; received feedback stays readable", "لا طلبات ملاحظات؛ تبقى الملاحظات المستلمة قابلة للقراءة"),
  nurseOnly("nurse.analytics", "Nursing operational dashboards (no patient data in aggregates)", "لوحات التشغيل للتمريض (دون بيانات المرضى في الإجماليات)", "No dashboards; reports and exports still work", "لا لوحات؛ تظل التقارير والتصدير تعمل"),
  physioOnly("clinic.physio_analytics", "Physiotherapy operational dashboards (no patient data in aggregates)", "لوحات التشغيل للعلاج الطبيعي (دون بيانات المرضى في الإجماليات)", "No dashboards; reports and exports still work", "لا لوحات؛ تظل التقارير والتصدير تعمل"),
  nurseOnly("nurse.inventory", "Nursing consumables inventory with lots and expiry", "مخزون مستهلكات التمريض مع التشغيلات وتواريخ الانتهاء", "No stock tracking; recorded stock stays readable", "لا تتبع للمخزون؛ يبقى المخزون المسجل قابلًا للقراءة"),
  physioOnly("clinic.physio_inventory", "Physiotherapy consumables inventory with lots and expiry", "مخزون مستهلكات العلاج الطبيعي مع التشغيلات وتواريخ الانتهاء", "No stock tracking; recorded stock stays readable", "لا تتبع للمخزون؛ يبقى المخزون المسجل قابلًا للقراءة"),
  physioOnly("clinic.physio_equipment", "Physiotherapy equipment register, maintenance and downtime", "سجل أجهزة العلاج الطبيعي وصيانتها وفترات توقفها", "No equipment register; recorded items stay readable", "لا سجل للأجهزة؛ تبقى العناصر المسجلة قابلة للقراءة"),
  nurseOnly("nurse.credential_alerts", "Nurse licence and credential expiry alerts (the block on expired credentials is never flagged)", "تنبيهات انتهاء تراخيص الممرضين ومؤهلاتهم (لا يخضع منع المؤهلات المنتهية لأي مفتاح)", "No expiry alerts; the safety block still applies", "لا تنبيهات انتهاء؛ يظل منع السلامة مطبقًا"),
  physioOnly("clinic.physio_credential_alerts", "Physiotherapist licence and credential expiry alerts (the block on expired credentials is never flagged)", "تنبيهات انتهاء تراخيص أخصائيي العلاج الطبيعي ومؤهلاتهم (لا يخضع منع المؤهلات المنتهية لأي مفتاح)", "No expiry alerts; the safety block still applies", "لا تنبيهات انتهاء؛ يظل منع السلامة مطبقًا"),
  clinic({ key: "clinic.field_offline", scopes: GMO, class: "Module", dependsOn: [], orgScope: { editions: ["NURSE"], packs: ["pack_physio"] }, descriptionEn: "Offline field mode for home visits (Nurse edition and physiotherapy pack)", descriptionAr: "وضع العمل الميداني دون اتصال للزيارات المنزلية (إصدار التمريض وباقة العلاج الطبيعي)", whenOffEn: "Online only", whenOffAr: "عبر الإنترنت فقط" }),
  nurseOnly("nurse.telehealth", "Video visits for nursing through the existing telehealth engine", "زيارات الفيديو للتمريض عبر محرك الرعاية عن بُعد الحالي", "In-person visits only", "زيارات حضورية فقط"),
  physioOnly("clinic.physio_telehealth", "Video sessions for physiotherapy (tele-rehab) through the existing telehealth engine", "جلسات فيديو للعلاج الطبيعي (التأهيل عن بُعد) عبر محرك الرعاية عن بُعد الحالي", "In-person visits only", "زيارات حضورية فقط"),
  nurseOnly("nurse.data_requests", "Patient data access and export requests for nursing records", "طلبات الاطلاع على بيانات المريض وتصديرها لسجلات التمريض", "Requests are handled by staff offline", "يعالج الموظفون الطلبات خارج النظام"),
  physioOnly("clinic.physio_data_requests", "Patient data access and export requests for physiotherapy records", "طلبات الاطلاع على بيانات المريض وتصديرها لسجلات العلاج الطبيعي", "Requests are handled by staff offline", "يعالج الموظفون الطلبات خارج النظام"),
  physioOnly("clinic.physio_referrer_portal", "Referring-provider portal for physiotherapy referrals", "بوابة الجهات المُحيلة لإحالات العلاج الطبيعي", "Referrers are updated by staff", "يحدّث الموظفون الجهات المُحيلة"),
  nurseOnly("nurse.dictation", "Speech dictation into nursing notes (clinical AI capability)", "الإملاء الصوتي في ملاحظات التمريض (قدرة ذكاء اصطناعي سريري)", "Typing only", "الكتابة فقط", { class: "Launch-locked", launchLocked: true, gate: "Clinical AI decision (dictation, S22; AI-CLINICAL)" }),
  physioOnly("clinic.physio_dictation", "Speech dictation into physiotherapy notes (clinical AI capability)", "الإملاء الصوتي في ملاحظات العلاج الطبيعي (قدرة ذكاء اصطناعي سريري)", "Typing only", "الكتابة فقط", { class: "Launch-locked", launchLocked: true, gate: "Clinical AI decision (dictation, S22; AI-CLINICAL)" }),
  physioOnly("clinic.physio_self_checkin", "Patient self check-in for physiotherapy (QR or kiosk)", "تسجيل الوصول الذاتي للمريض في العلاج الطبيعي (رمز QR أو كشك)", "Front-desk check-in only", "تسجيل الوصول من الاستقبال فقط"),
  nurseOnly("nurse.route_planning", "Route planning for the day's home visits (mock maps by default)", "تخطيط مسار زيارات اليوم المنزلية (خرائط تجريبية افتراضيًا)", "Manual ordering of the day's visits", "ترتيب يدوي لزيارات اليوم"),
  nurseOnly("nurse.assessments", "Standard nursing assessments with scores (falls, pressure injury, nutrition, pain, consciousness)", "تقييمات تمريضية معيارية بالدرجات (السقوط وإصابات الضغط والتغذية والألم والوعي)", "Free-text assessments", "تقييمات بنص حر"),
  nurseOnly("nurse.wound_care", "Wound care records with measurements, photos and healing trend", "سجلات العناية بالجروح مع القياسات والصور ومسار الالتئام", "Free-text wound notes", "ملاحظات الجروح بنص حر"),
  nurseOnly("nurse.visit_verification", "Visit verification: time, coarse location and patient or family confirmation", "التحقق من الزيارة: الوقت والموقع التقريبي وتأكيد المريض أو الأسرة", "No visit verification", "لا تحقق من الزيارات"),
  nurseOnly("nurse.family_portal", "Family portal: schedule, care plan, visit summaries and invoices (consented)", "بوابة الأسرة: الجدول وخطة الرعاية وملخصات الزيارات والفواتير (بموافقة)", "Family updates by message only", "تحديثات الأسرة عبر الرسائل فقط"),
  nurseOnly("nurse.shift_offers", "Open shift offers to agency nurses, accepted from the phone", "عروض الورديات المفتوحة لممرضي الوكالة وقبولها من الهاتف", "Shifts assigned by the agency", "تُسند الورديات بواسطة الوكالة"),
  nurseOnly("nurse.procedure_checklists", "Procedure checklists (IV/cannula, catheter, NG tube, tracheostomy, injections)", "قوائم تحقق الإجراءات (الكانيولا الوريدية والقسطرة والأنبوب الأنفي المعدي وفغر الرغامى والحقن)", "No checklists", "لا قوائم تحقق"),
  physioOnly("clinic.physio_outcomes", "Physiotherapy outcome measures with scoring and patient self-completion", "مقاييس نتائج العلاج الطبيعي مع حساب الدرجات وإكمال المريض لها بنفسه", "No outcome measures", "لا مقاييس نتائج"),
  physioOnly("clinic.physio_hep_app", "Exercise library and home programmes with adherence log in the patient app", "مكتبة التمارين والبرامج المنزلية مع سجل الالتزام في تطبيق المريض", "Printed programmes only", "برامج مطبوعة فقط"),
  // FC-WC (founder, 4 Dec 2026, contracts 1.62.0): "For the clinic gaps apply them as well for the new features". T05 reaches every clinic (no pack scope);
  // S03/S06/S08/S12/S19 are ON Modules for general clinics, no gate. Unchanged: dictation, live payments, controlled drugs, eRx validity, clinic.session_plans.
  generalModule("clinic.group_sessions", "Group classes with capacity and waitlist (Pilates, hydrotherapy, post-op groups)", "الحصص الجماعية بسعة محددة وقائمة انتظار (بيلاتس والعلاج المائي ومجموعات ما بعد الجراحة)", "One patient per appointment", "مريض واحد لكل موعد"),
  generalModule("clinic.digital_forms", "Digital intake and consent forms the patient fills in before the visit (clinic-authored wording)", "نماذج الاستقبال والموافقة الرقمية التي يملؤها المريض قبل الزيارة (بصياغة العيادة)", "Paper or in-app staff entry only; submitted forms stay readable", "ورق أو إدخال الموظفين داخل التطبيق فقط؛ تبقى النماذج المرسلة قابلة للقراءة"),
  generalModule("clinic.insurance_claims", "Insurance eligibility, pre-authorisation and claims (manual or mock payers)", "التحقق من التغطية التأمينية والموافقة المسبقة والمطالبات (جهات دفع يدوية أو تجريبية)", "Self-pay only; recorded claims stay readable", "الدفع الذاتي فقط؛ تبقى المطالبات المسجلة قابلة للقراءة"),
  generalModule("clinic.feedback", "Post-visit patient feedback with a follow-up ticket on a low score", "تقييم المريض بعد الزيارة مع تذكرة متابعة عند التقييم المنخفض", "No feedback requests; received feedback stays readable", "لا طلبات تقييم؛ يبقى التقييم المستلم قابلاً للقراءة"),
  generalModule("clinic.credential_alerts", "Licence and credential expiry alerts for managers", "تنبيهات انتهاء الترخيص والاعتمادات للمديرين", "No expiry alerts; the safety block still applies", "لا تنبيهات انتهاء؛ يبقى الحظر الوقائي مطبقًا"),
  generalModule("clinic.data_requests", "Patient data access and export requests with identity check and deadlines", "طلبات المريض للاطلاع على بياناته وتصديرها مع التحقق من الهوية والمواعيد النهائية", "Requests are handled by staff offline", "يتعامل الموظفون مع الطلبات خارج النظام"),
];

/**
 * Parent keys owned by other products. Kiorly Clinic does not receive them in its own snapshot, so they
 * are treated as inherited ON unless a snapshot explicitly carries them.
 */
export const EXTERNAL_PARENT_FLAG_KEYS = [
  "kiorly.marketplace",
  "kiorly.record_vault",
  "pharmacy.module",
  "lab.module",
  "account.provider_sso",
  "kiorly.home_visits",
  "kiorly.comms_ingress",
] as const;

/** Concrete (non-pattern) keys owned by Kiorly Clinic. */
export const CLINIC_FLAG_KEYS: readonly string[] = CLINIC_FLAG_DEFINITIONS.filter((d) => !d.keyPattern).map((d) => d.key);

/** Prefix of the per-specialty template flag family. */
export const SPECIALTY_TEMPLATE_FLAG_PREFIX = "clinic.specialty_templates.";

/** Concrete key for a specialty template flag, e.g. `clinic.specialty_templates.dermatology`. */
export function specialtyTemplateFlagKey(specialtyCode: string): string {
  return `${SPECIALTY_TEMPLATE_FLAG_PREFIX}${specialtyCode.trim().toLowerCase()}`;
}

const SPECIALTY_CODE_RE = /^[a-z][a-z0-9_]{1,40}$/;

export function getFlagDefinition(key: string): FlagDefinition | null {
  const exact = CLINIC_FLAG_DEFINITIONS.find((d) => d.key === key && !d.keyPattern);
  if (exact) return exact;
  if (key.startsWith(SPECIALTY_TEMPLATE_FLAG_PREFIX)) {
    const code = key.slice(SPECIALTY_TEMPLATE_FLAG_PREFIX.length);
    if (SPECIALTY_CODE_RE.test(code)) {
      const family = CLINIC_FLAG_DEFINITIONS.find((d) => d.keyPattern);
      return family ? { ...family, key } : null;
    }
  }
  return null;
}

/** True for any key the registry knows (concrete key or a member of a key-pattern family). */
export function isKnownFeatureFlagKey(key: string): boolean {
  return getFlagDefinition(key) != null;
}

/** True only for the five pre-v2 keys that have DB-backed global/market/org rows. */
export function isLegacyFeatureFlagKey(key: string): key is FeatureFlagKey {
  return (FEATURE_FLAG_KEYS as readonly string[]).includes(key);
}

export function isKnownOrExternalFlagKey(key: string): boolean {
  return isKnownFeatureFlagKey(key) || (EXTERNAL_PARENT_FLAG_KEYS as readonly string[]).includes(key);
}

/** English descriptions of the legacy keys (back-compat for the pre-v2 admin UI). */
export const FEATURE_FLAG_DESCRIPTIONS: Record<FeatureFlagKey, string> = Object.fromEntries(
  FEATURE_FLAG_KEYS.map((k) => [k, getFlagDefinition(k)!.descriptionEn]),
) as Record<FeatureFlagKey, string>;

export function flagDescription(key: string, locale: "en" | "ar" = "en"): string {
  const def = getFlagDefinition(key);
  if (!def) return key;
  return locale === "ar" ? def.descriptionAr : def.descriptionEn;
}
