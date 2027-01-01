# Spec Delta

## ADDED Requirements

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
