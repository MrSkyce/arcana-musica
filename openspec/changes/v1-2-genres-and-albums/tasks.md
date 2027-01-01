# Tasks

## 1. Familles de genres et filtres

- [x] 1.1 Écrire les règles de rangement des genres en familles et sous-familles ; vérifier par tests les scénarios de `genre-families` et, sur la liste publique des genres de MusicBrainz, que tout genre dont le nom contient « metal » relève de la famille Metal
- [x] 1.2 Ajouter la route qui rend les familles et le rangement des genres de la bibliothèque ; vérifier par tests
- [x] 1.3 Filtrer la bibliothèque par famille, sous-famille puis genre précis ; vérifier par tests l'ordre, les nombres et le retour depuis une fiche
- [x] 1.4 Filtrer la constellation de la même façon, avec plusieurs styles ; vérifier par tests, projets parallèles compris
- [x] 1.5 Mesurer en lecture seule le rangement sur la bibliothèque réelle, et faire relire à l'utilisateur les genres de chaque famille et ceux restés dans Autres ; corriger les règles
- [x] 1.6 Écrire les tests e2e du groupe 1 ; vérifier que les scénarios de filtre de `music-library` et de `constellation` sont couverts
- [x] 1.7 Déployer après lecture de `cdk diff` et accord ; vérifier en production les nombres de groupes par famille

## 2. Rangement modifiable

- [x] 2.1 Enregistrer et retirer le choix de familles d'un genre ; vérifier par tests qu'aucune tâche de fond ne peut l'écrire
- [x] 2.2 Créer l'écran « Ranger les genres » et son accès dans le menu, avec la recherche, la modification et le rétablissement ; vérifier par tests
- [x] 2.3 Écrire les tests e2e du groupe 2 ; vérifier que les scénarios de « Rangement modifiable », « Consultation du rangement » et « Accès au rangement des genres » sont couverts
- [x] 2.4 Déployer après accord ; vérifier en production un déplacement puis son rétablissement, avec les mêmes nombres avant et après

## 3. Pistes d'un album marqué écouté

- [x] 3.1 Déduire le statut par défaut d'une piste du statut choisi pour son album, sur la fiche de l'album, celle du groupe et dans la bibliothèque ; vérifier par tests, et que le nombre d'éléments de la bibliothèque ne change pas
- [x] 3.2 Mettre à jour les pistes affichées dès que le statut de l'album change ; vérifier par tests
- [x] 3.3 Écrire les tests e2e du groupe 3 ; vérifier que les scénarios de « Pistes d'un album marqué écouté » sont couverts
- [x] 3.4 Déployer après accord ; vérifier en production le statut des pistes d'un album marqué, sans modifier les saisies de l'utilisateur

## 4. Contrôle d'ensemble

- [x] 4.1 Remettre un cahier de tests à l'utilisateur et traiter les écarts qu'il relève
- [x] 4.2 Lancer la répétition des tests sur GitHub Actions ; vérifier que les 10 passages réussissent
- [x] 4.3 Mettre à jour le README et ses captures si un écran montré a changé ; vérifier qu'aucune donnée réelle n'y figure

## 5. Mise à jour automatique

- [x] 5.1 Chercher, installer et afficher la nouvelle version à l'ouverture et au retour dans l'application, sans interrompre une saisie, un envoi ou un choix ; vérifier par tests
- [x] 5.2 Rejouer une vraie mise à jour dans les tests e2e ; vérifier que les scénarios de « Mise à jour automatique » sont couverts, et le passage depuis la version déployée
- [ ] 5.3 Déployer après accord ; vérifier en production que la version servie est la nouvelle

## Workflow follow-up

- Archiver le changement une fois validé par l'utilisateur, puis poser le tag de la version 1.2.0.
