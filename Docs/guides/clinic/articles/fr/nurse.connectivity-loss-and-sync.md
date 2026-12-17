---
guideId: nurse.connectivity-loss-and-sync
locale: fr
product: kiorly-clinic (nurse edition)
edition: nurse-solo
status: MACHINE_DRAFT
riskTier: standard
personas: [nurse, receptionist, homeCareCoordinator]
permission: patients / edit
route: /offline/today
sourceVersion: 07f952e3
lastVerified: 2026-12-17 (STATIC_CODE_VERIFIED)
---

# Que se passe-t-il sans connexion, et comment gérer un conflit de synchronisation ?

> Brouillon de traduction automatique

## 1. Ce que vous allez faire

Vous savez ce qui fonctionne hors ligne et comment synchroniser les enregistrements sauvegardés.

- **Qui l'utilise:** Infirmiers et réception.
- **Résultat:** Aujourd'hui est en lecture seule et les enregistrements sauvegardés se synchronisent au retour de la connexion.

## 2. Par où commencer

- **Chemin:** Aujourd’hui (hors ligne)
- **Raccourci d'ouverture:** Elle apparaît d'elle-même à la perte de connexion (**Hors ligne**).  `/offline/today`

## 3. Avant de commencer

- Vous avez ouvert Aujourd'hui au moins une fois en ligne.

## 4. Étapes

1. Hors ligne, vous voyez **Vous êtes hors ligne — affichage du dernier planning en cache (lecture seule).** sous le titre **Aujourd’hui (hors ligne)**.
2. L'enregistrement d'un patient est gardé sur l'appareil : **Enregistré sur cet appareil. L’inscription sera effectuée dès le retour de la connexion.** (**En attente de synchronisation**).
3. Au retour de la connexion, la synchronisation est automatique (**Synchronisation…**), ou sélectionnez **Synchroniser maintenant** sous **Inscriptions hors ligne**.
4. Si un enregistrement affiche **Synchronisation impossible** à cause d'un conflit (**Les informations sont en conflit avec un patient existant.**), retrouvez le patient existant et continuez sur son dossier au lieu de répéter.

## 5. Si votre situation est différente

- **Lecture seule:** **Lecture seule hors ligne. Les modifications se synchronisent à la reconnexion.**
- **Hors ligne:** Les documents joints ne sont pas gardés hors ligne : **Enregistré sur cet appareil. Les documents joints ne sont pas conservés hors ligne : ajoutez-les au patient après la synchronisation.**

## 6. Ce que vous devez voir

**… inscriptions hors ligne synchronisées.**

## 7. Corriger, annuler ou revenir en arrière

- Un brouillon encore sur l'appareil peut être abandonné depuis la liste si votre rôle le permet ; après synchronisation, corrigez-le depuis le dossier.

## 8. Problèmes courants

| Ce que vous voyez | Cause probable | Étape suivante sûre |
|---|---|---|
| **Les brouillons hors ligne ne sont pas disponibles pour votre rôle.** | Votre rôle ne peut pas garder de brouillons hors ligne. | Attendez le retour de la connexion. |

## 9. Sujets connexes et FAQ

- **Guides liés:** clinic.reception.find-or-register-patient
- **Dernière vérification:** 2026-12-17 · 07f952e3 · STATIC_CODE_VERIFIED
- **Commentaires:** Utilisez le contrôle de commentaires du guide ou contactez le support.
