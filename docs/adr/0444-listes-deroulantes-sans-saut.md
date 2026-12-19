# ADR-0444 : Les listes déroulantes ne font plus sauter la page

**Statut** : acceptée · 2026-12-19 · complète les ADR [0396](0396-fluidite.md) (rien qui saute) et [0421](0421-liste-des-formations-de-la-dch.md) (la liste des formations)

## Contexte

L'APIX le relève dans « Besoins en formation » : cocher une formation fait
sauter l'écran, et toutes les listes déroulantes font de même. Mesuré dans
le navigateur, sur la démonstration :

- **Les formations.** La formation cochée s'ajoute aux formations
  retenues, au-dessus de la liste (ADR-0421). La liste descend d'une ligne
  à chaque coche, de 53 à 64 pixels : son bouton passe de 380 à 444 puis à
  497 pixels du haut de l'écran, et une autre formation arrive sous le
  pointeur. À six, la phrase « 6 formations au plus… » s'insère en tête de
  la liste et pousse les formations vers le bas.
- **Les filtres.** Choisir une direction dans « Qui évalue qui » raccourcit
  le tableau (ADR-0429). La page, plus courte, remonte d'elle-même : le
  filtre descend de 133 pixels à l'écran, de 318 à 451.
- **Le survol.** Chaque option survolée se mettait en vue : survoler une
  option coupée au bord de la liste la faisait défiler, et la page avec
  elle quand la liste dépassait de l'écran.
- **Le pointeur immobile.** Quand la liste défile sous lui, au clavier, le
  navigateur signale un survol de l'option qui passe dessous : elle prenait
  la place de celle que désignait le clavier, à moitié cachée.
- **Le focus.** À la fermeture, le focus rendu au bouton faisait défiler la
  page jusqu'à lui.

## Décision

**Ce qui ouvre la liste reste à sa place à l'écran après un choix.** La
page, ou le panneau qui défile, compense ce qui a changé au-dessus ou
au-dessous, avant chaque image, le temps que la page se refasse (400 ms),
ou jusqu'au premier geste de la personne : la molette, un toucher, un clic,
une touche. Devenue trop courte, la page reçoit un vide à son bas, qui ne
montre que du blanc sous son contenu. Il se réduit dès qu'on remonte, et
disparaît quand le contenu s'allonge ou qu'une autre page s'ouvre.

**Le survol ne fait plus rien défiler.** Seuls le clavier (flèches, début
et fin, pages, premières lettres) et l'ouverture mettent l'option désignée
en vue : la liste défile de ce qu'il faut. La page ne bouge que si l'option
sort de l'écran, et de ce qu'il faut seulement.

**Seul un pointeur qui bouge désigne une option.** Une liste qui défile sous
un pointeur immobile ne change pas l'option désignée au clavier.

**Le focus revient au bouton sans faire défiler la page.** Un champ en
erreur, à l'envoi d'un formulaire, se montre toujours.

**« 6 formations au plus… » s'affiche sous la liste**, et non plus en tête.

La règle vaut pour toutes les listes : les listes de choix (`Select`), les
listes à cocher (`SelectMultiple`), le calendrier des dates, les
formations, les listes d'agents (compléments de la fiche, génération des
documents, choix d'un agent) et la liste des documents à demander.

## Conséquences

- Mesuré après la décision, à 1 280 × 800 et à 390 × 844 : le bouton des
  formations ne bouge pas après trois coches (380 pixels, 402 sur
  téléphone), et la même formation reste sous le pointeur ; le filtre de
  « Qui évalue qui » reste à 318 pixels ; survoler le bord d'une liste ne
  la fait plus défiler ; au clavier, l'option désignée reste entière dans
  la liste et à l'écran, le pointeur posé sur la liste ou non.
- Le vide du bas ne se voit que lorsqu'un choix a raccourci la page alors
  qu'elle était en bas. Il ne se lit pas et ne se touche pas.
- Dans une fenêtre modale, seule la fenêtre défile : la page gelée derrière
  elle ne bouge pas.
- Sur un écran tactile, toucher une option la coche sans la surligner
  d'abord comme au survol.
