---
guideId: nurse.coordinator.assign-visit
locale: fr
product: kiorly-clinic (nurse edition)
edition: nurse-agency
status: MACHINE_DRAFT
riskTier: standard
personas: [homeCareCoordinator, owner]
permission: appointments / edit
route: /nurse/dispatch
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# Comment affecter une visite à domicile à un infirmier ?

> Brouillon de traduction automatique

## 1. Ce que vous allez faire

Vous choisissez un infirmier vérifié et adapté et confirmez l'affectation.

- **Qui l'utilise:** Coordinateur des soins à domicile et propriétaire de l'agence.
- **Résultat:** La visite apparaît sur l'écran Aujourd'hui de l'infirmier.

## 2. Par où commencer

- **Chemin:** Répartition > Visites
- **Raccourci d'ouverture:** Dans le menu, choisissez **Répartition**.  `/nurse/dispatch`

## 3. Avant de commencer

- Il y a des visites à venir et des infirmiers vérifiés dans le **Effectif**.

## 4. Étapes

1. Ouvrez **Répartition** et l'onglet **Visites**.  
   ![nurse.coordinator.assign-visit.1](../../screenshots/nurse.coordinator.assign-visit.1.fr.png)
2. Pour la visite (**Non affectée**), sélectionnez **Affecter**, ou **Réaffecter** si déjà affectée.
3. Choisissez l'**Infirmier / infirmière** (ceux marqués **Suggéré** d'abord), puis **Confirmer l’affectation**.

## 5. Si votre situation est différente

- **En attente d'approbation:** Un infirmier apparaît **Affectation impossible** s'il n'est pas vérifié ou si sa licence a expiré ; le système n'affecte pas.

## 6. Ce que vous devez voir

**Visite affectée.**

## 7. Corriger, annuler ou revenir en arrière

- Utilisez **Réaffecter** tant que la visite n'a pas démarré ; après : **Une visite déjà commencée ne peut pas être réaffectée.**

## 8. Problèmes courants

| Ce que vous voyez | Cause probable | Étape suivante sûre |
|---|---|---|
| **Aucun infirmier / infirmière ni aide-soignant dans l’effectif pour le moment.** | Aucun infirmier dans l'effectif. | Ajoutez d'abord l'équipe puis revenez. |

## 9. Sujets connexes et FAQ

- **Guides liés:** nurse.setup-availability-and-zones, nurse.accept-requests-and-shifts
- **Dernière vérification:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Commentaires:** Utilisez le contrôle de commentaires du guide ou contactez le support.
