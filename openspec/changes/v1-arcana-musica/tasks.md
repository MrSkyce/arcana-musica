# Tasks

## 1. Socle du dépôt

- [x] 1.1 Créer `backend/`, `frontend/` et `infra/` avec leurs dépendances figées ; vérifier que l'installation et un test vide passent dans chacun
- [x] 1.2 Compléter `.gitignore` (`.env`, `cdk.context.json`, `config.json`, `cdk.out`) et ajouter `.env.example` commenté, dont `APP_DOMAIN`, `DNS_ZONE_ID` et `DNS_ZONE_NAME` avec des valeurs d'exemple ; vérifier avec `git check-ignore` que ces fichiers sont ignorés
- [x] 1.3 Ajouter Gitleaks en hook de pre-commit ; vérifier qu'un faux jeton est bloqué
- [x] 1.4 Ajouter le workflow GitHub Actions (lint, tests, Gitleaks, `cdk synth`, sans accès AWS) ; vérifier qu'il passe au vert
- [x] 1.5 Écrire dans le README l'installation locale et les commandes de test ; vérifier en les suivant depuis un clone neuf
- [x] 1.6 Créer le socle des tests e2e (Playwright, site compilé, vrai code du backend, base et services simulés, `npm run e2e`), le lancer aussi dans GitHub Actions et le décrire dans le README ; vérifier qu'il tourne sans AWS ni réseau extérieur

## 2. Infrastructure, connexion et cadre de l'application

- [x] 2.1 Écrire la pile `data` (table, index, restauration à 35 jours, protection contre la suppression) ; vérifier par assertions CDK
- [x] 2.2 Écrire Cognito (TOTP obligatoire, inscription désactivée, PKCE, renouvellement 30 jours) ; vérifier par assertions CDK
- [x] 2.3 Écrire l'API HTTP (JWT, limitation de débit) avec une route `/api/me` ; vérifier par test qu'aucune route n'est ouverte sans autorisation
- [x] 2.4 Écrire S3 privé, CloudFront, `/api/*`, les en-têtes de sécurité et la génération de `config.json` ; vérifier par assertions CDK que le bucket n'est pas public
- [x] 2.5 Écrire la pile `certificate` (`us-east-1`, validation automatique dans la zone Route 53 existante), les enregistrements DNS de l'application, le domaine lu dans `APP_DOMAIN`, la redirection depuis `cloudfront.net` et l'adresse de retour Cognito ; vérifier par assertions CDK avec un domaine d'exemple, et qu'aucune pile ne crée ni ne supprime la zone
- [x] 2.6 Écrire l'alerte de budget, montant et destinataire lus dans la configuration ; vérifier que `cdk synth` échoue clairement s'ils manquent
- [x] 2.7 Créer le cadre React en français (navigation mobile, connexion, déconnexion, erreurs) ; vérifier par tests de composants et à 360 px de large
- [x] 2.8 Ajouter le manifeste, les icônes et le service worker (interface seule) ; vérifier l'ouverture hors ligne avec le message d'absence de réseau
- [x] 2.9 Documenter dans `docs/deploiement.md` : SSO, création de la zone Route 53 et sa délégation chez le registrar, paramètres SSM, création du compte, réinitialisation du TOTP ; vérifier en suivant la procédure en 2.10
- [x] 2.10 Présenter `cdk diff`, puis déployer après accord de l'utilisateur ; vérifier l'accès en HTTPS par le domaine choisi, la connexion avec TOTP, le refus sans session (401) et l'installation sur téléphone
- [x] 2.11 Écrire les tests e2e du groupe : connexion, retour à la page demandée, navigation, ouverture hors ligne, déconnexion ; vérifier chaque écran à 360 px

## 3. Écoutes ListenBrainz

