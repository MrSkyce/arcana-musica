# Spec Delta

## ADDED Requirements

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
