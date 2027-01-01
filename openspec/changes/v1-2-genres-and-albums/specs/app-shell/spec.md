# Spec Delta

## MODIFIED Requirements

### Requirement: Menu des actions générales
Le système SHALL regrouper dans un menu, accessible depuis l'en-tête de tous les écrans, les actions qui ne dépendent pas de l'écran affiché, dont l'accès aux écoutes non reconnues, l'accès aux corrections, le rangement des genres, l'import d'un historique Google Takeout et la déconnexion.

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

#### Scenario: Accès au rangement des genres
- **WHEN** l'utilisateur choisit « Ranger les genres » dans le menu
- **THEN** le menu se ferme et l'écran de rangement des genres s'ouvre
