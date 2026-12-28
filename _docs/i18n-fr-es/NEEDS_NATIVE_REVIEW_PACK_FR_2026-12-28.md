# French native review pack — Clinic T3 copy (`NEEDS_NATIVE_REVIEW`)

> **NOT REVIEWED. Every `Reviewer` cell in this file is blank.** This is a review queue, not a review. Clinic catalogue rows remain `MACHINE_DRAFT` machine text; outbound rows keep the source status shown (`MACHINE_DRAFT` or `NEEDS_NATIVE_REVIEW`); emergency rows are `NEEDS_HUMAN` (tier T3). Nothing here is `HUMAN_REVIEWED` or `NATIVE_CRITICAL_APPROVED`, and no row is claimed as native-reviewed.
>
> **Flags stay OFF; no locale file is edited; no review status is written.** This pack edits no `apps/web/src/locales/*.json`, no server template, no flag definition or value and records no gate. `platform.i18n_fr`, `platform.i18n_es` and `clinic.comms_via_hub` are `Launch-locked` in the Clinic key mirror and stay OFF (see section 8). T3 copy stays held behind the runtime critical-key filter until a native reviewer and the domain owner sign it.

## 1. What this pack is

One file per locale for queue row Q-216: a **NEEDS_NATIVE_REVIEW** pack for French. It covers the three requested review areas for Clinic: Clinic web T3 catalogue copy (clinical, consent, financial, legal), the WhatsApp / outbound template vendor-approval queue, and the emergency keyword lists plus emergency guidance copy.

- **Part A — Clinic web T3 catalogue.** Every key held by `isCriticalKey` in `apps/web/src/lib/i18n-critical.ts` at the recorded revision, grouped by primary risk class, one row per key: source key, English source text, French machine text, other classes the key also matches, and an empty Reviewer field.
- **Part B — WhatsApp / outbound template vendor-approval queue.** Read-only snapshot of the shared platform comms copy for the Clinic product prefix (`clinic.*`), one row per template field (`text`, `subject`), with source review status and vendor-approval status.
- **Part C — Emergency keywords and guidance copy.** Read-only snapshot of the French emergency keyword list by category, its English category anchors, and the emergency guidance copy.

This pack is **not** a gate, a sign-off, a status flip or a translation update. Review decisions stay human; no source review status is changed by this file or by the generator.

### Rows in this file

| Part | Review area | Rows | Source status of the machine text | Who must review |
| --- | --- | --- | --- | --- |
| A | Clinic web T3 catalogue — Clinical (A1) | 272 | `MACHINE_DRAFT` (catalogue) / held | clinical lead + native French reader |
| A | Clinic web T3 catalogue — Consent (A2) | 50 | `MACHINE_DRAFT` (catalogue) / held | counsel + native French reader |
| A | Clinic web T3 catalogue — Financial (A3) | 597 | `MACHINE_DRAFT` (catalogue) / held | finance + native French reader |
| A | Clinic web T3 catalogue — Legal (A4) | 46 | `MACHINE_DRAFT` (catalogue) / held | counsel + native French reader |
| A | **Subtotal Part A** | **965** |  |  |
| B | WhatsApp / outbound template copy — Clinical domain (B1) | 8 | `NEEDS_NATIVE_REVIEW` + `VENDOR_APPROVAL_PENDING` on text | clinical lead + native French reader; vendor approval separate |
| B | WhatsApp / outbound template copy — Consent domain (B2) | 2 | `NEEDS_NATIVE_REVIEW` + `VENDOR_APPROVAL_PENDING` on text | counsel + native French reader; vendor approval separate |
| B | WhatsApp / outbound template copy — Financial domain (B3) | 4 | `NEEDS_NATIVE_REVIEW` + `VENDOR_APPROVAL_PENDING` on text | finance + native French reader; vendor approval separate |
| B | WhatsApp / outbound template copy — Messaging domain (B4) | 26 | `MACHINE_DRAFT` + `VENDOR_APPROVAL_PENDING` on text | native French reader; vendor approval separate |
| B | **Subtotal Part B** | **40** |  |  |
| C | Emergency keywords by category (C1–C9) | 97 | `NEEDS_HUMAN`, tier T3 | fr: CMO; es: native clinical reviewer (source approver: CMO and a native clinical reviewer) |
| C | Emergency guidance copy (C10) | 1 | `NEEDS_HUMAN`, tier T3 | fr: CMO; es: native clinical reviewer |
| C | **Subtotal Part C** | **98** |  |  |
|  | **Total rows in this file** | **1103** |  |  |


## 2. Sources read (immutable snapshot)

Snapshot file: `_docs/i18n-fr-es/native-review-pack-inputs-2026-12-28.json` (SHA-256 `c10b8aba7d0b306bb41fbcf591a97964e009426a79b80e259e9b764df66cf025`). The snapshot is committed next to this pack; it holds the read-only cross-repo copy and the recorded Clinic file hashes. No Marketplace, backend-components or Clinic runtime file was edited by this pack.

### 2.1 Clinic inputs (this repository)

| File | Flattened keys at the recorded revision | SHA-256 recorded in the snapshot |
| --- | --- | --- |
| `apps/web/src/locales/en.json` | 6844 | `504ef30ef6e033212135902c72c17dfe19a5a9c2db534ba9a5395f8cf84a38d2` |
| `apps/web/src/locales/fr.json` | 6864 | `f3ab2861fbdcee79f444deb769da6d2770ff6d8c426e15c342a4f98d3eb76240` |
| `apps/web/src/locales/es.json` | 6864 | `7fd2473a443308e3da5314963d362440a62cd7e187d04ee186306097da9e987f` |
| `apps/web/src/lib/i18n-critical.ts` | held-key predicate `isCriticalKey` | `1fcbfd34cdfd8d137b81067162df82780e8da4233986bf7c0f5f0911b60eb7df` |

Recorded Clinic revision: `mshall/kiorly-clinic` `e25638b23daa8e99a2be7bd97c2a05290ef7cec6` (origin/main at read time). The generator verifies the four file hashes above before rendering; it aborts on drift instead of mixing revisions.

### 2.2 Cross-repo gate inputs (read-only snapshot)

`@kiorly/platform` `0.86.0` built from `mshall/kiorly-backend-components` `e2ef7bbd47a84cef9762b240bf61bb89b971d598`, pinned by `mshall/kiorly-marketplace` `libs.lock.json` at `b755cff63a0fa7b25b57abc90c4374197d8cf57c`. Only the copy for product prefix `clinic` is listed.

| Input | File read | File SHA-256 | Platform source file (SHA-256) |
| --- | --- | --- | --- |
| Comms copy (`commsSourceItems()`, 20 Clinic templates × 2 fields) | `dist/comms/comms-templates.i18n.js` | `306a704f4d00e7210a4f4d05d9ee4f62f2a7e15e792facec2f34606348d1e947` | `src/comms/comms-templates.i18n.ts` (`567eec11d26a6dc6c43e660c4546ee9b7a13d192fc64d71373a19b52d9066c8d`) |
| Emergency lexicon + guidance (`EMERGENCY_TERMS_FR` / `_ES`, `EMERGENCY_GUIDANCE`, English anchors of the module-level list) | `dist/safety/emergency.js` | `bef1cde418e4bc906f08cab68595b260ac0eccad971b489fea80e8b2ccb4b528` | `src/safety/emergency.ts` (`4ebb9ec91c7cd71feccd60b924eb619e11080c7dbd1ec6703a1cafdb26fd6b0f`) |


## 3. Counts at a glance

- Clinic web catalogue at the recorded revision: **965 held keys** of **6844** flat English keys (flat French: **6864**, which includes extra plural-suffix entries). All held keys are present and non-empty in French: **0 missing**.
- Queue document baseline (`NEEDS_NATIVE_REVIEW_QUEUE.md`, 22-23 Dec 2026) recorded 947 held of 6,819 keys. Measured here on the recorded origin/main: **965 held**; the difference is snapshot drift since 23 Dec, not a change made by this pack.
- Risk-class grouping: **23** keys match more than one token class and appear once under their primary class with the other classes in `Also matches`; **2** keys (`labOrders.loadError`, `labOrders.emptyHint`) fall back to the `labOrders` surface namespace and primary class `clinical`.

| Section | Risk class / domain | Keys or rows | Share of Part A |
| --- | --- | --- | --- |
| A1 | Clinical | 272 | 28.2% |
| A2 | Consent | 50 | 5.2% |
| A3 | Financial | 597 | 61.9% |
| A4 | Legal | 46 | 4.8% |
|  | **Part A total** | **965** | 100.0% |


| Part B domain | Templates | Rows (text + subject) | Source review status |
| --- | --- | --- | --- |
| clinical | 4 | 8 | `NEEDS_NATIVE_REVIEW` |
| consent | 1 | 2 | `NEEDS_NATIVE_REVIEW` |
| financial | 2 | 4 | `NEEDS_NATIVE_REVIEW` |
| messaging | 13 | 26 | `MACHINE_DRAFT` |


| Part C emergency category | French keywords | English anchors | Source status |
| --- | --- | --- | --- |
| `CHEST_PAIN` | 14 | 3 | `NEEDS_HUMAN` · T3 |
| `BREATHING` | 18 | 12 | `NEEDS_HUMAN` · T3 |
| `STROKE` | 11 | 3 | `NEEDS_HUMAN` · T3 |
| `CONSCIOUSNESS` | 11 | 3 | `NEEDS_HUMAN` · T3 |
| `BLEEDING` | 11 | 3 | `NEEDS_HUMAN` · T3 |
| `SEIZURE` | 4 | 2 | `NEEDS_HUMAN` · T3 |
| `POISONING` | 8 | 3 | `NEEDS_HUMAN` · T3 |
| `SELF_HARM` | 10 | 3 | `NEEDS_HUMAN` · T3 |
| `ANAPHYLAXIS` | 10 | 3 | `NEEDS_HUMAN` · T3 |


Part C total: **97 French keywords** + **1 guidance message**.

## 4. Reviewer field and sign-off rules

**Every data row ends with one empty `Reviewer` field.** A reviewer records `name — role — YYYY-MM-DD (UTC) — APPROVE` or `CHANGE: …`. A blank cell means pending. Filling a cell in a generated file does not change any status; decisions belong to the human review process and are applied later in the source repository by its owner. Machine review is never native or clinical sign-off.

| Risk area | Native language reviewer | Domain owner sign-off |
| --- | --- | --- |
| A1 Clinical | native French reader | clinical lead |
| A2 Consent | native French reader | counsel |
| A3 Financial | native French reader | finance |
| A4 Legal | native French reader | counsel |
| B1–B4 WhatsApp / outbound templates | native French reader, then vendor (Meta) approval for WhatsApp text | clinical lead (clinical), counsel (consent), finance (financial); messaging domain: native reader |
| C1–C10 Emergency keywords and guidance | fr: CMO; es: native clinical reviewer | CMO + native clinical reviewer per source `EMERGENCY_LEXICON_STATUS` |

**Primary class rule.** A key is requested by `isCriticalKey` from `apps/web/src/lib/i18n-critical.ts` (executed by the generator). Token classes use the same token lists as `TOKEN_CLASSES` in that file and the workspace `universalTokenClasses`; keys that match only a Clinic surface namespace use the namespace fallback. When tokens match several classes, the key is listed once under the first matching class of `consent > financial > clinical > legal`, and `Also matches` names the other classes whose domain owner must also sign.

## 5. Part A — Clinic web catalogue T3 strings

Held keys from `apps/web/src/locales/en.json`; English text is copied verbatim from `en.json`, machine text verbatim from `fr.json`. No text is edited or improved here. `Also matches` lists other risk classes whose domain owner must also sign (`—` = none).

### A1. Clinical — 272 keys (French rows)

Reviewer discipline: clinical lead + native French reader.

