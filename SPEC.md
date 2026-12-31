# Arcana Musica — spécification V1 (31/12/2026)

## 1. Objet
Application web personnelle de suivi musical, mono-utilisateur : ce que j'écoute, ce que j'aime, les styles, les liens entre groupes, une fiche par groupe.
Sources d'écoute : YouTube Music, CD, vinyles, fichiers.

Description GitHub :
> Arcana Musica: a self-hosted music companion. Track what you listen to (streaming, CDs, vinyl), rate bands, albums and tracks, explore the links between bands through shared musicians, and discover new releases.

## 2. Contraintes
- **Dépôt public** : aucun secret, jeton, identifiant de compte AWS, nom de domaine privé ni donnée d'écoute réelle dans le code ou l'historique Git. Configuration par variables d'environnement / SSM, avec un fichier d'exemple.
- Interface en français, pensée d'abord pour mobile, installable (PWA).
- Hébergement AWS, région eu-west-3.

## 3. Fonctions V1
1. **Écoutes** : import automatique et périodique depuis ListenBrainz, sans doublons, avec reprise de l'historique.
2. **Bibliothèque** : groupes, albums, morceaux ; tags ; statut (à découvrir, écouté, adoré).
3. **Notes** : sur 5, indépendantes pour groupe, album et morceau, toutes facultatives. Cœur rapide sur un morceau. La fiche groupe affiche la moyenne des notes d'albums et de morceaux à côté de la note du groupe.
4. **Fiche groupe** : style, pays, membres, discographie, résumé court, lien Wikipédia (s'il existe), lien YouTube Music.
5. **Constellation** : graphe des groupes reliés par des musiciens communs et projets parallèles, filtrable par style.
6. **Découverte** : groupes proches et nouvelles sorties, en liste dans l'appli (pas d'e-mail).
7. **Saisie manuelle** : CD, vinyles, fichiers, avec la mention « possédé ».

**Hors V1** : statistiques détaillées, scan de code-barres, export de playlists, e-mails.

## 4. Modèle de données
- Groupe 1-n Album 1-n Morceau
- Musicien n-n Groupe (rôle, période) : crée les liens entre groupes
- Écoute : horodatage, artiste, titre, album, identifiants MusicBrainz si connus
- Identifiant de référence : MBID MusicBrainz. Les écoutes non reconnues sont conservées et corrigeables à la main.
- Les données saisies par l'utilisateur (notes, tags, statuts) ne sont jamais écrasées par une synchronisation.

## 5. Sources externes
| Source | Usage |
|---|---|
| ListenBrainz API | écoutes, recommandations |
| MusicBrainz API | groupes, albums, membres, liens ; 1 requête/s et User-Agent identifiable |
| Cover Art Archive | pochettes |
| Wikidata / Wikipédia | résumé et lien, français puis anglais |
| YouTube Music | lien de recherche uniquement (pas d'API officielle) |

Mettre en cache les réponses et respecter les limites de débit. Vérifier dans la documentation actuelle les points d'accès pour les artistes proches et les nouvelles sorties.

## 6. Architecture (proposée)
- Front statique : S3 privé + CloudFront
- Authentification : Cognito, un seul utilisateur, MFA TOTP, inscription désactivée
- API : API Gateway HTTP (autorisation JWT, limitation de débit) + Lambda Python
- Données : DynamoDB
- Synchronisation : EventBridge (écoutes et sorties)
- IaC : CDK Python ; alerte de budget ; accès AWS par SSO, sans clés en dur
- Lire `cdk diff` avant tout `cdk deploy`

## 7. Ordre de réalisation
1. Squelette du dépôt, tests, CDK, authentification
2. Synchronisation ListenBrainz et liste des écoutes
3. Enrichissement MusicBrainz / Wikipédia et fiche groupe
4. Bibliothèque, notes, saisie manuelle
5. Constellation
6. Découverte

## 8. À trancher
- **ListenBrainz** : en cours de test. Isoler le connecteur d'écoutes pour pouvoir en changer (Last.fm en repli).
- Framework front et bibliothèque de graphe
- Demi-points dans les notes
- Nom de domaine
- Licence du dépôt

## 9. Consigne
Commencer par proposer un plan et les choix ouverts, puis attendre validation avant de coder ou de déployer.
