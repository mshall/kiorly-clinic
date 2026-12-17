---
guideId: clinic.reception.handle-possible-duplicate
locale: fr
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT + NEEDS_NATIVE_REVIEW
riskTier: consent
personas: [receptionist, callCenter, branchManager, owner]
permission: patients / edit
route: /patients
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# Comment gérer un possible doublon de patient ?

> Brouillon de traduction automatique · Relecture par un locuteur natif requise

## 1. Ce que vous allez faire

Vous confirmez si le patient est déjà enregistré, ou vous enregistrez correctement une personne réellement différente.

- **Qui l'utilise:** Réception et centre d'appels. La fusion de deux dossiers est réservée aux responsables.
- **Résultat:** Un seul dossier pour le patient, ou deux dossiers signalés pour examen.

## 2. Par où commencer

- **Chemin:** Patients > Enregistrer un patient > Contact et clinique
- **Raccourci d'ouverture:** Elle apparaît d'elle-même lorsque vous saisissez un téléphone ou une pièce d'identité à l'enregistrement.  `/patients`

## 3. Avant de commencer

- Vous avez commencé l'enregistrement d'un patient et saisi le téléphone.

## 4. Étapes

1. Lisez le panneau **Possible existing patients** : nom, MRN, année de naissance et similarité. C'est une indication à confirmer, jamais une fusion automatique.  
   ![clinic.reception.register-patient.3](../../screenshots/clinic.reception.register-patient.3.fr.png)
2. Vérifiez auprès du patient. S'il s'agit de la même personne, sélectionnez **Use this patient** et continuez sur le dossier existant.
3. Si la fenêtre **Numéro de téléphone déjà enregistré** apparaît, sélectionnez **Afficher le patient** pour ouvrir le dossier existant, ou **Modifier le numéro de téléphone** si le numéro est erroné.  
   ![clinic.reception.handle-duplicate.1](../../screenshots/clinic.reception.handle-duplicate.1.fr.png)
4. S'il s'agit réellement d'une autre personne (par exemple un proche partageant le numéro), sélectionnez **This is a different person** ou **Yes, a different person (shared phone)**. Un dossier distinct est créé et la paire est signalée.
5. En cas de doute, ne terminez pas l'enregistrement ; demandez à un responsable de site de vérifier.

## 5. Si votre situation est différente

- **En attente d'approbation:** La fusion de deux dossiers est réservée à un responsable, depuis **Patients en double** (voir le guide du responsable).

## 6. Ce que vous devez voir

Après **Saved as a different person on a shared phone.** ou l'ouverture du dossier existant, vous continuez sur le bon dossier.

## 7. Corriger, annuler ou revenir en arrière

- Si vous vous êtes trompé avant l'enregistrement, sélectionnez **Retour** et changez le choix. Après l'enregistrement, demandez à un responsable de vérifier et fusionner.

## 8. Problèmes courants

| Ce que vous voyez | Cause probable | Étape suivante sûre |
|---|---|---|
| **Un patient de cette organisation utilise déjà ce numéro de téléphone. Vous ne pouvez pas créer un autre patient avec le même numéro. Utilisez le dossier existant ou saisissez un autre numéro.** | Le même téléphone est déjà utilisé par un patient de l'organisation. | Ouvrez le dossier existant ou changez le numéro. |
| **Incomplet — à terminer avant l’enregistrement de l’arrivée** sur le dossier existant | Le dossier a été réservé avec le nom et le téléphone seulement. | Complétez le profil avant l'enregistrement de l'arrivée. |

## 9. Sujets connexes et FAQ

- **Guides liés:** clinic.reception.find-or-register-patient, clinic.manager.merge-duplicate-patients
- **Dernière vérification:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Commentaires:** Utilisez le contrôle de commentaires du guide ou contactez le support.

> Remarque : certains noms de contrôles restent en anglais dans cette langue jusqu'à l'approbation de la traduction.
