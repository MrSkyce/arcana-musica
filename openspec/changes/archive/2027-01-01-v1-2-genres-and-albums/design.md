# Design

## Context

Voir `proposal.md` pour les motifs. L'existant qui façonne l'approche :

- Les genres d'un groupe viennent de MusicBrainz : 5 au plus par groupe, en anglais, du plus voté au moins voté. Un album ou un morceau reprend ceux de ses artistes.
- La bibliothèque et la constellation reçoivent ces genres de l'API et filtrent dans le navigateur. Les filtres sont dans l'adresse.
- Les saisies de l'utilisateur sont écrites par des classes que les tâches de fond n'utilisent pas.
- Le statut par défaut n'est pas enregistré : il se déduit des écoutes à l'affichage.
- Une piste jamais écoutée ni saisie n'a pas d'existence dans la bibliothèque. Seule la liste des pistes de l'album, gardée 30 jours, la connaît.

Essai du 1er janvier 2027 sur la bibliothèque réelle, avec un premier jeu de règles : 8 genres sur 268 restent à placer, 42 relèvent de plusieurs familles, et un seul des groupes de metal n'a aucune sous-famille.

## Goals / Non-Goals

**Goals:**

- Un menu court, utile sans aucun réglage.
- Un rangement défini à un seul endroit, réutilisable par les futures statistiques.
- Aucune requête de plus vers les sources.

**Non-Goals:**

- Créer, renommer ou supprimer une famille ou une sous-famille.
- Découper d'autres familles que Metal.
- Traduire les genres, ou modifier ceux d'un groupe.
- Marquer les pistes d'un album d'après une écoute enregistrée sur CD ou vinyle.

## Decisions

### 1. Le rangement est calculé par l'API

Une fonction du domaine donne les familles d'un genre. L'API rend, pour chaque genre de la bibliothèque, ses familles, ses sous-familles et s'il a été modifié. Les deux écrans lisent ce rangement et filtrent comme aujourd'hui dans le navigateur.

*Écarté* : placer les règles dans le frontend. Plus court, mais les statistiques, le serveur MCP et les recommandations prévus ensuite devraient les réécrire.

*Écarté* : enregistrer les familles avec chaque groupe. Il faudrait réécrire tous les groupes à chaque changement de règle ou de choix.

### 2. Des règles sur les mots, puis des exceptions

Un genre est rangé d'après les mots de son nom : « melodic black metal » contient « metal » et « black ». Une courte table d'exceptions traite les noms trompeurs ou sans mot utile : « djent », « grindcore » ou « nwobhm » relèvent du Metal ; « dance-pop » relève de la Pop et non de l'Électronique seule ; « symphonic metal » ne relève pas du Classique ; « deathcore » relève des genres en -core et non du Death metal, alors que « deathgrind » relève des deux.

Les règles sur les mots rangent seules les genres à venir. La liste publique des genres de MusicBrainz sert de jeu de test : elle couvre bien plus que la bibliothèque, sans contenir aucune donnée personnelle.

*Écarté* : une table complète, genre par genre. Exacte au départ, mais chaque nouveau genre tomberait dans Autres.

Les sous-familles du metal séparent les genres que peu de groupes partagent : sur la bibliothèque réelle, 6 groupes seulement relèvent à la fois du thrash et du groove, et aucun à la fois du nu metal et de l'industriel. Nu et alternatif restent ensemble, car la plupart des groupes de nu metal portent aussi le genre « alternative metal ».

### 3. Un choix de l'utilisateur remplace toutes les familles du genre

Un élément par genre modifié, dans une partition `GENRE` de la table existante, avec la liste complète de ses familles. Rétablir l'origine supprime l'élément. Une sous-famille de metal implique la famille Metal, qui n'est donc pas à cocher en plus.

*Écarté* : n'enregistrer que les ajouts et les retraits. Une règle corrigée plus tard changerait le résultat d'un choix déjà fait.

### 4. Deux menus

Le menu « Style » présente un groupe « Metal » : « Tout le metal », puis ses sous-familles. Viennent ensuite les autres familles. Le menu « Genre » n'apparaît qu'une fois un style choisi et ne contient que ses genres. Chaque choix porte son nombre de groupes.

Dans la constellation, qui accepte plusieurs styles, le menu « Genre » porte sur le dernier style ajouté, et le genre choisi prend sa place.

L'adresse contient un identifiant stable pour chaque famille, indépendant de son nom affiché. Une valeur inconnue, comme un genre gardé dans une ancienne adresse, est ignorée.

### 5. Le statut des pistes se déduit de l'album

Comme pour les écoutes, rien n'est enregistré sur les pistes : leur statut par défaut tient compte du statut choisi pour l'album. C'est ce qui permet de revenir en arrière sans rien mémoriser, et de ne pas remplir la bibliothèque de pistes.

« Adoré » compte comme « écouté » : sinon, passer un album de l'un à l'autre remettrait ses pistes « à découvrir ».

Dans la bibliothèque, une piste notée mais jamais écoutée suit la même règle. L'API la rapproche de son album par la liste des pistes déjà enregistrée, lue seulement pour les albums marqués. Un album dont la liste n'a jamais été chargée n'est pris en compte qu'après son ouverture.

*Écarté* : donner un statut à chaque piste. Choix refusé par l'utilisateur : les pistes entreraient dans la bibliothèque et ne suivraient plus l'album.

### 6. La nouvelle version prend la main aussitôt

Défaut relevé pendant les essais de la 1.2 : la copie de l'application gardée sur l'appareil n'était remplacée qu'après la fermeture de toutes ses fenêtres, même si l'utilisateur rechargeait la page. La nouvelle copie remplace désormais l'ancienne dès qu'elle est prête, et la page se recharge quand rien ne risque d'être perdu : aucun champ en cours de saisie, aucun envoi, aucun choix non enregistré, et aucun geste depuis 2 secondes.

*Écarté* : un bandeau « Nouvelle version disponible », qui demande un geste à chaque livraison.

## Risks / Trade-offs

- [Un genre mal rangé par une règle] → modifiable par l'utilisateur, et vérifié avant livraison sur la bibliothèque réelle.
- [Familles larges, puisqu'un groupe relève de toutes celles de ses genres] → sous-familles pour le metal et menu « Genre » pour les autres.
- [Groupes sans aucun genre dans MusicBrainz, absents de tout filtre par style] → inchangé par rapport à aujourd'hui.
- [Deux menus de plus sur un petit écran] → le second n'apparaît qu'au besoin.
- [Deux albums partagent la même piste, un seul est marqué écouté] → la piste est « écouté » dans la bibliothèque et sur les deux albums : c'est le même morceau.
- [Un rechargement fait oublier la hauteur de la page et l'écran précédent, gardés en mémoire] → il a lieu à l'ouverture ou au retour dans l'application ; l'écran et ses filtres sont conservés.

## Migration Plan

Aucune migration. Chaque groupe de tâches est livré par sa propre pull request et déployé après lecture de `cdk diff` et accord de l'utilisateur. Retour arrière : redéployer la version précédente, qui ignore les genres modifiés ; ils restent enregistrés.
