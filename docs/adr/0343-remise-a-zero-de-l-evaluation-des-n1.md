# ADR-0343 : La remise à zéro de la campagne efface aussi l'évaluation des N+1 de l'année

**Statut** : acceptée · 2026-12-15 · complète l'ADR [0270](0270-remise-a-zero-de-la-campagne.md)

## Contexte

`pnpm campagne:reinitialiser --confirmer` remettait à zéro les fiches de la
campagne, mais laissait les réponses de l'évaluation des N+1 (ADR-0328). Un
compte qui avait évalué son N+1, pendant un essai ou par la simulation de la
campagne (ADR-0333), restait marqué comme ayant répondu : « Évaluer mon
N+1 » ne revenait pas, même l'évaluation rouverte. Dans la simulation,
les agents simulés évaluent leur N+1.

## Décision

Avec toutes les fiches, la remise à zéro efface aussi l'évaluation des N+1
de l'année : les participations, qui disent quels comptes ont répondu, et
les comptes de chaque N+1. Les agents peuvent de nouveau évaluer leur N+1
tant que l'évaluation est ouverte.

- **Ses dates restent**, comme celles de la campagne : ouverte, elle le
  reste.
- **À blanc**, la commande dit combien de réponses elle effacerait, et sur
  les comptes de combien de N+1 ; confirmée, combien elle en a effacé.
- **Avec `--agent`**, l'évaluation des N+1 ne bouge pas, et la commande le
  dit : anonyme, la réponse d'un agent ne se retrouve pas dans les comptes
  de son N+1, et effacer sa seule participation permettrait de répondre une
  seconde fois, comptée deux fois.
- Les réponses anonymes n'ont pas de journal d'audit (ADR-0328) : leur
  effacement n'y laisse pas de trace.
- La transaction déclare son organisation : ces tables imposent leur
  cloisonnement même au propriétaire de la base.

## Conséquences

- `pnpm campagne:simuler --annuler --confirmer` efface toujours, en plus, la
  période de l'évaluation des N+1 ; la remise à zéro la garde.
- Le bouton « Remettre à zéro » de l'administration, une fiche à la fois
  (ADR-0271), ne touche pas à l'évaluation des N+1, pour la même raison que
  `--agent`.
