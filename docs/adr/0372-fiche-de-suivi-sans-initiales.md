# ADR-0372 : La fiche de suivi : le nom sans initiales, des coches vertes pleines

**Statut** : acceptée · 2026-12-16 · révise l'ADR [0347](0347-fiche-de-suivi-de-la-dch.md)

## Contexte

La fiche de suivi d'un agent (ADR-0347) s'ouvrait sur un rond aux
initiales de l'agent, à gauche de son nom. Dans le workflow (ADR-0352),
chaque étape faite porte une grande coche blanche sur un rond bleu plein ;
les faits datés sous l'étape, eux, portaient une petite coche verte au
trait, dans un cercle vide.

## Décision

- **En tête, le nom de l'agent seul**, puis son matricule, son poste et sa
  direction ; le rond des initiales disparaît.
- **Chaque fait daté porte une coche blanche sur un rond vert plein**,
  comme la coche des étapes faites sur le bleu. En sombre, le vert
  s'éclaircit, comme le bleu, et la coche se fonce pour rester lisible : un
  jeton `success-ink` le dit, à côté de `primary-ink`.
- Un fait en attente garde son horloge grise, à la même place.

## Conséquences

- Le fait et l'étape se lisent dans la même forme : un rond plein et une
  coche.
- La couleur s'ajoute au mot : chaque fait garde son texte et sa date.
