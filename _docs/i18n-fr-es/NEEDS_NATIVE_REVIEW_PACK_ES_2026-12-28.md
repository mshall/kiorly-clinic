# Spanish native review pack — Clinic T3 copy (`NEEDS_NATIVE_REVIEW`)

> **NOT REVIEWED. Every `Reviewer` cell in this file is blank.** This is a review queue, not a review. Clinic catalogue rows remain `MACHINE_DRAFT` machine text; outbound rows keep the source status shown (`MACHINE_DRAFT` or `NEEDS_NATIVE_REVIEW`); emergency rows are `NEEDS_HUMAN` (tier T3). Nothing here is `HUMAN_REVIEWED` or `NATIVE_CRITICAL_APPROVED`, and no row is claimed as native-reviewed.
>
> **Flags stay OFF; no locale file is edited; no review status is written.** This pack edits no `apps/web/src/locales/*.json`, no server template, no flag definition or value and records no gate. `platform.i18n_fr`, `platform.i18n_es` and `clinic.comms_via_hub` are `Launch-locked` in the Clinic key mirror and stay OFF (see section 8). T3 copy stays held behind the runtime critical-key filter until a native reviewer and the domain owner sign it.

## 1. What this pack is

One file per locale for queue row Q-216: a **NEEDS_NATIVE_REVIEW** pack for Spanish. It covers the three requested review areas for Clinic: Clinic web T3 catalogue copy (clinical, consent, financial, legal), the WhatsApp / outbound template vendor-approval queue, and the emergency keyword lists plus emergency guidance copy.

- **Part A — Clinic web T3 catalogue.** Every key held by `isCriticalKey` in `apps/web/src/lib/i18n-critical.ts` at the recorded revision, grouped by primary risk class, one row per key: source key, English source text, Spanish machine text, other classes the key also matches, and an empty Reviewer field.
- **Part B — WhatsApp / outbound template vendor-approval queue.** Read-only snapshot of the shared platform comms copy for the Clinic product prefix (`clinic.*`), one row per template field (`text`, `subject`), with source review status and vendor-approval status.
- **Part C — Emergency keywords and guidance copy.** Read-only snapshot of the Spanish emergency keyword list by category, its English category anchors, and the emergency guidance copy.

This pack is **not** a gate, a sign-off, a status flip or a translation update. Review decisions stay human; no source review status is changed by this file or by the generator.

### Rows in this file

| Part | Review area | Rows | Source status of the machine text | Who must review |
| --- | --- | --- | --- | --- |
| A | Clinic web T3 catalogue — Clinical (A1) | 272 | `MACHINE_DRAFT` (catalogue) / held | clinical lead + native Spanish reader |
| A | Clinic web T3 catalogue — Consent (A2) | 50 | `MACHINE_DRAFT` (catalogue) / held | counsel + native Spanish reader |
| A | Clinic web T3 catalogue — Financial (A3) | 597 | `MACHINE_DRAFT` (catalogue) / held | finance + native Spanish reader |
| A | Clinic web T3 catalogue — Legal (A4) | 46 | `MACHINE_DRAFT` (catalogue) / held | counsel + native Spanish reader |
| A | **Subtotal Part A** | **965** |  |  |
| B | WhatsApp / outbound template copy — Clinical domain (B1) | 8 | `NEEDS_NATIVE_REVIEW` + `VENDOR_APPROVAL_PENDING` on text | clinical lead + native Spanish reader; vendor approval separate |
| B | WhatsApp / outbound template copy — Consent domain (B2) | 2 | `NEEDS_NATIVE_REVIEW` + `VENDOR_APPROVAL_PENDING` on text | counsel + native Spanish reader; vendor approval separate |
| B | WhatsApp / outbound template copy — Financial domain (B3) | 4 | `NEEDS_NATIVE_REVIEW` + `VENDOR_APPROVAL_PENDING` on text | finance + native Spanish reader; vendor approval separate |
| B | WhatsApp / outbound template copy — Messaging domain (B4) | 26 | `MACHINE_DRAFT` + `VENDOR_APPROVAL_PENDING` on text | native Spanish reader; vendor approval separate |
| B | **Subtotal Part B** | **40** |  |  |
| C | Emergency keywords by category (C1–C9) | 109 | `NEEDS_HUMAN`, tier T3 | fr: CMO; es: native clinical reviewer (source approver: CMO and a native clinical reviewer) |
| C | Emergency guidance copy (C10) | 1 | `NEEDS_HUMAN`, tier T3 | fr: CMO; es: native clinical reviewer |
| C | **Subtotal Part C** | **110** |  |  |
|  | **Total rows in this file** | **1115** |  |  |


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

- Clinic web catalogue at the recorded revision: **965 held keys** of **6844** flat English keys (flat Spanish: **6864**, which includes extra plural-suffix entries). All held keys are present and non-empty in Spanish: **0 missing**.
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


| Part C emergency category | Spanish keywords | English anchors | Source status |
| --- | --- | --- | --- |
| `CHEST_PAIN` | 16 | 3 | `NEEDS_HUMAN` · T3 |
| `BREATHING` | 17 | 12 | `NEEDS_HUMAN` · T3 |
| `STROKE` | 13 | 3 | `NEEDS_HUMAN` · T3 |
| `CONSCIOUSNESS` | 15 | 3 | `NEEDS_HUMAN` · T3 |
| `BLEEDING` | 12 | 3 | `NEEDS_HUMAN` · T3 |
| `SEIZURE` | 5 | 2 | `NEEDS_HUMAN` · T3 |
| `POISONING` | 8 | 3 | `NEEDS_HUMAN` · T3 |
| `SELF_HARM` | 12 | 3 | `NEEDS_HUMAN` · T3 |
| `ANAPHYLAXIS` | 11 | 3 | `NEEDS_HUMAN` · T3 |


Part C total: **109 Spanish keywords** + **1 guidance message**.

## 4. Reviewer field and sign-off rules

**Every data row ends with one empty `Reviewer` field.** A reviewer records `name — role — YYYY-MM-DD (UTC) — APPROVE` or `CHANGE: …`. A blank cell means pending. Filling a cell in a generated file does not change any status; decisions belong to the human review process and are applied later in the source repository by its owner. Machine review is never native or clinical sign-off.

| Risk area | Native language reviewer | Domain owner sign-off |
| --- | --- | --- |
| A1 Clinical | native Spanish reader | clinical lead |
| A2 Consent | native Spanish reader | counsel |
| A3 Financial | native Spanish reader | finance |
| A4 Legal | native Spanish reader | counsel |
| B1–B4 WhatsApp / outbound templates | native Spanish reader, then vendor (Meta) approval for WhatsApp text | clinical lead (clinical), counsel (consent), finance (financial); messaging domain: native reader |
| C1–C10 Emergency keywords and guidance | fr: CMO; es: native clinical reviewer | CMO + native clinical reviewer per source `EMERGENCY_LEXICON_STATUS` |

**Primary class rule.** A key is requested by `isCriticalKey` from `apps/web/src/lib/i18n-critical.ts` (executed by the generator). Token classes use the same token lists as `TOKEN_CLASSES` in that file and the workspace `universalTokenClasses`; keys that match only a Clinic surface namespace use the namespace fallback. When tokens match several classes, the key is listed once under the first matching class of `consent > financial > clinical > legal`, and `Also matches` names the other classes whose domain owner must also sign.

## 5. Part A — Clinic web catalogue T3 strings

Held keys from `apps/web/src/locales/en.json`; English text is copied verbatim from `en.json`, machine text verbatim from `es.json`. No text is edited or improved here. `Also matches` lists other risk classes whose domain owner must also sign (`—` = none).

### A1. Clinical — 272 keys (Spanish rows)

Reviewer discipline: clinical lead + native Spanish reader.

