# ADR-0333 : Simuler une campagne complète en local : pnpm campagne:simuler

**Statut** : acceptée · 2026-12-13 · complète les ADR [0270](0270-remise-a-zero-de-la-campagne.md) et [0332](0332-synthese-des-evaluations.md)

## Contexte

La synthèse des évaluations (ADR-0332) ne lit que des fiches transmises à
la DCH et, une fois fermée, l'évaluation des N+1. Avant la vraie campagne,
il n'y en a pas : la personne qui dirige la DCH ne peut pas voir à quoi la
synthèse ressemblera sur son organisation. Remplir les fiches une à une,
compte par compte, prendrait des heures.

## Décision

Une commande joue une campagne entière sur les agents de la base locale :

    pnpm campagne:simuler                           essai à blanc : rien ne change
    pnpm campagne:simuler --confirmer               simule la campagne
    pnpm campagne:simuler --annuler --confirmer     efface ce que la simulation a écrit
    --annee <AAAA>, --organisation <identifiant>    comme pnpm campagne:reinitialiser

**Ce qu'elle écrit.** Pour chaque agent à évaluer dont la fiche de
l'année n'est pas commencée : une auto-évaluation complète, l'évaluation
de son évaluateur (le choix de l'administration, sinon le N+1 de
l'organigramme), la partie réservée, la validation par l'agent et la
transmission à la DCH, avec l'identité figée du jour (ADR-0314). Une fiche
sur sept environ s'arrête en chemin, pour que le suivi ressemble à une
campagne en cours. Une fiche sans objectif en reçoit trois, fictifs. Puis
la plupart des agents évaluent leur N+1 de l'organigramme, et l'évaluation
des N+1 se ferme : ses comptes se lisent dans la synthèse.

**Des notes vraisemblables.** Chaque agent a un niveau, un peu plus haut
ou plus bas selon sa direction ; certaines compétences réussissent mieux
que d'autres ; les agents se notent en moyenne un peu plus haut que leur
N+1 ; chaque N+1 est vu un peu mieux ou un peu moins bien. Le hasard est
tiré de l'agent et de l'année : la même base donne toujours la même
simulation.

**Les garde-fous.**

- Une base locale seulement, jamais quand `NODE_ENV=production` : la
  chaîne de connexion se lit avec l'analyseur de `pg`, comme pour
  `db:reset`, et une base distante est refusée sans exception.
- Une fiche déjà commencée reste telle quelle ; les objectifs existants
  aussi. Pour tout simuler, `pnpm campagne:reinitialiser --confirmer`
  d'abord : la commande le rappelle.
- Rien ne part par courriel : la simulation écrit en base, sans passer par
  les gestes de l'application.
- La simulation passe par le rôle de l'application, sous le cloisonnement
  des organisations, comme le site. Le propriétaire de la base l'ignore :
  une règle comme « le DG n'est pas évalué » y lirait l'organisation
  voisine.
- Tout se joue dans une transaction ; à blanc, elle s'annule, et le bilan
  dit ce que la commande ferait.

**L'annulation.** Une marque dans l'auto-évaluation, que la lecture de la
fiche ignore, désigne les fiches simulées : elles repartent de zéro, et
perdent leurs objectifs fictifs, que leurs identifiants désignent. Les
réponses de l'évaluation des N+1 sont anonymes et ne se distinguent pas :
l'annulation efface l'évaluation des N+1 de l'année, réponses et période.
Elle passe par le propriétaire de la base, seul à pouvoir effacer ces
réponses, et nomme l'organisation dans chaque requête.

## Conséquences

- La synthèse se voit sur sa propre organisation, avec ses directions et
  ses N+1, avant la vraie campagne.
- Les évaluations simulées sont fictives, mais portent les noms des agents
  de la base : la commande ne sert qu'en développement.
- Annuler efface aussi les vraies réponses à l'évaluation des N+1 de
  l'année, s'il y en a dans la base locale.
