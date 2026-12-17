---
guideId: nurse.complete-or-cancel-visit
locale: fr
product: kiorly-clinic (nurse edition)
edition: nurse-agency
status: MACHINE_DRAFT
riskTier: standard
personas: [nurse, homeCareCoordinator, owner]
permission: appointments / edit
route: /home-visits/today
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# Comment terminer ou annuler une visite ?

> Brouillon de traduction automatique

## 1. Ce que vous allez faire

Vous clôturez correctement une visite effectuée, ou annulez une visite ou un plan avec un motif consigné.

- **Qui l'utilise:** L'infirmier et le coordinateur.
- **Résultat:** Le bon état de visite ou de plan.

## 2. Par où commencer

- **Chemin:** Aujourd’hui
- **Raccourci d'ouverture:** Terminer : **Aujourd’hui**. Annuler : **Visites** ou **Plans de soins**.  `/home-visits/today`

## 3. Avant de commencer

- Le dossier de visite est signé (**Signé …**).

## 4. Étapes

1. Pour terminer : depuis **Aujourd’hui**, sélectionnez **Terminé**.
2. Pour annuler une seule visite : ouvrez-la depuis **Visites**, choisissez **Annulé**, écrivez le motif dans **Motif de l’annulation (visible par le patient)** et sélectionnez **Enregistrer**.
3. Pour terminer un plan de soins : ouvrez-le depuis **Plans de soins**, sélectionnez **Terminer le plan**, choisissez le **Motif** et rédigez la **Discharge note** si demandé.

## 5. Si votre situation est différente

- **En attente d'approbation:** Si vous devez partir pour cause de danger, utilisez **Quitter la visite - situation dangereuse** ; ce n'est jamais une absence.

## 6. Ce que vous devez voir

L'état affiche **Terminée** ou **Annulée**.

## 7. Corriger, annuler ou revenir en arrière

- Un plan suspendu par **Mettre en pause** reprend avec **Reprendre** ; la fin d'un plan n'est pas annulable depuis l'interface.

## 8. Problèmes courants

| Ce que vous voyez | Cause probable | Étape suivante sûre |
|---|---|---|
| **L’action n’a pas pu être effectuée.** | L'action n'a pas abouti (connexion ou état). | Actualisez, vérifiez l'état et réessayez. |

## 9. Sujets connexes et FAQ

- **Guides liés:** nurse.today-route-check-in, nurse.visit-record-tasks-observations
- **Dernière vérification:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Commentaires:** Utilisez le contrôle de commentaires du guide ou contactez le support.

> Remarque : certains noms de contrôles restent en anglais dans cette langue jusqu'à l'approbation de la traduction.