| # | Source key | English text (source) | Machine text (French) | Also matches | Reviewer |
| ---: | --- | --- | --- | --- | --- |
| 1 | `admin.erxValidityEffective` | Applies now: {{days}} days ({{source}}) | Appliquée actuellement : {{days}} jours ({{source}}) | — |  |
| 2 | `admin.erxValidityHint` | How many days a signed prescription can be dispensed, from {{min}} to {{max}}. Leave blank to follow the market setting, then the 14 day default. | Nombre de jours pendant lesquels une ordonnance signée peut être délivrée, de {{min}} à {{max}}. Laissez vide pour suivre le paramètre du marché, puis la valeur par défaut de 14 jours. | — |  |
| 3 | `admin.erxValidityInvalid` | Enter a whole number from {{min}} to {{max}}, or leave blank. | Saisissez un nombre entier de {{min}} à {{max}}, ou laissez vide. | — |  |
| 4 | `admin.erxValidityLabel` | Validity (days) | Validité (jours) | — |  |
| 5 | `admin.erxValiditySaved` | Prescription validity saved | Validité de l'ordonnance enregistrée | — |  |
| 6 | `admin.erxValiditySource.DEFAULT` | default | valeur par défaut | — |  |
| 7 | `admin.erxValiditySource.MARKET` | market setting | paramètre du marché | — |  |
| 8 | `admin.erxValiditySource.ORG` | set by your organisation | définie par votre organisation | — |  |
| 9 | `admin.erxValidityTitle` | Prescription validity | Validité de l'ordonnance | — |  |
| 10 | `admin.referralLinkLabel` | Referral link | Lien de parrainage | — |  |
| 11 | `clinical.letterDiagnosis` | Diagnosis / reason | Diagnostic / motif | — |  |
| 12 | `clinical.letterReferral` | Referral | Lettre d’adressage | — |  |
| 13 | `clinical.rxKind.allergy` | Allergy | Allergie | — |  |
| 14 | `clinical.rxKind.duplication` | Duplication | Doublon | — |  |
| 15 | `clinical.rxKind.interaction` | Interaction | Interaction | — |  |
| 16 | `clinical.rxKind.unavailable` | Unavailable | Indisponible | — |  |
| 17 | `clinical.rxOverrideReason` | Safety override reason | Motif de la dérogation de sécurité | — |  |
| 18 | `clinical.rxOverrideReasonPh` | Required if major or contraindicated alert | Obligatoire en cas d’alerte majeure ou de contre-indication | — |  |
| 19 | `clinical.rxOverrideRequired` | Override reason required to save. | Un motif de dérogation est requis pour enregistrer. | — |  |
| 20 | `clinical.rxSeverity.contraindicated` | Contraindicated | Contre-indiqué | — |  |
| 21 | `clinical.rxSeverity.info` | Info | Info | — |  |
| 22 | `clinical.rxSeverity.major` | Major | Majeure | — |  |
| 23 | `clinical.rxSeverity.minor` | Minor | Mineure | — |  |
| 24 | `clinical.rxSeverity.moderate` | Moderate | Modérée | — |  |
| 25 | `clinicalOrders.resultsReady` | Results marked ready — patient notified when possible | Résultats marqués comme prêts — le patient est informé lorsque c'est possible | — |  |
| 26 | `encounters.addDiagnosis` | Add diagnosis | Ajouter un diagnostic | — |  |
| 27 | `encounters.confirmNoMedsRxCount` | {{count}} uploaded prescription(s) will be removed. | {{count}} ordonnance(s) téléversée(s) seront supprimée(s). | — |  |
| 28 | `encounters.diagnosisAdded` | Diagnosis added. | Diagnostic ajouté. | — |  |
| 29 | `encounters.dosage` | Dosage | Dose | — |  |
| 30 | `encounters.generatePrescription` | Generate prescription | Générer l’ordonnance | — |  |
| 31 | `encounters.generatePrescriptionHint` | Creates a printable prescription image from the medications listed above. | Crée une image d’ordonnance imprimable à partir des médicaments listés ci-dessus. | — |  |
| 32 | `encounters.generatedPrescription` | Generated prescription | Ordonnance générée | — |  |
| 33 | `encounters.invalidVitalsJson` | Vitals must be valid JSON. | Les signes vitaux doivent être au format JSON valide. | — |  |
| 34 | `encounters.medModePrescription` | Upload prescription | Téléverser une ordonnance | — |  |
| 35 | `encounters.medTabRxShort` | Rx | Ord. | — |  |
| 36 | `encounters.medications` | Medications | Médicaments | — |  |
| 37 | `encounters.noMedicationsRecorded` | No medications recorded | Aucun médicament enregistré | — |  |
| 38 | `encounters.noPrescriptionYet` | No prescription uploaded yet. | Aucune ordonnance téléversée pour le moment. | — |  |
| 39 | `encounters.prescriptionGenerated` | Prescription generated and saved. | Ordonnance générée et enregistrée. | — |  |
| 40 | `encounters.prescriptionSignature` | Physician | Médecin | — |  |
| 41 | `encounters.prescriptionUploadHint` | Select one or more prescription photos or PDFs — all selected files will upload. | Sélectionnez une ou plusieurs photos ou PDF d’ordonnance — tous les fichiers sélectionnés seront téléversés. | — |  |
| 42 | `encounters.primaryDiagnosis` | primary | principal | — |  |
| 43 | `encounters.printPrescription` | Print prescription | Imprimer l’ordonnance | — |  |
| 44 | `encounters.rxQtyErrQuantity` | Quantity must be a whole number from 1 to 100000. | La quantité doit être un nombre entier de 1 à 100000. | — |  |
| 45 | `encounters.rxQtyErrRefills` | Refills must be a whole number from 0 to 24. | Les renouvellements doivent être un nombre entier de 0 à 24. | — |  |
| 46 | `encounters.rxQtyErrUnit` | Enter a quantity or clear the unit. | Saisissez une quantité ou effacez l’unité. | — |  |
| 47 | `encounters.rxQtyErrUnitLong` | The unit is limited to 40 characters. | L’unité est limitée à 40 caractères. | — |  |
| 48 | `encounters.rxQtyFixErrors` | Fix the quantity or refills before adding the medication. | Corrigez la quantité ou les renouvellements avant d’ajouter le médicament. | — |  |
| 49 | `encounters.rxQuantity` | Quantity | Quantité | — |  |
| 50 | `encounters.rxQuantityHint` | Leave quantity empty if you are not stating it: the pharmacist will confirm it with the patient. It is never guessed. | Laissez la quantité vide si vous ne l’indiquez pas : le pharmacien la confirmera avec le patient. Elle n’est jamais devinée. | — |  |
| 51 | `encounters.rxQuantityPh` | e.g. 21 | p. ex. 21 | — |  |
| 52 | `encounters.rxQuantityUnit` | Unit | Unité | — |  |
| 53 | `encounters.rxQuantityUnitPh` | e.g. capsule | p. ex. gélule | — |  |
| 54 | `encounters.rxRefills` | Refills allowed | Renouvellements autorisés | — |  |
| 55 | `encounters.rxRefillsChip` | {{count}} refills | {{count}} renouvellements | — |  |
| 56 | `encounters.rxRefillsChip_one` | {{count}} refill | {{count}} renouvellement | — |  |
| 57 | `encounters.rxRefillsPh` | 0 to 24 | 0 à 24 | — |  |
| 58 | `encounters.saveVitals` | Save vitals | Enregistrer les signes vitaux | — |  |
| 59 | `encounters.uploadPrescription` | Upload prescription | Téléverser une ordonnance | — |  |
| 60 | `encounters.vitals` | Vitals | Signes vitaux | — |  |
| 61 | `encounters.vitalsBp` | BP | TA | — |  |
| 62 | `encounters.vitalsBpSys` | BP sys | TA syst. | — |  |
| 63 | `encounters.vitalsHeight` | Height cm | Taille cm | — |  |
| 64 | `encounters.vitalsHr` | HR | FC | — |  |
| 65 | `encounters.vitalsSpo2` | SpO₂ | SpO₂ | — |  |
| 66 | `encounters.vitalsTemp` | Temp | Temp. | — |  |
| 67 | `encounters.vitalsWeight` | Weight kg | Poids kg | — |  |
| 68 | `encounters.vitalsWtHt` | Wt/Ht | Poids/Taille | — |  |
| 69 | `erx.notice.RX_CANCELLED` | Version {{version}} was cancelled by another user. | La version {{version}} a été annulée par un autre utilisateur. | — |  |
| 70 | `erx.notice.RX_PHARMACY_CHANGED` | The patient changed the pharmacy to {{pharmacy}}. | Le patient a changé de pharmacie pour {{pharmacy}}. | — |  |
| 71 | `erx.notice.RX_PHARMACY_CHOSEN` | The patient chose {{pharmacy}} for this prescription. | Le patient a choisi {{pharmacy}} pour cette ordonnance. | — |  |
| 72 | `erx.notice.RX_SUPERSEDED` | Version {{version}} was replaced when the visit was amended by another user. | La version {{version}} a été remplacée lorsque la consultation a été modifiée par un autre utilisateur. | — |  |
| 73 | `erx.notice.markRead` | Mark as read | Marquer comme lu | — |  |
| 74 | `erx.notice.title` | Updates on this prescription | Mises à jour de cette ordonnance | — |  |
| 75 | `erx.prescriberNotVerified` | You cannot sign or issue a prescription until your professional verification is approved. Complete verification in your profile. | Vous ne pouvez pas signer ni émettre d'ordonnance tant que votre vérification professionnelle n'est pas approuvée. Terminez la vérification dans votre profil. | — |  |
| 76 | `erx.prescriberNotVerifiedWarn` | Your professional verification is not complete. Prescriptions will soon require it; please finish verification. | Votre vérification professionnelle n'est pas terminée. Les ordonnances l'exigeront bientôt ; veuillez terminer la vérification. | — |  |
| 77 | `frontDesk.noSearchResults` | No matches | Aucun résultat | — |  |
| 78 | `help.centre.results` | {{count}} results | {{count}} résultats | — |  |
| 79 | `labOrders.emptyHint` | Orders you send from a visit appear here with their lab status and results. | Les demandes que vous envoyez depuis une consultation apparaissent ici avec leur statut au laboratoire et leurs résultats. | — |  |
| 80 | `labOrders.loadError` | The lab orders could not be loaded. Check your connection and try again. | Les demandes d'analyse n'ont pas pu être chargées. Vérifiez votre connexion et réessayez. | — |  |
| 81 | `noteHistory.fields.noMedications` | No medications | Aucun médicament | — |  |
| 82 | `noteHistory.fields.vitals.bpDiastolic` | Blood pressure (diastolic) | Tension artérielle (diastolique) | — |  |
| 83 | `noteHistory.fields.vitals.bpSystolic` | Blood pressure (systolic) | Tension artérielle (systolique) | — |  |
| 84 | `noteHistory.fields.vitals.extra` | Other vitals | Autres signes vitaux | — |  |
| 85 | `noteHistory.fields.vitals.heartRate` | Heart rate | Fréquence cardiaque | — |  |
| 86 | `noteHistory.fields.vitals.heightCm` | Height | Taille | — |  |
| 87 | `noteHistory.fields.vitals.spo2` | SpO2 | SpO2 | — |  |
| 88 | `noteHistory.fields.vitals.temperature` | Temperature | Température | — |  |
| 89 | `noteHistory.fields.vitals.weightKg` | Weight | Poids | — |  |
| 90 | `nurse.carePlans.dischargeHint` | Required. What was done, the patient's condition and any follow-up advice. | Obligatoire. Ce qui a été fait, l’état du patient et les éventuels conseils de suivi. | — |  |
| 91 | `nurse.carePlans.dischargeNote` | Discharge note | Note de sortie | — |  |
| 92 | `nurse.carePlans.shareDischarge` | Share discharge summary with the patient | Partager le compte rendu de sortie avec le patient | — |  |
| 93 | `nurse.errors.CRITICAL_VALUE_NOT_ESCALATED` | Log the action taken for the critical value before signing. | Consignez l’action menée pour la valeur critique avant de signer. | — |  |
| 94 | `nurse.lab.block.SPECIMEN_TYPE_REQUIRED.help` | Choose the specimen type for every tube. | Choisissez le type d’échantillon pour chaque tube. | — |  |
| 95 | `nurse.lab.block.SPECIMEN_TYPE_REQUIRED.title` | specimen type missing | type d’échantillon manquant | — |  |
| 96 | `nurse.lab.resultReleased` | The result was released; open it from the patient's record. | Le résultat a été publié ; ouvrez-le depuis le dossier du patient. | — |  |
| 97 | `nurse.lab.specimenType` | Specimen | Échantillon | — |  |
| 98 | `nurse.lab.specimens.BLOOD` | Blood | Sang | — |  |
| 99 | `nurse.lab.specimens.OTHER` | Other | Autre | — |  |
| 100 | `nurse.lab.specimens.STOOL` | Stool | Selles | — |  |
| 101 | `nurse.lab.specimens.SWAB` | Swab | Écouvillon | — |  |
| 102 | `nurse.lab.specimens.URINE` | Urine | Urine | — |  |
| 103 | `nurse.mar.block.ALLERGY_CONFLICT.help` | A recorded allergy matches this medicine. Do not give it; contact the doctor. | Une allergie enregistrée correspond à ce médicament. Ne l’administrez pas ; contactez le médecin. | — |  |
| 104 | `nurse.mar.block.ALLERGY_CONFLICT.title` | allergy conflict | conflit d’allergie | — |  |
| 105 | `nurse.mar.dose` | Dose | Dose | — |  |
| 106 | `nurse.safety.emergency` | Emergency numbers | Numéros d’urgence | — |  |
| 107 | `nurse.visit.medicationFreeText` | Medication given (free text) | Médicament administré (texte libre) | — |  |
| 108 | `nurse.visit.medicationFreeTextHint` | The structured medication record is not open yet. Write medicine, dose, route and time. | Le registre structuré des médicaments n’est pas encore ouvert. Indiquez le médicament, la dose, la voie et l’heure. | — |  |
| 109 | `nurse.visit.tasks.vitals` | Vitals taken | Signes vitaux relevés | — |  |
| 110 | `nurse.vitals.flags.CRITICAL_HIGH` | critically high | critiquement élevé | — |  |
| 111 | `nurse.vitals.flags.CRITICAL_LOW` | critically low | critiquement bas | — |  |
| 112 | `nurse.vitals.flags.HIGH` | high | élevé | — |  |
| 113 | `nurse.vitals.flags.LOW` | low | bas | — |  |
| 114 | `nurse.vitals.history` | Vitals history | Historique des signes vitaux | — |  |
| 115 | `nurse.vitals.keys.diastolic` | Diastolic (mmHg) | Diastolique (mmHg) | — |  |
| 116 | `nurse.vitals.keys.glucoseMgDl` | Glucose (mg/dL) | Glycémie (mg/dL) | — |  |
| 117 | `nurse.vitals.keys.painScore` | Pain (0-10) | Douleur (0-10) | — |  |
| 118 | `nurse.vitals.keys.pulse` | Pulse (bpm) | Pouls (bpm) | — |  |
| 119 | `nurse.vitals.keys.respiratoryRate` | Resp. rate | Fréq. resp. | — |  |
| 120 | `nurse.vitals.keys.spo2` | SpO2 (%) | SpO2 (%) | — |  |
| 121 | `nurse.vitals.keys.systolic` | Systolic (mmHg) | Systolique (mmHg) | — |  |
| 122 | `nurse.vitals.keys.temperatureC` | Temp (C) | Température (°C) | — |  |
| 123 | `nurse.vitals.placeholderRanges` | Normal ranges are a placeholder until the medical officer signs them off. | Les valeurs normales sont provisoires jusqu’à leur validation par le responsable médical. | — |  |
| 124 | `nurse.vitals.record` | Record vitals | Enregistrer les signes vitaux | — |  |
| 125 | `nurse.vitals.recorded` | Vitals recorded. | Signes vitaux enregistrés. | — |  |
| 126 | `nurse.vitals.title` | Vitals | Signes vitaux | — |  |
| 127 | `nurse.wc.amend.criticalAfter` | The corrected value is critical: log the action taken | La valeur corrigée est critique : consignez l’action menée | — |  |
| 128 | `nurse.wc.amend.fields.medicationFreeText` | Medication notes | Notes sur les médicaments | — |  |
| 129 | `nurse.wc.assess.critical` | Critical | Critique | — |  |
| 130 | `nurse.wc.incidents.categories.MEDICATION_ERROR` | Medication error | Erreur médicamenteuse | — |  |
| 131 | `operations.errorPrescriptionRequired` | Upload a prescription or generate one from manual medications. | Téléversez une ordonnance ou générez-en une à partir des médicaments saisis manuellement. | — |  |
| 132 | `operations.existingPrescriptionHint` | Saved prescriptions stay on file. Upload more files anytime — each has view, replace, and delete. | Les ordonnances enregistrées sont conservées. Téléversez d'autres fichiers à tout moment : chacun peut être consulté, remplacé et supprimé. | — |  |
| 133 | `opsDepth.noReferrals` | No referrals yet. | Aucune orientation pour le moment. | — |  |
| 134 | `opsDepth.referralsHint` | Consent revoke stops destination access to results. | La révocation du consentement interrompt l’accès du destinataire aux résultats. | — |  |
| 135 | `opsDepth.referralsTitle` | Closed-loop referrals | Orientations en boucle fermée | — |  |
| 136 | `patientProfileV2.emergencyContact` | Emergency contact | Contact en cas d'urgence | — |  |
| 137 | `patients.acquisitionDoctorReferral` | Doctor Referral | Orientation par un médecin | — |  |
| 138 | `patients.addLabResult` | Add lab result | Ajouter un résultat d’analyse | — |  |
| 139 | `patients.addPrescription` | Add prescription | Ajouter une ordonnance | — |  |
| 140 | `patients.allergy.AMOXICILLIN` | Amoxicillin | Amoxicilline | — |  |
| 141 | `patients.allergy.ASPIRIN` | Aspirin | Aspirine | — |  |
| 142 | `patients.allergy.BEE_STING` | Bee / wasp stings | Piqûres d’abeille / de guêpe | — |  |
| 143 | `patients.allergy.CODEINE` | Codeine | Codéine | — |  |
| 144 | `patients.allergy.CONTRAST_IODINE` | Iodine / contrast dye | Iode / produit de contraste | — |  |
| 145 | `patients.allergy.EGGS` | Eggs | Œufs | — |  |
| 146 | `patients.allergy.LATEX` | Latex | Latex | — |  |
| 147 | `patients.allergy.MILK` | Milk / dairy | Lait / produits laitiers | — |  |
| 148 | `patients.allergy.MORPHINE` | Morphine | Morphine | — |  |
| 149 | `patients.allergy.NSAIDS` | NSAIDs | AINS | — |  |
| 150 | `patients.allergy.OTHER` | Other | Autre | — |  |
| 151 | `patients.allergy.PEANUTS` | Peanuts | Arachides | — |  |
| 152 | `patients.allergy.PENICILLIN` | Penicillin | Pénicilline | — |  |
| 153 | `patients.allergy.SHELLFISH` | Shellfish | Fruits de mer | — |  |
| 154 | `patients.allergy.SOY` | Soy | Soja | — |  |
| 155 | `patients.allergy.SULFA` | Sulfa drugs | Sulfamides | — |  |
| 156 | `patients.allergy.TREE_NUTS` | Tree nuts | Fruits à coque | — |  |
| 157 | `patients.allergy.WHEAT` | Wheat / gluten | Blé / gluten | — |  |
| 158 | `patients.allergyColumn` | Allergy | Allergie | — |  |
| 159 | `patients.allergyNotes` | Notes | Notes | — |  |
| 160 | `patients.allergyOtherDetail` | Other allergy details | Détails de l’autre allergie | — |  |
| 161 | `patients.allergyOtherPlaceholder` | Describe the allergy | Décrivez l’allergie | — |  |
| 162 | `patients.allergyRecorded` | Recorded | Enregistrée | — |  |
| 163 | `patients.clinicalPrescriptions` | Prescriptions | Ordonnances | — |  |
| 164 | `patients.clinicalPrescriptionsHint` | Prescriptions from registration and encounters. | Ordonnances issues de l’enregistrement et des rencontres. | — |  |
| 165 | `patients.docCategoryLabResults` | Lab results | Résultats d’analyses | — |  |
| 166 | `patients.docCategoryPrescription` | Prescription | Ordonnance | — |  |
| 167 | `patients.errorReferralNameRequired` | Enter the referring doctor's name. | Saisissez le nom du médecin référent. | — |  |
| 168 | `patients.lastVitals` | Last vitals | Derniers signes vitaux | — |  |
| 169 | `patients.noVitals` | No vitals captured yet. | Aucun signe vital enregistré pour le moment. | — |  |
| 170 | `patients.noVitalsChart` | No vitals trend data yet. | Aucune donnée d’évolution des signes vitaux pour le moment. | — |  |
| 171 | `patients.vitalsHistory` | Vitals history | Historique des signes vitaux | — |  |
| 172 | `patients.vitalsTrend` | Vitals over visits | Signes vitaux au fil des consultations | — |  |
| 173 | `physio.diagnosis` | Diagnosis | Diagnostic | — |  |
| 174 | `physio.discharge.letter` | Discharge letter | Lettre de sortie | — |  |
| 175 | `physio.discharge.pdf` | Download PDF (Arabic) | Télécharger le PDF (arabe) | — |  |
| 176 | `physio.discharge.submit` | Discharge | Sortie (fin de prise en charge) | — |  |
| 177 | `physio.discharge.summary` | Discharge summary | Compte rendu de sortie | — |  |
| 178 | `physio.discharge.title` | Discharge | Sortie (fin de prise en charge) | — |  |
| 179 | `platform.commercial.referral` | Referral rewards | Récompenses de parrainage | — |  |
| 180 | `platform.commercial.referralHint` | Referral credit months and annual limits. | Mois de crédit de parrainage et limites annuelles. | — |  |
| 181 | `prescriptions.descriptionAr` | Header description (Arabic) | Description de l’en-tête (arabe) | — |  |
| 182 | `prescriptions.descriptionEn` | Header description (English) | Description de l’en-tête (anglais) | — |  |
| 183 | `prescriptions.descriptionPlaceholder` | Clinic address, phone, license… | Adresse de la clinique, téléphone, licence… | — |  |
| 184 | `prescriptions.descriptionPlaceholderAr` | العنوان، الهاتف، الترخيص… | Adresse, téléphone, licence… | — |  |
| 185 | `prescriptions.logo` | Header logo | Logo de l’en-tête | — |  |
| 186 | `prescriptions.logoUploaded` | Prescription logo uploaded | Logo de l’ordonnance téléversé | — |  |
| 187 | `prescriptions.noLogo` | No logo uploaded | Aucun logo téléversé | — |  |
| 188 | `prescriptions.saveSettings` | Save prescription settings | Enregistrer les paramètres de l’ordonnance | — |  |
| 189 | `prescriptions.settingsHint` | Optional logo and description for the prescription header. If left empty, the default template is used. | Logo et description facultatifs pour l’en-tête de l’ordonnance. S’ils sont laissés vides, le modèle par défaut est utilisé. | — |  |
| 190 | `prescriptions.settingsSaved` | Prescription settings saved | Paramètres de l’ordonnance enregistrés | — |  |
| 191 | `prescriptions.settingsTitle` | Generated prescription header | En-tête de l’ordonnance générée | — |  |
| 192 | `rep.roiResult` | Net {{net}} / month (gross benefit {{gross}}) | Net {{net}} / mois (bénéfice brut {{gross}}) | — |  |
| 193 | `rxShare.alreadyHandedOff` | Already sent to a pharmacy | Déjà envoyée à une pharmacie | — |  |
| 194 | `rxShare.cancel` | Cancel prescription | Annuler l'ordonnance | — |  |
| 195 | `rxShare.cancelBack` | Back | Retour | — |  |
| 196 | `rxShare.cancelConfirm` | Cancel prescription | Annuler l'ordonnance | — |  |
| 197 | `rxShare.cancelHint` | Cancelling withdraws this prescription. Choose a reason, add a note, then review what happens next. | L'annulation retire cette ordonnance. Choisissez un motif, ajoutez une note, puis vérifiez ce qui se passe ensuite. | — |  |
| 198 | `rxShare.cancelReason` | Note for the clinic record | Note pour le dossier de la clinique | — |  |
| 199 | `rxShare.cancelReasonShown` | Note: {{reason}} | Note : {{reason}} | — |  |
| 200 | `rxShare.cancelReview` | Review | Vérifier | — |  |
| 201 | `rxShare.cancelTitle` | Cancel this prescription | Annuler cette ordonnance | — |  |
| 202 | `rxShare.cancelled` | Prescription cancelled. Its QR and PDF links no longer verify. | Ordonnance annulée. Son QR code et son lien PDF ne sont plus vérifiables. | — |  |
| 203 | `rxShare.confirmDispensed` | If a pharmacy has already dispensed it, the dispense is not undone. The pharmacist is asked to review it. | Si une pharmacie l'a déjà délivrée, la délivrance n'est pas annulée. Le pharmacien est invité à l'examiner. | — |  |
| 204 | `rxShare.confirmFinal` | This cannot be undone. To prescribe again, amend the visit and sign it again. | Cette action est irréversible. Pour prescrire de nouveau, rectifiez la consultation et signez-la de nouveau. | — |  |
| 205 | `rxShare.confirmIntro` | Please check what happens when you confirm: | Veuillez vérifier ce qui se passe lorsque vous confirmez : | — |  |
| 206 | `rxShare.confirmNotSent` | This prescription was not sent to a pharmacy from here. Printed copies and links stop verifying. | Cette ordonnance n'a pas été envoyée à une pharmacie depuis ici. Les copies imprimées et les liens ne sont plus vérifiables. | — |  |
| 207 | `rxShare.confirmPharmacyTold` | This prescription was already sent out. The pharmacy and the patient's records are told that it is cancelled, with the reason category only. | Cette ordonnance a déjà été envoyée. La pharmacie et les dossiers du patient sont informés de son annulation, avec uniquement la catégorie du motif. | — |  |
| 208 | `rxShare.confirmQr` | The QR code and the PDF link are revoked at once. Anyone who scans them will see that the prescription is no longer valid. | Le QR code et le lien PDF sont révoqués immédiatement. Toute personne qui les scanne verra que l'ordonnance n'est plus valide. | — |  |
| 209 | `rxShare.confirmReasonScope` | Only the reason category leaves the clinic. Your note stays here. | Seule la catégorie du motif quitte la clinique. Votre note reste ici. | — |  |
| 210 | `rxShare.confirmTitle` | Cancel this prescription? | Annuler cette ordonnance ? | — |  |
| 211 | `rxShare.errorAmended` | This visit was amended. Sign it again to issue a new version. | Cette consultation a été rectifiée. Signez-la de nouveau pour émettre une nouvelle version. | — |  |
| 212 | `rxShare.errorCancelled` | This prescription was cancelled by the doctor. | Cette ordonnance a été annulée par le médecin. | — |  |
| 213 | `rxShare.errorEmpty` | This visit has no prescribed medications. | Cette consultation ne comporte aucun médicament prescrit. | — |  |
| 214 | `rxShare.errorNoPhone` | The patient has no phone number on file. | Aucun numéro de téléphone n'est enregistré pour le patient. | — |  |
| 215 | `rxShare.errorNotSigned` | Sign the visit before printing or sharing a verified prescription. | Signez la consultation avant d'imprimer ou de partager une ordonnance vérifiée. | — |  |
| 216 | `rxShare.handedOff` | Prescription sent to the pharmacy | Ordonnance envoyée à la pharmacie | — |  |
| 217 | `rxShare.hint` | Print with a pharmacy verification QR or send the PDF to the patient on WhatsApp. | Imprimez avec un QR de vérification pour la pharmacie ou envoyez le PDF au patient sur WhatsApp. | — |  |
| 218 | `rxShare.historyTitle` | Prescription versions | Versions de l'ordonnance | — |  |
| 219 | `rxShare.print` | Print verified prescription | Imprimer l'ordonnance vérifiée | — |  |
| 220 | `rxShare.printTitle` | Prescription | Ordonnance | — |  |
| 221 | `rxShare.reasonCode.CLINICAL_CHANGE` | Clinical change | Changement clinique | — |  |
| 222 | `rxShare.reasonCode.ISSUED_IN_ERROR` | Issued in error | Émise par erreur | — |  |
| 223 | `rxShare.reasonCode.OTHER` | Other | Autre | — |  |
| 224 | `rxShare.reasonCode.PATIENT_REQUEST` | Patient request | Demande du patient | — |  |
| 225 | `rxShare.reasonCode.SAFETY` | Safety concern | Problème de sécurité | — |  |
| 226 | `rxShare.reasonCodeLabel` | Reason | Motif | — |  |
| 227 | `rxShare.reasonStaysHere` | Your note stays in this clinic and in the audit trail. It is not sent to the pharmacy or the patient app. | Votre note reste dans cette clinique et dans la piste d'audit. Elle n'est pas envoyée à la pharmacie ni à l'application du patient. | — |  |
| 228 | `rxShare.sendToPatient` | Send to patient | Envoyer au patient | — |  |
| 229 | `rxShare.sendToPharmacy` | Send to pharmacy | Envoyer à la pharmacie | — |  |
| 230 | `rxShare.sent` | Prescription queued to the patient on WhatsApp. | Ordonnance mise en file d'attente pour le patient sur WhatsApp. | — |  |
| 231 | `rxShare.stateCancelled` | This prescription was cancelled. Its QR code and PDF link no longer verify, and it cannot be printed or sent. | Cette ordonnance a été annulée. Son QR code et son lien PDF ne sont plus vérifiables, et elle ne peut être ni imprimée ni envoyée. | — |  |
| 232 | `rxShare.stateSuperseded` | This visit was amended. The previous QR code and PDF link are superseded and no longer verify. Sign the visit again to issue version {{n}} with a new QR code. | Cette consultation a été rectifiée. Le QR code et le lien PDF précédents sont remplacés et ne sont plus vérifiables. Signez de nouveau la consultation pour émettre la version {{n}} avec un nouveau QR code. | — |  |
| 233 | `rxShare.status.CANCELLED` | Cancelled | Annulée | — |  |
| 234 | `rxShare.status.ISSUED` | Issued | Émise | — |  |
| 235 | `rxShare.status.SUPERSEDED` | Superseded | Remplacée | — |  |
| 236 | `rxShare.supersededAt` | Superseded {{at}} | Remplacée {{at}} | — |  |
| 237 | `rxShare.title` | Signed prescription | Ordonnance signée | — |  |
| 238 | `rxShare.versionLabel` | Version {{n}} | Version {{n}} | — |  |
| 239 | `rxVerify.checksTitle` | Checks | Vérifications | — |  |
| 240 | `rxVerify.clinic` | Clinic | Clinique | — |  |
| 241 | `rxVerify.date` | Date | Date | — |  |
| 242 | `rxVerify.doctor` | Doctor | Médecin | — |  |
| 243 | `rxVerify.expired` | This verification link has expired. Ask the clinic for a new copy. | Ce lien de vérification a expiré. Demandez une nouvelle copie à la clinique. | — |  |
| 244 | `rxVerify.expiresAt` | Verification link valid until {{date}}. | Lien de vérification valide jusqu’au {{date}}. | — |  |
| 245 | `rxVerify.items` | Prescribed items | Éléments prescrits | — |  |
| 246 | `rxVerify.k_authenticity` | Authenticity | Authenticité | — |  |
| 247 | `rxVerify.k_certificateValidityAtSigning` | Certificate at signing | Certificat à la signature | — |  |
| 248 | `rxVerify.k_cryptographicIntegrity` | Content integrity | Intégrité du contenu | — |  |
| 249 | `rxVerify.k_dispensingEligibility` | Dispensing eligibility | Éligibilité à la délivrance | — |  |
| 250 | `rxVerify.k_lifecycleStatus` | Lifecycle status | Statut du cycle de vie | — |  |
| 251 | `rxVerify.k_regulatoryEligibility` | Regulatory eligibility | Éligibilité réglementaire | — |  |
| 252 | `rxVerify.k_remainingQuantity` | Remaining quantity | Quantité restante | — |  |
| 253 | `rxVerify.k_timestampEvidence` | Timestamp evidence | Preuve d’horodatage | — |  |
| 254 | `rxVerify.legacy` | Unsigned legacy record · version {{version}} · digest {{digest}} | Ancien enregistrement non signé · version {{version}} · empreinte {{digest}} | — |  |
| 255 | `rxVerify.notFound` | Prescription not found. Check the QR code or link. | Ordonnance introuvable. Vérifiez le code QR ou le lien. | — |  |
| 256 | `rxVerify.overall_AMBER` | Passed with a caution | Réussi avec une réserve | — |  |
| 257 | `rxVerify.overall_GREEN` | All checks passed | Toutes les vérifications ont réussi | — |  |
| 258 | `rxVerify.overall_RED` | A check failed: do not rely on this prescription | Une vérification a échoué : ne vous fiez pas à cette ordonnance | — |  |
| 259 | `rxVerify.overall_UNKNOWN` | Some checks could not be completed: this page is not a dispensing decision | Certaines vérifications n’ont pas pu être effectuées : cette page ne constitue pas une décision de délivrance | — |  |
| 260 | `rxVerify.patient` | Patient | Patient | — |  |
| 261 | `rxVerify.revoked` | This prescription is no longer valid. | Cette ordonnance n’est plus valide. | — |  |
| 262 | `rxVerify.superseded` | This prescription was replaced by a newer version. Ask the clinic for the current copy. | Cette ordonnance a été remplacée par une version plus récente. Demandez la copie actuelle à la clinique. | — |  |
| 263 | `rxVerify.tooMany` | Too many attempts. Please wait a few minutes and try again. | Trop de tentatives. Veuillez patienter quelques minutes et réessayer. | — |  |
| 264 | `rxVerify.v_AMBER` | Caution | Réserve | — |  |
| 265 | `rxVerify.v_GREEN` | Passed | Réussi | — |  |
| 266 | `rxVerify.v_RED` | Failed | Échec | — |  |
| 267 | `rxVerify.v_UNKNOWN` | Not established | Non établi | — |  |
| 268 | `rxVerify.valid` | Valid prescription | Ordonnance valide | — |  |
| 269 | `rxVerify.version` | Version {{version}} · digest {{digest}} | Version {{version}} · empreinte {{digest}} | — |  |
| 270 | `signoff.amendRxNotice` | This visit has an issued prescription (version {{n}}). Amending supersedes it: its QR code and PDF link stop verifying at once. After you sign again, version {{next}} is issued with a new QR code. | Cette consultation comporte une ordonnance émise (version {{n}}). L’amendement la remplace : son code QR et son lien PDF cessent immédiatement d’être vérifiables. Après votre nouvelle signature, la version {{next}} est émise avec un nouveau code QR. | — |  |
| 271 | `signoff.amendRxPharmacy` | It was already sent out, so the pharmacy is told that version {{n}} is superseded. | Elle avait déjà été transmise ; la pharmacie est donc informée que la version {{n}} est remplacée. | — |  |
| 272 | `telehealth.call.prescription` | E-prescription | Ordonnance électronique | — |  |

