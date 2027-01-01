# Spec Delta

## ADDED Requirements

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
