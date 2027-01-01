# Design

## Context

Voir `proposal.md` pour les motifs. L'existant qui façonne l'approche :

- Le rattachement d'une écoute est enregistré **par couple artiste et titre normalisés**, jamais sur l'écoute. Ce que trouvent les sources (`MATCH#…`) et ce que choisit l'utilisateur (partition `CORRECTION`) sont écrits par deux classes distinctes.
- La bibliothèque et les fiches sont calculées à la lecture, à partir des écoutes, des rattachements et des saisies.
- Une écoute importée supprimée de la table reviendrait : la synchronisation relit 7 jours, et un fichier Takeout peut être importé de nouveau.
- Un morceau introuvable n'est recherché de nouveau qu'après 30 jours.
- Chaque écran recharge ses données à l'ouverture ; les liens de retour ont une destination fixe.

Mesures du 1er janvier 2027 sur la bibliothèque réelle : 171 morceaux sans correspondance, dont 42 dont l'artiste finit par « Official ». Sur 19 de ces 42, tirés au hasard, les 19 sont trouvés dans MusicBrainz sans cette mention. 82 rôles de musiciens n'ont pas de traduction.

## Goals / Non-Goals

**Goals:**

- Garder la règle de la V1 : aucune tâche de fond n'écrit un choix de l'utilisateur.
- Rendre chaque choix annulable, en ne détruisant ni écoute ni rattachement.
- Ne rien demander de plus à MusicBrainz que les recherches nécessaires, à son rythme.

**Non-Goals:**

- Nom libre pour un groupe ou un album absent de MusicBrainz.
- Effacement d'une écoute reconnue, ou d'une seule écoute d'un morceau.
- Effacement dans ListenBrainz : l'application ne fait qu'y lire.
- Traduction des styles.

## Decisions

### 1. Effacer, c'est masquer

Un effacement enregistre le morceau, pas ses écoutes. Celles-ci restent dans la table et sont écartées à la lecture : historique, listes, totaux et recherche de correspondance. Les écoutes reçues ensuite sont enregistrées et masquées de la même façon. C'est ce qui rend le rétablissement complet.

L'historique se lit par pages : une page continue à se remplir tant que des écoutes masquées la laissent incomplète. Le bilan d'un import compte les écoutes masquées parmi les ignorées, pour que « ajoutées » corresponde à ce que l'utilisateur voit.

*Écarté* : supprimer les écoutes et retenir leurs clés. Les données seraient vraiment détruites, mais l'annulation deviendrait impossible, et il faudrait filtrer chaque écriture.

### 2. Les choix de l'utilisateur dans une seule partition

La partition `CORRECTION` reçoit trois nouvelles sortes d'éléments, à côté des corrections de morceaux existantes, dont la clé ne change pas :

| Clé de tri | Contenu |
|---|---|
| `empreinte artiste et titre` (existant) | morceau choisi |
| `ERASED#empreinte artiste et titre` | morceau effacé |
| `ARTIST#empreinte du nom d'origine` | groupe choisi |
| `ALBUM#identifiant de l'ancien album` | album choisi |

Une seule requête les lit tous. Ils sont peu nombreux : ce sont des gestes de l'utilisateur. Annuler un choix supprime son élément, rien d'autre.

### 3. Ordre de priorité, appliqué à la lecture

Pour chaque écoute, dans cet ordre : effacement ; correction du morceau ; correction du groupe ; correspondance des sources. La correction d'un album s'applique ensuite, sauf à un morceau corrigé individuellement.

- **Groupe** : le nom choisi s'affiche aussitôt, avant toute recherche. Le rattachement peut donc connaître le groupe sans connaître le morceau, ce que la V1 ne permettait pas. Ces écoutes comptent dans la fiche du groupe ; le morceau reste à corriger.
- **Album** : une simple redirection d'identifiant, comme celle des artistes fusionnés par MusicBrainz. Les saisies suivent par la règle de fusion existante, sans être déplacées dans la table : annuler la correction les rend à l'ancien album.
- **Saisies sur un groupe mal reconnu** : elles ne sont pas reportées. Un même groupe peut réunir des écoutes de plusieurs noms d'origine, dont un seul est corrigé.

