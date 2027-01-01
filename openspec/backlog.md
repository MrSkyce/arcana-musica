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

## Effacer des écoutes non reconnues

Depuis la liste des écoutes non reconnues, l'utilisateur efface un morceau et toutes ses écoutes, par exemple quand ce n'est pas de la musique.

Aujourd'hui, seule une écoute d'album saisie à la main peut être supprimée. Une écoute importée reviendrait à la synchronisation ou au prochain import : il faut donc retenir ce qui a été effacé.

À préciser au moment de la spécification :

- effacer toutes les écoutes du morceau, ou aussi une seule ;
- le sort des écoutes à venir du même morceau ;
- l'annulation, et le moyen de retrouver ce qui a été effacé ;
- la même action depuis l'historique, pour une écoute reconnue.

## Revenir à l'écran d'où l'on vient

Le lien de retour ramène à l'écran précédent, avec sa recherche, ses filtres et sa position.

Aujourd'hui, la fiche d'un groupe propose toujours « Retour aux écoutes », même quand on vient de la bibliothèque, de la constellation ou de la découverte. Après une correction, le retour mène aussi aux écoutes, et non à la liste des écoutes non reconnues, où l'on voudrait continuer.

## Nommer tous les instruments en français

« membranophone » s'affiche tel quel. MusicBrainz désigne ainsi tout instrument à membrane, le plus souvent des tambours. C'est le plus fréquent des 82 rôles qui ne sont pas traduits.

À préciser au moment de la spécification :

- le mot à afficher : « batterie », ou « batterie ou percussions » ;
- les autres rôles à traduire, et le sort de ceux qui n'en sont pas vraiment, comme « eponymous ».

## Montrer toutes les écoutes d'un groupe

La fiche annonce le nombre total d'écoutes, mais ne liste que les 10 dernières sans le dire : les deux ne correspondent pas. Un même morceau y figure autant de fois qu'il a été écouté.

À préciser au moment de la spécification :

- afficher la suite à la demande, ou écrire seulement « les 10 dernières » ;
- une ligne par écoute, ou une ligne par morceau avec son nombre d'écoutes.

## Reconnaître les chaînes officielles

Une partie des écoutes venues de YouTube Music porte le nom de la chaîne, tel que « Groupe Official », et non celui du groupe. Elles restent non reconnues : 42 morceaux sur 171 au 1er janvier 2027, tous d'un groupe déjà connu de l'application. Retirer ce suffixe avant la recherche devrait en reconnaître une bonne part.

À préciser au moment de la spécification :

- les suffixes concernés, sans abîmer le nom d'un vrai groupe ;
- la reprise des écoutes déjà importées.

## Regrouper les genres

Les filtres par style proposent des familles, plutôt que la liste complète des genres. La bibliothèque en compte 307 au 1er janvier 2027, dont 109 ne servent qu'à un seul groupe.

À préciser au moment de la spécification :

- les familles, et la façon d'y ranger les genres : règles fixes, choix de l'utilisateur, ou les deux ;
- un genre qui relève de deux familles, comme « folk metal » ;
- la possibilité de filtrer encore par genre précis, dans une famille ;
- l'application à la bibliothèque et à la constellation.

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
