# Design

## Context

Le dépôt ne contient que le README, la licence et `SPEC.md`. Trois contraintes façonnent la conception :

- **MusicBrainz limite à 1 requête par seconde et par adresse IP**, et rejette toutes les requêtes tant que le débit reste trop élevé. Enrichir 300 groupes et leurs musiciens représente de l'ordre de 2 000 requêtes, soit plus de 30 minutes : le traitement est forcément différé et découpé.
- **Le dépôt est public** : tout ce qui identifie le compte, l'utilisateur ou ses écoutes vient de l'extérieur du code.
- **Un seul utilisateur**, donc de petits volumes : le coût fixe et la simplicité passent avant la montée en charge.

Points d'accès vérifiés le 31/12/2026 dans la documentation. Ils ont aussi été appelés avec succès, sauf les trois premiers et le filtre `release-group-status`, à confirmer pendant la réalisation :

| Besoin | Point d'accès | Constat |
|---|---|---|
| Écoutes | `GET /1/user/{nom}/listens` | `max_ts` ou `min_ts`, bornes exclues, 1 000 écoutes au plus par page, ordre décroissant |
| Correspondance | `POST /1/metadata/lookup/` | rend les MBID à partir de l'artiste et du titre, 50 par requête ; exige le jeton |
| Album d'un morceau | `POST /1/metadata/recording/` | fournit `release_group_mbid` |
| Groupes proches | `GET /1/lb-radio/artist/{mbid}` | rend des artistes proches tirés au sort, sans score ; vérifié le 31/12/2026 |
| Nouvelles sorties | `GET /1/explore/fresh-releases/` | toutes les sorties : environ 1,2 Mo sur 14 jours, 17 Mo sur 90 jours |
| Membres | `GET /ws/2/artist/{mbid}?inc=artist-rels+url-rels+genres` | rôles et périodes ; une ligne par période |
| Discographie | `GET /ws/2/release-group?artist=` | `release-group-status=website-default` écarte les enregistrements pirates |
| Résumé | lien Wikidata de MusicBrainz, puis sitelinks `frwiki` / `enwiki`, puis `/api/rest_v1/page/summary/` | chaîne complète vérifiée |
| Pochettes | `coverartarchive.org/release-group/{mbid}/front-250` | redirection vers archive.org, réponse lente (près de 3 s) |

## Goals / Non-Goals

**Goals:**

- Rendre impossible par construction l'écrasement d'une saisie par une synchronisation.
- Pouvoir changer de source d'écoutes sans toucher au reste.
- Rester dans un coût mensuel de quelques euros au plus, sans serveur à maintenir.
- Tout tester en local, sans compte AWS ni appel aux sources externes.

**Non-Goals:**

- Plusieurs utilisateurs ou partage.
- Consultation des données hors ligne ou saisie différée.
- Déploiement automatique depuis GitHub : il exigerait un accès du dépôt public au compte AWS.
- Copie locale de la base MusicBrainz.

## Decisions

### 1. Organisation du dépôt

```
backend/   Python : domain/, connectors/, repositories/, handlers/, tests/
frontend/  React, TypeScript, Vite
infra/     CDK Python
```

Un seul dépôt : front, API et infrastructure évoluent ensemble. Le domaine ne dépend ni d'AWS ni des sources externes.

### 2. Connecteur d'écoutes isolé

Une interface unique, `ListenSource`, avec une seule opération : lire les écoutes avant une date, de la plus récente à la plus ancienne. Elle suffit à la reprise comme à la synchronisation courante. Elle rend des écoutes normalisées (horodatage, artiste, titre, album, MBID éventuels, identifiant dans la source). `ListenBrainzSource` est la seule réalisation de la V1 : le test avec YouTube Music, mené par l'utilisateur, est concluant (31/12/2026). Last.fm serait une seconde classe. Un jeu de tests commun vérifie toute réalisation.

### 3. Synchronisation des écoutes

- **Reprise** : lecture vers le passé avec `max_ts`. La position est enregistrée après chaque page, ce qui permet de reprendre après une interruption. Comme `max_ts` est exclu, la page suivante part de `dernier horodatage + 1`, pour ne pas perdre les écoutes de la même seconde.
- **Courant** : toutes les heures, relecture depuis maintenant jusqu'à 7 jours avant la dernière écoute connue. Ce recouvrement rattrape les envois tardifs.
- **Dédoublonnage** : clé `horodatage + identifiant du morceau dans la source` et écriture conditionnelle. Relire une page est donc sans effet.

