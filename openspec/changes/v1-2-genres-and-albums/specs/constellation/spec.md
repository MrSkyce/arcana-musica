# Spec Delta

## MODIFIED Requirements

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