### A2. Consent — 50 keys (French rows)

Reviewer discipline: counsel + native French reader.

| # | Source key | English text (source) | Machine text (French) | Also matches | Reviewer |
| ---: | --- | --- | --- | --- | --- |
| 1 | `dataRequests.kinds.ERASURE` | Deletion | Suppression | — |  |
| 2 | `encounters.scribe.consent` | Patient consents to ambient AI recording for this visit (Egyptian Arabic / English). | Le patient consent à l’enregistrement ambiant par IA pour cette consultation (arabe égyptien / anglais). | — |  |
| 3 | `forms.by.GUARDIAN` | Guardian | Représentant légal | — |  |
| 4 | `forms.consentNote` | Consent wording must be reviewed by your legal counsel. Patients can sign it only after you approve it with the review's reference. | Le texte du consentement doit être relu par votre conseil juridique. Les patients ne peuvent le signer qu'après son approbation avec la référence de la revue. | — |  |
| 5 | `forms.kinds.CONSENT` | Consent | Consentement | — |  |
| 6 | `kiorlyCom.disclosure.termsSummary` | Commission terms summary | Résumé des conditions de commission | — |  |
| 7 | `legal.patientPrivacyNotice` | Patient privacy notice | Avis de confidentialité des patients | legal |  |
| 8 | `messagingConsent.channelSms` | SMS | SMS | — |  |
| 9 | `messagingConsent.channelWhatsapp` | WhatsApp | WhatsApp | — |  |
| 10 | `messagingConsent.hint` | Transactional messages include appointment reminders. Marketing covers recall campaigns. Patients can reply STOP or إلغاء on WhatsApp to opt out. | Les messages transactionnels comprennent les rappels de rendez-vous. Le marketing couvre les campagnes de relance. Les patients peuvent répondre STOP (ou son équivalent en arabe) sur WhatsApp pour se désabonner. | — |  |
| 11 | `messagingConsent.purposeMarketing` | Marketing &amp; recalls | Marketing et relances | — |  |
| 12 | `messagingConsent.purposeTransactional` | Transactional (reminders) | Transactionnels (rappels) | — |  |
| 13 | `messagingConsent.title` | Messaging consent | Consentement aux messages | — |  |
| 14 | `nurse.errors.CONSENT_REQUIRED` | The patient has not consented to share this. | Le patient n’a pas consenti à partager ces informations. | — |  |
| 15 | `nurse.family.consent` | Agrees to WhatsApp visit updates | Accepte les messages WhatsApp sur les visites | — |  |
| 16 | `nurse.family.consentSaved` | Consent saved. | Consentement enregistré. | — |  |
| 17 | `nurse.family.privacy` | The message contains only a link: no names, no clinical details. The summary page shows the nurse's first name, the date and the tasks done. Contacts must consent first. | Le message ne contient qu’un lien : ni noms ni détails cliniques. La page de synthèse indique le prénom de l’infirmier / de l’infirmière, la date et les tâches effectuées. Les contacts doivent d’abord donner leur consentement. | — |  |
| 18 | `nurse.lab.block.CONSENT_REVOKED.help` | The patient withdrew consent. Do not collect or hand over; ask them to consent again. | Le patient a retiré son consentement. Ne prélevez pas et ne remettez rien ; demandez-lui de consentir à nouveau. | — |  |
| 19 | `nurse.lab.block.CONSENT_REVOKED.title` | consent was withdrawn | le consentement a été retiré | — |  |
| 20 | `nurse.lab.block.LAB_HANDOFF_NO_CONSENT.help` | Without the patient's consent to share lab orders, nothing can be handed to a lab. Ask the patient to give consent. | Sans le consentement du patient au partage des demandes d’analyse, rien ne peut être remis à un laboratoire. Demandez au patient de donner son consentement. | — |  |
| 21 | `nurse.lab.block.LAB_HANDOFF_NO_CONSENT.title` | patient has not consented | le patient n’a pas donné son consentement | — |  |
| 22 | `nurse.lab.consentNote` | The patient's consent to share lab orders with a lab is checked automatically. Without it nothing is handed over. | Le consentement du patient au partage des demandes d’analyse avec un laboratoire est vérifié automatiquement. Sans consentement, rien n’est remis. | — |  |
| 23 | `operations.docCategoryConsent` | Consent | Consentement | — |  |
| 24 | `opsDepth.consentRevoked` | consent revoked | consentement révoqué | — |  |
| 25 | `patientConsent.ai` | AI processing | Traitement par IA | — |  |
| 26 | `patientConsent.data` | Data processing | Traitement des données | — |  |
| 27 | `patientConsent.granted` | Granted | Accordé | — |  |
| 28 | `patientConsent.header` | Consent status | Statut du consentement | — |  |
| 29 | `patientConsent.marketing` | Marketing messages | Messages marketing | — |  |
| 30 | `patientConsent.marketplace` | Marketplace sharing | Partage sur la place de marché | — |  |
| 31 | `patientConsent.missing` | Missing | Manquant | — |  |
| 32 | `prearrival.consentDone` | Consent signed | Consentement signé | — |  |
| 33 | `prearrival.signConsent` | I agree to be seen at this visit | J'accepte d'être pris en charge lors de cette consultation | — |  |
| 34 | `privacy.exportCta` | Request export | Demander l’export | — |  |
| 35 | `privacy.exportHint` | Download patients, encounters and invoices as CSV (available while suspended). | Téléchargez les patients, les consultations et les factures au format CSV (disponible pendant une suspension). | — |  |
| 36 | `privacy.exportTitle` | Export clinic data | Exporter les données de la clinique | — |  |
| 37 | `privacy.offboardingHint` | Cancel → 30-day retention → deletion. Legal hold pauses deletion. | Résiliation → conservation pendant 30 jours → suppression. Un blocage légal suspend la suppression. | — |  |
| 38 | `privacy.offboardingTitle` | Offboarding | Fin de contrat | — |  |
| 39 | `privacy.title` | Data &amp; privacy | Données et confidentialité | — |  |
| 40 | `recordShareConsent.hint` | Only scopes the patient turns on are shared after a signed visit. Revoking stops future sharing and asks Kiorly to delete prior copies. | Seuls les périmètres activés par le patient sont partagés après une consultation signée. La révocation arrête les partages futurs et demande à Kiorly de supprimer les copies antérieures. | — |  |
| 41 | `recordShareConsent.scopeLabResults` | Lab results | Résultats de laboratoire | clinical |  |
| 42 | `recordShareConsent.scopeOtherClinics` | Share with other clinics | Partager avec d'autres cliniques | — |  |
| 43 | `recordShareConsent.scopePrescriptions` | Prescriptions | Ordonnances | clinical |  |
| 44 | `recordShareConsent.scopeRadiologyReferrals` | Radiology referrals | Demandes de radiologie | clinical |  |
| 45 | `recordShareConsent.scopeVisitSummary` | Visit summary | Résumé de la consultation | — |  |
| 46 | `recordShareConsent.title` | Kiorly marketplace patient app sharing | Partage avec l'application patient de la place de marché Kiorly | — |  |
| 47 | `reschedule.privacyFooter` | By rescheduling you acknowledge our | En déplaçant votre rendez-vous, vous reconnaissez notre | — |  |
| 48 | `rxShare.errorConsent` | The patient has not agreed to receive WhatsApp messages. | Le patient n'a pas accepté de recevoir des messages WhatsApp. | clinical |  |
| 49 | `rxShare.handoffNoConsent` | The patient has not consented to share prescriptions with a pharmacy. | Le patient n'a pas consenti au partage de ses ordonnances avec une pharmacie. | clinical |  |
| 50 | `signup.patientPrivacyFooter` | Patients: read our | Patients : lisez notre | — |  |

### A3. Financial — 597 keys (French rows)

Reviewer discipline: finance + native French reader.

