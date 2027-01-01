# Spec Delta

## ADDED Requirements

### Requirement: Musiciens invités
Le système SHALL laisser hors de la bibliothèque un musicien qui n'est présent que comme invité sur les morceaux d'autres artistes. La constellation et la découverte, qui partent des groupes de la bibliothèque, MUST suivre la même règle. Un groupe invité n'est pas concerné, ni un artiste dont la nature n'est pas encore connue.

#### Scenario: Invité d'un morceau
- **WHEN** l'utilisateur écoute le morceau d'un groupe où joue un musicien invité
- **THEN** le groupe et le morceau entrent dans la bibliothèque, mais pas l'invité, absent aussi de la constellation

#### Scenario: Morceau retrouvé par son invité
- **WHEN** l'utilisateur cherche le nom d'un invité dans la bibliothèque
- **THEN** ses morceaux s'affichent, avec un accès à sa fiche

#### Scenario: Invité aussi écouté à son nom
- **WHEN** l'utilisateur écoute aussi un morceau ou un album au nom de l'invité
- **THEN** l'invité figure dans la bibliothèque et dans la constellation

#### Scenario: Invité choisi
- **WHEN** l'utilisateur ajoute l'invité à la bibliothèque, ou lui donne une note, un statut ou un tag
- **THEN** l'invité figure dans la bibliothèque et dans la constellation
