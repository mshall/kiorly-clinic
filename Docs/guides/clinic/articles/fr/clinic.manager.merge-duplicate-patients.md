---
guideId: clinic.manager.merge-duplicate-patients
locale: fr
product: kiorly-clinic
edition: clinic
status: MACHINE_DRAFT + NEEDS_NATIVE_REVIEW
riskTier: consent
personas: [branchManager, owner]
permission: patients / full
route: /patients/duplicates
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# Comment fusionner deux dossiers du même patient ?

> Brouillon de traduction automatique · Relecture par un locuteur natif requise

## 1. Ce que vous allez faire

Vous fusionnez les dossiers partageant un téléphone en un seul et déplacez visites et documents.

- **Qui l'utilise:** Responsables de site, administrateurs de clinique et de groupe uniquement.
- **Résultat:** Un seul dossier avec toutes les visites.

## 2. Par où commencer

- **Chemin:** Patients > Patients en double
- **Raccourci d'ouverture:** Depuis **Patients**, sélectionnez **Patients en double**.  `/patients/duplicates`

## 3. Avant de commencer

- Vous êtes administrateur de clinique, de site ou de groupe.

## 4. Étapes

1. Ouvrez **Patients en double** et examinez chaque groupe.  
   ![clinic.reception.handle-duplicate.2](../../screenshots/clinic.reception.handle-duplicate.2.fr.png)
2. Lisez les badges : **Fusion sûre** ou **Vérifier les noms**.
3. Dans chaque groupe, choisissez le dossier à garder (**Conserver · fusionner …**), vérifiez la fenêtre **Fusionner ces dossiers ?**, puis sélectionnez **Fusionner les dossiers**.
4. Pour les groupes sûrs uniquement, vous pouvez utiliser **Fusionner tous les groupes sûrs**.

## 5. Si votre situation est différente

- **Lecture seule:** Les non-responsables ne peuvent pas utiliser cette page.

## 6. Ce que vous devez voir

**Doublon fusionné dans ce dossier.**

## 7. Corriger, annuler ou revenir en arrière

- L'interface n'a pas de bouton pour défusionner. Vérifiez bien les noms avant de fusionner ; en cas de doute, laissez le groupe.

## 8. Problèmes courants

| Ce que vous voyez | Cause probable | Étape suivante sûre |
|---|---|---|
| **Aucun doublon de numéro de téléphone trouvé.** | Aucun dossier ne partage un numéro. | Rien à faire. |

## 9. Sujets connexes et FAQ

- **Guides liés:** clinic.reception.handle-possible-duplicate
- **Dernière vérification:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Commentaires:** Utilisez le contrôle de commentaires du guide ou contactez le support.
