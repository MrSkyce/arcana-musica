# Backlog

Idées retenues, à spécifier dans un prochain changement OpenSpec. Les versions 1.0, 1.1 et 1.2 sont archivées, rien ici n'en fait partie.

La version 1.1 a apporté les corrections issues des premiers jours d'usage. En restent exclus : saisir un nom libre pour un groupe ou un album absent de MusicBrainz, et effacer une écoute reconnue.

La version 1.2 a apporté les familles de genres, les pistes qui suivent leur album et la mise à jour automatique de l'application.

## Vérification restante de la V1

- [ ] À partir du 7 janvier 2027 : relever le coût AWS après 7 jours d'usage et vérifier qu'il reste sous le montant de l'alerte (tâche 8.3 de la V1, archivée avant ce relevé).

## Compléter la fiche d'un morceau

La fiche d'un morceau ne montre aujourd'hui que son titre, ses artistes, ses écoutes et les saisies de l'utilisateur. Y ajouter :

- **l'album**, avec un lien vers sa fiche : il est déjà connu, il suffit de l'afficher ;
- **la durée** : MusicBrainz la donne pour la plupart des morceaux ;
- **les musiciens** qui jouent sur le morceau, avec leur instrument en français et un lien vers leurs autres groupes.

À trancher au moment de la spécifier :

- les musiciens d'un morceau sont souvent absents de MusicBrainz : ne rien afficher, ou montrer les membres du groupe à la date de l'album, en le précisant ;
- quand lire ces informations : à l'ouverture de la fiche, avec une courte attente, ou en arrière-plan pour tous les morceaux, à une requête par seconde.

## Mises à jour en attente dans le menu

Le menu indique combien de mises à jour restent à traiter, et environ combien de temps il faut pour les finir. L'utilisateur sait ainsi pourquoi un album ou un musicien manque encore, par exemple après un gros import ou la correction d'un groupe.

Ces mises à jour passent par une file d'attente, à une requête par seconde vers MusicBrainz. AWS en donne un nombre approximatif.

À préciser au moment de la spécification :

- la mesure affichée : un nombre de mises à jour, une durée estimée, ou les deux ; une mise à jour demande plus ou moins de requêtes, donc la durée reste approximative ;
- le détail utile : morceaux à reconnaître, groupes à compléter, musiciens à lire ;
- ce qui a échoué plusieurs fois et attend une nouvelle tentative : le montrer ou non ;
- l'affichage quand il n'y a rien à traiter : « À jour », ou rien.

## Version visible dans l'application

Rien n'indique quelle version de l'application est affichée. C'est gênant pour savoir si une livraison est arrivée sur l'appareil, comme l'ont montré les essais de la version 1.2. L'afficher, par exemple au bas du menu.

À préciser au moment de la spécification :

- ce qui est affiché : le numéro de version, et sans doute la date de la livraison, car plusieurs livraisons précèdent chaque numéro ;
- un lien vers la liste des nouveautés, ou rien de plus.

## Menus de style et de genre plus compacts

Les menus « Style » et « Genre » de la bibliothèque et de la constellation sont ceux du navigateur : peu esthétiques, et longs à parcourir sur un téléphone. Les remplacer par des menus propres à l'application, plus compacts.

À préciser au moment de la spécification :

- la présentation : une liste qui s'ouvre sous le champ, un panneau en bas de l'écran, ou des étiquettes à toucher ;
- le sort des autres menus de la bibliothèque (type, statut, tag, possession) : les changer aussi, pour garder un ensemble cohérent ;
- un champ de recherche dans la liste des genres, qui peut être longue.

Ces menus doivent rester utilisables au clavier et avec un lecteur d'écran, ce que ceux du navigateur offrent d'office.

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
