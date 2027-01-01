# Spec Delta

## ADDED Requirements

### Requirement: Mise à jour automatique
Le système SHALL chercher une nouvelle version de l'application à l'ouverture et à chaque retour dans l'application, puis l'installer et l'afficher sans que l'utilisateur ait à la fermer. L'écran affiché et ses filtres SHALL être conservés. La mise à jour SHALL attendre que l'utilisateur ait quitté le champ où il écrit, et que ses choix soient enregistrés ou abandonnés.

#### Scenario: Nouvelle version à l'ouverture
- **WHEN** l'utilisateur ouvre l'application alors qu'une nouvelle version est publiée
- **THEN** la nouvelle version s'affiche d'elle-même, sur l'écran demandé

#### Scenario: Retour dans l'application
- **WHEN** l'utilisateur revient dans l'application restée ouverte sur la bibliothèque filtrée, et qu'une nouvelle version a été publiée entre-temps
- **THEN** la nouvelle version affiche la bibliothèque avec les mêmes filtres

#### Scenario: Saisie en cours
- **WHEN** une nouvelle version arrive pendant que l'utilisateur écrit dans un champ
- **THEN** l'écran n'est pas rechargé tant qu'il n'a pas quitté ce champ

#### Scenario: Choix non enregistré
- **WHEN** une nouvelle version arrive pendant que l'utilisateur choisit les familles d'un genre ou importe un historique
- **THEN** l'écran n'est pas rechargé avant la fin de cette action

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