| # | Source key | English text (source) | Machine text (Spanish) | Also matches | Reviewer |
| ---: | --- | --- | --- | --- | --- |
| 1 | `admin.erxValidityEffective` | Applies now: {{days}} days ({{source}}) | Se aplica ahora: {{days}} días ({{source}}) | — |  |
| 2 | `admin.erxValidityHint` | How many days a signed prescription can be dispensed, from {{min}} to {{max}}. Leave blank to follow the market setting, then the 14 day default. | Cuántos días puede dispensarse una receta firmada, de {{min}} a {{max}}. Déjelo en blanco para seguir la configuración del mercado y, después, el valor predeterminado de 14 días. | — |  |
| 3 | `admin.erxValidityInvalid` | Enter a whole number from {{min}} to {{max}}, or leave blank. | Escriba un número entero de {{min}} a {{max}}, o déjelo en blanco. | — |  |
| 4 | `admin.erxValidityLabel` | Validity (days) | Vigencia (días) | — |  |
| 5 | `admin.erxValiditySaved` | Prescription validity saved | Vigencia de la receta guardada | — |  |
| 6 | `admin.erxValiditySource.DEFAULT` | default | valor predeterminado | — |  |
| 7 | `admin.erxValiditySource.MARKET` | market setting | configuración del mercado | — |  |
| 8 | `admin.erxValiditySource.ORG` | set by your organisation | definida por su organización | — |  |
| 9 | `admin.erxValidityTitle` | Prescription validity | Vigencia de la receta | — |  |
| 10 | `admin.referralLinkLabel` | Referral link | Enlace de referido | — |  |
| 11 | `clinical.letterDiagnosis` | Diagnosis / reason | Diagnóstico / motivo | — |  |
| 12 | `clinical.letterReferral` | Referral | Derivación | — |  |
| 13 | `clinical.rxKind.allergy` | Allergy | Alergia | — |  |
| 14 | `clinical.rxKind.duplication` | Duplication | Duplicación | — |  |
| 15 | `clinical.rxKind.interaction` | Interaction | Interacción | — |  |
| 16 | `clinical.rxKind.unavailable` | Unavailable | No disponible | — |  |
| 17 | `clinical.rxOverrideReason` | Safety override reason | Motivo de la excepción de seguridad | — |  |
| 18 | `clinical.rxOverrideReasonPh` | Required if major or contraindicated alert | Obligatorio si hay una alerta mayor o una contraindicación | — |  |
| 19 | `clinical.rxOverrideRequired` | Override reason required to save. | Se requiere un motivo de excepción para guardar. | — |  |
| 20 | `clinical.rxSeverity.contraindicated` | Contraindicated | Contraindicado | — |  |
| 21 | `clinical.rxSeverity.info` | Info | Información | — |  |
| 22 | `clinical.rxSeverity.major` | Major | Mayor | — |  |
| 23 | `clinical.rxSeverity.minor` | Minor | Menor | — |  |
| 24 | `clinical.rxSeverity.moderate` | Moderate | Moderada | — |  |
| 25 | `clinicalOrders.resultsReady` | Results marked ready — patient notified when possible | Resultados marcados como listos: se avisa al paciente cuando es posible | — |  |
| 26 | `encounters.addDiagnosis` | Add diagnosis | Agregar diagnóstico | — |  |
| 27 | `encounters.confirmNoMedsRxCount` | {{count}} uploaded prescription(s) will be removed. | Se eliminarán {{count}} receta(s) subida(s). | — |  |
| 28 | `encounters.diagnosisAdded` | Diagnosis added. | Diagnóstico agregado. | — |  |
| 29 | `encounters.dosage` | Dosage | Dosis | — |  |
| 30 | `encounters.generatePrescription` | Generate prescription | Generar receta | — |  |
| 31 | `encounters.generatePrescriptionHint` | Creates a printable prescription image from the medications listed above. | Crea una imagen de receta imprimible a partir de los medicamentos indicados arriba. | — |  |
| 32 | `encounters.generatedPrescription` | Generated prescription | Receta generada | — |  |
| 33 | `encounters.invalidVitalsJson` | Vitals must be valid JSON. | Los signos vitales deben estar en formato JSON válido. | — |  |
| 34 | `encounters.medModePrescription` | Upload prescription | Subir receta | — |  |
| 35 | `encounters.medTabRxShort` | Rx | Rec. | — |  |
| 36 | `encounters.medications` | Medications | Medicamentos | — |  |
| 37 | `encounters.noMedicationsRecorded` | No medications recorded | No hay medicamentos registrados | — |  |
| 38 | `encounters.noPrescriptionYet` | No prescription uploaded yet. | Aún no se ha subido ninguna receta. | — |  |
| 39 | `encounters.prescriptionGenerated` | Prescription generated and saved. | Receta generada y guardada. | — |  |
| 40 | `encounters.prescriptionSignature` | Physician | Médico | — |  |
| 41 | `encounters.prescriptionUploadHint` | Select one or more prescription photos or PDFs — all selected files will upload. | Seleccione una o más fotos o PDF de la receta — se subirán todos los archivos seleccionados. | — |  |
| 42 | `encounters.primaryDiagnosis` | primary | principal | — |  |
| 43 | `encounters.printPrescription` | Print prescription | Imprimir receta | — |  |
| 44 | `encounters.rxQtyErrQuantity` | Quantity must be a whole number from 1 to 100000. | La cantidad debe ser un número entero de 1 a 100000. | — |  |
| 45 | `encounters.rxQtyErrRefills` | Refills must be a whole number from 0 to 24. | Los resurtidos deben ser un número entero de 0 a 24. | — |  |
| 46 | `encounters.rxQtyErrUnit` | Enter a quantity or clear the unit. | Ingrese una cantidad o borre la unidad. | — |  |
| 47 | `encounters.rxQtyErrUnitLong` | The unit is limited to 40 characters. | La unidad está limitada a 40 caracteres. | — |  |
| 48 | `encounters.rxQtyFixErrors` | Fix the quantity or refills before adding the medication. | Corrija la cantidad o los resurtidos antes de agregar el medicamento. | — |  |
| 49 | `encounters.rxQuantity` | Quantity | Cantidad | — |  |
| 50 | `encounters.rxQuantityHint` | Leave quantity empty if you are not stating it: the pharmacist will confirm it with the patient. It is never guessed. | Deje la cantidad vacía si no la indica: el farmacéutico la confirmará con el paciente. Nunca se adivina. | — |  |
| 51 | `encounters.rxQuantityPh` | e.g. 21 | p. ej. 21 | — |  |
| 52 | `encounters.rxQuantityUnit` | Unit | Unidad | — |  |
| 53 | `encounters.rxQuantityUnitPh` | e.g. capsule | p. ej. cápsula | — |  |
| 54 | `encounters.rxRefills` | Refills allowed | Resurtidos permitidos | — |  |
| 55 | `encounters.rxRefillsChip` | {{count}} refills | {{count}} resurtidos | — |  |
| 56 | `encounters.rxRefillsChip_one` | {{count}} refill | {{count}} resurtido | — |  |
| 57 | `encounters.rxRefillsPh` | 0 to 24 | 0 a 24 | — |  |
| 58 | `encounters.saveVitals` | Save vitals | Guardar signos vitales | — |  |
| 59 | `encounters.uploadPrescription` | Upload prescription | Subir receta | — |  |
| 60 | `encounters.vitals` | Vitals | Signos vitales | — |  |
| 61 | `encounters.vitalsBp` | BP | PA | — |  |
| 62 | `encounters.vitalsBpSys` | BP sys | PA sist. | — |  |
| 63 | `encounters.vitalsHeight` | Height cm | Talla cm | — |  |
| 64 | `encounters.vitalsHr` | HR | FC | — |  |
| 65 | `encounters.vitalsSpo2` | SpO₂ | SpO₂ | — |  |
| 66 | `encounters.vitalsTemp` | Temp | Temp. | — |  |
| 67 | `encounters.vitalsWeight` | Weight kg | Peso kg | — |  |
| 68 | `encounters.vitalsWtHt` | Wt/Ht | Peso/Talla | — |  |
| 69 | `erx.notice.RX_CANCELLED` | Version {{version}} was cancelled by another user. | La versión {{version}} fue cancelada por otro usuario. | — |  |
| 70 | `erx.notice.RX_PHARMACY_CHANGED` | The patient changed the pharmacy to {{pharmacy}}. | El paciente cambió la farmacia a {{pharmacy}}. | — |  |
| 71 | `erx.notice.RX_PHARMACY_CHOSEN` | The patient chose {{pharmacy}} for this prescription. | El paciente eligió {{pharmacy}} para esta receta. | — |  |
| 72 | `erx.notice.RX_SUPERSEDED` | Version {{version}} was replaced when the visit was amended by another user. | La versión {{version}} fue reemplazada cuando otro usuario modificó la visita. | — |  |
| 73 | `erx.notice.markRead` | Mark as read | Marcar como leído | — |  |
| 74 | `erx.notice.title` | Updates on this prescription | Novedades de esta receta | — |  |
| 75 | `erx.prescriberNotVerified` | You cannot sign or issue a prescription until your professional verification is approved. Complete verification in your profile. | No puede firmar ni emitir una receta hasta que se apruebe su verificación profesional. Complete la verificación en su perfil. | — |  |
| 76 | `erx.prescriberNotVerifiedWarn` | Your professional verification is not complete. Prescriptions will soon require it; please finish verification. | Su verificación profesional no está completa. Pronto las recetas la exigirán; termine la verificación. | — |  |
| 77 | `frontDesk.noSearchResults` | No matches | Sin coincidencias | — |  |
| 78 | `help.centre.results` | {{count}} results | {{count}} resultados | — |  |
| 79 | `labOrders.emptyHint` | Orders you send from a visit appear here with their lab status and results. | Las órdenes que envíe desde una visita aparecen aquí con su estado en el laboratorio y sus resultados. | — |  |
| 80 | `labOrders.loadError` | The lab orders could not be loaded. Check your connection and try again. | No se pudieron cargar las órdenes de laboratorio. Revise su conexión e inténtelo de nuevo. | — |  |
| 81 | `noteHistory.fields.noMedications` | No medications | Sin medicamentos | — |  |
| 82 | `noteHistory.fields.vitals.bpDiastolic` | Blood pressure (diastolic) | Presión arterial (diastólica) | — |  |
| 83 | `noteHistory.fields.vitals.bpSystolic` | Blood pressure (systolic) | Presión arterial (sistólica) | — |  |
| 84 | `noteHistory.fields.vitals.extra` | Other vitals | Otros signos vitales | — |  |
| 85 | `noteHistory.fields.vitals.heartRate` | Heart rate | Frecuencia cardíaca | — |  |
| 86 | `noteHistory.fields.vitals.heightCm` | Height | Estatura | — |  |
| 87 | `noteHistory.fields.vitals.spo2` | SpO2 | SpO2 | — |  |
| 88 | `noteHistory.fields.vitals.temperature` | Temperature | Temperatura | — |  |
| 89 | `noteHistory.fields.vitals.weightKg` | Weight | Peso | — |  |
| 90 | `nurse.carePlans.dischargeHint` | Required. What was done, the patient's condition and any follow-up advice. | Obligatorio. Qué se hizo, el estado del paciente y cualquier indicación de seguimiento. | — |  |
| 91 | `nurse.carePlans.dischargeNote` | Discharge note | Nota de alta | — |  |
| 92 | `nurse.carePlans.shareDischarge` | Share discharge summary with the patient | Compartir el informe de alta con el paciente | — |  |
| 93 | `nurse.errors.CRITICAL_VALUE_NOT_ESCALATED` | Log the action taken for the critical value before signing. | Registre la acción realizada para el valor crítico antes de firmar. | — |  |
| 94 | `nurse.lab.block.SPECIMEN_TYPE_REQUIRED.help` | Choose the specimen type for every tube. | Elija el tipo de muestra para cada tubo. | — |  |
| 95 | `nurse.lab.block.SPECIMEN_TYPE_REQUIRED.title` | specimen type missing | falta el tipo de muestra | — |  |
| 96 | `nurse.lab.resultReleased` | The result was released; open it from the patient's record. | El resultado fue liberado; ábralo desde el expediente del paciente. | — |  |
| 97 | `nurse.lab.specimenType` | Specimen | Muestra | — |  |
| 98 | `nurse.lab.specimens.BLOOD` | Blood | Sangre | — |  |
| 99 | `nurse.lab.specimens.OTHER` | Other | Otra | — |  |
| 100 | `nurse.lab.specimens.STOOL` | Stool | Heces | — |  |
| 101 | `nurse.lab.specimens.SWAB` | Swab | Hisopado | — |  |
| 102 | `nurse.lab.specimens.URINE` | Urine | Orina | — |  |
| 103 | `nurse.mar.block.ALLERGY_CONFLICT.help` | A recorded allergy matches this medicine. Do not give it; contact the doctor. | Una alergia registrada coincide con este medicamento. No lo administre; comuníquese con el médico. | — |  |
| 104 | `nurse.mar.block.ALLERGY_CONFLICT.title` | allergy conflict | conflicto de alergia | — |  |
| 105 | `nurse.mar.dose` | Dose | Dosis | — |  |
| 106 | `nurse.safety.emergency` | Emergency numbers | Números de emergencia | — |  |
| 107 | `nurse.visit.medicationFreeText` | Medication given (free text) | Medicación administrada (texto libre) | — |  |
| 108 | `nurse.visit.medicationFreeTextHint` | The structured medication record is not open yet. Write medicine, dose, route and time. | El registro estructurado de medicación aún no está abierto. Escriba el medicamento, la dosis, la vía y la hora. | — |  |
| 109 | `nurse.visit.tasks.vitals` | Vitals taken | Signos vitales tomados | — |  |
| 110 | `nurse.vitals.flags.CRITICAL_HIGH` | critically high | críticamente alto | — |  |
| 111 | `nurse.vitals.flags.CRITICAL_LOW` | critically low | críticamente bajo | — |  |
| 112 | `nurse.vitals.flags.HIGH` | high | alto | — |  |
| 113 | `nurse.vitals.flags.LOW` | low | bajo | — |  |
| 114 | `nurse.vitals.history` | Vitals history | Historial de signos vitales | — |  |
| 115 | `nurse.vitals.keys.diastolic` | Diastolic (mmHg) | Diastólica (mmHg) | — |  |
| 116 | `nurse.vitals.keys.glucoseMgDl` | Glucose (mg/dL) | Glucosa (mg/dL) | — |  |
| 117 | `nurse.vitals.keys.painScore` | Pain (0-10) | Dolor (0-10) | — |  |
| 118 | `nurse.vitals.keys.pulse` | Pulse (bpm) | Pulso (lpm) | — |  |
| 119 | `nurse.vitals.keys.respiratoryRate` | Resp. rate | Frec. resp. | — |  |
| 120 | `nurse.vitals.keys.spo2` | SpO2 (%) | SpO2 (%) | — |  |
| 121 | `nurse.vitals.keys.systolic` | Systolic (mmHg) | Sistólica (mmHg) | — |  |
| 122 | `nurse.vitals.keys.temperatureC` | Temp (C) | Temperatura (°C) | — |  |
| 123 | `nurse.vitals.placeholderRanges` | Normal ranges are a placeholder until the medical officer signs them off. | Los rangos normales son provisionales hasta que el responsable médico los apruebe. | — |  |
| 124 | `nurse.vitals.record` | Record vitals | Registrar los signos vitales | — |  |
| 125 | `nurse.vitals.recorded` | Vitals recorded. | Signos vitales registrados. | — |  |
| 126 | `nurse.vitals.title` | Vitals | Signos vitales | — |  |
| 127 | `nurse.wc.amend.criticalAfter` | The corrected value is critical: log the action taken | El valor corregido es crítico: registre la acción realizada | — |  |
| 128 | `nurse.wc.amend.fields.medicationFreeText` | Medication notes | Notas de medicación | — |  |
| 129 | `nurse.wc.assess.critical` | Critical | Crítico | — |  |
| 130 | `nurse.wc.incidents.categories.MEDICATION_ERROR` | Medication error | Error de medicación | — |  |
| 131 | `operations.errorPrescriptionRequired` | Upload a prescription or generate one from manual medications. | Suba una receta o genere una a partir de los medicamentos ingresados manualmente. | — |  |
| 132 | `operations.existingPrescriptionHint` | Saved prescriptions stay on file. Upload more files anytime — each has view, replace, and delete. | Las recetas guardadas se conservan. Suba más archivos en cualquier momento: cada uno se puede ver, reemplazar y eliminar. | — |  |
| 133 | `opsDepth.noReferrals` | No referrals yet. | Aún no hay derivaciones. | — |  |
| 134 | `opsDepth.referralsHint` | Consent revoke stops destination access to results. | La revocación del consentimiento detiene el acceso del destino a los resultados. | — |  |
| 135 | `opsDepth.referralsTitle` | Closed-loop referrals | Derivaciones de circuito cerrado | — |  |
| 136 | `patientProfileV2.emergencyContact` | Emergency contact | Contacto de emergencia | — |  |
| 137 | `patients.acquisitionDoctorReferral` | Doctor Referral | Derivación de un médico | — |  |
| 138 | `patients.addLabResult` | Add lab result | Agregar resultado de laboratorio | — |  |
| 139 | `patients.addPrescription` | Add prescription | Agregar receta | — |  |
| 140 | `patients.allergy.AMOXICILLIN` | Amoxicillin | Amoxicilina | — |  |
| 141 | `patients.allergy.ASPIRIN` | Aspirin | Aspirina | — |  |
| 142 | `patients.allergy.BEE_STING` | Bee / wasp stings | Picaduras de abeja / avispa | — |  |
| 143 | `patients.allergy.CODEINE` | Codeine | Codeína | — |  |
| 144 | `patients.allergy.CONTRAST_IODINE` | Iodine / contrast dye | Yodo / medio de contraste | — |  |
| 145 | `patients.allergy.EGGS` | Eggs | Huevos | — |  |
| 146 | `patients.allergy.LATEX` | Latex | Látex | — |  |
| 147 | `patients.allergy.MILK` | Milk / dairy | Leche / lácteos | — |  |
| 148 | `patients.allergy.MORPHINE` | Morphine | Morfina | — |  |
| 149 | `patients.allergy.NSAIDS` | NSAIDs | AINE | — |  |
| 150 | `patients.allergy.OTHER` | Other | Otro | — |  |
| 151 | `patients.allergy.PEANUTS` | Peanuts | Cacahuates | — |  |
| 152 | `patients.allergy.PENICILLIN` | Penicillin | Penicilina | — |  |
| 153 | `patients.allergy.SHELLFISH` | Shellfish | Mariscos | — |  |
| 154 | `patients.allergy.SOY` | Soy | Soja | — |  |
| 155 | `patients.allergy.SULFA` | Sulfa drugs | Sulfamidas | — |  |
| 156 | `patients.allergy.TREE_NUTS` | Tree nuts | Frutos secos | — |  |
| 157 | `patients.allergy.WHEAT` | Wheat / gluten | Trigo / gluten | — |  |
| 158 | `patients.allergyColumn` | Allergy | Alergia | — |  |
| 159 | `patients.allergyNotes` | Notes | Notas | — |  |
| 160 | `patients.allergyOtherDetail` | Other allergy details | Detalles de la otra alergia | — |  |
| 161 | `patients.allergyOtherPlaceholder` | Describe the allergy | Describa la alergia | — |  |
| 162 | `patients.allergyRecorded` | Recorded | Registrada | — |  |
| 163 | `patients.clinicalPrescriptions` | Prescriptions | Recetas | — |  |
| 164 | `patients.clinicalPrescriptionsHint` | Prescriptions from registration and encounters. | Recetas del registro y de los encuentros. | — |  |
| 165 | `patients.docCategoryLabResults` | Lab results | Resultados de laboratorio | — |  |
| 166 | `patients.docCategoryPrescription` | Prescription | Receta | — |  |
| 167 | `patients.errorReferralNameRequired` | Enter the referring doctor's name. | Ingrese el nombre del médico que deriva. | — |  |
| 168 | `patients.lastVitals` | Last vitals | Últimos signos vitales | — |  |
| 169 | `patients.noVitals` | No vitals captured yet. | Aún no se han registrado signos vitales. | — |  |
| 170 | `patients.noVitalsChart` | No vitals trend data yet. | Aún no hay datos de tendencia de signos vitales. | — |  |
| 171 | `patients.vitalsHistory` | Vitals history | Historial de signos vitales | — |  |
| 172 | `patients.vitalsTrend` | Vitals over visits | Signos vitales a lo largo de las consultas | — |  |
| 173 | `physio.diagnosis` | Diagnosis | Diagnóstico | — |  |
| 174 | `physio.discharge.letter` | Discharge letter | Carta de alta | — |  |
| 175 | `physio.discharge.pdf` | Download PDF (Arabic) | Descargar PDF (árabe) | — |  |
| 176 | `physio.discharge.submit` | Discharge | Alta médica | — |  |
| 177 | `physio.discharge.summary` | Discharge summary | Informe de alta | — |  |
| 178 | `physio.discharge.title` | Discharge | Alta médica | — |  |
| 179 | `platform.commercial.referral` | Referral rewards | Recompensas por referidos | — |  |
| 180 | `platform.commercial.referralHint` | Referral credit months and annual limits. | Meses de crédito por referidos y límites anuales. | — |  |
| 181 | `prescriptions.descriptionAr` | Header description (Arabic) | Descripción del encabezado (árabe) | — |  |
| 182 | `prescriptions.descriptionEn` | Header description (English) | Descripción del encabezado (inglés) | — |  |
| 183 | `prescriptions.descriptionPlaceholder` | Clinic address, phone, license… | Dirección de la clínica, teléfono, licencia… | — |  |
| 184 | `prescriptions.descriptionPlaceholderAr` | العنوان، الهاتف، الترخيص… | Dirección, teléfono, licencia… | — |  |
| 185 | `prescriptions.logo` | Header logo | Logotipo del encabezado | — |  |
| 186 | `prescriptions.logoUploaded` | Prescription logo uploaded | Logotipo de la receta subido | — |  |
| 187 | `prescriptions.noLogo` | No logo uploaded | No se ha subido ningún logotipo | — |  |
| 188 | `prescriptions.saveSettings` | Save prescription settings | Guardar la configuración de recetas | — |  |
| 189 | `prescriptions.settingsHint` | Optional logo and description for the prescription header. If left empty, the default template is used. | Logotipo y descripción opcionales para el encabezado de la receta. Si se dejan vacíos, se usa la plantilla por defecto. | — |  |
| 190 | `prescriptions.settingsSaved` | Prescription settings saved | Configuración de recetas guardada | — |  |
| 191 | `prescriptions.settingsTitle` | Generated prescription header | Encabezado de la receta generada | — |  |
| 192 | `rep.roiResult` | Net {{net}} / month (gross benefit {{gross}}) | Neto {{net}} / mes (beneficio bruto {{gross}}) | — |  |
| 193 | `rxShare.alreadyHandedOff` | Already sent to a pharmacy | Ya se envió a una farmacia | — |  |
| 194 | `rxShare.cancel` | Cancel prescription | Cancelar la receta | — |  |
| 195 | `rxShare.cancelBack` | Back | Atrás | — |  |
| 196 | `rxShare.cancelConfirm` | Cancel prescription | Cancelar la receta | — |  |
| 197 | `rxShare.cancelHint` | Cancelling withdraws this prescription. Choose a reason, add a note, then review what happens next. | Al cancelar, se retira esta receta. Elija un motivo, agregue una nota y luego revise lo que ocurre a continuación. | — |  |
| 198 | `rxShare.cancelReason` | Note for the clinic record | Nota para el registro de la clínica | — |  |
| 199 | `rxShare.cancelReasonShown` | Note: {{reason}} | Nota: {{reason}} | — |  |
| 200 | `rxShare.cancelReview` | Review | Revisar | — |  |
| 201 | `rxShare.cancelTitle` | Cancel this prescription | Cancelar esta receta | — |  |
| 202 | `rxShare.cancelled` | Prescription cancelled. Its QR and PDF links no longer verify. | Receta cancelada. Su código QR y su enlace PDF ya no se pueden verificar. | — |  |
| 203 | `rxShare.confirmDispensed` | If a pharmacy has already dispensed it, the dispense is not undone. The pharmacist is asked to review it. | Si una farmacia ya la dispensó, la dispensación no se revierte. Se pide al farmacéutico que la revise. | — |  |
| 204 | `rxShare.confirmFinal` | This cannot be undone. To prescribe again, amend the visit and sign it again. | Esta acción no se puede deshacer. Para recetar de nuevo, rectifique la consulta y fírmela otra vez. | — |  |
| 205 | `rxShare.confirmIntro` | Please check what happens when you confirm: | Revise lo que ocurre cuando confirme: | — |  |
| 206 | `rxShare.confirmNotSent` | This prescription was not sent to a pharmacy from here. Printed copies and links stop verifying. | Esta receta no se envió a una farmacia desde aquí. Las copias impresas y los enlaces dejan de poder verificarse. | — |  |
| 207 | `rxShare.confirmPharmacyTold` | This prescription was already sent out. The pharmacy and the patient's records are told that it is cancelled, with the reason category only. | Esta receta ya se envió. Se informa de su cancelación a la farmacia y a los registros del paciente, solo con la categoría del motivo. | — |  |
| 208 | `rxShare.confirmQr` | The QR code and the PDF link are revoked at once. Anyone who scans them will see that the prescription is no longer valid. | El código QR y el enlace PDF se revocan de inmediato. Quien los escanee verá que la receta ya no es válida. | — |  |
| 209 | `rxShare.confirmReasonScope` | Only the reason category leaves the clinic. Your note stays here. | Solo la categoría del motivo sale de la clínica. Su nota permanece aquí. | — |  |
| 210 | `rxShare.confirmTitle` | Cancel this prescription? | ¿Cancelar esta receta? | — |  |
| 211 | `rxShare.errorAmended` | This visit was amended. Sign it again to issue a new version. | Esta consulta fue rectificada. Fírmela de nuevo para emitir una versión nueva. | — |  |
| 212 | `rxShare.errorCancelled` | This prescription was cancelled by the doctor. | El médico canceló esta receta. | — |  |
| 213 | `rxShare.errorEmpty` | This visit has no prescribed medications. | Esta consulta no tiene medicamentos recetados. | — |  |
| 214 | `rxShare.errorNoPhone` | The patient has no phone number on file. | El paciente no tiene un número de teléfono registrado. | — |  |
| 215 | `rxShare.errorNotSigned` | Sign the visit before printing or sharing a verified prescription. | Firme la consulta antes de imprimir o compartir una receta verificada. | — |  |
| 216 | `rxShare.handedOff` | Prescription sent to the pharmacy | Receta enviada a la farmacia | — |  |
| 217 | `rxShare.hint` | Print with a pharmacy verification QR or send the PDF to the patient on WhatsApp. | Imprima con un QR de verificación para la farmacia o envíe el PDF al paciente por WhatsApp. | — |  |
| 218 | `rxShare.historyTitle` | Prescription versions | Versiones de la receta | — |  |
| 219 | `rxShare.print` | Print verified prescription | Imprimir la receta verificada | — |  |
| 220 | `rxShare.printTitle` | Prescription | Receta | — |  |
| 221 | `rxShare.reasonCode.CLINICAL_CHANGE` | Clinical change | Cambio clínico | — |  |
| 222 | `rxShare.reasonCode.ISSUED_IN_ERROR` | Issued in error | Emitida por error | — |  |
| 223 | `rxShare.reasonCode.OTHER` | Other | Otro | — |  |
| 224 | `rxShare.reasonCode.PATIENT_REQUEST` | Patient request | Solicitud del paciente | — |  |
| 225 | `rxShare.reasonCode.SAFETY` | Safety concern | Problema de seguridad | — |  |
| 226 | `rxShare.reasonCodeLabel` | Reason | Motivo | — |  |
| 227 | `rxShare.reasonStaysHere` | Your note stays in this clinic and in the audit trail. It is not sent to the pharmacy or the patient app. | Su nota permanece en esta clínica y en la pista de auditoría. No se envía a la farmacia ni a la aplicación del paciente. | — |  |
| 228 | `rxShare.sendToPatient` | Send to patient | Enviar al paciente | — |  |
| 229 | `rxShare.sendToPharmacy` | Send to pharmacy | Enviar a la farmacia | — |  |
| 230 | `rxShare.sent` | Prescription queued to the patient on WhatsApp. | Receta puesta en cola para el paciente en WhatsApp. | — |  |
| 231 | `rxShare.stateCancelled` | This prescription was cancelled. Its QR code and PDF link no longer verify, and it cannot be printed or sent. | Esta receta fue cancelada. Su código QR y su enlace PDF ya no se pueden verificar, y no se puede imprimir ni enviar. | — |  |
| 232 | `rxShare.stateSuperseded` | This visit was amended. The previous QR code and PDF link are superseded and no longer verify. Sign the visit again to issue version {{n}} with a new QR code. | Esta consulta fue rectificada. El código QR y el enlace PDF anteriores quedaron reemplazados y ya no se pueden verificar. Firme de nuevo la consulta para emitir la versión {{n}} con un código QR nuevo. | — |  |
| 233 | `rxShare.status.CANCELLED` | Cancelled | Cancelada | — |  |
| 234 | `rxShare.status.ISSUED` | Issued | Emitida | — |  |
| 235 | `rxShare.status.SUPERSEDED` | Superseded | Reemplazada | — |  |
| 236 | `rxShare.supersededAt` | Superseded {{at}} | Reemplazada {{at}} | — |  |
| 237 | `rxShare.title` | Signed prescription | Receta firmada | — |  |
| 238 | `rxShare.versionLabel` | Version {{n}} | Versión {{n}} | — |  |
| 239 | `rxVerify.checksTitle` | Checks | Verificaciones | — |  |
| 240 | `rxVerify.clinic` | Clinic | Clínica | — |  |
| 241 | `rxVerify.date` | Date | Fecha | — |  |
| 242 | `rxVerify.doctor` | Doctor | Médico | — |  |
| 243 | `rxVerify.expired` | This verification link has expired. Ask the clinic for a new copy. | Este enlace de verificación ha caducado. Solicite una copia nueva a la clínica. | — |  |
| 244 | `rxVerify.expiresAt` | Verification link valid until {{date}}. | Enlace de verificación válido hasta el {{date}}. | — |  |
| 245 | `rxVerify.items` | Prescribed items | Elementos recetados | — |  |
| 246 | `rxVerify.k_authenticity` | Authenticity | Autenticidad | — |  |
| 247 | `rxVerify.k_certificateValidityAtSigning` | Certificate at signing | Certificado en el momento de la firma | — |  |
| 248 | `rxVerify.k_cryptographicIntegrity` | Content integrity | Integridad del contenido | — |  |
| 249 | `rxVerify.k_dispensingEligibility` | Dispensing eligibility | Elegibilidad para dispensación | — |  |
| 250 | `rxVerify.k_lifecycleStatus` | Lifecycle status | Estado del ciclo de vida | — |  |
| 251 | `rxVerify.k_regulatoryEligibility` | Regulatory eligibility | Elegibilidad regulatoria | — |  |
| 252 | `rxVerify.k_remainingQuantity` | Remaining quantity | Cantidad restante | — |  |
| 253 | `rxVerify.k_timestampEvidence` | Timestamp evidence | Evidencia de marca de tiempo | — |  |
| 254 | `rxVerify.legacy` | Unsigned legacy record · version {{version}} · digest {{digest}} | Registro anterior sin firmar · versión {{version}} · resumen {{digest}} | — |  |
| 255 | `rxVerify.notFound` | Prescription not found. Check the QR code or link. | Receta no encontrada. Revise el código QR o el enlace. | — |  |
| 256 | `rxVerify.overall_AMBER` | Passed with a caution | Superada con una precaución | — |  |
| 257 | `rxVerify.overall_GREEN` | All checks passed | Todas las verificaciones se superaron | — |  |
| 258 | `rxVerify.overall_RED` | A check failed: do not rely on this prescription | Una verificación falló: no confíe en esta receta | — |  |
| 259 | `rxVerify.overall_UNKNOWN` | Some checks could not be completed: this page is not a dispensing decision | Algunas verificaciones no se pudieron completar: esta página no es una decisión de dispensación | — |  |
| 260 | `rxVerify.patient` | Patient | Paciente | — |  |
| 261 | `rxVerify.revoked` | This prescription is no longer valid. | Esta receta ya no es válida. | — |  |
| 262 | `rxVerify.superseded` | This prescription was replaced by a newer version. Ask the clinic for the current copy. | Esta receta fue reemplazada por una versión más reciente. Solicite la copia vigente a la clínica. | — |  |
| 263 | `rxVerify.tooMany` | Too many attempts. Please wait a few minutes and try again. | Demasiados intentos. Espere unos minutos e intente de nuevo. | — |  |
| 264 | `rxVerify.v_AMBER` | Caution | Precaución | — |  |
| 265 | `rxVerify.v_GREEN` | Passed | Superada | — |  |
| 266 | `rxVerify.v_RED` | Failed | Fallida | — |  |
| 267 | `rxVerify.v_UNKNOWN` | Not established | No establecida | — |  |
| 268 | `rxVerify.valid` | Valid prescription | Receta válida | — |  |
| 269 | `rxVerify.version` | Version {{version}} · digest {{digest}} | Versión {{version}} · resumen {{digest}} | — |  |
| 270 | `signoff.amendRxNotice` | This visit has an issued prescription (version {{n}}). Amending supersedes it: its QR code and PDF link stop verifying at once. After you sign again, version {{next}} is issued with a new QR code. | Esta consulta tiene una receta emitida (versión {{n}}). La enmienda la reemplaza: su código QR y su enlace PDF dejan de verificarse de inmediato. Después de firmar de nuevo, se emite la versión {{next}} con un código QR nuevo. | — |  |
| 271 | `signoff.amendRxPharmacy` | It was already sent out, so the pharmacy is told that version {{n}} is superseded. | Ya se había enviado, por lo que se avisa a la farmacia de que la versión {{n}} fue reemplazada. | — |  |
| 272 | `telehealth.call.prescription` | E-prescription | Receta electrónica | — |  |

