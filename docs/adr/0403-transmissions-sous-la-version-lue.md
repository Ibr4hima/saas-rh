# ADR-0403 : Les transmissions partent sous la version lue, et le brouillon des Directeurs a la sienne

**Statut** : acceptée · 2026-12-17

## Contexte

Chaque enregistrement d'une saisie rappelle la version que la page a lue
(ADR-0395) : un onglet en retard n'écrase plus en silence celui qui a écrit
après lui. Deux trous restaient ouverts.

- **Les transmissions** : elles envoyaient d'abord ce qui attendait, sous la
  condition, puis partaient sans elle. Un onglet resté ouvert, sans rien à
  enregistrer, transmettait donc son texte à lui, plus ancien, par-dessus
  celui d'un autre onglet ; la transmission à la DCH, sans texte, envoyait
  une partie réservée que la page n'affichait pas.
- **L'évaluation de la personne qui dirige la direction** (ADR-0344) : son
  brouillon, des niveaux choisis au fil des clics, n'avait pas de version.
  Le choix d'un onglet en retard effaçait ceux de l'autre.

## Décision

- **Chaque transmission rappelle la version** (`If-Match`) : l'auto-évaluation,
  l'évaluation du N+1, la validation de l'agent, les commentaires du N+2, les
  objectifs, et la fiche envoyée à la DCH (la version de l'évaluation et de
  la partie réservée). La condition se vérifie dans la même écriture que la
  transmission, sous le verrou de la ligne : la saisie a changé ailleurs, la
  fiche refuse (412, `campagne.saisie_modifiee_ailleurs`) et rien ne part.
- Côté page, `sousSaVersion` enregistre d'abord ce qui attend, puis transmet
  avec la version que le serveur vient de rendre. Un refus met la saisie en
  conflit, comme un enregistrement refusé : « Recharger la dernière
  version », ou « Garder ce qui est écrit ici », puis transmettre à nouveau.
- **Le brouillon des Directeurs a sa version** : l'empreinte de son chiffré,
  qui change à chaque écriture et ne dit rien des niveaux. Chaque choix la
  rappelle ; la transmission de l'auto-évaluation aussi, dans son corps. Changé
  ailleurs, le brouillon refuse avec son propre code
  (`campagne.brouillon_modifie_ailleurs`) : la transmission ne part pas,
  l'auto-évaluation non plus, et la carte de la partie propose « Recharger la
  dernière version » ou « Garder mes choix ».
- Sans version, une écriture se fait comme avant : rien ne change pour un
  client qui ne l'envoie pas.

## Conséquences

- Ce qu'une personne transmet est ce que sa page affiche, ou rien.
- Le refus coûte un rechargement, ou un geste « Garder », à la personne qui
  écrivait dans deux onglets à la fois ; l'autre texte n'est jamais perdu à
  son insu.
