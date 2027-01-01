# listening-history Specification

## Purpose

Rassemble dans un historique unique les écoutes importées de ListenBrainz ou d'un fichier et celles saisies à la main.

## Requirements

### Requirement: Import périodique
Le système SHALL importer automatiquement les nouvelles écoutes de ListenBrainz au moins une fois par heure.

#### Scenario: Nouvelle écoute
- **WHEN** une écoute est enregistrée dans ListenBrainz
- **THEN** elle apparaît dans l'historique au plus tard au passage suivant de la synchronisation

#### Scenario: Import à la demande
- **WHEN** l'utilisateur demande une synchronisation immédiate
- **THEN** l'import démarre sans attendre le prochain passage

### Requirement: Reprise de l'historique
Le système SHALL importer toutes les écoutes déjà présentes dans ListenBrainz lors de la première synchronisation.

#### Scenario: Première synchronisation
- **WHEN** la synchronisation s'exécute pour la première fois
- **THEN** les écoutes sont importées jusqu'à la plus ancienne

#### Scenario: Reprise interrompue
- **WHEN** la reprise s'arrête avant la fin
- **THEN** l'exécution suivante continue là où elle s'est arrêtée, sans perte ni doublon

### Requirement: Absence de doublons
Le système MUST NOT enregistrer deux fois une même écoute importée.

#### Scenario: Écoute déjà importée
- **WHEN** une synchronisation relit une écoute déjà présente
- **THEN** l'historique n'en contient qu'un exemplaire

#### Scenario: Même morceau écouté deux fois
- **WHEN** le même morceau est écouté à deux horaires différents
- **THEN** l'historique contient les deux écoutes

### Requirement: Écoutes transmises en retard
Le système SHALL récupérer les écoutes transmises à ListenBrainz jusqu'à 7 jours après leur horodatage.

#### Scenario: Envoi différé
- **WHEN** une écoute datée d'avant-hier est transmise à ListenBrainz aujourd'hui
- **THEN** elle apparaît à sa date d'écoute après la synchronisation suivante

### Requirement: Source indisponible
Le système SHALL reprendre l'import sans perte après une panne de la source et SHALL afficher la date de la dernière synchronisation réussie.

#### Scenario: ListenBrainz ne répond pas
- **WHEN** une synchronisation échoue
- **THEN** les écoutes déjà importées restent consultables et les manquantes sont importées au retour du service

#### Scenario: Échec visible
- **WHEN** la dernière synchronisation a échoué
- **THEN** l'historique affiche l'échec et la date de la dernière réussite

### Requirement: Consultation de l'historique
Le système SHALL présenter les écoutes de la plus récente à la plus ancienne, avec l'horodatage, l'artiste, le titre, l'album s'il est connu et la source.

#### Scenario: Parcours de l'historique
- **WHEN** l'utilisateur fait défiler l'historique
- **THEN** les écoutes plus anciennes se chargent au fur et à mesure

#### Scenario: Accès à la fiche
- **WHEN** l'utilisateur touche l'artiste d'une écoute reconnue
- **THEN** la fiche du groupe s'ouvre

### Requirement: Source d'écoutes remplaçable
Le système SHALL conserver l'historique, les notes et les statuts si la source d'écoutes est remplacée par une autre.

#### Scenario: Changement de source
- **WHEN** une autre source d'écoutes est configurée à la place de ListenBrainz
- **THEN** l'historique déjà importé reste intact et les nouvelles écoutes s'y ajoutent

### Requirement: Effacement d'un morceau non reconnu
Le système SHALL permettre d'effacer un morceau depuis la liste des écoutes non reconnues. Toutes les écoutes de même artiste et de même titre d'origine, passées et à venir, MUST alors disparaître de tous les écrans et de tous les totaux.

#### Scenario: Effacement
- **WHEN** l'utilisateur efface un morceau de la liste des écoutes non reconnues
- **THEN** le morceau quitte la liste, et ses écoutes quittent l'historique

#### Scenario: Annulation immédiate
- **WHEN** l'utilisateur touche « Annuler » juste après un effacement
- **THEN** le morceau et ses écoutes réapparaissent

#### Scenario: Synchronisation après effacement
- **WHEN** une synchronisation fournit une écoute, ancienne ou nouvelle, d'un morceau effacé
- **THEN** cette écoute n'apparaît pas

#### Scenario: Import après effacement
- **WHEN** l'utilisateur importe un fichier qui contient des écoutes d'un morceau effacé
- **THEN** elles n'apparaissent pas et sont comptées parmi les écoutes ignorées

#### Scenario: Rétablissement
- **WHEN** l'utilisateur rétablit un morceau effacé depuis l'écran des corrections
- **THEN** toutes ses écoutes réapparaissent à leur date, y compris celles reçues depuis l'effacement

### Requirement: Recherche dans les écoutes non reconnues
Le système SHALL permettre de filtrer la liste des écoutes non reconnues par titre ou par artiste, sans tenir compte des majuscules ni des accents. Un morceau reconnu se retrouve par la recherche de la bibliothèque.

#### Scenario: Recherche par nom
- **WHEN** l'utilisateur saisit des mots du titre ou de l'artiste
- **THEN** seuls les morceaux qui contiennent tous ces mots restent affichés, avec leur nombre

#### Scenario: Retour d'une correction
- **WHEN** l'utilisateur ouvre la correction d'un morceau trouvé, puis revient
- **THEN** la recherche est conservée
