# Spec Delta

## ADDED Requirements

### Requirement: Mises à jour en attente
Le système SHALL indiquer dans le menu le nombre approximatif de mises à jour en attente et une durée estimée pour les terminer.

#### Scenario: Mises à jour en cours
- **WHEN** l'utilisateur ouvre le menu alors que des mises à jour attendent
- **THEN** leur nombre et une durée arrondie, présentée comme approximative, s'affichent

#### Scenario: Rien en attente
- **WHEN** l'utilisateur ouvre le menu alors que la file est vide
- **THEN** le menu indique que tout est à jour

#### Scenario: Nombre indisponible
- **WHEN** le nombre ne peut pas être lu, par exemple sans réseau
- **THEN** le menu s'ouvre normalement, sans cette indication
