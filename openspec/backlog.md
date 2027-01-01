# Backlog

Idées retenues, à spécifier dans un prochain changement OpenSpec. Les versions 1.0, 1.1 et 1.2 sont archivées, rien ici n'en fait partie.

La version 1.1 a apporté les corrections issues des premiers jours d'usage. En restent exclus : saisir un nom libre pour un groupe ou un album absent de MusicBrainz, et effacer une écoute reconnue.

La fiche d'un morceau complétée, les mises à jour en attente, la version affichée et les menus compacts sont sortis de cette liste : ils sont spécifiés dans le changement `v1-3-menus-and-tracks`.

La version 1.2 a apporté les familles de genres, les pistes qui suivent leur album et la mise à jour automatique de l'application.

## Vérification restante de la V1

- [ ] À partir du 7 janvier 2027 : relever le coût AWS après 7 jours d'usage et vérifier qu'il reste sous le montant de l'alerte (tâche 8.3 de la V1, archivée avant ce relevé).

## Familles de genres modifiables

La version 1.2 permet de changer les familles d'un genre, mais pas les familles elles-mêmes : en créer, en renommer, en supprimer ou en découper une demande de modifier le code. Si le besoin revient souvent, ajouter ces actions à l'écran « Ranger les genres », sans perdre les choix déjà faits.

À décider avant de la spécifier :

- Une famille créée par l'utilisateur ne reçoit-elle que les genres qu'il y place, ou aussi les nouveaux genres dont le nom contient un mot choisi ?
- Que deviennent les genres d'une famille supprimée ?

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

La liste des écoutes est accessoire : l'essentiel est la bibliothèque et la constellation. Elle peut donc se fondre dans cette page, qui prendrait sa place dans la navigation. À décider alors :

- l'écran d'accueil, qui est aujourd'hui la liste des écoutes : la bibliothèque, par exemple ;
- la correction d'un morceau reconnu à tort, qui part aujourd'hui de cette liste : elle devrait partir aussi de la fiche du morceau ;
- la place des actions de cette liste : synchroniser, supprimer l'écoute d'un album saisie à la main.

## Interface en anglais

L'interface existe aussi en anglais. La spec de la V1 impose aujourd'hui le français.

À préciser au moment de la spécification :

- le choix de la langue : celle du téléphone, un réglage, ou les deux ;
- la langue des résumés de Wikipédia, aujourd'hui en français, puis en anglais à défaut ;
- le maintien des deux langues dans les tests et les prochaines fonctionnalités.

## Serveur MCP

Un assistant compatible MCP interroge Arcana Musica : rechercher dans la bibliothèque et les écoutes, explorer les liens entre groupes, composer une playlist, etc.

À préciser au moment de la spécification :

- la lecture seule, ou aussi des modifications (notes, tags, ajouts) ;
- la connexion de l'assistant, alors que l'application n'a qu'un compte avec double authentification ;
- la destination d'une playlist : une simple liste, ou ListenBrainz ; YouTube Music n'a pas d'API officielle. `SPEC.md` classe l'export de playlists hors V1 ;
- les données que l'utilisateur accepte de transmettre à l'assistant.

## Recommandations par un LLM

Un LLM complète les propositions de la découverte, par exemple en les expliquant ou en répondant à une envie exprimée librement. À étudier après le serveur MCP : un assistant qui lit la bibliothèque peut déjà recommander, sans coût ni clé d'API dans l'application.

À préciser au moment de la spécification :

- l'apport attendu par rapport aux groupes proches de ListenBrainz ;
- le fournisseur, le coût mensuel et sa limite ;
- la vérification des groupes proposés dans MusicBrainz, un LLM pouvant en inventer ;
- les données envoyées au fournisseur.
