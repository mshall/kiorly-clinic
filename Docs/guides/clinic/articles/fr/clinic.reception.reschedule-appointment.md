---
guideId: clinic.reception.reschedule-appointment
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

# Comment reporter le rendez-vous d'un patient ?

> Brouillon de traduction automatique

## 1. Ce que vous allez faire

Vous déplacez un rendez-vous existant à une autre heure (ou un autre médecin) sans le recréer.

- **Qui l'utilise:** Réception, centre d'appels et responsables de site.
- **Résultat:** Le rendez-vous affiche sa nouvelle heure avec le même patient et médecin (sauf modification).

## 2. Par où commencer

- **Chemin:** Rendez-vous > Rendez-vous
- **Raccourci d'ouverture:** Appuyez sur g puis a et ouvrez le rendez-vous dans la liste, ou depuis le dossier du patient.  `/appointments/<appointmentId>`

## 3. Avant de commencer

- Le rendez-vous n'est pas **Terminé** (un rendez-vous terminé n'est pas modifiable).
- Vous avez convenu de la nouvelle heure avec le patient.

## 4. Étapes

1. Dans **Rendez-vous**, trouvez le rendez-vous (par **MRN du patient** ou avec **Rechercher des rendez-vous**) et ouvrez-le.
2. Dans la carte **Détails**, modifiez **Début** (date et heure). Si besoin, modifiez **Fin**, ou le **Médecin** si le médecin change.  
   ![clinic.reception.reschedule.1](../../screenshots/clinic.reception.reschedule.1.fr.png)
3. Laissez le statut sur **Planifié** ou **Confirmé**.
4. Sélectionnez **Enregistrer**.  
   ![clinic.reception.reschedule.2](../../screenshots/clinic.reception.reschedule.2.fr.png)
5. Si **Créneau déjà réservé** apparaît, choisissez **Réserver à cette heure** si voulu, ou **Annuler** et essayez une autre heure.

## 5. Si votre situation est différente

- **Lecture seule:** **Ce rendez-vous est terminé et ne peut pas être modifié.**
- **Modification:** Un patient ayant réservé via Kiorly peut aussi changer l'heure depuis son lien, selon la politique de la clinique (**Les patients peuvent déplacer leur rendez-vous jusqu'à (heures avant)**).

## 6. Ce que vous devez voir

Vous voyez **Rendez-vous enregistré.** et la nouvelle heure dans la liste et le calendrier.

## 7. Corriger, annuler ou revenir en arrière

- Si l'heure est erronée, rouvrez le rendez-vous, modifiez-le et sélectionnez **Enregistrer**. Pour annuler, utilisez le guide d'annulation.

## 8. Problèmes courants

| Ce que vous voyez | Cause probable | Étape suivante sûre |
|---|---|---|
| **L’heure de fin doit être postérieure à l’heure de début.** | L'heure de fin précède le début. | Corrigez **Fin** ou effacez-le. |
| **La date et l’heure de début sont obligatoires.** | La date ou l'heure de début a été effacée. | Saisissez la date et l'heure. |

## 9. Sujets connexes et FAQ

- **Guides liés:** clinic.reception.book-appointment, clinic.reception.cancel-appointment
- **Cela change-t-il selon le rôle ?** Il faut l'onglet **Rendez-vous** avec Edit Access ; les champs de frais suivent la visibilité financière.
- **Dernière vérification:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Commentaires:** Utilisez le contrôle de commentaires du guide ou contactez le support.
