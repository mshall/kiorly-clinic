---
guideId: clinic.nursing.record-observations
locale: fr
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT + NEEDS_NATIVE_REVIEW
riskTier: clinical
personas: [nurse, physician, branchManager]
permission: encounters / edit
route: /encounters/:id
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# Comment enregistrer les constantes d'un patient et transmettre au médecin ?

> Brouillon de traduction automatique · Relecture par un locuteur natif requise

## 1. Ce que vous allez faire

Vous saisissez tension, pouls, température, etc. dans la visite du patient pour que le médecin les trouve prêts.

- **Qui l'utilise:** Infirmier(ère) de la structure et médecin.
- **Résultat:** Les constantes sont enregistrées sur la visite ouverte et visibles du médecin.

## 2. Par où commencer

- **Chemin:** Consultations
- **Raccourci d'ouverture:** Appuyez sur g puis e, ou utilisez **Ouvrir la consultation** depuis le tableau de la réception.  `/encounters/<encounterId>`

## 3. Avant de commencer

- Le patient est enregistré et la visite est **Brouillon**.

## 4. Étapes

1. Ouvrez la visite depuis **Consultations**.  
   ![clinic.nursing.record-observations.1](../../screenshots/clinic.nursing.record-observations.1.fr.png)
2. Dans la carte **Vitals**, saisissez **Tension systolique**, **Tension diastolique**, **Fréquence cardiaque (bpm)**, **SpO₂ (%)** et **Temp. (°C)**, ainsi que **Poids (kg)** et **Taille (cm)** si nécessaire.
3. Sélectionnez **Save vitals**.
4. Si une valeur vous inquiète, prévenez le médecin immédiatement ; le système ne donne aucun conseil thérapeutique.

## 5. Si votre situation est différente

- **Lecture seule:** **Finalisée — lecture seule.**
- **En attente d'approbation:** La transmission au médecin se fait ici en enregistrant sur la même visite. Il n'y a pas d'écran de relève de poste en clinique ; la relève à domicile a son propre guide.

## 6. Ce que vous devez voir

Les valeurs restent dans la carte **Vitals** à la réouverture de la visite.

## 7. Corriger, annuler ou revenir en arrière

- Pour corriger une valeur tant que la visite est **Brouillon** : modifiez le nombre et sélectionnez à nouveau **Save vitals**. Après signature, un amendement documenté du médecin est nécessaire.

## 8. Problèmes courants

| Ce que vous voyez | Cause probable | Étape suivante sûre |
|---|---|---|
| **Finalisée — lecture seule.** | La visite a été signée. | Demandez un amendement documenté au médecin. |

## 9. Sujets connexes et FAQ

- **Guides liés:** clinic.clinician.write-encounter-notes, nurse.coordinator.shift-handover
- **Dernière vérification:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Commentaires:** Utilisez le contrôle de commentaires du guide ou contactez le support.

> Remarque : certains noms de contrôles restent en anglais dans cette langue jusqu'à l'approbation de la traduction.