*Écarté* : ne lire que depuis la dernière écoute connue. Plus économe, mais perd les écoutes envoyées en retard.

**Import Google Takeout** : le navigateur lit `watch-history.json`, garde les entrées YouTube Music et envoie des lots d'écoutes normalisées à l'API. Le fichier contient aussi l'historique vidéo : il ne quitte pas l'appareil, et aucun stockage de fichier n'est nécessaire. *Écarté* : le dépôt du fichier dans S3 et son traitement par Lambda.

- **Format** : tableau d'entrées avec `header`, `title`, `titleUrl`, `subtitles` et `time`. Google ne le documente pas ; les conventions suivantes ont été constatées sur un export réel en français, gardé hors du dépôt. Les entrées YouTube Music se reconnaissent à leur adresse `music.youtube.com`, plus sûre que `header`, qui est traduit et contient une espace insécable. L'artiste est le nom de la chaîne sans son suffixe ` - Topic` ; `Release - Topic` signifie que l'artiste est inconnu. Le titre est précédé d'une formule traduite, retirée d'après une liste connue ou, à défaut, d'après le texte commun à toutes les entrées.
- **Morceaux passés** : Google note chaque lancement, sans durée d'écoute. L'écart avec la lecture suivante, vidéos comprises, sert d'indice.
- **Rejouable** : identifiant tiré de l'horodatage et de la vidéo, avec la même écriture conditionnelle.
- **Rapprochement avec ListenBrainz** : même artiste et même titre normalisés à moins de 10 minutes, dans les deux sens. Si ListenBrainz arrive en second, l'écoute Takeout est remplacée.
- **Rattachement** : l'export ne donne pas l'album ; les écoutes suivent la recherche de correspondance ordinaire.

**Rattachement aux morceaux** : enregistré par couple artiste et titre normalisés, jamais sur chaque écoute. Une correction vaut ainsi aussitôt pour les écoutes passées et futures, et reste séparée de ce que trouvent les sources.

- **ListenBrainz d'abord**, par lots de 50 : 84 morceaux reconnus sur 100 lors d'un essai du 31/12/2026, en moins d'une seconde. Le jeton étant exigé, ces titres sont envoyés avec le compte de l'utilisateur, qui l'a accepté ; les horaires ne sont pas transmis.
- **MusicBrainz ensuite**, un par un, pour les morceaux restants. Seuls comptent le même artiste et le même titre ; les éditions officielles et les albums studio passent avant les concerts et les compilations.
- **Sinon**, l'écoute est « non reconnue » et recherchée de nouveau 30 jours plus tard.

### 4. DynamoDB, une table, saisies séparées des données externes

| Clé de partition | Clé de tri | Contenu |
|---|---|---|
| `ARTIST#id` | `META` | identité, relations avec rôles et périodes, résumé, date d'actualisation |
| `ARTIST#id` | `ALBUMS` | discographie |
| `ALBUM#id` | `TRACKS` | morceaux, lus à la première ouverture |
| `ARTIST#id`, `ALBUM#id`, `TRACK#id` | `USER` | note, statut choisi, tags, supports possédés, nom et artistes affichés, numéro de révision |
| `LISTEN#AAAA-MM` | `horodatage#source#id` | écoute, valeurs d'origine |
| `MATCH#empreinte artiste et titre` | `META` | morceau trouvé par les sources, ou absence de résultat |
| `CORRECTION` | `empreinte artiste et titre` | rattachement choisi par l'utilisateur |
| `STATE` | `sync`, `slots#service`, `dismissed#id` | positions, créneaux de requête, propositions écartées |

Les synchronisations n'ont le droit d'écrire que les éléments autres que `USER` et `CORRECTION`. La règle est portée par la couche `repositories` (deux classes distinctes) et vérifiée par des tests. Un index secondaire regroupe les éléments par type, pour la bibliothèque et la constellation.

