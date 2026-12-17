---
guideId: clinic.reception.check-in-patient
locale: fr
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT + NEEDS_NATIVE_REVIEW
riskTier: financial
personas: [receptionist, cashier, branchManager, owner]
permission: appointments / edit
route: /appointments/:id
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# Comment enregistrer l'arrivée d'un patient ?

> Brouillon de traduction automatique · Relecture par un locuteur natif requise

## 1. Ce que vous allez faire

Vous enregistrez l'arrivée du patient, encaissez le paiement éventuel et imprimez le ticket de file.

- **Qui l'utilise:** Réception, caissier et responsables de site.
- **Résultat:** Le patient est dans la file avec un numéro de ticket et une visite brouillon prête pour le médecin.

## 2. Par où commencer

- **Chemin:** Rendez-vous > Rendez-vous > Enregistrement rapide de l'arrivée
- **Raccourci d'ouverture:** Ouvrez le rendez-vous du jour depuis **Rendez-vous** (g puis a) ou **Tableau de l'accueil** (g puis b).  `/appointments/<appointmentId>`

## 3. Avant de commencer

- Le dossier est complet ; si vous voyez **Incomplet — à terminer avant l’enregistrement de l’arrivée**, complétez d'abord le profil (**Compléter le profil du patient**).
- Pour encaisser, votre compte doit pouvoir voir les champs financiers.

## 4. Étapes

1. Ouvrez le rendez-vous. La carte **Enregistrement rapide de l'arrivée** s'affiche.  
   ![clinic.reception.check-in.1](../../screenshots/clinic.reception.check-in.1.fr.png)
2. Si le patient paie maintenant, saisissez le montant dans **Payment today** et choisissez le **Mode de paiement** : **Espèces**, **InstaPay** ou **Fawry**.
3. Pour InstaPay ou Fawry, saisissez le **Identifiant de transaction** du reçu de virement.
4. Choisissez une **Salle d'examen préférée** ou laissez **Attribuer automatiquement au début de la visite**.
5. Sélectionnez **Enregistrer l'arrivée et imprimer le ticket** (ou Ctrl+Entrée).  
   ![clinic.reception.check-in.2](../../screenshots/clinic.reception.check-in.2.fr.png)

## 5. Si votre situation est différente

- **Lecture seule:** Avec View Access sur **Rendez-vous**, la carte ne permet pas l'arrivée.
- **En attente d'approbation:** **Payment channel fee — collect with transaction ID and receipt before completing the visit.**

## 6. Ce que vous devez voir

Vous voyez le numéro de **Ticket** et le bouton **Ouvrir la consultation**.

## 7. Corriger, annuler ou revenir en arrière

- En cas d'erreur : **Annuler l'enregistrement de l'arrivée**. **Remet le rendez-vous à l'état Confirmé et supprime le ticket de file d'attente et le brouillon de consultation, pour que vous puissiez reprendre le parcours de la visite.** (Attention : la visite brouillon est supprimée ; utilisez-le avant que le médecin ne commence à écrire.)

## 8. Problèmes courants

| Ce que vous voyez | Cause probable | Étape suivante sûre |
|---|---|---|
| **Upload the transfer payment receipt (PDF or image) to mark this fee as collected.** | Le canal est un virement et aucun reçu n'est joint. | Téléversez le **Payment receipt**. |

## 9. Sujets connexes et FAQ

- **Guides liés:** clinic.reception.manage-queue, clinic.cashier.collect-visit-balance
- **Dernière vérification:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Commentaires:** Utilisez le contrôle de commentaires du guide ou contactez le support.

> Remarque : certains noms de contrôles restent en anglais dans cette langue jusqu'à l'approbation de la traduction.
