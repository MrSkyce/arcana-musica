# constellation Specification

## Purpose

Montre sous forme de graphe comment les groupes de l'utilisateur sont reliés par leurs musiciens.

## Requirements

### Requirement: Graphe des groupes
Le système SHALL afficher les groupes de la bibliothèque sous forme de points, et relier deux groupes dès qu'ils ont au moins un musicien en commun, quelle que soit la période.

#### Scenario: Musicien commun
- **WHEN** deux groupes de la bibliothèque partagent un musicien
- **THEN** un lien les relie

#### Scenario: Plusieurs musiciens communs
- **WHEN** deux groupes partagent plusieurs musiciens
- **THEN** un seul lien les relie, plus marqué que pour un seul musicien

#### Scenario: Artiste solo
- **WHEN** un membre d'un groupe a aussi une carrière solo présente dans la bibliothèque
- **THEN** le groupe et l'artiste solo sont reliés

### Requirement: Projets parallèles
Le système SHALL pouvoir afficher les groupes hors bibliothèque qui partagent un musicien avec un groupe de la bibliothèque, distingués visuellement et masquables.

#### Scenario: Affichage des projets parallèles
- **WHEN** l'utilisateur active les projets parallèles
- **THEN** les groupes hors bibliothèque liés apparaissent dans un style distinct

#### Scenario: État initial
- **WHEN** l'utilisateur ouvre la constellation
- **THEN** seuls les groupes de la bibliothèque sont affichés

### Requirement: Détail d'un lien et d'un groupe
Le système SHALL indiquer les musiciens à l'origine d'un lien et donner accès à la fiche d'un groupe.

#### Scenario: Sélection d'un lien
- **WHEN** l'utilisateur touche un lien
- **THEN** les musiciens communs s'affichent avec leurs rôles et périodes connus dans chaque groupe

#### Scenario: Sélection d'un groupe
- **WHEN** l'utilisateur touche un groupe
- **THEN** ses liens directs sont mis en évidence et un accès à sa fiche est proposé

#### Scenario: Nom de scène
- **WHEN** un musicien commun à deux groupes porte aussi un nom de scène dans un autre groupe
- **THEN** il s'affiche sous le nom que lui donnent les deux groupes reliés
- **AND** si ces deux groupes lui donnent des noms différents, les deux noms s'affichent

### Requirement: Filtre par style
Le système SHALL permettre de limiter le graphe à un ou plusieurs styles, chacun étant une famille, une sous-famille ou un genre précis. Le style d'un projet parallèle n'étant pas connu, le filtre porte sur les groupes de la bibliothèque.

#### Scenario: Filtre actif
- **WHEN** l'utilisateur choisit un style
- **THEN** seuls les groupes de ce style et les liens entre eux restent affichés

#### Scenario: Filtre et projets parallèles
- **WHEN** l'utilisateur choisit un style alors que les projets parallèles sont affichés
- **THEN** seuls restent les projets parallèles liés à un groupe affiché, quel que soit leur style

#### Scenario: Filtre et groupes sans lien
- **WHEN** des groupes du style choisi n'ont aucun lien entre eux
- **THEN** ils sont visibles à côté des autres, et leur nombre est indiqué

#### Scenario: Plusieurs familles
- **WHEN** l'utilisateur ajoute une seconde famille
- **THEN** les groupes de l'une ou de l'autre s'affichent, avec les liens entre eux

#### Scenario: Genre précis d'une famille
- **WHEN** l'utilisateur choisit un genre dans une famille déjà ajoutée
- **THEN** ce genre remplace la famille parmi les styles affichés, et le graphe se limite à ses groupes

### Requirement: Fluidité sur mobile
Le graphe SHALL être affiché en moins de 3 secondes et rester manipulable au doigt (déplacement, zoom) pour 300 groupes et 1 000 liens, sur un téléphone de milieu de gamme.

#### Scenario: Bibliothèque de 300 groupes
- **WHEN** l'utilisateur ouvre la constellation avec 300 groupes et 1 000 liens
- **THEN** elle s'affiche en moins de 3 secondes et répond au déplacement et au zoom

### Requirement: Alternative en liste
Le système SHALL proposer les mêmes liens sous forme de liste, lisible par un lecteur d'écran.

#### Scenario: Vue en liste
- **WHEN** l'utilisateur choisit la vue en liste
- **THEN** chaque groupe est présenté avec les groupes liés et les musiciens communs
