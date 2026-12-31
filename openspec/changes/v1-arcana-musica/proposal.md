# Proposal

## Why

Les écoutes sont dispersées entre YouTube Music, des CD, des vinyles et des fichiers : aucun outil ne garde la trace de l'ensemble, de ce qui a plu et de ce qui relie les groupes entre eux. Arcana Musica réunit ces informations dans une application personnelle, auto-hébergée, dont les données restent à son utilisateur.

## What Changes

- Import automatique et périodique des écoutes depuis ListenBrainz, avec reprise de l'historique et sans doublons.
- Import de l'historique YouTube Music depuis un export JSON de Google Takeout, lu sur l'appareil de l'utilisateur.
- Bibliothèque de groupes, albums et morceaux, avec tags et statut (à découvrir, écouté, adoré).
- Notes facultatives sur 5, par demi-points, indépendantes pour le groupe, l'album et le morceau. Cœur rapide sur un morceau, qui le passe au statut « adoré ».
- Saisie manuelle des CD, vinyles et fichiers : possession, et écoutes d'album ajoutées à l'historique.
- Fiche groupe : style, pays, membres, discographie, résumé, liens Wikipédia et YouTube Music.
- Constellation : graphe des groupes reliés par leurs musiciens, filtrable par style.
- Découverte : groupes proches et nouvelles sorties, en liste dans l'application.
- Application en français, pensée pour mobile, installable, accessible à un seul compte protégé par double authentification.

Hors V1 : statistiques détaillées, scan de code-barres, export de playlists, e-mails.

## Capabilities

### New Capabilities

- `user-access` : connexion du compte unique, double authentification et protection des données.
- `app-shell` : application web en français, mobile d'abord et installable.
- `listening-history` : import des écoutes, reprise de l'historique, dédoublonnage et consultation.
- `takeout-import` : import d'un historique YouTube Music exporté par Google Takeout.
- `metadata-enrichment` : reconnaissance des écoutes, données issues des sources externes, respect des limites de débit et des saisies de l'utilisateur.
- `music-library` : groupes, albums, morceaux, tags et statuts.
- `ratings` : notes sur 5, moyenne du groupe et cœur.
- `manual-entry` : saisie des CD, vinyles et fichiers, possession et écoutes d'album.
- `artist-profile` : fiche d'un groupe.
- `constellation` : graphe des liens entre groupes.
- `discovery` : groupes proches et nouvelles sorties.

### Modified Capabilities

Aucune : le projet n'a pas encore de spécification.

## Impact

- **Code** : dépôt vide aujourd'hui. Création du front, de l'API, des synchronisations et de l'infrastructure.
- **Services externes** : ListenBrainz, MusicBrainz, Cover Art Archive, Wikidata et Wikipédia. YouTube Music par lien de recherche uniquement.
- **AWS (eu-west-3)** : S3, CloudFront, Cognito, API Gateway, Lambda, DynamoDB, SQS, EventBridge Scheduler, SSM, Route 53, un certificat ACM (en `us-east-1`) et une alerte de budget.
- **Prérequis côté utilisateur** : un compte ListenBrainz alimenté par un outil qui y envoie les écoutes de YouTube Music (test concluant), un compte AWS accessible par SSO et une zone Route 53 à laquelle le domaine parent est délégué.
- **Dépôt public** : aucun secret, identifiant privé ni donnée d'écoute réelle ne doit y entrer.
