---
guideId: clinic.reception.find-or-register-patient
locale: fr
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT
riskTier: standard
personas: [receptionist, callCenter, branchManager, owner]
permission: patients / edit
route: /patients
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# Comment trouver un patient ou en enregistrer un nouveau en toute sécurité ?

> Brouillon de traduction automatique

## 1. Ce que vous allez faire

Vous retrouvez le dossier existant du patient ou vous enregistrez un nouveau patient sans créer de doublon.

- **Qui l'utilise:** Réception, centre d'appels et responsables de site.
- **Résultat:** Le patient a un seul dossier, prêt pour la prise de rendez-vous.

## 2. Par où commencer

- **Chemin:** Patients
- **Raccourci d'ouverture:** Appuyez sur g puis p (en moins de deux secondes), ou utilisez **Trouver un patient** en haut (⌘K).  `/patients`

## 3. Avant de commencer

- Vous êtes connecté avec l'onglet **Patients** disponible.
- Vous avez le nom du patient en anglais et en arabe et son numéro de mobile.

## 4. Étapes

1. Ouvrez **Patients** dans la barre latérale.
2. Saisissez le nom, le téléphone, la pièce d'identité ou le MRN dans **Recherche rapide** (indication : **Nom, identifiant patient, MRN, téléphone, pièce d’identité…**).  
   ![clinic.reception.register-patient.1](../../screenshots/clinic.reception.register-patient.1.fr.png)
3. Si le patient apparaît, ouvrez son dossier et utilisez-le. Ne l'enregistrez pas à nouveau.
4. Si vous voyez **Aucun patient ne correspond à votre recherche.**, sélectionnez **Enregistrer un patient**.
5. À l'étape **Identité**, saisissez **Prénom (anglais)**, **Nom de famille (anglais)**, **Prénom (arabe)** et **Nom de famille (arabe)**, choisissez **Homme** ou **Femme**, puis sélectionnez **Continuer**.  
   ![clinic.reception.register-patient.2](../../screenshots/clinic.reception.register-patient.2.fr.png)
6. À l'étape **Contact et clinique**, saisissez le **Téléphone**. Attendez la fin de la vérification **Possible existing patients**.  
   ![clinic.reception.register-patient.3](../../screenshots/clinic.reception.register-patient.3.fr.png)
7. Si un patient similaire apparaît, arrêtez-vous et suivez le guide sur les doublons. Sinon, sélectionnez **Continuer**.
8. À l'étape **Contexte et confirmation**, répondez à **Comment nous ont-ils trouvés ?** (obligatoire), puis sélectionnez **Créer le patient**.

## 5. Si votre situation est différente

- **Lecture seule:** Si votre onglet **Patients** est en View Access, vous pouvez chercher et ouvrir des dossiers, sans enregistrer ni modifier.
- **Hors ligne:** Si vous êtes hors ligne : **Enregistré sur cet appareil. L’inscription sera effectuée dès le retour de la connexion.**

## 6. Ce que vous devez voir

Vous voyez **Patient enregistré.** et le patient apparaît dans la liste avec un MRN.

## 7. Corriger, annuler ou revenir en arrière

- Pour corriger des informations, ouvrez la ligne et sélectionnez **Modifier le patient**.
- **Supprimer le patient** n'est pas disponible pour la réception ; demandez à un responsable.

## 8. Problèmes courants

| Ce que vous voyez | Cause probable | Étape suivante sûre |
|---|---|---|
| **Le téléphone est obligatoire.** | Le champ téléphone est vide. | Saisissez le numéro et continuez. |
| **La liste des patients n’a pas pu être chargée. Vérifiez votre connexion et réessayez.** | Connexion faible ou service indisponible. | Sélectionnez **Réessayer**. |

## 9. Sujets connexes et FAQ

- **Guides liés:** clinic.reception.handle-possible-duplicate, clinic.reception.book-appointment
- **Puis-je enregistrer sans date de naissance ?** Oui, la date de naissance est facultative à l'étape 1.
- **Dernière vérification:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Commentaires:** Utilisez le contrôle de commentaires du guide ou contactez le support.

> Remarque : certains noms de contrôles restent en anglais dans cette langue jusqu'à l'approbation de la traduction.
