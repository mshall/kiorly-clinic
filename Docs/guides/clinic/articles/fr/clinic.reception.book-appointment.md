---
guideId: clinic.reception.book-appointment
locale: fr
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT
riskTier: standard
personas: [receptionist, callCenter, branchManager, owner]
permission: appointments / edit
route: /appointments
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# Comment réserver un rendez-vous pour un patient ?

> Brouillon de traduction automatique

## 1. Ce que vous allez faire

Vous réservez une visite pour un patient avec un médecin à une heure précise.

- **Qui l'utilise:** Réception, centre d'appels et responsables de site.
- **Résultat:** Le rendez-vous apparaît dans la liste avec le statut Scheduled.

## 2. Par où commencer

- **Chemin:** Rendez-vous > Prendre rendez-vous
- **Raccourci d'ouverture:** Appuyez sur g puis a.  `/appointments`

## 3. Avant de commencer

- Le patient est enregistré (ou vous avez son nom et son téléphone pour une première visite).
- Vous connaissez le médecin et la clinique, et les horaires sont définis.

## 4. Étapes

1. Ouvrez **Rendez-vous** et sélectionnez **Prendre rendez-vous**.  
   ![clinic.reception.book-appointment.1](../../screenshots/clinic.reception.book-appointment.1.fr.png)
2. À l'étape **Personnes et clinique**, choisissez la **Clinique**, puis **Patient existant** : cherchez par nom ou MRN et choisissez la ligne. Pour une première visite, choisissez **Nouveau patient (première consultation)** et saisissez nom et téléphone.  
   ![clinic.reception.book-appointment.2](../../screenshots/clinic.reception.book-appointment.2.fr.png)
3. Choisissez le **Médecin** (**Sélectionner un médecin…**) et sélectionnez **Continuer**.
4. À l'étape **Planning et type**, définissez **Début** (date et heure) et choisissez **Type de consultation**. Laissez **Fin** prérempli sauf si la durée diffère, puis sélectionnez **Continuer**.
5. À l'étape **Tarif et confirmation**, vérifiez **Récapitulatif de la réservation** (et **Scheduled fee ( … )** si affiché pour votre rôle), puis sélectionnez **Créer**.
6. Si la fenêtre **Créneau déjà réservé** apparaît, sélectionnez **Réserver à cette heure** uniquement si la réservation simultanée est voulue ; sinon sélectionnez **Annuler** et changez l'heure.

## 5. Si votre situation est différente

- **Lecture seule:** Avec View Access vous ne pouvez pas réserver ; demandez Edit Access à un administrateur.
- **Modification:** Réservation de première visite avec nom et téléphone seulement : **Réservez avec le nom et le téléphone uniquement. Terminez le profil du patient avant l’enregistrement de l’arrivée, le démarrage d’une rencontre ou la clôture de la consultation. Les absences au rendez-vous n’exigent jamais un dossier complet. Les numéros de téléphone sont uniques — si ce numéro est déjà enregistré, le patient existant s’affichera.**

## 6. Ce que vous devez voir

Vous voyez **Rendez-vous créé.** et la réservation dans **À venir et récents**.

## 7. Corriger, annuler ou revenir en arrière

- Pour changer l'heure, utilisez le guide de report. Pour annuler, utilisez le guide d'annulation.

## 8. Problèmes courants

| Ce que vous voyez | Cause probable | Étape suivante sûre |
|---|---|---|
| **Ce rendez-vous est après l’heure de fermeture de la clinique ( … ). Vous pouvez quand même le réserver, mais confirmez que c’est voulu.** | L'heure est après la fermeture. | Changez l'heure ou confirmez que c'est voulu. |
| **Aucun médecin trouvé.** | Aucun médecin actif dans la clinique choisie. | Changez de clinique ou demandez à la direction d'activer le médecin. |

## 9. Sujets connexes et FAQ

- **Guides liés:** clinic.reception.reschedule-appointment, clinic.reception.cancel-appointment, clinic.reception.check-in-patient
- **Dernière vérification:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Commentaires:** Utilisez le contrôle de commentaires du guide ou contactez le support.

> Remarque : certains noms de contrôles restent en anglais dans cette langue jusqu'à l'approbation de la traduction.
