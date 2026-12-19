# ADR-0417 : Le parcours de signature : l'agent et le N+1 valident, puis la fiche part seule

**Statut** : acceptée · 2026-12-17

## Contexte

Jusqu'ici (ADR-0278), le N+1 transmettait l'évaluation à l'agent et, au
choix, au N+2 en même temps. Le N+2 commentait la fiche pendant que l'agent
la validait, puis le N+1 la transmettait lui-même à la DCH, une fois la
validation de l'agent et les commentaires du N+2 reçus, ou la fiche reprise
au N+2. Les allers-retours se multipliaient : le N+2 commentait une fiche
pas encore validée, sans la réponse de l'agent, et le N+1 devait revenir
pour la transmettre.

La DCH veut un parcours sans boucle : le N+1 évalue, l'agent signe, le N+1
signe à son tour, puis la fiche avance d'elle-même. Le N+2 reçoit une copie
finale, complète, avec les deux signatures et les commentaires de l'agent,
y ajoute les siens s'il le souhaite, et la transmet à la DCH. Le N+1 peut
toujours reprendre la fiche au N+2 pour la transmettre lui-même. Le N+1 et
le N+2 gardent chacun la copie finale.

## Décision

**1. Le N+1 choisit la suite en transmettant pour signature.** La case de la
fenêtre devient « Transmettre ensuite au N+2, [nom] » : la fiche partira au
N+2 une fois validée par l'agent et par le N+1, pas avant. Le N+2 de ce
jour-là la recevra (ADR-0289). Sans la case, ou sans N+2, elle partira à la
DCH. Le choix se fait là, ou jamais (ADR-0278).

**2. Le N+1 signe en validant la partie réservée.** Il la remplit après la
transmission, hors de la présence de l'agent (ADR-0356), puis la valide d'un
bouton, « Valider la partie réservée », au bas de la page. Elle doit être
complète, et part telle que la page l'affiche (ADR-0403). Validée, elle ne
change plus. La validation peut venir avant ou après celle de l'agent.

**3. Validée des deux, la fiche avance seule.** Au dernier des deux gestes :

- elle arrive chez le N+2 quand le N+1 l'a choisi et ne l'a pas reprise ;
  le N+2 l'apprend par courriel et dans sa cloche ;
- sinon, elle part à la DCH, au nom du N+1, qui en reste l'évaluateur.

**4. Le N+2 valide et transmet à la DCH.** Il lit la fiche entière, partie
réservée et commentaires de l'agent compris, écrit ses commentaires s'il le
souhaite, puis « Valider et transmettre à la DCH », avec ou sans un mot. La
fiche part alors à la DCH, toujours au nom du N+1 (ADR-0289) ; le N+1
l'apprend par courriel. La DCH lit qu'elle a été transmise par le N+2.

**5. La reprise reste au N+1, pour de bon.** Tant que le N+2 n'a pas
transmis la fiche :

- arrivée chez le N+2, « Reprendre au N+2 » la fait partir aussitôt à la
  DCH ; le N+2 garde sa copie, sans plus la commenter ;
- pas encore arrivée, « Ne pas envoyer au N+2 » : elle partira à la DCH dès
  les deux validations.

**6. Le N+2 garde toujours la copie finale.** Au départ à la DCH, la fiche
garde son N+2 : la personne à qui le N+1 l'envoyait, sinon le N+2 du jour.
Le N+2 l'apprend dans sa cloche, sans courriel, et la retrouve sur son
accueil (ADR-0418). Le N+1 garde la sienne sur la page de l'agent ; l'agent,
sa version, sans la partie réservée (ADR-0268).

**7. Le N+1 n'a plus de « Transmettre à la DCH ».** La route et le geste
disparaissent : la fiche part d'elle-même, ou par le N+2.

**8. Les dates de la fiche.** Sur le PDF, la signature du N+1 prend le jour
de la validation de la partie réservée, et pas avant celle de l'agent, que
la signature du N+1 vient clore. Avant les deux validations, la ligne reste
à signer. Une fiche partie à la DCH avant cette décision garde le jour de
la transmission de l'évaluation.

**9. Le suivi de la DCH le dit.** Les statuts deviennent « En attente de
l'agent et du N+1 pour validation », « En attente de l'agent pour
validation », « En attente du N+1 pour validation » et « Chez le N+2 pour
commentaires ». Le workflow gagne l'étape « Commentaires du N+2 » quand le
N+1 lui envoie la fiche, et l'étape « Validation par l'agent et le N+1 ».

## Les fiches déjà en cours

La migration 0172 ajoute le choix (`n2_apres_signature`) et la validation de
la partie réservée (`reservee_validee_le`) :

- une fiche déjà envoyée au N+2 passe par le N+2 ;
- celle qu'il n'a ni commentée ni rendue, pas encore à la DCH, ne lui
  parviendra qu'après les deux validations ; le brouillon de ses
  commentaires reste ;
- une fiche déjà partie à la DCH garde, pour sa copie finale, le N+2 de son
  N+1, en activité.

Les fiches commentées par le N+2 ou reprises avant cette décision, pas
encore à la DCH, partent à la DCH dès que le N+1 valide la partie réservée,
l'agent ayant validé : la partie réservée commentée ne change plus, elle se
valide telle qu'elle est.

## Conséquences

- Plus de boucle : chacune des trois personnes agit une fois, dans l'ordre.
- Le N+2 ne reçoit plus une fiche à moitié signée : il lit la réponse de
  l'agent avant d'écrire.
- Le courriel de la validation de l'agent dit au N+1 la suite : valider la
  partie réservée, ou la fiche partie au N+2 ou à la DCH. Ceux de la
  validation et de la fiche transmise par le N+2 partent même une fois la
  fiche à la DCH : ils le disent.
- Remise à zéro (ADR-0271) : le choix et la validation s'effacent avec le
  reste.
