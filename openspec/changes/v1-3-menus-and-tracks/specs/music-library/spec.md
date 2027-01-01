# Spec Delta

## ADDED Requirements

### Requirement: Filtres compacts
Les filtres de la bibliothèque SHALL laisser voir les premiers résultats sans défilement sur un téléphone, et SHALL distinguer les filtres actifs des autres.

#### Scenario: Résultats visibles
- **WHEN** l'utilisateur ouvre la bibliothèque sur un écran de 360 px de large et 740 px de haut
- **THEN** le nombre de résultats et le premier élément sont visibles sans défiler

#### Scenario: Filtre actif repérable
- **WHEN** un filtre est réglé
- **THEN** il affiche le choix en cours et se distingue des filtres non réglés, autrement que par la seule couleur
