# Spec Delta

## Purpose

Fournit le cadre commun de l'application : langue, navigation, usage sur mobile et installation sur l'écran d'accueil.

## ADDED Requirements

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
