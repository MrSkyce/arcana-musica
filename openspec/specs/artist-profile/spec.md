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

### Requirement: Rôles en français
Le système SHALL afficher en français les rôles des musiciens, sur la fiche d'un groupe comme dans la constellation. Un rôle sans traduction connue SHALL être affiché tel que la source le donne.

#### Scenario: Instrument à membrane
- **WHEN** la source indique « membranophone » pour un musicien
- **THEN** son rôle affiché est « batterie »

#### Scenario: Rôles de même traduction
- **WHEN** deux rôles d'un musicien ont la même traduction
- **THEN** elle n'est affichée qu'une fois

#### Scenario: Rôle inconnu
- **WHEN** la source donne un rôle que le système ne sait pas traduire
- **THEN** il est affiché tel quel

### Requirement: Écoutes du groupe par morceau
La fiche SHALL indiquer le nombre total d'écoutes du groupe et lister les morceaux écoutés, du plus récemment écouté au plus ancien, avec pour chacun son nombre d'écoutes et la date de la dernière. Tous les morceaux écoutés SHALL être accessibles depuis la fiche.

#### Scenario: Morceau écouté plusieurs fois
- **WHEN** un morceau a été écouté cinq fois
- **THEN** il occupe une seule ligne, qui indique 5 écoutes et la date de la dernière

#### Scenario: Nombreux morceaux
- **WHEN** plus de 10 morceaux du groupe ont été écoutés
- **THEN** les 10 premiers s'affichent, avec un bouton qui indique le nombre de morceaux restants et les affiche

#### Scenario: Total cohérent
- **WHEN** tous les morceaux sont affichés
- **THEN** la somme de leurs écoutes est égale au total annoncé, albums écoutés en entier compris

#### Scenario: Accès au morceau
- **WHEN** l'utilisateur touche un morceau reconnu de cette liste
- **THEN** la fiche du morceau s'ouvre

### Requirement: Noms de scène d'un membre
La fiche SHALL afficher les noms de scène connus d'un membre à part de ses autres groupes, comme une simple information, sans lien.

#### Scenario: Nom de scène d'un membre
- **WHEN** l'utilisateur touche un membre qui a aussi un nom de scène
- **THEN** ce nom s'affiche en texte simple sous ses autres groupes, et ne figure pas parmi eux

### Requirement: Vrai nom et projets liés
La fiche SHALL afficher le vrai nom connu d'un artiste comme une simple information, sans lien. Elle SHALL lister à part, avec un accès à leur fiche, les autres noms sous lesquels l'artiste ou le groupe joue et les groupes qui en sont issus.

#### Scenario: Vrai nom d'un artiste
- **WHEN** l'utilisateur ouvre la fiche d'un artiste connu sous un nom de scène
- **THEN** son vrai nom s'affiche en haut de la fiche, en texte simple, et ne figure pas parmi les projets liés

#### Scenario: Projet lié
- **WHEN** l'artiste ou le groupe joue aussi sous un autre nom, ou qu'un autre groupe en est issu
- **THEN** ce nom figure parmi les projets liés et mène à sa fiche
