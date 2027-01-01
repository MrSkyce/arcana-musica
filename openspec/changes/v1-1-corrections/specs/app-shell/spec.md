# Spec Delta

## ADDED Requirements

### Requirement: Retour à l'écran précédent
Le lien de retour d'un écran SHALL ramener à l'écran d'où vient l'utilisateur, dans l'état où il l'a quitté, et SHALL nommer cette destination.

#### Scenario: Fiche ouverte depuis la bibliothèque
- **WHEN** l'utilisateur ouvre la fiche d'un groupe depuis une recherche dans la bibliothèque, puis touche le lien de retour
- **THEN** la bibliothèque s'affiche avec la même recherche, les mêmes filtres et à la même hauteur

#### Scenario: Retour à l'historique
- **WHEN** l'utilisateur ouvre une fiche après avoir fait défiler l'historique, puis revient
- **THEN** l'historique s'affiche à la même hauteur, sans avoir à recharger les écoutes plus anciennes à la main

#### Scenario: Fiches successives
- **WHEN** l'utilisateur passe de la fiche d'un groupe à celle d'un autre groupe d'un membre, puis touche le lien de retour
- **THEN** la fiche du premier groupe s'affiche, et son propre lien de retour mène à l'écran d'origine

#### Scenario: Retour après une correction
- **WHEN** l'utilisateur corrige un morceau depuis la liste des écoutes non reconnues, puis touche le lien de retour
- **THEN** la liste des écoutes non reconnues s'affiche, sans le morceau corrigé

#### Scenario: Écran ouvert directement
- **WHEN** un écran est ouvert par son adresse, sans écran précédent
- **THEN** le lien de retour mène à la section dont dépend cet écran

## MODIFIED Requirements

### Requirement: Menu des actions générales
Le système SHALL regrouper dans un menu, accessible depuis l'en-tête de tous les écrans, les actions qui ne dépendent pas de l'écran affiché, dont l'accès aux écoutes non reconnues, l'accès aux corrections, l'import d'un historique Google Takeout et la déconnexion.

#### Scenario: Ouverture du menu
- **WHEN** l'utilisateur touche le bouton de menu de l'en-tête
- **THEN** les actions générales s'affichent, la déconnexion en dernier

#### Scenario: Choix d'une action
- **WHEN** l'utilisateur choisit l'import d'un historique
- **THEN** le menu se ferme et l'écran d'import s'ouvre

#### Scenario: Accès aux écoutes non reconnues
- **WHEN** l'utilisateur choisit « Voir les écoutes non reconnues » dans le menu
- **THEN** le menu se ferme et la liste des écoutes non reconnues s'ouvre ; l'historique ne porte plus ce lien

#### Scenario: Accès aux corrections
- **WHEN** l'utilisateur choisit « Voir les corrections » dans le menu
- **THEN** le menu se ferme et l'écran des corrections s'ouvre

#### Scenario: Fermeture sans choix
- **WHEN** l'utilisateur touche en dehors du menu ou appuie sur Échap
- **THEN** le menu se ferme sans rien déclencher, et le bouton de menu reprend le focus