*Écarté* : réécrire les écoutes ou les correspondances au moment de la correction. Plus rapide à lire, mais impossible à annuler, et à refaire pour chaque nouvelle écoute.

### 4. Recherche chez le groupe choisi

La correction d'un groupe met en file une recherche par titre, limitée aux enregistrements de ce groupe (`arid` dans MusicBrainz). Le résultat est enregistré à côté de la correspondance d'origine, avec l'identifiant du groupe : changer d'avis ou annuler n'efface rien. La tâche horaire complète ce qui manque, y compris pour les titres écoutés plus tard.

### 5. Noms de chaînes officielles

Si rien n'est trouvé sous le nom complet, MusicBrainz est interrogé une seconde fois sans la mention finale : « Official », « Official Channel » ou « VEVO ». La recherche exige déjà le même artiste et le même titre : un nom mal raccourci ne donne pas de mauvais rattachement. ListenBrainz n'est pas interrogé une seconde fois, car sa recherche est plus tolérante.

Les morceaux sans correspondance portent désormais la version des règles qui les a cherchés. Une version plus ancienne les remet en file une fois, sans attendre 30 jours. Une règle ajoutée plus tard profitera du même mécanisme.

*Écarté* : nettoyer le nom à l'import. Le nom d'origine serait perdu, et un groupe dont c'est le vrai nom ne serait plus reconnu.

### 6. Retour et état des écrans

Le lien de retour recule dans l'historique du navigateur, comme le bouton du téléphone : les deux mènent au même endroit. L'application retient l'écran de chaque étape pour nommer la destination. Sans étape précédente dans l'application, le lien mène à la section de l'écran.

Les données déjà chargées d'une liste et sa position sont gardées en mémoire, et non dans le stockage du navigateur : elles disparaissent à la fermeture et à la déconnexion. Au retour, la liste s'affiche aussitôt telle qu'elle était, puis s'actualise.

*Écarté* : passer la destination dans l'adresse ou dans chaque lien. Les fiches successives obligeraient à transporter toute la suite des écrans.

### 7. Écoutes d'un groupe

L'API rend tous les morceaux écoutés du groupe, regroupés par morceau reconnu, et non plus les 10 dernières écoutes. Le nombre de morceaux d'un groupe reste petit : l'interface affiche les 10 premiers et déplie le reste sans nouvel appel. Un album écouté en entier forme sa propre ligne, et un titre introuvable chez un groupe corrigé aussi.

### 8. Rôles

La table de traduction du frontend est complétée avec les rôles rencontrés dans la bibliothèque. Deux rôles de même traduction n'en font qu'un à l'affichage. « eponymous », qui n'est pas un instrument, devient « donne son nom au groupe ».

## Risks / Trade-offs

- [Un effacement ne supprime pas les données] → dit à l'utilisateur dans l'écran des corrections ; le but est de ne plus les voir.
- [Un homonyme est choisi par erreur pour un groupe] → choix annulable, avec le pays et la précision de MusicBrainz affichés pour distinguer les homonymes.
- [Recherche longue pour un groupe aux nombreux titres, MusicBrainz répondant souvent 503] → le nom du groupe s'affiche aussitôt ; les titres suivent en arrière-plan, avec les nouvelles tentatives existantes.
- [« batterie » inexact pour un joueur de tambour traditionnel] → choix de l'utilisateur, qui convient à sa bibliothèque.
- [Liste affichée depuis la mémoire, un instant périmée] → actualisation à chaque retour.

## Migration Plan

Aucune migration : les nouveaux éléments s'ajoutent, les anciens gardent leur forme. Un élément `MATCH` sans version de règles est traité comme ancien. Chaque groupe de tâches est livré par sa propre pull request et déployé après lecture de `cdk diff` et accord de l'utilisateur. Retour arrière : redéployer la version précédente, qui ignore les nouveaux éléments ; les morceaux effacés réapparaissent alors.
