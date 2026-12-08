# ADR-0296 : L'agent reprend son auto-évaluation transmise, tant que le N+1 n'a rien saisi

**Statut** : acceptée · 2026-12-03 · révise l'[ADR-0215](0215-formulaire-d-auto-evaluation.md) et l'[ADR-0248](0248-civilite-du-n1-a-la-transmission.md)

## Contexte

Transmise au N+1, l'auto-évaluation ne changeait plus (ADR-0215). Un agent
qui s'aperçoit d'une erreur juste après l'envoi n'avait aucun moyen de la
corriger. Deux solutions ont été pesées : un renvoi par le N+1, à la
demande de l'agent, ou une reprise par l'agent, sans intermédiaire. Le
renvoi fait attendre l'agent et passe par un échange hors de la
plateforme. L'APIX retient la reprise, à condition qu'elle ne puisse
jamais toucher une évaluation déjà commencée.

## Décision

**Transmise, l'auto-évaluation se reprend.** Sur la page de
l'auto-évaluation, « Modifier » la rend à l'agent, après confirmation
(« Modifier votre auto-évaluation ? »). Elle redevient un brouillon, ses
réponses gardées : l'agent la corrige et la transmet à nouveau, comme la
première fois.

**Deux conditions, vérifiées par le serveur à chaque demande** :

- la période d'auto-évaluation est ouverte : après sa date de fin, une
  auto-évaluation reprise ne pourrait plus repartir ;
- le N+1 n'a rien saisi de l'évaluation, ni une note, ni une compétence,
  ni un texte, ni la partie réservée. Ouvrir la fiche ou lire
  l'auto-évaluation ne compte pas ; la première saisie enregistrée, si :
  c'est elle qui fait passer la carte de l'agent à « En cours ».

Hors de ces conditions, « Modifier » ne s'affiche pas et l'API refuse :
`409 campagne.auto_fermee` après la date de fin,
`409 campagne.evaluation_commencee` une fois l'évaluation commencée,
`409 campagne.auto_non_transmise` sans transmission.

**Une reprise et une première saisie du N+1 ne passent jamais toutes les
deux.** La reprise n'écrit que si aucune évaluation n'est enregistrée ; la
saisie du N+1 n'écrit que si l'auto-évaluation est transmise. Les deux
écrivent la même ligne, chacune sous sa condition : si elles se croisent,
la base les prend l'une après l'autre, la première passe et l'autre reçoit
son refus. Le N+1 n'évalue donc jamais une auto-évaluation en cours de
modification, et une reprise n'efface jamais une saisie du N+1.

**Pendant la reprise**, le N+1 ne lit plus l'auto-évaluation : la fiche de
l'agent revient à son en-tête et à ses étapes (ADR-0257), et sa carte
n'affiche plus « Faite le … ». Le journal d'audit garde chaque reprise,
avec le compte qui l'a faite.

**La date de l'entretien** ne tombe toujours pas avant la transmission de
l'auto-évaluation (ADR-0265), mais c'est la première qui compte : une
reprise ne la repousse pas, et un entretien tenu entre deux envois se date
normalement. La migration 0153 garde ce jour dans
`auto_premiere_transmission_le`, que la remise à zéro efface aussi.

**La confirmation de la transmission** ne dit plus « Vous ne pourrez plus
la modifier après transmission. » (ADR-0248), mais « Vous pourrez encore
la modifier jusqu'au [date de fin], tant que votre N+1 n'aura pas commencé
votre évaluation. »

**L'API** : `POST /v1/campagne/auto-evaluation/reprise`, sans corps, rend
l'auto-évaluation reprise ; la vue de l'auto-évaluation dit `reprenable`,
et celle du N+1 `premiereTransmissionDeLAuto`.

## Conséquences

- Une page du N+1 restée ouverte pendant une reprise n'enregistre plus
  rien : sa saisie reçoit le refus `campagne.auto_non_transmise`.
- Une fois l'évaluation commencée, une correction de l'auto-évaluation se
  fait à l'entretien.
- « Faite le … », sur la carte de l'agent, donne la dernière transmission.
