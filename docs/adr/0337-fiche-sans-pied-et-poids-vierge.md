# ADR-0337 : La fiche en PDF sans pied de page ; la fiche vierge porte les poids de la note obtenue

**Statut** : acceptée · 2026-12-14 · révise, pour la fiche d'évaluation, l'ADR [0203](0203-documents-en-noir-ancien-pied.md) ; complète l'ADR [0323](0323-objectifs-sur-100-et-note-obtenue.md)

## Contexte

Chaque page de la fiche d'entretien en PDF portait en bas à droite les
mentions de la société (ADR-0203) : six lignes et leur air, près d'un
huitième de la page. La personne qui dirige la DCH trouve qu'elles prennent
trop de place. Sur la fiche vierge, le tableau « Note obtenue » laissait
les poids en blanc, parce qu'ils changent selon que l'agent a des objectifs
et encadre une équipe (ADR-0323) ; la DCH veut les y lire.

## Décision

- Les PDF de la fiche, complète, partie de l'agent et vierge, n'ont plus de
  pied de page. Le bas de chaque page garde un blanc de 36 points ;
  l'en-tête, avec le numéro de la page, ne change pas.
- Sur la fiche vierge, le tableau « Note obtenue » porte les poids d'un
  agent qui a des objectifs : 40 % pour les objectifs, « 60 % ou 45 % »
  pour les compétences techniques et soft skills, 15 % pour les capacités
  managériales.
- Une ligne sous le tableau donne les autres cas : 45 % et 15 % pour un
  agent qui encadre une équipe ; sans objectifs, 100 % pour les
  compétences, ou 75 % et 25 % avec une équipe.
- Les autres documents de la DCH gardent leur pied de page.

## Conséquences

- La fiche tient sur moins de pages.
- Les poids de la fiche vierge viennent de la règle du calcul
  (`poidsDeLaNote`) : changer un poids change aussi la fiche vierge.
