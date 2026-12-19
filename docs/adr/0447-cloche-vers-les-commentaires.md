# ADR-0447 : « Votre évaluation est à valider », dans la cloche, mène à la question des commentaires

**Statut** : acceptée · 2026-12-19 · complète l'[ADR-0437](0437-descendre-aux-commentaires.md) pour la cloche, et l'[ADR-0373](0373-cloche-de-la-campagne.md) pour le lien de cette annonce

## Contexte

Le N+1 transmet l'évaluation pour signature : l'agent l'apprend par
courriel et dans sa cloche, « Votre évaluation est à valider »
(ADR-0373). L'annonce menait à la page de son évaluation, en haut. Sur
l'accueil, « Valider mon évaluation » mène à la même page, mais descend à
la question des commentaires, au bas de la fiche, avec le bouton qui
valide (ADR-0437).

L'APIX demande que l'annonce fasse de même : ouvrir la page, puis y
descendre.

## Décision

**L'annonce mène à la question des commentaires.** Son lien devient
`/evaluation-annuelle/mon-evaluation#commentaires`, celui de « Valider mon
évaluation ». La page s'ouvre, puis descend à la question une fois la
fiche affichée, de la même descente que l'ADR-0437, le focus posé sur la
section. Le courriel ne change pas : il ne porte que l'adresse du site, en
toutes lettres.

**Les annonces déjà dans les cloches suivent.** La migration 0174 donne le
nouveau lien aux annonces de cette étape qui avaient l'ancien.

**La page déjà ouverte descend aussi.** La cloche suit le lien de son
annonce : vers une autre page, elle l'ouvre ; vers la page déjà ouverte,
quand la section y est, l'adresse prend l'ancre et la page descend
aussitôt. C'est le cas d'un agent qui lit sa fiche en haut, ou qui est
remonté, puis touche l'annonce. Sans section, l'évaluation déjà validée,
la page reste en haut (ADR-0437).

## Conséquences

- Vérifié dans le navigateur, sur la base de démonstration, avec une
  annonce écrite avant, puis passée par la migration :
  - depuis l'accueil, au bureau : la page descend au plus bas, la question
    à 611 px du haut de l'écran, le focus sur elle, comme avec le bouton de
    l'accueil ;
  - la page de l'évaluation ouverte en haut, puis l'annonce : la même
    descente ;
  - à la même adresse, la personne remontée, puis l'annonce : de nouveau ;
  - sur un téléphone, depuis l'accueil : la question à 300 px du haut.
- La descente vit dans `lib/defilement.ts`, avec `suivreLeLien`, que la
  cloche utilise pour toutes ses annonces : une autre annonce qui porte une
  ancre en profitera.
- L'annonce se marque lue au clic, comme avant.
