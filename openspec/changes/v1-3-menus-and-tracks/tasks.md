# Tasks

## 1. Version et mises à jour en attente dans le menu

- [x] 1.1 Afficher dans le menu le numéro de version et la date de la livraison ; vérifier par tests, et que deux constructions du même code donnent le même fichier
- [x] 1.2 Tenir à jour le temps moyen des tâches de fond et ajouter la route qui rend le nombre de mises à jour en attente et la durée estimée ; vérifier par tests
- [x] 1.3 Afficher cette indication à l'ouverture du menu ; vérifier par tests les trois scénarios de « Mises à jour en attente »
- [x] 1.4 Écrire les tests e2e du groupe 1 ; vérifier que les scénarios de « Version affichée » et de « Mises à jour en attente » sont couverts
- [ ] 1.5 Déployer après lecture de `cdk diff` et accord ; vérifier en production la version affichée, et faire constater à l'utilisateur que la mise à jour arrive seule sur son téléphone

## 2. Panneaux de choix

- [x] 2.1 Créer le panneau de choix, avec la recherche, la fermeture sans choix et le retour du focus ; vérifier par tests au clavier et au doigt
- [x] 2.2 L'utiliser pour les six filtres de la bibliothèque ; vérifier par tests que les filtres, l'adresse et le retour depuis une fiche se comportent comme avant
- [x] 2.3 L'utiliser pour les styles et les genres de la constellation ; vérifier par tests
- [x] 2.4 Présenter des captures des deux écrans à l'utilisateur avant de poursuivre ; corriger selon ses remarques
- [x] 2.5 Écrire les tests e2e du groupe 2 ; vérifier que les scénarios de « Panneaux de choix » et de « Filtres compacts » sont couverts
- [ ] 2.6 Déployer après accord ; vérifier en production

## 3. Fiche d'un morceau

- [ ] 3.1 Ajouter à la fiche d'un morceau son album et les membres du groupe à la sortie de cet album ; vérifier par tests les scénarios de « Album du morceau » et de « Musiciens du morceau »
- [ ] 3.2 Afficher l'album, la durée et les musiciens sur la fiche, sans attendre la durée ; vérifier par tests, source indisponible comprise
- [ ] 3.3 Écrire les tests e2e du groupe 3 ; vérifier que les scénarios de `track-profile` sont couverts
- [ ] 3.4 Mesurer en lecture seule le résultat sur la bibliothèque réelle ; vérifier qu'environ 8 morceaux sur 10 ont des musiciens
- [ ] 3.5 Déployer après accord ; vérifier en production

## 4. Contrôle d'ensemble

- [ ] 4.1 Remettre un cahier de tests à l'utilisateur et traiter les écarts qu'il relève
- [ ] 4.2 Lancer la répétition des tests sur GitHub Actions ; vérifier que les 10 passages réussissent
- [ ] 4.3 Mettre à jour le README et ses captures si un écran montré a changé ; vérifier qu'aucune donnée réelle n'y figure

## Workflow follow-up

- Archiver le changement une fois validé par l'utilisateur, puis poser le tag de la version 1.3.0.
