# Business journey UI translation review pack (W592-K4)

**Nothing in this pack is a review.** Every row's Reviewer, Date and Decision columns are intentionally empty. This pack edits no string, changes no catalogue and sets no string or key to reviewed. All target statuses are the source-stated statuses only.

## 1. Scope, exclusions and deterministic reproduction

Inventory covers ONLY the literal static `t("...")` / `t('...')` keys (not preceded by `.` or an identifier character) in the named screen source files below, resolved to dotted string leaves in `apps/web/src/locales/en.json`. Dynamic/non-literal `t()` calls (variables or templates) are counted and reported per surface as NOT inventoried. Class F clinical-safety keys under `nurse.safety.` (including `nurse.safety.timerHelp`) are explicitly excluded and never appear as review rows.

Default recorded Clinic SHA is pinned in `RECORDED_CLINIC_SHA` = `2c8972f41d2158d6126c34dc513bda1d41994c6e`, so two runs of the command below produce identical bytes (no timestamps in output, sorted keys, terms and strings):

```bash
node scripts/business-journey-translation-pack.config.mjs --write _docs/i18n-fr-es/BUSINESS_JOURNEY_UI_TRANSLATION_REVIEW_PACK.md
```

The K6 generator core `scripts/pay-recovery-translation-pack.mjs` is NOT modified: this config imports its pure helpers (`buildPackModel`, `countWithJq`, `placeholderTokens`, `termsInEnglish`, `parseCatalogueJson`) and adds the K4 surface selection, K4 six-term glossary, source-status mapping and `jq` raw-file count verification.

| Journey step | Surface | Screen files read at recorded SHA | Literal en keys | Non-literal t() calls (not inventoried) | Class F keys excluded (count) |
|---|---|---|---|---|---|
| S03 | S03 register provider (signup screen) | `apps/web/src/features/signup/signup-page.tsx` | 33 | 1 | 0 |
| S05 | S05 branches (clinics list and add-branch dialog) | `apps/web/src/features/clinics/clinics-page.tsx`<br>`apps/web/src/features/clinics/add-clinic-dialog.tsx` | 27 | 0 | 0 |
| S06 | S06 staff and permissions (admin organisation users panel) | `apps/web/src/features/admin/admin-org-users-panel.tsx` | 67 | 0 | 0 |

## 2. Recorded source SHAs

| Surface | Repo | Recorded `origin/main` SHA | Source files |
|---|---|---|---|
| S03 register provider (signup screen) | `mshall/kiorly-clinic` | `2c8972f41d2158d6126c34dc513bda1d41994c6e` | `apps/web/src/features/signup/signup-page.tsx`<br>`apps/web/src/locales/{en,ar,fr,es}.json`<br>`apps/web/src/lib/i18n.ts`<br>`apps/web/src/lib/i18n-critical.ts` |
| S05 branches (clinics list and add-branch dialog) | `mshall/kiorly-clinic` | `2c8972f41d2158d6126c34dc513bda1d41994c6e` | `apps/web/src/features/clinics/clinics-page.tsx`<br>`apps/web/src/features/clinics/add-clinic-dialog.tsx`<br>`apps/web/src/locales/{en,ar,fr,es}.json`<br>`apps/web/src/lib/i18n.ts`<br>`apps/web/src/lib/i18n-critical.ts` |
| S06 staff and permissions (admin organisation users panel) | `mshall/kiorly-clinic` | `2c8972f41d2158d6126c34dc513bda1d41994c6e` | `apps/web/src/features/admin/admin-org-users-panel.tsx`<br>`apps/web/src/locales/{en,ar,fr,es}.json`<br>`apps/web/src/lib/i18n.ts`<br>`apps/web/src/lib/i18n-critical.ts` |

## 3. Source-stated status and reviewer qualification gate

- **S03 register provider (signup screen)**: Status read from source loader comments at SHA: fr/es carry MACHINE_DRAFT draft text; per i18n-critical.ts T3 (clinical, consent, financial, legal) keys are held out of the live fr/es store (filterCritical) and fall back to English until NATIVE_CRITICAL_APPROVED (drafts remain in catalogue JSON for review). ar has no MACHINE_DRAFT label in source and is loaded directly. Screen files listed define the exact literal t() keys included.
- **S05 branches (clinics list and add-branch dialog)**: Status read from source loader comments at SHA: fr/es carry MACHINE_DRAFT draft text; per i18n-critical.ts T3 (clinical, consent, financial, legal) keys are held out of the live fr/es store (filterCritical) and fall back to English until NATIVE_CRITICAL_APPROVED (drafts remain in catalogue JSON for review). ar has no MACHINE_DRAFT label in source and is loaded directly. Screen files listed define the exact literal t() keys included.
- **S06 staff and permissions (admin organisation users panel)**: Status read from source loader comments at SHA: fr/es carry MACHINE_DRAFT draft text; per i18n-critical.ts T3 (clinical, consent, financial, legal) keys are held out of the live fr/es store (filterCritical) and fall back to English until NATIVE_CRITICAL_APPROVED (drafts remain in catalogue JSON for review). ar has no MACHINE_DRAFT label in source and is loaded directly. Screen files listed define the exact literal t() keys included.
- Review must be done by qualified human reviewers for **Arabic**, **French** and **Spanish** (clinical/business terminology per row's class; class F financial/legal/clinical items stay on the class F human list). Machine review is not human review. Reviewers write their handle, UTC date and `APPROVE` / `CHANGE: ...` in **Reviewer**, **Date**, **Decision** through their own PR later; no status is flipped in this pack.

## 4. Key-count summary: Object.keys vs independent jq on raw JSON at recorded SHA

Method A is `Object.keys` on the flat selected dictionaries (`en` count = inventoried English keys; `target` count = keys present as strings in target). Method B is `jq --argjson paths <segment arrays> '[$paths[] as $p | getpath($p) | select(type == "string")] | length'` run on the RAW catalogue JSON from `git show <sha>:apps/web/src/locales/<lang>.json`. K6's `countWithJq` (`jq length` on the flat dict) is a third check inside `buildPackModel`. All three must be equal or generation fails.

| Surface | Language | en Object.keys (A) | en jq raw (B) | target Object.keys (A) | target jq raw (B) | missing in target | extra in target | Source status for language |
|---|---|---|---|---|---|---|---|---|
| S03 register provider (signup screen) | `ar` | 33 | 33 | 33 | 33 | 0 | 0 | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) |
| S03 register provider (signup screen) | `fr` | 33 | 33 | 33 | 33 | 0 | 0 | MACHINE_DRAFT |
| S03 register provider (signup screen) | `es` | 33 | 33 | 33 | 33 | 0 | 0 | MACHINE_DRAFT |
| S05 branches (clinics list and add-branch dialog) | `ar` | 27 | 27 | 27 | 27 | 0 | 0 | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) |
| S05 branches (clinics list and add-branch dialog) | `fr` | 27 | 27 | 27 | 27 | 0 | 0 | MACHINE_DRAFT |
| S05 branches (clinics list and add-branch dialog) | `es` | 27 | 27 | 27 | 27 | 0 | 0 | MACHINE_DRAFT |
| S06 staff and permissions (admin organisation users panel) | `ar` | 67 | 67 | 67 | 67 | 0 | 0 | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) |
| S06 staff and permissions (admin organisation users panel) | `fr` | 67 | 67 | 67 | 67 | 0 | 0 | MACHINE_DRAFT |
| S06 staff and permissions (admin organisation users panel) | `es` | 67 | 67 | 67 | 67 | 0 | 0 | MACHINE_DRAFT |

## 5. Journey term glossary (provider, branch, staff, role, permission, verification)

### S03 register provider (signup screen)

