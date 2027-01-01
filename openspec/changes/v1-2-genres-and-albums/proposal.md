# Proposal

## Why

Les filtres par style proposent tous les genres de MusicBrainz à plat. La bibliothèque en compte 268, dont 107 ne servent qu'à un seul groupe : trouver un style dans le menu est long, et réunir « tout le black metal » est impossible. Or la bibliothèque et la constellation sont les deux écrans qui comptent le plus pour l'utilisateur, et le metal son principal intérêt.

Par ailleurs, un album marqué « écouté » à la main laisse ses pistes « à découvrir », ce qui est contradictoire.

## What Changes

- **Familles de genres** : chaque genre est rangé par l'application dans une ou plusieurs familles, y compris les genres qui apparaîtront plus tard.
- **Metal en tête** : la famille Metal est la première du menu et se découpe en 12 sous-familles. Les autres familles suivent, sans découpage.
- **Filtres** : la bibliothèque et la constellation filtrent par famille ou sous-famille. Un second menu permet ensuite de choisir un genre précis.
- **Rangement modifiable** : un nouvel écran, accessible depuis le menu, permet de changer les familles d'un genre et de revenir au rangement d'origine.
- **Pistes d'un album écouté** : quand l'utilisateur donne à un album le statut « écouté » ou « adoré », ses pistes sans statut choisi s'affichent « écouté », tant que l'album garde ce statut.
- **Mise à jour automatique** : l'application affiche d'elle-même sa nouvelle version, sans qu'il faille la fermer. Ajout décidé après les essais, où une version déployée restait invisible.

## Capabilities

### New Capabilities

- `genre-families` : rangement des genres en familles et sous-familles, et sa modification par l'utilisateur.

### Modified Capabilities

- `music-library` : filtre par famille, puis par genre ; statut par défaut des pistes d'un album écouté.
- `constellation` : filtre par famille, puis par genre.
- `app-shell` : accès au rangement des genres depuis le menu ; mise à jour automatique.

## Impact

- **Frontend** : filtres de la bibliothèque et de la constellation, nouvel écran de rangement, menu, statut affiché des pistes.
- **API** : deux nouvelles routes, pour lire le rangement des genres et pour le modifier ; les réponses sur les morceaux indiquent si leur album est marqué écouté.
- **Données** : les genres déplacés par l'utilisateur s'ajoutent à la table existante, sans migration.
- **Tâches de fond** : aucun changement, et aucune requête de plus vers les sources.
- **Infrastructure** : les deux routes seulement ; aucun nouveau service AWS, aucune nouvelle dépendance.
