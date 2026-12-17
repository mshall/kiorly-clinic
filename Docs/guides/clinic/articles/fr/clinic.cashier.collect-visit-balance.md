---
guideId: clinic.cashier.collect-visit-balance
locale: fr
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT + NEEDS_NATIVE_REVIEW
riskTier: financial
personas: [cashier, receptionist, branchManager, owner]
permission: appointments / edit
route: /appointments/:id
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# Comment encaisser le solde d'une visite ?

> Brouillon de traduction automatique · Relecture par un locuteur natif requise

## 1. Ce que vous allez faire

Vous encaissez le solde restant d'une visite et l'enregistrez correctement.

- **Qui l'utilise:** Caissier (réception), responsable de site et comptable.
- **Résultat:** Le solde dû passe à zéro ou diminue du montant encaissé, et le paiement apparaît dans les revenus.

## 2. Par où commencer

- **Chemin:** Rendez-vous > Rendez-vous > Parcours de la visite
- **Raccourci d'ouverture:** Ouvrez le rendez-vous ou sa visite ; la carte **Visit balance due** s'affiche s'il y a un solde.  `/appointments/<appointmentId>`

## 3. Avant de commencer

- Votre compte peut gérer l'argent des patients (réception, responsable, comptable) et le forfait inclut la facturation.

## 4. Étapes

1. Ouvrez le rendez-vous et repérez **Parcours de la visite** et **Visit balance due**.
2. Choisissez le **Mode de paiement** ; pour un virement, saisissez le **Identifiant de transaction** et téléversez le **Payment receipt**.
3. Sélectionnez **Collect balance**. Si le paiement est réparti, utilisez **Split payment**.

## 5. Si votre situation est différente

- **En attente d'approbation:** Les remboursements importants ont un seuil d'approbation et exigent un responsable ou comptable. Ce guide ne couvre que l'encaissement.

## 6. Ce que vous devez voir

Vous voyez **Visit balance collected**.

## 7. Corriger, annuler ou revenir en arrière

- Il n'y a pas de bouton d'annulation pour un encaissement enregistré ; les corrections passent par un remboursement ou ajustement approuvé par un responsable ou comptable (non couvert ici).

## 8. Problèmes courants

| Ce que vous voyez | Cause probable | Étape suivante sûre |
|---|---|---|
| **Votre rôle ne permet pas de gérer la caisse.** | Votre rôle ne peut pas gérer l'argent des patients. | Demandez à un responsable. |

## 9. Sujets connexes et FAQ

- **Guides liés:** clinic.cashier.cash-drawer-shift, clinic.manager.reconcile-the-day
- **Dernière vérification:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Commentaires:** Utilisez le contrôle de commentaires du guide ou contactez le support.

> Remarque : certains noms de contrôles restent en anglais dans cette langue jusqu'à l'approbation de la traduction.