- [x] 3.1 Définir `ListenSource`, l'écoute normalisée et le jeu de tests commun ; vérifier avec une source factice
- [x] 3.2 Réaliser `ListenBrainzSource` (pagination, limites de débit, erreurs) ; vérifier avec des réponses enregistrées, dont un changement de page au milieu d'une même seconde
- [x] 3.3 Réaliser l'enregistrement des écoutes avec écriture conditionnelle ; vérifier que rejouer une page ne crée aucun doublon
- [x] 3.4 Réaliser la reprise de l'historique avec position enregistrée ; vérifier qu'une interruption simulée reprend sans perte
- [x] 3.5 Réaliser la synchronisation horaire avec recouvrement de 7 jours, planification flexible et déclenchement manuel ; vérifier qu'une écoute tardive est importée
- [x] 3.6 Exposer l'historique paginé et l'état de la synchronisation ; vérifier par tests d'API
- [x] 3.7 Créer l'écran d'historique (défilement, source, état, bouton de synchronisation) ; vérifier par tests de composants, dont le cas d'échec
- [x] 3.8 Réaliser la lecture d'un export Takeout dans le navigateur (YouTube Music seul, formules traduites, morceaux passés, HTML ou fichier tronqué refusés) ; vérifier avec des exports inventés, puis avec un export réel de l'utilisateur gardé hors du dépôt
- [x] 3.9 Réaliser la réception des écoutes par lots et leur rapprochement à moins de 10 minutes, dans les deux sens ; vérifier un test par scénario de `takeout-import`
- [x] 3.10 Créer l'écran d'import (choix, aperçu, progression, bilan, reprise) ; vérifier par tests de composants que ni le fichier ni les entrées écartées ne sont envoyés
- [x] 3.11 Présenter `cdk diff`, puis déployer après accord ; vérifier que le nombre d'écoutes importées égale celui annoncé par ListenBrainz
- [x] 3.12 Écrire les tests e2e du groupe : synchronisation, échec de la source, historique, import d'un export Takeout inventé ; vérifier que rien n'est ajouté au second import

## 4. Enrichissement et fiche groupe

- [x] 4.1 Réaliser le limiteur partagé d'une requête par seconde ; vérifier par un test à deux appelants simultanés
- [x] 4.2 Réaliser le client MusicBrainz (User-Agent configuré, 503, fusions d'identifiants) ; vérifier avec des réponses enregistrées
- [x] 4.3 Réaliser le rattachement des écoutes (MBID fournis, recherche de correspondance, plusieurs artistes, non reconnues) ; vérifier un test par scénario
- [x] 4.4 Réaliser les dépôts séparés pour les données externes et les saisies ; vérifier qu'une synchronisation ne peut pas écrire un élément `USER` ou `CORRECTION`
- [x] 4.5 Réaliser la file d'enrichissement (groupes, puis musiciens, 30 jours, file d'erreurs) ; vérifier qu'un message en échec ne bloque pas les suivants
- [x] 4.6 Réaliser le client Wikidata et Wikipédia (français, puis anglais, puis rien) ; vérifier les trois cas
- [x] 4.7 Exposer la fiche groupe, l'album avec ses morceaux chargés à la demande, et l'actualisation ; vérifier par tests d'API
- [x] 4.8 Créer l'écran de fiche groupe, ouvert aussi depuis l'historique (identité, membres regroupés, discographie par type, pochettes, liens) ; vérifier les cas « en cours », information absente et artiste solo
- [x] 4.9 Créer la liste des écoutes non reconnues et leur correction ; vérifier que la correction s'applique aux écoutes passées et futures
- [x] 4.10 Présenter `cdk diff`, puis déployer après accord ; vérifier sur l'historique réel que l'enrichissement avance sans tâche perdue malgré les réponses 503
- [x] 4.11 Écrire les tests e2e du groupe : enrichissement, fiche groupe, album, correction d'une écoute ; vérifier que la correction s'affiche dans l'historique

## 5. Bibliothèque, notes et saisie manuelle

