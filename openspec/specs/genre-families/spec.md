# genre-families Specification

## Purpose

Range les nombreux genres fournis par les sources dans un petit nombre de familles, que l'utilisateur peut ajuster, pour filtrer ses groupes sans connaître chaque genre.

## Requirements

### Requirement: Rangement en familles
Le système SHALL ranger chaque genre de la bibliothèque dans au moins une famille parmi : Metal, Rock, Punk et hardcore, Pop, Électronique, Folk et country, Jazz et blues, Hip-hop, Soul, funk et R&B, Reggae et ska, Chanson, Musiques du monde, Classique et Autres. Un groupe relève de toutes les familles de ses genres.

#### Scenario: Genre de deux familles
- **WHEN** un groupe a pour seul genre « folk metal »
- **THEN** il relève de la famille Metal et de la famille Folk et country

#### Scenario: Nouveau genre
- **WHEN** un genre jamais rencontré apparaît dans la bibliothèque et que son nom contient celui d'une famille
- **THEN** il est rangé dans cette famille, sans action de l'utilisateur

#### Scenario: Genre inclassable
- **WHEN** aucune règle ne permet de ranger un genre
- **THEN** il figure dans la famille Autres, d'où l'utilisateur peut le déplacer

### Requirement: Sous-familles du metal
Le système SHALL découper la famille Metal en sous-familles : Black metal ; Death metal ; Heavy, power et speed ; Thrash metal ; Groove metal ; Doom, gothic et sludge ; Folk, viking et pagan ; Progressif et avant-garde ; Symphonique ; Metalcore, deathcore et grindcore ; Nu et alternatif ; Industriel. Un genre de metal peut relever de plusieurs sous-familles, ou d'aucune.

#### Scenario: Genre d'une sous-famille
- **WHEN** un groupe a pour genre « atmospheric black metal »
- **THEN** il relève de la sous-famille Black metal et de la famille Metal

#### Scenario: Genre de deux sous-familles
- **WHEN** un groupe a pour genre « symphonic black metal »
- **THEN** il relève des sous-familles Black metal et Symphonique, et n'est compté qu'une fois dans la famille Metal

#### Scenario: Genres en -core
- **WHEN** des groupes ont pour genre « metalcore », « deathcore » ou « grindcore »
- **THEN** ils relèvent tous de la sous-famille Metalcore, deathcore et grindcore, et non de Death metal

#### Scenario: Metal sans précision
- **WHEN** un groupe a pour seul genre « metal »
- **THEN** il relève de la famille Metal, sans sous-famille

### Requirement: Rangement modifiable
Le système SHALL permettre de choisir les familles et sous-familles d'un genre, et de rétablir celles d'origine. Ce choix MUST être conservé lors des synchronisations et des actualisations.

#### Scenario: Genre déplacé
- **WHEN** l'utilisateur change la famille d'un genre
- **THEN** les filtres de la bibliothèque et de la constellation suivent ce choix, et le genre est signalé comme modifié

#### Scenario: Rétablissement
- **WHEN** l'utilisateur rétablit le rangement d'origine d'un genre modifié
- **THEN** le genre retrouve les familles données par l'application

#### Scenario: Actualisation d'un groupe
- **WHEN** les informations d'un groupe sont actualisées après le déplacement de l'un de ses genres
- **THEN** le choix de l'utilisateur est conservé

#### Scenario: Genre sans famille
- **WHEN** l'utilisateur retire toutes les familles d'un genre
- **THEN** l'enregistrement est refusé et le système demande d'en choisir au moins une

### Requirement: Consultation du rangement
Le système SHALL lister les genres de la bibliothèque par famille, avec leur nombre de groupes, et permettre d'en chercher un par son nom.

#### Scenario: Recherche d'un genre
- **WHEN** l'utilisateur saisit une partie du nom d'un genre
- **THEN** seuls les genres correspondants restent affichés, avec leurs familles
