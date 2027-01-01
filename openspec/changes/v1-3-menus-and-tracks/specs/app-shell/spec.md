# Spec Delta

## ADDED Requirements

### Requirement: Version affichée
Le système SHALL afficher dans le menu le numéro de la version utilisée, avec la date et l'heure de sa livraison.

#### Scenario: Consultation de la version
- **WHEN** l'utilisateur ouvre le menu
- **THEN** le numéro de version et sa date s'affichent sous les actions, en français

#### Scenario: Nouvelle livraison du même numéro
- **WHEN** une livraison corrige l'application sans changer son numéro de version
- **THEN** la date et l'heure affichées changent une fois cette livraison arrivée sur l'appareil

### Requirement: Panneaux de choix
Les filtres de la bibliothèque et de la constellation SHALL se choisir dans un panneau au bas de l'écran. Le panneau MUST être utilisable au doigt, au clavier et avec un lecteur d'écran.

#### Scenario: Choix dans un panneau
- **WHEN** l'utilisateur touche un filtre, puis un choix du panneau
- **THEN** le panneau se ferme, le filtre affiche ce choix et les résultats sont mis à jour

#### Scenario: Choix actuel
- **WHEN** l'utilisateur rouvre le panneau d'un filtre déjà réglé
- **THEN** le choix actuel est signalé, et un choix permet de retirer le filtre

#### Scenario: Familles de genres
- **WHEN** l'utilisateur ouvre le panneau des styles
- **THEN** le metal et ses sous-familles sont en tête, puis viennent les autres familles, chacune avec son nombre de groupes

#### Scenario: Recherche d'un genre précis
- **WHEN** l'utilisateur ouvre le panneau des genres d'une famille qui en compte plus de dix, puis écrit une partie d'un nom
- **THEN** seuls les genres dont le nom la contient restent affichés

#### Scenario: Fermeture du panneau sans choix
- **WHEN** l'utilisateur touche en dehors du panneau, touche « Fermer » ou appuie sur Échap
- **THEN** le panneau se ferme, le filtre ne change pas et reprend le focus