La bibliothèque est calculée à la lecture : écoutes reconnues, plus éléments `USER`. L'API la rend entière (environ 3 000 éléments, 125 ko compressés) et l'interface la filtre sur place, sans attente. Une saisie ne modifie que les champs envoyés ; le numéro de révision évite que deux modifications simultanées s'écrasent.

Le statut par défaut est calculé à la lecture et jamais enregistré comme un choix : c'est ce qui permet le passage automatique de « à découvrir » à « écouté ». Retirer un cœur efface le statut choisi.

Les notes sont stockées en demi-points entiers (de 1 à 10), pour éviter les arrondis. La moyenne est calculée à la lecture.

Un élément sans MBID reçoit un identifiant `local:<uuid>`. Le rattacher à un MBID déplace son élément `USER`. Une fusion d'artistes MusicBrainz (l'identifiant rendu diffère du demandé) est appliquée à la lecture ; le déplacement est fait par l'API à la première saisie qui suit, car les traitements de fond n'écrivent jamais un élément `USER`. Si les deux éléments portent une saisie, celle de l'identifiant conservé l'emporte pour la note et le statut, et les tags et supports sont réunis.

Un même morceau a souvent plusieurs enregistrements dans MusicBrainz. Dans la liste d'un album, un morceau reprend donc la note et le cœur de celui qui a été écouté sur cet album sous le même titre.

L'écoute d'un album saisie à la main est une écoute ordinaire, dont la source est le support (`cd`, `vinyl`, `file`) et le titre celui de l'album. Elle n'est ni recherchée dans les sources, ni comparée aux autres écoutes : un morceau porte souvent le nom de son album.

*Écarté* : PostgreSQL sur RDS ou Aurora. Les requêtes de graphe et de filtre y seraient plus simples, mais le coût fixe et le réseau privé sont disproportionnés pour un utilisateur. À ce volume, filtres et graphe se calculent en mémoire.

### 5. Un seul point de passage vers MusicBrainz

L'enrichissement passe par une file SQS FIFO à groupe de messages unique : une seule exécution à la fois. La recherche interactive appelle aussi MusicBrainz ; les deux réservent donc leur créneau d'une seconde par une écriture conditionnelle dans DynamoDB. Un message en échec trois fois part en file d'erreurs, pour ne pas bloquer les suivants.

La synchronisation horaire remplit la file quand elle est vide, avec tout ce qui manque ou a vieilli. Un traitement perdu est donc repris de lui-même. Un message déjà traité est ignoré sans requête.

MusicBrainz répond souvent 503 quand l'ensemble de ses utilisateurs dépasse sa capacité (une requête sur deux à cinq sur six le 31/12/2026). Le client attend le délai demandé par le serveur, puis réessaie jusqu'à 15 fois, 4 fois quand l'utilisateur attend.

Un groupe est mis en file s'il n'a jamais été enrichi ou si ses données ont plus de 30 jours. Les groupes sont traités avant leurs musiciens, dont les autres groupes ne servent qu'à la constellation. Ouvrir la fiche d'un artiste encore incomplet, par exemple un autre groupe d'un membre, met aussi sa lecture en file.

Le User-Agent est lu dans la configuration et contient le nom de l'application et l'URL publique du dépôt, sans adresse e-mail. MusicBrainz demande de ne pas lancer de traitements à heure fixe : les planifications utilisent une fenêtre flexible.

*Écarté* : la concurrence réservée de Lambda. Elle ne couvre pas la recherche interactive, et les comptes AWS récents ont un quota trop bas pour la réserver.

### 6. Constellation

L'API construit le graphe depuis les relations des artistes : deux groupes sont reliés s'ils partagent un musicien. Un artiste solo est traité comme un groupe dont il est l'unique musicien, ce qui le relie sans cas particulier. Relations retenues : « member of band », « is person » (projet solo sous un autre nom) et « subgroup ». Les musiciens de tournée et invités sont écartés, car ils relieraient presque tout.

Affichage avec Cytoscape.js : tactile, filtres et mises en page d'origine, vue en liste à partir des mêmes données. La place des groupes est calculée par `d3-force`, trois à six fois plus rapide ici que les mises en page de Cytoscape.js ; la même bibliothèque donne toujours la même carte. Un filtre recompose une carte plus petite avec les seuls groupes retenus, sinon ceux qui n'ont pas de lien resteraient loin hors du cadre. Pendant un geste, c'est une image de la carte qui bouge, pour suivre le doigt sur un téléphone lent.

