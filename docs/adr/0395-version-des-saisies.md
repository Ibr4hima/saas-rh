# ADR-0395 : Deux onglets ne s'écrasent plus : la version de la saisie

**Statut** : acceptée · 2026-12-17

## Contexte

Chaque saisie de la campagne s'enregistre seule, document entier, à chaque
pause de frappe (ADR-0280) : l'auto-évaluation, l'évaluation du N+1 et sa
partie réservée, les commentaires du N+2 et de l'agent, les objectifs de
l'année à venir. Le dernier enregistrement l'emportait.

Ouverte dans deux onglets (un lien de courriel ouvert à côté d'une page déjà
là), ou sur deux appareils, la même saisie s'écrasait donc en silence : une
lettre tapée dans l'onglet resté ouvert depuis le matin remplaçait une heure
de travail faite dans l'autre. L'audit l'a classé bloquant.

## Décision

**Chaque saisie a une version** : l'empreinte (md5) de ce qui est écrit dans
ses colonnes de la fiche. L'auto-évaluation ; l'évaluation et la partie
réservée, qui s'écrivent l'une après l'autre sur la même page ; les
commentaires du N+2 ; ceux de l'agent ; le brouillon des objectifs avec les
objectifs transmis ou importés. La page lit la version avec la fiche, et
chaque réponse d'enregistrement donne la suivante.

**Chaque enregistrement rappelle la version lue**, dans l'en-tête `If-Match`.
L'écriture se fait sous la condition que la saisie n'ait pas bougé ; sinon,
rien ne s'écrit et la fiche répond 412 « Cette fiche a été modifiée
ailleurs ». Un refus plus précis passe d'abord : une saisie transmise
entre-temps reste « déjà transmise ». Sans en-tête, l'écriture se fait comme
avant ; une version illisible est refusée (400).

**La page s'arrête et laisse choisir.** Plus aucun envoi ne part ; la barre
dit : « Cette fiche a été modifiée dans un autre onglet ou sur un autre
appareil : ce qui est écrit ici n’est plus enregistré. », avec deux gestes :
« Recharger la dernière version », ou « Garder ce qui est écrit ici », qui
envoie le texte de cet onglet sans condition, en connaissance de cause. La
copie gardée dans le navigateur reste jusque-là ; une transmission demandée
entre-temps reçoit le même refus.

Le départ de la page par un lien attend l'envoi en cours, pour rappeler la
bonne version.

## Conséquences

- Le texte d'un onglet en retard ne remplace plus jamais en silence celui de
  l'autre.
- Les transmissions envoient d'abord ce qui attend, sous la même condition ;
  seul l'instant entre ce dernier envoi et la transmission n'est pas couvert.
- L'évaluation du directeur, envoyée de façon anonyme avec l'auto-évaluation
  (ADR-0344), n'a pas de version : ses niveaux se choisissent et ne se tapent
  pas.
