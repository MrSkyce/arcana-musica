# manual-entry Specification

## Purpose

Fait entrer dans la bibliothèque et l'historique la musique qui ne passe pas par le streaming : CD, vinyles et fichiers.

## Requirements

### Requirement: Enregistrement d'un album possédé
Le système SHALL permettre de marquer un album comme possédé, sur un ou plusieurs supports parmi CD, vinyle et fichier.

#### Scenario: Ajout d'un vinyle
- **WHEN** l'utilisateur recherche un album, le choisit et indique « vinyle »
- **THEN** l'album entre dans la bibliothèque avec la mention « possédé » et le support vinyle

#### Scenario: Deux supports
- **WHEN** l'utilisateur ajoute le support CD à un album déjà possédé en vinyle
- **THEN** l'album affiche les deux supports

#### Scenario: Retrait
- **WHEN** l'utilisateur retire le dernier support d'un album
- **THEN** la mention « possédé » disparaît, et l'album reste dans la bibliothèque avec ses notes et ses écoutes

### Requirement: Saisie libre
Le système SHALL permettre de saisir à la main l'artiste et le titre d'un album introuvable dans les sources externes, et de le rattacher plus tard à un album identifié.

#### Scenario: Album introuvable
- **WHEN** la recherche ne donne pas l'album et que l'utilisateur saisit l'artiste et le titre
- **THEN** l'album est créé et peut être noté, tagué et marqué comme possédé

#### Scenario: Rattachement ultérieur
- **WHEN** l'utilisateur rattache un album saisi librement à un album identifié
- **THEN** ses notes, tags, supports et écoutes sont conservés sur l'album identifié

### Requirement: Écoute d'un album
Le système SHALL permettre d'enregistrer une écoute d'un album possédé, datée de maintenant par défaut, dans le même historique que les écoutes importées.

#### Scenario: Écoute immédiate
- **WHEN** l'utilisateur touche « Je l'écoute » sur un album possédé en vinyle
- **THEN** une écoute d'album datée de l'instant et de source « vinyle » s'ajoute à l'historique

#### Scenario: Écoute passée
- **WHEN** l'utilisateur choisit une date antérieure
- **THEN** l'écoute est placée à cette date dans l'historique

#### Scenario: Plusieurs supports
- **WHEN** l'album est possédé sur plusieurs supports
- **THEN** le système demande lequel est écouté

### Requirement: Suppression d'une écoute saisie
Le système SHALL permettre de supprimer une écoute saisie à la main.

#### Scenario: Erreur de saisie
- **WHEN** l'utilisateur supprime une écoute saisie par erreur
- **THEN** elle disparaît de l'historique et l'album reste possédé
