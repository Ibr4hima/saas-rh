# ADR-0328 : L'évaluation des N+1 : sept compétences notées de A à D, des réponses comptées sans leur auteur

**Statut** : acceptée · 2026-12-13 · révise l'[ADR-0326](0326-evaluation-des-n1-anonyme.md)

## Contexte

L'APIX a donné les sept compétences sur lesquelles chaque agent évalue son
N+1 : « Leadership & vision », « Animation & mobilisation de l'équipe »,
« Délégation & responsabilisation », « Développement des collaborateurs »,
« Décision & arbitrage », « Gestion de la performance de l'équipe » et
« Communication & exemplarité ». Certains libellés étaient à reprendre, et
aucun ne disait ce que veut chaque note, de A à D, comme le fait la grille
des compétences de la fiche.

L'ADR-0326 a posé les règles de l'anonymat, et laissé ouverte la façon
d'écrire la participation et la réponse sans les relier.

## Décision

**Les libellés.** « et » remplace « & ». « Décision & arbitrage » devient
« Prise de décision et arbitrage ». « Développement des collaborateurs »
devient « Accompagnement et développement de l'équipe » : c'est ce que
l'agent voit de son N+1, et le libellé ne désigne plus les personnes au
masculin. Les autres gardent leurs mots.

**Les niveaux.** A Excellent, B Satisfaisant, C À améliorer, D Non
acceptable, comme dans la grille des compétences de la fiche. Chaque
compétence a une phrase par niveau, qui décrit le N+1 sans pronom : « Fixe
des orientations claires et les explique à l'équipe. » Elles vivent dans
`COMPETENCES_DU_N1`, dans les contrats.

**La page.** « Évaluer mon N+1 » présente le N+1, l'anonymat et la
fermeture, puis les sept compétences, toutes obligatoires. Rien ne
s'enregistre avant l'envoi, ni sur le serveur ni dans le navigateur : sept
choix se refont vite, et un brouillon resté sur un poste partagé se
lirait. « Envoyer mon évaluation » s'active une fois tout coché ; une
fenêtre fait confirmer l'envoi, qui ne se reprend pas. Envoyée,
l'évaluation laisse un merci, et la barre n'a plus « Évaluer mon N+1 ».
Pas de commentaire libre : un texte trahit son auteur bien plus vite
qu'une note.

**Des comptes, pas des réponses.** La migration 0162 n'ajoute aucune ligne
par réponse. `evaluation_des_n1_resultats` garde, pour chaque N+1 et
chaque année, combien de fois chaque niveau a été donné à chaque
compétence, et le nombre de réponses : une réponse s'y ajoute et se perd
dans le total. Ces comptes sont chiffrés par l'application (AES-256-GCM,
avec une clé dérivée pour cet usage), pour leur place (l'organisation,
l'année, le N+1), et complétés à une taille fixe. Qui lit la base n'y voit
ni les niveaux ni le nombre de réponses ; recopiés sur un autre N+1, ils
ne se déchiffrent plus.

**La participation.** `evaluation_des_n1_participations` empêche de
répondre deux fois. L'agent n'y figure que par une empreinte à clé de son
dossier, pour l'organisation et l'année, que seule l'application sait
recalculer. La ligne ne dit ni le N+1 évalué, ni la réponse, ni l'heure.

**Une seule transaction.** L'ADR-0326 prévoyait d'écrire la participation
et la réponse séparément, pour qu'elles ne partagent pas le même numéro de
transaction. Avec des comptes, il n'y a plus de réponse à relier : ce
numéro dirait au plus qu'une empreinte a répondu la dernière pour un N+1,
sans dire quoi. Les deux s'écrivent donc ensemble : une réponse compte une
fois ou pas du tout, et un second envoi se refuse.

**Ni journal, ni heure.** Aucune des deux tables n'a de déclencheur
`audit_row`, qui noterait l'auteur de chaque réponse avec ce qu'elle
change, ni de colonne d'heure. Répondre n'écrit rien au journal d'audit.

**Pour la synthèse, à venir.** Elle ne montrera que des résultats
d'ensemble, à partir de trois réponses par N+1, et seulement une fois
l'évaluation fermée : deux lectures pendant l'ouverture, l'une avant une
réponse et l'autre après, diraient ce que cette réponse contient.

## Conséquences

- `MonN1AEvaluer` porte `repondu`. `POST /campagne/mon-n1` reçoit
  l'évaluation : 409 hors de l'ouverture ou si l'agent a déjà répondu, 403
  sans N+1 à évaluer.
- `DATA_ENCRYPTION_KEY` protège aussi ces comptes : la perdre, c'est les
  perdre.
- Une réponse vaut pour l'année : un changement de N+1 après l'envoi
  n'ouvre pas une seconde évaluation.
- Reste hors de portée de l'application : qui détiendrait à la fois la
  base, ses journaux d'écriture et la clé de l'application pourrait
  comparer deux états successifs des comptes. L'accès à ces trois éléments
  doit rester restreint.
