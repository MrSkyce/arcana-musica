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