### A2. Consent — 50 keys (Spanish rows)

Reviewer discipline: counsel + native Spanish reader.

| # | Source key | English text (source) | Machine text (Spanish) | Also matches | Reviewer |
| ---: | --- | --- | --- | --- | --- |
| 1 | `dataRequests.kinds.ERASURE` | Deletion | Eliminación | — |  |
| 2 | `encounters.scribe.consent` | Patient consents to ambient AI recording for this visit (Egyptian Arabic / English). | El paciente da su consentimiento para la grabación ambiental con IA en esta consulta (árabe egipcio / inglés). | — |  |
| 3 | `forms.by.GUARDIAN` | Guardian | Representante legal | — |  |
| 4 | `forms.consentNote` | Consent wording must be reviewed by your legal counsel. Patients can sign it only after you approve it with the review's reference. | El texto del consentimiento debe ser revisado por su asesor legal. Los pacientes solo podrán firmarlo después de que usted lo apruebe con la referencia de la revisión. | — |  |
| 5 | `forms.kinds.CONSENT` | Consent | Consentimiento | — |  |
| 6 | `kiorlyCom.disclosure.termsSummary` | Commission terms summary | Resumen de las condiciones de comisión | — |  |
| 7 | `legal.patientPrivacyNotice` | Patient privacy notice | Aviso de privacidad para pacientes | legal |  |
| 8 | `messagingConsent.channelSms` | SMS | SMS | — |  |
| 9 | `messagingConsent.channelWhatsapp` | WhatsApp | WhatsApp | — |  |
| 10 | `messagingConsent.hint` | Transactional messages include appointment reminders. Marketing covers recall campaigns. Patients can reply STOP or إلغاء on WhatsApp to opt out. | Los mensajes transaccionales incluyen los recordatorios de citas. El marketing abarca las campañas de seguimiento. Los pacientes pueden responder STOP (o su equivalente en árabe) en WhatsApp para dejar de recibir mensajes. | — |  |
| 11 | `messagingConsent.purposeMarketing` | Marketing &amp; recalls | Marketing y seguimiento | — |  |
| 12 | `messagingConsent.purposeTransactional` | Transactional (reminders) | Transaccionales (recordatorios) | — |  |
| 13 | `messagingConsent.title` | Messaging consent | Consentimiento de mensajería | — |  |
| 14 | `nurse.errors.CONSENT_REQUIRED` | The patient has not consented to share this. | El paciente no ha dado su consentimiento para compartir esto. | — |  |
| 15 | `nurse.family.consent` | Agrees to WhatsApp visit updates | Acepta los mensajes de WhatsApp sobre las visitas | — |  |
| 16 | `nurse.family.consentSaved` | Consent saved. | Consentimiento guardado. | — |  |
| 17 | `nurse.family.privacy` | The message contains only a link: no names, no clinical details. The summary page shows the nurse's first name, the date and the tasks done. Contacts must consent first. | El mensaje contiene solo un enlace: sin nombres ni detalles clínicos. La página de resumen muestra el nombre de pila del enfermero / de la enfermera, la fecha y las tareas realizadas. Los contactos deben dar su consentimiento primero. | — |  |
| 18 | `nurse.lab.block.CONSENT_REVOKED.help` | The patient withdrew consent. Do not collect or hand over; ask them to consent again. | El paciente retiró su consentimiento. No tome ni entregue la muestra; pídale que vuelva a dar su consentimiento. | — |  |
| 19 | `nurse.lab.block.CONSENT_REVOKED.title` | consent was withdrawn | se retiró el consentimiento | — |  |
| 20 | `nurse.lab.block.LAB_HANDOFF_NO_CONSENT.help` | Without the patient's consent to share lab orders, nothing can be handed to a lab. Ask the patient to give consent. | Sin el consentimiento del paciente para compartir órdenes de laboratorio, no se puede entregar nada a un laboratorio. Pida al paciente que dé su consentimiento. | — |  |
| 21 | `nurse.lab.block.LAB_HANDOFF_NO_CONSENT.title` | patient has not consented | el paciente no ha dado su consentimiento | — |  |
| 22 | `nurse.lab.consentNote` | The patient's consent to share lab orders with a lab is checked automatically. Without it nothing is handed over. | El consentimiento del paciente para compartir órdenes de laboratorio con un laboratorio se comprueba automáticamente. Sin él, no se entrega nada. | — |  |
| 23 | `operations.docCategoryConsent` | Consent | Consentimiento | — |  |
| 24 | `opsDepth.consentRevoked` | consent revoked | consentimiento revocado | — |  |
| 25 | `patientConsent.ai` | AI processing | Tratamiento con IA | — |  |
| 26 | `patientConsent.data` | Data processing | Tratamiento de datos | — |  |
| 27 | `patientConsent.granted` | Granted | Otorgado | — |  |
| 28 | `patientConsent.header` | Consent status | Estado del consentimiento | — |  |
| 29 | `patientConsent.marketing` | Marketing messages | Mensajes de marketing | — |  |
| 30 | `patientConsent.marketplace` | Marketplace sharing | Uso compartido en el marketplace | — |  |
| 31 | `patientConsent.missing` | Missing | Falta | — |  |
| 32 | `prearrival.consentDone` | Consent signed | Consentimiento firmado | — |  |
| 33 | `prearrival.signConsent` | I agree to be seen at this visit | Acepto ser atendido en esta visita | — |  |
| 34 | `privacy.exportCta` | Request export | Solicitar exportación | — |  |
| 35 | `privacy.exportHint` | Download patients, encounters and invoices as CSV (available while suspended). | Descargue pacientes, consultas y facturas en CSV (disponible mientras la cuenta está suspendida). | — |  |
| 36 | `privacy.exportTitle` | Export clinic data | Exportar datos de la clínica | — |  |
| 37 | `privacy.offboardingHint` | Cancel → 30-day retention → deletion. Legal hold pauses deletion. | Cancelación → retención de 30 días → eliminación. Una retención legal pausa la eliminación. | — |  |
| 38 | `privacy.offboardingTitle` | Offboarding | Baja del servicio | — |  |
| 39 | `privacy.title` | Data &amp; privacy | Datos y privacidad | — |  |
| 40 | `recordShareConsent.hint` | Only scopes the patient turns on are shared after a signed visit. Revoking stops future sharing and asks Kiorly to delete prior copies. | Solo se comparten los ámbitos que el paciente activa después de una consulta firmada. Al revocar, se detiene el uso compartido futuro y se pide a Kiorly que elimine las copias anteriores. | — |  |
| 41 | `recordShareConsent.scopeLabResults` | Lab results | Resultados de laboratorio | clinical |  |
| 42 | `recordShareConsent.scopeOtherClinics` | Share with other clinics | Compartir con otras clínicas | — |  |
| 43 | `recordShareConsent.scopePrescriptions` | Prescriptions | Recetas | clinical |  |
| 44 | `recordShareConsent.scopeRadiologyReferrals` | Radiology referrals | Derivaciones a radiología | clinical |  |
| 45 | `recordShareConsent.scopeVisitSummary` | Visit summary | Resumen de la consulta | — |  |
| 46 | `recordShareConsent.title` | Kiorly marketplace patient app sharing | Uso compartido con la aplicación para pacientes del marketplace de Kiorly | — |  |
| 47 | `reschedule.privacyFooter` | By rescheduling you acknowledge our | Al cambiar su cita, usted reconoce nuestra | — |  |
| 48 | `rxShare.errorConsent` | The patient has not agreed to receive WhatsApp messages. | El paciente no aceptó recibir mensajes de WhatsApp. | clinical |  |
| 49 | `rxShare.handoffNoConsent` | The patient has not consented to share prescriptions with a pharmacy. | El paciente no dio su consentimiento para compartir recetas con una farmacia. | clinical |  |
| 50 | `signup.patientPrivacyFooter` | Patients: read our | Pacientes: lean nuestro | — |  |

### A3. Financial — 597 keys (Spanish rows)

Reviewer discipline: finance + native Spanish reader.

