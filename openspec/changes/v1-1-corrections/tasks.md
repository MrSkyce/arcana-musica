# Tasks

## 1. Affichage : retour, rôles et écoutes d'un groupe

- [x] 1.1 Faire du lien de retour un retour à l'écran précédent, qui nomme sa destination, sur tous les écrans qui en ont un ; vérifier par tests la bibliothèque, les fiches successives et l'ouverture directe
- [x] 1.2 Garder en mémoire les données et la position des listes, et les vider à la déconnexion ; vérifier par tests le retour à la bibliothèque et à l'historique défilé
- [x] 1.3 Compléter la traduction des rôles, sans doublon à l'affichage ; vérifier par tests, puis par un total sur la bibliothèque réelle, qu'aucun rôle connu ne reste en anglais
- [x] 1.4 Rendre par l'API les morceaux écoutés d'un groupe et les afficher sur sa fiche ; vérifier par tests que leur somme égale le total
- [x] 1.5 Écrire les tests e2e du groupe 1 ; vérifier que chaque nouveau scénario de `artist-profile` et de « Retour à l'écran précédent » est couvert, sauf « Retour après une correction » s'il dépend du groupe 3
- [x] 1.6 Déployer après lecture de `cdk diff` et accord ; vérifier sur la bibliothèque réelle le total et la liste d'un groupe très écouté

## 2. Chaînes officielles

- [x] 2.1 Rechercher sans la mention finale quand le nom complet ne donne rien ; vérifier par tests les trois mentions, et qu'un groupe dont c'est le vrai nom est trouvé en premier
- [x] 2.2 Enregistrer la version des règles et remettre en file, une seule fois, les morceaux cherchés avec une version plus ancienne ; vérifier par tests
- [x] 2.3 Écrire les tests e2e du groupe 2 ; vérifier que les scénarios de « Noms de chaînes officielles » sont couverts
- [x] 2.4 Déployer après accord ; vérifier sur la bibliothèque réelle que le nombre de morceaux non reconnus baisse, sans perte d'écoute

## 3. Effacement et écran des corrections

- [x] 3.1 Enregistrer et retirer un effacement, et masquer les écoutes dans l'historique, les totaux et la recherche de correspondance ; vérifier par tests la pagination avec des écoutes masquées
- [x] 3.2 Compter les écoutes masquées parmi les ignorées d'un import ; vérifier par tests
- [x] 3.3 Ajouter l'effacement et son annulation immédiate à la liste des écoutes non reconnues ; vérifier par tests
- [x] 3.4 Créer l'écran des corrections et son accès dans le menu, avec l'annulation des morceaux effacés et corrigés ; vérifier par tests
- [x] 3.5 Écrire les tests e2e du groupe 3 ; vérifier que les scénarios de `listening-history`, « Accès aux corrections » et « Retour après une correction » sont couverts
- [x] 3.6 Déployer après accord ; vérifier en production un effacement puis son rétablissement, avec le même total avant et après
- [x] 3.7 Afficher dans la constellation le nom que les groupes reliés donnent à un musicien ; vérifier par tests et sur la bibliothèque réelle que chaque nom figure parmi les membres du groupe cité
- [x] 3.8 Déployer après accord ; vérifier en production les noms des musiciens communs

## 4. Correction d'un groupe ou d'un album

- [x] 4.1 Enregistrer le groupe choisi pour un nom d'artiste et l'appliquer à la lecture, morceau trouvé ou non ; vérifier par tests l'ordre de priorité
- [x] 4.2 Rechercher en arrière-plan les titres concernés chez ce groupe, pour les écoutes passées et à venir ; vérifier par tests, sans dépasser une requête par seconde
- [x] 4.3 Enregistrer l'album choisi et rediriger écoutes et saisies à la lecture ; vérifier par tests la fusion des saisies et l'annulation
- [x] 4.4 Ajouter à l'écran de correction le choix entre le morceau, le groupe et l'album, avec de quoi distinguer les homonymes ; vérifier par tests
- [x] 4.5 Ajouter groupes et albums à l'écran des corrections ; vérifier par tests l'annulation de chacun
- [x] 4.6 Écrire les tests e2e du groupe 4 ; vérifier que tous les scénarios de `metadata-enrichment` de ce changement sont couverts
- [x] 4.7 Déployer après accord ; vérifier en production la correction d'un groupe, puis son annulation
- [x] 4.8 Séparer les noms de scène des autres groupes d'un musicien, et proposer le remplacement d'un album depuis la fiche du groupe ; vérifier par tests
- [x] 4.9 Ajouter la recherche à la liste des écoutes non reconnues ; vérifier par tests qu'elle est conservée au retour d'une correction
- [x] 4.10 Afficher les noms de scène d'un musicien en texte simple, sans lien ; vérifier par tests
- [x] 4.11 Laisser hors de la bibliothèque, de la constellation et de la découverte les musiciens seulement invités ; vérifier par tests, puis sur les données réelles en lecture seule
- [x] 4.12 Afficher le vrai nom d'un artiste en texte simple, et à part ses projets liés ; vérifier par tests

## 5. Contrôle d'ensemble

- [ ] 5.1 Faire dérouler par l'utilisateur, sur son téléphone, les six corrections ; noter et traiter les écarts
- [ ] 5.2 Lancer la répétition des tests sur GitHub Actions ; vérifier que les 10 passages réussissent
- [ ] 5.3 Mettre à jour le README et ses captures si un écran montré a changé ; vérifier qu'aucune donnée réelle n'y figure

## Workflow follow-up

- Archiver le changement une fois validé par l'utilisateur, puis poser le tag de la version 1.1.0.
