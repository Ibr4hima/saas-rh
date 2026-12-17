# ADR-0393 : Une campagne aux transitions sûres, au journal sobre et aux documents bornés

**Statut** : acceptée · 2026-12-17

## Contexte

L'audit de production a trouvé, dans la campagne d'évaluation :

- **Une course entre le N+1 et le N+2.** Le N+2 transmettait ses
  commentaires après avoir lu une partie réservée complète ; si le N+1 en
  vidait un champ au même moment, les deux écritures passaient. La fiche
  restait commentée, la partie réservée incomplète, et plus personne ne
  pouvait la transmettre à la DCH. Même chose pour la transmission à la DCH.
- **Un journal d'audit qui recopiait chaque brouillon.** La fiche
  s'enregistre à chaque pause de frappe ; chaque enregistrement laissait la
  fiche entière, avant et après, dans le journal : six cents copies pour une
  séance d'un N+1, en clair, dans un journal qui ne s'efface pas.
- **Sa propre fiche comparée par dossier.** Le suivi refuse à un membre de la
  DCH d'ouvrir sa propre fiche, partie réservée comprise ; la règle comparait
  les dossiers, et une personne réembauchée ouvrait celle de son ancien
  dossier.
- **Des documents sans limite.** Une fiche en PDF se dessine d'un seul
  tenant (160 ms en développement), sans rendre la main au serveur ; un
  compte qui en demandait des centaines à la suite le faisait attendre à
  tout le monde. Chaque PDF relisait aussi la quinzaine de fichiers de
  polices du disque.
- **Un classeur que Excel déclarait endommagé** : la cellule des
  bénéficiaires d'une formation demandée par toute une organisation dépassait
  32 767 caractères.

## Décision

**Les transitions verrouillent la fiche** avant de vérifier ce qu'elles
exigent : la transmission des commentaires du N+2 et la transmission à la
DCH lisent la ligne `FOR UPDATE`. Une écriture concurrente attend ; la
vérification voit la fiche telle qu'elle sera écrite.

**Le journal des brouillons** (migration 0169) : comme pour la fiche
d'objectifs (0066), qui écrit le brouillon d'une fiche y laisse au plus une
trace toutes les dix minutes. Un brouillon, ce sont l'auto-évaluation,
l'évaluation, la partie réservée, les commentaires du N+2 et de l'agent, le
brouillon des objectifs et leurs auteurs. Tout autre changement
(transmission, validation, envoi au N+2, envoi à la DCH, évaluateur,
objectifs, identité figée, remise à zéro) se trace toujours. Le déclencheur
tourne avec les droits de son propriétaire, comme les autres (0150).

**Sa propre fiche** se reconnaît à la personne, plus au dossier.

**Cent vingt documents par dix minutes et par compte** : les fiches en PDF,
leurs aperçus et le classeur de la synthèse ; au-delà, 429 et le délai.
Les polices se lisent une fois pour toutes.

**Une cellule du classeur** se coupe à 32 767 caractères, sans couper un
emoji en deux.

## Conséquences

- Le journal garde un état de chaque brouillon toutes les dix minutes, et
  chaque geste qui fait avancer la fiche ; entre deux traces, seuls les états
  de frappe intermédiaires manquent.
- Une écriture concurrente sur la même fiche attend la fin de la
  transmission, quelques millisecondes.
- Un compte qui télécharge plus de cent vingt documents en dix minutes
  attend : bien au-delà d'un usage réel, même pour la DCH.
