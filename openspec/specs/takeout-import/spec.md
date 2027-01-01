# takeout-import Specification

## Purpose

Permet de reprendre l'historique de YouTube Music antérieur ou absent de la source d'écoutes, à partir de l'export JSON de Google Takeout.

## Requirements

### Requirement: Choix et aperçu du fichier
Le système SHALL permettre de choisir un fichier d'historique Google Takeout au format JSON, et SHALL afficher avant tout enregistrement le nombre d'écoutes trouvées, la période couverte et le nombre d'entrées écartées.

#### Scenario: Fichier valide
- **WHEN** l'utilisateur choisit un fichier `watch-history.json`
- **THEN** l'aperçu s'affiche et rien n'est enregistré avant sa confirmation

#### Scenario: Abandon
- **WHEN** l'utilisateur annule après l'aperçu
- **THEN** l'historique reste inchangé

#### Scenario: Export au format HTML
- **WHEN** l'utilisateur choisit l'export HTML de Takeout
- **THEN** le système le refuse et explique comment demander l'export au format JSON

#### Scenario: Fichier illisible
- **WHEN** le fichier est tronqué ou n'est pas un historique Takeout
- **THEN** le système le refuse avec un message clair et l'historique reste inchangé

### Requirement: Écoutes YouTube Music uniquement
Le système SHALL retenir uniquement les entrées de YouTube Music qui ont un titre, un artiste et un horodatage, quelle que soit la langue de l'export.

#### Scenario: Vidéo YouTube
- **WHEN** le fichier contient une vidéo regardée dans YouTube
- **THEN** elle est écartée

#### Scenario: Entrée incomplète
- **WHEN** une entrée n'a pas d'artiste, par exemple parce que le morceau a été supprimé
- **THEN** elle est écartée et comptée dans l'aperçu

#### Scenario: Export en français
- **WHEN** les titres du fichier commencent par une formule française telle que « Vous avez regardé »
- **THEN** le titre du morceau est enregistré sans cette formule

### Requirement: Morceaux passés
Le système SHALL écarter par défaut les morceaux suivis d'une autre lecture en moins de 30 secondes, indiquer leur nombre dans l'aperçu et permettre de les inclure.

#### Scenario: Morceau passé
- **WHEN** un morceau est suivi d'un autre 12 secondes plus tard
- **THEN** il est écarté et compté parmi les morceaux passés

#### Scenario: Inclusion demandée
- **WHEN** l'utilisateur choisit d'inclure les morceaux passés
- **THEN** le nombre d'écoutes à importer est mis à jour et ces morceaux sont importés

### Requirement: Confidentialité du fichier
Le système MUST NOT transmettre au serveur le fichier d'origine ni les entrées écartées.

#### Scenario: Import d'un fichier mixte
- **WHEN** l'utilisateur confirme l'import d'un fichier qui contient aussi des vidéos YouTube
- **THEN** seules les écoutes retenues quittent l'appareil

### Requirement: Import sans doublon
Le système MUST NOT enregistrer une écoute du fichier déjà présente dans l'historique. Deux écoutes de même artiste et de même titre à moins de 10 minutes d'écart, venues de sources différentes, sont la même écoute : celle de la source d'écoutes périodique est conservée.

#### Scenario: Écoute déjà importée de ListenBrainz
- **WHEN** le fichier contient une écoute présente dans l'historique à 3 minutes d'écart
- **THEN** elle est ignorée

#### Scenario: Écoute importée de ListenBrainz après le fichier
- **WHEN** ListenBrainz fournit une écoute déjà importée depuis le fichier
- **THEN** l'historique n'en conserve qu'une, celle de ListenBrainz

#### Scenario: Même fichier importé deux fois
- **WHEN** l'utilisateur importe de nouveau le même fichier
- **THEN** aucune écoute n'est ajoutée

#### Scenario: Réécoute le même jour
- **WHEN** le même morceau figure dans le fichier et dans l'historique à une heure d'écart
- **THEN** les deux écoutes sont conservées

### Requirement: Suivi et reprise de l'import
Le système SHALL afficher la progression de l'import puis son bilan, et SHALL permettre de le relancer sans risque après une interruption.

#### Scenario: Fin d'import
- **WHEN** l'import se termine
- **THEN** le nombre d'écoutes ajoutées et le nombre d'écoutes ignorées sont affichés

#### Scenario: Coupure réseau
- **WHEN** la connexion se coupe pendant l'import et que l'utilisateur le relance
- **THEN** les écoutes manquantes sont ajoutées, sans doublon
