# Backlog

Idées retenues, à spécifier dans un prochain changement OpenSpec. La V1 est archivée, rien ici n'en fait partie.

## Vérification restante de la V1

- [ ] À partir du 7 janvier 2027 : relever le coût AWS après 7 jours d'usage et vérifier qu'il reste sous le montant de l'alerte (tâche 8.3 de la V1, archivée avant ce relevé).

## Marquer les morceaux d'un album écouté

Quand l'utilisateur passe un album manuellement au statut « écouté », toutes ses pistes passent aussi en « écouté ».

À préciser au moment de la spécification :

- le sort des pistes qui ont déjà un statut choisi, en particulier « adoré » ;
- ce qui se passe si l'album change ensuite de statut.

## Répercuter une correction de nom sur toutes les écoutes

Quand l'utilisateur corrige un nom de groupe ou d'album, la correction s'applique à tous les noms et titres concernés de la liste des écoutes.

Aujourd'hui, une correction ne vaut que pour les écoutes du même morceau (même artiste et même titre).

À préciser au moment de la spécification :

- la façon de corriger : choisir le bon groupe ou album dans MusicBrainz, ou saisir un nom libre ;
- le sort des morceaux déjà corrigés un par un ;
- l'application de la correction aux écoutes à venir ;
- la possibilité de revenir en arrière.

## Page des supports physiques et liste de souhaits

Une page réunit les albums possédés sur un support physique : vinyle, CD et autres. Une liste de souhaits garde ceux que l'utilisateur voudrait acquérir.

Aujourd'hui, un album peut être marqué comme possédé en CD, en vinyle ou en fichier, et la bibliothèque se filtre par support. Rien n'existe pour les souhaits.

À préciser au moment de la spécification :

- les supports à ajouter, par exemple la cassette ;
- la place des fichiers, qui sont possédés mais pas physiques ;
- le contenu d'un souhait : l'album seul, ou aussi le support et l'édition voulus ;
- le passage d'un souhait à un album possédé, une fois acquis ;
- l'accès à la page, la barre du bas ayant déjà quatre sections.

## Ajout d'un support par scan de code-barres

Prévu après la V1 dans `SPEC.md`. L'utilisateur scanne le code-barres d'un vinyle ou d'un CD avec son téléphone pour l'ajouter à ses supports, ou à sa liste de souhaits. À spécifier avec la page précédente, ou à sa suite.

## Page de statistiques d'écoute

Prévu après la V1 dans `SPEC.md` (« statistiques détaillées »). Une nouvelle page donne des statistiques sur les écoutes : par morceau, par album, par genre, etc.

À préciser au moment de la spécification :

- les autres regroupements utiles, par exemple par groupe, par support ou par source ;
- les périodes : semaine, mois, année, depuis le début ;
- la mesure : le nombre d'écoutes, ou aussi le temps d'écoute, que l'application n'enregistre pas aujourd'hui ;
- le compte d'un album écouté en entier sur CD ou vinyle, enregistré comme une seule écoute ;
- le sort des écoutes non reconnues, qui n'ont ni album ni genre ;
- l'accès à la page, comme pour celle des supports physiques.