| # | Source key | English text (source) | Machine text (Spanish) | Also matches | Reviewer |
| ---: | --- | --- | --- | --- | --- |
| 1 | `admin.auditField.downPayment` | Down payment | Anticipo | — |  |
| 2 | `admin.auditField.feeCurrency` | Currency | Moneda | — |  |
| 3 | `admin.auditField.invoiceCount` | Invoices | Facturas | — |  |
| 4 | `admin.billing.cancel` | Cancel at period end | Cancelar al final del período | — |  |
| 5 | `admin.billing.cancelScheduled` | Cancellation scheduled for period end | Cancelación programada para el final del período | — |  |
| 6 | `admin.billing.cancelsAtPeriodEnd` | Cancels at period end | Se cancela al final del período | — |  |
| 7 | `admin.billing.changePlan` | Change plan | Cambiar de plan | — |  |
| 8 | `admin.billing.comparePlans` | Compare &amp; preview | Comparar y previsualizar | — |  |
| 9 | `admin.billing.confirmChange` | Confirm change | Confirmar el cambio | — |  |
| 10 | `admin.billing.effectiveAt` | Takes effect | Entra en vigor | — |  |
| 11 | `admin.billing.guarantee.baseline` | Baseline no-show rate {{rate}}% ({{noShows}} / {{appointments}} visits) | Tasa base de inasistencias {{rate}}% ({{noShows}} / {{appointments}} consultas) | — |  |
| 12 | `admin.billing.guarantee.dayIndex` | Day {{day}} since activation | Día {{day}} desde la activación | — |  |
| 13 | `admin.billing.guarantee.evaluation` | Later period {{rate}}% — reduction {{reduction}}% (target {{target}}%) | Período posterior {{rate}}% — reducción {{reduction}}% (objetivo {{target}}%) | — |  |
| 14 | `admin.billing.guarantee.granted` | Credit granted | Crédito otorgado | — |  |
| 15 | `admin.billing.guarantee.hint` | Cut no-shows by the target rate after activation, or earn free subscription months. Off unless your market enables it. | Reduzca las inasistencias según la tasa objetivo tras la activación, o gane meses de suscripción gratis. Desactivada salvo que su mercado la habilite. | — |  |
| 16 | `admin.billing.guarantee.ineligible` | Not eligible | No elegible | — |  |
| 17 | `admin.billing.guarantee.met` | Target met | Objetivo cumplido | — |  |
| 18 | `admin.billing.guarantee.reward` | Reward if met: {{months}} month(s) of plan credit. | Recompensa si se cumple el objetivo: {{months}} mes(es) de crédito en el plan. | — |  |
| 19 | `admin.billing.guarantee.title` | No-show guarantee | Garantía de inasistencias | — |  |
| 20 | `admin.billing.guarantee.tracking` | Tracking | En seguimiento | — |  |
| 21 | `admin.billing.guarantee.waitingEval` | Evaluation window still open — keep reminders and deposits on. | La ventana de evaluación sigue abierta — mantenga activos los recordatorios y los anticipos. | — |  |
| 22 | `admin.billing.hint` | Your organization's Kiorly subscription, trial, and seat count. | La suscripción a Kiorly de su organización, la prueba y el número de puestos. | — |  |
| 23 | `admin.billing.interval` | Interval | Periodicidad | — |  |
| 24 | `admin.billing.invoices.addCard` | Add card (hosted) | Agregar tarjeta (página segura) | — |  |
| 25 | `admin.billing.invoices.cardSession` | Complete card entry in the secure Paymob window | Complete los datos de la tarjeta en la ventana segura de Paymob | — |  |
| 26 | `admin.billing.invoices.chargeCard` | Charge default card | Cargar a la tarjeta predeterminada | — |  |
| 27 | `admin.billing.invoices.detail` | Details | Detalles | — |  |
| 28 | `admin.billing.invoices.detailTitle` | Invoice details | Detalles de la factura | — |  |
| 29 | `admin.billing.invoices.due` | Due date | Fecha de vencimiento | — |  |
| 30 | `admin.billing.invoices.empty` | No Kiorly invoices yet. | Aún no hay facturas de Kiorly. | — |  |
| 31 | `admin.billing.invoices.fawryCode` | Fawry reference | Referencia de Fawry | — |  |
| 32 | `admin.billing.invoices.getFawryCode` | Get Fawry code | Obtener el código de Fawry | — |  |
| 33 | `admin.billing.invoices.hint` | SaaS subscription and platform charges from Kiorly — not patient clinic invoices. | Suscripción SaaS y cargos de plataforma de Kiorly — no son las facturas de clínica de los pacientes. | — |  |
| 34 | `admin.billing.invoices.loadError` | Could not load Kiorly invoices. | No se pudieron cargar las facturas de Kiorly. | — |  |
| 35 | `admin.billing.invoices.methodBank` | Bank transfer | Transferencia bancaria | — |  |
| 36 | `admin.billing.invoices.methodCard` | Saved card | Tarjeta guardada | — |  |
| 37 | `admin.billing.invoices.methodFawry` | Fawry | Fawry | — |  |
| 38 | `admin.billing.invoices.methodInstapay` | InstaPay | InstaPay | — |  |
| 39 | `admin.billing.invoices.noSettlementSummary` | No settlement summary on this invoice. | Esta factura no tiene resumen de liquidación. | — |  |
| 40 | `admin.billing.invoices.number` | Number | Número | — |  |
| 41 | `admin.billing.invoices.paid` | Payment recorded | Pago registrado | — |  |
| 42 | `admin.billing.invoices.pay` | Pay | Pagar | — |  |
| 43 | `admin.billing.invoices.payMethod` | Payment method | Método de pago | — |  |
| 44 | `admin.billing.invoices.payPending` | Payment initiated | Pago iniciado | — |  |
| 45 | `admin.billing.invoices.payTitle` | Pay invoice | Pagar la factura | — |  |
| 46 | `admin.billing.invoices.payUnderReview` | Payment submitted for review | Pago enviado para revisión | — |  |
| 47 | `admin.billing.invoices.pdf` | PDF | PDF | — |  |
| 48 | `admin.billing.invoices.pdfError` | Could not open PDF | No se pudo abrir el PDF | — |  |
| 49 | `admin.billing.invoices.period` | Period | Período | — |  |
| 50 | `admin.billing.invoices.proof` | Upload proof | Subir comprobante | — |  |
| 51 | `admin.billing.invoices.status` | Status | Estado | — |  |
| 52 | `admin.billing.invoices.status_DRAFT` | Draft | Borrador | — |  |
| 53 | `admin.billing.invoices.status_ISSUED` | Issued | Emitida | — |  |
| 54 | `admin.billing.invoices.status_PAID` | Paid | Pagada | — |  |
| 55 | `admin.billing.invoices.status_PARTIALLY_PAID` | Partially paid | Pagada parcialmente | — |  |
| 56 | `admin.billing.invoices.status_UNCOLLECTIBLE` | Uncollectible | Incobrable | — |  |
| 57 | `admin.billing.invoices.status_VOID` | Void | Anulada | — |  |
| 58 | `admin.billing.invoices.title` | Kiorly invoices | Facturas de Kiorly | — |  |
| 59 | `admin.billing.invoices.total` | Total | Total | — |  |
| 60 | `admin.billing.invoices.underReview` | Under review | En revisión | — |  |
| 61 | `admin.billing.invoices.underReviewBanner` | Payment under review — dunning paused | Pago en revisión — cobranza en pausa | — |  |
| 62 | `admin.billing.kiorly.allStatuses` | All statuses | Todos los estados | — |  |
| 63 | `admin.billing.kiorly.colAmount` | Amount | Importe | — |  |
| 64 | `admin.billing.kiorly.colDate` | Date | Fecha | — |  |
| 65 | `admin.billing.kiorly.colDoctor` | Doctor | Médico | — |  |
| 66 | `admin.billing.kiorly.colPatient` | Patient | Paciente | — |  |
| 67 | `admin.billing.kiorly.colStatus` | Status | Estado | — |  |
| 68 | `admin.billing.kiorly.dispute` | Dispute | Disputar | — |  |
| 69 | `admin.billing.kiorly.disputeDialogTitle` | Dispute this charge | Disputar este cargo | — |  |
| 70 | `admin.billing.kiorly.disputeNote` | Note (optional) | Nota (opcional) | — |  |
| 71 | `admin.billing.kiorly.disputeOpened` | Dispute submitted | Disputa enviada | — |  |
| 72 | `admin.billing.kiorly.disputeReason` | Reason | Motivo | — |  |
| 73 | `admin.billing.kiorly.disputeReason_DID_NOT_ATTEND` | Did not attend | Inasistencia a la cita | — |  |
| 74 | `admin.billing.kiorly.disputeReason_DUPLICATE` | Duplicate charge | Cargo duplicado | — |  |
| 75 | `admin.billing.kiorly.disputeReason_EXISTING_PATIENT` | Existing patient | Paciente existente | — |  |
| 76 | `admin.billing.kiorly.disputeReason_OTHER` | Other | Otro | — |  |
| 77 | `admin.billing.kiorly.disputeStatus_APPROVED` | Approved | Aprobada | — |  |
| 78 | `admin.billing.kiorly.disputeStatus_AUTO_APPROVED` | Auto-approved | Aprobada automáticamente | — |  |
| 79 | `admin.billing.kiorly.disputeStatus_OPEN` | Dispute pending review | Disputa pendiente de revisión | — |  |
| 80 | `admin.billing.kiorly.disputeStatus_REJECTED` | Rejected | Rechazada | — |  |
| 81 | `admin.billing.kiorly.disputeSubmit` | Submit dispute | Enviar disputa | — |  |
| 82 | `admin.billing.kiorly.empty` | No Kiorly charges in this period. | No hay cargos de Kiorly en este período. | — |  |
| 83 | `admin.billing.kiorly.filterStatus` | Status | Estado | — |  |
| 84 | `admin.billing.kiorly.freeProgress.freeBadge` | Free this month | Gratis este mes | — |  |
| 85 | `admin.billing.kiorly.freeProgress.freeCopy` | Kiorly is free this month — Kiorly marketplace covered your plan. | Kiorly es gratis este mes — Kiorly marketplace cubrió su plan. | — |  |
| 86 | `admin.billing.kiorly.freeProgress.hint` | Kiorly marketplace commission from attended new patients offsets your Kiorly subscription this month. | La comisión de Kiorly marketplace por pacientes nuevos atendidos compensa su suscripción a Kiorly este mes. | — |  |
| 87 | `admin.billing.kiorly.freeProgress.loadError` | Could not load Kiorly progress. | No se pudo cargar el progreso de Kiorly. | — |  |
| 88 | `admin.billing.kiorly.freeProgress.noTarget` | {{attended}} Kiorly marketplace patients attended · subscription covered by commission when fees add up. | {{attended}} pacientes de Kiorly marketplace atendidos · suscripción cubierta por la comisión cuando las tarifas se acumulan. | — |  |
| 89 | `admin.billing.kiorly.freeProgress.period` | Period {{period}} | Período {{period}} | — |  |
| 90 | `admin.billing.kiorly.freeProgress.ringCopy` | {{attended}} of {{target}} Kiorly marketplace patients · {{still}} more and Kiorly is free this month | {{attended}} de {{target}} pacientes de Kiorly marketplace · {{still}} más y Kiorly es gratis este mes | — |  |
| 91 | `admin.billing.kiorly.freeProgress.title` | Kiorly marketplace — Kiorly is free | Kiorly marketplace — Kiorly es gratis | — |  |
| 92 | `admin.billing.kiorly.hint` | Attended new-patient bookings from Kiorly — frozen at check-in. Dispute before the deadline if needed. | Reservas de pacientes nuevos de Kiorly atendidas — se fijan al registrar la llegada. Dispute antes de la fecha límite si es necesario. | — |  |
| 93 | `admin.billing.kiorly.liteFees.carried` | Carried forward from earlier months | Arrastrado de meses anteriores | — |  |
| 94 | `admin.billing.kiorly.liteFees.fees` | Kiorly marketplace fees this month | Tarifas de Kiorly marketplace de este mes | — |  |
| 95 | `admin.billing.kiorly.liteFees.hint` | Lite has no subscription. You only pay commission on attended new Kiorly marketplace patients. | Lite no tiene suscripción. Solo paga comisión por los pacientes nuevos de Kiorly marketplace atendidos. | — |  |
| 96 | `admin.billing.kiorly.liteFees.loadError` | Could not load Kiorly marketplace fees. | No se pudieron cargar las tarifas de Kiorly marketplace. | — |  |
| 97 | `admin.billing.kiorly.liteFees.minInvoice` | We only send an invoice once the total reaches {{amount}} {{currency}}. | Solo enviamos una factura cuando el total alcanza {{amount}} {{currency}}. | — |  |
| 98 | `admin.billing.kiorly.liteFees.noSubscription` | No subscription fee on Lite — Kiorly marketplace fees only. | Lite no tiene cuota de suscripción — solo tarifas de Kiorly marketplace. | — |  |
| 99 | `admin.billing.kiorly.liteFees.patients` | {{count}} attended new Kiorly marketplace patient(s) | {{count}} paciente(s) nuevo(s) de Kiorly marketplace atendido(s) | — |  |
| 100 | `admin.billing.kiorly.liteFees.projected` | Total so far | Total hasta ahora | — |  |
| 101 | `admin.billing.kiorly.liteFees.title` | Kiorly marketplace fees this month | Tarifas de Kiorly marketplace de este mes | — |  |
| 102 | `admin.billing.kiorly.liteFees.willCarry` | Below the minimum — {{amount}} {{currency}} carries into next month. | Por debajo del mínimo — {{amount}} {{currency}} pasan al mes siguiente. | — |  |
| 103 | `admin.billing.kiorly.liteFees.willInvoice` | An invoice will be issued at month end. | Se emitirá una factura a fin de mes. | — |  |
| 104 | `admin.billing.kiorly.loadError` | Could not load Kiorly charges. | No se pudieron cargar los cargos de Kiorly. | — |  |
| 105 | `admin.billing.kiorly.period` | Period (YYYY-MM) | Período (AAAA-MM) | — |  |
| 106 | `admin.billing.kiorly.referral.code` | Your code | Su código | clinical |  |
| 107 | `admin.billing.kiorly.referral.copied` | Link copied | Enlace copiado | clinical |  |
| 108 | `admin.billing.kiorly.referral.hint` | Share your link — when they finish their first paid month, you both get one month of plan credit. | Comparta su enlace — cuando su colega termine su primer mes de pago, ambos recibirán un mes de crédito en el plan. | clinical |  |
| 109 | `admin.billing.kiorly.referral.loadError` | Could not load referral hub. | No se pudo cargar el centro de referidos. | clinical |  |
| 110 | `admin.billing.kiorly.referral.off` | Referral codes are currently switched off for your organization. | Los códigos de referido están desactivados actualmente para su organización. | clinical |  |
| 111 | `admin.billing.kiorly.referral.shareWhatsApp` | Share on WhatsApp | Compartir por WhatsApp | clinical |  |
| 112 | `admin.billing.kiorly.referral.stats` | {{rewarded}} rewarded · {{pending}} pending | {{rewarded}} con recompensa · {{pending}} pendiente(s) | clinical |  |
| 113 | `admin.billing.kiorly.referral.title` | Invite a colleague | Invitar a un colega | clinical |  |
| 114 | `admin.billing.kiorly.referral.whatsAppShare` | Join Kiorly with my referral link: {{link}} | Únase a Kiorly con mi enlace de referido: {{link}} | clinical |  |
| 115 | `admin.billing.kiorly.status_BILLED` | Billed | Facturado | — |  |
| 116 | `admin.billing.kiorly.status_CONFIRMED` | Confirmed | Confirmado | — |  |
| 117 | `admin.billing.kiorly.status_DISPUTED` | Disputed | Disputado | — |  |
| 118 | `admin.billing.kiorly.status_PENDING` | Pending | Pendiente | — |  |
| 119 | `admin.billing.kiorly.status_REVERSED` | Reversed | Revertido | — |  |
| 120 | `admin.billing.kiorly.status_WAIVED` | Waived | Condonado | — |  |
| 121 | `admin.billing.kiorly.title` | Kiorly marketplace commission charges | Comisiones de Kiorly marketplace | — |  |
| 122 | `admin.billing.nextInvoice` | Next invoice preview | Vista previa de la próxima factura | — |  |
| 123 | `admin.billing.none` | No subscription on file. | No hay ninguna suscripción registrada. | — |  |
| 124 | `admin.billing.periodEnd` | Current period ends | Fin del período actual | — |  |
| 125 | `admin.billing.periodEndChange` | At period end | Al final del período | — |  |
| 126 | `admin.billing.plan` | Plan | Plan | — |  |
| 127 | `admin.billing.planChanged` | Plan updated | Plan actualizado | — |  |
| 128 | `admin.billing.preview` | Preview | Vista previa | — |  |
| 129 | `admin.billing.previewReady` | Preview ready — confirm to apply | Vista previa lista — confirme para aplicar | — |  |
| 130 | `admin.billing.prorationCharge` | Charge for new plan | Cargo por el nuevo plan | — |  |
| 131 | `admin.billing.prorationCredit` | Credit for unused time | Crédito por el tiempo no utilizado | — |  |
| 132 | `admin.billing.prorationDue` | Due today (prorated) | A pagar hoy (prorrateado) | — |  |
| 133 | `admin.billing.referral.code` | Your code | Su código | clinical |  |
| 134 | `admin.billing.referral.copied` | Link copied | Enlace copiado | clinical |  |
| 135 | `admin.billing.referral.off` | Referral codes are currently switched off for your organization. | Los códigos de referido están desactivados actualmente para su organización. | clinical |  |
| 136 | `admin.billing.referral.shareWhatsApp` | Share on WhatsApp | Compartir por WhatsApp | clinical |  |
| 137 | `admin.billing.referral.stats` | {{rewarded}} rewarded · {{pending}} pending | {{rewarded}} con recompensa · {{pending}} pendiente(s) | clinical |  |
| 138 | `admin.billing.referral.title` | Invite a colleague | Invitar a un colega | clinical |  |
| 139 | `admin.billing.seats` | Clinician seats | Puestos de profesional de la salud | — |  |
| 140 | `admin.billing.statements.addons` | Add-ons | Complementos | — |  |
| 141 | `admin.billing.statements.amountDue` | Amount due | Importe pendiente | — |  |
| 142 | `admin.billing.statements.carryIn` | Carried forward from prior periods | Arrastrado de períodos anteriores | — |  |
| 143 | `admin.billing.statements.commissionTotal` | Commission total | Total de comisiones | — |  |
| 144 | `admin.billing.statements.credits` | Credits used | Créditos utilizados | — |  |
| 145 | `admin.billing.statements.date` | Date | Fecha | — |  |
| 146 | `admin.billing.statements.detailTitle` | Statement {{period}} | Estado de cuenta {{period}} | — |  |
| 147 | `admin.billing.statements.doctor` | Doctor | Médico | — |  |
| 148 | `admin.billing.statements.empty` | No monthly statements yet. | Aún no hay estados de cuenta mensuales. | — |  |
| 149 | `admin.billing.statements.fee` | Fee | Tarifa | — |  |
| 150 | `admin.billing.statements.hint` | Exactly why you paid what you paid: subscription, Kiorly marketplace patients, offset, credits and VAT for each month. | El detalle exacto de lo que pagó: suscripción, pacientes de Kiorly marketplace, compensación, créditos e IVA de cada mes. | — |  |
| 151 | `admin.billing.statements.invoice` | Invoice | Factura | — |  |
| 152 | `admin.billing.statements.loadError` | Could not load monthly statements. | No se pudieron cargar los estados de cuenta mensuales. | — |  |
| 153 | `admin.billing.statements.mismatch` | Statement does not reconcile with the invoice — contact Kiorly support. | El estado de cuenta no concuerda con la factura — comuníquese con el soporte de Kiorly. | — |  |
| 154 | `admin.billing.statements.netPayable` | Net payable | Neto a pagar | — |  |
| 155 | `admin.billing.statements.noPatients` | No Kiorly marketplace patients this period. | No hay pacientes de Kiorly marketplace en este período. | — |  |
| 156 | `admin.billing.statements.noPayments` | No payments recorded. | No hay pagos registrados. | — |  |
| 157 | `admin.billing.statements.offset` | Offset (higher-of, never both) | Compensación (el mayor de los dos, nunca ambos) | — |  |
| 158 | `admin.billing.statements.other` | Other adjustments | Otros ajustes | — |  |
| 159 | `admin.billing.statements.paid` | Paid | Pagado | — |  |
| 160 | `admin.billing.statements.patient` | Patient | Paciente | — |  |
| 161 | `admin.billing.statements.patients` | Kiorly marketplace patients ({{count}}) | Pacientes de Kiorly marketplace ({{count}}) | — |  |
| 162 | `admin.billing.statements.payments` | Payments | Pagos | — |  |
| 163 | `admin.billing.statements.pdf` | PDF (EN + AR) | PDF (EN + AR) | — |  |
| 164 | `admin.billing.statements.pdfError` | Could not open the statement PDF | No se pudo abrir el PDF del estado de cuenta | — |  |
| 165 | `admin.billing.statements.period` | Period | Período | — |  |
| 166 | `admin.billing.statements.prepaid` | Prepaid period | Período prepagado | — |  |
| 167 | `admin.billing.statements.preview` | Preview — not yet invoiced | Vista previa — aún sin facturar | — |  |
| 168 | `admin.billing.statements.seats` | Extra clinician seats | Puestos adicionales de profesional de la salud | — |  |
| 169 | `admin.billing.statements.status` | Status | Estado | — |  |
| 170 | `admin.billing.statements.subscription` | Subscription | Suscripción | — |  |
| 171 | `admin.billing.statements.subtotal` | Subtotal | Subtotal | — |  |
| 172 | `admin.billing.statements.title` | Monthly statements | Estados de cuenta mensuales | — |  |
| 173 | `admin.billing.statements.total` | Total | Total | — |  |
| 174 | `admin.billing.statements.totalLabel` | Total | Total | — |  |
| 175 | `admin.billing.statements.usage` | Usage overage | Exceso de uso | — |  |
| 176 | `admin.billing.statements.vat` | VAT ({{rate}}%) | IVA ({{rate}}%) | — |  |
| 177 | `admin.billing.statements.view` | View | Ver | — |  |
| 178 | `admin.billing.statements.wallet` | Wallet balance | Saldo del monedero | — |  |
| 179 | `admin.billing.title` | Plan &amp; billing | Plan y facturación | — |  |
| 180 | `admin.billing.trialDaysLeft` | {{count}} day(s) left in trial | {{count}} día(s) restante(s) de prueba | — |  |
| 181 | `admin.billing.trialEnded` | Trial ended | Prueba finalizada | — |  |
| 182 | `admin.billing.usage.hint` | WhatsApp messages and AI assistant requests vs your plan limits. At 100%, WhatsApp reminders pause until you upgrade or buy a pack. | Mensajes de WhatsApp y solicitudes del asistente de IA frente a los límites de su plan. Al llegar al 100%, los recordatorios por WhatsApp se pausan hasta que mejore su plan o compre un paquete. | — |  |
| 183 | `admin.billing.usage.loadError` | Could not load usage meters. | No se pudieron cargar los medidores de uso. | — |  |
| 184 | `admin.billing.usage.metric.AI_ASSISTANT_REQUESTS` | AI assistant requests | Solicitudes del asistente de IA | — |  |
| 185 | `admin.billing.usage.metric.WHATSAPP_MESSAGES` | WhatsApp messages | Mensajes de WhatsApp | — |  |
| 186 | `admin.billing.usage.period` | Period {{period}} | Período {{period}} | — |  |
| 187 | `admin.billing.usage.title` | Monthly usage | Uso mensual | — |  |
| 188 | `admin.billing.usage.whatsappPaused` | WhatsApp quota reached — reminders are paused. Upgrade your plan or buy a message pack. | Se alcanzó la cuota de WhatsApp — los recordatorios están en pausa. Mejore su plan o compre un paquete de mensajes. | — |  |
| 189 | `admin.billing.wallet.amount` | Amount | Importe | — |  |
| 190 | `admin.billing.wallet.balance` | Available balance | Saldo disponible | — |  |
| 191 | `admin.billing.wallet.date` | Date | Fecha | — |  |
| 192 | `admin.billing.wallet.empty` | No credit activity yet. | Aún no hay actividad de créditos. | — |  |
| 193 | `admin.billing.wallet.expiresOn` | Expires {{date}} | Vence el {{date}} | — |  |
| 194 | `admin.billing.wallet.hint` | Kiorly SaaS billing credits (promos, referrals, goodwill). Consumed against subscription invoices. | Créditos de facturación de Kiorly SaaS (promociones, referidos, cortesías). Se aplican a las facturas de suscripción. | — |  |
| 195 | `admin.billing.wallet.ledger` | Ledger | Libro mayor | — |  |
| 196 | `admin.billing.wallet.loadError` | Could not load credit wallet. | No se pudo cargar el monedero de créditos. | — |  |
| 197 | `admin.billing.wallet.reason` | Reason | Motivo | — |  |
| 198 | `admin.billing.wallet.remaining` | Remaining | Restante | — |  |
| 199 | `admin.billing.wallet.title` | Credit wallet | Monedero de créditos | — |  |
| 200 | `admin.billing.wallet.type` | Type | Tipo | — |  |
| 201 | `admin.billing.wallet.upcomingExpiries` | Expiring soon | Vencen pronto | — |  |
| 202 | `admin.defaultVisitFee` | Default visit fee (encounters) | Tarifa de consulta predeterminada (atenciones) | — |  |
| 203 | `admin.featureFlag.card_payments` | Card payments | Pagos con tarjeta | — |  |
| 204 | `admin.feeAmount` | Amount (base currency) | Importe (moneda base) | — |  |
| 205 | `admin.orgInvoiceVatPercent` | VAT % on invoices | % de IVA en las facturas | — |  |
| 206 | `admin.orgTaxRegistrationNumber` | Tax registration (TRN) | Número de registro fiscal (TRN) | — |  |
| 207 | `admin.orgVatHint` | Medical services VAT from your market pack unless overridden. Saving updates all clinics for tax invoices. | IVA de servicios médicos del paquete de su mercado, salvo que se anule. Al guardar se actualizan todas las clínicas para las facturas fiscales. | — |  |
| 208 | `admin.orgVisitFeeHint` | From your country market pack unless overridden. Used when a clinic does not set its own visit fee. | Proviene del paquete de mercado de su país, salvo que se anule. Se usa cuando una clínica no define su propia tarifa de consulta. | — |  |
| 209 | `admin.paymentChannelAccount` | Account number | Número de cuenta | — |  |
| 210 | `admin.paymentChannelAdd` | Add payment channel | Agregar canal de pago | — |  |
| 211 | `admin.paymentChannelAddAction` | Add channel | Agregar canal | — |  |
| 212 | `admin.paymentChannelContactHint` | Provide at least an account number or a mobile number. | Indique al menos un número de cuenta o un número de celular. | — |  |
| 213 | `admin.paymentChannelContactRequired` | Enter an account number and/or a mobile number | Ingrese un número de cuenta y/o un número de celular | — |  |
| 214 | `admin.paymentChannelCreated` | Payment channel added | Canal de pago agregado | — |  |
| 215 | `admin.paymentChannelFiscalCode` | Receipt code | Código del recibo | — |  |
| 216 | `admin.paymentChannelKey` | Channel ID | ID del canal | — |  |
| 217 | `admin.paymentChannelMobile` | Mobile number | Número de celular | — |  |
| 218 | `admin.paymentChannelName` | Name | Nombre | — |  |
| 219 | `admin.paymentChannelNameRequired` | Enter a payment channel name | Ingrese un nombre para el canal de pago | — |  |
| 220 | `admin.paymentChannelReferencePattern` | Transaction reference format (regex) | Formato de la referencia de transacción (regex) | — |  |
| 221 | `admin.paymentChannelReferenceRequired` | Enter a reference format (regex) | Ingrese un formato de referencia (regex) | — |  |
| 222 | `admin.paymentChannelRemoved` | Payment channel removed | Canal de pago eliminado | — |  |
| 223 | `admin.paymentChannelsEmpty` | No custom channels yet. | Aún no hay canales personalizados. | — |  |
| 224 | `admin.paymentChannelsHint` | Custom transfer options for front desk and billing. Market defaults (InstaPay, Fawry) still apply when enabled. | Opciones de transferencia personalizadas para recepción y facturación. Los valores predeterminados del mercado (InstaPay, Fawry) se siguen aplicando cuando están habilitados. | — |  |
| 225 | `admin.paymentChannelsTitle` | Payment channels | Canales de pago | — |  |
| 226 | `admin.saveFee` | Save | Guardar | — |  |
| 227 | `appointments.invalidFee` | Enter a valid non-negative scheduled fee. | Ingrese una tarifa programada válida, no negativa. | — |  |
| 228 | `appointments.scheduledFee` | Scheduled fee ({{currency}}) | Tarifa programada ({{currency}}) | — |  |
| 229 | `appointments.scheduledFeeHiddenRole` | Scheduled fees use organization defaults for your role. An administrator can enable fee fields per user. | Las tarifas programadas usan los valores por defecto de la organización para su rol. Un administrador puede activar los campos de tarifa por usuario. | — |  |
| 230 | `appointments.scheduledFeeHint` | If an open encounter is linked, saving also updates that encounter visit fee. | Si hay un encuentro abierto vinculado, al guardar también se actualiza la tarifa de consulta de ese encuentro. | — |  |
| 231 | `appointments.scheduledFeePaymentHint` | Choose how the patient will pay the scheduled fee. Transfer channel bookings must be collected (with receipt) before the visit is completed. | Elija cómo pagará el paciente la tarifa programada. Las reservas por canal de transferencia deben cobrarse (con recibo) antes de completar la consulta. | — |  |
| 232 | `bgCs.subscription` | Subscription status | Estado de la suscripción | — |  |
| 233 | `claims.queueSettlement` | Settlement | Liquidación | — |  |
| 234 | `depositBadge.label` | Deposit | Anticipo | — |  |
| 235 | `depositBadge.source.CLINIC` | at clinic | en la clínica | — |  |
| 236 | `depositBadge.source.KIORLY_PAY` | Kiorly Pay | Kiorly Pay | — |  |
| 237 | `depositBadge.source.PAYMENT_LINK` | payment link | enlace de pago | — |  |
| 238 | `depositBadge.status.APPLIED` | applied | aplicado | — |  |
| 239 | `depositBadge.status.CANCELLED` | link cancelled | enlace cancelado | — |  |
| 240 | `depositBadge.status.EXPIRED` | link expired | enlace caducado | — |  |
| 241 | `depositBadge.status.FORFEITED` | forfeited | retenido | — |  |
| 242 | `depositBadge.status.HELD` | paid | pagado | — |  |
| 243 | `depositBadge.status.PENDING` | awaiting payment | pendiente de pago | — |  |
| 244 | `depositBadge.status.RELEASED` | refunded | reembolsado | — |  |
| 245 | `depositPanel.amount` | Deposit amount | Importe del anticipo | — |  |
| 246 | `depositPanel.ask` | Ask for a deposit | Solicitar un anticipo | — |  |
| 247 | `depositPanel.awaiting` | Payment link sent — awaiting payment until | Enlace de pago enviado — pendiente de pago hasta | — |  |
| 248 | `depositPanel.confirmPaid` | Confirm payment | Confirmar pago | — |  |
| 249 | `depositPanel.copy` | Copy link | Copiar enlace | — |  |
| 250 | `depositPanel.dialogHint` | The patient gets the link on WhatsApp. Unpaid links expire per the clinic deposit policy. | El paciente recibe el enlace por WhatsApp. Los enlaces sin pagar caducan según la política de anticipos de la clínica. | — |  |
| 251 | `depositPanel.dialogTitle` | Send a deposit payment link | Enviar un enlace de pago de anticipo | — |  |
| 252 | `depositPanel.markPaid` | Mark as paid | Marcar como pagado | — |  |
| 253 | `depositPanel.markPaidTitle` | Confirm deposit payment | Confirmar el pago del anticipo | — |  |
| 254 | `depositPanel.notSent` | Not sent — copy the link and share it with the patient | No enviado — copie el enlace y compártalo con el paciente | — |  |
| 255 | `depositPanel.providerAuto` | Let Kiorly choose | Dejar que Kiorly elija | — |  |
| 256 | `depositPanel.providerClinic` | Pay the clinic (InstaPay / transfer) | Pagar a la clínica (InstaPay / transferencia) | — |  |
| 257 | `depositPanel.reason.APPOINTMENT_TYPE` | appointment type | tipo de cita | — |  |
| 258 | `depositPanel.reason.MANUAL` | asked by the clinic | solicitado por la clínica | — |  |
| 259 | `depositPanel.reason.NO_SHOWS` | previous no-shows | inasistencias previas a la cita | — |  |
| 260 | `depositPanel.reason.PATIENT_FLAG` | patient flagged | paciente marcado | — |  |
| 261 | `depositPanel.reason.RISK_SCORE` | high no-show risk | riesgo alto de inasistencia a la cita | — |  |
| 262 | `depositPanel.reference` | Transaction reference | Referencia de la transacción | — |  |
| 263 | `depositPanel.required` | Deposit required | Anticipo requerido | — |  |
| 264 | `depositPanel.resend` | Send a new link | Enviar un enlace nuevo | — |  |
| 265 | `depositPanel.routeHint` | Routing through Kiorly Pay: this deposit would go to | Enrutamiento mediante Kiorly Pay: este anticipo se destinaría a | — |  |
| 266 | `depositPanel.send` | Send link | Enviar enlace | — |  |
| 267 | `depositPanel.sendLink` | Send payment link | Enviar enlace de pago | — |  |
| 268 | `depositPanel.sentWhatsApp` | Sent on WhatsApp | Enviado por WhatsApp | — |  |
| 269 | `depositPay.afterPaying` | After paying, send the transaction reference to the clinic so they can confirm your booking. | Después de pagar, envíe la referencia de la transacción a la clínica para que confirme su reserva. | — |  |
| 270 | `depositPay.amount` | Deposit to pay | Anticipo por pagar | — |  |
| 271 | `depositPay.appointment` | Appointment | Cita | — |  |
| 272 | `depositPay.expired` | This payment link has expired. Please contact the clinic. | Este enlace de pago ha caducado. Comuníquese con la clínica. | — |  |
| 273 | `depositPay.howToPay` | How to pay | Cómo pagar | — |  |
| 274 | `depositPay.notFound` | This payment link is not valid any more. | Este enlace de pago ya no es válido. | — |  |
| 275 | `depositPay.paid` | This deposit has been received. Thank you! | Se recibió este anticipo. ¡Gracias! | — |  |
| 276 | `depositPay.payBy` | Please pay before | Pague antes de | — |  |
| 277 | `doctorStatements.addRule` | Add rule | Agregar regla | — |  |
| 278 | `doctorStatements.adjust` | Adjust | Ajustar | — |  |
| 279 | `doctorStatements.adjustAmount` | Amount (negative to deduct) | Importe (negativo para deducir) | — |  |
| 280 | `doctorStatements.adjustNote` | Reason | Motivo | — |  |
| 281 | `doctorStatements.adjustSave` | Add adjustment | Agregar ajuste | — |  |
| 282 | `doctorStatements.adjustTitle` | Adjust statement — {{name}} | Ajustar estado de cuenta — {{name}} | — |  |
| 283 | `doctorStatements.allDoctors` | All doctors | Todos los médicos | — |  |
| 284 | `doctorStatements.amount` | Amount | Importe | — |  |
| 285 | `doctorStatements.approve` | Approve | Aprobar | — |  |
| 286 | `doctorStatements.approved` | Statement approved and locked | Estado de cuenta aprobado y bloqueado | — |  |
| 287 | `doctorStatements.clinicShare` | Clinic share | Participación de la clínica | — |  |
| 288 | `doctorStatements.collected` | Collected | Cobrado | — |  |
| 289 | `doctorStatements.doctor` | Doctor | Médico | — |  |
| 290 | `doctorStatements.doctorShare` | Doctor share | Participación del médico | — |  |
| 291 | `doctorStatements.empty` | No collected revenue for this month. | No hay ingresos cobrados para este mes. | — |  |
| 292 | `doctorStatements.markPaid` | Mark paid | Marcar como pagado | — |  |
| 293 | `doctorStatements.markPaidTitle` | Record payout — {{name}} | Registrar pago — {{name}} | — |  |
| 294 | `doctorStatements.methods.CASH` | Cash | Efectivo | — |  |
| 295 | `doctorStatements.methods.CHEQUE` | Cheque | Cheque | — |  |
| 296 | `doctorStatements.methods.TRANSFER` | Bank transfer | Transferencia bancaria | — |  |
| 297 | `doctorStatements.methods.WALLET` | Wallet | Billetera | — |  |
| 298 | `doctorStatements.netPayable` | Net payable | Neto por pagar | — |  |
| 299 | `doctorStatements.paid` | Payout recorded | Pago registrado | — |  |
| 300 | `doctorStatements.payMethod` | Method | Método | — |  |
| 301 | `doctorStatements.payReference` | Reference (optional) | Referencia (opcional) | — |  |
| 302 | `doctorStatements.pdf` | Download PDF | Descargar PDF | — |  |
| 303 | `doctorStatements.percent` | Percent | Porcentaje | — |  |
| 304 | `doctorStatements.period` | Month | Mes | — |  |
| 305 | `doctorStatements.reconciliation` | Collected this month {{total}} = doctors {{attributed}} + not linked to a doctor {{unattributed}} | Cobrado este mes {{total}} = médicos {{attributed}} + sin médico asignado {{unattributed}} | — |  |
| 306 | `doctorStatements.removeRule` | Remove | Quitar | — |  |
| 307 | `doctorStatements.roomRental` | Room rental {{amount}} | Alquiler de sala {{amount}} | — |  |
| 308 | `doctorStatements.ruleType` | Type | Tipo | — |  |
| 309 | `doctorStatements.ruleTypes.FIXED_PER_VISIT` | Fixed per visit | Importe fijo por consulta | — |  |
| 310 | `doctorStatements.ruleTypes.PERCENT` | Percent of collections | Porcentaje de los cobros | — |  |
| 311 | `doctorStatements.ruleTypes.ROOM_RENTAL` | Room rental | Alquiler de sala | — |  |
| 312 | `doctorStatements.rules` | Share rules | Reglas de participación | — |  |
| 313 | `doctorStatements.rulesHint` | The most specific rule wins (doctor, then visit type, category, payer, branch). Changes apply to draft statements only. | Prevalece la regla más específica (médico, luego tipo de consulta, categoría, pagador, sucursal). Los cambios se aplican solo a los estados de cuenta en borrador. | — |  |
| 314 | `doctorStatements.status.APPROVED` | Approved | Aprobado | — |  |
| 315 | `doctorStatements.status.DRAFT` | Draft | Borrador | — |  |
| 316 | `doctorStatements.status.PAID` | Paid | Pagado | — |  |
| 317 | `doctorStatements.statusLabel` | Status | Estado | — |  |
| 318 | `doctorStatements.subtitleManage` | Revenue share per doctor from collected payments. Approve to lock a month, then record the payout. | Participación en los ingresos por médico a partir de los pagos cobrados. Apruebe para bloquear un mes y luego registre el pago. | — |  |
| 319 | `doctorStatements.subtitleOwn` | Your share of the payments collected for your visits this month. | Su participación en los pagos cobrados por sus consultas este mes. | — |  |
| 320 | `doctorStatements.title` | Doctor statements | Estados de cuenta de médicos | — |  |
| 321 | `doctorStatements.visits` | Visits | Consultas | — |  |
| 322 | `dunning.payCta` | Pay Kiorly invoice | Pagar la factura de Kiorly | — |  |
| 323 | `encounters.balanceDue` | Balance due | Importe pendiente | — |  |
| 324 | `encounters.saveVisitFee` | Save visit fee &amp; payment | Guardar tarifa y pago | — |  |
| 325 | `encounters.visitFee` | Visit fee | Tarifa de la consulta | — |  |
| 326 | `encounters.visitFeeCurrency` | Currency | Moneda | — |  |
| 327 | `encounters.visitFeeEditableHint` | Adjust the visit fee while this encounter is open. | Ajuste la tarifa de la consulta mientras este encuentro esté abierto. | — |  |
| 328 | `encounters.visitFeeHiddenRole` | Visit fees use organization defaults for your role. An administrator can enable fee fields per user. | Las tarifas de consulta usan los valores por defecto de la organización para su rol. Un administrador puede activar los campos de tarifa por usuario. | — |  |
| 329 | `encounters.visitFeeHint` | Default comes from organization settings (admin). | El valor por defecto proviene de la configuración de la organización (administrador). | — |  |
| 330 | `encounters.visitFeeLockedHint` | Set when this encounter was created. | Se definió al crear este encuentro. | — |  |
| 331 | `enterpriseOrg.approvals.kinds.REFUND` | Refund | Reembolso | — |  |
| 332 | `enterpriseOrg.policies.hints.refundAmountMinor` | 100 = 1.00 in a two-decimal currency. Can only tighten the market refund limit. | 100 = 1,00 en una moneda de dos decimales. Solo puede endurecer el límite de reembolso del mercado. | — |  |
| 333 | `enterpriseOrg.policies.rules.refundAmountMinor` | Refund needs approval above (minor units) | Un reembolso requiere aprobación por encima de (unidades menores) | — |  |
| 334 | `errors.appointments.feeNonNegative` | Fee amount must be zero or greater. | El importe de los honorarios debe ser cero o mayor. | — |  |
| 335 | `errors.encounters.invalidFeeCurrency` | Invalid visit fee currency. | La moneda de los honorarios de la consulta no es válida. | — |  |
| 336 | `errors.encounters.visitFeeNonNegative` | Visit fee must be zero or greater. | Los honorarios de la consulta deben ser cero o mayores. | — |  |
| 337 | `errors.encounters.visitFeePermission` | You do not have permission to edit encounter visit fees. | No tiene permiso para editar los honorarios de las consultas. | — |  |
| 338 | `errors.operations.collectBalanceBeforeComplete` | Collect the remaining balance before completing this operation. | Cobre el saldo pendiente antes de completar esta intervención. | — |  |
| 339 | `errors.operations.downPaymentBeforeInProgress` | Record a down payment before advancing to in progress. | Registre un anticipo antes de pasar a en curso. | — |  |
| 340 | `errors.operations.feePermission` | You do not have permission to edit operation fees. | No tiene permiso para editar los honorarios de las intervenciones. | — |  |
| 341 | `errors.operations.invalidFeeCurrency` | Invalid fee currency. | La moneda de los honorarios no es válida. | — |  |
| 342 | `expenses.paymentProof` | Payment proof (optional) | Comprobante de pago (opcional) | — |  |
| 343 | `expenses.paymentProofHint` | PDF or image, max 15 MB. Attached as support for this payment. | PDF o imagen, máx. 15 MB. Se adjunta como respaldo de este pago. | — |  |
| 344 | `frontDesk.balanceCollected` | Visit balance collected | Saldo de la visita cobrado | — |  |
| 345 | `frontDesk.collectBalance` | Collect balance | Cobrar el saldo | — |  |
| 346 | `frontDesk.collectPayment` | Payment today | Pago de hoy | — |  |
| 347 | `frontDesk.transferReceipt` | Payment receipt | Recibo de pago | — |  |
| 348 | `frontDesk.transferReceiptHint` | Upload the bank transfer or wallet screenshot/PDF. | Suba la captura de pantalla o el PDF de la transferencia bancaria o de la billetera electrónica. | — |  |
| 349 | `frontDesk.transferReceiptRequired` | Upload the transfer payment receipt (PDF or image) to mark this fee as collected. | Suba el recibo de la transferencia (PDF o imagen) para marcar esta tarifa como cobrada. | — |  |
| 350 | `frontDesk.visitBalanceDue` | Visit balance due | Saldo de la visita pendiente | — |  |
| 351 | `frontDesk.visitBalanceReceivableHint` | Receivable until collected — not counted as posted revenue. | Por cobrar hasta que se cobre — no se cuenta como ingreso registrado. | — |  |
| 352 | `frontDesk.visitBalanceTransferDue` | Payment channel fee — collect with transaction ID and receipt before completing the visit. | Tarifa del canal de pago — cobre con el ID de transacción y el recibo antes de completar la visita. | — |  |
| 353 | `help.tour.frontDesk.payment.body` | Collect the visit fee at check-in or after the visit, by cash, card or transfer, and print the receipt. | Cobre los honorarios de la consulta al registrar la llegada o después de la consulta, en efectivo, con tarjeta o por transferencia, e imprima el recibo. | — |  |
| 354 | `help.tour.frontDesk.payment.title` | Take payment | Cobrar un pago | — |  |
| 355 | `help.videos.checkInAndPay` | Check in and take payment | Registrar la llegada y cobrar un pago | — |  |
| 356 | `homeVisits.fee` | Fee {{base}} + home surcharge {{surcharge}} | Tarifa {{base}} + recargo por visita a domicilio {{surcharge}} | — |  |
| 357 | `hr.commissionPercent` | Commission (%) | Comisión (%) | — |  |
| 358 | `hr.commissionPercentHint` | Optional — percentage of revenue this employee brings to the clinic or group. | Opcional: porcentaje de los ingresos que este empleado aporta a la clínica o al grupo. | — |  |
| 359 | `hr.errorCommissionInvalid` | Commission must be between 0 and 100 percent. | La comisión debe estar entre 0 y 100 por ciento. | — |  |
| 360 | `imports.entity.PRICE_LIST` | Price list | Lista de precios | — |  |
| 361 | `imports.error.PRICE_INVALID` | Price must be a number | El precio debe ser un número | — |  |
| 362 | `installments.opBalance` | Operation balance | Saldo de la operación | — |  |
| 363 | `installments.pay` | Collect | Cobrar | — |  |
| 364 | `insurance.price` | Contracted price | Precio contratado | — |  |
| 365 | `insurance.reason.NO_CONTRACTED_PRICE` | No contracted price with this payer on this date | No hay precio contratado con este pagador en esta fecha | — |  |
| 366 | `invoices.addLine` | Add line | Agregar línea | — |  |
| 367 | `invoices.amountInvalid` | Enter a valid amount for each line | Escriba un importe válido en cada línea | — |  |
| 368 | `invoices.amountPaid` | Amount paid ({{currency}}) | Importe pagado ({{currency}}) | — |  |
| 369 | `invoices.backgroundColor` | Invoice background color | Color de fondo de la factura | — |  |
| 370 | `invoices.currency` | Currency | Moneda | — |  |
| 371 | `invoices.currencyHint` | Defaults to the clinic or linked record currency ({{currency}}). | Por defecto, la moneda de la clínica o del registro vinculado ({{currency}}). | — |  |
| 372 | `invoices.doc.credited` | Credited | Notas de crédito | — |  |
| 373 | `invoices.doc.discount` | Discount | Descuento | — |  |
| 374 | `invoices.doc.discountPartial` | Some discounts have no unit price and are not itemised. | Algunos descuentos no tienen precio unitario y no se detallan. | — |  |
| 375 | `invoices.doc.discountTotal` | Discount given | Descuento aplicado | — |  |
| 376 | `invoices.doc.issuedThrough` | Issued through Kiorly | Emitida a través de Kiorly | — |  |
| 377 | `invoices.doc.missing.address` | address | dirección | — |  |
| 378 | `invoices.doc.missing.legalName` | legal name | razón social | legal |  |
| 379 | `invoices.doc.missing.licence` | licence number | número de licencia | legal |  |
| 380 | `invoices.doc.missing.taxRegistration` | tax registration number | número de registro fiscal | — |  |
| 381 | `invoices.doc.notAvailable` | Not available | No disponible | — |  |
| 382 | `invoices.doc.outstanding` | Outstanding | Pendiente | — |  |
| 383 | `invoices.doc.paid` | Paid | Pagado | — |  |
| 384 | `invoices.doc.paidFromLines` | Amount paid as recorded on the invoice lines. | Importe pagado según las líneas de la factura. | — |  |
| 385 | `invoices.doc.sellerMissing` | Seller details still missing on this invoice | Datos del emisor que aún faltan en esta factura | — |  |
| 386 | `invoices.doc.sellerReview` | Seller identity and local invoice requirements are pending qualified review. | La identidad del emisor y los requisitos locales de facturación esperan revisión cualificada. | — |  |
| 387 | `invoices.doc.status.CREDITED` | Credited | Abonada | — |  |
| 388 | `invoices.doc.status.ISSUED` | Issued | Emitida | — |  |
| 389 | `invoices.doc.status.OVERPAID` | Overpaid | Pago en exceso | — |  |
| 390 | `invoices.doc.status.PAID` | Paid | Pagada | — |  |
| 391 | `invoices.doc.status.PART_PAID` | Partly paid | Pago parcial | — |  |
| 392 | `invoices.doc.statusLabel` | Status | Estado | — |  |
| 393 | `invoices.generate` | Generate invoice | Generar la factura | — |  |
| 394 | `invoices.generateShort` | Generate invoice | Generar la factura | — |  |
| 395 | `invoices.generateTitle` | Generate invoice | Generar la factura | — |  |
| 396 | `invoices.generated` | Invoice generated | Factura generada | — |  |
| 397 | `invoices.lineItems` | Line items | Líneas de la factura | — |  |
| 398 | `invoices.logo` | Invoice logo | Logotipo de la factura | — |  |
| 399 | `invoices.logoUploaded` | Invoice logo uploaded | Logotipo de la factura subido | — |  |
| 400 | `invoices.noLogo` | No logo uploaded | No se ha subido ningún logotipo | — |  |
| 401 | `invoices.noneForEncounter` | No invoices created for this encounter yet. | Aún no se ha creado ninguna factura para esta consulta. | — |  |
| 402 | `invoices.noneForOperation` | No invoices created for this operation yet. | Aún no se ha creado ninguna factura para esta operación. | — |  |
| 403 | `invoices.noneForPatient` | No invoices for this patient yet. | Aún no hay facturas para este paciente. | — |  |
| 404 | `invoices.patient` | Patient | Paciente | — |  |
| 405 | `invoices.print` | Print | Imprimir | — |  |
| 406 | `invoices.printBlocked` | Allow pop-ups to print | Permita las ventanas emergentes para imprimir | — |  |
| 407 | `invoices.purpose` | Purpose | Concepto | — |  |
| 408 | `invoices.purposeRequired` | Each line needs a purpose | Cada línea necesita un concepto | — |  |
| 409 | `invoices.removeLine` | Remove line | Quitar la línea | — |  |
| 410 | `invoices.saveSettings` | Save invoice settings | Guardar la configuración de facturas | — |  |
| 411 | `invoices.sections` | Invoice sections | Secciones de la factura | — |  |
| 412 | `invoices.settingsHint` | Configure logo, background, and sections. License and tax numbers are under Clinics → branch → Settings. | Configure el logotipo, el fondo y las secciones. Los números de licencia y de identificación fiscal están en Clínicas → sucursal → Configuración. | — |  |
| 413 | `invoices.settingsSaved` | Invoice settings saved | Configuración de facturas guardada | — |  |
| 414 | `invoices.settingsTitle` | Clinic invoicing | Facturación de la clínica | — |  |
| 415 | `invoices.title` | Invoices | Facturas | — |  |
| 416 | `invoices.total` | Total | Total | — |  |
| 417 | `invoices.vatPercentSetting` | VAT % on invoices | IVA (%) en las facturas | — |  |
| 418 | `invoices.view` | View | Ver | — |  |
| 419 | `kiorly.listings.blocker.billing` | Subscription limits marketplace | La suscripción limita el marketplace | — |  |
| 420 | `kiorlyCom.col.invoice` | Invoice | Factura | — |  |
| 421 | `kiorlyCom.modes.AUTO_CHARGE_SAVED_METHOD` | Charged to saved method | Cargado al método guardado | — |  |
| 422 | `kiorlyCom.modes.INVOICE_AND_COLLECT` | Invoice | Factura | — |  |
| 423 | `kiorlyCom.params.invoiceDueDays` | Invoice due after | Factura vence después de | — |  |
| 424 | `kiorlyCom.params.savedMethodChargeAllowed` | Charge a saved payment method | Cargar a un método de pago guardado | — |  |
| 425 | `kiorlyCom.statement` | Statement PDF | Estado de cuenta en PDF | — |  |
| 426 | `kiorlyCom.status.INVOICE_OPEN` | Invoice open | Factura abierta | — |  |
| 427 | `kiorlyCom.stmt.cards.dedCommission` | Deduction: commission | Deducción: comisión | — |  |
| 428 | `kiorlyCom.stmt.cards.dedFees` | Deduction: fees | Deducción: tarifas | — |  |
| 429 | `kiorlyCom.stmt.cards.dedRefunds` | Deduction: refunds | Deducción: reembolsos | — |  |
| 430 | `kiorlyCom.tabs.settlement` | Settlement statement | Estado de liquidación | — |  |
| 431 | `kiorlyTab.booking.deposit` | Deposit | Anticipo | — |  |
| 432 | `kiorlyTab.booking.noDeposit` | None | Ninguno | — |  |
| 433 | `kiorlyTab.bookingLink.commissionFree` | No Kiorly marketplace commission on bookings made through this link. | Sin comisión del marketplace de Kiorly en las reservas hechas desde este enlace. | — |  |
| 434 | `kiorlyTab.performance.commission` | Kiorly marketplace commission | Comisión del marketplace de Kiorly | — |  |
| 435 | `kiorlyTab.performance.commissionSplit` | {{confirmed}} confirmed · {{pending}} pending | {{confirmed}} confirmadas · {{pending}} pendientes | — |  |
| 436 | `kiorlyTab.performance.creditOffset` | Offset against subscription | Compensado con la suscripción | — |  |
| 437 | `kiorlyTab.policy.depositRefundMinHours` | Deposit refunded if cancelled at least (hours before) | Anticipo reembolsado si se cancela con al menos (horas antes) | — |  |
| 438 | `marketing.calcFee` | Fee / patient | Tarifa / paciente | — |  |
| 439 | `marketing.ctaPricing` | See pricing | Ver precios | — |  |
| 440 | `marketing.pricingBody` | Live prices from the Kiorly catalog for your market — never hardcoded. | Precios en vivo del catálogo de Kiorly para su mercado — nunca fijados en el código. | — |  |
| 441 | `marketing.pricingTitle` | Pricing | Precios | — |  |
| 442 | `migrationHub.scopeOptions.BILLING` | Billing / balances | Facturación / saldos | — |  |
| 443 | `nav.kiorlyCommissions` | Kiorly commissions | Comisiones de Kiorly | — |  |
| 444 | `noShowRisk.factor.DEPOSIT_FLAG` | deposit required for this patient | se requiere anticipo para este paciente | — |  |
| 445 | `noShowRisk.suggestDeposit` | Consider asking for a deposit to hold this slot. | Considere solicitar un anticipo para reservar este horario. | — |  |
| 446 | `nurse.dispatch.payLine` | {{visits}} visits, {{hours}} shift hours: {{total}} | {{visits}} visita(s), {{hours}} hora(s) de turno: {{total}} | — |  |
| 447 | `nurse.dispatch.payPerHour` | Pay per shift hour | Pago por hora de turno | — |  |
| 448 | `nurse.dispatch.payPerVisit` | Pay per visit | Pago por visita | — |  |
| 449 | `nurse.dispatch.payStatement` | Pay statement (last 30 days) | Estado de pagos (últimos 30 días) | — |  |
| 450 | `nurse.errors.FIRST_HOME_VISIT_REQUIRES_VERIFIED_PHONE_OR_DEPOSIT` | A first home visit needs a verified phone number or a deposit. | Una primera visita a domicilio requiere un número de teléfono verificado o un anticipo. | — |  |
| 451 | `nurse.onboarding.steps.prices.help` | Every service needs a price above zero. | Cada servicio necesita un precio superior a cero. | — |  |
| 452 | `nurse.onboarding.steps.prices.title` | Set your prices | Fijar sus precios | — |  |
| 453 | `nurse.operations.metrics.shiftPay` | Shift pay | Pago por turnos | — |  |
| 454 | `nurse.operations.metrics.visitPay` | Visit pay | Pago por visitas | — |  |
| 455 | `nurse.services.price` | Visit price | Precio de la visita | — |  |
| 456 | `onboarding.application.gate.PAYMENT_ACCEPTANCE` | Taking payments | Cobro de pagos | — |  |
| 457 | `onboarding.application.gate.SOFTWARE_SUBSCRIPTION` | Software subscription | Suscripción al software | — |  |
| 458 | `onboarding.checklist.nurse_prices` | Set your prices | Definir sus precios | — |  |
| 459 | `onboarding.why.nurse_prices` | Every service needs a price above zero. | Cada servicio necesita un precio superior a cero. | — |  |
| 460 | `operatingSettings.fields.refundSecondApproverAlways` | Every refund needs a second person | Todo reembolso requiere una segunda persona | — |  |
| 461 | `operatingSettings.fields.suggestionsBalanceWeeklyWorkload` | Suggestions balance the week's work | Las sugerencias equilibran la carga de trabajo semanal | — |  |
| 462 | `operatingSettings.help.refundSecondApproverAlways` | Applies to small refunds and to people who can approve refunds. | Se aplica a los reembolsos pequeños y a las personas que pueden aprobar reembolsos. | — |  |
| 463 | `operatingSettings.help.suggestionsBalanceWeeklyWorkload` | Ranks clinicians with fewer visits in the past week higher. | Da mayor prioridad a los profesionales con menos visitas en la última semana. | — |  |
| 464 | `operations.balanceDue` | Balance ({{currency}}) | Saldo ({{currency}}) | — |  |
| 465 | `operations.confirmCompleteBodyNoFees` | Clinic staff must record the full fee and payments before discharge. | El personal de la clínica debe registrar los honorarios completos y los pagos antes del alta médica. | — |  |
| 466 | `operations.downPayment` | Down payment ({{currency}}) | Anticipo ({{currency}}) | — |  |
| 467 | `operations.downPaymentShort` | Down payment | Anticipo | — |  |
| 468 | `operations.feesAddedLater` | Fees can be added later by clinic staff. You can book the procedure now without payment amounts. | El personal de la clínica puede agregar los honorarios más adelante. Puede reservar el procedimiento ahora sin importes de pago. | — |  |
| 469 | `operations.paymentCurrency` | Payment currency | Moneda de pago | — |  |
| 470 | `operations.paymentCurrencyHint` | Defaults to the clinic currency ({{currency}}). Choose another if the patient paid in a different currency. | Por defecto, la moneda de la clínica ({{currency}}). Elija otra si el paciente pagó en una moneda distinta. | — |  |
| 471 | `operations.procedureFee` | Procedure fee | Honorarios del procedimiento | — |  |
| 472 | `operations.sectionPayment` | Cost &amp; payment | Costo y pago | — |  |
| 473 | `patientMoney.applyDeposit` | Apply to visit | Aplicar a la consulta | — |  |
| 474 | `patientMoney.confirmRefund` | Confirm refund | Confirmar reembolso | — |  |
| 475 | `patientMoney.depositStatus.APPLIED` | Applied | Aplicado | — |  |
| 476 | `patientMoney.depositStatus.CANCELLED` | Link cancelled | Enlace cancelado | — |  |
| 477 | `patientMoney.depositStatus.EXPIRED` | Link expired | Enlace caducado | — |  |
| 478 | `patientMoney.depositStatus.FORFEITED` | Kept (no-show) | Retenido (inasistencia a la cita) | — |  |
| 479 | `patientMoney.depositStatus.HELD` | Held | Retenido | — |  |
| 480 | `patientMoney.depositStatus.PENDING` | Awaiting payment | Pendiente de pago | — |  |
| 481 | `patientMoney.depositStatus.RELEASED` | Returned | Devuelto | — |  |
| 482 | `patientMoney.deposits` | Deposits | Anticipos | — |  |
| 483 | `patientMoney.depositsHeld` | Deposits held | Anticipos retenidos | — |  |
| 484 | `patientMoney.method.KIORLY_PAY` | Kiorly Pay | Kiorly Pay | — |  |
| 485 | `patientMoney.noDeposits` | No deposits. | No hay anticipos. | — |  |
| 486 | `patientMoney.price` | Price paid | Precio pagado | — |  |
| 487 | `patientMoney.refund` | Refund | Reembolso | — |  |
| 488 | `patientMoney.refundExplainer` | The refund reverses the revenue and records the money leaving the drawer. A credit note is issued automatically. | El reembolso revierte el ingreso y registra la salida de dinero de la caja. Se emite una nota de crédito automáticamente. | — |  |
| 489 | `patientMoney.refundHistory` | Refund history | Historial de reembolsos | — |  |
| 490 | `patientMoney.refundMethod` | Refund paid by | Reembolso pagado mediante | — |  |
| 491 | `patientMoney.refundPendingApproval` | This refund is above the approval limit. An owner, admin or finance officer must approve it before money leaves the drawer. | Este reembolso supera el límite de aprobación. Un propietario, un administrador o un responsable de finanzas debe aprobarlo antes de que salga dinero de la caja. | — |  |
| 492 | `patientMoney.refundStatus.COMPLETED` | Refunded | Reembolsado | — |  |
| 493 | `patientMoney.refundStatus.PENDING_APPROVAL` | Waiting for approval | Pendiente de aprobación | — |  |
| 494 | `patientMoney.refundStatus.REJECTED` | Rejected | Rechazado | — |  |
| 495 | `patientMoney.refundTitle` | Refund patient | Reembolsar al paciente | — |  |
| 496 | `patientMoney.refunds` | Refunds | Reembolsos | — |  |
| 497 | `patients.outstandingBalance` | Outstanding balance | Saldo pendiente | — |  |
| 498 | `patients.tabInvoices` | Invoices | Facturas | — |  |
| 499 | `patients.timeline.invoice` | Invoices | Facturas | — |  |
| 500 | `payment.kiorlyPay` | Kiorly Pay | Kiorly Pay | — |  |
| 501 | `paywall.goToBilling` | Plan &amp; billing | Plan y facturación | — |  |
| 502 | `physio.auth.continueSelfPay` | Continue as self-pay | Continuar como pago particular | — |  |
| 503 | `platform.audit.entity.credit` | Credits | Créditos | — |  |
| 504 | `platform.audit.entity.kiorly_invoice` | Kiorly invoices | Facturas de Kiorly | — |  |
| 505 | `platform.audit.entity.payment` | Kiorly payments | Pagos de Kiorly | — |  |
| 506 | `platform.audit.entity.plan_price` | Plan prices | Precios de los planes | — |  |
| 507 | `platform.audit.entity.settlement` | Monthly settlement | Liquidación mensual | — |  |
| 508 | `platform.audit.entity.subscription` | Subscription &amp; dunning | Suscripción y gestión de cobros | — |  |
| 509 | `platform.billingAnnual` | Annual | Anual | — |  |
| 510 | `platform.billingMonthly` | Monthly | Mensual | — |  |
| 511 | `platform.commercial.commissionCap` | Monthly commission cap | Límite mensual de comisión | — |  |
| 512 | `platform.commercial.commissionPolicy` | Trial commission policy | Política de comisiones durante la prueba | — |  |
| 513 | `platform.commercial.minInvoice` | Minimum invoice | Factura mínima | — |  |
| 514 | `platform.commercial.policyCharge` | Charge full commission | Cobrar la comisión completa | — |  |
| 515 | `platform.defaultVisitFee` | Default visit fee | Tarifa de consulta predeterminada | — |  |
| 516 | `platform.grantCredits` | Grant credits | Otorgar créditos | — |  |
| 517 | `platform.kiorly.colFee` | Fee | Comisión | — |  |
| 518 | `platform.kiorly.feeType` | Fee type | Tipo de comisión | — |  |
| 519 | `platform.orgDefaultTax` | Tax registration (optional) | Registro fiscal (opcional) | — |  |
| 520 | `platform.orgDefaultTaxPh` | N/A | N/A | — |  |
| 521 | `platform.orgVatHint` | Medical services VAT from your market pack unless overridden. Saving updates all clinics for tax invoices. | IVA de servicios médicos del paquete de su mercado, salvo que se reemplace. Al guardar se actualizan todas las clínicas para las facturas fiscales. | — |  |
| 522 | `platform.orgVisitFeeHint` | From your country market pack unless overridden. Used when a clinic does not set its own visit fee. | Proviene del paquete del mercado de su país, salvo que se reemplace. Se usa cuando una clínica no define su propia tarifa de consulta. | — |  |
| 523 | `platform.paymentChannelAccount` | Account number | Número de cuenta | — |  |
| 524 | `platform.paymentChannelAdd` | Add payment channel | Agregar canal de pago | — |  |
| 525 | `platform.paymentChannelAddAction` | Add channel | Agregar canal | — |  |
| 526 | `platform.paymentChannelContactHint` | Provide at least an account number or a mobile number. | Indique al menos un número de cuenta o un número de móvil. | — |  |
| 527 | `platform.paymentChannelContactRequired` | Enter an account number and/or a mobile number | Ingrese un número de cuenta y/o un número de móvil | — |  |
| 528 | `platform.paymentChannelCreated` | Payment channel added | Canal de pago agregado | — |  |
| 529 | `platform.paymentChannelFiscalCode` | Receipt code | Código del recibo | — |  |
| 530 | `platform.paymentChannelKey` | Channel ID | ID del canal | — |  |
| 531 | `platform.paymentChannelMobile` | Mobile number | Número de móvil | — |  |
| 532 | `platform.paymentChannelName` | Name | Nombre | — |  |
| 533 | `platform.paymentChannelNameRequired` | Enter a payment channel name | Ingrese un nombre para el canal de pago | — |  |
| 534 | `platform.paymentChannelReferencePattern` | Transaction reference format (regex) | Formato de referencia de la transacción (regex) | — |  |
| 535 | `platform.paymentChannelReferenceRequired` | Enter a reference format (regex) | Ingrese un formato de referencia (regex) | — |  |
| 536 | `platform.paymentChannelRemoved` | Payment channel removed | Canal de pago eliminado | — |  |
| 537 | `platform.paymentChannelsEmpty` | No custom channels yet. | Aún no hay canales personalizados. | — |  |
| 538 | `platform.paymentChannelsHint` | Custom transfer options for front desk and billing. Market defaults (InstaPay, Fawry) still apply when enabled. | Opciones de transferencia personalizadas para recepción y facturación. Los valores predeterminados del mercado (InstaPay, Fawry) se siguen aplicando cuando están habilitados. | — |  |
| 539 | `platform.paymentChannelsTitle` | Payment channels | Canales de pago | — |  |
| 540 | `platform.plans.addPrice` | Add price | Agregar precio | — |  |
| 541 | `platform.plans.newPriceVersion` | New price version | Nueva versión de precio | — |  |
| 542 | `platform.plans.priceSaved` | Price version saved | Versión de precio guardada | — |  |
| 543 | `platform.plans.publishPrice` | Publish price version | Publicar versión de precio | — |  |
| 544 | `platform.priceLockUntil` | Price lock until | Precio garantizado hasta | — |  |
| 545 | `platform.tenantTab.invoices` | Invoices | Facturas | — |  |
| 546 | `platform.tenantTab.subscription` | Subscription | Suscripción | — |  |
| 547 | `rep.commission` | My commission | Mi comisión | — |  |
| 548 | `rep.commissionLine` | {{commission}} {{currency}} ({{percent}}%) on {{eligible}} of {{total}} paid invoices from clinics retained {{days}}+ days | {{commission}} {{currency}} ({{percent}} %) sobre {{eligible}} de {{total}} facturas pagadas de clínicas con {{days}} días o más de permanencia | — |  |
| 549 | `rep.noCommission` | No paid invoices from your clinics this month. | No hay facturas pagadas de sus clínicas este mes. | — |  |
| 550 | `rep.roiFee` | Fee per visit | Honorarios por consulta | — |  |
| 551 | `reports.exportPayments` | Payments export | Exportación de pagos | — |  |
| 552 | `reports.exportPaymentsHint` | Date, patient, service, amount, method, reference — for your accountant. | Fecha, paciente, servicio, importe, método, referencia, para su contador. | — |  |
| 553 | `reports.kiorlyCommission` | Commission | Comisión | — |  |
| 554 | `reports.kiorlyCommissionHelp` | Commission owed for Kiorly marketplace bookings in the selected month. | Comisión adeudada por las reservas del marketplace de Kiorly en el mes seleccionado. | — |  |
| 555 | `reports.kiorlyMatchesStatement` | Matches monthly statement (CR-11) | Coincide con el estado de cuenta mensual (CR-11) | — |  |
| 556 | `reports.kiorlyStatementPending` | Statement reconcile pending (no confirmed commission yet) | Conciliación del estado de cuenta pendiente (aún no hay comisión confirmada) | — |  |
| 557 | `retention.types.INVOICE` | Invoices | Facturas | — |  |
| 558 | `revenue.categories.APPOINTMENT_FEE` | Appointment fee | Tarifa de cita | — |  |
| 559 | `revenue.categories.OPERATION_DOWN_PAYMENT` | Operation down payment | Anticipo de cirugía | — |  |
| 560 | `revenue.categories.OPERATION_PAYMENT` | Operation payment | Pago de cirugía | — |  |
| 561 | `revenue.categories.VISIT_FEE` | Visit fee | Honorarios de consulta | — |  |
| 562 | `revenue.errorPaymentExceedsBalance` | Payment exceeds the operation balance due. | El pago supera el saldo pendiente de la cirugía. | — |  |
| 563 | `revenue.operationBalanceHint` | Remaining balance: {{amount}} | Saldo restante: {{amount}} | — |  |
| 564 | `revenue.operationPaymentHint` | Payment updates the operation balance. Revenue is posted when the operation is marked complete. | El pago actualiza el saldo de la cirugía. El ingreso se contabiliza cuando la cirugía se marca como completada. | — |  |
| 565 | `revenue.outstandingBalances` | Outstanding balances | Saldos pendientes | — |  |
| 566 | `revenue.outstandingBalancesHint` | Receivable visit fees and other balances owed — collect from the visit or front desk; excluded from posted revenue above. | Honorarios de consulta por cobrar y otros saldos adeudados: cóbrelos en la consulta o en recepción; no se incluyen en los ingresos contabilizados de arriba. | — |  |
| 567 | `revenue.tax` | Tax | Impuesto | — |  |
| 568 | `revenue.vatPercent` | VAT % | IVA % | — |  |
| 569 | `scheduling.depositAmount` | Deposit amount | Importe del anticipo | — |  |
| 570 | `scheduling.feeAmount` | Fee | Tarifa | — |  |
| 571 | `scheduling.overrideFee` | Override fee | Tarifa de excepción | — |  |
| 572 | `splitPayment.addPart` | Add method | Agregar método | — |  |
| 573 | `splitPayment.amount` | Amount | Importe | — |  |
| 574 | `splitPayment.balance` | Balance due | Importe pendiente | — |  |
| 575 | `splitPayment.channel` | Channel | Canal | — |  |
| 576 | `splitPayment.description` | Service description | Descripción del servicio | — |  |
| 577 | `splitPayment.descriptionRequired` | Describe the service being paid for | Describa el servicio que se está pagando | — |  |
| 578 | `splitPayment.method` | Method | Método | — |  |
| 579 | `splitPayment.methods.CARD` | Card | Tarjeta | — |  |
| 580 | `splitPayment.methods.CASH` | Cash | Efectivo | — |  |
| 581 | `splitPayment.methods.OTHER` | Other | Otro | — |  |
| 582 | `splitPayment.methods.TRANSFER` | Bank transfer | Transferencia bancaria | — |  |
| 583 | `splitPayment.methods.WALLET` | Wallet | Billetera | — |  |
| 584 | `splitPayment.needParts` | Add at least one payment amount | Agregue al menos un importe de pago | — |  |
| 585 | `splitPayment.open` | Split payment | Pago dividido | — |  |
| 586 | `splitPayment.overBalance` | The parts add up to more than the balance | Las partes suman más que el saldo | — |  |
| 587 | `splitPayment.recorded` | Split payment recorded | Pago dividido registrado | — |  |
| 588 | `splitPayment.reference` | Reference | Referencia | — |  |
| 589 | `splitPayment.remaining` | Remaining | Restante | — |  |
| 590 | `splitPayment.removePart` | Remove part | Quitar parte | — |  |
| 591 | `splitPayment.submit` | Record split payment | Registrar pago dividido | — |  |
| 592 | `splitPayment.title` | Split payment | Pago dividido | — |  |
| 593 | `splitPayment.total` | Total | Total | — |  |
| 594 | `telehealth.errors.PAYMENT_REQUIRED` | Prepayment is required to join. | Se requiere pago anticipado para unirse. | — |  |
| 595 | `telehealth.public.paymentRequired` | Please complete the prepayment to join. The doctor can already open the room. | Complete el pago anticipado para unirse. El médico ya puede abrir la sala. | — |  |
| 596 | `telehealth.settings.price` | Price | Precio | — |  |
| 597 | `trial.banner.manageBilling` | Billing &amp; plan | Facturación y plan | — |  |

