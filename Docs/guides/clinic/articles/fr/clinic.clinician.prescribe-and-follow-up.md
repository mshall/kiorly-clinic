---
guideId: clinic.clinician.prescribe-and-follow-up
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

# Comment rédiger une ordonnance et fixer un suivi ?

> Brouillon de traduction automatique · Relecture par un locuteur natif requise

## 1. Ce que vous allez faire

Vous ajoutez les médicaments à la visite, générez l'ordonnance et enregistrez le suivi.

- **Qui l'utilise:** Le médecin traitant (pas les infirmiers).
- **Résultat:** Une ordonnance générée et enregistrée et un suivi consigné.

## 2. Par où commencer

- **Chemin:** Consultations > Medications
- **Raccourci d'ouverture:** Ouvrez la visite et descendez à la carte **Medications**.  `/encounters/<encounterId>`

## 3. Avant de commencer

- Votre vérification professionnelle est approuvée (sinon : **You cannot sign or issue a prescription until your professional verification is approved. Complete verification in your profile.**).

## 4. Étapes

1. Dans **Medications**, sélectionnez **Ajouter un médicament** et saisissez **Médicament**, **Dosage**, **Fréquence** et **Quantity**.
2. Si une alerte de sécurité majeure apparaît, vous devez saisir le **Safety override reason** après l'avoir examinée vous-même.
3. Sélectionnez **Generate prescription**. Imprimez avec **Print prescription** si besoin.
4. Pour le suivi, saisissez **Revenir dans (semaines)** et **Note de suivi** puis sélectionnez **Enregistrer**. **Suivi à effectuer** s'affiche. La réservation de la visite de suivi se fait dans **Rendez-vous**.

## 5. Si votre situation est différente

- **En attente d'approbation:** **You cannot sign or issue a prescription until your professional verification is approved. Complete verification in your profile.**

## 6. Ce que vous devez voir

**Prescription generated and saved.**

## 7. Corriger, annuler ou revenir en arrière

- Pour retirer un médicament avant signature, utilisez **Retirer** (brouillon uniquement). Avec **Indiquer qu’aucun médicament n’est prescrit ?**, lisez l'avertissement : il supprime les médicaments ajoutés et les ordonnances téléversées.

## 8. Problèmes courants

| Ce que vous voyez | Cause probable | Étape suivante sûre |
|---|---|---|
| **Quantity must be a whole number from 1 to 100000.** | La quantité n'est pas un entier. | Corrigez la quantité. |

## 9. Sujets connexes et FAQ

- **Guides liés:** clinic.clinician.sign-and-correct, clinic.reception.book-appointment
- **Dernière vérification:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Commentaires:** Utilisez le contrôle de commentaires du guide ou contactez le support.

> Remarque : certains noms de contrôles restent en anglais dans cette langue jusqu'à l'approbation de la traduction.
