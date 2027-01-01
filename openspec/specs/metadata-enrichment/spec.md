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

### Requirement: Noms de chaînes officielles
Lorsqu'aucune correspondance n'est trouvée pour un artiste dont le nom se termine par une mention de chaîne officielle, le système SHALL rechercher le morceau sous le nom débarrassé de cette mention. Le nom d'origine de l'écoute MUST être conservé.

#### Scenario: Chaîne d'un groupe
- **WHEN** une écoute porte l'artiste « Les Phares Imaginaires Official » et qu'un morceau du même titre existe pour « Les Phares Imaginaires »
- **THEN** elle est rattachée à ce morceau

#### Scenario: Groupe dont c'est le vrai nom
- **WHEN** un morceau est trouvé sous le nom complet, mention comprise
- **THEN** l'écoute est rattachée à ce morceau, sans autre recherche

#### Scenario: Écoutes déjà importées
- **WHEN** cette règle entre en service
- **THEN** les écoutes non reconnues concernées sont recherchées de nouveau, sans action de l'utilisateur

### Requirement: Correction du groupe
Le système SHALL permettre de choisir dans MusicBrainz le groupe auquel correspond un nom d'artiste d'origine, et SHALL appliquer ce choix à toutes les écoutes qui portent ce nom, passées et à venir.

#### Scenario: Nom corrigé partout
- **WHEN** l'utilisateur choisit le bon groupe pour un nom d'artiste
- **THEN** toutes les écoutes qui portent ce nom affichent aussitôt ce groupe et comptent dans sa fiche

#### Scenario: Morceaux retrouvés
- **WHEN** un groupe vient d'être choisi
- **THEN** chaque titre concerné est recherché en arrière-plan parmi les morceaux de ce groupe, puis rattaché à celui qui est trouvé

#### Scenario: Titre introuvable chez le groupe
- **WHEN** un titre n'existe pas parmi les morceaux du groupe choisi
- **THEN** ses écoutes restent rattachées au groupe, et le morceau reste dans la liste des écoutes non reconnues

#### Scenario: Morceau déjà corrigé
- **WHEN** un morceau de ce nom d'artiste a déjà été corrigé individuellement
- **THEN** sa correction est conservée

### Requirement: Correction de l'album
Le système SHALL permettre de remplacer l'album d'une écoute reconnue par un autre album de MusicBrainz, et SHALL appliquer ce choix à toutes les écoutes rattachées au même album, passées et à venir.

#### Scenario: Album corrigé partout
- **WHEN** l'utilisateur remplace un album par un autre
- **THEN** toutes les écoutes rattachées à l'ancien album affichent le nouveau, et la bibliothèque ne contient plus que le nouveau

#### Scenario: Saisies sur l'ancien album
- **WHEN** l'ancien album porte une note, un statut, des tags ou des supports
- **THEN** ils s'affichent sur le nouvel album ; si les deux portent une note ou un statut, celui du nouvel album l'emporte

#### Scenario: Morceau déjà corrigé
- **WHEN** un morceau de l'ancien album a été corrigé individuellement
- **THEN** il garde l'album de sa correction

### Requirement: Corrections annulables
Le système SHALL lister les morceaux, groupes et albums corrigés ainsi que les morceaux effacés, et SHALL permettre d'annuler chacun de ces choix. Une synchronisation MUST NOT modifier ni supprimer l'un d'eux.

#### Scenario: Liste des corrections
- **WHEN** l'utilisateur ouvre l'écran des corrections
- **THEN** chaque choix y figure avec le nom d'origine et ce qui le remplace, ou la mention « effacé »

#### Scenario: Annulation d'une correction
- **WHEN** l'utilisateur annule la correction d'un groupe, d'un album ou d'un morceau
- **THEN** les écoutes concernées retrouvent le rattachement qu'elles auraient sans elle

#### Scenario: Synchronisation après une correction
- **WHEN** une synchronisation s'exécute après la correction d'un groupe ou d'un album
- **THEN** la correction reste appliquée, y compris aux nouvelles écoutes
