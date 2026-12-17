---
guideId: nurse.visit-record-tasks-observations
locale: fr
product: kiorly-clinic (nurse edition)
edition: nurse-solo
status: MACHINE_DRAFT + NEEDS_NATIVE_REVIEW
riskTier: clinical
personas: [nurse]
permission: appointments / edit
route: /nurse/visits/:appointmentId
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# Comment consigner tâches et observations dans le dossier de visite ?

> Brouillon de traduction automatique · Relecture par un locuteur natif requise

## 1. Ce que vous allez faire

Vous consignez les tâches faites, les constantes et les notes et signez le dossier.

- **Qui l'utilise:** L'infirmier qui a effectué la visite.
- **Résultat:** Un dossier de visite signé et verrouillé, avec mise à jour famille si consentement.

## 2. Par où commencer

- **Chemin:** Aujourd’hui > Dossier de visite
- **Raccourci d'ouverture:** Depuis **Aujourd’hui**, sélectionnez **Dossier de visite** sur la visite.  `/nurse/visits/<appointmentId>`

## 3. Avant de commencer

- Vous avez enregistré **Arrivé**.

## 4. Étapes

1. Sous **Tâches effectuées**, ajoutez une tâche avec **Nouvelle tâche** puis **Ajouter**, et cochez celles terminées.
2. Sous **Vitals**, sélectionnez **Record vitals** et saisissez les valeurs. (**Normal ranges are a placeholder until the medical officer signs them off.**)
3. Rédigez les **Notes infirmières**. Pour un médicament administré : **The structured medication record is not open yet. Write medicine, dose, route and time.**
4. Sélectionnez **Enregistrer**, puis **Signer et verrouiller**. Une valeur critique exige d'abord l'action consignée.
5. Si le consentement existe, utilisez **Envoyer un message à la famille (WhatsApp)**.

## 5. Si votre situation est différente

- **Lecture seule:** **Le personnel infirmier ne prescrit jamais. Le dossier est verrouillé ; terminez la visite depuis l’écran Aujourd’hui.**

## 6. Ce que vous devez voir

**Dossier de visite enregistré.** puis **Dossier de visite signé et verrouillé.**

## 7. Corriger, annuler ou revenir en arrière

- Avant la signature, modifiez et enregistrez. Après, le dossier est verrouillé ; corrigez via le panneau d'amendements si disponible, ou prévenez votre responsable.

## 8. Problèmes courants

| Ce que vous voyez | Cause probable | Étape suivante sûre |
|---|---|---|
| **Aucune action n’est consignée pour une valeur critique. Consignez-la ci-dessus avant de signer.** | Une valeur critique n'a pas d'action consignée. | Consignez l'action sous **Valeur critique**, puis signez. |

## 9. Sujets connexes et FAQ

- **Guides liés:** nurse.escalate-and-safety-contact, nurse.complete-or-cancel-visit
- **Dernière vérification:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Commentaires:** Utilisez le contrôle de commentaires du guide ou contactez le support.

> Remarque : certains noms de contrôles restent en anglais dans cette langue jusqu'à l'approbation de la traduction.