| Term (en) | Matching key count | Matching keys | Current ar strings | Current fr strings | Current es strings |
|---|---|---|---|---|---|
| `branch` | 0 | none | none | none | none |
| `permission` | 0 | none | none | none | none |
| `provider` | 0 | none | none | none | none |
| `role` | 1 | `signup.capabilityBullets.roleAssistant` | مساعد كيورلي بالذكاء الاصطناعي — محادثة حسب الدور عبر نموذج السوق | Assistant IA Kiorly — conversation adaptée au rôle via le modèle de langage de votre marché | Asistente de IA de Kiorly — chat adaptado al rol mediante el modelo de lenguaje de su mercado |
| `staff` | 0 | none | none | none | none |
| `verification` | 2 | `signup.otp`, `signup.sendOtp` | إرسال رمز التحقق<br>رمز التحقق | Code de vérification<br>Envoyer le code de vérification | Código de verificación<br>Enviar código de verificación |

### S05 branches (clinics list and add-branch dialog)

| Term (en) | Matching key count | Matching keys | Current ar strings | Current fr strings | Current es strings |
|---|---|---|---|---|---|
| `branch` | 3 | `clinics.branch`, `clinics.subtitle`, `clinics.title` | العيادات والفروع<br>عيادة أم وفروع؛ حقول الإعداد وفق وثيقة المتطلبات.<br>فرع | Clinique mère, sites associés, champs d'inscription selon le cahier des charges.<br>Cliniques et sites<br>Site | Clínica principal, sucursales hermanas y campos de alta según el PRD.<br>Clínicas y sucursales<br>Sucursal |
| `permission` | 0 | none | none | none | none |
| `provider` | 0 | none | none | none | none |
| `role` | 0 | none | none | none | none |
| `staff` | 0 | none | none | none | none |
| `verification` | 0 | none | none | none | none |

### S06 staff and permissions (admin organisation users panel)

| Term (en) | Matching key count | Matching keys | Current ar strings | Current fr strings | Current es strings |
|---|---|---|---|---|---|
| `branch` | 2 | `admin.assignedClinicsOptionalHint`, `admin.assignedClinicsRequiredHint` | اختر عيادة واحدة على الأقل لمدير العيادة أو مدير الفرع.<br>اختياري — عيّن العيادة أو الفرع الذي يعمل فيه المستخدم أساساً. | Facultatif — affectez la clinique ou le site où cet utilisateur travaille principalement.<br>Sélectionnez au moins une clinique pour un administrateur de clinique ou un responsable de site. | Opcional — asigne la clínica o sucursal donde este usuario trabaja principalmente.<br>Seleccione al menos una clínica para un administrador de clínica o un gerente de sucursal. |
| `permission` | 3 | `admin.orgUserPermissionsShort`, `admin.orgUserRoleAccessHint`, `admin.orgUserTabAccess` | الصلاحيات<br>الصلاحيات والوصول<br>تغيير الدور يرفع أو يخفّض الوصول الأساسي. استخدم تبويب الصلاحيات لإضافة أو إزالة وحدات إضافية لهذا الشخص. | Autorisations<br>Autorisations et accès<br>Changer de rôle élargit ou restreint l’accès de base. Utilisez l’onglet Autorisations pour ajouter ou retirer des modules supplémentaires pour cette personne. | Cambiar el rol amplía o reduce el acceso base. Use la pestaña Permisos para agregar o quitar módulos adicionales a esta persona.<br>Permisos<br>Permisos y acceso |
| `provider` | 0 | none | none | none | none |
| `role` | 6 | `admin.orgUserRoleAccessHint`, `admin.orgUserTabAccount`, `admin.orgUsersHint`, `admin.orgUsersRoleAll`, `admin.orgWideRoleClinicHint`, `admin.role` | إدارة حسابات الدخول والأدوار وتعيين العيادات لمنظمتك.<br>الحساب والدور<br>الدور<br>تغيير الدور يرفع أو يخفّض الوصول الأساسي. استخدم تبويب الصلاحيات لإضافة أو إزالة وحدات إضافية لهذا الشخص.<br>جميع الأدوار<br>هذا الدور يعمل على مستوى المنظمة بالكامل — لا يلزم تعيين عيادة. | Ce rôle s’exerce dans toute l’organisation — aucune affectation à une clinique n’est requise.<br>Changer de rôle élargit ou restreint l’accès de base. Utilisez l’onglet Autorisations pour ajouter ou retirer des modules supplémentaires pour cette personne.<br>Compte et rôle<br>Gérez les comptes de connexion, les rôles et les affectations aux cliniques de votre organisation.<br>Rôle<br>Tous les rôles | Administre las cuentas de acceso, los roles y las asignaciones de clínicas de su organización.<br>Cambiar el rol amplía o reduce el acceso base. Use la pestaña Permisos para agregar o quitar módulos adicionales a esta persona.<br>Cuenta y rol<br>Este rol actúa en toda la organización — no se requiere asignar una clínica.<br>Rol<br>Todos los roles |
| `staff` | 0 | none | none | none | none |
| `verification` | 0 | none | none | none | none |

## 6. Per-surface, per-language review sheets (review columns intentionally empty)

### S03 register provider (signup screen) — `ar` (33 rows, source status `no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label)`)

| Key | English source | Current target | Source status | Placeholders (en / target) | Journey terms (en) | Reviewer | Date | Decision |
|---|---|---|---|---|---|---|---|---|
| `legal.errors.load` | Could not load legal documents. | تعذر تحميل الوثائق القانونية. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.backToLogin` | Already have an account? | لديك حساب بالفعل؟ | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.capabilityBullets.chartScribe` | Chart scribe — Egyptian Arabic / English speech drafts for clinician review | مساعد التوثيق — مسودة صوت عربي مصري/إنجليزي لمراجعة الطبيب | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.capabilityBullets.noShowRisk` | No-show risk estimate — formula from visit history and booking timing | تقدير مخاطر عدم الحضور — معادلة من السجل وتوقيت الحجز | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.capabilityBullets.preVisitSummary` | Smart pre-visit summary — chart template, not a language model | ملخص ذكي قبل الزيارة — قالب من السجل، وليس نموذج لغوي | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.capabilityBullets.roleAssistant` | Kiorly AI assistant — role-aware chat via your market’s language model | مساعد كيورلي بالذكاء الاصطناعي — محادثة حسب الدور عبر نموذج السوق | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | role |  |  |  |
| `signup.capabilityIntro` | What’s included (accurate labels): | ما الذي تحصل عليه (بوضوح): | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.city` | City / area | المدينة / المنطقة | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.clinicName` | Clinic name | اسم العيادة | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.continue` | Continue | متابعة | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.displayName` | Your name | اسمك | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.email` | Work email | البريد الإلكتروني | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.errors.generic` | Something went wrong. Please try again. | حدث خطأ. حاول مرة أخرى. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.errors.markets` | Could not load countries. Try again shortly. | تعذر تحميل الدول. حاول مرة أخرى. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.finish` | Create clinic & sign in | إنشاء العيادة وتسجيل الدخول | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.legalAgree` | I agree to the {{doc}} | أوافق على {{doc}} | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | en:`{{doc}}` -> target:`{{doc}}` | none |  |  |  |
| `signup.legalIntro` | Legal agreements (required) | الاتفاقيات القانونية (مطلوبة) | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.legalView` | Read | اقرأ | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.locationUrl` | Clinic location link | رابط موقع العيادة | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.market` | Country | الدولة | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.otp` | Verification code | رمز التحقق | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | verification |  |  |  |
| `signup.otpHint` | We sent a code on WhatsApp when possible. | نرسل الرمز عبر واتساب عند الإمكان. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.password` | Password | كلمة المرور | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.patientPrivacyFooter` | Patients: read our | للمرضى: اطّلع على | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.phone` | Mobile number | رقم الجوال | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.planIntro` | Choose how you start | اختر طريقة البدء | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.planLite` | Lite — essentials to run your clinic | لايت — أساسيات تشغيل العيادة | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.planProTrial` | Pro — founding trial (up to 6 months when activated) | برو — تجربة تأسيس (حتى 6 أشهر عند التفعيل) | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.progress` | Step {{progress}} | الخطوة {{progress}} | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | en:`{{progress}}` -> target:`{{progress}}` | none |  |  |  |
| `signup.sendOtp` | Send verification code | إرسال رمز التحقق | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | verification |  |  |  |
| `signup.specialty` | Medical specialty | التخصص الطبي | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.title` | Start with Kiorly | ابدأ مع كيورلي | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `signup.verifyOtp` | Verify | تحقق | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |

