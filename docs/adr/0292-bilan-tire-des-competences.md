# ADR-0292 : Fiche : points forts et points faibles tirés des compétences, sans plan d'action

**Statut** : acceptée · 2026-12-02 · révise l'[ADR-0208](0208-fiche-d-entretien-vierge.md), l'[ADR-0216](0216-evaluation-par-le-n1.md), l'[ADR-0251](0251-synthese-du-n1-en-puces.md) et l'[ADR-0272](0272-evaluation-sans-objectifs-a-venir.md)

## Contexte

Dans la synthèse de l'évaluation, le N+1 écrivait le bilan global à la
main : « Points forts » et « Axes de développement », en puces (ADR-0251),
puis un « Plan d'action pour développer les compétences » (ADR-0216). La
grille des compétences, juste au-dessus, dit déjà ce qui va bien et ce qui
ne va pas : chaque niveau d'une compétence a sa phrase sur la fiche.
L'APIX veut un bilan qui reprenne la grille, sans seconde saisie.

## Décision

**Le bilan global se lit dans la grille des compétences.** Il garde
« Points forts » et ajoute « Points faibles », côte à côte :

- une compétence notée A donne un point fort : la phrase de son niveau A,
  par exemple « Assume pleinement ses responsabilités, grande fiabilité. » ;
- une compétence notée C ou D donne un point faible : la phrase du niveau
  choisi, par exemple « Travail à peine satisfaisant, souvent repris. » ;
- le niveau B ne donne rien.

Les points suivent l'ordre de la grille, une puce par point. Le management
ne compte que pour le personnel cadre. Sans point, la case dit « Néant »,
comme le PDF. Pendant la saisie, le bilan suit chaque niveau choisi ; rien
ne s'y écrit à la main.

**« Axes de développement » et le « Plan d'action pour développer les
compétences » disparaissent** du formulaire, de la lecture, du PDF et de
la fiche vierge. La partie 4 ne garde que le bilan global (4.1).

**La partie 5 s'appelle « Besoins en formation »**, au lieu de « Besoins
et projets de formation » (ADR-0272).

**Le contrat** retire `pointsForts`, `axesDeDeveloppement` et `plan` de
l'évaluation du N+1 ; `pointsDuBilan` calcule les deux listes, pour
l'écran comme pour le PDF. L'évaluation ne demande plus de points forts
ni d'axes pour partir à l'agent.

**Sur la fiche vierge**, les points forts et les points faibles ont
chacun leurs lignes à écrire ; le tableau du plan d'action disparaît.

## Conséquences

- Une évaluation écrite avant garde en base ses points forts, ses axes et
  son plan d'action, mais ils ne se relisent plus : son bilan se recalcule
  depuis sa grille.
- Pour changer un point fort ou un point faible, le N+1 change le niveau
  de la compétence.
