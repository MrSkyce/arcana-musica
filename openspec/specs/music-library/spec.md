# music-library Specification

## Purpose

Organise les groupes, albums et morceaux de l'utilisateur, avec ses tags et ses statuts.

## Requirements

### Requirement: Alimentation par les écoutes
Le système SHALL ajouter à la bibliothèque le groupe, l'album et le morceau de chaque écoute reconnue.

#### Scenario: Premier morceau d'un groupe
- **WHEN** une écoute reconnue concerne un groupe absent de la bibliothèque
- **THEN** le groupe, l'album s'il est connu et le morceau y sont ajoutés

### Requirement: Ajout manuel
Le système SHALL permettre de rechercher un groupe ou un album et de l'ajouter à la bibliothèque sans l'avoir écouté.

#### Scenario: Ajout d'un groupe à découvrir
- **WHEN** l'utilisateur recherche un groupe et l'ajoute
- **THEN** le groupe apparaît dans la bibliothèque avec le statut « à découvrir »

#### Scenario: Groupe déjà présent
- **WHEN** l'utilisateur ajoute un groupe déjà présent
- **THEN** aucun doublon n'est créé et la fiche existante s'ouvre

### Requirement: Statut
Le système SHALL donner à chaque groupe, album et morceau un statut parmi « à découvrir », « écouté » et « adoré ». Sans choix de l'utilisateur, le statut est « écouté » s'il existe au moins une écoute, « à découvrir » sinon.

#### Scenario: Statut par défaut après écoute
- **WHEN** un élément sans statut choisi reçoit sa première écoute
- **THEN** son statut passe de « à découvrir » à « écouté »

#### Scenario: Statut choisi
- **WHEN** l'utilisateur a choisi un statut et qu'une nouvelle écoute arrive
- **THEN** le statut choisi est conservé

#### Scenario: Retour au statut par défaut
- **WHEN** l'utilisateur retire le statut qu'il avait choisi
- **THEN** le statut par défaut s'applique de nouveau

### Requirement: Tags
Le système SHALL permettre d'ajouter et de retirer des tags libres sur un groupe, un album ou un morceau, distincts des styles fournis par les sources externes.

#### Scenario: Ajout d'un tag
- **WHEN** l'utilisateur saisit un tag sur un album
- **THEN** le tag est enregistré et proposé ensuite à la saisie sur les autres éléments

#### Scenario: Variante de casse
- **WHEN** l'utilisateur saisit un tag existant avec une autre casse ou des espaces superflus
- **THEN** le tag existant est réutilisé

### Requirement: Recherche et filtres
Le système SHALL permettre de chercher dans la bibliothèque par nom et de la filtrer par type, statut, tag, style et possession.

#### Scenario: Filtres combinés
- **WHEN** l'utilisateur filtre les albums « adorés » portant un tag donné
- **THEN** seuls les albums qui remplissent les deux conditions s'affichent

#### Scenario: Recherche sans accents
- **WHEN** l'utilisateur cherche un nom sans ses accents ni ses majuscules
- **THEN** les éléments correspondants sont trouvés

#### Scenario: Aucun résultat
- **WHEN** aucun élément ne correspond
- **THEN** le système l'indique et propose d'effacer les filtres
