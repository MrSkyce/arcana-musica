# artist-profile Specification

## Purpose

Présente sur une seule page l'essentiel d'un groupe et ce que l'utilisateur en pense.

## Requirements

### Requirement: Identité du groupe
La fiche SHALL afficher le nom, les styles, le pays, la note, la moyenne, le statut et les tags du groupe.

#### Scenario: Groupe enrichi
- **WHEN** l'utilisateur ouvre la fiche d'un groupe enrichi
- **THEN** ces informations sont affichées, et la note, le statut et les tags sont modifiables sur place

#### Scenario: Information absente
- **WHEN** une information n'existe pas dans les sources
- **THEN** elle est omise, sans champ vide ni valeur inventée

### Requirement: Membres
La fiche SHALL lister les membres actuels et anciens, avec leurs rôles et leurs périodes lorsqu'ils sont connus.

#### Scenario: Plusieurs périodes
- **WHEN** un musicien a appartenu au groupe à plusieurs périodes
- **THEN** il apparaît une seule fois, avec toutes ses périodes

#### Scenario: Autres groupes d'un membre
- **WHEN** l'utilisateur touche un membre
- **THEN** ses autres groupes connus s'affichent, avec un accès à leur fiche

#### Scenario: Artiste solo
- **WHEN** la fiche concerne un artiste solo
- **THEN** elle affiche les groupes dont il est ou a été membre à la place des membres

### Requirement: Discographie
La fiche SHALL lister les albums du groupe avec leur année, leur pochette si elle existe, leur note et la mention « possédé », en séparant les albums studio des EP, singles, lives et compilations.

#### Scenario: Affichage initial
- **WHEN** l'utilisateur ouvre la discographie
- **THEN** les albums studio s'affichent en premier, du plus récent au plus ancien

#### Scenario: Pochette absente
- **WHEN** aucune pochette n'existe pour un album
- **THEN** une image neutre portant le titre la remplace

#### Scenario: Morceaux d'un album
- **WHEN** l'utilisateur ouvre un album
- **THEN** la liste de ses morceaux s'affiche, et chacun peut être noté et marqué d'un cœur

### Requirement: Résumé et lien Wikipédia
La fiche SHALL afficher un résumé court et le lien de l'article Wikipédia en français, à défaut en anglais, avec la mention de la source.

#### Scenario: Article en français
- **WHEN** le groupe a un article en français
- **THEN** le résumé et le lien proviennent de cet article

#### Scenario: Article en anglais seulement
- **WHEN** le groupe n'a un article qu'en anglais
- **THEN** le résumé et le lien proviennent de l'article anglais, et la langue est indiquée

#### Scenario: Aucun article
- **WHEN** le groupe n'a d'article dans aucune des deux langues
- **THEN** ni résumé ni lien Wikipédia ne sont affichés

### Requirement: Lien YouTube Music
La fiche SHALL proposer un lien qui ouvre la recherche du groupe dans YouTube Music.

#### Scenario: Ouverture
- **WHEN** l'utilisateur touche le lien YouTube Music
- **THEN** YouTube Music s'ouvre sur les résultats de recherche du nom du groupe
