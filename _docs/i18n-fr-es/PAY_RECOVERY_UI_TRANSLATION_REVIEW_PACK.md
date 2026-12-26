# Pay recovery UI translation review pack (W585-K6)

**Nothing in this pack is a review.** Every row's Reviewer, Date and Decision columns are intentionally empty. This script and document review, edit or approve **no** string, and set **no** string to reviewed. No source catalogue was modified.

## 1. Source SHAs and retrieval (immutable `git show <sha>:<path>`)

All catalogue content was read via `git show <full-sha>:<path>` at the exact `origin/main` commit recorded below. Regenerate with `node scripts/pay-recovery-translation-pack.mjs --write _docs/i18n-fr-es/PAY_RECOVERY_UI_TRANSLATION_REVIEW_PACK.md` (output is deterministic: no timestamps inside the file, sorted keys and terms).

| Surface | Repo | Recorded `origin/main` SHA | Source files | Source status basis |
|---|---|---|---|---|
| Clinic web (`apps/web` ProviderPayRecoveryPage) | `mshall/kiorly-clinic` | `7ed3f4448a0cd48b2d1e97e95299ee036b9996ca` | `apps/web/src/features/pay-recovery/pay-recovery-strings.{en,ar,fr,es}.json`<br>`apps/web/src/features/pay-recovery/pay-recovery-i18n.ts` | pay-recovery-i18n.ts labels fr and es chunks `MACHINE_DRAFT`; ar and en carry no review-status label in that source file (PR #700 context reported machine-drafted strings; reviewer must verify ar as well) |
| Business mobile (`kiorly-business-mobile` provider recovery labels) | `mshall/kiorly-business-mobile` | `9263fb488ac09a66c15d6556708a1b47338fc778` | `src/lib/providerPayLabels.ts` | source exports `PROVIDER_PAY_LABELS_REVIEW_STATUS` explicitly (all four locales `MACHINE_DRAFT`) |
| Marketplace ops (`apps/ops` pay-recovery screens) | `mshall/kiorly-marketplace` | `c0007b1aba819e33d19606c638771ded4b1aaf89` | `apps/ops/src/i18n/payRecovery.json`<br>`apps/ops/src/i18n/fr/payRecovery.json`<br>`apps/ops/src/i18n/es/payRecovery.json`<br>`apps/ops/src/i18n/contract.ts` | source `BUNDLE_REVIEW_STATUS` in contract.ts is bundle-level (`ar: SOURCE_APPROVED`, `fr/es: MACHINE_DRAFT`); U11 PR #583 added payRecovery strings later and reported them machine-drafted, so ar needs reviewer attention despite bundle label — shown exactly as source states |

## 2. Who must review (qualification gate)

- Reviewer must be a **qualified human reviewer in financial and legal terminology** for the target language: **Arabic** financial and legal terminology, **French** financial and legal terminology and **Spanish** financial and legal terminology (one qualified person per language or joint sign-off per row).
- Review is class F financial/legal copy: machine review is never human review. Reviewer enters name/handle in **Reviewer**, UTC date in **Date** and explicit decision (`APPROVE` or `CHANGE: ...`) in **Decision** directly in source files later through their own PR — never by flipping a status here. Terms in section 3 let the reviewer confirm each financial/legal term once per surface before reviewing rows.

## 3. Key-count summary and independent second-method count

Method A is `Object.keys` in this script; Method B is `jq length` run on the same SHA's language JSON. Both numbers are shown and must be equal. `missing` counts English keys absent in target (rendered as rows with `MISSING_KEY_IN_TARGET`); `extra` counts target-only keys.

| Surface | Language | en Object.keys (A) | en jq length (B) | target Object.keys (A) | target jq length (B) | missing | extra | Source status for language |
|---|---|---|---|---|---|---|---|---|
| Clinic web (`apps/web` ProviderPayRecoveryPage) | `ar` | 83 | 83 | 83 | 83 | 0 | 0 | not stated in source file |
| Clinic web (`apps/web` ProviderPayRecoveryPage) | `fr` | 83 | 83 | 83 | 83 | 0 | 0 | MACHINE_DRAFT |
| Clinic web (`apps/web` ProviderPayRecoveryPage) | `es` | 83 | 83 | 83 | 83 | 0 | 0 | MACHINE_DRAFT |
| Business mobile (`kiorly-business-mobile` provider recovery labels) | `ar` | 73 | 73 | 73 | 73 | 0 | 0 | MACHINE_DRAFT |
| Business mobile (`kiorly-business-mobile` provider recovery labels) | `fr` | 73 | 73 | 73 | 73 | 0 | 0 | MACHINE_DRAFT |
| Business mobile (`kiorly-business-mobile` provider recovery labels) | `es` | 73 | 73 | 73 | 73 | 0 | 0 | MACHINE_DRAFT |
| Marketplace ops (`apps/ops` pay-recovery screens) | `ar` | 115 | 115 | 115 | 115 | 0 | 0 | SOURCE_APPROVED |
| Marketplace ops (`apps/ops` pay-recovery screens) | `fr` | 115 | 115 | 115 | 115 | 0 | 0 | MACHINE_DRAFT |
| Marketplace ops (`apps/ops` pay-recovery screens) | `es` | 115 | 115 | 115 | 115 | 0 | 0 | MACHINE_DRAFT |

## 4. Financial and legal term glossary (current translations used on matching keys)

### Clinic web (`apps/web` ProviderPayRecoveryPage)

| Term (en) | Keys containing term | Current ar strings used | Current fr strings used | Current es strings used |
|---|---|---|---|---|
| `appeal` | `appealTitle`, `submitAppealAction` | إرسال الاستئناف للمراجعة<br>طلب استئناف | Demande de recours<br>Envoyer le recours en revue | Enviar apelación a revisión<br>Solicitud de apelación |
| `available` | `bucketAvail`, `notIntegratedBanner` | المتاح<br>تكامل خدمة الدفع لهذه النظرة غير متصل بعد. تبقى عروض المدفوعات الحالية متاحة أدناه ولا تُرسل أي عملية إلى الخادم. | Disponible<br>L'intégration du service de paiement pour cette vue n'est pas encore connectée. Vos vues de paiement existantes restent disponibles ci-dessous et aucune action n'est envoyée. | Disponible<br>La integración del servicio de pago para esta vista aún no está conectada. Sus vistas de pago existentes siguen disponibles abajo y no se envía ninguna acción. |
| `balance` | `subtitle`, `tabOverview`, `title` | أرصدتك ومدفوعاتك القادمة مع الاستقطاعات وجدول السداد والحجوزات وكشوف الحساب ونماذج الدعم لمؤسستك فقط.<br>الأرصدة<br>نظرة مالية على أرصدة واسترداد المقدم | Soldes<br>Vos soldes, paiements à venir avec retenues, calendrier de recouvrement, blocages, relevés et formulaires de support pour votre seule organisation.<br>Vue des soldes et des recouvrements du fournisseur | Saldos<br>Sus saldos, pagos próximos con retenciones, calendario de recuperación, bloqueos, estados de cuenta y formularios de soporte solo para su organización.<br>Vista de saldos y recuperación del proveedor |
| `deduction` | `deductionCol`, `subtitle`, `upcomingTitle` | أرصدتك ومدفوعاتك القادمة مع الاستقطاعات وجدول السداد والحجوزات وكشوف الحساب ونماذج الدعم لمؤسستك فقط.<br>الاستقطاع<br>المدفوعات القادمة مع الاستقطاعات | Paiements à venir avec retenues<br>Retenue<br>Vos soldes, paiements à venir avec retenues, calendrier de recouvrement, blocages, relevés et formulaires de support pour votre seule organisation. | Deducción<br>Pagos próximos con deducciones<br>Sus saldos, pagos próximos con retenciones, calendario de recuperación, bloqueos, estados de cuenta y formularios de soporte solo para su organización. |
| `dispute` | `disputeTitle`, `submitDisputeAction` | إرسال الاعتراض للمراجعة<br>اعتراض مالي | Contestation financière<br>Envoyer la contestation en revue | Disputa financiera<br>Enviar disputa a revisión |
| `hold` | `bucketHeld`, `holdStActive`, `optHoldReview`, `subtitle`, `tabHolds` | أرصدتك ومدفوعاتك القادمة مع الاستقطاعات وجدول السداد والحجوزات وكشوف الحساب ونماذج الدعم لمؤسستك فقط.<br>الحجوزات<br>تحت الحجز<br>طلب مراجعة حجز<br>محجوز | Blocages<br>Bloqué<br>Demande de revue de blocage<br>Vos soldes, paiements à venir avec retenues, calendrier de recouvrement, blocages, relevés et formulaires de support pour votre seule organisation. | Bloqueado<br>Bloqueos<br>Solicitud de revisión de bloqueo<br>Sus saldos, pagos próximos con retenciones, calendario de recuperación, bloqueos, estados de cuenta y formularios de soporte solo para su organización. |
| `negative` | `bucketNegative` | سالب | Négatif | Negativo |
| `payout` | `flagOffText`, `grossCol`, `linkExistingPayouts`, `notIntegratedBanner`, `subtitle`, `upcomingTitle` | أرصدتك ومدفوعاتك القادمة مع الاستقطاعات وجدول السداد والحجوزات وكشوف الحساب ونماذج الدعم لمؤسستك فقط.<br>افتح عروض المدفوعات والسداد الحالية<br>المدفوعات القادمة مع الاستقطاعات<br>تكامل خدمة الدفع لهذه النظرة غير متصل بعد. تبقى عروض المدفوعات الحالية متاحة أدناه ولا تُرسل أي عملية إلى الخادم.<br>مبلغ الدفعة<br>هذه النظرة متوقفة بمفتاح الميزة. عروض المدفوعات والسداد الحالية لم تتغير ولم تُحذف أي بيانات. | Cette vue est désactivée par son commutateur. Les vues de paiement existantes restent inchangées et aucune donnée n'est supprimée.<br>L'intégration du service de paiement pour cette vue n'est pas encore connectée. Vos vues de paiement existantes restent disponibles ci-dessous et aucune action n'est envoyée.<br>Montant du versement<br>Ouvrir les vues de paiement et versement existantes<br>Paiements à venir avec retenues<br>Vos soldes, paiements à venir avec retenues, calendrier de recouvrement, blocages, relevés et formulaires de support pour votre seule organisation. | Abrir las vistas de pago y cobro existentes<br>Esta vista está desactivada por su interruptor. Las vistas de pago existentes no cambian y no se elimina ningún dato.<br>Importe del pago<br>La integración del servicio de pago para esta vista aún no está conectada. Sus vistas de pago existentes siguen disponibles abajo y no se envía ninguna acción.<br>Pagos próximos con deducciones<br>Sus saldos, pagos próximos con retenciones, calendario de recuperación, bloqueos, estados de cuenta y formularios de soporte solo para su organización. |
| `pending` | `bucketPending` | قيد المعالجة | En attente | Pendiente |
| `recovery` | `subtitle`, `tabRecoveries`, `title` | أرصدتك ومدفوعاتك القادمة مع الاستقطاعات وجدول السداد والحجوزات وكشوف الحساب ونماذج الدعم لمؤسستك فقط.<br>جدول السداد<br>نظرة مالية على أرصدة واسترداد المقدم | Calendrier de recouvrement<br>Vos soldes, paiements à venir avec retenues, calendrier de recouvrement, blocages, relevés et formulaires de support pour votre seule organisation.<br>Vue des soldes et des recouvrements du fournisseur | Calendario de recuperación<br>Sus saldos, pagos próximos con retenciones, calendario de recuperación, bloqueos, estados de cuenta y formularios de soporte solo para su organización.<br>Vista de saldos y recuperación del proveedor |
| `reference` | `errorSubjectRef`, `refCol`, `subjectInputLabel`, `subjectPlaceholder` | أدخل مرجع العنصر<br>أدخل مرجع عنصر صالحاً من الحروف أو الأرقام أو الشرطات، وليس أرقاماً فقط<br>المرجع<br>مرجع العنصر | Référence<br>Référence de l'élément<br>Saisissez la référence de l'élément<br>Saisissez une référence valide en lettres, chiffres, tirets ou traits de soulignement, pas uniquement des chiffres | Introduzca la referencia del elemento<br>Introduzca una referencia válida con letras, números, guiones o guiones bajos, no solo números<br>Referencia<br>Referencia del elemento |
| `reserve` | `bucketReserved` | محجوز مؤقتاً | Réservé | Reservado |
| `statement` | `downloadAction`, `subtitle`, `tabAccountDocs` | أرصدتك ومدفوعاتك القادمة مع الاستقطاعات وجدول السداد والحجوزات وكشوف الحساب ونماذج الدعم لمؤسستك فقط.<br>تنزيل كشف الحساب<br>كشوف الحساب | Relevés<br>Télécharger le relevé<br>Vos soldes, paiements à venir avec retenues, calendrier de recouvrement, blocages, relevés et formulaires de support pour votre seule organisation. | Descargar estado de cuenta<br>Estados de cuenta<br>Sus saldos, pagos próximos con retenciones, calendario de recuperación, bloqueos, estados de cuenta y formularios de soporte solo para su organización. |
| `validation` | `gateActiveLabel`, `gateActiveNote`, `gateInactiveLabel`, `gateInactiveNote`, `holdsRuleNote`, `noticeValidated`, `ruleGateTitle` | النموذج معتمد<br>تبقى العمليات المحركة للأموال متوقفة إلى أن يُسجّل الاعتماد المؤهل لبلدك. لا تُستخدم قيم أي بلد آخر.<br>ترى حالة محايدة ما لم يفصح قالب إشعار معتمد عن الفئة والسبب في سوقك.<br>حالة الاعتماد القانوني لسوقك<br>معايير بلدك معتمدة.<br>معتمدة<br>معطلة حتى الاعتماد | Inactif jusqu'à validation<br>Les opérations financières restent inactives jusqu'à enregistrement d'une validation qualifiée pour votre pays. Aucune valeur d'un autre pays n'est utilisée.<br>Les paramètres de votre pays sont validés.<br>Modèle validé<br>Statut de validation légale pour votre marché<br>Validé<br>Vous voyez un statut neutre sauf si un modèle d'avis validé divulgue la classe et le motif pour votre marché. | Estado de validación legal para su mercado<br>Inactivo hasta validar<br>Las operaciones que mueven dinero siguen inactivas hasta registrar validación cualificada para su país. No se usan valores de otro país.<br>Los parámetros de su país están validados.<br>Plantilla validada<br>Validado<br>Ve un estado neutral salvo que una plantilla de aviso validada revele la clase y el motivo para su mercado. |

### Business mobile (`kiorly-business-mobile` provider recovery labels)

| Term (en) | Keys containing term | Current ar strings used | Current fr strings used | Current es strings used |
|---|---|---|---|---|
| `appeal` | `appealTitle`, `submitAppeal` | إرسال الاستئناف<br>استئناف | Envoyer le recours<br>Recours | Apelación<br>Enviar apelación |
| `available` | `bucketAvail` | المتاح | Disponible | Disponible |
| `balance` | `menuHint`, `subtitle`, `title` | أرصدة مؤسستك ومدفوعاتك وجدول السداد والحجوزات وكشوف الحساب وطلبات الدعم.<br>عرض الأرصدة وجدول السداد والحجوزات وطلبات الدعم<br>نظرة الأرصدة والاسترداد | Aperçu des soldes et recouvrements<br>Consulter soldes, calendrier, blocages et demandes<br>Soldes de votre organisation, versements, calendrier de recouvrement, blocages, relevés et demandes de support. | Resumen de saldos y recuperación<br>Saldos de su organización, pagos, calendario de recuperación, bloqueos, estados de cuenta y solicitudes de soporte.<br>Ver saldos, calendario, bloqueos y solicitudes |
| `deduction` | `deductionCol` | الاستقطاع | retenue | deducción |
| `dispute` | `disputeTitle`, `submitDispute` | إرسال الاعتراض<br>اعتراض مالي | Contestation financière<br>Envoyer la contestation | Disputa financiera<br>Enviar disputa |
| `hold` | `bucketHeld`, `holdStActive`, `holdsTitle`, `menuHint`, `optHoldReview`, `subtitle` | أرصدة مؤسستك ومدفوعاتك وجدول السداد والحجوزات وكشوف الحساب وطلبات الدعم.<br>الحجوزات<br>تحت الحجز<br>عرض الأرصدة وجدول السداد والحجوزات وطلبات الدعم<br>محجوز<br>مراجعة حجز | Blocages<br>Bloqué<br>Consulter soldes, calendrier, blocages et demandes<br>Revue de blocage<br>Soldes de votre organisation, versements, calendrier de recouvrement, blocages, relevés et demandes de support. | Bloqueado<br>Bloqueos<br>Revisión de bloqueo<br>Saldos de su organización, pagos, calendario de recuperación, bloqueos, estados de cuenta y solicitudes de soporte.<br>Ver saldos, calendario, bloqueos y solicitudes |
| `negative` | `bucketNegative` | سالب | Négatif | Negativo |
| `payout` | `flagOffText`, `linkExisting`, `notIntegratedBanner`, `payoutsTitle`, `subtitle` | أرصدة مؤسستك ومدفوعاتك وجدول السداد والحجوزات وكشوف الحساب وطلبات الدعم.<br>افتح شاشة المدفوعات الحالية للتفاصيل<br>المدفوعات القادمة<br>هذه النظرة غير متصلة بخدمة الدفع بعد. عروض المدفوعات الحالية ما زالت تعمل ولم يُرسل أي شيء.<br>هذه النظرة متوقفة بمفتاح الميزة. عروض المدفوعات الحالية والبيانات لم تتغير. | Cette vue est désactivée par son commutateur. Les vues et données de paiement existantes sont inchangées.<br>Cette vue n'est pas encore reliée au service de paiement. Vos vues de paiement actuelles fonctionnent toujours et rien n'a été envoyé.<br>Ouvrir l'écran de paiement existant<br>Soldes de votre organisation, versements, calendrier de recouvrement, blocages, relevés et demandes de support.<br>Versements à venir | Abrir la pantalla de pagos existente<br>Esta vista aún no está conectada al servicio de pago. Sus vistas de pago actuales funcionan y no se envió nada.<br>Esta vista está desactivada por su interruptor. Las vistas y datos de pago existentes no cambian.<br>Pagos próximos<br>Saldos de su organización, pagos, calendario de recuperación, bloqueos, estados de cuenta y solicitudes de soporte. |
| `pending` | `bucketPending` | قيد المعالجة | En attente | Pendiente |
| `recovery` | `menuHint`, `recoveriesTitle`, `subtitle`, `title` | أرصدة مؤسستك ومدفوعاتك وجدول السداد والحجوزات وكشوف الحساب وطلبات الدعم.<br>جدول السداد<br>عرض الأرصدة وجدول السداد والحجوزات وطلبات الدعم<br>نظرة الأرصدة والاسترداد | Aperçu des soldes et recouvrements<br>Calendrier de recouvrement<br>Consulter soldes, calendrier, blocages et demandes<br>Soldes de votre organisation, versements, calendrier de recouvrement, blocages, relevés et demandes de support. | Calendario de recuperación<br>Resumen de saldos y recuperación<br>Saldos de su organización, pagos, calendario de recuperación, bloqueos, estados de cuenta y solicitudes de soporte.<br>Ver saldos, calendario, bloqueos y solicitudes |
| `reference` | `errorRef`, `subjectLabel`, `subjectPlaceholder` | أدخل المرجع<br>أدخل مرجعاً صالحاً من الحروف والأرقام، وليس أرقاماً فقط<br>مرجع العنصر | Référence de l'élément<br>Saisir la référence<br>Saisissez une référence valide avec lettres et chiffres, pas uniquement des chiffres | Introduzca referencia<br>Introduzca una referencia válida con letras y números, no solo números<br>Referencia del elemento |
| `reserve` | `bucketReserved` | محجوز مؤقتاً | Réservé | Reservado |
| `statement` | `downloadAction`, `statementsTitle`, `subtitle` | أرصدة مؤسستك ومدفوعاتك وجدول السداد والحجوزات وكشوف الحساب وطلبات الدعم.<br>تنزيل كشف الحساب<br>كشوف الحساب | Relevés<br>Soldes de votre organisation, versements, calendrier de recouvrement, blocages, relevés et demandes de support.<br>Télécharger le relevé | Descargar estado<br>Estados de cuenta<br>Saldos de su organización, pagos, calendario de recuperación, bloqueos, estados de cuenta y solicitudes de soporte. |
| `validation` | `gateActive`, `gateActiveNote`, `gateInactive`, `gateInactiveNote`, `gateTitle`, `holdsNote`, `noticeValidated` | إشعار معتمد<br>العمليات المحركة للأموال تبقى متوقفة حتى تسجيل اعتماد بلدك فقط.<br>تظهر الفئة والسبب من قالب إشعار معتمد فقط.<br>حالة الاعتماد القانوني<br>معايير بلدك معتمدة.<br>معتمدة<br>معطلة حتى الاعتماد | Avis validé<br>Inactif jusqu'à validation<br>La classe et le motif viennent uniquement d'un modèle validé.<br>Les opérations financières restent inactives jusqu'à validation de votre pays uniquement.<br>Les paramètres de votre pays sont validés.<br>Statut de validation légale<br>Validé | Aviso validado<br>Estado de validación legal<br>Inactivo hasta validar<br>La clase y el motivo solo provienen de una plantilla validada.<br>Las operaciones con dinero siguen inactivas hasta registrar validación de su país únicamente.<br>Los parámetros de su país están validados.<br>Validado |

### Marketplace ops (`apps/ops` pay-recovery screens)

| Term (en) | Keys containing term | Current ar strings used | Current fr strings used | Current es strings used |
|---|---|---|---|---|
| `approval` | `approvalIdCol`, `approvalKindCol`, `approvalsMakerLabel`, `approvalsNote`, `approveAction`, `dialogDescription`, `polApproved`, `reasonSelfApproval`, `subtitle`, `tabApprovals`, `trailMakerChecker` | اعتماد<br>السياسات والمعايير والمطالبات والحجوزات والموافقات وسجل التدقيق مع بقاء المعايير القانونية غير المعتمدة معطلة.<br>الموافقات<br>سجل الاعتماد<br>قاعدة الاعتماد<br>لا يمكن لمقدم الطلب اعتماد طلبه بنفسه. وتخضع موافقات تحريك الأموال لبوابة المعايير القانونية أيضًا.<br>متوقف لأن مقدم الطلب لا يعتمد طلبه بنفسه<br>مرجع الموافقة<br>معتمد<br>نوع الموافقة<br>ينشئ هذا الإجراء اقتراح مراجعة ثنائية فقط. لا يُنفّذ شيء دون الاعتماد المطلوب والبوابة المفعّلة. | Approbations<br>Approuver<br>Approuvé<br>Bloqué car le proposeur ne peut pas s'auto-approuver<br>Cette action crée uniquement une proposition à double contrôle. Rien ne s'exécute sans l'approbation requise et une barrière active.<br>Piste d'approbation<br>Politiques, paramètres, réclamations, blocages, approbations et piste d'audit avec paramètres légaux non validés maintenus inactifs.<br>Règle d'approbation<br>Référence d'approbation<br>Type d'approbation<br>Un proposeur ne peut pas approuver ses propres demandes. Les approbations financières respectent aussi la barrière des paramètres légaux. | Aprobaciones<br>Aprobado<br>Aprobar<br>Bloqueado porque el solicitante no puede autoaprobarse<br>El solicitante no puede aprobar sus propias solicitudes. Las aprobaciones que mueven dinero también respetan la barrera de parámetros legales.<br>Esta acción crea solo una propuesta de doble control. Nada se ejecuta sin la aprobación requerida y una barrera activa.<br>Pista de aprobación<br>Políticas, parámetros, reclamaciones, retenciones, aprobaciones y pista de auditoría con parámetros legales no validados inactivos.<br>Referencia de aprobación<br>Regla de aprobación<br>Tipo de aprobación |
| `available` | `na` | غير متوفر | Non disponible | No disponible |
| `dispute` | `holdClassDispute` | فئة حجز نزاع | Classe de blocage litigieux | Clase de retención por disputa |
| `hold` | `exposureHolds`, `flagOffHolds`, `holdClassCol`, `holdClassDispute`, `holdClassRegulatory`, `holdClassRisk`, `holdCount`, `holdIdCol`, `reviewHoldAction`, `subtitle`, `tabHolds`, `tabsAria`, `title` | أقسام الاسترداد والحجوزات<br>إجمالي الحجوزات<br>الحجوزات<br>السياسات والمعايير والمطالبات والحجوزات والموافقات وسجل التدقيق مع بقاء المعايير القانونية غير المعتمدة معطلة.<br>حوكمة الاسترداد المالي والحجوزات<br>فئة الحجز<br>فئة حجز تنظيمية<br>فئة حجز مراجعة مخاطر<br>فئة حجز نزاع<br>مراجعة الحجز<br>مرجع الحجز<br>مفتاح أتمتة الحجز متوقف. المراجعة ما زالت متاحة والحجوزات المخزنة لم تُمس. | Blocages<br>Classe de blocage<br>Classe de blocage litigieux<br>Classe de blocage risque<br>Classe de blocage réglementaire<br>Examiner le blocage<br>Gouvernance des recouvrements et des blocages<br>Le commutateur d'automatisation des blocages est désactivé. La revue reste possible et les blocages stockés restent intacts.<br>Politiques, paramètres, réclamations, blocages, approbations et piste d'audit avec paramètres légaux non validés maintenus inactifs.<br>Référence du blocage<br>Sections de recouvrement et de blocage<br>Total bloqué | Clase de retención<br>Clase de retención por disputa<br>Clase de retención por riesgo<br>Clase de retención regulatoria<br>El interruptor de automatización de retenciones está apagado. La revisión sigue disponible y las retenciones guardadas no se tocan.<br>Gobernanza de recuperación y retenciones<br>Políticas, parámetros, reclamaciones, retenciones, aprobaciones y pista de auditoría con parámetros legales no validados inactivos.<br>Referencia de retención<br>Retenciones<br>Revisar retención<br>Secciones de recuperación y retenciones<br>Total retenido |
| `pending` | `paramPendingReview`, `polPendingValidation`, `stPending` | بانتظار الاعتماد<br>بانتظار المراجعة القانونية<br>قيد الانتظار | En attente<br>En attente de revue juridique<br>En attente de validation | Pendiente<br>Pendiente de revisión jurídica<br>Pendiente de validación |
| `reconciliation` | `reconPendingBadge`, `reconPendingNote`, `tabReconciliation` | المطابقة<br>تتطلب مطابقة السجل نقطة نهاية تقارير الخادم. لا يُعرض تأكيد توازن قبل التحقق منه.<br>لم تتم المطابقة بعد | Le rapprochement comptable nécessite le service de rapport du serveur. Aucun équilibre n'est annoncé avant vérification.<br>Pas encore rapproché<br>Rapprochement | Conciliación<br>La conciliación contable necesita el servicio de informes del servidor. No se muestra ningún equilibrio antes de verificarlo.<br>Sin conciliar todavía |
| `recovery` | `flagOffRecovery`, `previewBanner`, `tabsAria`, `title` | أقسام الاسترداد والحجوزات<br>تُعرض بيانات تجريبية. واجهات الاسترداد الحية غير متصلة بعد، ولا تُرسل أي عملية فعلية.<br>حوكمة الاسترداد المالي والحجوزات<br>مفتاح الاسترداد متوقف. أُخفيت إجراءات الاسترداد الجديدة ولم تُمس السجلات الموجودة. | Données d'aperçu affichées. Les services de recouvrement réels ne sont pas encore connectés et aucune opération réelle n'est envoyée.<br>Gouvernance des recouvrements et des blocages<br>Le commutateur de recouvrement est désactivé. Les nouvelles actions sont masquées et les enregistrements existants restent intacts.<br>Sections de recouvrement et de blocage | El interruptor de recuperación está apagado. Las nuevas acciones se ocultan y los registros existentes no se tocan.<br>Gobernanza de recuperación y retenciones<br>Se muestran datos de vista previa. Los servicios reales de recuperación aún no están conectados y no se envía ninguna operación real.<br>Secciones de recuperación y retenciones |
| `reference` | `approvalIdCol`, `claimIdCol`, `counselRefCol`, `holdIdCol`, `searchPlaceholder` | صفِّ حسب المرجع أو البلد<br>مرجع الحجز<br>مرجع المستشار<br>مرجع المطالبة<br>مرجع الموافقة | Filtrer par référence ou par pays<br>Référence d'approbation<br>Référence de réclamation<br>Référence du blocage<br>Référence du conseil | Filtrar por referencia o país<br>Referencia de aprobación<br>Referencia de asesoría<br>Referencia de reclamación<br>Referencia de retención |
| `validation` | `gateActiveNote`, `gateInactiveNote`, `moneyBlockedExplain`, `paramValidated`, `paramValidationCol`, `polPendingValidation`, `polValidated`, `reasonGateInactive`, `subtitle` | السياسات والمعايير والمطالبات والحجوزات والموافقات وسجل التدقيق مع بقاء المعايير القانونية غير المعتمدة معطلة.<br>بانتظار الاعتماد<br>تبقى العمليات المحركة للأموال متوقفة إلى أن يُسجّل الاعتماد المؤهل لكل معيار مطلوب.<br>تتطلب الإجراءات المحركة للأموال بوابة معايير معتمدة ومفعّلة ومفتاح ميزة مفعّل وخدمة تنفيذ متصلة.<br>تم التحقق منه<br>حالة الاعتماد<br>متوقف لأن المعايير غير معتمدة<br>معايير هذا البلد معتمدة وضمن تواريخ سريانها.<br>معتمد | Bloqué car les paramètres ne sont pas validés<br>En attente de validation<br>Les actions qui déplacent de l'argent exigent une barrière de paramètres validés et active, un commutateur actif et un service d'action connecté.<br>Les opérations financières restent bloquées tant que chaque paramètre requis n'a pas une validation qualifiée enregistrée.<br>Les paramètres de ce pays sont validés et dans leurs dates de validité.<br>Politiques, paramètres, réclamations, blocages, approbations et piste d'audit avec paramètres légaux non validés maintenus inactifs.<br>Validé<br>Vérifié<br>État de validation | Bloqueado porque los parámetros no están validados<br>Estado de validación<br>Las acciones que mueven dinero requieren una barrera de parámetros validada y activa, interruptor activo y servicio de acciones conectado.<br>Las operaciones que mueven dinero siguen bloqueadas hasta que se registre validación cualificada de cada parámetro obligatorio.<br>Los parámetros de este país están validados y dentro de sus fechas de vigencia.<br>Pendiente de validación<br>Políticas, parámetros, reclamaciones, retenciones, aprobaciones y pista de auditoría con parámetros legales no validados inactivos.<br>Validado<br>Verificado |

## 5. Per-surface, per-language key review sheets (review columns intentionally empty)

### Clinic web (`apps/web` ProviderPayRecoveryPage) — `ar` (83 rows, source status `not stated in source file`)

| Key | English source | Current target | Source status | Placeholders (en / target) | Financial/legal terms (en) | Reviewer | Date | Decision |
|---|---|---|---|---|---|---|---|---|
| `actionFailed` | Request was not accepted by service | لم تقبل الخدمة الطلب | not stated in source file | none | none |  |  |  |
| `actionNotIntegrated` | Not integrated yet. The payment service endpoint is not connected, so nothing was sent and nothing changed. | غير متكامل بعد. نقطة اتصال خدمة الدفع غير متصلة، لذلك لم يُرسل شيء ولم يتغير شيء. | not stated in source file | none | none |  |  |  |
| `actionSuccess` | Request accepted by service | قبلت الخدمة الطلب | not stated in source file | none | none |  |  |  |
| `actionsCol` | Actions | الإجراءات | not stated in source file | none | none |  |  |  |
| `amountCol` | Amount | المبلغ | not stated in source file | none | none |  |  |  |
| `appealTitle` | Appeal request | طلب استئناف | not stated in source file | none | appeal |  |  |  |
| `authorOps` | Finance support | دعم الشؤون المالية | not stated in source file | none | none |  |  |  |
| `authorProvider` | Your organisation | مؤسستك | not stated in source file | none | none |  |  |  |
| `bucketAvail` | Available | المتاح | not stated in source file | none | available |  |  |  |
| `bucketHeld` | Held | محجوز | not stated in source file | none | hold |  |  |  |
| `bucketInTransit` | In transit | قيد التحويل | not stated in source file | none | none |  |  |  |
| `bucketNegative` | Negative | سالب | not stated in source file | none | negative |  |  |  |
| `bucketPending` | Pending | قيد المعالجة | not stated in source file | none | pending |  |  |  |
| `bucketReserved` | Reserved | محجوز مؤقتاً | not stated in source file | none | reserve |  |  |  |
| `classCol` | Class | الفئة | not stated in source file | none | none |  |  |  |
| `closingCol` | Closing figure | الرصيد الختامي | not stated in source file | none | none |  |  |  |
| `consistencyCol` | Figure check | فحص الأرقام | not stated in source file | none | none |  |  |  |
| `consistentLabel` | Figures match | الأرقام متطابقة | not stated in source file | none | none |  |  |  |
| `dateCol` | Date | التاريخ | not stated in source file | none | none |  |  |  |
| `deductionCol` | Deduction | الاستقطاع | not stated in source file | none | deduction |  |  |  |
| `disputeTitle` | Financial dispute | اعتراض مالي | not stated in source file | none | dispute |  |  |  |
| `downloadAction` | Download statement | تنزيل كشف الحساب | not stated in source file | none | statement |  |  |  |
| `emptyRows` | No entries to show | لا توجد عناصر للعرض | not stated in source file | none | none |  |  |  |
| `errorReasonCode` | Choose one of the listed reason categories | اختر فئة واحدة من الفئات المدرجة | not stated in source file | none | none |  |  |  |
| `errorSubjectRef` | Enter a valid item reference using letters, digits, dashes or underscores, not only digits | أدخل مرجع عنصر صالحاً من الحروف أو الأرقام أو الشرطات، وليس أرقاماً فقط | not stated in source file | none | reference |  |  |  |
| `flagOffText` | This overview is switched off by its feature flag. Existing payout and payment views are unchanged and no data is removed. | هذه النظرة متوقفة بمفتاح الميزة. عروض المدفوعات والسداد الحالية لم تتغير ولم تُحذف أي بيانات. | not stated in source file | none | payout |  |  |  |
| `gateActiveLabel` | Validated | معتمدة | not stated in source file | none | validation |  |  |  |
| `gateActiveNote` | Parameters for your country are validated. | معايير بلدك معتمدة. | not stated in source file | none | validation |  |  |  |
| `gateInactiveLabel` | Inactive until validated | معطلة حتى الاعتماد | not stated in source file | none | validation |  |  |  |
| `gateInactiveNote` | Money-moving operations stay inactive until qualified validation is recorded for your country. No other country's values are used. | تبقى العمليات المحركة للأموال متوقفة إلى أن يُسجّل الاعتماد المؤهل لبلدك. لا تُستخدم قيم أي بلد آخر. | not stated in source file | none | validation |  |  |  |
| `grossCol` | Payout amount | مبلغ الدفعة | not stated in source file | none | payout |  |  |  |
| `hClassDispute` | Open question review | فئة مراجعة استفسار | not stated in source file | none | none |  |  |  |
| `hClassRule` | Terms review | فئة مراجعة شروط | not stated in source file | none | none |  |  |  |
| `hClassTiming` | Timing review | فئة مراجعة توقيت | not stated in source file | none | none |  |  |  |
| `hReasonCheck` | Scheduled verification check | فحص تحقق مجدول | not stated in source file | none | none |  |  |  |
| `hReasonDocs` | Supporting documents under review | مستندات داعمة قيد المراجعة | not stated in source file | none | none |  |  |  |
| `hReasonWindow` | Review window open | نافذة المراجعة مفتوحة | not stated in source file | none | none |  |  |  |
| `holdStActive` | On hold | تحت الحجز | not stated in source file | none | hold |  |  |  |
| `holdStReview` | Under review | قيد المراجعة | not stated in source file | none | none |  |  |  |
| `holdsRuleNote` | You see a neutral status unless a validated notice template discloses the class and reason for your market. | ترى حالة محايدة ما لم يفصح قالب إشعار معتمد عن الفئة والسبب في سوقك. | not stated in source file | none | validation |  |  |  |
| `installmentCol` | Next instalment | القسط التالي | not stated in source file | none | none |  |  |  |
| `linkExistingPayouts` | Open existing payout and payment views | افتح عروض المدفوعات والسداد الحالية | not stated in source file | none | payout |  |  |  |
| `mismatchLabel` | Figures need review | الأرقام تحتاج مراجعة | not stated in source file | none | none |  |  |  |
| `msgCaseReceived` | Your case message was recorded in the case file | سُجلت رسالة حالتك في ملف الحالة | not stated in source file | none | none |  |  |  |
| `msgDocsRequested` | Supporting documents requested for your review | طُلبت مستندات داعمة لمراجعتك | not stated in source file | none | none |  |  |  |
| `msgReviewUpdate` | Case review update recorded for your organisation | سُجل تحديث مراجعة الحالة لمؤسستك | not stated in source file | none | none |  |  |  |
| `na` | Not shown | غير معروض | not stated in source file | none | none |  |  |  |
| `netCol` | Expected net | الصافي المتوقع | not stated in source file | none | none |  |  |  |
| `nextDateCol` | Next date | التاريخ التالي | not stated in source file | none | none |  |  |  |
| `notIntegratedBanner` | The payment service integration for this view is not connected yet. Your existing payout views remain available below and no action is sent to a server. | تكامل خدمة الدفع لهذه النظرة غير متصل بعد. تبقى عروض المدفوعات الحالية متاحة أدناه ولا تُرسل أي عملية إلى الخادم. | not stated in source file | none | available, payout |  |  |  |
| `noticeStateCol` | Legal status | الحالة القانونية | not stated in source file | none | none |  |  |  |
| `noticeUnvalidated` | Neutral status shown | حالة محايدة معروضة | not stated in source file | none | none |  |  |  |
| `noticeValidated` | Template validated | النموذج معتمد | not stated in source file | none | validation |  |  |  |
| `optAmountDiff` | Figure difference reported | الإبلاغ عن فرق في الرقم | not stated in source file | none | none |  |  |  |
| `optDuplicate` | Repeated entry reported | الإبلاغ عن قيد مكرر | not stated in source file | none | none |  |  |  |
| `optHoldReview` | Hold review request | طلب مراجعة حجز | not stated in source file | none | hold |  |  |  |
| `optOther` | Other review reason | سبب مراجعة آخر | not stated in source file | none | none |  |  |  |
| `optTimingReview` | Timing review request | طلب مراجعة التوقيت | not stated in source file | none | none |  |  |  |
| `periodCol` | Period | الفترة | not stated in source file | none | none |  |  |  |
| `previewBadge` | Synthetic preview | معاينة تجريبية | not stated in source file | none | none |  |  |  |
| `reasonCol` | Reason | السبب | not stated in source file | none | none |  |  |  |
| `reasonInputLabel` | Reason category | فئة السبب | not stated in source file | none | none |  |  |  |
| `recScheduled` | Scheduled | مجدول | not stated in source file | none | none |  |  |  |
| `refCol` | Reference | المرجع | not stated in source file | none | reference |  |  |  |
| `remainingCol` | Remaining | المتبقي | not stated in source file | none | none |  |  |  |
| `ruleGateTitle` | Legal validation status for your market | حالة الاعتماد القانوني لسوقك | not stated in source file | none | validation |  |  |  |
| `stPaused` | Paused | متوقف مؤقتاً | not stated in source file | none | none |  |  |  |
| `stateCol` | Status | الحالة | not stated in source file | none | none |  |  |  |
| `subjectInputLabel` | Reference of item | مرجع العنصر | not stated in source file | none | reference |  |  |  |
| `subjectPlaceholder` | Enter the item reference | أدخل مرجع العنصر | not stated in source file | none | reference |  |  |  |
| `submitAppealAction` | Send appeal for review | إرسال الاستئناف للمراجعة | not stated in source file | none | appeal |  |  |  |
| `submitDisputeAction` | Send dispute for review | إرسال الاعتراض للمراجعة | not stated in source file | none | dispute |  |  |  |
| `subtitle` | Your balances, upcoming payouts with deductions, recovery schedule, holds, statements and support forms for your own organisation only. | أرصدتك ومدفوعاتك القادمة مع الاستقطاعات وجدول السداد والحجوزات وكشوف الحساب ونماذج الدعم لمؤسستك فقط. | not stated in source file | none | balance, deduction, hold, payout, recovery, statement |  |  |  |
| `tabAccountDocs` | Statements | كشوف الحساب | not stated in source file | none | statement |  |  |  |
| `tabHolds` | Holds | الحجوزات | not stated in source file | none | hold |  |  |  |
| `tabOverview` | Balances | الأرصدة | not stated in source file | none | balance |  |  |  |
| `tabRecoveries` | Recovery schedule | جدول السداد | not stated in source file | none | recovery |  |  |  |
| `tabSupport` | Support | الدعم | not stated in source file | none | none |  |  |  |
| `tabsAria` | Provider finance sections | أقسام الشؤون المالية للمقدم | not stated in source file | none | none |  |  |  |
| `threadNote` | Messages are shown from the case record; live messaging is not connected in this slice. | تُعرض الرسائل من سجل الحالة؛ المراسلة الحية غير متصلة في هذه المرحلة. | not stated in source file | none | none |  |  |  |
| `threadTitle` | Support message thread | سلسلة رسائل الدعم | not stated in source file | none | none |  |  |  |
| `title` | Provider balance and recovery overview | نظرة مالية على أرصدة واسترداد المقدم | not stated in source file | none | balance, recovery |  |  |  |
| `upcomingTitle` | Upcoming payouts with deductions | المدفوعات القادمة مع الاستقطاعات | not stated in source file | none | deduction, payout |  |  |  |

### Clinic web (`apps/web` ProviderPayRecoveryPage) — `fr` (83 rows, source status `MACHINE_DRAFT`)

| Key | English source | Current target | Source status | Placeholders (en / target) | Financial/legal terms (en) | Reviewer | Date | Decision |
|---|---|---|---|---|---|---|---|---|
| `actionFailed` | Request was not accepted by service | Demande non acceptée par le service | MACHINE_DRAFT | none | none |  |  |  |
| `actionNotIntegrated` | Not integrated yet. The payment service endpoint is not connected, so nothing was sent and nothing changed. | Pas encore intégré. Le point de service n'est pas connecté, donc rien n'a été envoyé ni modifié. | MACHINE_DRAFT | none | none |  |  |  |
| `actionSuccess` | Request accepted by service | Demande acceptée par le service | MACHINE_DRAFT | none | none |  |  |  |
| `actionsCol` | Actions | Actions | MACHINE_DRAFT | none | none |  |  |  |
| `amountCol` | Amount | Montant | MACHINE_DRAFT | none | none |  |  |  |
| `appealTitle` | Appeal request | Demande de recours | MACHINE_DRAFT | none | appeal |  |  |  |
| `authorOps` | Finance support | Support financier | MACHINE_DRAFT | none | none |  |  |  |
| `authorProvider` | Your organisation | Votre organisation | MACHINE_DRAFT | none | none |  |  |  |
| `bucketAvail` | Available | Disponible | MACHINE_DRAFT | none | available |  |  |  |
| `bucketHeld` | Held | Bloqué | MACHINE_DRAFT | none | hold |  |  |  |
| `bucketInTransit` | In transit | En transit | MACHINE_DRAFT | none | none |  |  |  |
| `bucketNegative` | Negative | Négatif | MACHINE_DRAFT | none | negative |  |  |  |
| `bucketPending` | Pending | En attente | MACHINE_DRAFT | none | pending |  |  |  |
| `bucketReserved` | Reserved | Réservé | MACHINE_DRAFT | none | reserve |  |  |  |
| `classCol` | Class | Classe | MACHINE_DRAFT | none | none |  |  |  |
| `closingCol` | Closing figure | Solde de clôture | MACHINE_DRAFT | none | none |  |  |  |
| `consistencyCol` | Figure check | Contrôle des chiffres | MACHINE_DRAFT | none | none |  |  |  |
| `consistentLabel` | Figures match | Chiffres cohérents | MACHINE_DRAFT | none | none |  |  |  |
| `dateCol` | Date | Date | MACHINE_DRAFT | none | none |  |  |  |
| `deductionCol` | Deduction | Retenue | MACHINE_DRAFT | none | deduction |  |  |  |
| `disputeTitle` | Financial dispute | Contestation financière | MACHINE_DRAFT | none | dispute |  |  |  |
| `downloadAction` | Download statement | Télécharger le relevé | MACHINE_DRAFT | none | statement |  |  |  |
| `emptyRows` | No entries to show | Aucun élément à afficher | MACHINE_DRAFT | none | none |  |  |  |
| `errorReasonCode` | Choose one of the listed reason categories | Choisissez une catégorie dans la liste proposée | MACHINE_DRAFT | none | none |  |  |  |
| `errorSubjectRef` | Enter a valid item reference using letters, digits, dashes or underscores, not only digits | Saisissez une référence valide en lettres, chiffres, tirets ou traits de soulignement, pas uniquement des chiffres | MACHINE_DRAFT | none | reference |  |  |  |
| `flagOffText` | This overview is switched off by its feature flag. Existing payout and payment views are unchanged and no data is removed. | Cette vue est désactivée par son commutateur. Les vues de paiement existantes restent inchangées et aucune donnée n'est supprimée. | MACHINE_DRAFT | none | payout |  |  |  |
| `gateActiveLabel` | Validated | Validé | MACHINE_DRAFT | none | validation |  |  |  |
| `gateActiveNote` | Parameters for your country are validated. | Les paramètres de votre pays sont validés. | MACHINE_DRAFT | none | validation |  |  |  |
| `gateInactiveLabel` | Inactive until validated | Inactif jusqu'à validation | MACHINE_DRAFT | none | validation |  |  |  |
| `gateInactiveNote` | Money-moving operations stay inactive until qualified validation is recorded for your country. No other country's values are used. | Les opérations financières restent inactives jusqu'à enregistrement d'une validation qualifiée pour votre pays. Aucune valeur d'un autre pays n'est utilisée. | MACHINE_DRAFT | none | validation |  |  |  |
| `grossCol` | Payout amount | Montant du versement | MACHINE_DRAFT | none | payout |  |  |  |
| `hClassDispute` | Open question review | Classe de revue de question | MACHINE_DRAFT | none | none |  |  |  |
| `hClassRule` | Terms review | Classe de revue de conditions | MACHINE_DRAFT | none | none |  |  |  |
| `hClassTiming` | Timing review | Classe de revue de délai | MACHINE_DRAFT | none | none |  |  |  |
| `hReasonCheck` | Scheduled verification check | Vérification planifiée | MACHINE_DRAFT | none | none |  |  |  |
| `hReasonDocs` | Supporting documents under review | Documents justificatifs en revue | MACHINE_DRAFT | none | none |  |  |  |
| `hReasonWindow` | Review window open | Fenêtre de revue ouverte | MACHINE_DRAFT | none | none |  |  |  |
| `holdStActive` | On hold | Bloqué | MACHINE_DRAFT | none | hold |  |  |  |
| `holdStReview` | Under review | En revue | MACHINE_DRAFT | none | none |  |  |  |
| `holdsRuleNote` | You see a neutral status unless a validated notice template discloses the class and reason for your market. | Vous voyez un statut neutre sauf si un modèle d'avis validé divulgue la classe et le motif pour votre marché. | MACHINE_DRAFT | none | validation |  |  |  |
| `installmentCol` | Next instalment | Prochaine échéance | MACHINE_DRAFT | none | none |  |  |  |
| `linkExistingPayouts` | Open existing payout and payment views | Ouvrir les vues de paiement et versement existantes | MACHINE_DRAFT | none | payout |  |  |  |
| `mismatchLabel` | Figures need review | Chiffres à revoir | MACHINE_DRAFT | none | none |  |  |  |
| `msgCaseReceived` | Your case message was recorded in the case file | Votre message du dossier a été enregistré au dossier | MACHINE_DRAFT | none | none |  |  |  |
| `msgDocsRequested` | Supporting documents requested for your review | Documents justificatifs demandés pour votre revue | MACHINE_DRAFT | none | none |  |  |  |
| `msgReviewUpdate` | Case review update recorded for your organisation | Mise à jour de revue du dossier enregistrée pour votre organisation | MACHINE_DRAFT | none | none |  |  |  |
| `na` | Not shown | Non affiché | MACHINE_DRAFT | none | none |  |  |  |
| `netCol` | Expected net | Net attendu | MACHINE_DRAFT | none | none |  |  |  |
| `nextDateCol` | Next date | Prochaine date | MACHINE_DRAFT | none | none |  |  |  |
| `notIntegratedBanner` | The payment service integration for this view is not connected yet. Your existing payout views remain available below and no action is sent to a server. | L'intégration du service de paiement pour cette vue n'est pas encore connectée. Vos vues de paiement existantes restent disponibles ci-dessous et aucune action n'est envoyée. | MACHINE_DRAFT | none | available, payout |  |  |  |
| `noticeStateCol` | Legal status | Statut juridique | MACHINE_DRAFT | none | none |  |  |  |
| `noticeUnvalidated` | Neutral status shown | Statut neutre affiché | MACHINE_DRAFT | none | none |  |  |  |
| `noticeValidated` | Template validated | Modèle validé | MACHINE_DRAFT | none | validation |  |  |  |
| `optAmountDiff` | Figure difference reported | Signaler un écart de montant | MACHINE_DRAFT | none | none |  |  |  |
| `optDuplicate` | Repeated entry reported | Signaler une écriture répétée | MACHINE_DRAFT | none | none |  |  |  |
| `optHoldReview` | Hold review request | Demande de revue de blocage | MACHINE_DRAFT | none | hold |  |  |  |
| `optOther` | Other review reason | Autre motif de revue | MACHINE_DRAFT | none | none |  |  |  |
| `optTimingReview` | Timing review request | Demande de revue de délai | MACHINE_DRAFT | none | none |  |  |  |
| `periodCol` | Period | Période | MACHINE_DRAFT | none | none |  |  |  |
| `previewBadge` | Synthetic preview | Aperçu synthétique | MACHINE_DRAFT | none | none |  |  |  |
| `reasonCol` | Reason | Motif | MACHINE_DRAFT | none | none |  |  |  |
| `reasonInputLabel` | Reason category | Catégorie de motif | MACHINE_DRAFT | none | none |  |  |  |
| `recScheduled` | Scheduled | Planifié | MACHINE_DRAFT | none | none |  |  |  |
| `refCol` | Reference | Référence | MACHINE_DRAFT | none | reference |  |  |  |
| `remainingCol` | Remaining | Reste | MACHINE_DRAFT | none | none |  |  |  |
| `ruleGateTitle` | Legal validation status for your market | Statut de validation légale pour votre marché | MACHINE_DRAFT | none | validation |  |  |  |
| `stPaused` | Paused | En pause | MACHINE_DRAFT | none | none |  |  |  |
| `stateCol` | Status | Statut | MACHINE_DRAFT | none | none |  |  |  |
| `subjectInputLabel` | Reference of item | Référence de l'élément | MACHINE_DRAFT | none | reference |  |  |  |
| `subjectPlaceholder` | Enter the item reference | Saisissez la référence de l'élément | MACHINE_DRAFT | none | reference |  |  |  |
| `submitAppealAction` | Send appeal for review | Envoyer le recours en revue | MACHINE_DRAFT | none | appeal |  |  |  |
| `submitDisputeAction` | Send dispute for review | Envoyer la contestation en revue | MACHINE_DRAFT | none | dispute |  |  |  |
| `subtitle` | Your balances, upcoming payouts with deductions, recovery schedule, holds, statements and support forms for your own organisation only. | Vos soldes, paiements à venir avec retenues, calendrier de recouvrement, blocages, relevés et formulaires de support pour votre seule organisation. | MACHINE_DRAFT | none | balance, deduction, hold, payout, recovery, statement |  |  |  |
| `tabAccountDocs` | Statements | Relevés | MACHINE_DRAFT | none | statement |  |  |  |
| `tabHolds` | Holds | Blocages | MACHINE_DRAFT | none | hold |  |  |  |
| `tabOverview` | Balances | Soldes | MACHINE_DRAFT | none | balance |  |  |  |
| `tabRecoveries` | Recovery schedule | Calendrier de recouvrement | MACHINE_DRAFT | none | recovery |  |  |  |
| `tabSupport` | Support | Support | MACHINE_DRAFT | none | none |  |  |  |
| `tabsAria` | Provider finance sections | Sections financières du fournisseur | MACHINE_DRAFT | none | none |  |  |  |
| `threadNote` | Messages are shown from the case record; live messaging is not connected in this slice. | Les messages proviennent du dossier, la messagerie en direct n'est pas connectée dans cette version. | MACHINE_DRAFT | none | none |  |  |  |
| `threadTitle` | Support message thread | Fil de messages de support | MACHINE_DRAFT | none | none |  |  |  |
| `title` | Provider balance and recovery overview | Vue des soldes et des recouvrements du fournisseur | MACHINE_DRAFT | none | balance, recovery |  |  |  |
| `upcomingTitle` | Upcoming payouts with deductions | Paiements à venir avec retenues | MACHINE_DRAFT | none | deduction, payout |  |  |  |

### Clinic web (`apps/web` ProviderPayRecoveryPage) — `es` (83 rows, source status `MACHINE_DRAFT`)

| Key | English source | Current target | Source status | Placeholders (en / target) | Financial/legal terms (en) | Reviewer | Date | Decision |
|---|---|---|---|---|---|---|---|---|
| `actionFailed` | Request was not accepted by service | Solicitud no aceptada por el servicio | MACHINE_DRAFT | none | none |  |  |  |
| `actionNotIntegrated` | Not integrated yet. The payment service endpoint is not connected, so nothing was sent and nothing changed. | Aún no integrado. El punto del servicio no está conectado, por lo que no se envió ni cambió nada. | MACHINE_DRAFT | none | none |  |  |  |
| `actionSuccess` | Request accepted by service | Solicitud aceptada por el servicio | MACHINE_DRAFT | none | none |  |  |  |
| `actionsCol` | Actions | Acciones | MACHINE_DRAFT | none | none |  |  |  |
| `amountCol` | Amount | Importe | MACHINE_DRAFT | none | none |  |  |  |
| `appealTitle` | Appeal request | Solicitud de apelación | MACHINE_DRAFT | none | appeal |  |  |  |
| `authorOps` | Finance support | Soporte financiero | MACHINE_DRAFT | none | none |  |  |  |
| `authorProvider` | Your organisation | Su organización | MACHINE_DRAFT | none | none |  |  |  |
| `bucketAvail` | Available | Disponible | MACHINE_DRAFT | none | available |  |  |  |
| `bucketHeld` | Held | Bloqueado | MACHINE_DRAFT | none | hold |  |  |  |
| `bucketInTransit` | In transit | En tránsito | MACHINE_DRAFT | none | none |  |  |  |
| `bucketNegative` | Negative | Negativo | MACHINE_DRAFT | none | negative |  |  |  |
| `bucketPending` | Pending | Pendiente | MACHINE_DRAFT | none | pending |  |  |  |
| `bucketReserved` | Reserved | Reservado | MACHINE_DRAFT | none | reserve |  |  |  |
| `classCol` | Class | Clase | MACHINE_DRAFT | none | none |  |  |  |
| `closingCol` | Closing figure | Saldo final | MACHINE_DRAFT | none | none |  |  |  |
| `consistencyCol` | Figure check | Control de cifras | MACHINE_DRAFT | none | none |  |  |  |
| `consistentLabel` | Figures match | Cifras coherentes | MACHINE_DRAFT | none | none |  |  |  |
| `dateCol` | Date | Fecha | MACHINE_DRAFT | none | none |  |  |  |
| `deductionCol` | Deduction | Deducción | MACHINE_DRAFT | none | deduction |  |  |  |
| `disputeTitle` | Financial dispute | Disputa financiera | MACHINE_DRAFT | none | dispute |  |  |  |
| `downloadAction` | Download statement | Descargar estado de cuenta | MACHINE_DRAFT | none | statement |  |  |  |
| `emptyRows` | No entries to show | No hay elementos que mostrar | MACHINE_DRAFT | none | none |  |  |  |
| `errorReasonCode` | Choose one of the listed reason categories | Elija una categoría de la lista propuesta | MACHINE_DRAFT | none | none |  |  |  |
| `errorSubjectRef` | Enter a valid item reference using letters, digits, dashes or underscores, not only digits | Introduzca una referencia válida con letras, números, guiones o guiones bajos, no solo números | MACHINE_DRAFT | none | reference |  |  |  |
| `flagOffText` | This overview is switched off by its feature flag. Existing payout and payment views are unchanged and no data is removed. | Esta vista está desactivada por su interruptor. Las vistas de pago existentes no cambian y no se elimina ningún dato. | MACHINE_DRAFT | none | payout |  |  |  |
| `gateActiveLabel` | Validated | Validado | MACHINE_DRAFT | none | validation |  |  |  |
| `gateActiveNote` | Parameters for your country are validated. | Los parámetros de su país están validados. | MACHINE_DRAFT | none | validation |  |  |  |
| `gateInactiveLabel` | Inactive until validated | Inactivo hasta validar | MACHINE_DRAFT | none | validation |  |  |  |
| `gateInactiveNote` | Money-moving operations stay inactive until qualified validation is recorded for your country. No other country's values are used. | Las operaciones que mueven dinero siguen inactivas hasta registrar validación cualificada para su país. No se usan valores de otro país. | MACHINE_DRAFT | none | validation |  |  |  |
| `grossCol` | Payout amount | Importe del pago | MACHINE_DRAFT | none | payout |  |  |  |
| `hClassDispute` | Open question review | Clase de revisión de consulta | MACHINE_DRAFT | none | none |  |  |  |
| `hClassRule` | Terms review | Clase de revisión de condiciones | MACHINE_DRAFT | none | none |  |  |  |
| `hClassTiming` | Timing review | Clase de revisión de plazo | MACHINE_DRAFT | none | none |  |  |  |
| `hReasonCheck` | Scheduled verification check | Comprobación programada | MACHINE_DRAFT | none | none |  |  |  |
| `hReasonDocs` | Supporting documents under review | Documentos justificativos en revisión | MACHINE_DRAFT | none | none |  |  |  |
| `hReasonWindow` | Review window open | Ventana de revisión abierta | MACHINE_DRAFT | none | none |  |  |  |
| `holdStActive` | On hold | Bloqueado | MACHINE_DRAFT | none | hold |  |  |  |
| `holdStReview` | Under review | En revisión | MACHINE_DRAFT | none | none |  |  |  |
| `holdsRuleNote` | You see a neutral status unless a validated notice template discloses the class and reason for your market. | Ve un estado neutral salvo que una plantilla de aviso validada revele la clase y el motivo para su mercado. | MACHINE_DRAFT | none | validation |  |  |  |
| `installmentCol` | Next instalment | Siguiente cuota | MACHINE_DRAFT | none | none |  |  |  |
| `linkExistingPayouts` | Open existing payout and payment views | Abrir las vistas de pago y cobro existentes | MACHINE_DRAFT | none | payout |  |  |  |
| `mismatchLabel` | Figures need review | Cifras por revisar | MACHINE_DRAFT | none | none |  |  |  |
| `msgCaseReceived` | Your case message was recorded in the case file | Su mensaje del caso se registró en el expediente | MACHINE_DRAFT | none | none |  |  |  |
| `msgDocsRequested` | Supporting documents requested for your review | Documentos justificativos solicitados para su revisión | MACHINE_DRAFT | none | none |  |  |  |
| `msgReviewUpdate` | Case review update recorded for your organisation | Actualización de revisión del caso registrada para su organización | MACHINE_DRAFT | none | none |  |  |  |
| `na` | Not shown | No mostrado | MACHINE_DRAFT | none | none |  |  |  |
| `netCol` | Expected net | Neto esperado | MACHINE_DRAFT | none | none |  |  |  |
| `nextDateCol` | Next date | Próxima fecha | MACHINE_DRAFT | none | none |  |  |  |
| `notIntegratedBanner` | The payment service integration for this view is not connected yet. Your existing payout views remain available below and no action is sent to a server. | La integración del servicio de pago para esta vista aún no está conectada. Sus vistas de pago existentes siguen disponibles abajo y no se envía ninguna acción. | MACHINE_DRAFT | none | available, payout |  |  |  |
| `noticeStateCol` | Legal status | Estado jurídico | MACHINE_DRAFT | none | none |  |  |  |
| `noticeUnvalidated` | Neutral status shown | Estado neutral mostrado | MACHINE_DRAFT | none | none |  |  |  |
| `noticeValidated` | Template validated | Plantilla validada | MACHINE_DRAFT | none | validation |  |  |  |
| `optAmountDiff` | Figure difference reported | Informar de diferencia de importe | MACHINE_DRAFT | none | none |  |  |  |
| `optDuplicate` | Repeated entry reported | Informar de asiento repetido | MACHINE_DRAFT | none | none |  |  |  |
| `optHoldReview` | Hold review request | Solicitud de revisión de bloqueo | MACHINE_DRAFT | none | hold |  |  |  |
| `optOther` | Other review reason | Otro motivo de revisión | MACHINE_DRAFT | none | none |  |  |  |
| `optTimingReview` | Timing review request | Solicitud de revisión de plazo | MACHINE_DRAFT | none | none |  |  |  |
| `periodCol` | Period | Período | MACHINE_DRAFT | none | none |  |  |  |
| `previewBadge` | Synthetic preview | Vista previa sintética | MACHINE_DRAFT | none | none |  |  |  |
| `reasonCol` | Reason | Motivo | MACHINE_DRAFT | none | none |  |  |  |
| `reasonInputLabel` | Reason category | Categoría de motivo | MACHINE_DRAFT | none | none |  |  |  |
| `recScheduled` | Scheduled | Programado | MACHINE_DRAFT | none | none |  |  |  |
| `refCol` | Reference | Referencia | MACHINE_DRAFT | none | reference |  |  |  |
| `remainingCol` | Remaining | Pendiente | MACHINE_DRAFT | none | none |  |  |  |
| `ruleGateTitle` | Legal validation status for your market | Estado de validación legal para su mercado | MACHINE_DRAFT | none | validation |  |  |  |
| `stPaused` | Paused | En pausa | MACHINE_DRAFT | none | none |  |  |  |
| `stateCol` | Status | Estado | MACHINE_DRAFT | none | none |  |  |  |
| `subjectInputLabel` | Reference of item | Referencia del elemento | MACHINE_DRAFT | none | reference |  |  |  |
| `subjectPlaceholder` | Enter the item reference | Introduzca la referencia del elemento | MACHINE_DRAFT | none | reference |  |  |  |
| `submitAppealAction` | Send appeal for review | Enviar apelación a revisión | MACHINE_DRAFT | none | appeal |  |  |  |
| `submitDisputeAction` | Send dispute for review | Enviar disputa a revisión | MACHINE_DRAFT | none | dispute |  |  |  |
| `subtitle` | Your balances, upcoming payouts with deductions, recovery schedule, holds, statements and support forms for your own organisation only. | Sus saldos, pagos próximos con retenciones, calendario de recuperación, bloqueos, estados de cuenta y formularios de soporte solo para su organización. | MACHINE_DRAFT | none | balance, deduction, hold, payout, recovery, statement |  |  |  |
| `tabAccountDocs` | Statements | Estados de cuenta | MACHINE_DRAFT | none | statement |  |  |  |
| `tabHolds` | Holds | Bloqueos | MACHINE_DRAFT | none | hold |  |  |  |
| `tabOverview` | Balances | Saldos | MACHINE_DRAFT | none | balance |  |  |  |
| `tabRecoveries` | Recovery schedule | Calendario de recuperación | MACHINE_DRAFT | none | recovery |  |  |  |
| `tabSupport` | Support | Soporte | MACHINE_DRAFT | none | none |  |  |  |
| `tabsAria` | Provider finance sections | Secciones financieras del proveedor | MACHINE_DRAFT | none | none |  |  |  |
| `threadNote` | Messages are shown from the case record; live messaging is not connected in this slice. | Los mensajes provienen del expediente; la mensajería en vivo no está conectada en esta versión. | MACHINE_DRAFT | none | none |  |  |  |
| `threadTitle` | Support message thread | Hilo de mensajes de soporte | MACHINE_DRAFT | none | none |  |  |  |
| `title` | Provider balance and recovery overview | Vista de saldos y recuperación del proveedor | MACHINE_DRAFT | none | balance, recovery |  |  |  |
| `upcomingTitle` | Upcoming payouts with deductions | Pagos próximos con deducciones | MACHINE_DRAFT | none | deduction, payout |  |  |  |

### Business mobile (`kiorly-business-mobile` provider recovery labels) — `ar` (73 rows, source status `MACHINE_DRAFT`)

| Key | English source | Current target | Source status | Placeholders (en / target) | Financial/legal terms (en) | Reviewer | Date | Decision |
|---|---|---|---|---|---|---|---|---|
| `actionFailed` | Request was not accepted | لم يُقبل الطلب | MACHINE_DRAFT | none | none |  |  |  |
| `actionNotIntegrated` | Not integrated yet: nothing was sent and nothing changed | غير متكامل بعد: لم يُرسل شيء ولم يتغير شيء | MACHINE_DRAFT | none | none |  |  |  |
| `actionSuccess` | Request accepted | قُبل الطلب | MACHINE_DRAFT | none | none |  |  |  |
| `appealTitle` | Appeal | استئناف | MACHINE_DRAFT | none | appeal |  |  |  |
| `authorOps` | Finance support | دعم الشؤون المالية | MACHINE_DRAFT | none | none |  |  |  |
| `authorProvider` | Your organisation | مؤسستك | MACHINE_DRAFT | none | none |  |  |  |
| `bucketAvail` | Available | المتاح | MACHINE_DRAFT | none | available |  |  |  |
| `bucketHeld` | Held | محجوز | MACHINE_DRAFT | none | hold |  |  |  |
| `bucketInTransit` | In transit | قيد التحويل | MACHINE_DRAFT | none | none |  |  |  |
| `bucketNegative` | Negative | سالب | MACHINE_DRAFT | none | negative |  |  |  |
| `bucketPending` | Pending | قيد المعالجة | MACHINE_DRAFT | none | pending |  |  |  |
| `bucketReserved` | Reserved | محجوز مؤقتاً | MACHINE_DRAFT | none | reserve |  |  |  |
| `classDispute` | Question review | مراجعة استفسار | MACHINE_DRAFT | none | none |  |  |  |
| `classLabel` | Class | الفئة | MACHINE_DRAFT | none | none |  |  |  |
| `classRule` | Terms review | مراجعة شروط | MACHINE_DRAFT | none | none |  |  |  |
| `classTiming` | Timing review | مراجعة توقيت | MACHINE_DRAFT | none | none |  |  |  |
| `consistentLabel` | figures match | الأرقام متطابقة | MACHINE_DRAFT | none | none |  |  |  |
| `deductionCol` | deduction | الاستقطاع | MACHINE_DRAFT | none | deduction |  |  |  |
| `disputeTitle` | Financial dispute | اعتراض مالي | MACHINE_DRAFT | none | dispute |  |  |  |
| `downloadAction` | Download statement | تنزيل كشف الحساب | MACHINE_DRAFT | none | statement |  |  |  |
| `emptyText` | Nothing to show yet | لا يوجد شيء لعرضه بعد | MACHINE_DRAFT | none | none |  |  |  |
| `errorReason` | Choose a listed reason | اختر سبباً من القائمة | MACHINE_DRAFT | none | none |  |  |  |
| `errorRef` | Enter a valid reference with letters and digits, not only digits | أدخل مرجعاً صالحاً من الحروف والأرقام، وليس أرقاماً فقط | MACHINE_DRAFT | none | reference |  |  |  |
| `flagOffText` | This overview is switched off by its feature flag. Existing payout views and data are unchanged. | هذه النظرة متوقفة بمفتاح الميزة. عروض المدفوعات الحالية والبيانات لم تتغير. | MACHINE_DRAFT | none | payout |  |  |  |
| `gateActive` | Validated | معتمدة | MACHINE_DRAFT | none | validation |  |  |  |
| `gateActiveNote` | Parameters for your country are validated. | معايير بلدك معتمدة. | MACHINE_DRAFT | none | validation |  |  |  |
| `gateInactive` | Inactive until validated | معطلة حتى الاعتماد | MACHINE_DRAFT | none | validation |  |  |  |
| `gateInactiveNote` | Money-moving operations stay inactive until validation is recorded for your country only. | العمليات المحركة للأموال تبقى متوقفة حتى تسجيل اعتماد بلدك فقط. | MACHINE_DRAFT | none | validation |  |  |  |
| `gateTitle` | Legal validation status | حالة الاعتماد القانوني | MACHINE_DRAFT | none | validation |  |  |  |
| `grossCol` | amount | المبلغ | MACHINE_DRAFT | none | none |  |  |  |
| `holdStActive` | On hold | تحت الحجز | MACHINE_DRAFT | none | hold |  |  |  |
| `holdStReview` | Under review | قيد المراجعة | MACHINE_DRAFT | none | none |  |  |  |
| `holdsNote` | Class and reason appear only from a validated notice template. | تظهر الفئة والسبب من قالب إشعار معتمد فقط. | MACHINE_DRAFT | none | validation |  |  |  |
| `holdsTitle` | Holds | الحجوزات | MACHINE_DRAFT | none | hold |  |  |  |
| `installmentCol` | instalment | القسط | MACHINE_DRAFT | none | none |  |  |  |
| `legalStateLabel` | Legal state | الحالة القانونية | MACHINE_DRAFT | none | none |  |  |  |
| `linkExisting` | Open the existing payout screen for current payout details | افتح شاشة المدفوعات الحالية للتفاصيل | MACHINE_DRAFT | none | payout |  |  |  |
| `menuHint` | View balances, recovery schedule, holds and support requests | عرض الأرصدة وجدول السداد والحجوزات وطلبات الدعم | MACHINE_DRAFT | none | balance, hold, recovery |  |  |  |
| `mismatchLabel` | figures need review | الأرقام تحتاج مراجعة | MACHINE_DRAFT | none | none |  |  |  |
| `msgCase` | Your case note was recorded | سُجلت ملاحظتك في الحالة | MACHINE_DRAFT | none | none |  |  |  |
| `msgDocs` | Supporting documents requested | طُلبت مستندات داعمة | MACHINE_DRAFT | none | none |  |  |  |
| `msgUpdate` | Case review update recorded | سُجل تحديث مراجعة الحالة | MACHINE_DRAFT | none | none |  |  |  |
| `netCol` | net | الصافي | MACHINE_DRAFT | none | none |  |  |  |
| `notIntegratedBanner` | This view is not connected to the payment service yet. Your existing payout views still work and nothing was sent. | هذه النظرة غير متصلة بخدمة الدفع بعد. عروض المدفوعات الحالية ما زالت تعمل ولم يُرسل أي شيء. | MACHINE_DRAFT | none | payout |  |  |  |
| `notShown` | Not shown | غير معروض | MACHINE_DRAFT | none | none |  |  |  |
| `noticeUnvalidated` | Neutral status | حالة محايدة | MACHINE_DRAFT | none | none |  |  |  |
| `noticeValidated` | Validated notice | إشعار معتمد | MACHINE_DRAFT | none | validation |  |  |  |
| `optAmountDiff` | Amount difference | فرق في المبلغ | MACHINE_DRAFT | none | none |  |  |  |
| `optDuplicate` | Repeated entry | قيد مكرر | MACHINE_DRAFT | none | none |  |  |  |
| `optHoldReview` | Hold review | مراجعة حجز | MACHINE_DRAFT | none | hold |  |  |  |
| `optOther` | Other reason | سبب آخر | MACHINE_DRAFT | none | none |  |  |  |
| `optTimingReview` | Timing review | مراجعة توقيت | MACHINE_DRAFT | none | none |  |  |  |
| `payoutsTitle` | Upcoming payouts | المدفوعات القادمة | MACHINE_DRAFT | none | payout |  |  |  |
| `previewBadge` | Synthetic preview | معاينة تجريبية | MACHINE_DRAFT | none | none |  |  |  |
| `previewBanner` | Synthetic preview data shown. Real service writes stay blocked until integration. | تُعرض بيانات تجريبية. الكتابة الفعلية تبقى متوقفة حتى التكامل. | MACHINE_DRAFT | none | none |  |  |  |
| `reasonCheck` | Scheduled check | فحص مجدول | MACHINE_DRAFT | none | none |  |  |  |
| `reasonDocs` | Documents under review | مستندات قيد المراجعة | MACHINE_DRAFT | none | none |  |  |  |
| `reasonLabel` | Reason | السبب | MACHINE_DRAFT | none | none |  |  |  |
| `reasonWindow` | Review window open | نافذة مراجعة مفتوحة | MACHINE_DRAFT | none | none |  |  |  |
| `recoveriesTitle` | Recovery schedule | جدول السداد | MACHINE_DRAFT | none | recovery |  |  |  |
| `remainingCol` | remaining | المتبقي | MACHINE_DRAFT | none | none |  |  |  |
| `statePaused` | paused | متوقف مؤقتاً | MACHINE_DRAFT | none | none |  |  |  |
| `stateScheduled` | scheduled | مجدول | MACHINE_DRAFT | none | none |  |  |  |
| `statementsTitle` | Statements | كشوف الحساب | MACHINE_DRAFT | none | statement |  |  |  |
| `statusLabel` | Status | الحالة | MACHINE_DRAFT | none | none |  |  |  |
| `subjectLabel` | Item reference | مرجع العنصر | MACHINE_DRAFT | none | reference |  |  |  |
| `subjectPlaceholder` | Enter reference | أدخل المرجع | MACHINE_DRAFT | none | reference |  |  |  |
| `submitAppeal` | Send appeal | إرسال الاستئناف | MACHINE_DRAFT | none | appeal |  |  |  |
| `submitDispute` | Send dispute | إرسال الاعتراض | MACHINE_DRAFT | none | dispute |  |  |  |
| `subtitle` | Your organisation balances, payouts, recovery schedule, holds, statements and support requests. | أرصدة مؤسستك ومدفوعاتك وجدول السداد والحجوزات وكشوف الحساب وطلبات الدعم. | MACHINE_DRAFT | none | balance, hold, payout, recovery, statement |  |  |  |
| `threadNote` | Case messages only; live messaging is not connected in this slice. | رسائل الحالة فقط؛ المراسلة الحية غير متصلة في هذه المرحلة. | MACHINE_DRAFT | none | none |  |  |  |
| `threadTitle` | Message thread | سلسلة الرسائل | MACHINE_DRAFT | none | none |  |  |  |
| `title` | Balance and recovery overview | نظرة الأرصدة والاسترداد | MACHINE_DRAFT | none | balance, recovery |  |  |  |

### Business mobile (`kiorly-business-mobile` provider recovery labels) — `fr` (73 rows, source status `MACHINE_DRAFT`)

| Key | English source | Current target | Source status | Placeholders (en / target) | Financial/legal terms (en) | Reviewer | Date | Decision |
|---|---|---|---|---|---|---|---|---|
| `actionFailed` | Request was not accepted | Demande non acceptée | MACHINE_DRAFT | none | none |  |  |  |
| `actionNotIntegrated` | Not integrated yet: nothing was sent and nothing changed | Pas encore intégré : rien n'a été envoyé ni modifié | MACHINE_DRAFT | none | none |  |  |  |
| `actionSuccess` | Request accepted | Demande acceptée | MACHINE_DRAFT | none | none |  |  |  |
| `appealTitle` | Appeal | Recours | MACHINE_DRAFT | none | appeal |  |  |  |
| `authorOps` | Finance support | Support financier | MACHINE_DRAFT | none | none |  |  |  |
| `authorProvider` | Your organisation | Votre organisation | MACHINE_DRAFT | none | none |  |  |  |
| `bucketAvail` | Available | Disponible | MACHINE_DRAFT | none | available |  |  |  |
| `bucketHeld` | Held | Bloqué | MACHINE_DRAFT | none | hold |  |  |  |
| `bucketInTransit` | In transit | En transit | MACHINE_DRAFT | none | none |  |  |  |
| `bucketNegative` | Negative | Négatif | MACHINE_DRAFT | none | negative |  |  |  |
| `bucketPending` | Pending | En attente | MACHINE_DRAFT | none | pending |  |  |  |
| `bucketReserved` | Reserved | Réservé | MACHINE_DRAFT | none | reserve |  |  |  |
| `classDispute` | Question review | Revue de question | MACHINE_DRAFT | none | none |  |  |  |
| `classLabel` | Class | Classe | MACHINE_DRAFT | none | none |  |  |  |
| `classRule` | Terms review | Revue de conditions | MACHINE_DRAFT | none | none |  |  |  |
| `classTiming` | Timing review | Revue de délai | MACHINE_DRAFT | none | none |  |  |  |
| `consistentLabel` | figures match | chiffres cohérents | MACHINE_DRAFT | none | none |  |  |  |
| `deductionCol` | deduction | retenue | MACHINE_DRAFT | none | deduction |  |  |  |
| `disputeTitle` | Financial dispute | Contestation financière | MACHINE_DRAFT | none | dispute |  |  |  |
| `downloadAction` | Download statement | Télécharger le relevé | MACHINE_DRAFT | none | statement |  |  |  |
| `emptyText` | Nothing to show yet | Rien à afficher pour le moment | MACHINE_DRAFT | none | none |  |  |  |
| `errorReason` | Choose a listed reason | Choisissez un motif proposé | MACHINE_DRAFT | none | none |  |  |  |
| `errorRef` | Enter a valid reference with letters and digits, not only digits | Saisissez une référence valide avec lettres et chiffres, pas uniquement des chiffres | MACHINE_DRAFT | none | reference |  |  |  |
| `flagOffText` | This overview is switched off by its feature flag. Existing payout views and data are unchanged. | Cette vue est désactivée par son commutateur. Les vues et données de paiement existantes sont inchangées. | MACHINE_DRAFT | none | payout |  |  |  |
| `gateActive` | Validated | Validé | MACHINE_DRAFT | none | validation |  |  |  |
| `gateActiveNote` | Parameters for your country are validated. | Les paramètres de votre pays sont validés. | MACHINE_DRAFT | none | validation |  |  |  |
| `gateInactive` | Inactive until validated | Inactif jusqu'à validation | MACHINE_DRAFT | none | validation |  |  |  |
| `gateInactiveNote` | Money-moving operations stay inactive until validation is recorded for your country only. | Les opérations financières restent inactives jusqu'à validation de votre pays uniquement. | MACHINE_DRAFT | none | validation |  |  |  |
| `gateTitle` | Legal validation status | Statut de validation légale | MACHINE_DRAFT | none | validation |  |  |  |
| `grossCol` | amount | montant | MACHINE_DRAFT | none | none |  |  |  |
| `holdStActive` | On hold | Bloqué | MACHINE_DRAFT | none | hold |  |  |  |
| `holdStReview` | Under review | En revue | MACHINE_DRAFT | none | none |  |  |  |
| `holdsNote` | Class and reason appear only from a validated notice template. | La classe et le motif viennent uniquement d'un modèle validé. | MACHINE_DRAFT | none | validation |  |  |  |
| `holdsTitle` | Holds | Blocages | MACHINE_DRAFT | none | hold |  |  |  |
| `installmentCol` | instalment | échéance | MACHINE_DRAFT | none | none |  |  |  |
| `legalStateLabel` | Legal state | Statut légal | MACHINE_DRAFT | none | none |  |  |  |
| `linkExisting` | Open the existing payout screen for current payout details | Ouvrir l'écran de paiement existant | MACHINE_DRAFT | none | payout |  |  |  |
| `menuHint` | View balances, recovery schedule, holds and support requests | Consulter soldes, calendrier, blocages et demandes | MACHINE_DRAFT | none | balance, hold, recovery |  |  |  |
| `mismatchLabel` | figures need review | chiffres à revoir | MACHINE_DRAFT | none | none |  |  |  |
| `msgCase` | Your case note was recorded | Votre note de dossier a été enregistrée | MACHINE_DRAFT | none | none |  |  |  |
| `msgDocs` | Supporting documents requested | Documents justificatifs demandés | MACHINE_DRAFT | none | none |  |  |  |
| `msgUpdate` | Case review update recorded | Mise à jour du dossier enregistrée | MACHINE_DRAFT | none | none |  |  |  |
| `netCol` | net | net | MACHINE_DRAFT | none | none |  |  |  |
| `notIntegratedBanner` | This view is not connected to the payment service yet. Your existing payout views still work and nothing was sent. | Cette vue n'est pas encore reliée au service de paiement. Vos vues de paiement actuelles fonctionnent toujours et rien n'a été envoyé. | MACHINE_DRAFT | none | payout |  |  |  |
| `notShown` | Not shown | Non affiché | MACHINE_DRAFT | none | none |  |  |  |
| `noticeUnvalidated` | Neutral status | Statut neutre | MACHINE_DRAFT | none | none |  |  |  |
| `noticeValidated` | Validated notice | Avis validé | MACHINE_DRAFT | none | validation |  |  |  |
| `optAmountDiff` | Amount difference | Écart de montant | MACHINE_DRAFT | none | none |  |  |  |
| `optDuplicate` | Repeated entry | Écriture répétée | MACHINE_DRAFT | none | none |  |  |  |
| `optHoldReview` | Hold review | Revue de blocage | MACHINE_DRAFT | none | hold |  |  |  |
| `optOther` | Other reason | Autre motif | MACHINE_DRAFT | none | none |  |  |  |
| `optTimingReview` | Timing review | Revue de délai | MACHINE_DRAFT | none | none |  |  |  |
| `payoutsTitle` | Upcoming payouts | Versements à venir | MACHINE_DRAFT | none | payout |  |  |  |
| `previewBadge` | Synthetic preview | Aperçu synthétique | MACHINE_DRAFT | none | none |  |  |  |
| `previewBanner` | Synthetic preview data shown. Real service writes stay blocked until integration. | Données synthétiques affichées. Les écritures réelles restent bloquées jusqu'à l'intégration. | MACHINE_DRAFT | none | none |  |  |  |
| `reasonCheck` | Scheduled check | Contrôle planifié | MACHINE_DRAFT | none | none |  |  |  |
| `reasonDocs` | Documents under review | Documents en revue | MACHINE_DRAFT | none | none |  |  |  |
| `reasonLabel` | Reason | Motif | MACHINE_DRAFT | none | none |  |  |  |
| `reasonWindow` | Review window open | Fenêtre de revue ouverte | MACHINE_DRAFT | none | none |  |  |  |
| `recoveriesTitle` | Recovery schedule | Calendrier de recouvrement | MACHINE_DRAFT | none | recovery |  |  |  |
| `remainingCol` | remaining | reste | MACHINE_DRAFT | none | none |  |  |  |
| `statePaused` | paused | en pause | MACHINE_DRAFT | none | none |  |  |  |
| `stateScheduled` | scheduled | planifié | MACHINE_DRAFT | none | none |  |  |  |
| `statementsTitle` | Statements | Relevés | MACHINE_DRAFT | none | statement |  |  |  |
| `statusLabel` | Status | Statut | MACHINE_DRAFT | none | none |  |  |  |
| `subjectLabel` | Item reference | Référence de l'élément | MACHINE_DRAFT | none | reference |  |  |  |
| `subjectPlaceholder` | Enter reference | Saisir la référence | MACHINE_DRAFT | none | reference |  |  |  |
| `submitAppeal` | Send appeal | Envoyer le recours | MACHINE_DRAFT | none | appeal |  |  |  |
| `submitDispute` | Send dispute | Envoyer la contestation | MACHINE_DRAFT | none | dispute |  |  |  |
| `subtitle` | Your organisation balances, payouts, recovery schedule, holds, statements and support requests. | Soldes de votre organisation, versements, calendrier de recouvrement, blocages, relevés et demandes de support. | MACHINE_DRAFT | none | balance, hold, payout, recovery, statement |  |  |  |
| `threadNote` | Case messages only; live messaging is not connected in this slice. | Messages du dossier uniquement ; messagerie en direct non connectée ici. | MACHINE_DRAFT | none | none |  |  |  |
| `threadTitle` | Message thread | Fil de messages | MACHINE_DRAFT | none | none |  |  |  |
| `title` | Balance and recovery overview | Aperçu des soldes et recouvrements | MACHINE_DRAFT | none | balance, recovery |  |  |  |

### Business mobile (`kiorly-business-mobile` provider recovery labels) — `es` (73 rows, source status `MACHINE_DRAFT`)

| Key | English source | Current target | Source status | Placeholders (en / target) | Financial/legal terms (en) | Reviewer | Date | Decision |
|---|---|---|---|---|---|---|---|---|
| `actionFailed` | Request was not accepted | Solicitud no aceptada | MACHINE_DRAFT | none | none |  |  |  |
| `actionNotIntegrated` | Not integrated yet: nothing was sent and nothing changed | Aún no integrado: no se envió ni cambió nada | MACHINE_DRAFT | none | none |  |  |  |
| `actionSuccess` | Request accepted | Solicitud aceptada | MACHINE_DRAFT | none | none |  |  |  |
| `appealTitle` | Appeal | Apelación | MACHINE_DRAFT | none | appeal |  |  |  |
| `authorOps` | Finance support | Soporte financiero | MACHINE_DRAFT | none | none |  |  |  |
| `authorProvider` | Your organisation | Su organización | MACHINE_DRAFT | none | none |  |  |  |
| `bucketAvail` | Available | Disponible | MACHINE_DRAFT | none | available |  |  |  |
| `bucketHeld` | Held | Bloqueado | MACHINE_DRAFT | none | hold |  |  |  |
| `bucketInTransit` | In transit | En tránsito | MACHINE_DRAFT | none | none |  |  |  |
| `bucketNegative` | Negative | Negativo | MACHINE_DRAFT | none | negative |  |  |  |
| `bucketPending` | Pending | Pendiente | MACHINE_DRAFT | none | pending |  |  |  |
| `bucketReserved` | Reserved | Reservado | MACHINE_DRAFT | none | reserve |  |  |  |
| `classDispute` | Question review | Revisión de consulta | MACHINE_DRAFT | none | none |  |  |  |
| `classLabel` | Class | Clase | MACHINE_DRAFT | none | none |  |  |  |
| `classRule` | Terms review | Revisión de condiciones | MACHINE_DRAFT | none | none |  |  |  |
| `classTiming` | Timing review | Revisión de plazo | MACHINE_DRAFT | none | none |  |  |  |
| `consistentLabel` | figures match | cifras coherentes | MACHINE_DRAFT | none | none |  |  |  |
| `deductionCol` | deduction | deducción | MACHINE_DRAFT | none | deduction |  |  |  |
| `disputeTitle` | Financial dispute | Disputa financiera | MACHINE_DRAFT | none | dispute |  |  |  |
| `downloadAction` | Download statement | Descargar estado | MACHINE_DRAFT | none | statement |  |  |  |
| `emptyText` | Nothing to show yet | Nada que mostrar todavía | MACHINE_DRAFT | none | none |  |  |  |
| `errorReason` | Choose a listed reason | Elija un motivo de la lista | MACHINE_DRAFT | none | none |  |  |  |
| `errorRef` | Enter a valid reference with letters and digits, not only digits | Introduzca una referencia válida con letras y números, no solo números | MACHINE_DRAFT | none | reference |  |  |  |
| `flagOffText` | This overview is switched off by its feature flag. Existing payout views and data are unchanged. | Esta vista está desactivada por su interruptor. Las vistas y datos de pago existentes no cambian. | MACHINE_DRAFT | none | payout |  |  |  |
| `gateActive` | Validated | Validado | MACHINE_DRAFT | none | validation |  |  |  |
| `gateActiveNote` | Parameters for your country are validated. | Los parámetros de su país están validados. | MACHINE_DRAFT | none | validation |  |  |  |
| `gateInactive` | Inactive until validated | Inactivo hasta validar | MACHINE_DRAFT | none | validation |  |  |  |
| `gateInactiveNote` | Money-moving operations stay inactive until validation is recorded for your country only. | Las operaciones con dinero siguen inactivas hasta registrar validación de su país únicamente. | MACHINE_DRAFT | none | validation |  |  |  |
| `gateTitle` | Legal validation status | Estado de validación legal | MACHINE_DRAFT | none | validation |  |  |  |
| `grossCol` | amount | importe | MACHINE_DRAFT | none | none |  |  |  |
| `holdStActive` | On hold | Bloqueado | MACHINE_DRAFT | none | hold |  |  |  |
| `holdStReview` | Under review | En revisión | MACHINE_DRAFT | none | none |  |  |  |
| `holdsNote` | Class and reason appear only from a validated notice template. | La clase y el motivo solo provienen de una plantilla validada. | MACHINE_DRAFT | none | validation |  |  |  |
| `holdsTitle` | Holds | Bloqueos | MACHINE_DRAFT | none | hold |  |  |  |
| `installmentCol` | instalment | cuota | MACHINE_DRAFT | none | none |  |  |  |
| `legalStateLabel` | Legal state | Estado legal | MACHINE_DRAFT | none | none |  |  |  |
| `linkExisting` | Open the existing payout screen for current payout details | Abrir la pantalla de pagos existente | MACHINE_DRAFT | none | payout |  |  |  |
| `menuHint` | View balances, recovery schedule, holds and support requests | Ver saldos, calendario, bloqueos y solicitudes | MACHINE_DRAFT | none | balance, hold, recovery |  |  |  |
| `mismatchLabel` | figures need review | cifras por revisar | MACHINE_DRAFT | none | none |  |  |  |
| `msgCase` | Your case note was recorded | Su nota del caso fue registrada | MACHINE_DRAFT | none | none |  |  |  |
| `msgDocs` | Supporting documents requested | Documentos solicitados | MACHINE_DRAFT | none | none |  |  |  |
| `msgUpdate` | Case review update recorded | Actualización del caso registrada | MACHINE_DRAFT | none | none |  |  |  |
| `netCol` | net | neto | MACHINE_DRAFT | none | none |  |  |  |
| `notIntegratedBanner` | This view is not connected to the payment service yet. Your existing payout views still work and nothing was sent. | Esta vista aún no está conectada al servicio de pago. Sus vistas de pago actuales funcionan y no se envió nada. | MACHINE_DRAFT | none | payout |  |  |  |
| `notShown` | Not shown | No mostrado | MACHINE_DRAFT | none | none |  |  |  |
| `noticeUnvalidated` | Neutral status | Estado neutral | MACHINE_DRAFT | none | none |  |  |  |
| `noticeValidated` | Validated notice | Aviso validado | MACHINE_DRAFT | none | validation |  |  |  |
| `optAmountDiff` | Amount difference | Diferencia de importe | MACHINE_DRAFT | none | none |  |  |  |
| `optDuplicate` | Repeated entry | Asiento repetido | MACHINE_DRAFT | none | none |  |  |  |
| `optHoldReview` | Hold review | Revisión de bloqueo | MACHINE_DRAFT | none | hold |  |  |  |
| `optOther` | Other reason | Otro motivo | MACHINE_DRAFT | none | none |  |  |  |
| `optTimingReview` | Timing review | Revisión de plazo | MACHINE_DRAFT | none | none |  |  |  |
| `payoutsTitle` | Upcoming payouts | Pagos próximos | MACHINE_DRAFT | none | payout |  |  |  |
| `previewBadge` | Synthetic preview | Vista previa sintética | MACHINE_DRAFT | none | none |  |  |  |
| `previewBanner` | Synthetic preview data shown. Real service writes stay blocked until integration. | Datos sintéticos mostrados. Las escrituras reales siguen bloqueadas hasta la integración. | MACHINE_DRAFT | none | none |  |  |  |
| `reasonCheck` | Scheduled check | Comprobación programada | MACHINE_DRAFT | none | none |  |  |  |
| `reasonDocs` | Documents under review | Documentos en revisión | MACHINE_DRAFT | none | none |  |  |  |
| `reasonLabel` | Reason | Motivo | MACHINE_DRAFT | none | none |  |  |  |
| `reasonWindow` | Review window open | Ventana de revisión abierta | MACHINE_DRAFT | none | none |  |  |  |
| `recoveriesTitle` | Recovery schedule | Calendario de recuperación | MACHINE_DRAFT | none | recovery |  |  |  |
| `remainingCol` | remaining | pendiente | MACHINE_DRAFT | none | none |  |  |  |
| `statePaused` | paused | en pausa | MACHINE_DRAFT | none | none |  |  |  |
| `stateScheduled` | scheduled | programado | MACHINE_DRAFT | none | none |  |  |  |
| `statementsTitle` | Statements | Estados de cuenta | MACHINE_DRAFT | none | statement |  |  |  |
| `statusLabel` | Status | Estado | MACHINE_DRAFT | none | none |  |  |  |
| `subjectLabel` | Item reference | Referencia del elemento | MACHINE_DRAFT | none | reference |  |  |  |
| `subjectPlaceholder` | Enter reference | Introduzca referencia | MACHINE_DRAFT | none | reference |  |  |  |
| `submitAppeal` | Send appeal | Enviar apelación | MACHINE_DRAFT | none | appeal |  |  |  |
| `submitDispute` | Send dispute | Enviar disputa | MACHINE_DRAFT | none | dispute |  |  |  |
| `subtitle` | Your organisation balances, payouts, recovery schedule, holds, statements and support requests. | Saldos de su organización, pagos, calendario de recuperación, bloqueos, estados de cuenta y solicitudes de soporte. | MACHINE_DRAFT | none | balance, hold, payout, recovery, statement |  |  |  |
| `threadNote` | Case messages only; live messaging is not connected in this slice. | Solo mensajes del expediente; mensajería en vivo no conectada en esta fase. | MACHINE_DRAFT | none | none |  |  |  |
| `threadTitle` | Message thread | Hilo de mensajes | MACHINE_DRAFT | none | none |  |  |  |
| `title` | Balance and recovery overview | Resumen de saldos y recuperación | MACHINE_DRAFT | none | balance, recovery |  |  |  |

### Marketplace ops (`apps/ops` pay-recovery screens) — `ar` (115 rows, source status `SOURCE_APPROVED`)

| Key | English source | Current target | Source status | Placeholders (en / target) | Financial/legal terms (en) | Reviewer | Date | Decision |
|---|---|---|---|---|---|---|---|---|
| `actionCodeCol` | Action code | رمز الإجراء | SOURCE_APPROVED | none | none |  |  |  |
| `actionFailed` | Proposal was not accepted, code | لم تُقبل الاقتراح، الرمز | SOURCE_APPROVED | none | none |  |  |  |
| `actionSuccess` | Proposal recorded with code | سُجّل الاقتراح بالرمز | SOURCE_APPROVED | none | none |  |  |  |
| `actionsCol` | Actions | الإجراءات | SOURCE_APPROVED | none | none |  |  |  |
| `actorCol` | Actor | المنفّذ | SOURCE_APPROVED | none | none |  |  |  |
| `ageCol` | Age days | أيام العمر | SOURCE_APPROVED | none | none |  |  |  |
| `ageD0_30` | 0 to 30 days | من صفر إلى 30 يومًا | SOURCE_APPROVED | none | none |  |  |  |
| `ageD31_60` | 31 to 60 days | من 31 إلى 60 يومًا | SOURCE_APPROVED | none | none |  |  |  |
| `ageD61_90` | 61 to 90 days | من 61 إلى 90 يومًا | SOURCE_APPROVED | none | none |  |  |  |
| `ageD90p` | More than 90 days | أكثر من 90 يومًا | SOURCE_APPROVED | none | none |  |  |  |
| `agingBucketCol` | Age bucket | فئة العمر | SOURCE_APPROVED | none | none |  |  |  |
| `agingTitle` | Claim age buckets | فئات أعمار المطالبات | SOURCE_APPROVED | none | none |  |  |  |
| `amountCol` | Amount | المبلغ | SOURCE_APPROVED | none | none |  |  |  |
| `approvalIdCol` | Approval reference | مرجع الموافقة | SOURCE_APPROVED | none | approval, reference |  |  |  |
| `approvalKindCol` | Approval kind | نوع الموافقة | SOURCE_APPROVED | none | approval |  |  |  |
| `approvalsMakerLabel` | Approval trail | سجل الاعتماد | SOURCE_APPROVED | none | approval |  |  |  |
| `approvalsNote` | Proposers cannot approve their own items. Money-moving approvals also respect the legal parameter gate. | لا يمكن لمقدم الطلب اعتماد طلبه بنفسه. وتخضع موافقات تحريك الأموال لبوابة المعايير القانونية أيضًا. | SOURCE_APPROVED | none | approval |  |  |  |
| `approveAction` | Approve | اعتماد | SOURCE_APPROVED | none | approval |  |  |  |
| `checkerCol` | Reviewer | المراجع | SOURCE_APPROVED | none | none |  |  |  |
| `claimCount` | Claims | المطالبات | SOURCE_APPROVED | none | none |  |  |  |
| `claimIdCol` | Claim reference | مرجع المطالبة | SOURCE_APPROVED | none | reference |  |  |  |
| `counselRefCol` | Counsel reference | مرجع المستشار | SOURCE_APPROVED | none | reference |  |  |  |
| `countryCol` | Country | البلد | SOURCE_APPROVED | none | none |  |  |  |
| `currencyCol` | Currency | العملة | SOURCE_APPROVED | none | none |  |  |  |
| `dialogCancel` | Cancel | إلغاء | SOURCE_APPROVED | none | none |  |  |  |
| `dialogConfirm` | Record proposal | تسجيل الاقتراح | SOURCE_APPROVED | none | none |  |  |  |
| `dialogDescription` | This creates a maker-checker proposal only. Nothing executes without the required approval and active gate. | ينشئ هذا الإجراء اقتراح مراجعة ثنائية فقط. لا يُنفّذ شيء دون الاعتماد المطلوب والبوابة المفعّلة. | SOURCE_APPROVED | none | approval |  |  |  |
| `dialogTitleFallback` | Confirm proposal | تأكيد الاقتراح | SOURCE_APPROVED | none | none |  |  |  |
| `dialogWorking` | Recording proposal | جارٍ تسجيل الاقتراح | SOURCE_APPROVED | none | none |  |  |  |
| `emptyFiltered` | No rows match this filter | لا توجد صفوف تطابق هذا التصفية | SOURCE_APPROVED | none | none |  |  |  |
| `exposureClaims` | Claims total | إجمالي المطالبات | SOURCE_APPROVED | none | none |  |  |  |
| `exposureHolds` | Held total | إجمالي الحجوزات | SOURCE_APPROVED | none | hold |  |  |  |
| `exposureTitle` | Exposure summary by currency | ملخص الانكشاف حسب العملة | SOURCE_APPROVED | none | none |  |  |  |
| `flagOffHolds` | Hold automation switch is off. Review still works and stored holds are untouched. | مفتاح أتمتة الحجز متوقف. المراجعة ما زالت متاحة والحجوزات المخزنة لم تُمس. | SOURCE_APPROVED | none | hold |  |  |  |
| `flagOffRecovery` | Recovery switch is off. New recovery actions are hidden; existing records are untouched. | مفتاح الاسترداد متوقف. أُخفيت إجراءات الاسترداد الجديدة ولم تُمس السجلات الموجودة. | SOURCE_APPROVED | none | recovery |  |  |  |
| `gateActiveLabel` | Active | مفعّلة | SOURCE_APPROVED | none | none |  |  |  |
| `gateActiveNote` | Parameters for this country are validated and within their effective dates. | معايير هذا البلد معتمدة وضمن تواريخ سريانها. | SOURCE_APPROVED | none | validation |  |  |  |
| `gateInactiveLabel` | Inactive unvalidated | معطلة لعدم الاعتماد | SOURCE_APPROVED | none | none |  |  |  |
| `gateInactiveNote` | Money-moving actions stay blocked until qualified validation is recorded for every required parameter. | تبقى العمليات المحركة للأموال متوقفة إلى أن يُسجّل الاعتماد المؤهل لكل معيار مطلوب. | SOURCE_APPROVED | none | validation |  |  |  |
| `gateMissingLabel` | Missing parameters | المعايير الناقصة | SOURCE_APPROVED | none | none |  |  |  |
| `gateTitle` | Legal parameter gate | بوابة المعايير القانونية | SOURCE_APPROVED | none | none |  |  |  |
| `holdClassCol` | Hold class | فئة الحجز | SOURCE_APPROVED | none | hold |  |  |  |
| `holdClassDispute` | Dispute hold class | فئة حجز نزاع | SOURCE_APPROVED | none | dispute, hold |  |  |  |
| `holdClassRegulatory` | Regulatory hold class | فئة حجز تنظيمية | SOURCE_APPROVED | none | hold |  |  |  |
| `holdClassRisk` | Risk review hold class | فئة حجز مراجعة مخاطر | SOURCE_APPROVED | none | hold |  |  |  |
| `holdCount` | Holds | الحجوزات | SOURCE_APPROVED | none | hold |  |  |  |
| `holdIdCol` | Hold reference | مرجع الحجز | SOURCE_APPROVED | none | hold, reference |  |  |  |
| `ledgerLinksCol` | Ledger entries | قيود السجل | SOURCE_APPROVED | none | none |  |  |  |
| `makerCheckerRequired` | Second reviewer required | يشترط مراجع ثانٍ | SOURCE_APPROVED | none | none |  |  |  |
| `makerCol` | Proposer | مقدم الطلب | SOURCE_APPROVED | none | none |  |  |  |
| `moneyBlockedExplain` | Actions that move money require an active validated parameter gate, flag on and an action service. | تتطلب الإجراءات المحركة للأموال بوابة معايير معتمدة ومفعّلة ومفتاح ميزة مفعّل وخدمة تنفيذ متصلة. | SOURCE_APPROVED | none | validation |  |  |  |
| `moneyMovingBadge` | Money action | إجراء مالي | SOURCE_APPROVED | none | none |  |  |  |
| `na` | Not available | غير متوفر | SOURCE_APPROVED | none | available |  |  |  |
| `noValueSet` | No value entered | لم تُدخل قيمة | SOURCE_APPROVED | none | none |  |  |  |
| `paramKeyCol` | Parameter key | مفتاح المعيار | SOURCE_APPROVED | none | none |  |  |  |
| `paramPendingReview` | Pending legal review | بانتظار المراجعة القانونية | SOURCE_APPROVED | none | pending |  |  |  |
| `paramUnvalidated` | Unvalidated | غير معتمد | SOURCE_APPROVED | none | none |  |  |  |
| `paramValidated` | Validated | معتمد | SOURCE_APPROVED | none | validation |  |  |  |
| `paramValidationCol` | Validation state | حالة الاعتماد | SOURCE_APPROVED | none | validation |  |  |  |
| `paramValueCol` | Recorded value | القيمة المسجلة | SOURCE_APPROVED | none | none |  |  |  |
| `parametersNote` | Unvalidated or empty parameters never substitute defaults and never become operational. | المعايير غير المعتمدة أو الفارغة لا تستخدم قيمًا افتراضية ولا تصبح مفعّلة أبدًا. | SOURCE_APPROVED | none | none |  |  |  |
| `partialReleaseAction` | Propose partial release | اقتراح إفراج جزئي | SOURCE_APPROVED | none | none |  |  |  |
| `polActive` | Active | نشط | SOURCE_APPROVED | none | none |  |  |  |
| `polApproved` | Approved | معتمد | SOURCE_APPROVED | none | approval |  |  |  |
| `polDraft` | Draft | مسودة | SOURCE_APPROVED | none | none |  |  |  |
| `polExpired` | Expired | منتهي | SOURCE_APPROVED | none | none |  |  |  |
| `polPendingValidation` | Pending validation | بانتظار الاعتماد | SOURCE_APPROVED | none | pending, validation |  |  |  |
| `polScheduled` | Scheduled | مجدول | SOURCE_APPROVED | none | none |  |  |  |
| `polSuperseded` | Superseded | مستبدل | SOURCE_APPROVED | none | none |  |  |  |
| `polSuspended` | Suspended | معلّق | SOURCE_APPROVED | none | none |  |  |  |
| `polValidated` | Validated | تم التحقق منه | SOURCE_APPROVED | none | validation |  |  |  |
| `policyActionPropose` | Propose policy version | اقتراح إصدار سياسة | SOURCE_APPROVED | none | none |  |  |  |
| `policyVersionCol` | Policy version | إصدار السياسة | SOURCE_APPROVED | none | none |  |  |  |
| `previewBadge` | Synthetic preview | معاينة تجريبية | SOURCE_APPROVED | none | none |  |  |  |
| `previewBanner` | Preview data shown. Live recovery endpoints are not connected yet; no real operation is sent. | تُعرض بيانات تجريبية. واجهات الاسترداد الحية غير متصلة بعد، ولا تُرسل أي عملية فعلية. | SOURCE_APPROVED | none | recovery |  |  |  |
| `reasonAlreadyDecided` | Already decided | تم البت فيه بالفعل | SOURCE_APPROVED | none | none |  |  |  |
| `reasonCodeCol` | Reason code | رمز السبب | SOURCE_APPROVED | none | none |  |  |  |
| `reasonFlagOff` | Blocked because the feature switch is off | متوقف لأن مفتاح الميزة معطل | SOURCE_APPROVED | none | none |  |  |  |
| `reasonGateInactive` | Blocked because parameters are not validated | متوقف لأن المعايير غير معتمدة | SOURCE_APPROVED | none | validation |  |  |  |
| `reasonPortUnavailable` | Action service is not connected | خدمة الإجراء غير متصلة | SOURCE_APPROVED | none | none |  |  |  |
| `reasonReady` | Ready to send to service | جاهز للإرسال إلى الخدمة | SOURCE_APPROVED | none | none |  |  |  |
| `reasonSelfApproval` | Blocked because proposer cannot self-approve | متوقف لأن مقدم الطلب لا يعتمد طلبه بنفسه | SOURCE_APPROVED | none | approval |  |  |  |
| `reconPendingBadge` | Not reconciled yet | لم تتم المطابقة بعد | SOURCE_APPROVED | none | reconciliation |  |  |  |
| `reconPendingNote` | Ledger reconciliation needs the server report endpoint. No balanced claim is shown before it is verified. | تتطلب مطابقة السجل نقطة نهاية تقارير الخادم. لا يُعرض تأكيد توازن قبل التحقق منه. | SOURCE_APPROVED | none | reconciliation |  |  |  |
| `reviewAction` | Review claim | مراجعة المطالبة | SOURCE_APPROVED | none | none |  |  |  |
| `reviewDueCol` | Review due | موعد المراجعة | SOURCE_APPROVED | none | none |  |  |  |
| `reviewHoldAction` | Review hold | مراجعة الحجز | SOURCE_APPROVED | none | hold |  |  |  |
| `searchLabel` | Filter rows | تصفية الصفوف | SOURCE_APPROVED | none | none |  |  |  |
| `searchPlaceholder` | Filter by reference or country | صفِّ حسب المرجع أو البلد | SOURCE_APPROVED | none | reference |  |  |  |
| `stAllocated` | Allocated | مخصّص | SOURCE_APPROVED | none | none |  |  |  |
| `stOpen` | Open | مفتوح | SOURCE_APPROVED | none | none |  |  |  |
| `stPaused` | Paused | متوقف مؤقتًا | SOURCE_APPROVED | none | none |  |  |  |
| `stPending` | Pending | قيد الانتظار | SOURCE_APPROVED | none | pending |  |  |  |
| `stRejected` | Rejected | مرفوض | SOURCE_APPROVED | none | none |  |  |  |
| `stUnknown` | Other state | حالة أخرى | SOURCE_APPROVED | none | none |  |  |  |
| `statusCol` | Status | الحالة | SOURCE_APPROVED | none | none |  |  |  |
| `subjectCol` | Subject | العنصر | SOURCE_APPROVED | none | none |  |  |  |
| `subtitle` | Policies, parameters, claims, holds, approvals and audit trail under inactive-until-validated legal parameters. | السياسات والمعايير والمطالبات والحجوزات والموافقات وسجل التدقيق مع بقاء المعايير القانونية غير المعتمدة معطلة. | SOURCE_APPROVED | none | approval, hold, validation |  |  |  |
| `tabApprovals` | Approvals | الموافقات | SOURCE_APPROVED | none | approval |  |  |  |
| `tabAudit` | Audit history | سجل التدقيق | SOURCE_APPROVED | none | none |  |  |  |
| `tabClaims` | Claims | المطالبات | SOURCE_APPROVED | none | none |  |  |  |
| `tabHolds` | Holds | الحجوزات | SOURCE_APPROVED | none | hold |  |  |  |
| `tabOverview` | Overview | نظرة عامة | SOURCE_APPROVED | none | none |  |  |  |
| `tabOverviewLabel` | Overview | نظرة عامة | SOURCE_APPROVED | none | none |  |  |  |
| `tabParameters` | Parameters | المعايير | SOURCE_APPROVED | none | none |  |  |  |
| `tabPolicies` | Policies | السياسات | SOURCE_APPROVED | none | none |  |  |  |
| `tabReconciliation` | Reconciliation | المطابقة | SOURCE_APPROVED | none | reconciliation |  |  |  |
| `tabsAria` | Recovery and holds sections | أقسام الاسترداد والحجوزات | SOURCE_APPROVED | none | hold, recovery |  |  |  |
| `timeCol` | Updated time | وقت التحديث | SOURCE_APPROVED | none | none |  |  |  |
| `title` | Pay recovery and holds governance | حوكمة الاسترداد المالي والحجوزات | SOURCE_APPROVED | none | hold, recovery |  |  |  |
| `trailActor` | Actor | المنفّذ | SOURCE_APPROVED | none | none |  |  |  |
| `trailMakerChecker` | Approval rule | قاعدة الاعتماد | SOURCE_APPROVED | none | approval |  |  |  |
| `trailTime` | Requested at | وقت الطلب | SOURCE_APPROVED | none | none |  |  |  |
| `versionCol` | Version | الإصدار | SOURCE_APPROVED | none | none |  |  |  |
| `writeOffAction` | Propose write-off | اقتراح شطب | SOURCE_APPROVED | none | none |  |  |  |

### Marketplace ops (`apps/ops` pay-recovery screens) — `fr` (115 rows, source status `MACHINE_DRAFT`)

| Key | English source | Current target | Source status | Placeholders (en / target) | Financial/legal terms (en) | Reviewer | Date | Decision |
|---|---|---|---|---|---|---|---|---|
| `actionCodeCol` | Action code | Code d'action | MACHINE_DRAFT | none | none |  |  |  |
| `actionFailed` | Proposal was not accepted, code | La proposition n'a pas été acceptée, code | MACHINE_DRAFT | none | none |  |  |  |
| `actionSuccess` | Proposal recorded with code | Proposition enregistrée avec le code | MACHINE_DRAFT | none | none |  |  |  |
| `actionsCol` | Actions | Actions | MACHINE_DRAFT | none | none |  |  |  |
| `actorCol` | Actor | Acteur | MACHINE_DRAFT | none | none |  |  |  |
| `ageCol` | Age days | Âge en jours | MACHINE_DRAFT | none | none |  |  |  |
| `ageD0_30` | 0 to 30 days | De 0 à 30 jours | MACHINE_DRAFT | none | none |  |  |  |
| `ageD31_60` | 31 to 60 days | De 31 à 60 jours | MACHINE_DRAFT | none | none |  |  |  |
| `ageD61_90` | 61 to 90 days | De 61 à 90 jours | MACHINE_DRAFT | none | none |  |  |  |
| `ageD90p` | More than 90 days | Plus de 90 jours | MACHINE_DRAFT | none | none |  |  |  |
| `agingBucketCol` | Age bucket | Tranche d'âge | MACHINE_DRAFT | none | none |  |  |  |
| `agingTitle` | Claim age buckets | Tranches d'âge des réclamations | MACHINE_DRAFT | none | none |  |  |  |
| `amountCol` | Amount | Montant | MACHINE_DRAFT | none | none |  |  |  |
| `approvalIdCol` | Approval reference | Référence d'approbation | MACHINE_DRAFT | none | approval, reference |  |  |  |
| `approvalKindCol` | Approval kind | Type d'approbation | MACHINE_DRAFT | none | approval |  |  |  |
| `approvalsMakerLabel` | Approval trail | Piste d'approbation | MACHINE_DRAFT | none | approval |  |  |  |
| `approvalsNote` | Proposers cannot approve their own items. Money-moving approvals also respect the legal parameter gate. | Un proposeur ne peut pas approuver ses propres demandes. Les approbations financières respectent aussi la barrière des paramètres légaux. | MACHINE_DRAFT | none | approval |  |  |  |
| `approveAction` | Approve | Approuver | MACHINE_DRAFT | none | approval |  |  |  |
| `checkerCol` | Reviewer | Réviseur | MACHINE_DRAFT | none | none |  |  |  |
| `claimCount` | Claims | Réclamations | MACHINE_DRAFT | none | none |  |  |  |
| `claimIdCol` | Claim reference | Référence de réclamation | MACHINE_DRAFT | none | reference |  |  |  |
| `counselRefCol` | Counsel reference | Référence du conseil | MACHINE_DRAFT | none | reference |  |  |  |
| `countryCol` | Country | Pays | MACHINE_DRAFT | none | none |  |  |  |
| `currencyCol` | Currency | Devise | MACHINE_DRAFT | none | none |  |  |  |
| `dialogCancel` | Cancel | Annuler | MACHINE_DRAFT | none | none |  |  |  |
| `dialogConfirm` | Record proposal | Enregistrer la proposition | MACHINE_DRAFT | none | none |  |  |  |
| `dialogDescription` | This creates a maker-checker proposal only. Nothing executes without the required approval and active gate. | Cette action crée uniquement une proposition à double contrôle. Rien ne s'exécute sans l'approbation requise et une barrière active. | MACHINE_DRAFT | none | approval |  |  |  |
| `dialogTitleFallback` | Confirm proposal | Confirmer la proposition | MACHINE_DRAFT | none | none |  |  |  |
| `dialogWorking` | Recording proposal | Enregistrement de la proposition | MACHINE_DRAFT | none | none |  |  |  |
| `emptyFiltered` | No rows match this filter | Aucune ligne ne correspond à ce filtre | MACHINE_DRAFT | none | none |  |  |  |
| `exposureClaims` | Claims total | Total des réclamations | MACHINE_DRAFT | none | none |  |  |  |
| `exposureHolds` | Held total | Total bloqué | MACHINE_DRAFT | none | hold |  |  |  |
| `exposureTitle` | Exposure summary by currency | Résumé de l'exposition par devise | MACHINE_DRAFT | none | none |  |  |  |
| `flagOffHolds` | Hold automation switch is off. Review still works and stored holds are untouched. | Le commutateur d'automatisation des blocages est désactivé. La revue reste possible et les blocages stockés restent intacts. | MACHINE_DRAFT | none | hold |  |  |  |
| `flagOffRecovery` | Recovery switch is off. New recovery actions are hidden; existing records are untouched. | Le commutateur de recouvrement est désactivé. Les nouvelles actions sont masquées et les enregistrements existants restent intacts. | MACHINE_DRAFT | none | recovery |  |  |  |
| `gateActiveLabel` | Active | Active | MACHINE_DRAFT | none | none |  |  |  |
| `gateActiveNote` | Parameters for this country are validated and within their effective dates. | Les paramètres de ce pays sont validés et dans leurs dates de validité. | MACHINE_DRAFT | none | validation |  |  |  |
| `gateInactiveLabel` | Inactive unvalidated | Inactive non validée | MACHINE_DRAFT | none | none |  |  |  |
| `gateInactiveNote` | Money-moving actions stay blocked until qualified validation is recorded for every required parameter. | Les opérations financières restent bloquées tant que chaque paramètre requis n'a pas une validation qualifiée enregistrée. | MACHINE_DRAFT | none | validation |  |  |  |
| `gateMissingLabel` | Missing parameters | Paramètres manquants | MACHINE_DRAFT | none | none |  |  |  |
| `gateTitle` | Legal parameter gate | Barrière des paramètres légaux | MACHINE_DRAFT | none | none |  |  |  |
| `holdClassCol` | Hold class | Classe de blocage | MACHINE_DRAFT | none | hold |  |  |  |
| `holdClassDispute` | Dispute hold class | Classe de blocage litigieux | MACHINE_DRAFT | none | dispute, hold |  |  |  |
| `holdClassRegulatory` | Regulatory hold class | Classe de blocage réglementaire | MACHINE_DRAFT | none | hold |  |  |  |
| `holdClassRisk` | Risk review hold class | Classe de blocage risque | MACHINE_DRAFT | none | hold |  |  |  |
| `holdCount` | Holds | Blocages | MACHINE_DRAFT | none | hold |  |  |  |
| `holdIdCol` | Hold reference | Référence du blocage | MACHINE_DRAFT | none | hold, reference |  |  |  |
| `ledgerLinksCol` | Ledger entries | Écritures comptables | MACHINE_DRAFT | none | none |  |  |  |
| `makerCheckerRequired` | Second reviewer required | Second réviseur obligatoire | MACHINE_DRAFT | none | none |  |  |  |
| `makerCol` | Proposer | Proposeur | MACHINE_DRAFT | none | none |  |  |  |
| `moneyBlockedExplain` | Actions that move money require an active validated parameter gate, flag on and an action service. | Les actions qui déplacent de l'argent exigent une barrière de paramètres validés et active, un commutateur actif et un service d'action connecté. | MACHINE_DRAFT | none | validation |  |  |  |
| `moneyMovingBadge` | Money action | Action financière | MACHINE_DRAFT | none | none |  |  |  |
| `na` | Not available | Non disponible | MACHINE_DRAFT | none | available |  |  |  |
| `noValueSet` | No value entered | Aucune valeur saisie | MACHINE_DRAFT | none | none |  |  |  |
| `paramKeyCol` | Parameter key | Clé du paramètre | MACHINE_DRAFT | none | none |  |  |  |
| `paramPendingReview` | Pending legal review | En attente de revue juridique | MACHINE_DRAFT | none | pending |  |  |  |
| `paramUnvalidated` | Unvalidated | Non validé | MACHINE_DRAFT | none | none |  |  |  |
| `paramValidated` | Validated | Validé | MACHINE_DRAFT | none | validation |  |  |  |
| `paramValidationCol` | Validation state | État de validation | MACHINE_DRAFT | none | validation |  |  |  |
| `paramValueCol` | Recorded value | Valeur enregistrée | MACHINE_DRAFT | none | none |  |  |  |
| `parametersNote` | Unvalidated or empty parameters never substitute defaults and never become operational. | Les paramètres non validés ou vides n'utilisent jamais de valeur par défaut et ne deviennent pas opérationnels. | MACHINE_DRAFT | none | none |  |  |  |
| `partialReleaseAction` | Propose partial release | Proposer une libération partielle | MACHINE_DRAFT | none | none |  |  |  |
| `polActive` | Active | Actif | MACHINE_DRAFT | none | none |  |  |  |
| `polApproved` | Approved | Approuvé | MACHINE_DRAFT | none | approval |  |  |  |
| `polDraft` | Draft | Brouillon | MACHINE_DRAFT | none | none |  |  |  |
| `polExpired` | Expired | Expiré | MACHINE_DRAFT | none | none |  |  |  |
| `polPendingValidation` | Pending validation | En attente de validation | MACHINE_DRAFT | none | pending, validation |  |  |  |
| `polScheduled` | Scheduled | Planifié | MACHINE_DRAFT | none | none |  |  |  |
| `polSuperseded` | Superseded | Remplacé | MACHINE_DRAFT | none | none |  |  |  |
| `polSuspended` | Suspended | Suspendu | MACHINE_DRAFT | none | none |  |  |  |
| `polValidated` | Validated | Vérifié | MACHINE_DRAFT | none | validation |  |  |  |
| `policyActionPropose` | Propose policy version | Proposer une version de politique | MACHINE_DRAFT | none | none |  |  |  |
| `policyVersionCol` | Policy version | Version de politique | MACHINE_DRAFT | none | none |  |  |  |
| `previewBadge` | Synthetic preview | Aperçu synthétique | MACHINE_DRAFT | none | none |  |  |  |
| `previewBanner` | Preview data shown. Live recovery endpoints are not connected yet; no real operation is sent. | Données d'aperçu affichées. Les services de recouvrement réels ne sont pas encore connectés et aucune opération réelle n'est envoyée. | MACHINE_DRAFT | none | recovery |  |  |  |
| `reasonAlreadyDecided` | Already decided | Déjà décidé | MACHINE_DRAFT | none | none |  |  |  |
| `reasonCodeCol` | Reason code | Code de motif | MACHINE_DRAFT | none | none |  |  |  |
| `reasonFlagOff` | Blocked because the feature switch is off | Bloqué car le commutateur de fonctionnalité est désactivé | MACHINE_DRAFT | none | none |  |  |  |
| `reasonGateInactive` | Blocked because parameters are not validated | Bloqué car les paramètres ne sont pas validés | MACHINE_DRAFT | none | validation |  |  |  |
| `reasonPortUnavailable` | Action service is not connected | Le service d'action n'est pas connecté | MACHINE_DRAFT | none | none |  |  |  |
| `reasonReady` | Ready to send to service | Prêt à envoyer au service | MACHINE_DRAFT | none | none |  |  |  |
| `reasonSelfApproval` | Blocked because proposer cannot self-approve | Bloqué car le proposeur ne peut pas s'auto-approuver | MACHINE_DRAFT | none | approval |  |  |  |
| `reconPendingBadge` | Not reconciled yet | Pas encore rapproché | MACHINE_DRAFT | none | reconciliation |  |  |  |
| `reconPendingNote` | Ledger reconciliation needs the server report endpoint. No balanced claim is shown before it is verified. | Le rapprochement comptable nécessite le service de rapport du serveur. Aucun équilibre n'est annoncé avant vérification. | MACHINE_DRAFT | none | reconciliation |  |  |  |
| `reviewAction` | Review claim | Examiner la réclamation | MACHINE_DRAFT | none | none |  |  |  |
| `reviewDueCol` | Review due | Échéance de revue | MACHINE_DRAFT | none | none |  |  |  |
| `reviewHoldAction` | Review hold | Examiner le blocage | MACHINE_DRAFT | none | hold |  |  |  |
| `searchLabel` | Filter rows | Filtrer les lignes | MACHINE_DRAFT | none | none |  |  |  |
| `searchPlaceholder` | Filter by reference or country | Filtrer par référence ou par pays | MACHINE_DRAFT | none | reference |  |  |  |
| `stAllocated` | Allocated | Alloué | MACHINE_DRAFT | none | none |  |  |  |
| `stOpen` | Open | Ouvert | MACHINE_DRAFT | none | none |  |  |  |
| `stPaused` | Paused | En pause | MACHINE_DRAFT | none | none |  |  |  |
| `stPending` | Pending | En attente | MACHINE_DRAFT | none | pending |  |  |  |
| `stRejected` | Rejected | Rejeté | MACHINE_DRAFT | none | none |  |  |  |
| `stUnknown` | Other state | Autre état | MACHINE_DRAFT | none | none |  |  |  |
| `statusCol` | Status | Statut | MACHINE_DRAFT | none | none |  |  |  |
| `subjectCol` | Subject | Objet | MACHINE_DRAFT | none | none |  |  |  |
| `subtitle` | Policies, parameters, claims, holds, approvals and audit trail under inactive-until-validated legal parameters. | Politiques, paramètres, réclamations, blocages, approbations et piste d'audit avec paramètres légaux non validés maintenus inactifs. | MACHINE_DRAFT | none | approval, hold, validation |  |  |  |
| `tabApprovals` | Approvals | Approbations | MACHINE_DRAFT | none | approval |  |  |  |
| `tabAudit` | Audit history | Journal d'audit | MACHINE_DRAFT | none | none |  |  |  |
| `tabClaims` | Claims | Réclamations | MACHINE_DRAFT | none | none |  |  |  |
| `tabHolds` | Holds | Blocages | MACHINE_DRAFT | none | hold |  |  |  |
| `tabOverview` | Overview | Vue d'ensemble | MACHINE_DRAFT | none | none |  |  |  |
| `tabOverviewLabel` | Overview | Vue d'ensemble | MACHINE_DRAFT | none | none |  |  |  |
| `tabParameters` | Parameters | Paramètres | MACHINE_DRAFT | none | none |  |  |  |
| `tabPolicies` | Policies | Politiques | MACHINE_DRAFT | none | none |  |  |  |
| `tabReconciliation` | Reconciliation | Rapprochement | MACHINE_DRAFT | none | reconciliation |  |  |  |
| `tabsAria` | Recovery and holds sections | Sections de recouvrement et de blocage | MACHINE_DRAFT | none | hold, recovery |  |  |  |
| `timeCol` | Updated time | Date de mise à jour | MACHINE_DRAFT | none | none |  |  |  |
| `title` | Pay recovery and holds governance | Gouvernance des recouvrements et des blocages | MACHINE_DRAFT | none | hold, recovery |  |  |  |
| `trailActor` | Actor | Acteur | MACHINE_DRAFT | none | none |  |  |  |
| `trailMakerChecker` | Approval rule | Règle d'approbation | MACHINE_DRAFT | none | approval |  |  |  |
| `trailTime` | Requested at | Demandé le | MACHINE_DRAFT | none | none |  |  |  |
| `versionCol` | Version | Version | MACHINE_DRAFT | none | none |  |  |  |
| `writeOffAction` | Propose write-off | Proposer une radiation | MACHINE_DRAFT | none | none |  |  |  |

### Marketplace ops (`apps/ops` pay-recovery screens) — `es` (115 rows, source status `MACHINE_DRAFT`)

| Key | English source | Current target | Source status | Placeholders (en / target) | Financial/legal terms (en) | Reviewer | Date | Decision |
|---|---|---|---|---|---|---|---|---|
| `actionCodeCol` | Action code | Código de acción | MACHINE_DRAFT | none | none |  |  |  |
| `actionFailed` | Proposal was not accepted, code | La propuesta no fue aceptada, código | MACHINE_DRAFT | none | none |  |  |  |
| `actionSuccess` | Proposal recorded with code | Propuesta registrada con código | MACHINE_DRAFT | none | none |  |  |  |
| `actionsCol` | Actions | Acciones | MACHINE_DRAFT | none | none |  |  |  |
| `actorCol` | Actor | Actor | MACHINE_DRAFT | none | none |  |  |  |
| `ageCol` | Age days | Días de antigüedad | MACHINE_DRAFT | none | none |  |  |  |
| `ageD0_30` | 0 to 30 days | De 0 a 30 días | MACHINE_DRAFT | none | none |  |  |  |
| `ageD31_60` | 31 to 60 days | De 31 a 60 días | MACHINE_DRAFT | none | none |  |  |  |
| `ageD61_90` | 61 to 90 days | De 61 a 90 días | MACHINE_DRAFT | none | none |  |  |  |
| `ageD90p` | More than 90 days | Más de 90 días | MACHINE_DRAFT | none | none |  |  |  |
| `agingBucketCol` | Age bucket | Tramo de antigüedad | MACHINE_DRAFT | none | none |  |  |  |
| `agingTitle` | Claim age buckets | Tramos de antigüedad de reclamaciones | MACHINE_DRAFT | none | none |  |  |  |
| `amountCol` | Amount | Importe | MACHINE_DRAFT | none | none |  |  |  |
| `approvalIdCol` | Approval reference | Referencia de aprobación | MACHINE_DRAFT | none | approval, reference |  |  |  |
| `approvalKindCol` | Approval kind | Tipo de aprobación | MACHINE_DRAFT | none | approval |  |  |  |
| `approvalsMakerLabel` | Approval trail | Pista de aprobación | MACHINE_DRAFT | none | approval |  |  |  |
| `approvalsNote` | Proposers cannot approve their own items. Money-moving approvals also respect the legal parameter gate. | El solicitante no puede aprobar sus propias solicitudes. Las aprobaciones que mueven dinero también respetan la barrera de parámetros legales. | MACHINE_DRAFT | none | approval |  |  |  |
| `approveAction` | Approve | Aprobar | MACHINE_DRAFT | none | approval |  |  |  |
| `checkerCol` | Reviewer | Revisor | MACHINE_DRAFT | none | none |  |  |  |
| `claimCount` | Claims | Reclamaciones | MACHINE_DRAFT | none | none |  |  |  |
| `claimIdCol` | Claim reference | Referencia de reclamación | MACHINE_DRAFT | none | reference |  |  |  |
| `counselRefCol` | Counsel reference | Referencia de asesoría | MACHINE_DRAFT | none | reference |  |  |  |
| `countryCol` | Country | País | MACHINE_DRAFT | none | none |  |  |  |
| `currencyCol` | Currency | Moneda | MACHINE_DRAFT | none | none |  |  |  |
| `dialogCancel` | Cancel | Cancelar | MACHINE_DRAFT | none | none |  |  |  |
| `dialogConfirm` | Record proposal | Registrar propuesta | MACHINE_DRAFT | none | none |  |  |  |
| `dialogDescription` | This creates a maker-checker proposal only. Nothing executes without the required approval and active gate. | Esta acción crea solo una propuesta de doble control. Nada se ejecuta sin la aprobación requerida y una barrera activa. | MACHINE_DRAFT | none | approval |  |  |  |
| `dialogTitleFallback` | Confirm proposal | Confirmar propuesta | MACHINE_DRAFT | none | none |  |  |  |
| `dialogWorking` | Recording proposal | Registrando propuesta | MACHINE_DRAFT | none | none |  |  |  |
| `emptyFiltered` | No rows match this filter | Ninguna fila coincide con el filtro | MACHINE_DRAFT | none | none |  |  |  |
| `exposureClaims` | Claims total | Total de reclamaciones | MACHINE_DRAFT | none | none |  |  |  |
| `exposureHolds` | Held total | Total retenido | MACHINE_DRAFT | none | hold |  |  |  |
| `exposureTitle` | Exposure summary by currency | Resumen de exposición por moneda | MACHINE_DRAFT | none | none |  |  |  |
| `flagOffHolds` | Hold automation switch is off. Review still works and stored holds are untouched. | El interruptor de automatización de retenciones está apagado. La revisión sigue disponible y las retenciones guardadas no se tocan. | MACHINE_DRAFT | none | hold |  |  |  |
| `flagOffRecovery` | Recovery switch is off. New recovery actions are hidden; existing records are untouched. | El interruptor de recuperación está apagado. Las nuevas acciones se ocultan y los registros existentes no se tocan. | MACHINE_DRAFT | none | recovery |  |  |  |
| `gateActiveLabel` | Active | Activa | MACHINE_DRAFT | none | none |  |  |  |
| `gateActiveNote` | Parameters for this country are validated and within their effective dates. | Los parámetros de este país están validados y dentro de sus fechas de vigencia. | MACHINE_DRAFT | none | validation |  |  |  |
| `gateInactiveLabel` | Inactive unvalidated | Inactiva sin validar | MACHINE_DRAFT | none | none |  |  |  |
| `gateInactiveNote` | Money-moving actions stay blocked until qualified validation is recorded for every required parameter. | Las operaciones que mueven dinero siguen bloqueadas hasta que se registre validación cualificada de cada parámetro obligatorio. | MACHINE_DRAFT | none | validation |  |  |  |
| `gateMissingLabel` | Missing parameters | Parámetros que faltan | MACHINE_DRAFT | none | none |  |  |  |
| `gateTitle` | Legal parameter gate | Barrera de parámetros legales | MACHINE_DRAFT | none | none |  |  |  |
| `holdClassCol` | Hold class | Clase de retención | MACHINE_DRAFT | none | hold |  |  |  |
| `holdClassDispute` | Dispute hold class | Clase de retención por disputa | MACHINE_DRAFT | none | dispute, hold |  |  |  |
| `holdClassRegulatory` | Regulatory hold class | Clase de retención regulatoria | MACHINE_DRAFT | none | hold |  |  |  |
| `holdClassRisk` | Risk review hold class | Clase de retención por riesgo | MACHINE_DRAFT | none | hold |  |  |  |
| `holdCount` | Holds | Retenciones | MACHINE_DRAFT | none | hold |  |  |  |
| `holdIdCol` | Hold reference | Referencia de retención | MACHINE_DRAFT | none | hold, reference |  |  |  |
| `ledgerLinksCol` | Ledger entries | Apuntes contables | MACHINE_DRAFT | none | none |  |  |  |
| `makerCheckerRequired` | Second reviewer required | Segundo revisor obligatorio | MACHINE_DRAFT | none | none |  |  |  |
| `makerCol` | Proposer | Solicitante | MACHINE_DRAFT | none | none |  |  |  |
| `moneyBlockedExplain` | Actions that move money require an active validated parameter gate, flag on and an action service. | Las acciones que mueven dinero requieren una barrera de parámetros validada y activa, interruptor activo y servicio de acciones conectado. | MACHINE_DRAFT | none | validation |  |  |  |
| `moneyMovingBadge` | Money action | Acción financiera | MACHINE_DRAFT | none | none |  |  |  |
| `na` | Not available | No disponible | MACHINE_DRAFT | none | available |  |  |  |
| `noValueSet` | No value entered | Sin valor introducido | MACHINE_DRAFT | none | none |  |  |  |
| `paramKeyCol` | Parameter key | Clave de parámetro | MACHINE_DRAFT | none | none |  |  |  |
| `paramPendingReview` | Pending legal review | Pendiente de revisión jurídica | MACHINE_DRAFT | none | pending |  |  |  |
| `paramUnvalidated` | Unvalidated | Sin validar | MACHINE_DRAFT | none | none |  |  |  |
| `paramValidated` | Validated | Validado | MACHINE_DRAFT | none | validation |  |  |  |
| `paramValidationCol` | Validation state | Estado de validación | MACHINE_DRAFT | none | validation |  |  |  |
| `paramValueCol` | Recorded value | Valor registrado | MACHINE_DRAFT | none | none |  |  |  |
| `parametersNote` | Unvalidated or empty parameters never substitute defaults and never become operational. | Los parámetros no validados o vacíos nunca usan valores por defecto y nunca se vuelven operativos. | MACHINE_DRAFT | none | none |  |  |  |
| `partialReleaseAction` | Propose partial release | Proponer liberación parcial | MACHINE_DRAFT | none | none |  |  |  |
| `polActive` | Active | Activo | MACHINE_DRAFT | none | none |  |  |  |
| `polApproved` | Approved | Aprobado | MACHINE_DRAFT | none | approval |  |  |  |
| `polDraft` | Draft | Borrador | MACHINE_DRAFT | none | none |  |  |  |
| `polExpired` | Expired | Expirado | MACHINE_DRAFT | none | none |  |  |  |
| `polPendingValidation` | Pending validation | Pendiente de validación | MACHINE_DRAFT | none | pending, validation |  |  |  |
| `polScheduled` | Scheduled | Programado | MACHINE_DRAFT | none | none |  |  |  |
| `polSuperseded` | Superseded | Sustituido | MACHINE_DRAFT | none | none |  |  |  |
| `polSuspended` | Suspended | Suspendido | MACHINE_DRAFT | none | none |  |  |  |
| `polValidated` | Validated | Verificado | MACHINE_DRAFT | none | validation |  |  |  |
| `policyActionPropose` | Propose policy version | Proponer versión de política | MACHINE_DRAFT | none | none |  |  |  |
| `policyVersionCol` | Policy version | Versión de política | MACHINE_DRAFT | none | none |  |  |  |
| `previewBadge` | Synthetic preview | Vista previa sintética | MACHINE_DRAFT | none | none |  |  |  |
| `previewBanner` | Preview data shown. Live recovery endpoints are not connected yet; no real operation is sent. | Se muestran datos de vista previa. Los servicios reales de recuperación aún no están conectados y no se envía ninguna operación real. | MACHINE_DRAFT | none | recovery |  |  |  |
| `reasonAlreadyDecided` | Already decided | Ya decidido | MACHINE_DRAFT | none | none |  |  |  |
| `reasonCodeCol` | Reason code | Código de motivo | MACHINE_DRAFT | none | none |  |  |  |
| `reasonFlagOff` | Blocked because the feature switch is off | Bloqueado porque el interruptor está apagado | MACHINE_DRAFT | none | none |  |  |  |
| `reasonGateInactive` | Blocked because parameters are not validated | Bloqueado porque los parámetros no están validados | MACHINE_DRAFT | none | validation |  |  |  |
| `reasonPortUnavailable` | Action service is not connected | El servicio de acciones no está conectado | MACHINE_DRAFT | none | none |  |  |  |
| `reasonReady` | Ready to send to service | Listo para enviar al servicio | MACHINE_DRAFT | none | none |  |  |  |
| `reasonSelfApproval` | Blocked because proposer cannot self-approve | Bloqueado porque el solicitante no puede autoaprobarse | MACHINE_DRAFT | none | approval |  |  |  |
| `reconPendingBadge` | Not reconciled yet | Sin conciliar todavía | MACHINE_DRAFT | none | reconciliation |  |  |  |
| `reconPendingNote` | Ledger reconciliation needs the server report endpoint. No balanced claim is shown before it is verified. | La conciliación contable necesita el servicio de informes del servidor. No se muestra ningún equilibrio antes de verificarlo. | MACHINE_DRAFT | none | reconciliation |  |  |  |
| `reviewAction` | Review claim | Revisar reclamación | MACHINE_DRAFT | none | none |  |  |  |
| `reviewDueCol` | Review due | Fecha de revisión | MACHINE_DRAFT | none | none |  |  |  |
| `reviewHoldAction` | Review hold | Revisar retención | MACHINE_DRAFT | none | hold |  |  |  |
| `searchLabel` | Filter rows | Filtrar filas | MACHINE_DRAFT | none | none |  |  |  |
| `searchPlaceholder` | Filter by reference or country | Filtrar por referencia o país | MACHINE_DRAFT | none | reference |  |  |  |
| `stAllocated` | Allocated | Asignado | MACHINE_DRAFT | none | none |  |  |  |
| `stOpen` | Open | Abierto | MACHINE_DRAFT | none | none |  |  |  |
| `stPaused` | Paused | En pausa | MACHINE_DRAFT | none | none |  |  |  |
| `stPending` | Pending | Pendiente | MACHINE_DRAFT | none | pending |  |  |  |
| `stRejected` | Rejected | Rechazado | MACHINE_DRAFT | none | none |  |  |  |
| `stUnknown` | Other state | Otro estado | MACHINE_DRAFT | none | none |  |  |  |
| `statusCol` | Status | Estado | MACHINE_DRAFT | none | none |  |  |  |
| `subjectCol` | Subject | Elemento | MACHINE_DRAFT | none | none |  |  |  |
| `subtitle` | Policies, parameters, claims, holds, approvals and audit trail under inactive-until-validated legal parameters. | Políticas, parámetros, reclamaciones, retenciones, aprobaciones y pista de auditoría con parámetros legales no validados inactivos. | MACHINE_DRAFT | none | approval, hold, validation |  |  |  |
| `tabApprovals` | Approvals | Aprobaciones | MACHINE_DRAFT | none | approval |  |  |  |
| `tabAudit` | Audit history | Historial de auditoría | MACHINE_DRAFT | none | none |  |  |  |
| `tabClaims` | Claims | Reclamaciones | MACHINE_DRAFT | none | none |  |  |  |
| `tabHolds` | Holds | Retenciones | MACHINE_DRAFT | none | hold |  |  |  |
| `tabOverview` | Overview | Resumen | MACHINE_DRAFT | none | none |  |  |  |
| `tabOverviewLabel` | Overview | Resumen | MACHINE_DRAFT | none | none |  |  |  |
| `tabParameters` | Parameters | Parámetros | MACHINE_DRAFT | none | none |  |  |  |
| `tabPolicies` | Policies | Políticas | MACHINE_DRAFT | none | none |  |  |  |
| `tabReconciliation` | Reconciliation | Conciliación | MACHINE_DRAFT | none | reconciliation |  |  |  |
| `tabsAria` | Recovery and holds sections | Secciones de recuperación y retenciones | MACHINE_DRAFT | none | hold, recovery |  |  |  |
| `timeCol` | Updated time | Fecha de actualización | MACHINE_DRAFT | none | none |  |  |  |
| `title` | Pay recovery and holds governance | Gobernanza de recuperación y retenciones | MACHINE_DRAFT | none | hold, recovery |  |  |  |
| `trailActor` | Actor | Actor | MACHINE_DRAFT | none | none |  |  |  |
| `trailMakerChecker` | Approval rule | Regla de aprobación | MACHINE_DRAFT | none | approval |  |  |  |
| `trailTime` | Requested at | Solicitado el | MACHINE_DRAFT | none | none |  |  |  |
| `versionCol` | Version | Versión | MACHINE_DRAFT | none | none |  |  |  |
| `writeOffAction` | Propose write-off | Proponer baja contable | MACHINE_DRAFT | none | none |  |  |  |

