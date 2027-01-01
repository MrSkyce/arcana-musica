# ratings Specification

## Purpose

Permet de noter groupes, albums et morceaux, et de marquer d'un geste un morceau adoré.

## Requirements

### Requirement: Notes sur 5 par demi-points
Le système SHALL permettre de noter un groupe, un album ou un morceau de 0,5 à 5 par pas de 0,5, et MUST refuser toute autre valeur.

#### Scenario: Note valide
- **WHEN** l'utilisateur donne 3,5 à un album
- **THEN** la note est enregistrée et affichée sur l'album

#### Scenario: Valeur invalide
- **WHEN** une note de 0, de 3,7 ou de 5,5 est transmise
- **THEN** le système la refuse et conserve la note précédente

### Requirement: Notes facultatives et indépendantes
Chaque note SHALL être facultative, modifiable et effaçable, et MUST NOT modifier la note d'un autre élément.

#### Scenario: Notes différentes
- **WHEN** l'utilisateur note un morceau 5 et son album 3
- **THEN** les deux notes coexistent et la note du groupe est inchangée

#### Scenario: Effacement
- **WHEN** l'utilisateur efface une note
- **THEN** l'élément est affiché comme non noté, et non comme noté 0

### Requirement: Moyenne du groupe
La fiche groupe SHALL afficher, à côté de la note du groupe, la moyenne de toutes les notes de ses albums et morceaux, arrondie au dixième, avec le nombre de notes prises en compte.

#### Scenario: Moyenne calculée
- **WHEN** un groupe a un album noté 4 et deux morceaux notés 5 et 3,5
- **THEN** la fiche affiche une moyenne de 4,2 sur 3 notes

#### Scenario: Aucune note
- **WHEN** aucun album ni morceau du groupe n'est noté
- **THEN** la fiche n'affiche pas de moyenne

#### Scenario: Note du groupe exclue
- **WHEN** l'utilisateur change la note du groupe
- **THEN** la moyenne reste inchangée

### Requirement: Cœur sur un morceau
Le système SHALL proposer sur chaque morceau reconnu un cœur, activable en un geste, qui lui donne le statut « adoré » sans modifier sa note.

#### Scenario: Cœur activé
- **WHEN** l'utilisateur touche le cœur d'un morceau dans l'historique
- **THEN** le morceau passe au statut « adoré » et sa note reste inchangée

#### Scenario: Cœur retiré
- **WHEN** l'utilisateur touche de nouveau le cœur
- **THEN** le morceau reprend son statut par défaut

#### Scenario: Statut choisi ailleurs
- **WHEN** l'utilisateur choisit le statut « adoré » depuis la fiche du morceau
- **THEN** le cœur apparaît activé partout où le morceau est affiché