- [x] 5.1 Réaliser les statuts choisis et par défaut ; vérifier un test par scénario de `music-library`
- [x] 5.2 Réaliser les tags avec normalisation et suggestions ; vérifier la réutilisation malgré la casse et les espaces
- [x] 5.3 Réaliser les notes en demi-points et la moyenne du groupe ; vérifier les valeurs refusées et l'exemple 4, 5 et 3,5 donnant 4,2
- [x] 5.4 Réaliser le cœur, lié au statut « adoré » ; vérifier que la note reste inchangée et que le retrait rend le statut par défaut
- [x] 5.5 Créer l'écran de bibliothèque (recherche, filtres combinés) ; vérifier la recherche sans accents et l'absence de résultat
- [x] 5.6 Créer les commandes de note, statut, tag et cœur dans la fiche, l'album et l'historique ; vérifier par tests de composants, clavier compris
- [x] 5.7 Réaliser la recherche et l'ajout d'un groupe ou d'un album ; vérifier l'absence de doublon
- [x] 5.8 Réaliser la possession par support et la saisie libre ; vérifier l'ajout, le retrait et le rattachement ultérieur
- [x] 5.9 Réaliser les écoutes d'album saisies à la main (date, support, suppression) ; vérifier leur place dans l'historique
- [x] 5.10 Réaliser le report des saisies lors d'une fusion ou d'un rattachement ; vérifier le cas où les deux éléments portent une note
- [x] 5.11 Créer le menu de l'en-tête (bouton burger à la place de « Se déconnecter »), y déplacer l'import Takeout et la déconnexion ; vérifier par tests de composants, clavier compris, et sur un écran de 360 px
- [x] 5.12 Écrire les tests e2e du groupe : menu, cœur, note et moyenne, tag, vinyle et écoute saisie, saisie libre et rattachement, filtres ; vérifier que les saisies résistent à une synchronisation
- [x] 5.13 Présenter `cdk diff`, puis déployer après accord ; vérifier sur téléphone la note, le cœur et l'ajout d'un vinyle

## 6. Constellation

- [x] 6.1 Réaliser le calcul du graphe (musiciens communs, artistes solo, projets parallèles) ; vérifier sur un jeu inventé couvrant chaque scénario
- [x] 6.2 Exposer le graphe et ses filtres ; vérifier par tests d'API
- [x] 6.3 Créer la vue Cytoscape.js (sélection, détail d'un lien, styles, projets parallèles) ; vérifier par tests de composants
- [x] 6.4 Créer la vue en liste ; vérifier qu'elle contient les mêmes liens et se lit au lecteur d'écran
- [x] 6.5 Mesurer l'affichage avec 300 groupes et 1 000 liens inventés ; vérifier moins de 3 secondes sur téléphone de milieu de gamme
- [x] 6.6 Déplacer dans le menu le lien vers les écoutes non reconnues ; vérifier par tests de composants et par le test e2e de correction
- [x] 6.7 Écrire les tests e2e du groupe : ouverture de la constellation, sélection d'un groupe, filtres, vue en liste ; vérifier chaque écran à 360 px
- [x] 6.8 Présenter `cdk diff`, puis déployer après accord ; vérifier sur la bibliothèque réelle

## 7. Découverte

- [x] 7.1 Réaliser les groupes proches (choix des points de départ, classement, explication, rejet) ; vérifier un test par scénario de `discovery`
- [x] 7.2 Réaliser la lecture quotidienne des nouvelles sorties, filtrée et conservée 90 jours ; vérifier avec une réponse enregistrée réduite
- [x] 7.3 Compléter les sorties d'un groupe tout juste ajouté depuis sa discographie ; vérifier l'absence de doublon
- [x] 7.4 Créer l'écran de découverte (groupes proches, sorties, à venir, bibliothèque vide) ; vérifier par tests de composants
- [x] 7.5 Écrire les tests e2e du groupe : groupes proches, rejet, nouvelles sorties, bibliothèque vide ; vérifier chaque écran à 360 px
- [x] 7.6 Présenter `cdk diff`, puis déployer après accord ; vérifier les deux listes sur la bibliothèque réelle

## 8. Contrôle d'ensemble

- [x] 8.1 Dérouler sur téléphone le parcours complet, de l'écoute à la constellation ; vérifier chaque écran à 360 px et noter les écarts
- [x] 8.2 Rechercher dans tout l'historique Git les secrets, identifiants privés et données réelles ; vérifier que Gitleaks et la relecture ne trouvent rien
- [ ] 8.3 Relever le coût AWS après 7 jours d'usage ; vérifier qu'il reste sous le montant de l'alerte
- [x] 8.4 Répéter toute la suite de tests sur GitHub Actions pour trouver ceux qui échouent au hasard ; vérifier que 10 passages réussissent

## Workflow follow-up

- Archiver le changement une fois la V1 validée par l'utilisateur.
