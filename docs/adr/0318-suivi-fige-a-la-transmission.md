# ADR-0318 : Le suivi lit la direction et l'évaluateur figés, même unité renommée ou supprimée

**Statut** : acceptée · 2026-12-08 · complète l'[ADR-0314](0314-identite-figee-a-la-transmission.md) et l'[ADR-0309](0309-suivi-filtre-dans-l-en-tete.md)

## Contexte

L'identité de l'agent se fige sur sa fiche le jour où la fiche part à la
DCH (ADR-0314) : la fiche, sa lecture et ses PDF la gardent. Le suivi des
évaluations, lui, lisait encore la direction et l'évaluateur dans
l'organigramme du jour. Après une mutation, une réorganisation ou une unité
renommée, la ligne d'une fiche transmise ne disait plus ce que dit la
fiche.

## Décision

**Pour une fiche transmise à la DCH, le suivi affiche la direction et
l'évaluateur du jour de la transmission** : le sigle de la direction et son
nom en toutes lettres, l'évaluateur, ainsi que le poste de l'agent, tels que
la fiche les a figés. Avant la transmission, la ligne suit l'organigramme du
jour, comme la fiche.

**La direction, le département et le service restent ceux du jour de la
transmission**, même si l'unité change de nom ou est supprimée ensuite : la
fiche les garde en toutes lettres, sans dépendre de l'organigramme. Rien ne
change, ni sur la ligne du suivi, ni à la lecture de la fiche, ni dans ses
PDF.

Le nom et le matricule de la ligne restent ceux du dossier : ils désignent
la personne dans la liste.

## Conséquences

- Après un renommage, le filtre de la colonne Direction peut proposer
  l'ancien sigle, celui des fiches déjà transmises, à côté du nouveau.
- Le département et le service ne sont pas des colonnes du suivi : ils se
  lisent sur la fiche et dans son PDF, figés eux aussi.
