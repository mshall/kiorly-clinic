---
guideId: clinic.clinician.sign-and-correct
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

# Comment signer une visite et la corriger ensuite ?

> Brouillon de traduction automatique · Relecture par un locuteur natif requise

## 1. Ce que vous allez faire

Vous clôturez la visite par votre signature et, en cas d'erreur, la corrigez par un amendement documenté.

- **Qui l'utilise:** Le médecin traitant, et les superviseurs de groupe pour les amendements.
- **Résultat:** Une visite **Finalisée** avec un historique d'amendements clair.

## 2. Par où commencer

- **Chemin:** Consultations > Rencontre
- **Raccourci d'ouverture:** Ouvrez la visite depuis **Consultations**.  `/encounters/<encounterId>`

## 3. Avant de commencer

- Vous êtes le médecin traitant et votre vérification professionnelle est complète.

## 4. Étapes

1. Relisez les notes et médicaments, puis sélectionnez **Finaliser la rencontre**.
2. Dans la fenêtre **Finaliser cette rencontre ?**, lisez le message et sélectionnez **Oui, finaliser**.
3. Après la signature, la note reste modifiable un court instant (**Modifiable jusqu’au … , puis la note est verrouillée.**), puis se verrouille (**Verrouillé le … — toute modification nécessite un amendement documenté.**).
4. Pour corriger une note verrouillée, ouvrez **Amender une note signée**, écrivez le motif et sélectionnez **Rouvrir pour amendement**, modifiez, puis **Signer la note amendée**.

## 5. Si votre situation est différente

- **En attente d'approbation:** Si une ordonnance a été émise : **This visit has an issued prescription (version … ). Amending supersedes it: its QR code and PDF link stop verifying at once. After you sign again, version … is issued with a new QR code.**

## 6. Ce que vous devez voir

Vous voyez **Rencontre finalisée. Statut : … .** ; après un amendement, **Historique des amendements** le liste.

## 7. Corriger, annuler ou revenir en arrière

- Il n'existe pas de désignature silencieuse ; la seule voie prise en charge est l'amendement documenté, et la signature d'origine et votre motif restent dans l'historique.

## 8. Problèmes courants

| Ce que vous voyez | Cause probable | Étape suivante sûre |
|---|---|---|
| **You cannot sign or issue a prescription until your professional verification is approved. Complete verification in your profile.** | La vérification professionnelle n'est pas terminée. | Terminez la vérification depuis **Profil**. |

## 9. Sujets connexes et FAQ

- **Guides liés:** clinic.clinician.write-encounter-notes
- **Dernière vérification:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Commentaires:** Utilisez le contrôle de commentaires du guide ou contactez le support.

> Remarque : certains noms de contrôles restent en anglais dans cette langue jusqu'à l'approbation de la traduction.
