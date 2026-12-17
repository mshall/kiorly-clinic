---
guideId: clinic.reception.cancel-appointment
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

# Comment annuler le rendez-vous d'un patient ?

> Brouillon de traduction automatique

## 1. Ce que vous allez faire

Vous annulez un rendez-vous sans supprimer son historique, avec un motif s'il vient de Kiorly.

- **Qui l'utilise:** Réception, centre d'appels et responsables de site.
- **Résultat:** Le rendez-vous passe à Cancelled et reste dans l'historique.

## 2. Par où commencer

- **Chemin:** Rendez-vous > Rendez-vous
- **Raccourci d'ouverture:** Appuyez sur g puis a et ouvrez le rendez-vous.  `/appointments/<appointmentId>`

## 3. Avant de commencer

- Le rendez-vous n'est pas encore terminé.

## 4. Étapes

1. Ouvrez le rendez-vous depuis **Rendez-vous**.
2. Sous **Statut**, choisissez **Annulé**.
3. Saisissez le motif dans **Motif de l’annulation (visible par le patient)** (obligatoire si la réservation vient de la place de marché Kiorly).
4. Sélectionnez **Enregistrer**.

## 5. Si votre situation est différente

- **Lecture seule:** Sans Edit Access sur **Rendez-vous**, vous ne pouvez pas changer le statut.
- **En attente d'approbation:** **Supprimer** supprime le rendez-vous et exige Full Access. Utilisez l'annulation pour garder l'historique.

## 6. Ce que vous devez voir

Le statut devient **Annulé** ; le motif saisi s'affiche comme **Annulé par … : …**.

## 7. Corriger, annuler ou revenir en arrière

- Si l'annulation est une erreur, ouvrez le rendez-vous, remettez le statut sur **Planifié** ou **Confirmé** et enregistrez, si le créneau est libre.

## 8. Problèmes courants

| Ce que vous voyez | Cause probable | Étape suivante sûre |
|---|---|---|
| **Saisissez un motif — le patient de la place de marché Kiorly le verra.** | Une réservation Kiorly exige un motif. | Saisissez un motif et enregistrez. |

## 9. Sujets connexes et FAQ

- **Guides liés:** clinic.reception.reschedule-appointment, clinic.reception.no-show-and-interrupted-visit
- **Dernière vérification:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Commentaires:** Utilisez le contrôle de commentaires du guide ou contactez le support.
