# Proposal

## Why

Les premiers jours d'usage de la V1 ont fait apparaître des gênes concrètes : des écoutes non reconnues impossibles à écarter, des retours au mauvais écran, un total d'écoutes qui ne correspond pas à la liste affichée, et des corrections à refaire morceau par morceau. Les régler maintenant rend aussi les données plus justes, avant les statistiques et le regroupement des genres.

## What Changes

- **Retour** : le lien de retour mène à l'écran d'où l'on vient, avec sa recherche, ses filtres et sa position.
- **Instruments** : tous les rôles connus des musiciens s'affichent en français ; « membranophone » devient « batterie ».
- **Écoutes d'un groupe** : la fiche liste les morceaux écoutés, chacun avec son nombre d'écoutes, et permet de tous les voir. Le total annoncé correspond à la liste.
- **Chaînes officielles** : un artiste nommé « Groupe Official » est recherché aussi sous le nom « Groupe ».
- **Effacement** : un morceau non reconnu peut être effacé, avec ses écoutes passées et à venir.
- **Recherche** : la liste des écoutes non reconnues se filtre par titre ou par artiste.
- **Musiciens invités** : un musicien seulement invité sur les morceaux des autres n'est plus compté comme un groupe de la bibliothèque.
- **Correction d'un groupe ou d'un album** : un seul choix dans MusicBrainz vaut pour toutes les écoutes concernées, passées et à venir.
- **Noms de scène** : dans la constellation, un musicien porte le nom que lui donnent les groupes reliés, et non un nom de scène utilisé ailleurs.
- **Écran des corrections** : il liste les corrections et les effacements, et permet d'annuler chacun d'eux.

Hors de ce changement : saisir un nom libre pour un groupe ou un album absent de MusicBrainz, et effacer une écoute reconnue.

## Capabilities

### New Capabilities

Aucune.

### Modified Capabilities

- `app-shell` : retour à l'écran précédent ; accès à l'écran des corrections depuis le menu.
- `artist-profile` : rôles en français ; écoutes présentées par morceau ; noms de scène, vrai nom et projets liés.
- `constellation` : nom des musiciens communs.
- `listening-history` : effacement d'un morceau non reconnu ; recherche dans les écoutes non reconnues.
- `music-library` : musiciens invités hors de la bibliothèque, de la constellation et de la découverte.
- `metadata-enrichment` : chaînes officielles ; correction d'un groupe ou d'un album ; corrections annulables.

## Impact

- **Frontend** : navigation de toutes les fiches, fiche d'un groupe, écoutes non reconnues, écran de correction, nouvel écran des corrections, menu.
- **API** : nouvelles routes pour l'effacement, la liste des corrections et leur annulation ; la route de correction existante accepte aussi un groupe ou un album ; la fiche d'un groupe rend des morceaux au lieu d'écoutes.
- **Tâches de fond** : nouvelle recherche des morceaux non reconnus dont l'artiste porte un nom de chaîne, et des morceaux d'un groupe corrigé.
- **Données** : nouveaux éléments dans la table existante, sans migration. Aucune écoute n'est supprimée de la table.
- **Infrastructure** : les nouvelles routes seulement ; aucun nouveau service AWS, aucune nouvelle dépendance.