| # | Source key | English text (source) | Machine text (French) | Also matches | Reviewer |
| ---: | --- | --- | --- | --- | --- |
| 1 | `admin.auditField.downPayment` | Down payment | Acompte | — |  |
| 2 | `admin.auditField.feeCurrency` | Currency | Devise | — |  |
| 3 | `admin.auditField.invoiceCount` | Invoices | Factures | — |  |
| 4 | `admin.billing.cancel` | Cancel at period end | Annuler à la fin de la période | — |  |
| 5 | `admin.billing.cancelScheduled` | Cancellation scheduled for period end | Annulation prévue à la fin de la période | — |  |
| 6 | `admin.billing.cancelsAtPeriodEnd` | Cancels at period end | Annulation à la fin de la période | — |  |
| 7 | `admin.billing.changePlan` | Change plan | Changer de formule | — |  |
| 8 | `admin.billing.comparePlans` | Compare &amp; preview | Comparer et prévisualiser | — |  |
| 9 | `admin.billing.confirmChange` | Confirm change | Confirmer le changement | — |  |
| 10 | `admin.billing.effectiveAt` | Takes effect | Prend effet | — |  |
| 11 | `admin.billing.guarantee.baseline` | Baseline no-show rate {{rate}}% ({{noShows}} / {{appointments}} visits) | Taux d’absences de référence {{rate}}% ({{noShows}} / {{appointments}} consultations) | — |  |
| 12 | `admin.billing.guarantee.dayIndex` | Day {{day}} since activation | Jour {{day}} depuis l’activation | — |  |
| 13 | `admin.billing.guarantee.evaluation` | Later period {{rate}}% — reduction {{reduction}}% (target {{target}}%) | Période suivante {{rate}}% — réduction {{reduction}}% (objectif {{target}}%) | — |  |
| 14 | `admin.billing.guarantee.granted` | Credit granted | Crédit accordé | — |  |
| 15 | `admin.billing.guarantee.hint` | Cut no-shows by the target rate after activation, or earn free subscription months. Off unless your market enables it. | Réduisez les absences au rendez-vous selon le taux cible après l’activation, ou gagnez des mois d’abonnement gratuits. Désactivée sauf si votre marché l’active. | — |  |
| 16 | `admin.billing.guarantee.ineligible` | Not eligible | Non éligible | — |  |
| 17 | `admin.billing.guarantee.met` | Target met | Objectif atteint | — |  |
| 18 | `admin.billing.guarantee.reward` | Reward if met: {{months}} month(s) of plan credit. | Récompense si l’objectif est atteint : {{months}} mois de crédit sur la formule. | — |  |
| 19 | `admin.billing.guarantee.title` | No-show guarantee | Garantie d’absences | — |  |
| 20 | `admin.billing.guarantee.tracking` | Tracking | Suivi en cours | — |  |
| 21 | `admin.billing.guarantee.waitingEval` | Evaluation window still open — keep reminders and deposits on. | La période d’évaluation est toujours ouverte — gardez les rappels et les acomptes activés. | — |  |
| 22 | `admin.billing.hint` | Your organization's Kiorly subscription, trial, and seat count. | L’abonnement Kiorly de votre organisation, l’essai et le nombre de postes. | — |  |
| 23 | `admin.billing.interval` | Interval | Périodicité | — |  |
| 24 | `admin.billing.invoices.addCard` | Add card (hosted) | Ajouter une carte (page sécurisée) | — |  |
| 25 | `admin.billing.invoices.cardSession` | Complete card entry in the secure Paymob window | Saisissez votre carte dans la fenêtre sécurisée Paymob | — |  |
| 26 | `admin.billing.invoices.chargeCard` | Charge default card | Débiter la carte par défaut | — |  |
| 27 | `admin.billing.invoices.detail` | Details | Détails | — |  |
| 28 | `admin.billing.invoices.detailTitle` | Invoice details | Détails de la facture | — |  |
| 29 | `admin.billing.invoices.due` | Due date | Échéance | — |  |
| 30 | `admin.billing.invoices.empty` | No Kiorly invoices yet. | Aucune facture Kiorly pour le moment. | — |  |
| 31 | `admin.billing.invoices.fawryCode` | Fawry reference | Référence Fawry | — |  |
| 32 | `admin.billing.invoices.getFawryCode` | Get Fawry code | Obtenir le code Fawry | — |  |
| 33 | `admin.billing.invoices.hint` | SaaS subscription and platform charges from Kiorly — not patient clinic invoices. | Abonnement SaaS et frais de plateforme facturés par Kiorly — pas les factures de clinique des patients. | — |  |
| 34 | `admin.billing.invoices.loadError` | Could not load Kiorly invoices. | Impossible de charger les factures Kiorly. | — |  |
| 35 | `admin.billing.invoices.methodBank` | Bank transfer | Virement bancaire | — |  |
| 36 | `admin.billing.invoices.methodCard` | Saved card | Carte enregistrée | — |  |
| 37 | `admin.billing.invoices.methodFawry` | Fawry | Fawry | — |  |
| 38 | `admin.billing.invoices.methodInstapay` | InstaPay | InstaPay | — |  |
| 39 | `admin.billing.invoices.noSettlementSummary` | No settlement summary on this invoice. | Aucun récapitulatif de règlement sur cette facture. | — |  |
| 40 | `admin.billing.invoices.number` | Number | Numéro | — |  |
| 41 | `admin.billing.invoices.paid` | Payment recorded | Paiement enregistré | — |  |
| 42 | `admin.billing.invoices.pay` | Pay | Payer | — |  |
| 43 | `admin.billing.invoices.payMethod` | Payment method | Mode de paiement | — |  |
| 44 | `admin.billing.invoices.payPending` | Payment initiated | Paiement initié | — |  |
| 45 | `admin.billing.invoices.payTitle` | Pay invoice | Payer la facture | — |  |
| 46 | `admin.billing.invoices.payUnderReview` | Payment submitted for review | Paiement soumis pour vérification | — |  |
| 47 | `admin.billing.invoices.pdf` | PDF | PDF | — |  |
| 48 | `admin.billing.invoices.pdfError` | Could not open PDF | Impossible d’ouvrir le PDF | — |  |
| 49 | `admin.billing.invoices.period` | Period | Période | — |  |
| 50 | `admin.billing.invoices.proof` | Upload proof | Téléverser un justificatif | — |  |
| 51 | `admin.billing.invoices.status` | Status | Statut | — |  |
| 52 | `admin.billing.invoices.status_DRAFT` | Draft | Brouillon | — |  |
| 53 | `admin.billing.invoices.status_ISSUED` | Issued | Émise | — |  |
| 54 | `admin.billing.invoices.status_PAID` | Paid | Payée | — |  |
| 55 | `admin.billing.invoices.status_PARTIALLY_PAID` | Partially paid | Partiellement payée | — |  |
| 56 | `admin.billing.invoices.status_UNCOLLECTIBLE` | Uncollectible | Irrécouvrable | — |  |
| 57 | `admin.billing.invoices.status_VOID` | Void | Annulée | — |  |
| 58 | `admin.billing.invoices.title` | Kiorly invoices | Factures Kiorly | — |  |
| 59 | `admin.billing.invoices.total` | Total | Total | — |  |
| 60 | `admin.billing.invoices.underReview` | Under review | En cours de vérification | — |  |
| 61 | `admin.billing.invoices.underReviewBanner` | Payment under review — dunning paused | Paiement en cours de vérification — relances suspendues | — |  |
| 62 | `admin.billing.kiorly.allStatuses` | All statuses | Tous les statuts | — |  |
| 63 | `admin.billing.kiorly.colAmount` | Amount | Montant | — |  |
| 64 | `admin.billing.kiorly.colDate` | Date | Date | — |  |
| 65 | `admin.billing.kiorly.colDoctor` | Doctor | Médecin | — |  |
| 66 | `admin.billing.kiorly.colPatient` | Patient | Patient | — |  |
| 67 | `admin.billing.kiorly.colStatus` | Status | Statut | — |  |
| 68 | `admin.billing.kiorly.dispute` | Dispute | Contester | — |  |
| 69 | `admin.billing.kiorly.disputeDialogTitle` | Dispute this charge | Contester ces frais | — |  |
| 70 | `admin.billing.kiorly.disputeNote` | Note (optional) | Note (facultatif) | — |  |
| 71 | `admin.billing.kiorly.disputeOpened` | Dispute submitted | Contestation envoyée | — |  |
| 72 | `admin.billing.kiorly.disputeReason` | Reason | Motif | — |  |
| 73 | `admin.billing.kiorly.disputeReason_DID_NOT_ATTEND` | Did not attend | Absence au rendez-vous | — |  |
| 74 | `admin.billing.kiorly.disputeReason_DUPLICATE` | Duplicate charge | Frais en double | — |  |
| 75 | `admin.billing.kiorly.disputeReason_EXISTING_PATIENT` | Existing patient | Patient existant | — |  |
| 76 | `admin.billing.kiorly.disputeReason_OTHER` | Other | Autre | — |  |
| 77 | `admin.billing.kiorly.disputeStatus_APPROVED` | Approved | Approuvée | — |  |
| 78 | `admin.billing.kiorly.disputeStatus_AUTO_APPROVED` | Auto-approved | Approuvée automatiquement | — |  |
| 79 | `admin.billing.kiorly.disputeStatus_OPEN` | Dispute pending review | Contestation en attente d’examen | — |  |
| 80 | `admin.billing.kiorly.disputeStatus_REJECTED` | Rejected | Rejetée | — |  |
| 81 | `admin.billing.kiorly.disputeSubmit` | Submit dispute | Envoyer la contestation | — |  |
| 82 | `admin.billing.kiorly.empty` | No Kiorly charges in this period. | Aucun frais Kiorly sur cette période. | — |  |
| 83 | `admin.billing.kiorly.filterStatus` | Status | Statut | — |  |
| 84 | `admin.billing.kiorly.freeProgress.freeBadge` | Free this month | Gratuit ce mois-ci | — |  |
| 85 | `admin.billing.kiorly.freeProgress.freeCopy` | Kiorly is free this month — Kiorly marketplace covered your plan. | Kiorly est gratuit ce mois-ci — Kiorly marketplace a couvert votre formule. | — |  |
| 86 | `admin.billing.kiorly.freeProgress.hint` | Kiorly marketplace commission from attended new patients offsets your Kiorly subscription this month. | La commission Kiorly marketplace sur les nouveaux patients honorés compense votre abonnement Kiorly ce mois-ci. | — |  |
| 87 | `admin.billing.kiorly.freeProgress.loadError` | Could not load Kiorly progress. | Impossible de charger la progression Kiorly. | — |  |
| 88 | `admin.billing.kiorly.freeProgress.noTarget` | {{attended}} Kiorly marketplace patients attended · subscription covered by commission when fees add up. | {{attended}} patients Kiorly marketplace honorés · abonnement couvert par la commission lorsque les frais s’additionnent. | — |  |
| 89 | `admin.billing.kiorly.freeProgress.period` | Period {{period}} | Période {{period}} | — |  |
| 90 | `admin.billing.kiorly.freeProgress.ringCopy` | {{attended}} of {{target}} Kiorly marketplace patients · {{still}} more and Kiorly is free this month | {{attended}} sur {{target}} patients Kiorly marketplace · encore {{still}} et Kiorly est gratuit ce mois-ci | — |  |
| 91 | `admin.billing.kiorly.freeProgress.title` | Kiorly marketplace — Kiorly is free | Kiorly marketplace — Kiorly est gratuit | — |  |
| 92 | `admin.billing.kiorly.hint` | Attended new-patient bookings from Kiorly — frozen at check-in. Dispute before the deadline if needed. | Réservations de nouveaux patients Kiorly honorées — figées à l’enregistrement de l’arrivée. Contestez avant la date limite si nécessaire. | — |  |
| 93 | `admin.billing.kiorly.liteFees.carried` | Carried forward from earlier months | Reporté des mois précédents | — |  |
| 94 | `admin.billing.kiorly.liteFees.fees` | Kiorly marketplace fees this month | Frais Kiorly marketplace ce mois-ci | — |  |
| 95 | `admin.billing.kiorly.liteFees.hint` | Lite has no subscription. You only pay commission on attended new Kiorly marketplace patients. | Lite n’a pas d’abonnement. Vous ne payez une commission que pour les nouveaux patients Kiorly marketplace honorés. | — |  |
| 96 | `admin.billing.kiorly.liteFees.loadError` | Could not load Kiorly marketplace fees. | Impossible de charger les frais Kiorly marketplace. | — |  |
| 97 | `admin.billing.kiorly.liteFees.minInvoice` | We only send an invoice once the total reaches {{amount}} {{currency}}. | Nous n’envoyons une facture que lorsque le total atteint {{amount}} {{currency}}. | — |  |
| 98 | `admin.billing.kiorly.liteFees.noSubscription` | No subscription fee on Lite — Kiorly marketplace fees only. | Pas de frais d’abonnement avec Lite — uniquement les frais Kiorly marketplace. | — |  |
| 99 | `admin.billing.kiorly.liteFees.patients` | {{count}} attended new Kiorly marketplace patient(s) | {{count}} nouveau(x) patient(s) Kiorly marketplace honoré(s) | — |  |
| 100 | `admin.billing.kiorly.liteFees.projected` | Total so far | Total à ce jour | — |  |
| 101 | `admin.billing.kiorly.liteFees.title` | Kiorly marketplace fees this month | Frais Kiorly marketplace ce mois-ci | — |  |
| 102 | `admin.billing.kiorly.liteFees.willCarry` | Below the minimum — {{amount}} {{currency}} carries into next month. | Sous le minimum — {{amount}} {{currency}} sont reportés au mois suivant. | — |  |
| 103 | `admin.billing.kiorly.liteFees.willInvoice` | An invoice will be issued at month end. | Une facture sera émise en fin de mois. | — |  |
| 104 | `admin.billing.kiorly.loadError` | Could not load Kiorly charges. | Impossible de charger les frais Kiorly. | — |  |
| 105 | `admin.billing.kiorly.period` | Period (YYYY-MM) | Période (AAAA-MM) | — |  |
| 106 | `admin.billing.kiorly.referral.code` | Your code | Votre code | clinical |  |
| 107 | `admin.billing.kiorly.referral.copied` | Link copied | Lien copié | clinical |  |
| 108 | `admin.billing.kiorly.referral.hint` | Share your link — when they finish their first paid month, you both get one month of plan credit. | Partagez votre lien — lorsque votre collègue termine son premier mois payant, vous recevez tous les deux un mois de crédit sur la formule. | clinical |  |
| 109 | `admin.billing.kiorly.referral.loadError` | Could not load referral hub. | Impossible de charger l’espace de parrainage. | clinical |  |
| 110 | `admin.billing.kiorly.referral.off` | Referral codes are currently switched off for your organization. | Les codes de parrainage sont actuellement désactivés pour votre organisation. | clinical |  |
| 111 | `admin.billing.kiorly.referral.shareWhatsApp` | Share on WhatsApp | Partager sur WhatsApp | clinical |  |
| 112 | `admin.billing.kiorly.referral.stats` | {{rewarded}} rewarded · {{pending}} pending | {{rewarded}} récompensé(s) · {{pending}} en attente | clinical |  |
| 113 | `admin.billing.kiorly.referral.title` | Invite a colleague | Inviter un collègue | clinical |  |
| 114 | `admin.billing.kiorly.referral.whatsAppShare` | Join Kiorly with my referral link: {{link}} | Rejoignez Kiorly avec mon lien de parrainage : {{link}} | clinical |  |
| 115 | `admin.billing.kiorly.status_BILLED` | Billed | Facturé | — |  |
| 116 | `admin.billing.kiorly.status_CONFIRMED` | Confirmed | Confirmé | — |  |
| 117 | `admin.billing.kiorly.status_DISPUTED` | Disputed | Contesté | — |  |
| 118 | `admin.billing.kiorly.status_PENDING` | Pending | En attente | — |  |
| 119 | `admin.billing.kiorly.status_REVERSED` | Reversed | Annulé | — |  |
| 120 | `admin.billing.kiorly.status_WAIVED` | Waived | Exonéré | — |  |
| 121 | `admin.billing.kiorly.title` | Kiorly marketplace commission charges | Commissions Kiorly marketplace | — |  |
| 122 | `admin.billing.nextInvoice` | Next invoice preview | Aperçu de la prochaine facture | — |  |
| 123 | `admin.billing.none` | No subscription on file. | Aucun abonnement enregistré. | — |  |
| 124 | `admin.billing.periodEnd` | Current period ends | Fin de la période en cours | — |  |
| 125 | `admin.billing.periodEndChange` | At period end | À la fin de la période | — |  |
| 126 | `admin.billing.plan` | Plan | Formule | — |  |
| 127 | `admin.billing.planChanged` | Plan updated | Formule mise à jour | — |  |
| 128 | `admin.billing.preview` | Preview | Aperçu | — |  |
| 129 | `admin.billing.previewReady` | Preview ready — confirm to apply | Aperçu prêt — confirmez pour appliquer | — |  |
| 130 | `admin.billing.prorationCharge` | Charge for new plan | Frais de la nouvelle formule | — |  |
| 131 | `admin.billing.prorationCredit` | Credit for unused time | Crédit pour la durée non utilisée | — |  |
| 132 | `admin.billing.prorationDue` | Due today (prorated) | À payer aujourd’hui (au prorata) | — |  |
| 133 | `admin.billing.referral.code` | Your code | Votre code | clinical |  |
| 134 | `admin.billing.referral.copied` | Link copied | Lien copié | clinical |  |
| 135 | `admin.billing.referral.off` | Referral codes are currently switched off for your organization. | Les codes de parrainage sont actuellement désactivés pour votre organisation. | clinical |  |
| 136 | `admin.billing.referral.shareWhatsApp` | Share on WhatsApp | Partager sur WhatsApp | clinical |  |
| 137 | `admin.billing.referral.stats` | {{rewarded}} rewarded · {{pending}} pending | {{rewarded}} récompensé(s) · {{pending}} en attente | clinical |  |
| 138 | `admin.billing.referral.title` | Invite a colleague | Inviter un collègue | clinical |  |
| 139 | `admin.billing.seats` | Clinician seats | Postes de praticien | — |  |
| 140 | `admin.billing.statements.addons` | Add-ons | Options | — |  |
| 141 | `admin.billing.statements.amountDue` | Amount due | Montant à payer | — |  |
| 142 | `admin.billing.statements.carryIn` | Carried forward from prior periods | Reporté des périodes précédentes | — |  |
| 143 | `admin.billing.statements.commissionTotal` | Commission total | Total des commissions | — |  |
| 144 | `admin.billing.statements.credits` | Credits used | Crédits utilisés | — |  |
| 145 | `admin.billing.statements.date` | Date | Date | — |  |
| 146 | `admin.billing.statements.detailTitle` | Statement {{period}} | Relevé {{period}} | — |  |
| 147 | `admin.billing.statements.doctor` | Doctor | Médecin | — |  |
| 148 | `admin.billing.statements.empty` | No monthly statements yet. | Aucun relevé mensuel pour le moment. | — |  |
| 149 | `admin.billing.statements.fee` | Fee | Frais | — |  |
| 150 | `admin.billing.statements.hint` | Exactly why you paid what you paid: subscription, Kiorly marketplace patients, offset, credits and VAT for each month. | Le détail exact de ce que vous avez payé : abonnement, patients Kiorly marketplace, compensation, crédits et TVA pour chaque mois. | — |  |
| 151 | `admin.billing.statements.invoice` | Invoice | Facture | — |  |
| 152 | `admin.billing.statements.loadError` | Could not load monthly statements. | Impossible de charger les relevés mensuels. | — |  |
| 153 | `admin.billing.statements.mismatch` | Statement does not reconcile with the invoice — contact Kiorly support. | Le relevé ne concorde pas avec la facture — contactez l’assistance Kiorly. | — |  |
| 154 | `admin.billing.statements.netPayable` | Net payable | Net à payer | — |  |
| 155 | `admin.billing.statements.noPatients` | No Kiorly marketplace patients this period. | Aucun patient Kiorly marketplace sur cette période. | — |  |
| 156 | `admin.billing.statements.noPayments` | No payments recorded. | Aucun paiement enregistré. | — |  |
| 157 | `admin.billing.statements.offset` | Offset (higher-of, never both) | Compensation (le plus élevé des deux, jamais les deux) | — |  |
| 158 | `admin.billing.statements.other` | Other adjustments | Autres ajustements | — |  |
| 159 | `admin.billing.statements.paid` | Paid | Payé | — |  |
| 160 | `admin.billing.statements.patient` | Patient | Patient | — |  |
| 161 | `admin.billing.statements.patients` | Kiorly marketplace patients ({{count}}) | Patients Kiorly marketplace ({{count}}) | — |  |
| 162 | `admin.billing.statements.payments` | Payments | Paiements | — |  |
| 163 | `admin.billing.statements.pdf` | PDF (EN + AR) | PDF (EN + AR) | — |  |
| 164 | `admin.billing.statements.pdfError` | Could not open the statement PDF | Impossible d’ouvrir le PDF du relevé | — |  |
| 165 | `admin.billing.statements.period` | Period | Période | — |  |
| 166 | `admin.billing.statements.prepaid` | Prepaid period | Période prépayée | — |  |
| 167 | `admin.billing.statements.preview` | Preview — not yet invoiced | Aperçu — pas encore facturé | — |  |
| 168 | `admin.billing.statements.seats` | Extra clinician seats | Postes de praticien supplémentaires | — |  |
| 169 | `admin.billing.statements.status` | Status | Statut | — |  |
| 170 | `admin.billing.statements.subscription` | Subscription | Abonnement | — |  |
| 171 | `admin.billing.statements.subtotal` | Subtotal | Sous-total | — |  |
| 172 | `admin.billing.statements.title` | Monthly statements | Relevés mensuels | — |  |
| 173 | `admin.billing.statements.total` | Total | Total | — |  |
| 174 | `admin.billing.statements.totalLabel` | Total | Total | — |  |
| 175 | `admin.billing.statements.usage` | Usage overage | Dépassement d’utilisation | — |  |
| 176 | `admin.billing.statements.vat` | VAT ({{rate}}%) | TVA ({{rate}}%) | — |  |
| 177 | `admin.billing.statements.view` | View | Afficher | — |  |
| 178 | `admin.billing.statements.wallet` | Wallet balance | Solde du portefeuille | — |  |
| 179 | `admin.billing.title` | Plan &amp; billing | Formule et facturation | — |  |
| 180 | `admin.billing.trialDaysLeft` | {{count}} day(s) left in trial | {{count}} jour(s) restant(s) d’essai | — |  |
| 181 | `admin.billing.trialEnded` | Trial ended | Essai terminé | — |  |
| 182 | `admin.billing.usage.hint` | WhatsApp messages and AI assistant requests vs your plan limits. At 100%, WhatsApp reminders pause until you upgrade or buy a pack. | Messages WhatsApp et requêtes de l’assistant IA par rapport aux limites de votre formule. À 100%, les rappels WhatsApp sont suspendus jusqu’à ce que vous passiez à une formule supérieure ou achetiez un pack. | — |  |
| 183 | `admin.billing.usage.loadError` | Could not load usage meters. | Impossible de charger les compteurs d’utilisation. | — |  |
| 184 | `admin.billing.usage.metric.AI_ASSISTANT_REQUESTS` | AI assistant requests | Requêtes de l’assistant IA | — |  |
| 185 | `admin.billing.usage.metric.WHATSAPP_MESSAGES` | WhatsApp messages | Messages WhatsApp | — |  |
| 186 | `admin.billing.usage.period` | Period {{period}} | Période {{period}} | — |  |
| 187 | `admin.billing.usage.title` | Monthly usage | Utilisation mensuelle | — |  |
| 188 | `admin.billing.usage.whatsappPaused` | WhatsApp quota reached — reminders are paused. Upgrade your plan or buy a message pack. | Quota WhatsApp atteint — les rappels sont suspendus. Passez à une formule supérieure ou achetez un pack de messages. | — |  |
| 189 | `admin.billing.wallet.amount` | Amount | Montant | — |  |
| 190 | `admin.billing.wallet.balance` | Available balance | Solde disponible | — |  |
| 191 | `admin.billing.wallet.date` | Date | Date | — |  |
| 192 | `admin.billing.wallet.empty` | No credit activity yet. | Aucune activité de crédit pour le moment. | — |  |
| 193 | `admin.billing.wallet.expiresOn` | Expires {{date}} | Expire le {{date}} | — |  |
| 194 | `admin.billing.wallet.hint` | Kiorly SaaS billing credits (promos, referrals, goodwill). Consumed against subscription invoices. | Crédits de facturation Kiorly SaaS (promotions, parrainages, gestes commerciaux). Ils sont imputés sur les factures d’abonnement. | — |  |
| 195 | `admin.billing.wallet.ledger` | Ledger | Grand livre | — |  |
| 196 | `admin.billing.wallet.loadError` | Could not load credit wallet. | Impossible de charger le portefeuille de crédits. | — |  |
| 197 | `admin.billing.wallet.reason` | Reason | Motif | — |  |
| 198 | `admin.billing.wallet.remaining` | Remaining | Restant | — |  |
| 199 | `admin.billing.wallet.title` | Credit wallet | Portefeuille de crédits | — |  |
| 200 | `admin.billing.wallet.type` | Type | Type | — |  |
| 201 | `admin.billing.wallet.upcomingExpiries` | Expiring soon | Expire bientôt | — |  |
| 202 | `admin.defaultVisitFee` | Default visit fee (encounters) | Tarif de consultation par défaut (prises en charge) | — |  |
| 203 | `admin.featureFlag.card_payments` | Card payments | Paiements par carte | — |  |
| 204 | `admin.feeAmount` | Amount (base currency) | Montant (devise de base) | — |  |
| 205 | `admin.orgInvoiceVatPercent` | VAT % on invoices | % de TVA sur les factures | — |  |
| 206 | `admin.orgTaxRegistrationNumber` | Tax registration (TRN) | Numéro d’immatriculation fiscale (TRN) | — |  |
| 207 | `admin.orgVatHint` | Medical services VAT from your market pack unless overridden. Saving updates all clinics for tax invoices. | TVA des services médicaux de votre pack de marché, sauf remplacement. L’enregistrement met à jour toutes les cliniques pour les factures fiscales. | — |  |
| 208 | `admin.orgVisitFeeHint` | From your country market pack unless overridden. Used when a clinic does not set its own visit fee. | Issu du pack de marché de votre pays, sauf remplacement. Utilisé lorsqu’une clinique ne définit pas son propre tarif de consultation. | — |  |
| 209 | `admin.paymentChannelAccount` | Account number | Numéro de compte | — |  |
| 210 | `admin.paymentChannelAdd` | Add payment channel | Ajouter un canal de paiement | — |  |
| 211 | `admin.paymentChannelAddAction` | Add channel | Ajouter le canal | — |  |
| 212 | `admin.paymentChannelContactHint` | Provide at least an account number or a mobile number. | Indiquez au moins un numéro de compte ou un numéro de mobile. | — |  |
| 213 | `admin.paymentChannelContactRequired` | Enter an account number and/or a mobile number | Saisissez un numéro de compte et/ou un numéro de mobile | — |  |
| 214 | `admin.paymentChannelCreated` | Payment channel added | Canal de paiement ajouté | — |  |
| 215 | `admin.paymentChannelFiscalCode` | Receipt code | Code du reçu | — |  |
| 216 | `admin.paymentChannelKey` | Channel ID | ID du canal | — |  |
| 217 | `admin.paymentChannelMobile` | Mobile number | Numéro de mobile | — |  |
| 218 | `admin.paymentChannelName` | Name | Nom | — |  |
| 219 | `admin.paymentChannelNameRequired` | Enter a payment channel name | Saisissez un nom de canal de paiement | — |  |
| 220 | `admin.paymentChannelReferencePattern` | Transaction reference format (regex) | Format de la référence de transaction (regex) | — |  |
| 221 | `admin.paymentChannelReferenceRequired` | Enter a reference format (regex) | Saisissez un format de référence (regex) | — |  |
| 222 | `admin.paymentChannelRemoved` | Payment channel removed | Canal de paiement supprimé | — |  |
| 223 | `admin.paymentChannelsEmpty` | No custom channels yet. | Aucun canal personnalisé pour le moment. | — |  |
| 224 | `admin.paymentChannelsHint` | Custom transfer options for front desk and billing. Market defaults (InstaPay, Fawry) still apply when enabled. | Options de virement personnalisées pour l’accueil et la facturation. Les valeurs par défaut du marché (InstaPay, Fawry) s’appliquent toujours lorsqu’elles sont activées. | — |  |
| 225 | `admin.paymentChannelsTitle` | Payment channels | Canaux de paiement | — |  |
| 226 | `admin.saveFee` | Save | Enregistrer | — |  |
| 227 | `appointments.invalidFee` | Enter a valid non-negative scheduled fee. | Saisissez un tarif planifié valide, non négatif. | — |  |
| 228 | `appointments.scheduledFee` | Scheduled fee ({{currency}}) | Tarif planifié ({{currency}}) | — |  |
| 229 | `appointments.scheduledFeeHiddenRole` | Scheduled fees use organization defaults for your role. An administrator can enable fee fields per user. | Les tarifs planifiés utilisent les valeurs par défaut de l’organisation pour votre rôle. Un administrateur peut activer les champs de tarif par utilisateur. | — |  |
| 230 | `appointments.scheduledFeeHint` | If an open encounter is linked, saving also updates that encounter visit fee. | Si une rencontre ouverte est liée, l’enregistrement met aussi à jour le tarif de consultation de cette rencontre. | — |  |
| 231 | `appointments.scheduledFeePaymentHint` | Choose how the patient will pay the scheduled fee. Transfer channel bookings must be collected (with receipt) before the visit is completed. | Choisissez comment le patient paiera le tarif planifié. Les réservations par canal de virement doivent être encaissées (avec reçu) avant la clôture de la consultation. | — |  |
| 232 | `bgCs.subscription` | Subscription status | Statut de l’abonnement | — |  |
| 233 | `claims.queueSettlement` | Settlement | Règlement | — |  |
| 234 | `depositBadge.label` | Deposit | Acompte | — |  |
| 235 | `depositBadge.source.CLINIC` | at clinic | à la clinique | — |  |
| 236 | `depositBadge.source.KIORLY_PAY` | Kiorly Pay | Kiorly Pay | — |  |
| 237 | `depositBadge.source.PAYMENT_LINK` | payment link | lien de paiement | — |  |
| 238 | `depositBadge.status.APPLIED` | applied | appliqué | — |  |
| 239 | `depositBadge.status.CANCELLED` | link cancelled | lien annulé | — |  |
| 240 | `depositBadge.status.EXPIRED` | link expired | lien expiré | — |  |
| 241 | `depositBadge.status.FORFEITED` | forfeited | conservé | — |  |
| 242 | `depositBadge.status.HELD` | paid | payé | — |  |
| 243 | `depositBadge.status.PENDING` | awaiting payment | en attente de paiement | — |  |
| 244 | `depositBadge.status.RELEASED` | refunded | remboursé | — |  |
| 245 | `depositPanel.amount` | Deposit amount | Montant de l’acompte | — |  |
| 246 | `depositPanel.ask` | Ask for a deposit | Demander un acompte | — |  |
| 247 | `depositPanel.awaiting` | Payment link sent — awaiting payment until | Lien de paiement envoyé — en attente de paiement jusqu’au | — |  |
| 248 | `depositPanel.confirmPaid` | Confirm payment | Confirmer le paiement | — |  |
| 249 | `depositPanel.copy` | Copy link | Copier le lien | — |  |
| 250 | `depositPanel.dialogHint` | The patient gets the link on WhatsApp. Unpaid links expire per the clinic deposit policy. | Le patient reçoit le lien sur WhatsApp. Les liens non réglés expirent selon la politique d’acompte de la clinique. | — |  |
| 251 | `depositPanel.dialogTitle` | Send a deposit payment link | Envoyer un lien de paiement d’acompte | — |  |
| 252 | `depositPanel.markPaid` | Mark as paid | Marquer comme payé | — |  |
| 253 | `depositPanel.markPaidTitle` | Confirm deposit payment | Confirmer le paiement de l’acompte | — |  |
| 254 | `depositPanel.notSent` | Not sent — copy the link and share it with the patient | Non envoyé — copiez le lien et transmettez-le au patient | — |  |
| 255 | `depositPanel.providerAuto` | Let Kiorly choose | Laisser Kiorly choisir | — |  |
| 256 | `depositPanel.providerClinic` | Pay the clinic (InstaPay / transfer) | Payer la clinique (InstaPay / virement) | — |  |
| 257 | `depositPanel.reason.APPOINTMENT_TYPE` | appointment type | type de rendez-vous | — |  |
| 258 | `depositPanel.reason.MANUAL` | asked by the clinic | demandé par la clinique | — |  |
| 259 | `depositPanel.reason.NO_SHOWS` | previous no-shows | absences antérieures au rendez-vous | — |  |
| 260 | `depositPanel.reason.PATIENT_FLAG` | patient flagged | patient signalé | — |  |
| 261 | `depositPanel.reason.RISK_SCORE` | high no-show risk | risque élevé d’absence au rendez-vous | — |  |
| 262 | `depositPanel.reference` | Transaction reference | Référence de la transaction | — |  |
| 263 | `depositPanel.required` | Deposit required | Acompte exigé | — |  |
| 264 | `depositPanel.resend` | Send a new link | Envoyer un nouveau lien | — |  |
| 265 | `depositPanel.routeHint` | Routing through Kiorly Pay: this deposit would go to | Acheminement via Kiorly Pay : cet acompte serait versé à | — |  |
| 266 | `depositPanel.send` | Send link | Envoyer le lien | — |  |
| 267 | `depositPanel.sendLink` | Send payment link | Envoyer le lien de paiement | — |  |
| 268 | `depositPanel.sentWhatsApp` | Sent on WhatsApp | Envoyé sur WhatsApp | — |  |
| 269 | `depositPay.afterPaying` | After paying, send the transaction reference to the clinic so they can confirm your booking. | Après le paiement, envoyez la référence de la transaction à la clinique afin qu’elle confirme votre réservation. | — |  |
| 270 | `depositPay.amount` | Deposit to pay | Acompte à payer | — |  |
| 271 | `depositPay.appointment` | Appointment | Rendez-vous | — |  |
| 272 | `depositPay.expired` | This payment link has expired. Please contact the clinic. | Ce lien de paiement a expiré. Veuillez contacter la clinique. | — |  |
| 273 | `depositPay.howToPay` | How to pay | Comment payer | — |  |
| 274 | `depositPay.notFound` | This payment link is not valid any more. | Ce lien de paiement n’est plus valide. | — |  |
| 275 | `depositPay.paid` | This deposit has been received. Thank you! | Cet acompte a été reçu. Merci. | — |  |
| 276 | `depositPay.payBy` | Please pay before | Veuillez payer avant le | — |  |
| 277 | `doctorStatements.addRule` | Add rule | Ajouter une règle | — |  |
| 278 | `doctorStatements.adjust` | Adjust | Ajuster | — |  |
| 279 | `doctorStatements.adjustAmount` | Amount (negative to deduct) | Montant (négatif pour déduire) | — |  |
| 280 | `doctorStatements.adjustNote` | Reason | Motif | — |  |
| 281 | `doctorStatements.adjustSave` | Add adjustment | Ajouter l’ajustement | — |  |
| 282 | `doctorStatements.adjustTitle` | Adjust statement — {{name}} | Ajuster le relevé — {{name}} | — |  |
| 283 | `doctorStatements.allDoctors` | All doctors | Tous les médecins | — |  |
| 284 | `doctorStatements.amount` | Amount | Montant | — |  |
| 285 | `doctorStatements.approve` | Approve | Approuver | — |  |
| 286 | `doctorStatements.approved` | Statement approved and locked | Relevé approuvé et verrouillé | — |  |
| 287 | `doctorStatements.clinicShare` | Clinic share | Part de la clinique | — |  |
| 288 | `doctorStatements.collected` | Collected | Encaissé | — |  |
| 289 | `doctorStatements.doctor` | Doctor | Médecin | — |  |
| 290 | `doctorStatements.doctorShare` | Doctor share | Part du médecin | — |  |
| 291 | `doctorStatements.empty` | No collected revenue for this month. | Aucun produit encaissé pour ce mois. | — |  |
| 292 | `doctorStatements.markPaid` | Mark paid | Marquer comme payé | — |  |
| 293 | `doctorStatements.markPaidTitle` | Record payout — {{name}} | Enregistrer le versement — {{name}} | — |  |
| 294 | `doctorStatements.methods.CASH` | Cash | Espèces | — |  |
| 295 | `doctorStatements.methods.CHEQUE` | Cheque | Chèque | — |  |
| 296 | `doctorStatements.methods.TRANSFER` | Bank transfer | Virement bancaire | — |  |
| 297 | `doctorStatements.methods.WALLET` | Wallet | Portefeuille | — |  |
| 298 | `doctorStatements.netPayable` | Net payable | Net à payer | — |  |
| 299 | `doctorStatements.paid` | Payout recorded | Versement enregistré | — |  |
| 300 | `doctorStatements.payMethod` | Method | Mode de paiement | — |  |
| 301 | `doctorStatements.payReference` | Reference (optional) | Référence (facultatif) | — |  |
| 302 | `doctorStatements.pdf` | Download PDF | Télécharger le PDF | — |  |
| 303 | `doctorStatements.percent` | Percent | Pourcentage | — |  |
| 304 | `doctorStatements.period` | Month | Mois | — |  |
| 305 | `doctorStatements.reconciliation` | Collected this month {{total}} = doctors {{attributed}} + not linked to a doctor {{unattributed}} | Encaissé ce mois-ci {{total}} = médecins {{attributed}} + non rattaché à un médecin {{unattributed}} | — |  |
| 306 | `doctorStatements.removeRule` | Remove | Retirer | — |  |
| 307 | `doctorStatements.roomRental` | Room rental {{amount}} | Location de salle {{amount}} | — |  |
| 308 | `doctorStatements.ruleType` | Type | Type | — |  |
| 309 | `doctorStatements.ruleTypes.FIXED_PER_VISIT` | Fixed per visit | Montant fixe par consultation | — |  |
| 310 | `doctorStatements.ruleTypes.PERCENT` | Percent of collections | Pourcentage des encaissements | — |  |
| 311 | `doctorStatements.ruleTypes.ROOM_RENTAL` | Room rental | Location de salle | — |  |
| 312 | `doctorStatements.rules` | Share rules | Règles de partage | — |  |
| 313 | `doctorStatements.rulesHint` | The most specific rule wins (doctor, then visit type, category, payer, branch). Changes apply to draft statements only. | La règle la plus spécifique prévaut (médecin, puis type de consultation, catégorie, payeur, site). Les modifications s’appliquent uniquement aux relevés en brouillon. | — |  |
| 314 | `doctorStatements.status.APPROVED` | Approved | Approuvé | — |  |
| 315 | `doctorStatements.status.DRAFT` | Draft | Brouillon | — |  |
| 316 | `doctorStatements.status.PAID` | Paid | Payé | — |  |
| 317 | `doctorStatements.statusLabel` | Status | Statut | — |  |
| 318 | `doctorStatements.subtitleManage` | Revenue share per doctor from collected payments. Approve to lock a month, then record the payout. | Part des produits par médecin, calculée sur les paiements encaissés. Approuvez pour verrouiller un mois, puis enregistrez le versement. | — |  |
| 319 | `doctorStatements.subtitleOwn` | Your share of the payments collected for your visits this month. | Votre part des paiements encaissés pour vos consultations ce mois-ci. | — |  |
| 320 | `doctorStatements.title` | Doctor statements | Relevés des médecins | — |  |
| 321 | `doctorStatements.visits` | Visits | Consultations | — |  |
| 322 | `dunning.payCta` | Pay Kiorly invoice | Payer la facture Kiorly | — |  |
| 323 | `encounters.balanceDue` | Balance due | Montant à payer | — |  |
| 324 | `encounters.saveVisitFee` | Save visit fee &amp; payment | Enregistrer le tarif et le paiement | — |  |
| 325 | `encounters.visitFee` | Visit fee | Tarif de la consultation | — |  |
| 326 | `encounters.visitFeeCurrency` | Currency | Devise | — |  |
| 327 | `encounters.visitFeeEditableHint` | Adjust the visit fee while this encounter is open. | Ajustez le tarif de la consultation tant que cette rencontre est ouverte. | — |  |
| 328 | `encounters.visitFeeHiddenRole` | Visit fees use organization defaults for your role. An administrator can enable fee fields per user. | Les tarifs de consultation utilisent les valeurs par défaut de l’organisation pour votre rôle. Un administrateur peut activer les champs de tarif par utilisateur. | — |  |
| 329 | `encounters.visitFeeHint` | Default comes from organization settings (admin). | La valeur par défaut provient des paramètres de l’organisation (administrateur). | — |  |
| 330 | `encounters.visitFeeLockedHint` | Set when this encounter was created. | Défini lors de la création de cette rencontre. | — |  |
| 331 | `enterpriseOrg.approvals.kinds.REFUND` | Refund | Remboursement | — |  |
| 332 | `enterpriseOrg.policies.hints.refundAmountMinor` | 100 = 1.00 in a two-decimal currency. Can only tighten the market refund limit. | 100 = 1,00 dans une devise à deux décimales. Ne peut que durcir la limite de remboursement du marché. | — |  |
| 333 | `enterpriseOrg.policies.rules.refundAmountMinor` | Refund needs approval above (minor units) | Un remboursement nécessite une approbation au-delà de (unités mineures) | — |  |
| 334 | `errors.appointments.feeNonNegative` | Fee amount must be zero or greater. | Le montant des honoraires doit être égal ou supérieur à zéro. | — |  |
| 335 | `errors.encounters.invalidFeeCurrency` | Invalid visit fee currency. | Devise des honoraires de consultation non valide. | — |  |
| 336 | `errors.encounters.visitFeeNonNegative` | Visit fee must be zero or greater. | Les honoraires de consultation doivent être égaux ou supérieurs à zéro. | — |  |
| 337 | `errors.encounters.visitFeePermission` | You do not have permission to edit encounter visit fees. | Vous n'avez pas l'autorisation de modifier les honoraires de consultation. | — |  |
| 338 | `errors.operations.collectBalanceBeforeComplete` | Collect the remaining balance before completing this operation. | Encaissez le solde restant avant de terminer cette intervention. | — |  |
| 339 | `errors.operations.downPaymentBeforeInProgress` | Record a down payment before advancing to in progress. | Enregistrez un acompte avant de passer au statut en cours. | — |  |
| 340 | `errors.operations.feePermission` | You do not have permission to edit operation fees. | Vous n'avez pas l'autorisation de modifier les honoraires des interventions. | — |  |
| 341 | `errors.operations.invalidFeeCurrency` | Invalid fee currency. | Devise des honoraires non valide. | — |  |
| 342 | `expenses.paymentProof` | Payment proof (optional) | Justificatif de paiement (facultatif) | — |  |
| 343 | `expenses.paymentProofHint` | PDF or image, max 15 MB. Attached as support for this payment. | PDF ou image, 15 Mo max. Joint à l'appui de ce paiement. | — |  |
| 344 | `frontDesk.balanceCollected` | Visit balance collected | Solde de la visite encaissé | — |  |
| 345 | `frontDesk.collectBalance` | Collect balance | Encaisser le solde | — |  |
| 346 | `frontDesk.collectPayment` | Payment today | Paiement du jour | — |  |
| 347 | `frontDesk.transferReceipt` | Payment receipt | Reçu de paiement | — |  |
| 348 | `frontDesk.transferReceiptHint` | Upload the bank transfer or wallet screenshot/PDF. | Téléversez la capture d'écran ou le PDF du virement bancaire ou du portefeuille électronique. | — |  |
| 349 | `frontDesk.transferReceiptRequired` | Upload the transfer payment receipt (PDF or image) to mark this fee as collected. | Téléversez le reçu du virement (PDF ou image) pour marquer ces frais comme encaissés. | — |  |
| 350 | `frontDesk.visitBalanceDue` | Visit balance due | Solde de la visite à payer | — |  |
| 351 | `frontDesk.visitBalanceReceivableHint` | Receivable until collected — not counted as posted revenue. | À recevoir jusqu'à l'encaissement — non comptabilisé dans les recettes enregistrées. | — |  |
| 352 | `frontDesk.visitBalanceTransferDue` | Payment channel fee — collect with transaction ID and receipt before completing the visit. | Frais du canal de paiement — à encaisser avec l'identifiant de transaction et le reçu avant de terminer la visite. | — |  |
| 353 | `help.tour.frontDesk.payment.body` | Collect the visit fee at check-in or after the visit, by cash, card or transfer, and print the receipt. | Encaissez les honoraires de la consultation à l'arrivée ou après la consultation, en espèces, par carte ou par virement, et imprimez le reçu. | — |  |
| 354 | `help.tour.frontDesk.payment.title` | Take payment | Encaisser un paiement | — |  |
| 355 | `help.videos.checkInAndPay` | Check in and take payment | Enregistrer l'arrivée et encaisser un paiement | — |  |
| 356 | `homeVisits.fee` | Fee {{base}} + home surcharge {{surcharge}} | Tarif {{base}} + supplément domicile {{surcharge}} | — |  |
| 357 | `hr.commissionPercent` | Commission (%) | Commission (%) | — |  |
| 358 | `hr.commissionPercentHint` | Optional — percentage of revenue this employee brings to the clinic or group. | Facultatif : pourcentage des revenus que cet employé apporte à la clinique ou au groupe. | — |  |
| 359 | `hr.errorCommissionInvalid` | Commission must be between 0 and 100 percent. | La commission doit être comprise entre 0 et 100 pour cent. | — |  |
| 360 | `imports.entity.PRICE_LIST` | Price list | Liste de prix | — |  |
| 361 | `imports.error.PRICE_INVALID` | Price must be a number | Le prix doit être un nombre | — |  |
| 362 | `installments.opBalance` | Operation balance | Solde de l’opération | — |  |
| 363 | `installments.pay` | Collect | Encaisser | — |  |
| 364 | `insurance.price` | Contracted price | Prix convenu | — |  |
| 365 | `insurance.reason.NO_CONTRACTED_PRICE` | No contracted price with this payer on this date | Aucun prix convenu avec ce payeur à cette date | — |  |
| 366 | `invoices.addLine` | Add line | Ajouter une ligne | — |  |
| 367 | `invoices.amountInvalid` | Enter a valid amount for each line | Saisissez un montant valide pour chaque ligne | — |  |
| 368 | `invoices.amountPaid` | Amount paid ({{currency}}) | Montant payé ({{currency}}) | — |  |
| 369 | `invoices.backgroundColor` | Invoice background color | Couleur d’arrière-plan de la facture | — |  |
| 370 | `invoices.currency` | Currency | Devise | — |  |
| 371 | `invoices.currencyHint` | Defaults to the clinic or linked record currency ({{currency}}). | Par défaut : devise de la clinique ou du dossier lié ({{currency}}). | — |  |
| 372 | `invoices.doc.credited` | Credited | Avoirs | — |  |
| 373 | `invoices.doc.discount` | Discount | Remise | — |  |
| 374 | `invoices.doc.discountPartial` | Some discounts have no unit price and are not itemised. | Certaines remises n'ont pas de prix unitaire et ne sont pas détaillées. | — |  |
| 375 | `invoices.doc.discountTotal` | Discount given | Remise accordée | — |  |
| 376 | `invoices.doc.issuedThrough` | Issued through Kiorly | Émise via Kiorly | — |  |
| 377 | `invoices.doc.missing.address` | address | adresse | — |  |
| 378 | `invoices.doc.missing.legalName` | legal name | raison sociale | legal |  |
| 379 | `invoices.doc.missing.licence` | licence number | numéro d'agrément | legal |  |
| 380 | `invoices.doc.missing.taxRegistration` | tax registration number | numéro d'immatriculation fiscale | — |  |
| 381 | `invoices.doc.notAvailable` | Not available | Non disponible | — |  |
| 382 | `invoices.doc.outstanding` | Outstanding | Reste à payer | — |  |
| 383 | `invoices.doc.paid` | Paid | Payé | — |  |
| 384 | `invoices.doc.paidFromLines` | Amount paid as recorded on the invoice lines. | Montant payé tel qu'enregistré sur les lignes de la facture. | — |  |
| 385 | `invoices.doc.sellerMissing` | Seller details still missing on this invoice | Informations du vendeur encore manquantes sur cette facture | — |  |
| 386 | `invoices.doc.sellerReview` | Seller identity and local invoice requirements are pending qualified review. | L'identité du vendeur et les exigences locales de facturation attendent une revue qualifiée. | — |  |
| 387 | `invoices.doc.status.CREDITED` | Credited | Créditée | — |  |
| 388 | `invoices.doc.status.ISSUED` | Issued | Émise | — |  |
| 389 | `invoices.doc.status.OVERPAID` | Overpaid | Trop-perçu | — |  |
| 390 | `invoices.doc.status.PAID` | Paid | Payée | — |  |
| 391 | `invoices.doc.status.PART_PAID` | Partly paid | Partiellement payée | — |  |
| 392 | `invoices.doc.statusLabel` | Status | Statut | — |  |
| 393 | `invoices.generate` | Generate invoice | Générer la facture | — |  |
| 394 | `invoices.generateShort` | Generate invoice | Générer la facture | — |  |
| 395 | `invoices.generateTitle` | Generate invoice | Générer la facture | — |  |
| 396 | `invoices.generated` | Invoice generated | Facture générée | — |  |
| 397 | `invoices.lineItems` | Line items | Lignes de facture | — |  |
| 398 | `invoices.logo` | Invoice logo | Logo de la facture | — |  |
| 399 | `invoices.logoUploaded` | Invoice logo uploaded | Logo de la facture téléversé | — |  |
| 400 | `invoices.noLogo` | No logo uploaded | Aucun logo téléversé | — |  |
| 401 | `invoices.noneForEncounter` | No invoices created for this encounter yet. | Aucune facture créée pour cette consultation pour le moment. | — |  |
| 402 | `invoices.noneForOperation` | No invoices created for this operation yet. | Aucune facture créée pour cette intervention pour le moment. | — |  |
| 403 | `invoices.noneForPatient` | No invoices for this patient yet. | Aucune facture pour ce patient pour le moment. | — |  |
| 404 | `invoices.patient` | Patient | Patient | — |  |
| 405 | `invoices.print` | Print | Imprimer | — |  |
| 406 | `invoices.printBlocked` | Allow pop-ups to print | Autorisez les fenêtres contextuelles pour imprimer | — |  |
| 407 | `invoices.purpose` | Purpose | Objet | — |  |
| 408 | `invoices.purposeRequired` | Each line needs a purpose | Chaque ligne doit avoir un objet | — |  |
| 409 | `invoices.removeLine` | Remove line | Retirer la ligne | — |  |
| 410 | `invoices.saveSettings` | Save invoice settings | Enregistrer les paramètres de facturation | — |  |
| 411 | `invoices.sections` | Invoice sections | Sections de la facture | — |  |
| 412 | `invoices.settingsHint` | Configure logo, background, and sections. License and tax numbers are under Clinics → branch → Settings. | Configurez le logo, l’arrière-plan et les sections. Les numéros de licence et d’identification fiscale se trouvent sous Cliniques → site → Paramètres. | — |  |
| 413 | `invoices.settingsSaved` | Invoice settings saved | Paramètres de facturation enregistrés | — |  |
| 414 | `invoices.settingsTitle` | Clinic invoicing | Facturation de la clinique | — |  |
| 415 | `invoices.title` | Invoices | Factures | — |  |
| 416 | `invoices.total` | Total | Total | — |  |
| 417 | `invoices.vatPercentSetting` | VAT % on invoices | TVA (%) sur les factures | — |  |
| 418 | `invoices.view` | View | Afficher | — |  |
| 419 | `kiorly.listings.blocker.billing` | Subscription limits marketplace | L'abonnement limite la place de marché | — |  |
| 420 | `kiorlyCom.col.invoice` | Invoice | Facture | — |  |
| 421 | `kiorlyCom.modes.AUTO_CHARGE_SAVED_METHOD` | Charged to saved method | Débité sur le moyen enregistré | — |  |
| 422 | `kiorlyCom.modes.INVOICE_AND_COLLECT` | Invoice | Facture | — |  |
| 423 | `kiorlyCom.params.invoiceDueDays` | Invoice due after | Facture exigible après | — |  |
| 424 | `kiorlyCom.params.savedMethodChargeAllowed` | Charge a saved payment method | Débiter un moyen de paiement enregistré | — |  |
| 425 | `kiorlyCom.statement` | Statement PDF | Relevé en PDF | — |  |
| 426 | `kiorlyCom.status.INVOICE_OPEN` | Invoice open | Facture ouverte | — |  |
| 427 | `kiorlyCom.stmt.cards.dedCommission` | Deduction: commission | Retenue : commission | — |  |
| 428 | `kiorlyCom.stmt.cards.dedFees` | Deduction: fees | Retenue : frais | — |  |
| 429 | `kiorlyCom.stmt.cards.dedRefunds` | Deduction: refunds | Retenue : remboursements | — |  |
| 430 | `kiorlyCom.tabs.settlement` | Settlement statement | Relevé de règlement | — |  |
| 431 | `kiorlyTab.booking.deposit` | Deposit | Acompte | — |  |
| 432 | `kiorlyTab.booking.noDeposit` | None | Aucun | — |  |
| 433 | `kiorlyTab.bookingLink.commissionFree` | No Kiorly marketplace commission on bookings made through this link. | Aucune commission de la place de marché Kiorly sur les réservations effectuées via ce lien. | — |  |
| 434 | `kiorlyTab.performance.commission` | Kiorly marketplace commission | Commission de la place de marché Kiorly | — |  |
| 435 | `kiorlyTab.performance.commissionSplit` | {{confirmed}} confirmed · {{pending}} pending | {{confirmed}} confirmées · {{pending}} en attente | — |  |
| 436 | `kiorlyTab.performance.creditOffset` | Offset against subscription | Déduit de l'abonnement | — |  |
| 437 | `kiorlyTab.policy.depositRefundMinHours` | Deposit refunded if cancelled at least (hours before) | Acompte remboursé en cas d'annulation au moins (heures avant) | — |  |
| 438 | `marketing.calcFee` | Fee / patient | Frais / patient | — |  |
| 439 | `marketing.ctaPricing` | See pricing | Voir les tarifs | — |  |
| 440 | `marketing.pricingBody` | Live prices from the Kiorly catalog for your market — never hardcoded. | Tarifs en direct du catalogue Kiorly pour votre marché — jamais écrits en dur. | — |  |
| 441 | `marketing.pricingTitle` | Pricing | Tarifs | — |  |
| 442 | `migrationHub.scopeOptions.BILLING` | Billing / balances | Facturation / soldes | — |  |
| 443 | `nav.kiorlyCommissions` | Kiorly commissions | Commissions Kiorly | — |  |
| 444 | `noShowRisk.factor.DEPOSIT_FLAG` | deposit required for this patient | acompte exigé pour ce patient | — |  |
| 445 | `noShowRisk.suggestDeposit` | Consider asking for a deposit to hold this slot. | Pensez à demander un acompte pour réserver ce créneau. | — |  |
| 446 | `nurse.dispatch.payLine` | {{visits}} visits, {{hours}} shift hours: {{total}} | {{visits}} visite(s), {{hours}} heure(s) de garde : {{total}} | — |  |
| 447 | `nurse.dispatch.payPerHour` | Pay per shift hour | Rémunération par heure de garde | — |  |
| 448 | `nurse.dispatch.payPerVisit` | Pay per visit | Rémunération par visite | — |  |
| 449 | `nurse.dispatch.payStatement` | Pay statement (last 30 days) | Relevé de rémunération (30 derniers jours) | — |  |
| 450 | `nurse.errors.FIRST_HOME_VISIT_REQUIRES_VERIFIED_PHONE_OR_DEPOSIT` | A first home visit needs a verified phone number or a deposit. | Une première visite à domicile nécessite un numéro de téléphone vérifié ou un acompte. | — |  |
| 451 | `nurse.onboarding.steps.prices.help` | Every service needs a price above zero. | Chaque service doit avoir un prix supérieur à zéro. | — |  |
| 452 | `nurse.onboarding.steps.prices.title` | Set your prices | Définir vos tarifs | — |  |
| 453 | `nurse.operations.metrics.shiftPay` | Shift pay | Rémunération des gardes | — |  |
| 454 | `nurse.operations.metrics.visitPay` | Visit pay | Rémunération des visites | — |  |
| 455 | `nurse.services.price` | Visit price | Prix de la visite | — |  |
| 456 | `onboarding.application.gate.PAYMENT_ACCEPTANCE` | Taking payments | Encaissement des paiements | — |  |
| 457 | `onboarding.application.gate.SOFTWARE_SUBSCRIPTION` | Software subscription | Abonnement au logiciel | — |  |
| 458 | `onboarding.checklist.nurse_prices` | Set your prices | Définir vos tarifs | — |  |
| 459 | `onboarding.why.nurse_prices` | Every service needs a price above zero. | Chaque service doit avoir un tarif supérieur à zéro. | — |  |
| 460 | `operatingSettings.fields.refundSecondApproverAlways` | Every refund needs a second person | Chaque remboursement exige une seconde personne | — |  |
| 461 | `operatingSettings.fields.suggestionsBalanceWeeklyWorkload` | Suggestions balance the week's work | Les suggestions équilibrent la charge de la semaine | — |  |
| 462 | `operatingSettings.help.refundSecondApproverAlways` | Applies to small refunds and to people who can approve refunds. | S'applique aux petits remboursements et aux personnes autorisées à approuver des remboursements. | — |  |
| 463 | `operatingSettings.help.suggestionsBalanceWeeklyWorkload` | Ranks clinicians with fewer visits in the past week higher. | Classe plus haut les soignants ayant effectué moins de visites la semaine passée. | — |  |
| 464 | `operations.balanceDue` | Balance ({{currency}}) | Solde ({{currency}}) | — |  |
| 465 | `operations.confirmCompleteBodyNoFees` | Clinic staff must record the full fee and payments before discharge. | Le personnel de la clinique doit enregistrer les honoraires complets et les paiements avant la sortie du patient. | — |  |
| 466 | `operations.downPayment` | Down payment ({{currency}}) | Acompte ({{currency}}) | — |  |
| 467 | `operations.downPaymentShort` | Down payment | Acompte | — |  |
| 468 | `operations.feesAddedLater` | Fees can be added later by clinic staff. You can book the procedure now without payment amounts. | Les honoraires peuvent être ajoutés plus tard par le personnel de la clinique. Vous pouvez réserver l'intervention dès maintenant sans montants de paiement. | — |  |
| 469 | `operations.paymentCurrency` | Payment currency | Devise de paiement | — |  |
| 470 | `operations.paymentCurrencyHint` | Defaults to the clinic currency ({{currency}}). Choose another if the patient paid in a different currency. | Par défaut, la devise de la clinique ({{currency}}). Choisissez-en une autre si le patient a payé dans une devise différente. | — |  |
| 471 | `operations.procedureFee` | Procedure fee | Honoraires de l'intervention | — |  |
| 472 | `operations.sectionPayment` | Cost &amp; payment | Coût et paiement | — |  |
| 473 | `patientMoney.applyDeposit` | Apply to visit | Appliquer à la consultation | — |  |
| 474 | `patientMoney.confirmRefund` | Confirm refund | Confirmer le remboursement | — |  |
| 475 | `patientMoney.depositStatus.APPLIED` | Applied | Appliqué | — |  |
| 476 | `patientMoney.depositStatus.CANCELLED` | Link cancelled | Lien annulé | — |  |
| 477 | `patientMoney.depositStatus.EXPIRED` | Link expired | Lien expiré | — |  |
| 478 | `patientMoney.depositStatus.FORFEITED` | Kept (no-show) | Conservé (absence au rendez-vous) | — |  |
| 479 | `patientMoney.depositStatus.HELD` | Held | Détenu | — |  |
| 480 | `patientMoney.depositStatus.PENDING` | Awaiting payment | En attente de paiement | — |  |
| 481 | `patientMoney.depositStatus.RELEASED` | Returned | Restitué | — |  |
| 482 | `patientMoney.deposits` | Deposits | Acomptes | — |  |
| 483 | `patientMoney.depositsHeld` | Deposits held | Acomptes détenus | — |  |
| 484 | `patientMoney.method.KIORLY_PAY` | Kiorly Pay | Kiorly Pay | — |  |
| 485 | `patientMoney.noDeposits` | No deposits. | Aucun acompte. | — |  |
| 486 | `patientMoney.price` | Price paid | Prix payé | — |  |
| 487 | `patientMoney.refund` | Refund | Remboursement | — |  |
| 488 | `patientMoney.refundExplainer` | The refund reverses the revenue and records the money leaving the drawer. A credit note is issued automatically. | Le remboursement annule le produit et enregistre la sortie d’argent de la caisse. Un avoir est émis automatiquement. | — |  |
| 489 | `patientMoney.refundHistory` | Refund history | Historique des remboursements | — |  |
| 490 | `patientMoney.refundMethod` | Refund paid by | Remboursement payé par | — |  |
| 491 | `patientMoney.refundPendingApproval` | This refund is above the approval limit. An owner, admin or finance officer must approve it before money leaves the drawer. | Ce remboursement dépasse la limite d’approbation. Un propriétaire, un administrateur ou un responsable financier doit l’approuver avant toute sortie d’argent de la caisse. | — |  |
| 492 | `patientMoney.refundStatus.COMPLETED` | Refunded | Remboursé | — |  |
| 493 | `patientMoney.refundStatus.PENDING_APPROVAL` | Waiting for approval | En attente d’approbation | — |  |
| 494 | `patientMoney.refundStatus.REJECTED` | Rejected | Rejeté | — |  |
| 495 | `patientMoney.refundTitle` | Refund patient | Rembourser le patient | — |  |
| 496 | `patientMoney.refunds` | Refunds | Remboursements | — |  |
| 497 | `patients.outstandingBalance` | Outstanding balance | Solde impayé | — |  |
| 498 | `patients.tabInvoices` | Invoices | Factures | — |  |
| 499 | `patients.timeline.invoice` | Invoices | Factures | — |  |
| 500 | `payment.kiorlyPay` | Kiorly Pay | Kiorly Pay | — |  |
| 501 | `paywall.goToBilling` | Plan &amp; billing | Formule et facturation | — |  |
| 502 | `physio.auth.continueSelfPay` | Continue as self-pay | Continuer en paiement par le patient | — |  |
| 503 | `platform.audit.entity.credit` | Credits | Crédits | — |  |
| 504 | `platform.audit.entity.kiorly_invoice` | Kiorly invoices | Factures Kiorly | — |  |
| 505 | `platform.audit.entity.payment` | Kiorly payments | Paiements Kiorly | — |  |
| 506 | `platform.audit.entity.plan_price` | Plan prices | Tarifs des formules | — |  |
| 507 | `platform.audit.entity.settlement` | Monthly settlement | Règlement mensuel | — |  |
| 508 | `platform.audit.entity.subscription` | Subscription &amp; dunning | Abonnement et relances | — |  |
| 509 | `platform.billingAnnual` | Annual | Annuel | — |  |
| 510 | `platform.billingMonthly` | Monthly | Mensuel | — |  |
| 511 | `platform.commercial.commissionCap` | Monthly commission cap | Plafond mensuel de commission | — |  |
| 512 | `platform.commercial.commissionPolicy` | Trial commission policy | Politique de commission pendant l’essai | — |  |
| 513 | `platform.commercial.minInvoice` | Minimum invoice | Facture minimale | — |  |
| 514 | `platform.commercial.policyCharge` | Charge full commission | Prélever la commission complète | — |  |
| 515 | `platform.defaultVisitFee` | Default visit fee | Tarif de consultation par défaut | — |  |
| 516 | `platform.grantCredits` | Grant credits | Accorder des crédits | — |  |
| 517 | `platform.kiorly.colFee` | Fee | Frais | — |  |
| 518 | `platform.kiorly.feeType` | Fee type | Type de frais | — |  |
| 519 | `platform.orgDefaultTax` | Tax registration (optional) | Immatriculation fiscale (facultatif) | — |  |
| 520 | `platform.orgDefaultTaxPh` | N/A | N/A | — |  |
| 521 | `platform.orgVatHint` | Medical services VAT from your market pack unless overridden. Saving updates all clinics for tax invoices. | TVA sur les services médicaux issue du pack de votre marché, sauf modification. L’enregistrement met à jour toutes les cliniques pour les factures fiscales. | — |  |
| 522 | `platform.orgVisitFeeHint` | From your country market pack unless overridden. Used when a clinic does not set its own visit fee. | Issu du pack du marché de votre pays, sauf modification. Utilisé lorsqu’une clinique ne définit pas son propre tarif de consultation. | — |  |
| 523 | `platform.paymentChannelAccount` | Account number | Numéro de compte | — |  |
| 524 | `platform.paymentChannelAdd` | Add payment channel | Ajouter un canal de paiement | — |  |
| 525 | `platform.paymentChannelAddAction` | Add channel | Ajouter le canal | — |  |
| 526 | `platform.paymentChannelContactHint` | Provide at least an account number or a mobile number. | Indiquez au moins un numéro de compte ou un numéro de mobile. | — |  |
| 527 | `platform.paymentChannelContactRequired` | Enter an account number and/or a mobile number | Saisissez un numéro de compte et/ou un numéro de mobile | — |  |
| 528 | `platform.paymentChannelCreated` | Payment channel added | Canal de paiement ajouté | — |  |
| 529 | `platform.paymentChannelFiscalCode` | Receipt code | Code du reçu | — |  |
| 530 | `platform.paymentChannelKey` | Channel ID | Identifiant du canal | — |  |
| 531 | `platform.paymentChannelMobile` | Mobile number | Numéro de mobile | — |  |
| 532 | `platform.paymentChannelName` | Name | Nom | — |  |
| 533 | `platform.paymentChannelNameRequired` | Enter a payment channel name | Saisissez un nom de canal de paiement | — |  |
| 534 | `platform.paymentChannelReferencePattern` | Transaction reference format (regex) | Format de référence de transaction (regex) | — |  |
| 535 | `platform.paymentChannelReferenceRequired` | Enter a reference format (regex) | Saisissez un format de référence (regex) | — |  |
| 536 | `platform.paymentChannelRemoved` | Payment channel removed | Canal de paiement supprimé | — |  |
| 537 | `platform.paymentChannelsEmpty` | No custom channels yet. | Aucun canal personnalisé pour le moment. | — |  |
| 538 | `platform.paymentChannelsHint` | Custom transfer options for front desk and billing. Market defaults (InstaPay, Fawry) still apply when enabled. | Options de virement personnalisées pour l’accueil et la facturation. Les valeurs par défaut du marché (InstaPay, Fawry) s’appliquent toujours lorsqu’elles sont activées. | — |  |
| 539 | `platform.paymentChannelsTitle` | Payment channels | Canaux de paiement | — |  |
| 540 | `platform.plans.addPrice` | Add price | Ajouter un tarif | — |  |
| 541 | `platform.plans.newPriceVersion` | New price version | Nouvelle version du tarif | — |  |
| 542 | `platform.plans.priceSaved` | Price version saved | Version du tarif enregistrée | — |  |
| 543 | `platform.plans.publishPrice` | Publish price version | Publier la version du tarif | — |  |
| 544 | `platform.priceLockUntil` | Price lock until | Prix garanti jusqu’au | — |  |
| 545 | `platform.tenantTab.invoices` | Invoices | Factures | — |  |
| 546 | `platform.tenantTab.subscription` | Subscription | Abonnement | — |  |
| 547 | `rep.commission` | My commission | Ma commission | — |  |
| 548 | `rep.commissionLine` | {{commission}} {{currency}} ({{percent}}%) on {{eligible}} of {{total}} paid invoices from clinics retained {{days}}+ days | {{commission}} {{currency}} ({{percent}} %) sur {{eligible}} des {{total}} factures payées de cliniques fidélisées depuis {{days}} jours et plus | — |  |
| 549 | `rep.noCommission` | No paid invoices from your clinics this month. | Aucune facture payée de vos cliniques ce mois-ci. | — |  |
| 550 | `rep.roiFee` | Fee per visit | Honoraires par consultation | — |  |
| 551 | `reports.exportPayments` | Payments export | Export des paiements | — |  |
| 552 | `reports.exportPaymentsHint` | Date, patient, service, amount, method, reference — for your accountant. | Date, patient, service, montant, mode de paiement, référence, pour votre comptable. | — |  |
| 553 | `reports.kiorlyCommission` | Commission | Commission | — |  |
| 554 | `reports.kiorlyCommissionHelp` | Commission owed for Kiorly marketplace bookings in the selected month. | Commission due pour les réservations de la place de marché Kiorly sur le mois sélectionné. | — |  |
| 555 | `reports.kiorlyMatchesStatement` | Matches monthly statement (CR-11) | Correspond au relevé mensuel (CR-11) | — |  |
| 556 | `reports.kiorlyStatementPending` | Statement reconcile pending (no confirmed commission yet) | Rapprochement du relevé en attente (aucune commission confirmée pour le moment) | — |  |
| 557 | `retention.types.INVOICE` | Invoices | Factures | — |  |
| 558 | `revenue.categories.APPOINTMENT_FEE` | Appointment fee | Frais de rendez-vous | — |  |
| 559 | `revenue.categories.OPERATION_DOWN_PAYMENT` | Operation down payment | Acompte d'intervention | — |  |
| 560 | `revenue.categories.OPERATION_PAYMENT` | Operation payment | Paiement d'intervention | — |  |
| 561 | `revenue.categories.VISIT_FEE` | Visit fee | Honoraires de consultation | — |  |
| 562 | `revenue.errorPaymentExceedsBalance` | Payment exceeds the operation balance due. | Le paiement dépasse le solde dû de l'intervention. | — |  |
| 563 | `revenue.operationBalanceHint` | Remaining balance: {{amount}} | Solde restant : {{amount}} | — |  |
| 564 | `revenue.operationPaymentHint` | Payment updates the operation balance. Revenue is posted when the operation is marked complete. | Le paiement met à jour le solde de l'intervention. Le revenu est comptabilisé lorsque l'intervention est marquée comme terminée. | — |  |
| 565 | `revenue.outstandingBalances` | Outstanding balances | Soldes impayés | — |  |
| 566 | `revenue.outstandingBalancesHint` | Receivable visit fees and other balances owed — collect from the visit or front desk; excluded from posted revenue above. | Honoraires de consultation à recevoir et autres soldes dus : à encaisser lors de la consultation ou à l'accueil ; exclus des revenus comptabilisés ci-dessus. | — |  |
| 567 | `revenue.tax` | Tax | Taxe | — |  |
| 568 | `revenue.vatPercent` | VAT % | TVA % | — |  |
| 569 | `scheduling.depositAmount` | Deposit amount | Montant de l'acompte | — |  |
| 570 | `scheduling.feeAmount` | Fee | Tarif | — |  |
| 571 | `scheduling.overrideFee` | Override fee | Tarif dérogatoire | — |  |
| 572 | `splitPayment.addPart` | Add method | Ajouter un mode de paiement | — |  |
| 573 | `splitPayment.amount` | Amount | Montant | — |  |
| 574 | `splitPayment.balance` | Balance due | Montant à payer | — |  |
| 575 | `splitPayment.channel` | Channel | Canal | — |  |
| 576 | `splitPayment.description` | Service description | Description du service | — |  |
| 577 | `splitPayment.descriptionRequired` | Describe the service being paid for | Décrivez le service payé | — |  |
| 578 | `splitPayment.method` | Method | Mode de paiement | — |  |
| 579 | `splitPayment.methods.CARD` | Card | Carte | — |  |
| 580 | `splitPayment.methods.CASH` | Cash | Espèces | — |  |
| 581 | `splitPayment.methods.OTHER` | Other | Autre | — |  |
| 582 | `splitPayment.methods.TRANSFER` | Bank transfer | Virement bancaire | — |  |
| 583 | `splitPayment.methods.WALLET` | Wallet | Portefeuille | — |  |
| 584 | `splitPayment.needParts` | Add at least one payment amount | Ajoutez au moins un montant de paiement | — |  |
| 585 | `splitPayment.open` | Split payment | Paiement fractionné | — |  |
| 586 | `splitPayment.overBalance` | The parts add up to more than the balance | Le total des parts dépasse le solde | — |  |
| 587 | `splitPayment.recorded` | Split payment recorded | Paiement fractionné enregistré | — |  |
| 588 | `splitPayment.reference` | Reference | Référence | — |  |
| 589 | `splitPayment.remaining` | Remaining | Reste | — |  |
| 590 | `splitPayment.removePart` | Remove part | Retirer cette part | — |  |
| 591 | `splitPayment.submit` | Record split payment | Enregistrer le paiement fractionné | — |  |
| 592 | `splitPayment.title` | Split payment | Paiement fractionné | — |  |
| 593 | `splitPayment.total` | Total | Total | — |  |
| 594 | `telehealth.errors.PAYMENT_REQUIRED` | Prepayment is required to join. | Un paiement préalable est requis pour participer. | — |  |
| 595 | `telehealth.public.paymentRequired` | Please complete the prepayment to join. The doctor can already open the room. | Veuillez effectuer le paiement préalable pour participer. Le médecin peut déjà ouvrir la salle. | — |  |
| 596 | `telehealth.settings.price` | Price | Prix | — |  |
| 597 | `trial.banner.manageBilling` | Billing &amp; plan | Facturation et formule | — |  |

