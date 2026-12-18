# ADR-0436 : Un objectif porte 1 000 caractères au plus, écrit en entier dans la fiche

**Statut** : acceptée · 2026-12-18 · révise l'ADR [0435](0435-objectifs-longs-comme-une-cellule.md)

## Contexte

L'ADR-0435 a ouvert l'intitulé d'un objectif à ce que porte une cellule
d'Excel, 32 767 caractères, pour que les objectifs du classeur de la DCH
passent tels quels. La DCH fixe une limite : 1 000 caractères.

Abaisser la limite demande des précautions.

- La fiche relit ses objectifs d'un bloc : qu'un seul dépasse la limite du
  schéma, et elle n'en garde aucun. Un objectif de plus de 1 000 caractères
  posé par l'import sous l'ADR-0435 ferait perdre à la fiche de l'agent
  tous ses objectifs, à l'écran comme dans le PDF, sans un message. Le
  brouillon des objectifs que le N+1 fixe pour l'année suivante (ADR-0274)
  se relit de même : il redeviendrait vide.
- Le relevé des notes donne vingt lignes à l'intitulé (300 points,
  ADR-0435). Mesuré dans sa colonne, un intitulé de 1 000 caractères prend
  262 points en texte courant, de 306 à 320 points en capitales : un
  objectif dans la limite y serait coupé.
- Un tableau garde avec ses titres, et l'étiquette au-dessus, ses deux
  premières lignes (toutes s'il en a quatre au plus). Deux lignes du relevé
  plus hautes qu'une demi-page ne tiennent ensemble sur aucune page :
  l'étiquette « Relevé des notes obtenues » restait seule en bas d'une page,
  le tableau commençant à la suivante. Le même défaut laissait seule
  l'étiquette du bilan de l'année quand ses réponses, de 2 000 caractères,
  ne tiennent pas sur une page.

## Décision

- **1 000 caractères au plus** (`LONGUEURS_DE_LA_FICHE.intitule`), à
  l'import du classeur comme pour les objectifs que fixe le N+1. L'import
  refuse la ligne, « L'objectif N dépasse 1 000 caractères. », et l'aperçu
  montre l'objectif coupé à la limite (ADR-0391). La case de saisie du N+1
  s'arrête à 1 000 caractères, et les compte à partir de 800.
- **La relecture garde la limite d'une cellule**
  (`LONGUEURS_DE_LA_FICHE.intituleEnBase`, 32 767 caractères) : un objectif
  posé sous l'ADR-0435 se relit en entier, avec ceux de sa fiche. Un
  brouillon du N+1 aussi : il revient tel quel, et ne s'enregistre qu'une
  fois l'objectif ramené à 1 000 caractères.
- **Le relevé des notes donne vingt-cinq lignes à l'intitulé** (375 points
  au lieu de 300) : un intitulé de 1 000 caractères s'y lit en entier, même
  en capitales. Un plus long, posé sous l'ADR-0435, y paraît par son début,
  puis « … ».
- **Le début d'un tableau tient sur une page neuve** : ses titres et ses
  premières lignes, autant qu'une page en tient sous une étiquette, une
  ligne au moins. L'étiquette part avec la première ligne.
- **Le reste de l'ADR-0435 tient** : un intitulé plus long qu'une page
  passe à la suivante, et un mot plus large que deux lignes se coupe
  d'avance. Seuls les objectifs posés avant cette limite ont encore besoin
  du premier ; le second sert aussi aux commentaires.

## Conséquences

- Une ligne du classeur dont un objectif dépasse 1 000 caractères est
  refusée, avec le numéro de l'objectif ; les autres lignes passent.
- Rien de ce qui est déjà en base ne disparaît de la fiche, des écrans ni
  du PDF.
- Douze objectifs de 1 000 caractères allongent le relevé des notes, d'une
  page par ligne en capitales : chaque ligne du tableau garde l'intitulé
  entier, et rien ne sort du bas d'une page.
- Un tableau dont le début tient sur une page se pose comme avant.
- Restent à part les étiquettes « Auto-évaluation de l'agent » et
  « Appréciation du N+1 » sous un objectif : elles ne réservent que
  60 points, et un commentaire long qui ne tient pas dans le reste de la
  page les y laisse seules.
- Des tests le vérifient : 1 000 caractères passent l'import et se relisent
  entiers, 1 001 sont refusés ; un objectif ou un brouillon plus long, écrit
  en base, se relit entier ; douze intitulés de 1 000 capitales paraissent
  entiers sous leur numéro et au relevé, dont l'étiquette reste avec la
  première ligne.
