---
guideId: clinic.clinician.write-encounter-notes
locale: fr
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT + NEEDS_NATIVE_REVIEW
riskTier: clinical
personas: [physician, branchManager]
permission: encounters / edit
route: /encounters/:id
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# Comment ouvrir une visite et rédiger les notes cliniques ?

> Brouillon de traduction automatique · Relecture par un locuteur natif requise

## 1. Ce que vous allez faire

Vous rédigez le motif, l'examen, l'évaluation et le plan dans le formulaire SOAP et enregistrez.

- **Qui l'utilise:** Le médecin traitant.
- **Résultat:** Les notes sont enregistrées en brouillon prêtes à signer.

## 2. Par où commencer

- **Chemin:** Consultations
- **Raccourci d'ouverture:** Appuyez sur g puis e et ouvrez la visite du patient.  `/encounters/<encounterId>`

## 3. Avant de commencer

- Le patient est enregistré et la visite vous est attribuée.

## 4. Étapes

1. Ouvrez la visite depuis **Consultations**. Choisissez le **Type de consultation**.
2. Dans **SOAP**, rédigez **Motif de consultation**, **Subjectif**, **Objectif**, **Évaluation** et **Plan**.
3. Sélectionnez **Enregistrer**. La visite reste **Brouillon** (**Brouillon — vous pouvez enregistrer les modifications.**).

## 5. Si votre situation est différente

- **Hors ligne:** Hors ligne, la page reste ouverte mais l'enregistrement échoue ; ne la fermez pas et utilisez **Réessayer** au retour de la connexion.
- **Lecture seule:** **Finalisée — lecture seule.**

## 6. Ce que vous devez voir

Vous voyez **Rencontre enregistrée. Statut : … .**

## 7. Corriger, annuler ou revenir en arrière

- Modifiez et enregistrez tant que la visite est **Brouillon**. Après signature, voir le guide signer et corriger.

## 8. Problèmes courants

| Ce que vous voyez | Cause probable | Étape suivante sûre |
|---|---|---|
| **Rencontre introuvable.** | La visite ne vous est pas attribuée ou a été supprimée. | Retournez à la liste (**Retour à la liste**) et vérifiez avec la réception. |

## 9. Sujets connexes et FAQ

- **Guides liés:** clinic.clinician.request-lab-or-imaging, clinic.clinician.prescribe-and-follow-up, clinic.clinician.sign-and-correct
- **Dernière vérification:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Commentaires:** Utilisez le contrôle de commentaires du guide ou contactez le support.
