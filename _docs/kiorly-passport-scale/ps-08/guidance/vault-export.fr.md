# Exporter vos données

REVIEW_STATUS: MACHINE_DRAFT (not reviewed by a native speaker)
GUIDE_GROUP: vault-export
LOCALE: fr
DIRECTION: ltr

## Qui l'utilise
Le patient ou son délégué autorisé

## Étapes
1. Choisissez les éléments, la période et l'émetteur, puis créez un export chiffré ; le code d'accès n'est affiché qu'une fois.
2. Téléchargez par parties ; en cas de coupure, la reprise se fait à partir du décalage et l'empreinte est vérifiée.
3. Le lot comprend un manifeste de ce qui est inclus, de ce qui est exclu et pourquoi, et des limites.

## En cas de refus ou d'indisponibilité
Les formats non pris en charge (comme FHIR et DICOM) ne sont pas revendiqués et figurent comme lacunes. Si votre autorité prend fin avant la construction, l'export est annulé.

## Comment reprendre
Si le consentement est retiré après la construction, le lot est effacé. Créez un nouvel export au besoin.
