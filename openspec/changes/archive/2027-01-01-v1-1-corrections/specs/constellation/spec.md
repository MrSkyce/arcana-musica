## MODIFIED Requirements

### Requirement: Détail d'un lien et d'un groupe
Le système SHALL indiquer les musiciens à l'origine d'un lien et donner accès à la fiche d'un groupe.

#### Scenario: Sélection d'un lien
- **WHEN** l'utilisateur touche un lien
- **THEN** les musiciens communs s'affichent avec leurs rôles et périodes connus dans chaque groupe

#### Scenario: Sélection d'un groupe
- **WHEN** l'utilisateur touche un groupe
- **THEN** ses liens directs sont mis en évidence et un accès à sa fiche est proposé

#### Scenario: Nom de scène
- **WHEN** un musicien commun à deux groupes porte aussi un nom de scène dans un autre groupe
- **THEN** il s'affiche sous le nom que lui donnent les deux groupes reliés
- **AND** si ces deux groupes lui donnent des noms différents, les deux noms s'affichent
