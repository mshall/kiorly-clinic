---
guideId: clinic.reception.no-show-and-interrupted-visit
locale: fr
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT
riskTier: standard
personas: [receptionist, callCenter, branchManager, owner]
permission: appointments / edit
route: /appointments/:id
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# Que faire si un patient ne vient pas ou part en cours de visite ?

> Brouillon de traduction automatique

## 1. Ce que vous allez faire

Vous connaissez les actions réellement disponibles : reporter, annuler ou annuler l'arrivée.

- **Qui l'utilise:** Réception et responsables de site.
- **Résultat:** Le rendez-vous et la file reflètent ce qui s'est réellement passé.

## 2. Par où commencer

- **Chemin:** Rendez-vous > Rendez-vous
- **Raccourci d'ouverture:** Ouvrez le rendez-vous depuis **Rendez-vous** ou **Tableau de l'accueil**.  `/appointments/<appointmentId>`

## 3. Avant de commencer

- Le rendez-vous n'est pas encore **Terminé**.

## 4. Étapes

1. Le patient est enregistré mais ne répond pas : sur **Tableau de l'accueil**, sélectionnez **Ignorer** (affiché **Ignoré (absent)**).
2. Le patient n'est pas venu et veut un autre créneau : suivez le guide de report.
3. Le patient ne viendra pas : ouvrez le rendez-vous, choisissez **Annulé** et enregistrez avec un motif clair.
4. Le patient est parti avant l'examen : ouvrez le rendez-vous et sélectionnez **Annuler l'enregistrement de l'arrivée**. Attention : cela supprime le ticket et la visite brouillon liée ; ne l'utilisez pas si le médecin a commencé à documenter.
5. Le patient est parti après le début de l'examen : laissez la visite en **Brouillon** et prévenez le médecin ; lui seul la finalise (**Finaliser la rencontre**).

## 5. Si votre situation est différente

- **En attente d'approbation:** Le produit n'a pas de bouton manuel pour enregistrer une absence ; ce statut est défini par le système. N'improvisez pas.

## 6. Ce que vous devez voir

Le nouveau statut (**Annulé**) ou l'heure s'affiche dans la liste.

## 7. Corriger, annuler ou revenir en arrière

- Chaque étape peut être annulée sur le même écran : redéfinissez le statut ou enregistrez à nouveau l'arrivée.

## 8. Problèmes courants

| Ce que vous voyez | Cause probable | Étape suivante sûre |
|---|---|---|
| **Finalisez d’abord la consultation** | La visite est encore ouverte. | Demandez au médecin de la finaliser d'abord. |

## 9. Sujets connexes et FAQ

- **Guides liés:** clinic.reception.manage-queue, clinic.reception.reschedule-appointment, clinic.reception.cancel-appointment
- **Dernière vérification:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Commentaires:** Utilisez le contrôle de commentaires du guide ou contactez le support.
