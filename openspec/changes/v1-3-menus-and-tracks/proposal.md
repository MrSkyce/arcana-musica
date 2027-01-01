# Proposal

## Why

La fiche d'un morceau est presque vide : ni album, ni durée, ni musiciens. Les filtres de la bibliothèque et de la constellation, les deux écrans qui comptent le plus pour l'utilisateur, utilisent les menus du navigateur, peu esthétiques et longs à parcourir au doigt.

Par ailleurs, l'utilisateur ne peut savoir ni quelle version de l'application il utilise, ce qui a gêné les essais de la version 1.2, ni si des données manquent parce qu'elles attendent encore d'être lues.

## What Changes

- **Version affichée** : le menu indique le numéro de version et la date de la livraison.
- **Mises à jour en attente** : le menu indique combien de mises à jour restent à traiter et environ combien de temps il faut, ou que tout est à jour.
- **Panneaux de choix** : les six filtres de la bibliothèque et les styles de la constellation se choisissent dans un panneau au bas de l'écran. Les filtres tiennent sur moins de lignes.
- **Fiche d'un morceau** : elle montre l'album, la durée et les musiciens, qui sont les membres du groupe à la sortie de l'album.

## Capabilities

### New Capabilities

- `track-profile` : ce que montre la fiche d'un morceau.

### Modified Capabilities

- `app-shell` : version affichée et panneaux de choix.
- `music-library` : filtres compacts.
- `metadata-enrichment` : mises à jour en attente.

## Impact

- **Frontend** : menu, filtres de la bibliothèque et de la constellation, fiche d'un morceau.
- **API** : une nouvelle route, pour les mises à jour en attente ; la fiche d'un morceau indique aussi son album et ses musiciens.
- **Données** : aucune donnée nouvelle sur les morceaux, tout est déjà connu.
- **Tâches de fond** : elles mesurent leur durée ; aucune requête de plus vers les sources.
- **Infrastructure** : la route, et le droit pour l'API de lire la taille de la file. Aucun nouveau service AWS, aucune nouvelle dépendance.