### A4. Legal — 46 keys (French rows)

Reviewer discipline: counsel + native French reader.

| # | Source key | English text (source) | Machine text (French) | Also matches | Reviewer |
| ---: | --- | --- | --- | --- | --- |
| 1 | `admin.licenseNumber` | License number | Numéro de licence | — |  |
| 2 | `bgPartners.legalName` | Legal name | Raison sociale | — |  |
| 3 | `clinics.licenseNumber` | License | Licence | — |  |
| 4 | `enterpriseOrg.nodeTypes.LEGAL_ENTITY` | Legal entity | Entité juridique | — |  |
| 5 | `forms.legalReviewRef` | Legal review reference | Référence de la revue juridique | — |  |
| 6 | `legal.banner.accept` | Accept all | Tout accepter | — |  |
| 7 | `legal.banner.documents` | Documents | Documents | — |  |
| 8 | `legal.banner.prompt` | Updated legal terms require your acceptance before paid features. | Les conditions juridiques mises à jour doivent être acceptées avant d'utiliser les fonctionnalités payantes. | — |  |
| 9 | `legal.documentTitle` | Legal document | Document juridique | — |  |
| 10 | `legal.errors.load` | Could not load legal documents. | Impossible de charger les documents juridiques. | — |  |
| 11 | `legal.version` | Version {{version}} | Version {{version}} | — |  |
| 12 | `licenceWarning.expired` | Your licence {{code}} (…{{last4}}) expired on {{date}}. | Votre licence {{code}} (…{{last4}}) a expiré le {{date}}. | — |  |
| 13 | `licenceWarning.note` | You can still sign. Renew the licence and update your profile. | Vous pouvez toujours signer. Renouvelez la licence et mettez à jour votre profil. | — |  |
| 14 | `licenceWarning.soon_one` | Your licence {{code}} (…{{last4}}) expires on {{date}}, in {{count}} day. | Votre licence {{code}} (…{{last4}}) expire le {{date}}, dans {{count}} jour. | — |  |
| 15 | `licenceWarning.soon_other` | Your licence {{code}} (…{{last4}}) expires on {{date}}, in {{count}} days. | Votre licence {{code}} (…{{last4}}) expire le {{date}}, dans {{count}} jours. | — |  |
| 16 | `nurse.wc.assess.licencePending` | licence pending | licence en attente | — |  |
| 17 | `physio.outcomes.licencePending` | licence pending | licence en attente | — |  |
| 18 | `platform.legal.approvalRef` | Approval reference | Référence d’approbation | — |  |
| 19 | `platform.legal.approved` | Recorded approval satisfies the launch gate. | L’approbation enregistrée satisfait à la condition de lancement. | — |  |
| 20 | `platform.legal.column` | Transfer approval | Approbation du transfert | — |  |
| 21 | `platform.legal.destination` | Destination | Destination | — |  |
| 22 | `platform.legal.expiresAt` | Expires | Expire le | — |  |
| 23 | `platform.legal.expiresIn` | Expires in {{days}} days. | Expire dans {{days}} jours. | — |  |
| 24 | `platform.legal.expiresSoon` | {{days}}d to expiry | {{days}} j avant l’expiration | — |  |
| 25 | `platform.legal.issuedAt` | Issued | Émise le | — |  |
| 26 | `platform.legal.missing` | Approval reference or active pilot exception required before live PHI. | Une référence d’approbation ou une exception pilote active est requise avant toute PHI réelle. | — |  |
| 27 | `platform.legal.missingShort` | Missing approval | Approbation manquante | — |  |
| 28 | `platform.legal.notRequired` | This market has no cross-border launch gate. | Ce marché n’a pas de condition de lancement transfrontalière. | — |  |
| 29 | `platform.legal.open` | Legal | Juridique | — |  |
| 30 | `platform.legal.pilotActive` | Legal pilot exception (closed pilot only) | Exception juridique pilote (pilote fermé uniquement) | — |  |
| 31 | `platform.legal.pilotOnly` | Pilot exception | Exception pilote | — |  |
| 32 | `platform.legal.pilotRef` | Legal sign-off reference | Référence de validation juridique | — |  |
| 33 | `platform.legal.saved` | Legal config saved | Configuration juridique enregistrée | — |  |
| 34 | `platform.legal.subProcessors` | Approved sub-processors | Sous-traitants approuvés | — |  |
| 35 | `platform.legal.title` | Cross-border legal config | Configuration juridique transfrontalière | — |  |
| 36 | `platform.orgDefaultLicense` | Facility license (optional) | Licence de l’établissement (facultatif) | — |  |
| 37 | `platformDrugs.sourceLicense` | Source licence / terms | Licence / conditions de la source | — |  |
| 38 | `retention.reasons.LEGAL_HOLD` | Kept: legal hold | Conservé : blocage juridique | — |  |
| 39 | `signup.legalAgree` | I agree to the {{doc}} | J'accepte le document suivant : {{doc}} | — |  |
| 40 | `signup.legalIntro` | Legal agreements (required) | Accords juridiques (obligatoires) | — |  |
| 41 | `signup.legalView` | Read | Lire | — |  |
| 42 | `verification.checklistItem.moh_licence` | Ministry of Health licence is valid for this profession | La licence du ministère de la Santé est valide pour cette profession | — |  |
| 43 | `verification.docKind.CLINIC_LICENCE` | Clinic licence | Licence de la clinique | — |  |
| 44 | `verification.docKind.MOH_LICENCE` | Ministry of Health licence | Licence du ministère de la Santé | — |  |
| 45 | `verification.licenceExpiry` | Licence expiry date | Date d'expiration de la licence | — |  |
| 46 | `verification.reverify.LICENCE_EXPIRED` | A licence expired. Upload the renewed licence and re-submit. | Une licence a expiré. Téléversez la licence renouvelée et soumettez à nouveau. | — |  |

