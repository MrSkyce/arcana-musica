# Spec Delta

## ADDED Requirements

### Requirement: Pistes d'un album marqué écouté
Quand l'utilisateur donne à un album le statut « écouté » ou « adoré », le système SHALL afficher « écouté » ses pistes sans statut choisi, aussi longtemps que l'album garde l'un de ces statuts. Ces pistes MUST NOT entrer dans la bibliothèque de ce seul fait.

#### Scenario: Album marqué écouté
- **WHEN** l'utilisateur donne le statut « écouté » à un album dont certaines pistes n'ont aucune écoute
- **THEN** toutes ses pistes sans statut choisi s'affichent « écouté »

#### Scenario: Piste au statut choisi
- **WHEN** une piste de cet album a déjà un statut choisi, comme « adoré »
- **THEN** elle le garde

#### Scenario: Album qui n'est plus marqué écouté
- **WHEN** l'utilisateur passe ensuite l'album à « à découvrir » ou retire son statut
- **THEN** chaque piste retrouve le statut qu'elle avait avant

#### Scenario: Album écouté en partie
- **WHEN** un album est « écouté » par défaut, du fait d'une seule de ses pistes, sans choix de l'utilisateur
- **THEN** ses autres pistes restent « à découvrir »

#### Scenario: Pistes jamais écoutées
- **WHEN** l'utilisateur marque « écouté » un album dont aucune piste n'a été écoutée ni notée
- **THEN** l'album figure dans la bibliothèque, mais pas ses pistes

## MODIFIED Requirements

### Requirement: Statut
Le système SHALL donner à chaque groupe, album et morceau un statut parmi « à découvrir », « écouté » et « adoré ». Sans choix de l'utilisateur, le statut est « écouté » s'il existe au moins une écoute ou, pour un morceau, si son album est marqué écouté par l'utilisateur ; il est « à découvrir » sinon.

#### Scenario: Statut par défaut après écoute
- **WHEN** un élément sans statut choisi reçoit sa première écoute
- **THEN** son statut passe de « à découvrir » à « écouté »

#### Scenario: Statut choisi
- **WHEN** l'utilisateur a choisi un statut et qu'une nouvelle écoute arrive
- **THEN** le statut choisi est conservé

#### Scenario: Retour au statut par défaut
- **WHEN** l'utilisateur retire le statut qu'il avait choisi
- **THEN** le statut par défaut s'applique de nouveau

### Requirement: Recherche et filtres
Le système SHALL permettre de chercher dans la bibliothèque par nom et de la filtrer par type, statut, tag, style et possession. Le style se choisit par famille ou sous-famille de genres, puis, si l'utilisateur le souhaite, par genre précis.

#### Scenario: Filtres combinés
- **WHEN** l'utilisateur filtre les albums « adorés » portant un tag donné
- **THEN** seuls les albums qui remplissent les deux conditions s'affichent

#### Scenario: Recherche sans accents
- **WHEN** l'utilisateur cherche un nom sans ses accents ni ses majuscules
- **THEN** les éléments correspondants sont trouvés

#### Scenario: Aucun résultat
- **WHEN** aucun élément ne correspond
- **THEN** le système l'indique et propose d'effacer les filtres

#### Scenario: Filtre par famille
- **WHEN** l'utilisateur choisit une famille ou une sous-famille dans le menu des styles
- **THEN** seuls les éléments dont un groupe en relève s'affichent

#### Scenario: Ordre des familles
- **WHEN** l'utilisateur ouvre le menu des styles
- **THEN** Metal est en tête avec ses sous-familles, puis viennent les autres familles ; sous-familles et familles vont de la plus fournie à la moins fournie, chacune avec son nombre de groupes ; une famille sans groupe n'apparaît pas

#### Scenario: Genre précis
- **WHEN** l'utilisateur a choisi une famille, puis un genre de cette famille
- **THEN** seuls les éléments de ce genre s'affichent

#### Scenario: Changement de famille
- **WHEN** l'utilisateur change de famille après avoir choisi un genre précis
- **THEN** le genre précis est retiré du filtre
