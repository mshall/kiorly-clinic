---
guideId: clinic.clinician.request-lab-or-imaging
locale: fr
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT + NEEDS_NATIVE_REVIEW
riskTier: clinical
personas: [physician]
permission: encounters / edit
route: /encounters/:id
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# Comment demander des analyses ou une imagerie ?

> Brouillon de traduction automatique · Relecture par un locuteur natif requise

## 1. Ce que vous allez faire

Vous ajoutez une demande d'analyse ou d'imagerie à la visite et envoyez l'analyse à un laboratoire.

- **Qui l'utilise:** Le médecin traitant.
- **Résultat:** La demande figure sur la visite avec son statut jusqu'aux résultats.

## 2. Par où commencer

- **Chemin:** Consultations > Demandes d'analyses et d'imagerie
- **Raccourci d'ouverture:** Ouvrez la visite et descendez à **Demandes d'analyses et d'imagerie**, ou utilisez **Lab orders** dans la barre latérale.  `/encounters/<encounterId>`

## 3. Avant de commencer

- Vous êtes un clinicien vérifié et le médecin traitant.

## 4. Étapes

1. Dans **Demandes d'analyses et d'imagerie**, choisissez le **Type de demande** : **Laboratoire** ou **Imagerie**.
2. Saisissez le nom de l'analyse ou de l'étude et sélectionnez **Ajouter une demande**.
3. Pour une demande électronique formelle, ouvrez **New electronic lab order** : cherchez avec **Search the test catalogue**, définissez **Priority** et **Collection**, puis **Issue to laboratory** (ou **Save as draft**).
4. Si **This patient already has an open order for:** apparaît, vérifiez avant de sélectionner **Issue anyway**.

## 5. Si votre situation est différente

- **En attente d'approbation:** **These tests need extra authorisation and cannot be ordered electronically:**

## 6. Ce que vous devez voir

**Order issued (version … )** ou **Demande créée**.

## 7. Corriger, annuler ou revenir en arrière

- Pour annuler une demande émise, ouvrez ses détails depuis **Lab orders** et utilisez les actions proposées. Les demandes émises sont versionnées et jamais modifiées en silence.

## 8. Problèmes courants

| Ce que vous voyez | Cause probable | Étape suivante sûre |
|---|---|---|
| **Add at least one test.** | Aucune analyse ajoutée. | Ajoutez au moins une analyse. |

## 9. Sujets connexes et FAQ

- **Guides liés:** clinic.clinician.write-encounter-notes
- **Dernière vérification:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Commentaires:** Utilisez le contrôle de commentaires du guide ou contactez le support.

> Remarque : certains noms de contrôles restent en anglais dans cette langue jusqu'à l'approbation de la traduction.
