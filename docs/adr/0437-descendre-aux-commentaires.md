# ADR-0437 : « Valider mon évaluation » mène tout droit à la question des commentaires

**Statut** : acceptée · 2026-12-19 · complète l'[ADR-0294](0294-commentaires-de-l-agent.md)

## Contexte

Sur l'accueil de la campagne, « Valider mon évaluation » ouvre la page de
son évaluation, en haut. La question « Souhaitez-vous ajouter des
commentaires à votre évaluation ? » et le bouton qui valide se tiennent
tout en bas, après la fiche entière (ADR-0294). À l'essai avec la DCH,
l'APIX le relève : on ne les voit pas, ce n'est pas intuitif. Elle veut que
la page y descende, assez vite.

Deux contraintes :

- la page attend sa fiche relue avant de l'afficher (ADR-0280). Quand le
  navigateur suivrait l'ancre de l'adresse, la question n'existe pas
  encore ;
- le défilement doux des navigateurs suit la distance. Mesuré dans
  Chromium : 0,3 s pour 300 px, 0,8 s pour 2 200 px, 1,5 s pour 8 500 px,
  la hauteur d'une longue fiche. C'est trop lent ici.

## Décision

**Le bouton** de l'accueil mène à
`/evaluation-annuelle/mon-evaluation#commentaires`. La section des
commentaires de l'agent porte cet identifiant, avec le décalage qui laisse
la barre de la campagne au-dessus d'elle, comme la partie réservée de
l'ADR-0356.

**La descente** part une fois la fiche affichée et s'arrête à la question.
Elle dure de 0,25 à 0,6 s selon la distance : 0,37 s pour 4 100 px au
bureau, 0,46 s pour 6 100 px sur un téléphone. Elle est lente au départ et
à l'arrivée. Au bas de la page, la question et « Valider mon évaluation »
sont ensemble à l'écran.

- Le focus va à la section : la touche Tab part de « Oui ».
- Un geste de la personne (molette, doigt, clic, touche) arrête la
  descente.
- Quand le système demande moins d'animations, la page saute d'un coup.

**Les autres entrées** ne changent pas. « Lire mon évaluation », sur la
carte de l'étape, ouvre la page en haut, comme les autres liens. Une fois
l'évaluation validée, la page n'a plus de question où descendre : elle
s'ouvre en haut, même à cette adresse.

## Conséquences

- L'adresse garde « #commentaires ». Rechargée ou ouverte dans un autre
  onglet, elle redescend à la question, tant que l'évaluation est à
  valider.
- L'agent arrive sous sa fiche : il remonte pour la lire, au besoin. Le
  bandeau, en haut, garde les notes.
- La descente vit dans `lib/defilement.ts` (`defilerJusquA`,
  `useArriveeALAncre`). Une autre page peut s'en servir.