Les projets parallèles sont bien plus nombreux que les groupes de la bibliothèque (plus de mille pour 560 groupes) : ils ne sont envoyés que sur demande, et placés autour de leur groupe ou entre ceux qu'ils relient, sans calcul. Leurs styles sont inconnus : sous un filtre par style, ils suivent les groupes auxquels ils sont liés. Les groupes sans lien entourent les autres. La vue cadre tous les groupes quand leurs noms restent lisibles, sinon les seuls groupes reliés ; le nombre de groupes sans lien est toujours indiqué. Le filtre par style et la sélection sont conservés dans l'adresse.

*Écarté* : Sigma.js, plus rapide au-delà de quelques milliers de groupes, mais plus coûteux à développer pour un volume que la V1 n'atteint pas.

### 7. Découverte

La recherche fait partie de la tâche horaire, qui ne la lance qu'une fois par jour : un échec est donc retenté l'heure suivante, et la dernière liste reste affichée. Les listes sont composées à la lecture, à partir de ce qui a été trouvé et de la bibliothèque du moment.

- **Groupes proches** : `lb-radio/artist` pour 50 groupes au plus : les adorés, puis ceux notés 4 ou plus, puis les plus écoutés. La source ne donne pas de score et tire ses réponses au sort parmi une centaine de groupes : deux appels identiques n'ont que la moitié de leurs réponses en commun. Le classement repose donc sur le nombre de groupes de la bibliothèque qui mènent à la même proposition, et chaque réponse est gardée 7 jours pour que la liste reste stable. *Écarté* : l'API `labs`, qui fournit un score mais est expérimentale.
- **Propositions écartées** : ce sont des saisies de l'utilisateur, hors de portée des tâches automatiques. Un rejet peut être annulé tout de suite.
- **Nouvelles sorties** : lecture quotidienne de `fresh-releases` sur 14 jours, filtrée sur les MBID de la bibliothèque, puis conservée 90 jours. Les discographies déjà lues complètent la liste, y compris pour un groupe tout juste ajouté. Une sortie connue des deux sources n'apparaît qu'une fois, avec la date de l'information la plus récente. Une date incomplète compte à partir de son premier jour. *Écarté* : la lecture quotidienne de 90 jours (17 Mo) et la liste personnalisée de ListenBrainz, qui ignore les groupes ajoutés à la main.

### 8. Accès et exposition

- CloudFront sert le front (S3 privé) et l'API sous `/api/*` : même origine, donc pas de CORS et une politique de sécurité de contenu stricte.
- Cognito avec page de connexion hébergée, code d'autorisation et PKCE. TOTP obligatoire, inscription désactivée, jeton de renouvellement de 30 jours. Le compte est créé par une commande documentée. Les jetons sont gardés dans le stockage local du navigateur, seul moyen de rester connecté 30 jours sans serveur de session ; la politique de sécurité de contenu, qui interdit tout script extérieur, en limite le risque.
- L'API HTTP vérifie le jeton JWT et limite le débit.
- Le front ne contient aucune donnée. Les identifiants techniques sont écrits dans un `config.json` généré au déploiement et absent du dépôt.
- Les pochettes sont chargées par le navigateur depuis Cover Art Archive et gardées par le service worker. *Écarté* : les copier dans S3, ce qui revient à redistribuer des images protégées.

### 9. Infrastructure et coûts

