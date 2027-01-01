# user-access Specification

## Purpose

Réserve l'application et ses données à un seul utilisateur, authentifié par mot de passe et second facteur.

## Requirements

### Requirement: Connexion avec double authentification
Le système SHALL exiger un mot de passe et un code temporaire (TOTP) pour ouvrir une session.

#### Scenario: Connexion réussie
- **WHEN** l'utilisateur saisit son mot de passe puis un code TOTP valide
- **THEN** la session s'ouvre et l'application affiche ses données

#### Scenario: Code incorrect
- **WHEN** l'utilisateur saisit le bon mot de passe mais un code TOTP invalide
- **THEN** aucune session n'est ouverte

#### Scenario: Première connexion
- **WHEN** l'utilisateur se connecte pour la première fois
- **THEN** le système impose l'enregistrement d'une application TOTP avant de donner accès aux données

### Requirement: Inscription désactivée
Le système MUST NOT permettre la création d'un compte depuis l'application ou son service d'authentification.

#### Scenario: Tentative d'inscription
- **WHEN** un visiteur tente de créer un compte
- **THEN** la demande est refusée et aucun compte n'est créé

### Requirement: Données inaccessibles sans session
Le système MUST refuser toute lecture ou écriture de données sans session valide, et les fichiers publics de l'application MUST NOT contenir de donnée personnelle.

#### Scenario: Appel sans session
- **WHEN** une requête de données arrive sans jeton, ou avec un jeton expiré ou falsifié
- **THEN** le système répond 401 et ne renvoie aucune donnée

#### Scenario: Visiteur non connecté
- **WHEN** un visiteur non connecté ouvre l'adresse de l'application
- **THEN** il ne voit que l'écran de connexion

### Requirement: Session durable et révocable
Le système SHALL garder la session ouverte 30 jours sans nouvelle saisie, et SHALL permettre de se déconnecter.

#### Scenario: Retour dans l'application
- **WHEN** l'utilisateur rouvre l'application moins de 30 jours après sa connexion
- **THEN** il accède à ses données sans saisir de nouveau ses identifiants

#### Scenario: Déconnexion
- **WHEN** l'utilisateur se déconnecte
- **THEN** l'appareil ne donne plus accès aux données sans nouvelle connexion

### Requirement: Limitation de débit
Le système SHALL limiter le débit des requêtes reçues par l'API.

#### Scenario: Rafale de requêtes
- **WHEN** le nombre de requêtes dépasse la limite configurée
- **THEN** les requêtes excédentaires reçoivent une réponse 429
