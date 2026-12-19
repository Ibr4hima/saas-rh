# ADR-0377 : Classement : le résumé de l'évaluation, d'un clic sur la ligne

**Statut** : acceptée · 2026-12-16 · révise l'[ADR-0368](0368-synthese-onglet-classement.md) pour le geste de la ligne

## Contexte

Dans l'onglet « Classement » de la synthèse, le nom d'un agent ouvrait sa
fiche complète, sur une autre page (ADR-0368). Pour comparer les agents,
la DCH veut lire l'essentiel de chaque évaluation sans quitter le
classement.

## Décision

**Toute la ligne ouvre le résumé de l'évaluation**, dans une fenêtre,
comme les lignes du suivi ouvrent la fiche de suivi (ADR-0347) : au
clavier, le nom ; un chevron en bout de ligne dit le geste. Le résumé
porte, dans l'ordre :

- « Notes sur 4 » : les objectifs quand l'année en a, les compétences
  tech. et soft skills, les capacités managériales quand l'agent encadre
  une équipe, puis la note obtenue, en bleu ; sans objectif, une ligne le
  dit ;
- « Objectifs » : chaque objectif et la note du N+1, « 3 · Atteint », et
  l'arrondi à 2 quand le N+1 l'a fait ;
- « Synthèse générale du N+1 » : la compréhension et la tenue du poste ;
- « Bilan général du N+1 » ;
- « Commentaires du N+2 », signés et datés ; sinon, pourquoi il n'y en a
  pas : pas de N+2, une fiche reprise, ou revenue sans commentaire.

En pied, « Ouvrir la fiche complète » mène à la fiche, comme le nom
avant. Le résumé lit la fiche transmise à la DCH par la même route que sa
page (ADR-0313) : l'API ne change pas.

## Conséquences

- La note obtenue du résumé est celle du classement, calculée de la même
  façon.
- Rien de plus ne s'ouvre : la fiche complète, partie réservée comprise,
  se lisait déjà depuis le classement.