Trois piles CDK : `data` (table DynamoDB, protection contre la suppression, restauration à 35 jours), `certificate` (certificat TLS, en `us-east-1` comme l'impose CloudFront) et `app` (tout le reste, reconstructible). Alerte de budget dont le montant et le destinataire viennent de la configuration. Le compte AWS héberge d'autres projets : l'alerte ne compte que les ressources portant l'étiquette `project`, à activer une fois dans la facturation.

Le jeton ListenBrainz est un `SecureString` SSM créé hors CDK ; le code n'en connaît que le nom. Déploiement depuis le poste de l'utilisateur, par SSO, après lecture de `cdk diff`.

L'application est servie sur un sous-domaine déjà choisi. Sa valeur est lue dans `APP_DOMAIN` et n'apparaît ni dans le code ni dans les artefacts, car le dépôt est public. L'adresse `cloudfront.net` redirige vers ce domaine, seule adresse de retour acceptée par Cognito.

Le domaine parent des applications est délégué par le registrar à une zone Route 53. Cette zone est partagée avec d'autres applications : elle est donc créée hors des piles du projet, pour que supprimer Arcana Musica ne casse rien d'autre. CDK la reçoit par `DNS_ZONE_ID` et `DNS_ZONE_NAME`, et y crée la validation du certificat et les enregistrements de l'application. *Écarté* : la recherche de la zone par CDK, qui écrit l'identifiant du compte dans `cdk.context.json`, et la gestion des enregistrements à la main chez le registrar.

### 10. Outils, tests, licence et protection du dépôt

OpenSpec est une dépendance de développement figée dans `package.json`, à la racine. Un hook de session place `node_modules/.bin` en tête du `PATH` de Claude Code ; dans un terminal, utiliser `npx openspec`.

`pytest` et `moto` pour le backend, réponses externes enregistrées et inventées pour l'utilisateur, Vitest et Testing Library pour le front, assertions CDK pour l'infrastructure. Gitleaks en hook local et dans GitHub Actions, qui lance aussi tests et `cdk synth`, sans accès AWS. `cdk.context.json`, `.env` et `config.json` sont ignorés par Git.

**Tests e2e** : un fichier par groupe de tâches, écrit avec Playwright dans `e2e/` et lancé par `npm run e2e`, en local comme dans GitHub Actions. Le navigateur utilise le site compilé et le vrai code du backend. Sont simulés : la base (`moto`, vidée avant chaque test), la connexion Cognito, ListenBrainz, MusicBrainz, Wikipédia et les pochettes. Les tests n'ont donc besoin ni d'AWS, ni du réseau, ni d'une donnée réelle. Chaque écran est contrôlé à 360 px : largeur, zones tactiles d'au moins 44 px, aucune erreur de console, avec la politique de sécurité lue dans le code d'infrastructure. Chaque test nomme les scénarios de la spec qu'il couvre ; un nom absent de la spec arrête l'exécution.

Ils ne couvrent ni le vrai Cognito, ni CloudFront, ni les droits AWS, ni les vrais services : les vérifications qui suivent chaque déploiement restent nécessaires.

Le projet est publié sous GPL v3, déjà présente dans `LICENSE`. Les dépendances livrées avec l'application doivent être compatibles avec elle.

## Risks / Trade-offs

- [L'outil qui envoie les écoutes de YouTube Music à ListenBrainz cesse de fonctionner] → date de la dernière écoute visible dans l'historique ; connecteur isolé, Last.fm en repli.
- [Premier enrichissement long, plus de 30 minutes pour 300 groupes] → traitement en arrière-plan, groupes les plus écoutés d'abord, état « en cours » affiché.
- [Google change le format de Takeout ou livre un fichier tronqué] → lecture isolée dans un module, refus avec message clair, import rejouable avec un nouvel export.
- [Mauvaise correspondance automatique] → valeurs d'origine conservées, correction manuelle appliquée à toutes les écoutes identiques.
- [`lb-radio` ou `fresh-releases` change ou s'arrête] → appels isolés dans les connecteurs ; la dernière liste obtenue reste affichée.
- [Membres incomplets dans MusicBrainz, liens manquants] → limite assumée ; l'utilisateur peut compléter MusicBrainz, puis actualiser le groupe.
- [Fuite d'une donnée privée dans le dépôt public] → Gitleaks, fichiers ignorés, jeux de test inventés. Gitleaks ne reconnaît pas un nom d'utilisateur ni une écoute : la relecture avant commit reste nécessaire.
- [Perte du téléphone TOTP] → suppression et recréation du compte, documentées ; les données n'y sont pas rattachées.
- [Lecture de toute la bibliothèque à chaque filtre] → acceptable jusqu'à quelques milliers d'éléments, à revoir au-delà.

## Migration Plan

Aucune donnée existante. Chaque groupe de tâches livre un incrément déployable. Avant chaque déploiement : lecture de `cdk diff` et accord de l'utilisateur. Retour arrière : redéployer le commit précédent ; la pile `data` n'est jamais détruite, et la table se restaure à un instant choisi.