## 6. Part B — WhatsApp and outbound template vendor-approval queue

These rows are **not** Clinic catalogue keys. Clinic web `fr.json` / `es.json` carry no outbound template bodies; the source copy lives in the shared platform comms templates and is snapshotted here for the Clinic product prefix `clinic.*` (20 templates × 2 fields = 40 rows per locale). `Source key` is `<templateKey>.<field>`; `templateKey` is the key in `COMMS_TEMPLATES` for product `kiorly-clinic`.

State copied from the snapshot source: every `text` field carries `vendorStatus: VENDOR_APPROVAL_PENDING` — Meta/WhatsApp vendor approval is a human step and nothing is submitted by this pack; `subject` fields are EMAIL/PUSH only and carry no vendor status. Clinical-, consent- and financial-domain templates are `NEEDS_NATIVE_REVIEW`; messaging-domain templates are `MACHINE_DRAFT`. Machine text is copied verbatim; no vendor or native approval is recorded here.

Clinic-side hold (CODE-READ of this repository at the recorded revision): `apps/api/src/messaging/email-templates.ts` is `en`/`ar` only; Prisma `MessageTemplate` has `bodyEn`/`bodyAr` only; registration invite wording is `ar`/`en` only (`invite-templates.ts` `pickLocale`: fr/es recipients get the approved English source); the comms-hub mapping passes `ar`/`en`; `Docs/COMMS_HUB_CLINIC.md` lists "Template copy as a hub seed file (`clinic.*`)" as not done yet. Until reviewed and vendor-approved copy exists, outbound fr/es delivery stays on the approved source and the messaging switches stay OFF.

