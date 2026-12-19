# ADR-0424 : La partie réservée avant la confirmation de l'entretien

**Statut** : acceptée · 2026-12-18 · révise l'[ADR-0422](0422-partie-reservee-avec-l-evaluation.md) pour la place de la partie réservée sur la fiche du N+1

## Contexte

Depuis l'ADR-0422, le N+1 remplit la partie strictement réservée à la
hiérarchie avec l'évaluation, avant « Transmettre pour signature ». Elle
venait après la confirmation de l'entretien. La DCH la veut à sa place
d'avant l'ADR-0356 : avant la confirmation de l'entretien.

## Décision

**La fiche du N+1 enchaîne** les préoccupations et les souhaits de l'agent,
la partie réservée, puis la confirmation de l'entretien et sa date. La
confirmation ferme la fiche, juste avant « Valider » et « Transmettre pour
signature ».

**Ce qui manque à la transmission suit cet ordre** : les notes des
objectifs et des compétences, la partie réservée, puis l'entretien. Le
bouton, touché, dit par exemple : « Il reste à compléter : la tenue du
poste, le bilan général et la confirmation de l'entretien. »

La lecture suit le même ordre : chez le N+1 une fois la fiche transmise,
chez le N+2 et à la DCH, la partie réservée précède la date de l'entretien.
La fiche de l'agent, sans partie réservée, ne change pas.

Le reste de l'ADR-0422 tient : la partie réservée part complète avec
l'évaluation, la transmission vaut la signature du N+1, et l'agent ne la
voit jamais.

## Conséquences

- Rien ne change dans les données, ni dans le PDF de la fiche.
