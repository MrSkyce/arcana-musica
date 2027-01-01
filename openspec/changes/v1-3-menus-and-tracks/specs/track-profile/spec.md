# Spec Delta

## Purpose

Présente un morceau avec ce qui l'entoure : son album, sa durée et les musiciens qui y jouent, avec un accès à leurs autres groupes.

## ADDED Requirements

### Requirement: Album du morceau
La fiche d'un morceau SHALL afficher l'album auquel ses écoutes sont rattachées, avec un lien vers la fiche de cet album.

#### Scenario: Album connu
- **WHEN** l'utilisateur ouvre la fiche d'un morceau écouté
- **THEN** le nom de son album s'affiche et mène à la fiche de l'album

#### Scenario: Album corrigé
- **WHEN** l'utilisateur a remplacé l'album de ce morceau
- **THEN** la fiche affiche l'album choisi

#### Scenario: Plusieurs albums
- **WHEN** les écoutes du morceau sont rattachées à plusieurs albums
- **THEN** chacun s'affiche avec son lien

### Requirement: Durée du morceau
La fiche d'un morceau SHALL afficher sa durée en minutes et secondes, telle que la donne la liste des pistes de son album. La fiche MUST s'afficher sans attendre cette durée.

#### Scenario: Durée connue
- **WHEN** la liste des pistes de l'album donne une durée de 245 secondes
- **THEN** la fiche affiche « 4 min 05 »

#### Scenario: Autre édition de l'album
- **WHEN** le morceau figure dans la liste des pistes sous un autre identifiant mais avec le même titre
- **THEN** la durée de cette piste s'affiche

#### Scenario: Durée inconnue
- **WHEN** la source ne répond pas, ou que le morceau ne figure pas dans la liste des pistes
- **THEN** la fiche s'affiche sans durée et sans message d'erreur

### Requirement: Musiciens du morceau
La fiche d'un morceau SHALL présenter comme musiciens les membres du groupe à la sortie de l'album, avec leurs instruments en français et un lien vers leur fiche, et SHALL indiquer l'année retenue.

#### Scenario: Membres de l'époque
- **WHEN** l'album est sorti en 1994
- **THEN** seuls les membres dont une période couvre 1994 s'affichent, sous la mention « Membres du groupe en 1994 »

#### Scenario: Ancien membre
- **WHEN** un membre a quitté le groupe avant l'année de l'album, ou l'a rejoint après
- **THEN** il ne figure pas parmi les musiciens du morceau

#### Scenario: Membre sans dates
- **WHEN** la source ne donne aucune date pour un membre
- **THEN** il s'affiche avec la mention « période inconnue »

#### Scenario: Plusieurs artistes crédités
- **WHEN** un morceau crédite plusieurs artistes
- **THEN** les musiciens affichés sont les membres du premier groupe crédité

#### Scenario: Musiciens indéterminés
- **WHEN** l'artiste est un musicien solo, que l'album est une compilation, ou que la date de l'album ou les membres du groupe sont inconnus
- **THEN** la fiche n'affiche pas de musiciens