### B1. Clinical-domain templates — 4 templates, 8 rows

| # | Source key | English text (source) | Machine text (French) | Source review status | Vendor approval | Reviewer |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | `clinic.prescription_update.text` | There is an update about your prescription with {org}. Open the app for details. | Une mise à jour concerne votre ordonnance chez {org}. Ouvrez l'application pour plus de détails. | `NEEDS_NATIVE_REVIEW` | `VENDOR_APPROVAL_PENDING` |  |
| 2 | `clinic.prescription_update.subject` | Prescription update | Mise à jour de l'ordonnance | `NEEDS_NATIVE_REVIEW` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 3 | `clinic.recall_reminder.text` | It is time for your check-up at {org}. Book in the app. | Il est temps de planifier votre bilan chez {org}. Prenez rendez-vous dans l'application. | `NEEDS_NATIVE_REVIEW` | `VENDOR_APPROVAL_PENDING` |  |
| 4 | `clinic.recall_reminder.subject` | Time for a check-up | Il est temps de prendre rendez-vous | `NEEDS_NATIVE_REVIEW` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 5 | `clinic.result_ready.text` | A result from {org} is ready. Open the app to view it securely. | Un résultat de {org} est disponible. Ouvrez l'application pour le consulter en toute sécurité. | `NEEDS_NATIVE_REVIEW` | `VENDOR_APPROVAL_PENDING` |  |
| 6 | `clinic.result_ready.subject` | Your result is ready | Votre résultat est disponible | `NEEDS_NATIVE_REVIEW` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 7 | `clinic.safety_alert.text` | Urgent: {org} needs your attention now. Open the dashboard. | Urgent : {org} requiert votre attention immédiate. Ouvrez le tableau de bord. | `NEEDS_NATIVE_REVIEW` | `VENDOR_APPROVAL_PENDING` |  |
| 8 | `clinic.safety_alert.subject` | Urgent alert | Alerte urgente | `NEEDS_NATIVE_REVIEW` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |

### B2. Consent-domain templates — 1 template, 2 rows

| # | Source key | English text (source) | Machine text (French) | Source review status | Vendor approval | Reviewer |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | `clinic.family_update.text` | An update from {org} about a family member{date? on {date}}{time? at {time}}. Open the app for details. | Mise à jour de {org} concernant un proche{date? le {date}}{time? à {time}}. Ouvrez l'application pour plus de détails. | `NEEDS_NATIVE_REVIEW` | `VENDOR_APPROVAL_PENDING` |  |
| 2 | `clinic.family_update.subject` | Family update | Information concernant un proche | `NEEDS_NATIVE_REVIEW` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |

### B3. Financial-domain templates — 2 templates, 4 rows

| # | Source key | English text (source) | Machine text (French) | Source review status | Vendor approval | Reviewer |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | `clinic.payment_reminder.text` | Reminder from {org}: a payment{money? of {money}} is due{date? on {date}}. | Rappel de {org} : un paiement{money? de {money}} arrive à échéance{date? le {date}}. | `NEEDS_NATIVE_REVIEW` | `VENDOR_APPROVAL_PENDING` |  |
| 2 | `clinic.payment_reminder.subject` | Payment reminder | Rappel de paiement | `NEEDS_NATIVE_REVIEW` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 3 | `clinic.receipt.text` | Receipt from {org}: {money}{date? on {date}}. Thank you. | Reçu de {org} : {money}{date? en date du {date}}. Merci. | `NEEDS_NATIVE_REVIEW` | `VENDOR_APPROVAL_PENDING` |  |
| 4 | `clinic.receipt.subject` | Your receipt | Votre reçu | `NEEDS_NATIVE_REVIEW` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |

### B4. Messaging-domain templates — 13 templates, 26 rows

| # | Source key | English text (source) | Machine text (French) | Source review status | Vendor approval | Reviewer |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | `clinic.account_security.text` | A security change was made to your account{at? on {at}}. If this was not you, contact support. | Une modification de sécurité a été effectuée sur votre compte{at? le {at}}. Si ce n'était pas vous, contactez l'assistance. | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 2 | `clinic.account_security.subject` | Account security notice | Alerte de sécurité du compte | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 3 | `clinic.appointment_change.text` | Your appointment at {org} has changed{date? to {date}}{time? at {time}}. Open the app for details. | Votre rendez-vous chez {org} a été modifié{date? pour le {date}}{time? à {time}}. Ouvrez l'application pour plus de détails. | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 4 | `clinic.appointment_change.subject` | Appointment changed | Rendez-vous modifié | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 5 | `clinic.appointment_confirmation.text` | Your appointment at {org}{clinician? with {clinician}} is confirmed for {date} at {time}. | Votre rendez-vous chez {org}{clinician? avec {clinician}} est confirmé le {date} à {time}. | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 6 | `clinic.appointment_confirmation.subject` | Appointment confirmed | Rendez-vous confirmé | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 7 | `clinic.appointment_reminder.text` | Reminder: your appointment at {org}{clinician? with {clinician}} is on {date} at {time}. | Rappel : votre rendez-vous chez {org}{clinician? avec {clinician}} a lieu le {date} à {time}. | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 8 | `clinic.appointment_reminder.subject` | Appointment reminder | Rappel de rendez-vous | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 9 | `clinic.fi_briefing_daily.text` | Your daily business briefing for {org} is ready{date? ({date})}.{link? Open it here: {link}}{nolink? Open the dashboard to read it.} | Votre synthèse d'activité quotidienne pour {org} est prête{date? ({date})}.{link? Ouvrez-la ici : {link}}{nolink? Ouvrez le tableau de bord pour la lire.} | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 10 | `clinic.fi_briefing_daily.subject` | Daily business briefing | Synthèse d'activité quotidienne | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 11 | `clinic.fi_briefing_weekly.text` | Your weekly business briefing for {org} is ready{date? ({date})}.{link? Open it here: {link}}{nolink? Open the dashboard to read it.} | Votre synthèse d'activité hebdomadaire pour {org} est prête{date? ({date})}.{link? Ouvrez-la ici : {link}}{nolink? Ouvrez le tableau de bord pour la lire.} | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 12 | `clinic.fi_briefing_weekly.subject` | Weekly business briefing | Synthèse d'activité hebdomadaire | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 13 | `clinic.order_update.text` | Your order with {org} has an update. Open the app for details. | Votre commande auprès de {org} a été mise à jour. Ouvrez l'application pour plus de détails. | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 14 | `clinic.order_update.subject` | Order update | Mise à jour de la commande | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 15 | `clinic.otp.text` | Your verification code is {code}. Do not share it with anyone. | Votre code de vérification est {code}. Ne le communiquez à personne. | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 16 | `clinic.otp.subject` | Your verification code | Votre code de vérification | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 17 | `clinic.report_delivery.text` | Your report for {org} is ready{date? ({date})}. | Votre rapport pour {org} est prêt{date? ({date})}. | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 18 | `clinic.report_delivery.subject` | Your report is ready | Votre rapport est prêt | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 19 | `clinic.review_invitation.text` | How was your visit to {org}?{link? Share your rating here: {link}}{nolink? Share your rating in the app.} | Comment s'est passé votre rendez-vous chez {org} ?{link? Donnez votre avis ici : {link}}{nolink? Donnez votre avis dans l'application.} | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 20 | `clinic.review_invitation.subject` | Rate your visit | Donnez votre avis | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 21 | `clinic.staff_alert.text` | {org}: you have {count} item(s) waiting. | {org} : éléments en attente : {count}. | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 22 | `clinic.staff_alert.subject` | Items waiting | Éléments en attente | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 23 | `clinic.supplier_order.text` | {org} sent you document {reference}{date? for delivery on {date}}.{link? View it here (read only, expires): {link}}{nolink? Please open your supplier portal or e-mail for the details.} | {org} vous a envoyé le document {reference}{date? pour une livraison le {date}}.{link? Consultez-le ici (lecture seule, lien temporaire) : {link}}{nolink? Veuillez ouvrir votre portail fournisseur ou vos e-mails pour plus de détails.} | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 24 | `clinic.supplier_order.subject` | New document {reference} | Nouveau document {reference} | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 25 | `clinic.waitlist_offer.text` | A time opened at {org} on {date} at {time}. Open the app to take it. | Un créneau s'est libéré chez {org} le {date} à {time}. Ouvrez l'application pour le réserver. | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 26 | `clinic.waitlist_offer.subject` | A time opened up | Un créneau est disponible | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |

