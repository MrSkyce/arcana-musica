# discovery Specification

## Purpose

Propose de nouveaux groupes et signale les nouvelles sorties à partir de ce que l'utilisateur écoute et aime.

## Requirements

### Requirement: Groupes proches
Le système SHALL proposer une liste de groupes proches de ceux que l'utilisateur écoute ou apprécie, absents de sa bibliothèque.

#### Scenario: Proposition expliquée
- **WHEN** l'utilisateur ouvre les groupes proches
- **THEN** chaque proposition indique le ou les groupes de la bibliothèque dont elle est proche

#### Scenario: Ordre des propositions
- **WHEN** une proposition est proche de plusieurs groupes aimés
- **THEN** elle est classée avant celles qui ne sont proches que d'un seul

#### Scenario: Bibliothèque vide
- **WHEN** la bibliothèque ne contient aucun groupe
- **THEN** l'écran explique que les propositions viendront avec les premières écoutes

### Requirement: Suite donnée à une proposition
Le système SHALL permettre d'ajouter un groupe proposé à la bibliothèque ou de l'écarter, et d'annuler un rejet qui vient d'être fait.

#### Scenario: Ajout
- **WHEN** l'utilisateur ajoute un groupe proposé
- **THEN** le groupe entre dans la bibliothèque au statut « à découvrir » et quitte la liste

#### Scenario: Rejet
- **WHEN** l'utilisateur écarte un groupe proposé
- **THEN** ce groupe n'est plus proposé

#### Scenario: Rejet annulé
- **WHEN** l'utilisateur annule le rejet qu'il vient de faire
- **THEN** le groupe retrouve sa place dans la liste

### Requirement: Nouvelles sorties
Le système SHALL lister les albums et EP des groupes de la bibliothèque sortis depuis moins de 90 jours ou annoncés, avec leur date, et actualiser cette liste chaque jour.

#### Scenario: Sortie récente
- **WHEN** un groupe de la bibliothèque sort un album
- **THEN** l'album apparaît dans les nouvelles sorties au plus tard le lendemain de sa publication dans la source

#### Scenario: Sortie à venir
- **WHEN** un album est annoncé à une date future
- **THEN** il apparaît comme « à venir » avec sa date

#### Scenario: Groupe sans rapport
- **WHEN** une sortie concerne un groupe absent de la bibliothèque
- **THEN** elle n'apparaît pas dans la liste

### Requirement: Consultation dans l'application seulement
Le système MUST NOT envoyer d'e-mail ni de notification pour les découvertes.

#### Scenario: Nouvelle sortie détectée
- **WHEN** une nouvelle sortie est ajoutée à la liste
- **THEN** elle est visible dans l'application et aucun message n'est envoyé