### S03 register provider (signup screen) — `fr` (33 rows, source status `MACHINE_DRAFT`)

| Key | English source | Current target | Source status | Placeholders (en / target) | Journey terms (en) | Reviewer | Date | Decision |
|---|---|---|---|---|---|---|---|---|
| `legal.errors.load` | Could not load legal documents. | Impossible de charger les documents juridiques. | MACHINE_DRAFT | none | none |  |  |  |
| `signup.backToLogin` | Already have an account? | Vous avez déjà un compte ? | MACHINE_DRAFT | none | none |  |  |  |
| `signup.capabilityBullets.chartScribe` | Chart scribe — Egyptian Arabic / English speech drafts for clinician review | Scribe du dossier — brouillons issus de la parole en arabe égyptien ou en anglais, à relire par le soignant | MACHINE_DRAFT | none | none |  |  |  |
| `signup.capabilityBullets.noShowRisk` | No-show risk estimate — formula from visit history and booking timing | Estimation du risque d'absence au rendez-vous — formule fondée sur l'historique des visites et le moment de la réservation | MACHINE_DRAFT | none | none |  |  |  |
| `signup.capabilityBullets.preVisitSummary` | Smart pre-visit summary — chart template, not a language model | Résumé intelligent avant la visite — modèle de dossier, pas un modèle de langage | MACHINE_DRAFT | none | none |  |  |  |
| `signup.capabilityBullets.roleAssistant` | Kiorly AI assistant — role-aware chat via your market’s language model | Assistant IA Kiorly — conversation adaptée au rôle via le modèle de langage de votre marché | MACHINE_DRAFT | none | role |  |  |  |
| `signup.capabilityIntro` | What’s included (accurate labels): | Ce qui est inclus (descriptions exactes) : | MACHINE_DRAFT | none | none |  |  |  |
| `signup.city` | City / area | Ville / quartier | MACHINE_DRAFT | none | none |  |  |  |
| `signup.clinicName` | Clinic name | Nom de la clinique | MACHINE_DRAFT | none | none |  |  |  |
| `signup.continue` | Continue | Continuer | MACHINE_DRAFT | none | none |  |  |  |
| `signup.displayName` | Your name | Votre nom | MACHINE_DRAFT | none | none |  |  |  |
| `signup.email` | Work email | E-mail professionnel | MACHINE_DRAFT | none | none |  |  |  |
| `signup.errors.generic` | Something went wrong. Please try again. | Une erreur s'est produite. Veuillez réessayer. | MACHINE_DRAFT | none | none |  |  |  |
| `signup.errors.markets` | Could not load countries. Try again shortly. | Impossible de charger les pays. Réessayez dans un instant. | MACHINE_DRAFT | none | none |  |  |  |
| `signup.finish` | Create clinic & sign in | Créer la clinique et se connecter | MACHINE_DRAFT | none | none |  |  |  |
| `signup.legalAgree` | I agree to the {{doc}} | J'accepte le document suivant : {{doc}} | MACHINE_DRAFT | en:`{{doc}}` -> target:`{{doc}}` | none |  |  |  |
| `signup.legalIntro` | Legal agreements (required) | Accords juridiques (obligatoires) | MACHINE_DRAFT | none | none |  |  |  |
| `signup.legalView` | Read | Lire | MACHINE_DRAFT | none | none |  |  |  |
| `signup.locationUrl` | Clinic location link | Lien de localisation de la clinique | MACHINE_DRAFT | none | none |  |  |  |
| `signup.market` | Country | Pays | MACHINE_DRAFT | none | none |  |  |  |
| `signup.otp` | Verification code | Code de vérification | MACHINE_DRAFT | none | verification |  |  |  |
| `signup.otpHint` | We sent a code on WhatsApp when possible. | Nous avons envoyé un code sur WhatsApp lorsque c'était possible. | MACHINE_DRAFT | none | none |  |  |  |
| `signup.password` | Password | Mot de passe | MACHINE_DRAFT | none | none |  |  |  |
| `signup.patientPrivacyFooter` | Patients: read our | Patients : lisez notre | MACHINE_DRAFT | none | none |  |  |  |
| `signup.phone` | Mobile number | Numéro de téléphone | MACHINE_DRAFT | none | none |  |  |  |
| `signup.planIntro` | Choose how you start | Choisissez comment commencer | MACHINE_DRAFT | none | none |  |  |  |
| `signup.planLite` | Lite — essentials to run your clinic | Lite — l'essentiel pour gérer votre clinique | MACHINE_DRAFT | none | none |  |  |  |
| `signup.planProTrial` | Pro — founding trial (up to 6 months when activated) | Pro — essai gratuit de lancement (jusqu'à 6 mois après activation) | MACHINE_DRAFT | none | none |  |  |  |
| `signup.progress` | Step {{progress}} | Étape {{progress}} | MACHINE_DRAFT | en:`{{progress}}` -> target:`{{progress}}` | none |  |  |  |
| `signup.sendOtp` | Send verification code | Envoyer le code de vérification | MACHINE_DRAFT | none | verification |  |  |  |
| `signup.specialty` | Medical specialty | Spécialité médicale | MACHINE_DRAFT | none | none |  |  |  |
| `signup.title` | Start with Kiorly | Commencer avec Kiorly | MACHINE_DRAFT | none | none |  |  |  |
| `signup.verifyOtp` | Verify | Vérifier | MACHINE_DRAFT | none | none |  |  |  |

### S03 register provider (signup screen) — `es` (33 rows, source status `MACHINE_DRAFT`)

| Key | English source | Current target | Source status | Placeholders (en / target) | Journey terms (en) | Reviewer | Date | Decision |
|---|---|---|---|---|---|---|---|---|
| `legal.errors.load` | Could not load legal documents. | No se pudieron cargar los documentos legales. | MACHINE_DRAFT | none | none |  |  |  |
| `signup.backToLogin` | Already have an account? | ¿Ya tiene una cuenta? | MACHINE_DRAFT | none | none |  |  |  |
| `signup.capabilityBullets.chartScribe` | Chart scribe — Egyptian Arabic / English speech drafts for clinician review | Escriba de la historia — borradores a partir de voz en árabe egipcio o inglés, para revisión del profesional | MACHINE_DRAFT | none | none |  |  |  |
| `signup.capabilityBullets.noShowRisk` | No-show risk estimate — formula from visit history and booking timing | Estimación del riesgo de inasistencia a la cita — fórmula basada en el historial de visitas y el momento de la reserva | MACHINE_DRAFT | none | none |  |  |  |
| `signup.capabilityBullets.preVisitSummary` | Smart pre-visit summary — chart template, not a language model | Resumen inteligente previo a la visita — plantilla de historia, no un modelo de lenguaje | MACHINE_DRAFT | none | none |  |  |  |
| `signup.capabilityBullets.roleAssistant` | Kiorly AI assistant — role-aware chat via your market’s language model | Asistente de IA de Kiorly — chat adaptado al rol mediante el modelo de lenguaje de su mercado | MACHINE_DRAFT | none | role |  |  |  |
| `signup.capabilityIntro` | What’s included (accurate labels): | Qué incluye (descripciones exactas): | MACHINE_DRAFT | none | none |  |  |  |
| `signup.city` | City / area | Ciudad / zona | MACHINE_DRAFT | none | none |  |  |  |
| `signup.clinicName` | Clinic name | Nombre de la clínica | MACHINE_DRAFT | none | none |  |  |  |
| `signup.continue` | Continue | Continuar | MACHINE_DRAFT | none | none |  |  |  |
| `signup.displayName` | Your name | Su nombre | MACHINE_DRAFT | none | none |  |  |  |
| `signup.email` | Work email | Correo electrónico de trabajo | MACHINE_DRAFT | none | none |  |  |  |
| `signup.errors.generic` | Something went wrong. Please try again. | Algo salió mal. Intente de nuevo. | MACHINE_DRAFT | none | none |  |  |  |
| `signup.errors.markets` | Could not load countries. Try again shortly. | No se pudieron cargar los países. Intente de nuevo en un momento. | MACHINE_DRAFT | none | none |  |  |  |
| `signup.finish` | Create clinic & sign in | Crear la clínica e iniciar sesión | MACHINE_DRAFT | none | none |  |  |  |
| `signup.legalAgree` | I agree to the {{doc}} | Acepto el siguiente documento: {{doc}} | MACHINE_DRAFT | en:`{{doc}}` -> target:`{{doc}}` | none |  |  |  |
| `signup.legalIntro` | Legal agreements (required) | Acuerdos legales (obligatorios) | MACHINE_DRAFT | none | none |  |  |  |
| `signup.legalView` | Read | Leer | MACHINE_DRAFT | none | none |  |  |  |
| `signup.locationUrl` | Clinic location link | Enlace de ubicación de la clínica | MACHINE_DRAFT | none | none |  |  |  |
| `signup.market` | Country | País | MACHINE_DRAFT | none | none |  |  |  |
| `signup.otp` | Verification code | Código de verificación | MACHINE_DRAFT | none | verification |  |  |  |
| `signup.otpHint` | We sent a code on WhatsApp when possible. | Enviamos un código por WhatsApp cuando fue posible. | MACHINE_DRAFT | none | none |  |  |  |
| `signup.password` | Password | Contraseña | MACHINE_DRAFT | none | none |  |  |  |
| `signup.patientPrivacyFooter` | Patients: read our | Pacientes: lean nuestro | MACHINE_DRAFT | none | none |  |  |  |
| `signup.phone` | Mobile number | Número de teléfono | MACHINE_DRAFT | none | none |  |  |  |
| `signup.planIntro` | Choose how you start | Elija cómo empezar | MACHINE_DRAFT | none | none |  |  |  |
| `signup.planLite` | Lite — essentials to run your clinic | Lite — lo esencial para gestionar su clínica | MACHINE_DRAFT | none | none |  |  |  |
| `signup.planProTrial` | Pro — founding trial (up to 6 months when activated) | Pro — prueba gratuita de lanzamiento (hasta 6 meses desde la activación) | MACHINE_DRAFT | none | none |  |  |  |
| `signup.progress` | Step {{progress}} | Paso {{progress}} | MACHINE_DRAFT | en:`{{progress}}` -> target:`{{progress}}` | none |  |  |  |
| `signup.sendOtp` | Send verification code | Enviar código de verificación | MACHINE_DRAFT | none | verification |  |  |  |
| `signup.specialty` | Medical specialty | Especialidad médica | MACHINE_DRAFT | none | none |  |  |  |
| `signup.title` | Start with Kiorly | Empiece con Kiorly | MACHINE_DRAFT | none | none |  |  |  |
| `signup.verifyOtp` | Verify | Verificar | MACHINE_DRAFT | none | none |  |  |  |

### S05 branches (clinics list and add-branch dialog) — `ar` (27 rows, source status `no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label)`)

| Key | English source | Current target | Source status | Placeholders (en / target) | Journey terms (en) | Reviewer | Date | Decision |
|---|---|---|---|---|---|---|---|---|
| `admin.addClinicDialogTitle` | Add clinic | إضافة عيادة | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.openAddClinic` | Add clinic… | إضافة عيادة… | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.saveClinic` | Save clinic | حفظ العيادة | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `clinics.activeTab` | Active clinics | العيادات النشطة | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `clinics.branch` | Branch | فرع | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | branch |  |  |  |
| `clinics.cityColumn` | City | المدينة | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `clinics.createdAt` | Created | تاريخ الإنشاء | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `clinics.directory` | Directory | الدليل | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `clinics.disabledAt` | Disabled | تاريخ التعطيل | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `clinics.disabledBadge` | Disabled | معطّلة | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `clinics.disabledTab` | Disabled clinics | العيادات المعطّلة | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `clinics.kiorlyExcludedBadge` | Enable Kiorly marketplace booking | تفعيل الحجز عبر كيورلي | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `clinics.kiorlyExcludedHint` | Not listed on Kiorly for online booking. Open clinic settings to enable marketplace listing. | غير مدرج على كيورلي للحجز عبر الإنترنت. افتح إعدادات العيادة لتفعيل الإدراج في السوق. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `clinics.nameColumnAr` | Name (AR) | الاسم (عربي) | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `clinics.nameColumnEn` | Name (EN) | الاسم (إنجليزي) | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `clinics.noDisabledClinics` | No disabled clinics. | لا توجد عيادات معطّلة. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `clinics.notApplicable` | — | — | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `clinics.parent` | Parent | أم | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `clinics.records` | records | سجل | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `clinics.standalone` | Clinic | عيادة | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `clinics.subtitle` | Parent clinic, sister branches, onboarding fields per PRD. | عيادة أم وفروع؛ حقول الإعداد وفق وثيقة المتطلبات. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | branch |  |  |  |
| `clinics.title` | Clinics & branches | العيادات والفروع | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | branch |  |  |  |
| `common.cancel` | Cancel | إلغاء | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `common.comingSoon` | API-backed data coming with the NestJS backend. | البيانات من الخادم ستُضاف مع واجهة NestJS. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `common.loading` | Loading… | جاري التحميل… | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `patients.clearColFilters` | Clear column filters | مسح مرشحات الأعمدة | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `patients.noColMatch` | No rows match the column filters. | لا صفوف تطابق مرشحات الأعمدة. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |

### S05 branches (clinics list and add-branch dialog) — `fr` (27 rows, source status `MACHINE_DRAFT`)

| Key | English source | Current target | Source status | Placeholders (en / target) | Journey terms (en) | Reviewer | Date | Decision |
|---|---|---|---|---|---|---|---|---|
| `admin.addClinicDialogTitle` | Add clinic | Ajouter une clinique | MACHINE_DRAFT | none | none |  |  |  |
| `admin.openAddClinic` | Add clinic… | Ajouter une clinique… | MACHINE_DRAFT | none | none |  |  |  |
| `admin.saveClinic` | Save clinic | Enregistrer la clinique | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.activeTab` | Active clinics | Cliniques actives | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.branch` | Branch | Site | MACHINE_DRAFT | none | branch |  |  |  |
| `clinics.cityColumn` | City | Ville | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.createdAt` | Created | Création | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.directory` | Directory | Annuaire | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.disabledAt` | Disabled | Désactivation | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.disabledBadge` | Disabled | Désactivée | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.disabledTab` | Disabled clinics | Cliniques désactivées | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.kiorlyExcludedBadge` | Enable Kiorly marketplace booking | Activer la réservation sur la place de marché Kiorly | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.kiorlyExcludedHint` | Not listed on Kiorly for online booking. Open clinic settings to enable marketplace listing. | Non listée sur Kiorly pour la réservation en ligne. Ouvrez les paramètres de la clinique pour activer l'inscription sur la place de marché. | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.nameColumnAr` | Name (AR) | Nom (AR) | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.nameColumnEn` | Name (EN) | Nom (EN) | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.noDisabledClinics` | No disabled clinics. | Aucune clinique désactivée. | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.notApplicable` | — | — | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.parent` | Parent | Mère | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.records` | records | enregistrements | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.standalone` | Clinic | Clinique | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.subtitle` | Parent clinic, sister branches, onboarding fields per PRD. | Clinique mère, sites associés, champs d'inscription selon le cahier des charges. | MACHINE_DRAFT | none | branch |  |  |  |
| `clinics.title` | Clinics & branches | Cliniques et sites | MACHINE_DRAFT | none | branch |  |  |  |
| `common.cancel` | Cancel | Annuler | MACHINE_DRAFT | none | none |  |  |  |
| `common.comingSoon` | API-backed data coming with the NestJS backend. | Données issues de l'API disponibles avec le backend NestJS. | MACHINE_DRAFT | none | none |  |  |  |
| `common.loading` | Loading… | Chargement en cours… | MACHINE_DRAFT | none | none |  |  |  |
| `patients.clearColFilters` | Clear column filters | Effacer les filtres de colonnes | MACHINE_DRAFT | none | none |  |  |  |
| `patients.noColMatch` | No rows match the column filters. | Aucune ligne ne correspond aux filtres de colonnes. | MACHINE_DRAFT | none | none |  |  |  |

### S05 branches (clinics list and add-branch dialog) — `es` (27 rows, source status `MACHINE_DRAFT`)

| Key | English source | Current target | Source status | Placeholders (en / target) | Journey terms (en) | Reviewer | Date | Decision |
|---|---|---|---|---|---|---|---|---|
| `admin.addClinicDialogTitle` | Add clinic | Agregar clínica | MACHINE_DRAFT | none | none |  |  |  |
| `admin.openAddClinic` | Add clinic… | Agregar clínica… | MACHINE_DRAFT | none | none |  |  |  |
| `admin.saveClinic` | Save clinic | Guardar clínica | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.activeTab` | Active clinics | Clínicas activas | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.branch` | Branch | Sucursal | MACHINE_DRAFT | none | branch |  |  |  |
| `clinics.cityColumn` | City | Ciudad | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.createdAt` | Created | Creación | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.directory` | Directory | Directorio | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.disabledAt` | Disabled | Deshabilitación | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.disabledBadge` | Disabled | Deshabilitada | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.disabledTab` | Disabled clinics | Clínicas deshabilitadas | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.kiorlyExcludedBadge` | Enable Kiorly marketplace booking | Habilitar la reserva en el marketplace de Kiorly | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.kiorlyExcludedHint` | Not listed on Kiorly for online booking. Open clinic settings to enable marketplace listing. | No figura en Kiorly para la reserva en línea. Abra la configuración de la clínica para habilitar su publicación en el marketplace. | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.nameColumnAr` | Name (AR) | Nombre (AR) | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.nameColumnEn` | Name (EN) | Nombre (EN) | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.noDisabledClinics` | No disabled clinics. | No hay clínicas deshabilitadas. | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.notApplicable` | — | — | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.parent` | Parent | Principal | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.records` | records | registros | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.standalone` | Clinic | Clínica | MACHINE_DRAFT | none | none |  |  |  |
| `clinics.subtitle` | Parent clinic, sister branches, onboarding fields per PRD. | Clínica principal, sucursales hermanas y campos de alta según el PRD. | MACHINE_DRAFT | none | branch |  |  |  |
| `clinics.title` | Clinics & branches | Clínicas y sucursales | MACHINE_DRAFT | none | branch |  |  |  |
| `common.cancel` | Cancel | Cancelar | MACHINE_DRAFT | none | none |  |  |  |
| `common.comingSoon` | API-backed data coming with the NestJS backend. | Datos de la API disponibles con el backend de NestJS. | MACHINE_DRAFT | none | none |  |  |  |
| `common.loading` | Loading… | Cargando… | MACHINE_DRAFT | none | none |  |  |  |
| `patients.clearColFilters` | Clear column filters | Borrar filtros de columnas | MACHINE_DRAFT | none | none |  |  |  |
| `patients.noColMatch` | No rows match the column filters. | Ninguna fila coincide con los filtros de columnas. | MACHINE_DRAFT | none | none |  |  |  |

### S06 staff and permissions (admin organisation users panel) — `ar` (67 rows, source status `no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label)`)

| Key | English source | Current target | Source status | Placeholders (en / target) | Journey terms (en) | Reviewer | Date | Decision |
|---|---|---|---|---|---|---|---|---|
| `admin.archiveUser` | Archive | أرشفة | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.assignedClinics` | Assigned clinics | العيادات المعيّنة | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.assignedClinicsOptionalHint` | Optional — assign the clinic or branch this user primarily works at. | اختياري — عيّن العيادة أو الفرع الذي يعمل فيه المستخدم أساساً. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | branch |  |  |  |
| `admin.assignedClinicsRequiredHint` | Select at least one clinic for clinic administrator or branch manager. | اختر عيادة واحدة على الأقل لمدير العيادة أو مدير الفرع. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | branch |  |  |  |
| `admin.createUser` | Create user | إنشاء مستخدم | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.deactivateUser` | Deactivate | إلغاء التفعيل | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.displayName` | Display name | الاسم المعروض | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgUserHrSection` | HR & payroll | الموارد البشرية والرواتب | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgUserHrSectionHint` | Contract type and monthly salary for the linked employee record. Salaries appear automatically in monthly PAYROLL expenses. | نوع العقد والراتب الشهري للسجل الوظيفي المرتبط. تظهر الرواتب تلقائيًا في مصروفات PAYROLL الشهرية. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgUserPasswordMinHint` | Temporary password must be at least 8 characters. | يجب أن تتكون كلمة المرور المؤقتة من 8 أحرف على الأقل. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgUserPermissionsShort` | Permissions | الصلاحيات | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | permission |  |  |  |
| `admin.orgUserRoleAccessHint` | Changing role upgrades or downgrades baseline access. Use the Permissions tab to add or remove extra modules for this person. | تغيير الدور يرفع أو يخفّض الوصول الأساسي. استخدم تبويب الصلاحيات لإضافة أو إزالة وحدات إضافية لهذا الشخص. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | permission, role |  |  |  |
| `admin.orgUserTabAccess` | Permissions & access | الصلاحيات والوصول | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | permission |  |  |  |
| `admin.orgUserTabAccount` | Account & role | الحساب والدور | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | role |  |  |  |
| `admin.orgUsersActiveTab` | Active users | المستخدمون النشطون | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgUsersAllMatchingSelected` | All {{count}} users matching this search are selected. | تم تحديد جميع {{count}} المستخدمين المطابقين لهذا البحث. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | en:`{{count}}` -> target:`{{count}}` | none |  |  |  |
| `admin.orgUsersArchiveSuccess` | User archived. | تم أرشفة المستخدم. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgUsersArchivedAt` | Archived | تاريخ الأرشفة | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgUsersArchivedTab` | Archived users | المستخدمون المؤرشفون | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgUsersBulkArchive` | Archive selected ({{count}}) | أرشفة المحدد ({{count}}) | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | en:`{{count}}` -> target:`{{count}}` | none |  |  |  |
| `admin.orgUsersBulkDeleteAction` | Delete users | حذف المستخدمين | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgUsersBulkDeleteAllConfirm` | Delete all {{count}} users matching this search? This cannot be undone. | حذف جميع {{count}} المستخدمين المطابقين لهذا البحث؟ لا يمكن التراجع. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | en:`{{count}}` -> target:`{{count}}` | none |  |  |  |
| `admin.orgUsersBulkDeleteConfirm` | Delete {{count}} selected users? This cannot be undone. | حذف {{count}} من المستخدمين المحددين؟ لا يمكن التراجع. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | en:`{{count}}` -> target:`{{count}}` | none |  |  |  |
| `admin.orgUsersBulkDeletePartial` | Deleted {{deleted}} user(s). {{failed}} could not be deleted: {{details}} | تم حذف {{deleted}} مستخدم(ين). تعذر حذف {{failed}}: {{details}} | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | en:`{{deleted}}`, `{{details}}`, `{{failed}}` -> target:`{{deleted}}`, `{{details}}`, `{{failed}}` | none |  |  |  |
| `admin.orgUsersBulkDeleteSuccess` | Deleted {{count}} user(s). | تم حذف {{count}} مستخدم(ين). | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | en:`{{count}}` -> target:`{{count}}` | none |  |  |  |
| `admin.orgUsersBulkDeleteTitle` | Delete selected users? | حذف المستخدمين المحددين؟ | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgUsersClearSelection` | Clear selection | مسح التحديد | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgUsersCreatedAt` | Created | تاريخ الإنشاء | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgUsersDeactivateSuccess` | User deactivated. | تم إلغاء تفعيل المستخدم. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgUsersDeactivatedAt` | Deactivated | تاريخ إلغاء التفعيل | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgUsersEdit` | Edit user | تعديل مستخدم | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgUsersHint` | Manage login accounts, roles, and clinic assignments for your organization. | إدارة حسابات الدخول والأدوار وتعيين العيادات لمنظمتك. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | role |  |  |  |
| `admin.orgUsersHrEmployee` | HR employee | موظف الموارد البشرية | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgUsersLegacyApi` | Read-only list — full user management will be available after the API deploy completes. | قائمة للقراءة فقط — ستتوفر إدارة المستخدمين الكاملة بعد اكتمال نشر واجهة البرمجة. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgUsersLegacyApiEmpty` | Only {{count}} users found — the API deploy is still rolling out or demo seed has not finished. Refresh in a few minutes after the GitHub Deploy workflow succeeds. | وُجد {{count}} مستخدمين فقط — نشر واجهة البرمجة ما زال جارياً أو لم تكتمل تهيئة العرض. حدّث الصفحة بعد نجاح workflow النشر على GitHub. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | en:`{{count}}` -> target:`{{count}}` | none |  |  |  |
| `admin.orgUsersNoClinics` | Organization-wide | على مستوى المنظمة | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgUsersNoEmployee` | Not linked | غير مرتبط | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgUsersNotApplicable` | — | — | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgUsersReactivateSuccess` | User reactivated. | تم إعادة تفعيل المستخدم. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgUsersRestoreSuccess` | User restored. | تم استعادة المستخدم. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgUsersRoleAll` | All roles | جميع الأدوار | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | role |  |  |  |
| `admin.orgUsersSearch` | Search users | بحث المستخدمين | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgUsersSearchPh` | Email or display name… | البريد أو الاسم المعروض… | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgUsersSelectAllMatching` | Select all {{count}} matching users | تحديد جميع {{count}} المستخدمين المطابقين | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | en:`{{count}}` -> target:`{{count}}` | none |  |  |  |
| `admin.orgUsersSelectAllPage` | Select all on this page | تحديد الكل في هذه الصفحة | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgUsersSelectAllPrompt` | All {{count}} users on this page are selected. | تم تحديد جميع {{count}} مستخدمي هذه الصفحة. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | en:`{{count}}` -> target:`{{count}}` | none |  |  |  |
| `admin.orgUsersSelectRow` | Select user | تحديد المستخدم | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.orgWideRoleClinicHint` | This role works across the whole organization — no clinic assignment is required. | هذا الدور يعمل على مستوى المنظمة بالكامل — لا يلزم تعيين عيادة. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | role |  |  |  |
| `admin.reactivateUser` | Reactivate | إعادة التفعيل | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.restoreUser` | Restore | استعادة | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.role` | Role | الدور | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | role |  |  |  |
| `admin.tabOrgUsers` | Organization users | مستخدمو المنظمة | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `admin.tempPassword` | Temporary password | كلمة مرور مؤقتة | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `auth.email` | Email | البريد الإلكتروني | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `common.actions` | Actions | إجراءات | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `common.cancel` | Cancel | إلغاء | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `common.delete` | Delete | حذف | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `common.edit` | Edit | تعديل | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `common.error` | Something went wrong. | حدث خطأ. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `common.loading` | Loading… | جاري التحميل… | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `common.save` | Save | حفظ | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `hr.contractType` | Contract type | نوع العقد | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `hr.salaryBase` | Monthly salary ({{currency}}) | الراتب الشهري ({{currency}}) | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | en:`{{currency}}` -> target:`{{currency}}` | none |  |  |  |
| `hr.salaryCurrency` | Salary currency | عملة الراتب | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `hr.salaryCurrencyOrgDefaultHint` | Defaults to the organization currency ({{currency}}). Choose another only when salary is paid in a different currency. | العملة الافتراضية هي عملة المنظمة ({{currency}}). اختر عملة أخرى فقط إذا كان الراتب يُدفع بعملة مختلفة. | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | en:`{{currency}}` -> target:`{{currency}}` | none |  |  |  |
| `platform.leaveBlankPassword` | Leave blank to keep current password | اتركه فارغاً للإبقاء على كلمة المرور الحالية | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |
| `platform.newPasswordOptional` | New password (optional) | كلمة مرور جديدة (اختياري) | no status label in source (Arabic chunk loaded directly; no MACHINE_DRAFT label) | none | none |  |  |  |

### S06 staff and permissions (admin organisation users panel) — `fr` (67 rows, source status `MACHINE_DRAFT`)

| Key | English source | Current target | Source status | Placeholders (en / target) | Journey terms (en) | Reviewer | Date | Decision |
|---|---|---|---|---|---|---|---|---|
| `admin.archiveUser` | Archive | Archiver | MACHINE_DRAFT | none | none |  |  |  |
| `admin.assignedClinics` | Assigned clinics | Cliniques affectées | MACHINE_DRAFT | none | none |  |  |  |
| `admin.assignedClinicsOptionalHint` | Optional — assign the clinic or branch this user primarily works at. | Facultatif — affectez la clinique ou le site où cet utilisateur travaille principalement. | MACHINE_DRAFT | none | branch |  |  |  |
| `admin.assignedClinicsRequiredHint` | Select at least one clinic for clinic administrator or branch manager. | Sélectionnez au moins une clinique pour un administrateur de clinique ou un responsable de site. | MACHINE_DRAFT | none | branch |  |  |  |
| `admin.createUser` | Create user | Créer l’utilisateur | MACHINE_DRAFT | none | none |  |  |  |
| `admin.deactivateUser` | Deactivate | Désactiver | MACHINE_DRAFT | none | none |  |  |  |
| `admin.displayName` | Display name | Nom d’affichage | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUserHrSection` | HR & payroll | RH et paie | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUserHrSectionHint` | Contract type and monthly salary for the linked employee record. Salaries appear automatically in monthly PAYROLL expenses. | Type de contrat et salaire mensuel de la fiche employé liée. Les salaires apparaissent automatiquement dans les dépenses mensuelles PAYROLL. | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUserPasswordMinHint` | Temporary password must be at least 8 characters. | Le mot de passe temporaire doit comporter au moins 8 caractères. | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUserPermissionsShort` | Permissions | Autorisations | MACHINE_DRAFT | none | permission |  |  |  |
| `admin.orgUserRoleAccessHint` | Changing role upgrades or downgrades baseline access. Use the Permissions tab to add or remove extra modules for this person. | Changer de rôle élargit ou restreint l’accès de base. Utilisez l’onglet Autorisations pour ajouter ou retirer des modules supplémentaires pour cette personne. | MACHINE_DRAFT | none | permission, role |  |  |  |
| `admin.orgUserTabAccess` | Permissions & access | Autorisations et accès | MACHINE_DRAFT | none | permission |  |  |  |
| `admin.orgUserTabAccount` | Account & role | Compte et rôle | MACHINE_DRAFT | none | role |  |  |  |
| `admin.orgUsersActiveTab` | Active users | Utilisateurs actifs | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersAllMatchingSelected` | All {{count}} users matching this search are selected. | Les {{count}} utilisateurs correspondant à cette recherche sont sélectionnés. | MACHINE_DRAFT | en:`{{count}}` -> target:`{{count}}` | none |  |  |  |
| `admin.orgUsersArchiveSuccess` | User archived. | Utilisateur archivé. | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersArchivedAt` | Archived | Archivé | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersArchivedTab` | Archived users | Utilisateurs archivés | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersBulkArchive` | Archive selected ({{count}}) | Archiver la sélection ({{count}}) | MACHINE_DRAFT | en:`{{count}}` -> target:`{{count}}` | none |  |  |  |
| `admin.orgUsersBulkDeleteAction` | Delete users | Supprimer les utilisateurs | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersBulkDeleteAllConfirm` | Delete all {{count}} users matching this search? This cannot be undone. | Supprimer tous les {{count}} utilisateurs correspondant à cette recherche ? Cette action est irréversible. | MACHINE_DRAFT | en:`{{count}}` -> target:`{{count}}` | none |  |  |  |
| `admin.orgUsersBulkDeleteConfirm` | Delete {{count}} selected users? This cannot be undone. | Supprimer les {{count}} utilisateurs sélectionnés ? Cette action est irréversible. | MACHINE_DRAFT | en:`{{count}}` -> target:`{{count}}` | none |  |  |  |
| `admin.orgUsersBulkDeletePartial` | Deleted {{deleted}} user(s). {{failed}} could not be deleted: {{details}} | {{deleted}} utilisateur(s) supprimé(s). {{failed}} n’ont pas pu être supprimé(s) : {{details}} | MACHINE_DRAFT | en:`{{deleted}}`, `{{details}}`, `{{failed}}` -> target:`{{deleted}}`, `{{details}}`, `{{failed}}` | none |  |  |  |
| `admin.orgUsersBulkDeleteSuccess` | Deleted {{count}} user(s). | {{count}} utilisateur(s) supprimé(s). | MACHINE_DRAFT | en:`{{count}}` -> target:`{{count}}` | none |  |  |  |
| `admin.orgUsersBulkDeleteTitle` | Delete selected users? | Supprimer les utilisateurs sélectionnés ? | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersClearSelection` | Clear selection | Effacer la sélection | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersCreatedAt` | Created | Créé | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersDeactivateSuccess` | User deactivated. | Utilisateur désactivé. | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersDeactivatedAt` | Deactivated | Désactivé | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersEdit` | Edit user | Modifier l’utilisateur | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersHint` | Manage login accounts, roles, and clinic assignments for your organization. | Gérez les comptes de connexion, les rôles et les affectations aux cliniques de votre organisation. | MACHINE_DRAFT | none | role |  |  |  |
| `admin.orgUsersHrEmployee` | HR employee | Employé RH | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersLegacyApi` | Read-only list — full user management will be available after the API deploy completes. | Liste en lecture seule — la gestion complète des utilisateurs sera disponible une fois le déploiement de l’API terminé. | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersLegacyApiEmpty` | Only {{count}} users found — the API deploy is still rolling out or demo seed has not finished. Refresh in a few minutes after the GitHub Deploy workflow succeeds. | Seulement {{count}} utilisateurs trouvés — le déploiement de l’API est encore en cours ou le jeu de données de démonstration n’est pas terminé. Actualisez dans quelques minutes, une fois le workflow GitHub Deploy réussi. | MACHINE_DRAFT | en:`{{count}}` -> target:`{{count}}` | none |  |  |  |
| `admin.orgUsersNoClinics` | Organization-wide | Toute l’organisation | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersNoEmployee` | Not linked | Non lié | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersNotApplicable` | — | — | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersReactivateSuccess` | User reactivated. | Utilisateur réactivé. | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersRestoreSuccess` | User restored. | Utilisateur restauré. | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersRoleAll` | All roles | Tous les rôles | MACHINE_DRAFT | none | role |  |  |  |
| `admin.orgUsersSearch` | Search users | Rechercher des utilisateurs | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersSearchPh` | Email or display name… | E-mail ou nom d’affichage… | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersSelectAllMatching` | Select all {{count}} matching users | Sélectionner les {{count}} utilisateurs correspondants | MACHINE_DRAFT | en:`{{count}}` -> target:`{{count}}` | none |  |  |  |
| `admin.orgUsersSelectAllPage` | Select all on this page | Tout sélectionner sur cette page | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersSelectAllPrompt` | All {{count}} users on this page are selected. | Les {{count}} utilisateurs de cette page sont sélectionnés. | MACHINE_DRAFT | en:`{{count}}` -> target:`{{count}}` | none |  |  |  |
| `admin.orgUsersSelectRow` | Select user | Sélectionner l’utilisateur | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgWideRoleClinicHint` | This role works across the whole organization — no clinic assignment is required. | Ce rôle s’exerce dans toute l’organisation — aucune affectation à une clinique n’est requise. | MACHINE_DRAFT | none | role |  |  |  |
| `admin.reactivateUser` | Reactivate | Réactiver | MACHINE_DRAFT | none | none |  |  |  |
| `admin.restoreUser` | Restore | Restaurer | MACHINE_DRAFT | none | none |  |  |  |
| `admin.role` | Role | Rôle | MACHINE_DRAFT | none | role |  |  |  |
| `admin.tabOrgUsers` | Organization users | Utilisateurs de l’organisation | MACHINE_DRAFT | none | none |  |  |  |
| `admin.tempPassword` | Temporary password | Mot de passe temporaire | MACHINE_DRAFT | none | none |  |  |  |
| `auth.email` | Email | E-mail | MACHINE_DRAFT | none | none |  |  |  |
| `common.actions` | Actions | Actions | MACHINE_DRAFT | none | none |  |  |  |
| `common.cancel` | Cancel | Annuler | MACHINE_DRAFT | none | none |  |  |  |
| `common.delete` | Delete | Supprimer | MACHINE_DRAFT | none | none |  |  |  |
| `common.edit` | Edit | Modifier | MACHINE_DRAFT | none | none |  |  |  |
| `common.error` | Something went wrong. | Une erreur s'est produite. | MACHINE_DRAFT | none | none |  |  |  |
| `common.loading` | Loading… | Chargement en cours… | MACHINE_DRAFT | none | none |  |  |  |
| `common.save` | Save | Enregistrer | MACHINE_DRAFT | none | none |  |  |  |
| `hr.contractType` | Contract type | Type de contrat | MACHINE_DRAFT | none | none |  |  |  |
| `hr.salaryBase` | Monthly salary ({{currency}}) | Salaire mensuel ({{currency}}) | MACHINE_DRAFT | en:`{{currency}}` -> target:`{{currency}}` | none |  |  |  |
| `hr.salaryCurrency` | Salary currency | Devise du salaire | MACHINE_DRAFT | none | none |  |  |  |
| `hr.salaryCurrencyOrgDefaultHint` | Defaults to the organization currency ({{currency}}). Choose another only when salary is paid in a different currency. | Par défaut, la devise de l'organisation ({{currency}}). N'en choisissez une autre que si le salaire est versé dans une devise différente. | MACHINE_DRAFT | en:`{{currency}}` -> target:`{{currency}}` | none |  |  |  |
| `platform.leaveBlankPassword` | Leave blank to keep current password | Laissez vide pour conserver le mot de passe actuel | MACHINE_DRAFT | none | none |  |  |  |
| `platform.newPasswordOptional` | New password (optional) | Nouveau mot de passe (facultatif) | MACHINE_DRAFT | none | none |  |  |  |

### S06 staff and permissions (admin organisation users panel) — `es` (67 rows, source status `MACHINE_DRAFT`)

| Key | English source | Current target | Source status | Placeholders (en / target) | Journey terms (en) | Reviewer | Date | Decision |
|---|---|---|---|---|---|---|---|---|
| `admin.archiveUser` | Archive | Archivar | MACHINE_DRAFT | none | none |  |  |  |
| `admin.assignedClinics` | Assigned clinics | Clínicas asignadas | MACHINE_DRAFT | none | none |  |  |  |
| `admin.assignedClinicsOptionalHint` | Optional — assign the clinic or branch this user primarily works at. | Opcional — asigne la clínica o sucursal donde este usuario trabaja principalmente. | MACHINE_DRAFT | none | branch |  |  |  |
| `admin.assignedClinicsRequiredHint` | Select at least one clinic for clinic administrator or branch manager. | Seleccione al menos una clínica para un administrador de clínica o un gerente de sucursal. | MACHINE_DRAFT | none | branch |  |  |  |
| `admin.createUser` | Create user | Crear usuario | MACHINE_DRAFT | none | none |  |  |  |
| `admin.deactivateUser` | Deactivate | Desactivar | MACHINE_DRAFT | none | none |  |  |  |
| `admin.displayName` | Display name | Nombre para mostrar | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUserHrSection` | HR & payroll | RR. HH. y nómina | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUserHrSectionHint` | Contract type and monthly salary for the linked employee record. Salaries appear automatically in monthly PAYROLL expenses. | Tipo de contrato y salario mensual del registro de empleado vinculado. Los salarios aparecen automáticamente en los gastos mensuales de PAYROLL. | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUserPasswordMinHint` | Temporary password must be at least 8 characters. | La contraseña temporal debe tener al menos 8 caracteres. | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUserPermissionsShort` | Permissions | Permisos | MACHINE_DRAFT | none | permission |  |  |  |
| `admin.orgUserRoleAccessHint` | Changing role upgrades or downgrades baseline access. Use the Permissions tab to add or remove extra modules for this person. | Cambiar el rol amplía o reduce el acceso base. Use la pestaña Permisos para agregar o quitar módulos adicionales a esta persona. | MACHINE_DRAFT | none | permission, role |  |  |  |
| `admin.orgUserTabAccess` | Permissions & access | Permisos y acceso | MACHINE_DRAFT | none | permission |  |  |  |
| `admin.orgUserTabAccount` | Account & role | Cuenta y rol | MACHINE_DRAFT | none | role |  |  |  |
| `admin.orgUsersActiveTab` | Active users | Usuarios activos | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersAllMatchingSelected` | All {{count}} users matching this search are selected. | Se seleccionaron los {{count}} usuarios que coinciden con esta búsqueda. | MACHINE_DRAFT | en:`{{count}}` -> target:`{{count}}` | none |  |  |  |
| `admin.orgUsersArchiveSuccess` | User archived. | Usuario archivado. | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersArchivedAt` | Archived | Archivado | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersArchivedTab` | Archived users | Usuarios archivados | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersBulkArchive` | Archive selected ({{count}}) | Archivar seleccionados ({{count}}) | MACHINE_DRAFT | en:`{{count}}` -> target:`{{count}}` | none |  |  |  |
| `admin.orgUsersBulkDeleteAction` | Delete users | Eliminar usuarios | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersBulkDeleteAllConfirm` | Delete all {{count}} users matching this search? This cannot be undone. | ¿Eliminar los {{count}} usuarios que coinciden con esta búsqueda? Esta acción no se puede deshacer. | MACHINE_DRAFT | en:`{{count}}` -> target:`{{count}}` | none |  |  |  |
| `admin.orgUsersBulkDeleteConfirm` | Delete {{count}} selected users? This cannot be undone. | ¿Eliminar los {{count}} usuarios seleccionados? Esta acción no se puede deshacer. | MACHINE_DRAFT | en:`{{count}}` -> target:`{{count}}` | none |  |  |  |
| `admin.orgUsersBulkDeletePartial` | Deleted {{deleted}} user(s). {{failed}} could not be deleted: {{details}} | {{deleted}} usuario(s) eliminado(s). No se pudieron eliminar {{failed}}: {{details}} | MACHINE_DRAFT | en:`{{deleted}}`, `{{details}}`, `{{failed}}` -> target:`{{deleted}}`, `{{details}}`, `{{failed}}` | none |  |  |  |
| `admin.orgUsersBulkDeleteSuccess` | Deleted {{count}} user(s). | {{count}} usuario(s) eliminado(s). | MACHINE_DRAFT | en:`{{count}}` -> target:`{{count}}` | none |  |  |  |
| `admin.orgUsersBulkDeleteTitle` | Delete selected users? | ¿Eliminar los usuarios seleccionados? | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersClearSelection` | Clear selection | Borrar selección | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersCreatedAt` | Created | Creado | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersDeactivateSuccess` | User deactivated. | Usuario desactivado. | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersDeactivatedAt` | Deactivated | Desactivado | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersEdit` | Edit user | Editar usuario | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersHint` | Manage login accounts, roles, and clinic assignments for your organization. | Administre las cuentas de acceso, los roles y las asignaciones de clínicas de su organización. | MACHINE_DRAFT | none | role |  |  |  |
| `admin.orgUsersHrEmployee` | HR employee | Empleado de RR. HH. | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersLegacyApi` | Read-only list — full user management will be available after the API deploy completes. | Lista de solo lectura — la administración completa de usuarios estará disponible cuando termine el despliegue de la API. | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersLegacyApiEmpty` | Only {{count}} users found — the API deploy is still rolling out or demo seed has not finished. Refresh in a few minutes after the GitHub Deploy workflow succeeds. | Solo se encontraron {{count}} usuarios — el despliegue de la API aún está en curso o los datos de demostración no han terminado. Actualice en unos minutos, cuando el flujo de trabajo GitHub Deploy termine correctamente. | MACHINE_DRAFT | en:`{{count}}` -> target:`{{count}}` | none |  |  |  |
| `admin.orgUsersNoClinics` | Organization-wide | Toda la organización | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersNoEmployee` | Not linked | Sin vincular | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersNotApplicable` | — | — | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersReactivateSuccess` | User reactivated. | Usuario reactivado. | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersRestoreSuccess` | User restored. | Usuario restaurado. | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersRoleAll` | All roles | Todos los roles | MACHINE_DRAFT | none | role |  |  |  |
| `admin.orgUsersSearch` | Search users | Buscar usuarios | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersSearchPh` | Email or display name… | Correo electrónico o nombre para mostrar… | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersSelectAllMatching` | Select all {{count}} matching users | Seleccionar los {{count}} usuarios coincidentes | MACHINE_DRAFT | en:`{{count}}` -> target:`{{count}}` | none |  |  |  |
| `admin.orgUsersSelectAllPage` | Select all on this page | Seleccionar todo en esta página | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgUsersSelectAllPrompt` | All {{count}} users on this page are selected. | Se seleccionaron los {{count}} usuarios de esta página. | MACHINE_DRAFT | en:`{{count}}` -> target:`{{count}}` | none |  |  |  |
| `admin.orgUsersSelectRow` | Select user | Seleccionar usuario | MACHINE_DRAFT | none | none |  |  |  |
| `admin.orgWideRoleClinicHint` | This role works across the whole organization — no clinic assignment is required. | Este rol actúa en toda la organización — no se requiere asignar una clínica. | MACHINE_DRAFT | none | role |  |  |  |
| `admin.reactivateUser` | Reactivate | Reactivar | MACHINE_DRAFT | none | none |  |  |  |
| `admin.restoreUser` | Restore | Restaurar | MACHINE_DRAFT | none | none |  |  |  |
| `admin.role` | Role | Rol | MACHINE_DRAFT | none | role |  |  |  |
| `admin.tabOrgUsers` | Organization users | Usuarios de la organización | MACHINE_DRAFT | none | none |  |  |  |
| `admin.tempPassword` | Temporary password | Contraseña temporal | MACHINE_DRAFT | none | none |  |  |  |
| `auth.email` | Email | Correo electrónico | MACHINE_DRAFT | none | none |  |  |  |
| `common.actions` | Actions | Acciones | MACHINE_DRAFT | none | none |  |  |  |
| `common.cancel` | Cancel | Cancelar | MACHINE_DRAFT | none | none |  |  |  |
| `common.delete` | Delete | Eliminar | MACHINE_DRAFT | none | none |  |  |  |
| `common.edit` | Edit | Editar | MACHINE_DRAFT | none | none |  |  |  |
| `common.error` | Something went wrong. | Ocurrió un error. | MACHINE_DRAFT | none | none |  |  |  |
| `common.loading` | Loading… | Cargando… | MACHINE_DRAFT | none | none |  |  |  |
| `common.save` | Save | Guardar | MACHINE_DRAFT | none | none |  |  |  |
| `hr.contractType` | Contract type | Tipo de contrato | MACHINE_DRAFT | none | none |  |  |  |
| `hr.salaryBase` | Monthly salary ({{currency}}) | Sueldo mensual ({{currency}}) | MACHINE_DRAFT | en:`{{currency}}` -> target:`{{currency}}` | none |  |  |  |
| `hr.salaryCurrency` | Salary currency | Moneda del sueldo | MACHINE_DRAFT | none | none |  |  |  |
| `hr.salaryCurrencyOrgDefaultHint` | Defaults to the organization currency ({{currency}}). Choose another only when salary is paid in a different currency. | Por defecto, la moneda de la organización ({{currency}}). Elija otra solo cuando el sueldo se pague en una moneda distinta. | MACHINE_DRAFT | en:`{{currency}}` -> target:`{{currency}}` | none |  |  |  |
| `platform.leaveBlankPassword` | Leave blank to keep current password | Déjelo en blanco para mantener la contraseña actual | MACHINE_DRAFT | none | none |  |  |  |
| `platform.newPasswordOptional` | New password (optional) | Nueva contraseña (opcional) | MACHINE_DRAFT | none | none |  |  |  |