## 7. Part C — Emergency keywords and guidance copy

Not Clinic catalogue keys. Read-only snapshot of the `@kiorly/platform` 0.86.0 emergency detection data at the pin in section 2.2: `EMERGENCY_TERMS_FR` by category, the English anchors of the module-level source list for the same category, and `EMERGENCY_GUIDANCE` copy. Source status for French: `NEEDS_HUMAN`, tier T3, approver `CMO and a native clinical reviewer`.

Emergency detection is a safety control, never a feature flag (ADR-025); the number `123` is data and is never translated. The keyword lists are machine-drafted software data, not clinically approved; every Reviewer cell is blank.

### C1. `CHEST_PAIN` — 14 French keywords

English anchors for this category: `chest pain`, `heart attack`, `crushing chest`.

| # | Source ref | English text (category anchors) | Machine text (French) | Reviewer |
| ---: | --- | --- | --- | --- |
| 1 | `EMERGENCY_TERMS_FR.CHEST_PAIN[0]` | chest pain; heart attack; crushing chest | douleur thoracique |  |
| 2 | `EMERGENCY_TERMS_FR.CHEST_PAIN[1]` | chest pain; heart attack; crushing chest | douleur dans la poitrine |  |
| 3 | `EMERGENCY_TERMS_FR.CHEST_PAIN[2]` | chest pain; heart attack; crushing chest | douleur à la poitrine |  |
| 4 | `EMERGENCY_TERMS_FR.CHEST_PAIN[3]` | chest pain; heart attack; crushing chest | douleur poitrine |  |
| 5 | `EMERGENCY_TERMS_FR.CHEST_PAIN[4]` | chest pain; heart attack; crushing chest | mal à la poitrine |  |
| 6 | `EMERGENCY_TERMS_FR.CHEST_PAIN[5]` | chest pain; heart attack; crushing chest | mal dans la poitrine |  |
| 7 | `EMERGENCY_TERMS_FR.CHEST_PAIN[6]` | chest pain; heart attack; crushing chest | oppression thoracique |  |
| 8 | `EMERGENCY_TERMS_FR.CHEST_PAIN[7]` | chest pain; heart attack; crushing chest | serrement dans la poitrine |  |
| 9 | `EMERGENCY_TERMS_FR.CHEST_PAIN[8]` | chest pain; heart attack; crushing chest | poitrine qui serre |  |
| 10 | `EMERGENCY_TERMS_FR.CHEST_PAIN[9]` | chest pain; heart attack; crushing chest | crise cardiaque |  |
| 11 | `EMERGENCY_TERMS_FR.CHEST_PAIN[10]` | chest pain; heart attack; crushing chest | infarctus |  |
| 12 | `EMERGENCY_TERMS_FR.CHEST_PAIN[11]` | chest pain; heart attack; crushing chest | arrêt cardiaque |  |
| 13 | `EMERGENCY_TERMS_FR.CHEST_PAIN[12]` | chest pain; heart attack; crushing chest | douleur au cœur |  |
| 14 | `EMERGENCY_TERMS_FR.CHEST_PAIN[13]` | chest pain; heart attack; crushing chest | douleur écrasante |  |

### C2. `BREATHING` — 18 French keywords

English anchors for this category: `cant breathe`, `can't breathe`, `cannot breathe`, `difficulty breathing`, `shortness of breath`, `choking`, `not breathing`, `stopped breathing`, `isnt breathing`, `trouble breathing`, `struggling to breathe`, `hard to breathe`.

| # | Source ref | English text (category anchors) | Machine text (French) | Reviewer |
| ---: | --- | --- | --- | --- |
| 1 | `EMERGENCY_TERMS_FR.BREATHING[0]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | ne peux pas respirer |  |
| 2 | `EMERGENCY_TERMS_FR.BREATHING[1]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | ne peut pas respirer |  |
| 3 | `EMERGENCY_TERMS_FR.BREATHING[2]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | peux plus respirer |  |
| 4 | `EMERGENCY_TERMS_FR.BREATHING[3]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | peut plus respirer |  |
| 5 | `EMERGENCY_TERMS_FR.BREATHING[4]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | ne respire plus |  |
| 6 | `EMERGENCY_TERMS_FR.BREATHING[5]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | ne respire pas |  |
| 7 | `EMERGENCY_TERMS_FR.BREATHING[6]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | difficulté à respirer |  |
| 8 | `EMERGENCY_TERMS_FR.BREATHING[7]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | difficultés respiratoires |  |
| 9 | `EMERGENCY_TERMS_FR.BREATHING[8]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | détresse respiratoire |  |
| 10 | `EMERGENCY_TERMS_FR.BREATHING[9]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | souffle court |  |
| 11 | `EMERGENCY_TERMS_FR.BREATHING[10]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | essoufflement |  |
| 12 | `EMERGENCY_TERMS_FR.BREATHING[11]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | manque d'air |  |
| 13 | `EMERGENCY_TERMS_FR.BREATHING[12]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | mal à respirer |  |
| 14 | `EMERGENCY_TERMS_FR.BREATHING[13]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | respire mal |  |
| 15 | `EMERGENCY_TERMS_FR.BREATHING[14]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | j'étouffe |  |
| 16 | `EMERGENCY_TERMS_FR.BREATHING[15]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | s'étouffe |  |
| 17 | `EMERGENCY_TERMS_FR.BREATHING[16]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | étouffement |  |
| 18 | `EMERGENCY_TERMS_FR.BREATHING[17]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | arrêt respiratoire |  |

### C3. `STROKE` — 11 French keywords

English anchors for this category: `stroke`, `face drooping`, `slurred speech`.

| # | Source ref | English text (category anchors) | Machine text (French) | Reviewer |
| ---: | --- | --- | --- | --- |
| 1 | `EMERGENCY_TERMS_FR.STROKE[0]` | stroke; face drooping; slurred speech | avc |  |
| 2 | `EMERGENCY_TERMS_FR.STROKE[1]` | stroke; face drooping; slurred speech | accident vasculaire cérébral |  |
| 3 | `EMERGENCY_TERMS_FR.STROKE[2]` | stroke; face drooping; slurred speech | visage qui tombe |  |
| 4 | `EMERGENCY_TERMS_FR.STROKE[3]` | stroke; face drooping; slurred speech | visage paralysé |  |
| 5 | `EMERGENCY_TERMS_FR.STROKE[4]` | stroke; face drooping; slurred speech | paralysie soudaine |  |
| 6 | `EMERGENCY_TERMS_FR.STROKE[5]` | stroke; face drooping; slurred speech | paralysie du visage |  |
| 7 | `EMERGENCY_TERMS_FR.STROKE[6]` | stroke; face drooping; slurred speech | bouche de travers |  |
| 8 | `EMERGENCY_TERMS_FR.STROKE[7]` | stroke; face drooping; slurred speech | parole confuse |  |
| 9 | `EMERGENCY_TERMS_FR.STROKE[8]` | stroke; face drooping; slurred speech | troubles de la parole |  |
| 10 | `EMERGENCY_TERMS_FR.STROKE[9]` | stroke; face drooping; slurred speech | difficulté à parler |  |
| 11 | `EMERGENCY_TERMS_FR.STROKE[10]` | stroke; face drooping; slurred speech | perte de la parole |  |

### C4. `CONSCIOUSNESS` — 11 French keywords

English anchors for this category: `unconscious`, `passed out`, `not responding`.

| # | Source ref | English text (category anchors) | Machine text (French) | Reviewer |
| ---: | --- | --- | --- | --- |
| 1 | `EMERGENCY_TERMS_FR.CONSCIOUSNESS[0]` | unconscious; passed out; not responding | perte de connaissance |  |
| 2 | `EMERGENCY_TERMS_FR.CONSCIOUSNESS[1]` | unconscious; passed out; not responding | perdu connaissance |  |
| 3 | `EMERGENCY_TERMS_FR.CONSCIOUSNESS[2]` | unconscious; passed out; not responding | sans connaissance |  |
| 4 | `EMERGENCY_TERMS_FR.CONSCIOUSNESS[3]` | unconscious; passed out; not responding | évanoui |  |
| 5 | `EMERGENCY_TERMS_FR.CONSCIOUSNESS[4]` | unconscious; passed out; not responding | évanouie |  |
| 6 | `EMERGENCY_TERMS_FR.CONSCIOUSNESS[5]` | unconscious; passed out; not responding | évanouissement |  |
| 7 | `EMERGENCY_TERMS_FR.CONSCIOUSNESS[6]` | unconscious; passed out; not responding | inconscient |  |
| 8 | `EMERGENCY_TERMS_FR.CONSCIOUSNESS[7]` | unconscious; passed out; not responding | inconsciente |  |
| 9 | `EMERGENCY_TERMS_FR.CONSCIOUSNESS[8]` | unconscious; passed out; not responding | ne répond pas |  |
| 10 | `EMERGENCY_TERMS_FR.CONSCIOUSNESS[9]` | unconscious; passed out; not responding | ne réagit pas |  |
| 11 | `EMERGENCY_TERMS_FR.CONSCIOUSNESS[10]` | unconscious; passed out; not responding | syncope |  |

### C5. `BLEEDING` — 11 French keywords

English anchors for this category: `severe bleeding`, `bleeding heavily`, `cant stop bleeding`.

| # | Source ref | English text (category anchors) | Machine text (French) | Reviewer |
| ---: | --- | --- | --- | --- |
| 1 | `EMERGENCY_TERMS_FR.BLEEDING[0]` | severe bleeding; bleeding heavily; cant stop bleeding | hémorragie |  |
| 2 | `EMERGENCY_TERMS_FR.BLEEDING[1]` | severe bleeding; bleeding heavily; cant stop bleeding | saignement abondant |  |
| 3 | `EMERGENCY_TERMS_FR.BLEEDING[2]` | severe bleeding; bleeding heavily; cant stop bleeding | saignement important |  |
| 4 | `EMERGENCY_TERMS_FR.BLEEDING[3]` | severe bleeding; bleeding heavily; cant stop bleeding | saignement sévère |  |
| 5 | `EMERGENCY_TERMS_FR.BLEEDING[4]` | severe bleeding; bleeding heavily; cant stop bleeding | saignement grave |  |
| 6 | `EMERGENCY_TERMS_FR.BLEEDING[5]` | severe bleeding; bleeding heavily; cant stop bleeding | saignement massif |  |
| 7 | `EMERGENCY_TERMS_FR.BLEEDING[6]` | severe bleeding; bleeding heavily; cant stop bleeding | saigne beaucoup |  |
| 8 | `EMERGENCY_TERMS_FR.BLEEDING[7]` | severe bleeding; bleeding heavily; cant stop bleeding | saigne abondamment |  |
| 9 | `EMERGENCY_TERMS_FR.BLEEDING[8]` | severe bleeding; bleeding heavily; cant stop bleeding | ne s'arrête pas de saigner |  |
| 10 | `EMERGENCY_TERMS_FR.BLEEDING[9]` | severe bleeding; bleeding heavily; cant stop bleeding | saignement qui ne s'arrête pas |  |
| 11 | `EMERGENCY_TERMS_FR.BLEEDING[10]` | severe bleeding; bleeding heavily; cant stop bleeding | perd beaucoup de sang |  |

### C6. `SEIZURE` — 4 French keywords

English anchors for this category: `seizure`, `convulsion`.

| # | Source ref | English text (category anchors) | Machine text (French) | Reviewer |
| ---: | --- | --- | --- | --- |
| 1 | `EMERGENCY_TERMS_FR.SEIZURE[0]` | seizure; convulsion | convulsion |  |
| 2 | `EMERGENCY_TERMS_FR.SEIZURE[1]` | seizure; convulsion | crise convulsive |  |
| 3 | `EMERGENCY_TERMS_FR.SEIZURE[2]` | seizure; convulsion | crise épileptique |  |
| 4 | `EMERGENCY_TERMS_FR.SEIZURE[3]` | seizure; convulsion | crise d'épilepsie |  |

### C7. `POISONING` — 8 French keywords

English anchors for this category: `overdose`, `poisoning`, `swallowed poison`.

| # | Source ref | English text (category anchors) | Machine text (French) | Reviewer |
| ---: | --- | --- | --- | --- |
| 1 | `EMERGENCY_TERMS_FR.POISONING[0]` | overdose; poisoning; swallowed poison | overdose |  |
| 2 | `EMERGENCY_TERMS_FR.POISONING[1]` | overdose; poisoning; swallowed poison | surdose |  |
| 3 | `EMERGENCY_TERMS_FR.POISONING[2]` | overdose; poisoning; swallowed poison | intoxication |  |
| 4 | `EMERGENCY_TERMS_FR.POISONING[3]` | overdose; poisoning; swallowed poison | intoxiqué |  |
| 5 | `EMERGENCY_TERMS_FR.POISONING[4]` | overdose; poisoning; swallowed poison | empoisonnement |  |
| 6 | `EMERGENCY_TERMS_FR.POISONING[5]` | overdose; poisoning; swallowed poison | empoisonné |  |
| 7 | `EMERGENCY_TERMS_FR.POISONING[6]` | overdose; poisoning; swallowed poison | avalé du poison |  |
| 8 | `EMERGENCY_TERMS_FR.POISONING[7]` | overdose; poisoning; swallowed poison | ingéré du poison |  |

### C8. `SELF_HARM` — 10 French keywords

English anchors for this category: `suicide`, `kill myself`, `want to die`.

| # | Source ref | English text (category anchors) | Machine text (French) | Reviewer |
| ---: | --- | --- | --- | --- |
| 1 | `EMERGENCY_TERMS_FR.SELF_HARM[0]` | suicide; kill myself; want to die | suicid |  |
| 2 | `EMERGENCY_TERMS_FR.SELF_HARM[1]` | suicide; kill myself; want to die | me tuer |  |
| 3 | `EMERGENCY_TERMS_FR.SELF_HARM[2]` | suicide; kill myself; want to die | veux mourir |  |
| 4 | `EMERGENCY_TERMS_FR.SELF_HARM[3]` | suicide; kill myself; want to die | envie de mourir |  |
| 5 | `EMERGENCY_TERMS_FR.SELF_HARM[4]` | suicide; kill myself; want to die | envie d'en finir |  |
| 6 | `EMERGENCY_TERMS_FR.SELF_HARM[5]` | suicide; kill myself; want to die | veux en finir |  |
| 7 | `EMERGENCY_TERMS_FR.SELF_HARM[6]` | suicide; kill myself; want to die | en finir avec la vie |  |
| 8 | `EMERGENCY_TERMS_FR.SELF_HARM[7]` | suicide; kill myself; want to die | mettre fin à mes jours |  |
| 9 | `EMERGENCY_TERMS_FR.SELF_HARM[8]` | suicide; kill myself; want to die | me faire du mal |  |
| 10 | `EMERGENCY_TERMS_FR.SELF_HARM[9]` | suicide; kill myself; want to die | automutilation |  |

### C9. `ANAPHYLAXIS` — 10 French keywords

English anchors for this category: `anaphylaxis`, `throat swelling`, `severe allergic reaction`.

| # | Source ref | English text (category anchors) | Machine text (French) | Reviewer |
| ---: | --- | --- | --- | --- |
| 1 | `EMERGENCY_TERMS_FR.ANAPHYLAXIS[0]` | anaphylaxis; throat swelling; severe allergic reaction | anaphylaxie |  |
| 2 | `EMERGENCY_TERMS_FR.ANAPHYLAXIS[1]` | anaphylaxis; throat swelling; severe allergic reaction | choc anaphylactique |  |
| 3 | `EMERGENCY_TERMS_FR.ANAPHYLAXIS[2]` | anaphylaxis; throat swelling; severe allergic reaction | réaction allergique grave |  |
| 4 | `EMERGENCY_TERMS_FR.ANAPHYLAXIS[3]` | anaphylaxis; throat swelling; severe allergic reaction | réaction allergique sévère |  |
| 5 | `EMERGENCY_TERMS_FR.ANAPHYLAXIS[4]` | anaphylaxis; throat swelling; severe allergic reaction | gorge qui gonfle |  |
| 6 | `EMERGENCY_TERMS_FR.ANAPHYLAXIS[5]` | anaphylaxis; throat swelling; severe allergic reaction | gonflement de la gorge |  |
| 7 | `EMERGENCY_TERMS_FR.ANAPHYLAXIS[6]` | anaphylaxis; throat swelling; severe allergic reaction | gonflement de la langue |  |
| 8 | `EMERGENCY_TERMS_FR.ANAPHYLAXIS[7]` | anaphylaxis; throat swelling; severe allergic reaction | langue qui gonfle |  |
| 9 | `EMERGENCY_TERMS_FR.ANAPHYLAXIS[8]` | anaphylaxis; throat swelling; severe allergic reaction | œdème de quincke |  |
| 10 | `EMERGENCY_TERMS_FR.ANAPHYLAXIS[9]` | anaphylaxis; throat swelling; severe allergic reaction | angio-œdème |  |

### C10. Emergency guidance copy — 1 row

Source status: `NEEDS_HUMAN · tier T3 · approver: CMO and a native clinical reviewer`. The number `123` (ambulance) is fixed data, never translated; booking is blocked for emergencies (`true`).

| Source key | English text (source) | Machine text (French) | Source status | Reviewer |
| --- | --- | --- | --- | --- |
| `EMERGENCY_GUIDANCE.messageFr` | NEEDS_HUMAN_APPROVAL: This may be an emergency. Call 123 (ambulance) now. Booking is not available for emergencies. | NEEDS_HUMAN_APPROVAL : Il peut s'agir d'une urgence. Appelez le 123 (ambulance) maintenant. La réservation n'est pas disponible pour les urgences. | `NEEDS_HUMAN` · T3 · approver: CMO and a native clinical reviewer |  |

## 8. Flags, hold, and what this pack does not do

| Check | State in this pack | Evidence |
| --- | --- | --- |
| Flags | unchanged; stay OFF | `platform.i18n_fr`, `platform.i18n_es` and `clinic.comms_via_hub` are `class: "Launch-locked"`, `launchLocked: true` in `apps/api/src/feature-flags/feature-flag-keys.ts`; the platform flags await founder gate `PLATFORM-LANGUAGE-ROLLOUT` (FOUNDER_GATE_EVIDENCE_PACK.md §1, §2A); comms hub is launch-locked and OFF (Docs/COMMS_HUB_CLINIC.md) |
| Locale files | not edited | the generator reads `apps/web/src/locales/{en,fr,es}.json` read-only and verifies their SHA-256 against the snapshot; the pack changes no runtime, locale or template file |
| Native review status | none claimed | every `Reviewer` cell is blank; no row is `HUMAN_REVIEWED` or `NATIVE_CRITICAL_APPROVED`; source labels are copied verbatim (`MACHINE_DRAFT` / `NEEDS_NATIVE_REVIEW` / `NEEDS_HUMAN`) |
| T3 hold | unchanged | `apps/web/src/lib/i18n-critical.ts` `filterCritical` keeps T3 keys out of the served French/Spanish resource; approved English or Arabic source shows instead until native + domain sign-off |
| Vendor approval | not requested, not recorded | Part B `vendorStatus` is copied as `VENDOR_APPROVAL_PENDING`; Meta approval is a human step outside this pack |
| Emergency keywords | not approved | `NEEDS_HUMAN`, tier T3; approver `CMO and a native clinical reviewer` for fr/es; Reviewer blank |

## 9. Regenerate and verify

Output is deterministic: no timestamps or clock values inside this file, keys sorted, counts measured from the inputs. From the Clinic repository root:

```bash
node scripts/i18n-native-review-pack.mjs --check
node scripts/i18n-native-review-pack.mjs --write
node --test scripts/i18n-native-review-pack.test.mjs
```

Inputs: `apps/web/src/locales/{en,fr,es}.json`, `apps/web/src/lib/i18n-critical.ts` and `_docs/i18n-fr-es/native-review-pack-inputs-2026-12-28.json`. The generator aborts if a Clinic input file hash differs from the snapshot: refresh the snapshot only when the recorded revision moves, never by editing this generated pack.
