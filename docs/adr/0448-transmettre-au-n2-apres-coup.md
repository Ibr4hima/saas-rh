# ADR-0448 : « Transmettre au N+2 », au bas de la fiche, rattrape la case oubliée

**Statut** : acceptée · 2026-12-19 · révise l'[ADR-0417](0417-parcours-de-signature.md) (« le choix se fait là, ou jamais ») ; la fenêtre de transmission de l'[ADR-0422](0422-partie-reservee-avec-l-evaluation.md) ne change pas

## Contexte

En transmettant l'évaluation pour signature, le N+1 choisit, d'une case de
la fenêtre de confirmation, « Transmettre ensuite au N+2, [nom] » : la
fiche partira au N+2 une fois validée par l'agent et par le N+1 (ADR-0417).
Sans la case, elle part d'elle-même à la DCH. Le choix se faisait là, ou
jamais (ADR-0278).

L'APIX constate que le N+1 peut oublier de cocher la case. Ce n'est pas
grave, dit-elle, même s'il valide ainsi : un bouton « Transmettre au
N+2 », toujours au bas de la page, doit permettre de transmettre la fiche
au N+2, y compris après la validation de l'agent.

## Décision

**1. « Transmettre au N+2 », au bas de la fiche.** Sur la page de l'agent,
la barre des signatures porte « Transmettre au N+2 » dès que la fiche est
transmise pour signature sans envoi au N+2, tant que la campagne dure et
que l'agent a un N+2. Une fenêtre de confirmation dit où partira la fiche,
et quand.

**2. Avant la validation de l'agent : comme si la case avait été cochée.**
La fiche partira au N+2 une fois validée par l'agent et par le N+1,
pas avant (ADR-0417). La barre dit alors « Partira ensuite au N+2, [nom],
pour ses commentaires » et porte « Ne pas envoyer au N+2 », comme après la
case cochée. L'agent a validé, mais pas encore la partie réservée d'une
fiche transmise sans elle (ADR-0356) : la fenêtre dit que la fiche partira
dès cette validation.

**3. Déjà partie à la DCH : elle en revient et arrive aussitôt chez le
N+2.** Validée des deux sans la case, la fiche est partie d'elle-même à la
DCH. « Transmettre au N+2 » l'en fait revenir, comme une fiche corrigée
revient de la DCH (ADR-0441) :

- sa transmission à la DCH s'efface, et l'identité de l'agent figée avec
  elle (ADR-0314) : elle se figera de nouveau au retour ;
- les annonces de son départ quittent les cloches : celle de la personne
  qui dirige la DCH, et la copie finale du N+2 ;
- la fiche arrive chez le N+2, qui l'apprend par courriel et dans sa
  cloche, comme toute fiche arrivée (ADR-0417) ; il la commente, puis la
  transmet à la DCH ;
- la barre du N+1 dit « Chez le N+2, [nom], depuis le … » et porte
  « Reprendre au N+2 ».

La barre, absente jusque-là d'une fiche à la DCH, y reste donc tant que
« Transmettre au N+2 » est possible, avec la ligne « Transmise à la DCH le
… ».

**4. Le N+2 est celui de la fiche.** Partie à la DCH, la fiche a gardé son
N+2 pour la copie finale (ADR-0417) : c'est à lui qu'elle part. Pas encore
partie, elle part au N+2 de ce jour-là, que la fiche garde dès lors
(ADR-0289). La fenêtre le nomme. Sans N+2, pas de bouton.

**5. Ce qui ne change pas.**

- La case de la fenêtre de transmission reste la voie ordinaire ; la
  fenêtre ne change pas (ADR-0422).
- « Reprendre au N+2 » et « Ne pas envoyer au N+2 » restent définitifs
  (ADR-0417) : après eux, pas de « Transmettre au N+2 ». Une fiche déjà
  commentée par le N+2 ne lui repart pas non plus.
- Seul l'évaluateur de l'agent le fait, revérifié sous le verrou de la
  fiche (ADR-0289).

La route `POST /campagne/equipe/:employeeId/envoi-n2` refuse, en 409 :

| Cas                                                         | Code                                |
| ----------------------------------------------------------- | ----------------------------------- |
| Évaluation pas encore transmise pour signature              | `campagne.evaluation_non_transmise` |
| Envoi déjà décidé : case cochée, reprise, fiche commentée   | `campagne.envoi_au_n2_decide`       |
| Agent sans N+2                                              | `campagne.sans_n2`                  |
| Partie à la DCH sans les deux validations, avant l'ADR-0417 | `campagne.fiche_transmise`          |
| Partie à la DCH, l'agent ayant changé d'évaluateur depuis   | `campagne.evaluateur_change`        |

Les deux derniers cas gardent la fiche à la DCH. Une fiche partie avant
l'ADR-0417, sans les deux validations, n'arriverait pas chez le N+2 en
revenant. Une fiche à la DCH reste au N+1 qui l'a transmise (ADR-0289) ;
revenue, elle passerait à son nouvel évaluateur.

## Conséquences

- Revenue de la DCH, la fiche quitte la synthèse, le classement et
  l'archive des fiches jusqu'à son retour. Le suivi de la DCH la dit
  « Chez le N+2 ». Sur l'accueil du N+1, elle repasse de « Évalué » à
  « À évaluer », comme toute fiche chez le N+2.
- Le premier départ à la DCH ne se garde pas : la fiche n'a qu'une date de
  transmission, celle de son retour. Le récapitulatif quotidien de la DCH
  (ADR-0300) la compte à chaque arrivée.
- Tests de l'API : cinq cas ajoutés à `campagne-courriels.spec.ts` :
  - avant la validation de l'agent ;
  - partie à la DCH, revenue, puis transmise par le N+2 ;
  - un autre que le N+1, ou un agent sans N+2 ;
  - une fiche ancienne à la DCH ;
  - un changement d'évaluateur.
- La suite entière de l'API passe : 123 fichiers, 2 083 tests.
- Vérifié dans le navigateur, sur la base de démonstration :
  - avant la validation de l'agent : la barre dit « Partira ensuite à la
    DCH » et porte le bouton ; confirmée, elle dit « Partira ensuite au
    N+2, [nom], pour ses commentaires » et porte « Ne pas envoyer au
    N+2 » ;
  - l'agent ayant validé, la fiche partie à la DCH : la barre dit
    « Transmise à la DCH le 19 décembre 2026 » et porte le bouton ;
    confirmée, elle dit « Chez le N+2, [nom], depuis le 19 décembre 2026 »
    et porte « Reprendre au N+2 » ;
  - chez le N+2 : l'annonce dans sa cloche, la fiche parmi celles à
    commenter et non parmi les copies finales, et « Valider et transmettre
    à la DCH » sur sa page ;
  - sur un téléphone : le bouton sur toute la largeur de la barre, sans
    défilement de côté.
