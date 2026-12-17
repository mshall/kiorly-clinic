---
guideId: clinic.reception.manage-queue
locale: fr
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT
riskTier: standard
personas: [receptionist, callCenter, branchManager, owner]
permission: appointments / edit
route: /front-desk/board
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# Comment gérer la file d'attente ?

> Brouillon de traduction automatique

## 1. Ce que vous allez faire

Vous appelez les patients dans l'ordre, démarrez les visites et suivez les salles.

- **Qui l'utilise:** Réception et responsables.
- **Résultat:** Les patients passent de l'attente à la salle d'examen et les salles se libèrent à la clôture de la visite.

## 2. Par où commencer

- **Chemin:** Rendez-vous > Tableau de l'accueil
- **Raccourci d'ouverture:** Appuyez sur g puis b.  `/front-desk/board`

## 3. Avant de commencer

- Les patients ont été enregistrés à l'arrivée (voir le guide d'arrivée).

## 4. Étapes

1. Ouvrez **Tableau de l'accueil**. Vous voyez **En attente**, **Dans les salles d'examen** et **Salles**.  
   ![clinic.reception.manage-queue.1](../../screenshots/clinic.reception.manage-queue.1.fr.png)
2. Pour le patient dont c'est le tour, sélectionnez **Appeler**.
3. Quand le patient est prêt, sélectionnez **Commencer la visite** ; une salle est attribuée automatiquement.
4. Si personne ne répond à l'appel, sélectionnez **Ignorer** (affiché **Ignoré (absent)**).
5. **Ouvrir la consultation** ouvre la visite pour le médecin.

## 5. Si votre situation est différente

- **Lecture seule:** Sans Edit Access, vous voyez le tableau sans pouvoir agir.

## 6. Ce que vous devez voir

**Visite commencée — salle d'examen attribuée.** et le patient passe dans **Dans les salles d'examen**.

## 7. Corriger, annuler ou revenir en arrière

- Ticket ignoré par erreur : allez au rendez-vous, utilisez **Annuler l'enregistrement de l'arrivée**, puis enregistrez à nouveau l'arrivée (la visite brouillon est supprimée : faites-le avant que le médecin n'écrive).

## 8. Problèmes courants

| Ce que vous voyez | Cause probable | Étape suivante sûre |
|---|---|---|
| **Aucun patient dans la file d'attente.** | Personne n'est encore enregistré. | Enregistrez l'arrivée depuis le rendez-vous. |

## 9. Sujets connexes et FAQ

- **Guides liés:** clinic.reception.check-in-patient, clinic.reception.no-show-and-interrupted-visit
- **Dernière vérification:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Commentaires:** Utilisez le contrôle de commentaires du guide ou contactez le support.
