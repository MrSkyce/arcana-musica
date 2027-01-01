# app-shell Specification

## Purpose

Fournit le cadre commun de l'application : langue, navigation, usage sur mobile et installation sur l'écran d'accueil.

## Requirements

### Requirement: Interface en français
Le système SHALL afficher en français tous les libellés, messages et dates de l'interface.

#### Scenario: Message d'erreur
- **WHEN** une action échoue
- **THEN** le message affiché est en français et indique ce que l'utilisateur peut faire

### Requirement: Utilisation sur mobile
Le système SHALL rendre toutes les fonctions utilisables sur un écran de 360 px de large, au doigt et sans défilement horizontal de la page.

#### Scenario: Petit écran
- **WHEN** l'utilisateur ouvre un écran de l'application sur un téléphone de 360 px de large
- **THEN** le contenu tient dans la largeur et chaque commande est actionnable au doigt

### Requirement: Menu des actions générales
Le système SHALL regrouper dans un menu, accessible depuis l'en-tête de tous les écrans, les actions qui ne dépendent pas de l'écran affiché, dont l'accès aux écoutes non reconnues, l'import d'un historique Google Takeout et la déconnexion.

#### Scenario: Ouverture du menu
- **WHEN** l'utilisateur touche le bouton de menu de l'en-tête
- **THEN** les actions générales s'affichent, la déconnexion en dernier

#### Scenario: Choix d'une action
- **WHEN** l'utilisateur choisit l'import d'un historique
- **THEN** le menu se ferme et l'écran d'import s'ouvre

#### Scenario: Accès aux écoutes non reconnues
- **WHEN** l'utilisateur choisit « Voir les écoutes non reconnues » dans le menu
- **THEN** le menu se ferme et la liste des écoutes non reconnues s'ouvre ; l'historique ne porte plus ce lien

#### Scenario: Fermeture sans choix
- **WHEN** l'utilisateur touche en dehors du menu ou appuie sur Échap
- **THEN** le menu se ferme sans rien déclencher, et le bouton de menu reprend le focus

### Requirement: Application installable
Le système SHALL pouvoir être installé sur l'écran d'accueil et s'ouvrir alors sans barre d'adresse.

#### Scenario: Lancement depuis l'écran d'accueil
- **WHEN** l'utilisateur installe l'application puis la lance depuis l'écran d'accueil
- **THEN** elle s'ouvre en plein écran avec son nom et son icône

### Requirement: Absence de réseau signalée
Le système SHALL s'ouvrir sans réseau et indiquer que les données ne sont pas disponibles.

#### Scenario: Ouverture hors ligne
- **WHEN** l'utilisateur ouvre l'application installée sans connexion
- **THEN** l'interface s'affiche avec un message d'absence de réseau

#### Scenario: Saisie hors ligne
- **WHEN** l'utilisateur enregistre une note sans connexion
- **THEN** le système indique que la note n'est pas enregistrée
