# Design

## Context

- Les membres des groupes, leurs instruments et leurs périodes sont déjà enregistrés, comme la date de sortie des albums et l'album de chaque écoute reconnue.
- La liste des pistes d'un album, avec leurs durées, est lue à la demande puis gardée 30 jours. Elle sert déjà à la fiche de l'album.
- Essai du 1er janvier 2027 sur les 1 549 morceaux de la bibliothèque réelle : les membres du groupe à la date de l'album sont connus pour 1 259 d'entre eux, soit 8 sur 10, dont 122 par des membres sans dates seulement. Parmi les autres, 208 sont d'artistes solo et 73 de groupes sans membre connu.
- Les musiciens propres à chaque morceau, eux, ne sont donnés par MusicBrainz que 6 fois sur 10, sur 30 morceaux lus. Surchargé ce jour-là, il a refusé 55 demandes sur 85.

## Goals / Non-Goals

**Goals:**

- Une fiche de morceau utile, qui s'affiche sans attendre les sources.
- Des filtres qui laissent la place aux résultats.
- Savoir d'un coup d'œil quelle version est affichée et si des données sont encore attendues.

**Non-Goals:**

- Afficher les musiciens invités et ceux de studio, ou corriger les musiciens d'un morceau.
- Changer les menus de saisie des fiches (note, statut).
- Afficher la liste des nouveautés de chaque version.
- Afficher les producteurs et les ingénieurs du son.

## Decisions

### 1. Les musiciens d'un morceau sont les membres du groupe à la sortie de l'album

Choix de l'utilisateur, pour sa simplicité : aucune requête, aucune attente, aucune donnée nouvelle à garder, et davantage de morceaux couverts. La sortie de l'album tient lieu de date d'enregistrement, que la source donne rarement. Seule l'année compte : les périodes des membres sont rarement plus précises.

*Écarté* : lire les musiciens de chaque morceau dans MusicBrainz. Plus exact quand ils y sont, avec les invités, mais une requête par morceau, une lecture de fond de plusieurs heures et des fiches vides 4 fois sur 10.

### 2. La durée vient de la liste des pistes de l'album

L'écran appelle la route existante des pistes de l'album. Une seule lecture sert alors à tous les morceaux de l'album.

Le morceau est cherché dans la liste par son identifiant, puis par son titre : MusicBrainz donne souvent plusieurs identifiants au même morceau, selon l'édition.

*Écarté* : lire chaque morceau séparément, ce qui demande une requête à chaque nouvelle fiche.

### 3. La durée restante se mesure

Le nombre de mises à jour vient de la taille approximative de la file. La durée est ce nombre multiplié par le temps moyen des dernières tâches, que la tâche de fond tient à jour : un temps fixe serait faux dès que la source est surchargée.

Les tâches qui échouent trois fois ne sont pas comptées : la tâche horaire les remet en file d'elle-même tant que la donnée manque.

Ces informations sont lues à chaque ouverture du menu, jamais en continu.

### 4. Un seul panneau, bâti sur l'élément « dialog » du navigateur

Il gère déjà le focus, la touche Échap et l'isolement du reste de la page. Le même composant sert à tous les filtres. Les choix restent dans l'adresse, comme aujourd'hui : le retour à l'écran précédent et la mise à jour automatique les conservent. La mise à jour attend la fermeture d'un panneau ouvert.

*Écarté* : une bibliothèque de composants, trop lourde pour ce seul besoin.

### 5. La version vient du dépôt

Le numéro est celui du paquet de l'interface, porté à 1.3.0 dès la première livraison. La date est celle du dernier commit qui touche l'interface, et non celle de la construction : deux constructions du même code donnent le même fichier, et `cdk diff` ne signale pas de faux changement.

## Risks / Trade-offs

- [Un membre affiché ne joue pas sur le morceau, ou un invité manque] → la mention « Membres du groupe en … » dit ce que montre la liste.
- [Changement de membre dans l'année de l'album] → l'ancien et le nouveau s'affichent tous les deux.
- [Album enregistré en concert ou réédité longtemps après] → la première date de sortie de l'album est retenue.
- [Durée restante fausse] → arrondie et présentée comme approximative.
- [Panneau moins familier que le menu du navigateur pour un lecteur d'écran] → éléments standard, et tests au clavier.

## Migration Plan

Aucune migration. Chaque groupe de tâches est livré par sa propre pull request et déployé après lecture de `cdk diff` et accord de l'utilisateur. Retour arrière : redéployer la version précédente.