### A4. Legal — 46 keys (Spanish rows)

Reviewer discipline: counsel + native Spanish reader.

| # | Source key | English text (source) | Machine text (Spanish) | Also matches | Reviewer |
| ---: | --- | --- | --- | --- | --- |
| 1 | `admin.licenseNumber` | License number | Número de licencia | — |  |
| 2 | `bgPartners.legalName` | Legal name | Razón social | — |  |
| 3 | `clinics.licenseNumber` | License | Licencia | — |  |
| 4 | `enterpriseOrg.nodeTypes.LEGAL_ENTITY` | Legal entity | Entidad jurídica | — |  |
| 5 | `forms.legalReviewRef` | Legal review reference | Referencia de la revisión legal | — |  |
| 6 | `legal.banner.accept` | Accept all | Aceptar todo | — |  |
| 7 | `legal.banner.documents` | Documents | Documentos | — |  |
| 8 | `legal.banner.prompt` | Updated legal terms require your acceptance before paid features. | Los términos legales actualizados requieren su aceptación antes de usar las funciones de pago. | — |  |
| 9 | `legal.documentTitle` | Legal document | Documento legal | — |  |
| 10 | `legal.errors.load` | Could not load legal documents. | No se pudieron cargar los documentos legales. | — |  |
| 11 | `legal.version` | Version {{version}} | Versión {{version}} | — |  |
| 12 | `licenceWarning.expired` | Your licence {{code}} (…{{last4}}) expired on {{date}}. | Su licencia {{code}} (…{{last4}}) venció el {{date}}. | — |  |
| 13 | `licenceWarning.note` | You can still sign. Renew the licence and update your profile. | Aún puede firmar. Renueve la licencia y actualice su perfil. | — |  |
| 14 | `licenceWarning.soon_one` | Your licence {{code}} (…{{last4}}) expires on {{date}}, in {{count}} day. | Su licencia {{code}} (…{{last4}}) vence el {{date}}, en {{count}} día. | — |  |
| 15 | `licenceWarning.soon_other` | Your licence {{code}} (…{{last4}}) expires on {{date}}, in {{count}} days. | Su licencia {{code}} (…{{last4}}) vence el {{date}}, en {{count}} días. | — |  |
| 16 | `nurse.wc.assess.licencePending` | licence pending | licencia pendiente | — |  |
| 17 | `physio.outcomes.licencePending` | licence pending | licencia pendiente | — |  |
| 18 | `platform.legal.approvalRef` | Approval reference | Referencia de aprobación | — |  |
| 19 | `platform.legal.approved` | Recorded approval satisfies the launch gate. | La aprobación registrada cumple el requisito de lanzamiento. | — |  |
| 20 | `platform.legal.column` | Transfer approval | Aprobación de transferencia | — |  |
| 21 | `platform.legal.destination` | Destination | Destino | — |  |
| 22 | `platform.legal.expiresAt` | Expires | Vence | — |  |
| 23 | `platform.legal.expiresIn` | Expires in {{days}} days. | Vence en {{days}} días. | — |  |
| 24 | `platform.legal.expiresSoon` | {{days}}d to expiry | {{days}} d para el vencimiento | — |  |
| 25 | `platform.legal.issuedAt` | Issued | Emitida | — |  |
| 26 | `platform.legal.missing` | Approval reference or active pilot exception required before live PHI. | Se requiere una referencia de aprobación o una excepción piloto activa antes de usar PHI reales. | — |  |
| 27 | `platform.legal.missingShort` | Missing approval | Falta la aprobación | — |  |
| 28 | `platform.legal.notRequired` | This market has no cross-border launch gate. | Este mercado no tiene requisito de lanzamiento transfronterizo. | — |  |
| 29 | `platform.legal.open` | Legal | Legal | — |  |
| 30 | `platform.legal.pilotActive` | Legal pilot exception (closed pilot only) | Excepción legal piloto (solo piloto cerrado) | — |  |
| 31 | `platform.legal.pilotOnly` | Pilot exception | Excepción piloto | — |  |
| 32 | `platform.legal.pilotRef` | Legal sign-off reference | Referencia de aprobación legal | — |  |
| 33 | `platform.legal.saved` | Legal config saved | Configuración legal guardada | — |  |
| 34 | `platform.legal.subProcessors` | Approved sub-processors | Subencargados aprobados | — |  |
| 35 | `platform.legal.title` | Cross-border legal config | Configuración legal transfronteriza | — |  |
| 36 | `platform.orgDefaultLicense` | Facility license (optional) | Licencia del establecimiento (opcional) | — |  |
| 37 | `platformDrugs.sourceLicense` | Source licence / terms | Licencia / condiciones de la fuente | — |  |
| 38 | `retention.reasons.LEGAL_HOLD` | Kept: legal hold | Conservado: retención legal | — |  |
| 39 | `signup.legalAgree` | I agree to the {{doc}} | Acepto el siguiente documento: {{doc}} | — |  |
| 40 | `signup.legalIntro` | Legal agreements (required) | Acuerdos legales (obligatorios) | — |  |
| 41 | `signup.legalView` | Read | Leer | — |  |
| 42 | `verification.checklistItem.moh_licence` | Ministry of Health licence is valid for this profession | La licencia del Ministerio de Salud es válida para esta profesión | — |  |
| 43 | `verification.docKind.CLINIC_LICENCE` | Clinic licence | Licencia de la clínica | — |  |
| 44 | `verification.docKind.MOH_LICENCE` | Ministry of Health licence | Licencia del Ministerio de Salud | — |  |
| 45 | `verification.licenceExpiry` | Licence expiry date | Fecha de vencimiento de la licencia | — |  |
| 46 | `verification.reverify.LICENCE_EXPIRED` | A licence expired. Upload the renewed licence and re-submit. | Una licencia caducó. Suba la licencia renovada y vuelva a enviar. | — |  |

