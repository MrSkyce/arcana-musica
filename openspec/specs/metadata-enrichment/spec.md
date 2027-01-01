# metadata-enrichment Specification

## Purpose

Rattache les écoutes à des groupes, albums et morceaux identifiés, et complète ces derniers depuis les sources externes sans toucher aux saisies de l'utilisateur.

## Requirements

### Requirement: Identification par MusicBrainz
Le système SHALL identifier les groupes, albums et morceaux par leur identifiant MusicBrainz (MBID) dès qu'il est connu.

#### Scenario: Écoute avec identifiant
- **WHEN** une écoute importée porte des identifiants MusicBrainz
- **THEN** elle est rattachée au groupe, à l'album et au morceau correspondants

#### Scenario: Écoute sans identifiant
- **WHEN** une écoute n'a pas d'identifiant mais que son artiste et son titre sont trouvés par la recherche de correspondance
- **THEN** elle est rattachée au résultat trouvé

#### Scenario: Plusieurs artistes crédités
- **WHEN** un morceau crédite plusieurs artistes
- **THEN** l'écoute est rattachée à chacun d'eux

### Requirement: Écoutes non reconnues conservées
Le système MUST conserver les écoutes sans correspondance, avec leur artiste, titre et album d'origine, et SHALL les lister à part.

#### Scenario: Aucune correspondance
- **WHEN** aucune correspondance n'est trouvée pour une écoute
- **THEN** elle reste dans l'historique, signalée comme non reconnue

### Requirement: Correction manuelle
Le système SHALL permettre de rattacher une écoute à un autre morceau, et SHALL appliquer cette correction à toutes les écoutes de même artiste et de même titre d'origine.

#### Scenario: Correction d'une écoute
- **WHEN** l'utilisateur rattache une écoute non reconnue à un morceau
- **THEN** les écoutes passées et futures portant le même artiste et le même titre sont rattachées à ce morceau

#### Scenario: Synchronisation après correction
- **WHEN** une synchronisation propose une autre correspondance pour une écoute corrigée
- **THEN** la correction de l'utilisateur est conservée

### Requirement: Saisies de l'utilisateur préservées
Une synchronisation MUST NOT modifier ni supprimer une note, un tag, un statut, une possession ou une correction saisis par l'utilisateur.

#### Scenario: Mise à jour d'un groupe
- **WHEN** les données externes d'un groupe noté et tagué sont actualisées
- **THEN** sa note, ses tags et son statut restent inchangés

#### Scenario: Fusion d'identifiants
- **WHEN** MusicBrainz fusionne un identifiant de la bibliothèque avec un autre
- **THEN** les saisies de l'utilisateur sont reportées sur l'identifiant conservé

### Requirement: Respect des limites des sources
Le système MUST envoyer au plus une requête par seconde à MusicBrainz, tous traitements confondus, avec un User-Agent identifiable, et SHALL respecter les limites annoncées par les autres sources.

#### Scenario: Traitements simultanés
- **WHEN** l'utilisateur lance une recherche pendant un enrichissement en arrière-plan
- **THEN** l'ensemble ne dépasse pas une requête par seconde vers MusicBrainz

#### Scenario: Limite atteinte
- **WHEN** une source répond que la limite de débit est atteinte
- **THEN** le système attend le délai indiqué avant de réessayer

### Requirement: Réponses mises en cache
Le système SHALL réutiliser les données externes déjà obtenues pendant 30 jours avant de les actualiser.

#### Scenario: Fiche déjà enrichie
- **WHEN** l'utilisateur ouvre la fiche d'un groupe enrichi depuis moins de 30 jours
- **THEN** elle s'affiche sans appel aux sources externes

#### Scenario: Actualisation demandée
- **WHEN** l'utilisateur demande l'actualisation d'un groupe
- **THEN** ses données externes sont relues sans attendre l'échéance

### Requirement: Enrichissement en arrière-plan
Le système SHALL enrichir les nouveaux groupes sans bloquer la consultation.

#### Scenario: Groupe en attente
- **WHEN** l'utilisateur ouvre un groupe pas encore enrichi
- **THEN** le nom et les écoutes s'affichent, avec l'indication que le reste est en cours de récupération
