---
guideId: clinic.cashier.cash-drawer-shift
locale: fr
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT + NEEDS_NATIVE_REVIEW
riskTier: financial
personas: [cashier, receptionist, branchManager, owner]
permission: appointments / edit
route: /front-desk/cash-drawer
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# Comment ouvrir et clôturer un poste de caisse ?

> Brouillon de traduction automatique · Relecture par un locuteur natif requise

## 1. Ce que vous allez faire

Vous ouvrez le poste avec un fond de caisse, comptez le tiroir à la clôture et imprimez le rapport Z.

- **Qui l'utilise:** Caissier (réception).
- **Résultat:** Un poste clôturé avec un comptage correct, ou un écart expliqué par une note.

## 2. Par où commencer

- **Chemin:** Rendez-vous > Tableau de l'accueil > Caisse
- **Raccourci d'ouverture:** Depuis **Tableau de l'accueil**, ouvrez **Outils de l'accueil** puis **Caisse**.  `/front-desk/cash-drawer`

## 3. Avant de commencer

- Votre rôle peut gérer l'argent des patients et le forfait inclut la facturation.

## 4. Étapes

1. Choisissez la **Clinique**, saisissez le **Fonds de caisse initial** et sélectionnez **Ouvrir la session**.
2. En fin de journée, comptez le tiroir : saisissez **Espèces comptées** et **Total des tickets de carte**.
3. Si le comptage diffère, écrivez la raison dans **Pourquoi le comptage diffère-t-il ? (obligatoire)**, puis sélectionnez **Clôturer la session**.
4. Imprimez le rapport Z : **Imprimante de reçus** ou **A4**.

## 5. Si votre situation est différente

- **En attente d'approbation:** **L’écart dépasse la limite — le propriétaire a été invité à le vérifier.** La revue est faite par une autre personne que le caissier.

## 6. Ce que vous devez voir

**La caisse est équilibrée.** ou **Petit écart enregistré avec votre note.** ; le poste apparaît dans **Sessions clôturées**.

## 7. Corriger, annuler ou revenir en arrière

- Un poste clôturé ne se modifie pas ; si le comptage est faux, laissez une note claire et prévenez le réviseur.

## 8. Problèmes courants

| Ce que vous voyez | Cause probable | Étape suivante sûre |
|---|---|---|
| **Le comptage ne correspond pas à la caisse — ajoutez une note pour clôturer.** | Le tiroir ne correspond pas au montant attendu. | Recomptez, puis ajoutez une note. |

## 9. Sujets connexes et FAQ

- **Guides liés:** clinic.cashier.collect-visit-balance, clinic.manager.reconcile-the-day
- **Dernière vérification:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Commentaires:** Utilisez le contrôle de commentaires du guide ou contactez le support.