## 6. Part B — WhatsApp and outbound template vendor-approval queue

These rows are **not** Clinic catalogue keys. Clinic web `fr.json` / `es.json` carry no outbound template bodies; the source copy lives in the shared platform comms templates and is snapshotted here for the Clinic product prefix `clinic.*` (20 templates × 2 fields = 40 rows per locale). `Source key` is `<templateKey>.<field>`; `templateKey` is the key in `COMMS_TEMPLATES` for product `kiorly-clinic`.

State copied from the snapshot source: every `text` field carries `vendorStatus: VENDOR_APPROVAL_PENDING` — Meta/WhatsApp vendor approval is a human step and nothing is submitted by this pack; `subject` fields are EMAIL/PUSH only and carry no vendor status. Clinical-, consent- and financial-domain templates are `NEEDS_NATIVE_REVIEW`; messaging-domain templates are `MACHINE_DRAFT`. Machine text is copied verbatim; no vendor or native approval is recorded here.

Clinic-side hold (CODE-READ of this repository at the recorded revision): `apps/api/src/messaging/email-templates.ts` is `en`/`ar` only; Prisma `MessageTemplate` has `bodyEn`/`bodyAr` only; registration invite wording is `ar`/`en` only (`invite-templates.ts` `pickLocale`: fr/es recipients get the approved English source); the comms-hub mapping passes `ar`/`en`; `Docs/COMMS_HUB_CLINIC.md` lists "Template copy as a hub seed file (`clinic.*`)" as not done yet. Until reviewed and vendor-approved copy exists, outbound fr/es delivery stays on the approved source and the messaging switches stay OFF.

