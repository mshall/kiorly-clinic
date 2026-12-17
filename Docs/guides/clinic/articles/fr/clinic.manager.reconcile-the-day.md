---
guideId: clinic.manager.reconcile-the-day
locale: fr
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT + NEEDS_NATIVE_REVIEW
riskTier: financial
personas: [branchManager, owner, accountant, auditor]
permission: revenue / view
route: /revenue
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# Comment rapprocher les encaissements de la journée ?

> Brouillon de traduction automatique · Relecture par un locuteur natif requise

## 1. Ce que vous allez faire

Vous comparez les revenus enregistrés aux postes de caisse et clôturez tout écart signalé.

- **Qui l'utilise:** Responsable, propriétaire, comptable et auditeur.
- **Résultat:** Chaque poste est **Vérifié** et les chiffres du jour concordent.

## 2. Par où commencer

- **Chemin:** Recettes
- **Raccourci d'ouverture:** Appuyez sur g puis r.  `/revenue`

## 3. Avant de commencer

- L'onglet **Recettes** est disponible et les postes sont clôturés.

## 4. Étapes

1. Ouvrez **Recettes** et définissez **Périmètre du rapport** : période et **Périmètre des cliniques**.
2. Lisez **Total brut**, **Total net** et **Outstanding balances**.
3. Ouvrez **Caisse** et consultez **Sessions clôturées** : comparez **Espèces attendues** et **Écart**.
4. Pour tout poste **À vérifier**, écrivez ce que vous avez trouvé dans **Qu’avez-vous constaté ? (obligatoire)** et sélectionnez **Marquer comme vérifié**.

## 5. Si votre situation est différente

- **En attente d'approbation:** Vous ne pouvez pas réviser un poste que vous avez clôturé ; une autre personne doit le faire.

## 6. Ce que vous devez voir

Le poste est marqué **Vérifié**.

## 7. Corriger, annuler ou revenir en arrière

- Une revue enregistrée reste dans l'historique ; si vous trouvez autre chose, prévenez le propriétaire ou le comptable. Il n'y a pas de suppression.

## 8. Problèmes courants

| Ce que vous voyez | Cause probable | Étape suivante sûre |
|---|---|---|
| « Someone other than the cashier must review the variance » (SHIFT_REVIEW_SELF) | Vous avez clôturé ce poste. | Demandez à un autre approbateur. |

## 9. Sujets connexes et FAQ

- **Guides liés:** clinic.cashier.cash-drawer-shift
- **Dernière vérification:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Commentaires:** Utilisez le contrôle de commentaires du guide ou contactez le support.

> Remarque : certains noms de contrôles restent en anglais dans cette langue jusqu'à l'approbation de la traduction.
