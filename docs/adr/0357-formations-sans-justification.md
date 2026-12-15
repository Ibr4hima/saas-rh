# ADR-0357 : Les besoins en formation sans justification, deux textes raccourcis

**Statut** : acceptée · 2026-12-15 · révise les ADR [0267](0267-validation-sans-renvoi.md), [0272](0272-evaluation-sans-objectifs-a-venir.md) et [0356](0356-partie-reservee-apres-la-transmission.md)

## Contexte

La partie « Besoins en formation » de la fiche demandait au N+1, pour
chaque formation souhaitée, une justification : « lien avec le poste et
les objectifs » (ADR-0272). L'APIX ne garde que la liste des formations
souhaitées.

Deux textes s'allègent aussi. La note en tête de la partie réservée, après
la transmission pour signature (ADR-0356), disait : « Évaluation transmise
pour signature. Remplissez maintenant cette partie, hors de la présence de
l'agent, qui ne la voit jamais. » La fenêtre de validation de l'agent
(ADR-0267) disait : « Elle devient définitive : elle ne pourra plus être
modifiée. »

## Décision

- **Les besoins en formation** se résument à la liste des formations
  souhaitées : une seule colonne, « Formation souhaitée », à la saisie, à
  la lecture, dans le PDF et sur la fiche vierge, qui laisse une ligne à
  écrire par formation. Sur un téléphone, chaque formation suit son
  numéro, sans répéter le titre de la colonne. Le contrat retire
  `justification` de `formationSouhaiteeSchema`.
- **La note de la partie réservée** dit : « Évaluation transmise pour
  signature. Remplissez cette partie réservée à la hiérarchie. »
- **La fenêtre de validation de l'agent** dit : « Elle devient définitive
  et ne pourra plus être modifiée. »

## Conséquences

- Une évaluation écrite avant garde en base la justification de ses
  formations : la lecture et le PDF la laissent de côté, comme les points
  forts et le plan d'action d'avant l'ADR-0292. Aucune migration.
- Une saisie qui envoie encore une justification est acceptée, sans elle.
- Une ligne de formation ne compte plus que par son intitulé : laissée
  vide, elle ne part pas avec l'évaluation transmise.