### B1. Clinical-domain templates — 4 templates, 8 rows

| # | Source key | English text (source) | Machine text (Spanish) | Source review status | Vendor approval | Reviewer |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | `clinic.prescription_update.text` | There is an update about your prescription with {org}. Open the app for details. | Hay una actualización sobre su receta en {org}. Abra la aplicación para ver los detalles. | `NEEDS_NATIVE_REVIEW` | `VENDOR_APPROVAL_PENDING` |  |
| 2 | `clinic.prescription_update.subject` | Prescription update | Actualización de la receta | `NEEDS_NATIVE_REVIEW` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 3 | `clinic.recall_reminder.text` | It is time for your check-up at {org}. Book in the app. | Es hora de su control en {org}. Reserve su cita en la aplicación. | `NEEDS_NATIVE_REVIEW` | `VENDOR_APPROVAL_PENDING` |  |
| 4 | `clinic.recall_reminder.subject` | Time for a check-up | Es hora de su control | `NEEDS_NATIVE_REVIEW` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 5 | `clinic.result_ready.text` | A result from {org} is ready. Open the app to view it securely. | Hay un resultado de {org} disponible. Abra la aplicación para verlo de forma segura. | `NEEDS_NATIVE_REVIEW` | `VENDOR_APPROVAL_PENDING` |  |
| 6 | `clinic.result_ready.subject` | Your result is ready | Su resultado está disponible | `NEEDS_NATIVE_REVIEW` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 7 | `clinic.safety_alert.text` | Urgent: {org} needs your attention now. Open the dashboard. | Urgente: {org} requiere su atención de inmediato. Abra el panel de control. | `NEEDS_NATIVE_REVIEW` | `VENDOR_APPROVAL_PENDING` |  |
| 8 | `clinic.safety_alert.subject` | Urgent alert | Alerta urgente | `NEEDS_NATIVE_REVIEW` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |

### B2. Consent-domain templates — 1 template, 2 rows

| # | Source key | English text (source) | Machine text (Spanish) | Source review status | Vendor approval | Reviewer |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | `clinic.family_update.text` | An update from {org} about a family member{date? on {date}}{time? at {time}}. Open the app for details. | Actualización de {org} sobre un familiar{date? el {date}}{time? a las {time}}. Abra la aplicación para ver los detalles. | `NEEDS_NATIVE_REVIEW` | `VENDOR_APPROVAL_PENDING` |  |
| 2 | `clinic.family_update.subject` | Family update | Novedad sobre un familiar | `NEEDS_NATIVE_REVIEW` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |

### B3. Financial-domain templates — 2 templates, 4 rows

| # | Source key | English text (source) | Machine text (Spanish) | Source review status | Vendor approval | Reviewer |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | `clinic.payment_reminder.text` | Reminder from {org}: a payment{money? of {money}} is due{date? on {date}}. | Recordatorio de {org}: vence un pago{money? de {money}}{date? el {date}}. | `NEEDS_NATIVE_REVIEW` | `VENDOR_APPROVAL_PENDING` |  |
| 2 | `clinic.payment_reminder.subject` | Payment reminder | Recordatorio de pago | `NEEDS_NATIVE_REVIEW` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 3 | `clinic.receipt.text` | Receipt from {org}: {money}{date? on {date}}. Thank you. | Recibo de {org}: {money}{date? del {date}}. Gracias. | `NEEDS_NATIVE_REVIEW` | `VENDOR_APPROVAL_PENDING` |  |
| 4 | `clinic.receipt.subject` | Your receipt | Su recibo | `NEEDS_NATIVE_REVIEW` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |

### B4. Messaging-domain templates — 13 templates, 26 rows

| # | Source key | English text (source) | Machine text (Spanish) | Source review status | Vendor approval | Reviewer |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | `clinic.account_security.text` | A security change was made to your account{at? on {at}}. If this was not you, contact support. | Se realizó un cambio de seguridad en su cuenta{at? el {at}}. Si no fue usted, comuníquese con el servicio de asistencia. | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 2 | `clinic.account_security.subject` | Account security notice | Aviso de seguridad de la cuenta | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 3 | `clinic.appointment_change.text` | Your appointment at {org} has changed{date? to {date}}{time? at {time}}. Open the app for details. | Su cita en {org} ha cambiado{date? al {date}}{time? a las {time}}. Abra la aplicación para ver los detalles. | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 4 | `clinic.appointment_change.subject` | Appointment changed | Cita modificada | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 5 | `clinic.appointment_confirmation.text` | Your appointment at {org}{clinician? with {clinician}} is confirmed for {date} at {time}. | Su cita en {org}{clinician? con {clinician}} está confirmada para el {date} a las {time}. | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 6 | `clinic.appointment_confirmation.subject` | Appointment confirmed | Cita confirmada | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 7 | `clinic.appointment_reminder.text` | Reminder: your appointment at {org}{clinician? with {clinician}} is on {date} at {time}. | Recordatorio: su cita en {org}{clinician? con {clinician}} es el {date} a las {time}. | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 8 | `clinic.appointment_reminder.subject` | Appointment reminder | Recordatorio de cita | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 9 | `clinic.fi_briefing_daily.text` | Your daily business briefing for {org} is ready{date? ({date})}.{link? Open it here: {link}}{nolink? Open the dashboard to read it.} | Su resumen diario de actividad de {org} está listo{date? ({date})}.{link? Ábralo aquí: {link}}{nolink? Abra el panel de control para leerlo.} | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 10 | `clinic.fi_briefing_daily.subject` | Daily business briefing | Resumen diario de actividad | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 11 | `clinic.fi_briefing_weekly.text` | Your weekly business briefing for {org} is ready{date? ({date})}.{link? Open it here: {link}}{nolink? Open the dashboard to read it.} | Su resumen semanal de actividad de {org} está listo{date? ({date})}.{link? Ábralo aquí: {link}}{nolink? Abra el panel de control para leerlo.} | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 12 | `clinic.fi_briefing_weekly.subject` | Weekly business briefing | Resumen semanal de actividad | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 13 | `clinic.order_update.text` | Your order with {org} has an update. Open the app for details. | Hay una actualización de su pedido en {org}. Abra la aplicación para ver los detalles. | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 14 | `clinic.order_update.subject` | Order update | Actualización del pedido | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 15 | `clinic.otp.text` | Your verification code is {code}. Do not share it with anyone. | Su código de verificación es {code}. No lo comparta con nadie. | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 16 | `clinic.otp.subject` | Your verification code | Su código de verificación | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 17 | `clinic.report_delivery.text` | Your report for {org} is ready{date? ({date})}. | Su informe de {org} está listo{date? ({date})}. | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 18 | `clinic.report_delivery.subject` | Your report is ready | Su informe está listo | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 19 | `clinic.review_invitation.text` | How was your visit to {org}?{link? Share your rating here: {link}}{nolink? Share your rating in the app.} | ¿Cómo fue su visita a {org}?{link? Comparta su valoración aquí: {link}}{nolink? Comparta su valoración en la aplicación.} | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 20 | `clinic.review_invitation.subject` | Rate your visit | Valore su visita | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 21 | `clinic.staff_alert.text` | {org}: you have {count} item(s) waiting. | {org}: elementos en espera: {count}. | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 22 | `clinic.staff_alert.subject` | Items waiting | Elementos en espera | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 23 | `clinic.supplier_order.text` | {org} sent you document {reference}{date? for delivery on {date}}.{link? View it here (read only, expires): {link}}{nolink? Please open your supplier portal or e-mail for the details.} | {org} le envió el documento {reference}{date? para entrega el {date}}.{link? Consúltelo aquí (solo lectura, caduca): {link}}{nolink? Abra su portal de proveedores o su correo electrónico para ver los detalles.} | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 24 | `clinic.supplier_order.subject` | New document {reference} | Nuevo documento {reference} | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |
| 25 | `clinic.waitlist_offer.text` | A time opened at {org} on {date} at {time}. Open the app to take it. | Se ha liberado un horario en {org} el {date} a las {time}. Abra la aplicación para reservarlo. | `MACHINE_DRAFT` | `VENDOR_APPROVAL_PENDING` |  |
| 26 | `clinic.waitlist_offer.subject` | A time opened up | Hay un horario disponible | `MACHINE_DRAFT` | not applicable (channels: EMAIL, PUSH; no vendorStatus in source) |  |

## 7. Part C — Emergency keywords and guidance copy

Not Clinic catalogue keys. Read-only snapshot of the `@kiorly/platform` 0.86.0 emergency detection data at the pin in section 2.2: `EMERGENCY_TERMS_ES` by category, the English anchors of the module-level source list for the same category, and `EMERGENCY_GUIDANCE` copy. Source status for Spanish: `NEEDS_HUMAN`, tier T3, approver `CMO and a native clinical reviewer`.

Emergency detection is a safety control, never a feature flag (ADR-025); the number `123` is data and is never translated. The keyword lists are machine-drafted software data, not clinically approved; every Reviewer cell is blank.

### C1. `CHEST_PAIN` — 16 Spanish keywords

English anchors for this category: `chest pain`, `heart attack`, `crushing chest`.

| # | Source ref | English text (category anchors) | Machine text (Spanish) | Reviewer |
| ---: | --- | --- | --- | --- |
| 1 | `EMERGENCY_TERMS_ES.CHEST_PAIN[0]` | chest pain; heart attack; crushing chest | dolor de pecho |  |
| 2 | `EMERGENCY_TERMS_ES.CHEST_PAIN[1]` | chest pain; heart attack; crushing chest | dolor en el pecho |  |
| 3 | `EMERGENCY_TERMS_ES.CHEST_PAIN[2]` | chest pain; heart attack; crushing chest | dolor fuerte en el pecho |  |
| 4 | `EMERGENCY_TERMS_ES.CHEST_PAIN[3]` | chest pain; heart attack; crushing chest | dolor intenso en el pecho |  |
| 5 | `EMERGENCY_TERMS_ES.CHEST_PAIN[4]` | chest pain; heart attack; crushing chest | dolor agudo en el pecho |  |
| 6 | `EMERGENCY_TERMS_ES.CHEST_PAIN[5]` | chest pain; heart attack; crushing chest | dolor torácico |  |
| 7 | `EMERGENCY_TERMS_ES.CHEST_PAIN[6]` | chest pain; heart attack; crushing chest | dolor opresivo |  |
| 8 | `EMERGENCY_TERMS_ES.CHEST_PAIN[7]` | chest pain; heart attack; crushing chest | opresión en el pecho |  |
| 9 | `EMERGENCY_TERMS_ES.CHEST_PAIN[8]` | chest pain; heart attack; crushing chest | presión en el pecho |  |
| 10 | `EMERGENCY_TERMS_ES.CHEST_PAIN[9]` | chest pain; heart attack; crushing chest | me duele el pecho |  |
| 11 | `EMERGENCY_TERMS_ES.CHEST_PAIN[10]` | chest pain; heart attack; crushing chest | duele mucho el pecho |  |
| 12 | `EMERGENCY_TERMS_ES.CHEST_PAIN[11]` | chest pain; heart attack; crushing chest | infarto |  |
| 13 | `EMERGENCY_TERMS_ES.CHEST_PAIN[12]` | chest pain; heart attack; crushing chest | ataque al corazón |  |
| 14 | `EMERGENCY_TERMS_ES.CHEST_PAIN[13]` | chest pain; heart attack; crushing chest | ataque cardíaco |  |
| 15 | `EMERGENCY_TERMS_ES.CHEST_PAIN[14]` | chest pain; heart attack; crushing chest | paro cardíaco |  |
| 16 | `EMERGENCY_TERMS_ES.CHEST_PAIN[15]` | chest pain; heart attack; crushing chest | dolor en el corazón |  |

### C2. `BREATHING` — 17 Spanish keywords

English anchors for this category: `cant breathe`, `can't breathe`, `cannot breathe`, `difficulty breathing`, `shortness of breath`, `choking`, `not breathing`, `stopped breathing`, `isnt breathing`, `trouble breathing`, `struggling to breathe`, `hard to breathe`.

| # | Source ref | English text (category anchors) | Machine text (Spanish) | Reviewer |
| ---: | --- | --- | --- | --- |
| 1 | `EMERGENCY_TERMS_ES.BREATHING[0]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | no puedo respirar |  |
| 2 | `EMERGENCY_TERMS_ES.BREATHING[1]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | no puede respirar |  |
| 3 | `EMERGENCY_TERMS_ES.BREATHING[2]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | no respira |  |
| 4 | `EMERGENCY_TERMS_ES.BREATHING[3]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | dificultad para respirar |  |
| 5 | `EMERGENCY_TERMS_ES.BREATHING[4]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | dificultad respiratoria |  |
| 6 | `EMERGENCY_TERMS_ES.BREATHING[5]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | falta de aire |  |
| 7 | `EMERGENCY_TERMS_ES.BREATHING[6]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | me falta el aire |  |
| 8 | `EMERGENCY_TERMS_ES.BREATHING[7]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | me cuesta respirar |  |
| 9 | `EMERGENCY_TERMS_ES.BREATHING[8]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | cuesta respirar |  |
| 10 | `EMERGENCY_TERMS_ES.BREATHING[9]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | respiro mal |  |
| 11 | `EMERGENCY_TERMS_ES.BREATHING[10]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | sin aliento |  |
| 12 | `EMERGENCY_TERMS_ES.BREATHING[11]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | ahogo |  |
| 13 | `EMERGENCY_TERMS_ES.BREATHING[12]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | me ahogo |  |
| 14 | `EMERGENCY_TERMS_ES.BREATHING[13]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | se está ahogando |  |
| 15 | `EMERGENCY_TERMS_ES.BREATHING[14]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | asfixia |  |
| 16 | `EMERGENCY_TERMS_ES.BREATHING[15]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | dejó de respirar |  |
| 17 | `EMERGENCY_TERMS_ES.BREATHING[16]` | cant breathe; can't breathe; cannot breathe; difficulty breathing; shortness of breath; choking; not breathing; stopped breathing; isnt breathing; trouble breathing; struggling to breathe; hard to breathe | paro respiratorio |  |

### C3. `STROKE` — 13 Spanish keywords

English anchors for this category: `stroke`, `face drooping`, `slurred speech`.

| # | Source ref | English text (category anchors) | Machine text (Spanish) | Reviewer |
| ---: | --- | --- | --- | --- |
| 1 | `EMERGENCY_TERMS_ES.STROKE[0]` | stroke; face drooping; slurred speech | derrame cerebral |  |
| 2 | `EMERGENCY_TERMS_ES.STROKE[1]` | stroke; face drooping; slurred speech | accidente cerebrovascular |  |
| 3 | `EMERGENCY_TERMS_ES.STROKE[2]` | stroke; face drooping; slurred speech | ictus |  |
| 4 | `EMERGENCY_TERMS_ES.STROKE[3]` | stroke; face drooping; slurred speech | embolia cerebral |  |
| 5 | `EMERGENCY_TERMS_ES.STROKE[4]` | stroke; face drooping; slurred speech | cara caída |  |
| 6 | `EMERGENCY_TERMS_ES.STROKE[5]` | stroke; face drooping; slurred speech | cara torcida |  |
| 7 | `EMERGENCY_TERMS_ES.STROKE[6]` | stroke; face drooping; slurred speech | boca torcida |  |
| 8 | `EMERGENCY_TERMS_ES.STROKE[7]` | stroke; face drooping; slurred speech | habla arrastrada |  |
| 9 | `EMERGENCY_TERMS_ES.STROKE[8]` | stroke; face drooping; slurred speech | dificultad para hablar |  |
| 10 | `EMERGENCY_TERMS_ES.STROKE[9]` | stroke; face drooping; slurred speech | no puedo hablar |  |
| 11 | `EMERGENCY_TERMS_ES.STROKE[10]` | stroke; face drooping; slurred speech | parálisis repentina |  |
| 12 | `EMERGENCY_TERMS_ES.STROKE[11]` | stroke; face drooping; slurred speech | parálisis facial |  |
| 13 | `EMERGENCY_TERMS_ES.STROKE[12]` | stroke; face drooping; slurred speech | pérdida repentina del habla |  |

### C4. `CONSCIOUSNESS` — 15 Spanish keywords

English anchors for this category: `unconscious`, `passed out`, `not responding`.

| # | Source ref | English text (category anchors) | Machine text (Spanish) | Reviewer |
| ---: | --- | --- | --- | --- |
| 1 | `EMERGENCY_TERMS_ES.CONSCIOUSNESS[0]` | unconscious; passed out; not responding | perdió el conocimiento |  |
| 2 | `EMERGENCY_TERMS_ES.CONSCIOUSNESS[1]` | unconscious; passed out; not responding | perdí el conocimiento |  |
| 3 | `EMERGENCY_TERMS_ES.CONSCIOUSNESS[2]` | unconscious; passed out; not responding | pérdida de conocimiento |  |
| 4 | `EMERGENCY_TERMS_ES.CONSCIOUSNESS[3]` | unconscious; passed out; not responding | pérdida del conocimiento |  |
| 5 | `EMERGENCY_TERMS_ES.CONSCIOUSNESS[4]` | unconscious; passed out; not responding | sin conocimiento |  |
| 6 | `EMERGENCY_TERMS_ES.CONSCIOUSNESS[5]` | unconscious; passed out; not responding | inconsciente |  |
| 7 | `EMERGENCY_TERMS_ES.CONSCIOUSNESS[6]` | unconscious; passed out; not responding | se desmayó |  |
| 8 | `EMERGENCY_TERMS_ES.CONSCIOUSNESS[7]` | unconscious; passed out; not responding | desmayo |  |
| 9 | `EMERGENCY_TERMS_ES.CONSCIOUSNESS[8]` | unconscious; passed out; not responding | desmayado |  |
| 10 | `EMERGENCY_TERMS_ES.CONSCIOUSNESS[9]` | unconscious; passed out; not responding | desmayada |  |
| 11 | `EMERGENCY_TERMS_ES.CONSCIOUSNESS[10]` | unconscious; passed out; not responding | me desmayé |  |
| 12 | `EMERGENCY_TERMS_ES.CONSCIOUSNESS[11]` | unconscious; passed out; not responding | desvanecimiento |  |
| 13 | `EMERGENCY_TERMS_ES.CONSCIOUSNESS[12]` | unconscious; passed out; not responding | no responde |  |
| 14 | `EMERGENCY_TERMS_ES.CONSCIOUSNESS[13]` | unconscious; passed out; not responding | no reacciona |  |
| 15 | `EMERGENCY_TERMS_ES.CONSCIOUSNESS[14]` | unconscious; passed out; not responding | síncope |  |

### C5. `BLEEDING` — 12 Spanish keywords

English anchors for this category: `severe bleeding`, `bleeding heavily`, `cant stop bleeding`.

| # | Source ref | English text (category anchors) | Machine text (Spanish) | Reviewer |
| ---: | --- | --- | --- | --- |
| 1 | `EMERGENCY_TERMS_ES.BLEEDING[0]` | severe bleeding; bleeding heavily; cant stop bleeding | hemorragia |  |
| 2 | `EMERGENCY_TERMS_ES.BLEEDING[1]` | severe bleeding; bleeding heavily; cant stop bleeding | sangrado abundante |  |
| 3 | `EMERGENCY_TERMS_ES.BLEEDING[2]` | severe bleeding; bleeding heavily; cant stop bleeding | sangrado severo |  |
| 4 | `EMERGENCY_TERMS_ES.BLEEDING[3]` | severe bleeding; bleeding heavily; cant stop bleeding | sangrado fuerte |  |
| 5 | `EMERGENCY_TERMS_ES.BLEEDING[4]` | severe bleeding; bleeding heavily; cant stop bleeding | sangrado intenso |  |
| 6 | `EMERGENCY_TERMS_ES.BLEEDING[5]` | severe bleeding; bleeding heavily; cant stop bleeding | sangrado profuso |  |
| 7 | `EMERGENCY_TERMS_ES.BLEEDING[6]` | severe bleeding; bleeding heavily; cant stop bleeding | sangra mucho |  |
| 8 | `EMERGENCY_TERMS_ES.BLEEDING[7]` | severe bleeding; bleeding heavily; cant stop bleeding | sangrando mucho |  |
| 9 | `EMERGENCY_TERMS_ES.BLEEDING[8]` | severe bleeding; bleeding heavily; cant stop bleeding | no para de sangrar |  |
| 10 | `EMERGENCY_TERMS_ES.BLEEDING[9]` | severe bleeding; bleeding heavily; cant stop bleeding | no deja de sangrar |  |
| 11 | `EMERGENCY_TERMS_ES.BLEEDING[10]` | severe bleeding; bleeding heavily; cant stop bleeding | sangrado que no para |  |
| 12 | `EMERGENCY_TERMS_ES.BLEEDING[11]` | severe bleeding; bleeding heavily; cant stop bleeding | pierde mucha sangre |  |

### C6. `SEIZURE` — 5 Spanish keywords

English anchors for this category: `seizure`, `convulsion`.

| # | Source ref | English text (category anchors) | Machine text (Spanish) | Reviewer |
| ---: | --- | --- | --- | --- |
| 1 | `EMERGENCY_TERMS_ES.SEIZURE[0]` | seizure; convulsion | convulsión |  |
| 2 | `EMERGENCY_TERMS_ES.SEIZURE[1]` | seizure; convulsion | ataque epiléptico |  |
| 3 | `EMERGENCY_TERMS_ES.SEIZURE[2]` | seizure; convulsion | crisis epiléptica |  |
| 4 | `EMERGENCY_TERMS_ES.SEIZURE[3]` | seizure; convulsion | crisis convulsiva |  |
| 5 | `EMERGENCY_TERMS_ES.SEIZURE[4]` | seizure; convulsion | ataque de epilepsia |  |

### C7. `POISONING` — 8 Spanish keywords

English anchors for this category: `overdose`, `poisoning`, `swallowed poison`.

| # | Source ref | English text (category anchors) | Machine text (Spanish) | Reviewer |
| ---: | --- | --- | --- | --- |
| 1 | `EMERGENCY_TERMS_ES.POISONING[0]` | overdose; poisoning; swallowed poison | sobredosis |  |
| 2 | `EMERGENCY_TERMS_ES.POISONING[1]` | overdose; poisoning; swallowed poison | envenenamiento |  |
| 3 | `EMERGENCY_TERMS_ES.POISONING[2]` | overdose; poisoning; swallowed poison | envenenado |  |
| 4 | `EMERGENCY_TERMS_ES.POISONING[3]` | overdose; poisoning; swallowed poison | intoxicación |  |
| 5 | `EMERGENCY_TERMS_ES.POISONING[4]` | overdose; poisoning; swallowed poison | intoxicado |  |
| 6 | `EMERGENCY_TERMS_ES.POISONING[5]` | overdose; poisoning; swallowed poison | tragó veneno |  |
| 7 | `EMERGENCY_TERMS_ES.POISONING[6]` | overdose; poisoning; swallowed poison | tomó veneno |  |
| 8 | `EMERGENCY_TERMS_ES.POISONING[7]` | overdose; poisoning; swallowed poison | ingirió veneno |  |

### C8. `SELF_HARM` — 12 Spanish keywords

English anchors for this category: `suicide`, `kill myself`, `want to die`.

| # | Source ref | English text (category anchors) | Machine text (Spanish) | Reviewer |
| ---: | --- | --- | --- | --- |
| 1 | `EMERGENCY_TERMS_ES.SELF_HARM[0]` | suicide; kill myself; want to die | suicid |  |
| 2 | `EMERGENCY_TERMS_ES.SELF_HARM[1]` | suicide; kill myself; want to die | quitarme la vida |  |
| 3 | `EMERGENCY_TERMS_ES.SELF_HARM[2]` | suicide; kill myself; want to die | quiero morir |  |
| 4 | `EMERGENCY_TERMS_ES.SELF_HARM[3]` | suicide; kill myself; want to die | quiero morirme |  |
| 5 | `EMERGENCY_TERMS_ES.SELF_HARM[4]` | suicide; kill myself; want to die | ganas de morir |  |
| 6 | `EMERGENCY_TERMS_ES.SELF_HARM[5]` | suicide; kill myself; want to die | matarme |  |
| 7 | `EMERGENCY_TERMS_ES.SELF_HARM[6]` | suicide; kill myself; want to die | me quiero matar |  |
| 8 | `EMERGENCY_TERMS_ES.SELF_HARM[7]` | suicide; kill myself; want to die | acabar con mi vida |  |
| 9 | `EMERGENCY_TERMS_ES.SELF_HARM[8]` | suicide; kill myself; want to die | terminar con mi vida |  |
| 10 | `EMERGENCY_TERMS_ES.SELF_HARM[9]` | suicide; kill myself; want to die | hacerme daño |  |
| 11 | `EMERGENCY_TERMS_ES.SELF_HARM[10]` | suicide; kill myself; want to die | autolesión |  |
| 12 | `EMERGENCY_TERMS_ES.SELF_HARM[11]` | suicide; kill myself; want to die | no quiero vivir |  |

### C9. `ANAPHYLAXIS` — 11 Spanish keywords

English anchors for this category: `anaphylaxis`, `throat swelling`, `severe allergic reaction`.

| # | Source ref | English text (category anchors) | Machine text (Spanish) | Reviewer |
| ---: | --- | --- | --- | --- |
| 1 | `EMERGENCY_TERMS_ES.ANAPHYLAXIS[0]` | anaphylaxis; throat swelling; severe allergic reaction | anafilaxia |  |
| 2 | `EMERGENCY_TERMS_ES.ANAPHYLAXIS[1]` | anaphylaxis; throat swelling; severe allergic reaction | choque anafiláctico |  |
| 3 | `EMERGENCY_TERMS_ES.ANAPHYLAXIS[2]` | anaphylaxis; throat swelling; severe allergic reaction | shock anafiláctico |  |
| 4 | `EMERGENCY_TERMS_ES.ANAPHYLAXIS[3]` | anaphylaxis; throat swelling; severe allergic reaction | reacción alérgica grave |  |
| 5 | `EMERGENCY_TERMS_ES.ANAPHYLAXIS[4]` | anaphylaxis; throat swelling; severe allergic reaction | reacción alérgica severa |  |
| 6 | `EMERGENCY_TERMS_ES.ANAPHYLAXIS[5]` | anaphylaxis; throat swelling; severe allergic reaction | hinchazón de garganta |  |
| 7 | `EMERGENCY_TERMS_ES.ANAPHYLAXIS[6]` | anaphylaxis; throat swelling; severe allergic reaction | garganta hinchada |  |
| 8 | `EMERGENCY_TERMS_ES.ANAPHYLAXIS[7]` | anaphylaxis; throat swelling; severe allergic reaction | se me cierra la garganta |  |
| 9 | `EMERGENCY_TERMS_ES.ANAPHYLAXIS[8]` | anaphylaxis; throat swelling; severe allergic reaction | hinchazón de la lengua |  |
| 10 | `EMERGENCY_TERMS_ES.ANAPHYLAXIS[9]` | anaphylaxis; throat swelling; severe allergic reaction | lengua hinchada |  |
| 11 | `EMERGENCY_TERMS_ES.ANAPHYLAXIS[10]` | anaphylaxis; throat swelling; severe allergic reaction | angioedema |  |

### C10. Emergency guidance copy — 1 row

Source status: `NEEDS_HUMAN · tier T3 · approver: CMO and a native clinical reviewer`. The number `123` (ambulance) is fixed data, never translated; booking is blocked for emergencies (`true`).

| Source key | English text (source) | Machine text (Spanish) | Source status | Reviewer |
| --- | --- | --- | --- | --- |
| `EMERGENCY_GUIDANCE.messageEs` | NEEDS_HUMAN_APPROVAL: This may be an emergency. Call 123 (ambulance) now. Booking is not available for emergencies. | NEEDS_HUMAN_APPROVAL: Esto puede ser una emergencia. Llame al 123 (ambulancia) ahora. La reserva no está disponible para emergencias. | `NEEDS_HUMAN` · T3 · approver: CMO and a native clinical reviewer |  |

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
