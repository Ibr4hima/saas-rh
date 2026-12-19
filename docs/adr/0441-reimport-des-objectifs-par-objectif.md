# ADR-0441 : Un nouvel import des objectifs compare objectif par objectif et rouvre la fiche

**Statut** : acceptée · 2026-12-19 · révise l'[ADR-0389](0389-import-des-objectifs.md)

## Contexte

L'import des objectifs (ADR-0389) remplace les objectifs de la fiche par
ceux du classeur. Seul un intitulé identique garde ses notes : corrigé
d'une lettre, il les perd. Une fiche dont l'évaluation est transmise à
l'agent, validée ou à la DCH est refusée.

En pleine campagne, la DCH corrige des objectifs, puis importe de nouveau
tout le classeur. Elle demande que rien ne change pour l'agent dont les
objectifs ne changent pas. Quand des objectifs changent, la fiche revient
à l'agent, même déjà à la DCH, et refait le même parcours : tout ce que
l'agent, le N+1 et le N+2 ont écrit hors des objectifs reste, et seuls
les nouveaux objectifs sont à renseigner.

## Décision

**L'import compare chaque fiche objectif par objectif.** Deux intitulés
sont le même quand ils ne diffèrent que par les accents, la casse, les
blancs ou la forme de l'apostrophe. Pour chaque objectif de la ligne :

- un intitulé que la fiche porte déjà, à n'importe quel rang, reste le
  même objectif : les notes et les appréciations de l'agent et du N+1 le
  suivent ;
- un intitulé très proche d'un ancien est une simple correction, qui
  garde aussi les notes : une faute de frappe, un mot de plus ou de moins
  sur un long intitulé. Comparés sans accents, casse ni ponctuation, les
  deux intitulés diffèrent d'au plus un caractère sur dix
  (`SEUIL_DE_CORRECTION`, 0,9) ; chaque intitulé corrige au plus un
  ancien, dans l'ordre de la ligne ;
- un nouvel intitulé est un nouvel objectif, à noter ;
- un objectif de la fiche que rien ne continue est retiré, avec ses notes.

Sans objectif ajouté, retiré ni corrigé, même dans un autre ordre, la
ligne est « Déjà à jour » et la fiche ne change pas, où qu'elle en soit.
Une ligne sans objectif laisse la fiche telle quelle (« Sans objectif »).
Un classeur partiel ne touche que les agents qu'il porte. Des objectifs
intervertis entre deux agents touchent les deux fiches : pour l'une comme
pour l'autre, les intitulés sont nouveaux.

**Une correction se décide dans l'aperçu.** L'aperçu montre l'intitulé
avant et après, avec une case « Simple correction, garder les notes »,
cochée d'avance. Décochée, l'ancien objectif part avec ses notes et le
nouveau est à noter ; l'aperçu se refait aussitôt, et l'import suit ce
qui est affiché. La route reçoit les corrections décochées en
`?separes=12-2,15-1` : la ligne du classeur, puis le rang de l'objectif
dans la ligne.

**Ce que l'import fait de la fiche dépend de l'endroit où elle en est.**
Chaque ligne à importer reçoit une suite :

- « Objectifs posés » (`pose`) : rien n'est commencé, les objectifs se
  posent, comme avant ;
- « Auto-évaluation en cours » (`brouillon`) : les nouveaux objectifs
  s'ajoutent au brouillon, à noter avant la transmission ;
- « Auto-évaluation rendue » (`auto_rendue`) : l'auto-évaluation est
  transmise et le N+1 n'a rien écrit. Elle revient à l'agent comme
  brouillon et quitte la page du N+1, toutes ses réponses gardées. Tant
  que la période d'auto-évaluation est ouverte, tout se reprend, comme
  après « Reprendre » (ADR-0296) ; ensuite, seuls les nouveaux objectifs
  s'écrivent. L'agent la transmet de nouveau ;
- « Fiche rouverte » (`fiche_rouverte`) : le N+1 a commencé, ou la fiche
  est allée plus loin, jusqu'à la DCH. Elle revient à l'agent, puis refait
  le même parcours, où chaque personne ne renseigne que les nouveaux
  objectifs : l'agent les note et transmet de nouveau son
  auto-évaluation ; le N+1 les note et transmet de nouveau la fiche pour
  signature ; l'agent la relit et la valide ; le N+2, quand la fiche lui
  revient, la relit et la transmet ; la fiche revient à la DCH ;
- « Reste en place » (`en_place`) : rien d'ajouté, seulement des
  corrections ou des retraits. La fiche reste où elle en est, sans les
  notes des objectifs retirés, et ses moyennes suivent les objectifs du
  classeur. Personne n'a rien à refaire.

**Rendue à l'agent, la fiche perd ses transmissions et ses validations,
jamais ce qui est écrit** : l'auto-évaluation, l'évaluation du N+1 et la
partie réservée, les commentaires de l'agent et ceux du N+2, l'entretien,
qui reste confirmé. Le choix du N+1 d'envoyer la fiche au N+2 se garde,
coché d'avance à la nouvelle transmission ; une fiche reprise au N+2
(ADR-0278) ne lui retourne pas. L'évaluation du directeur, envoyée à la
fin de l'auto-évaluation (ADR-0344), ne se refait pas : envoyée, elle se
relit ; sinon, elle ne se demande plus.

**Plus de refus selon l'avancement.** « Refusée » ne vient plus que des
propres objectifs du compte qui importe (ADR-0398), et d'une fiche qui a
changé entre sa lecture et l'import : elle garde ses objectifs.

**L'aperçu dit, pour chaque personne, ce qui se passe** : l'état de la
ligne, sa suite quand la fiche revient à l'agent, et les changements
(« Nouvel objectif, à noter », « Retiré, avec ses notes », les intitulés
proches). Quand des fiches reviennent à leur agent, l'import demande une
confirmation, qui les liste : « 2 fiches reviennent à leur agent ».

**L'auto-évaluation rendue se complète jusqu'à la fin de la campagne**,
même après la fin de sa période. Une fois la campagne terminée, l'import
est refusé, comme avant (ADR-0273).

## Conséquences

- La migration 0173 ajoute à `fiches_entretien` trois colonnes :
  `objectifs_corriges_le`, le moment de la dernière correction ;
  `objectifs_a_noter`, les objectifs que l'agent doit noter, vidée quand
  l'agent transmet de nouveau ; `avant_la_correction`, les jours du
  parcours que la fiche a quitté, le plus ancien de chaque étape quand
  plusieurs corrections se suivent. La remise à zéro de la campagne les
  vide (ADR-0270).
- L'agent l'apprend aussitôt, par la cloche et par courriel : « Vos
  objectifs de l'année ont été corrigés ». Le N+1, puis le N+2 et la DCH
  sont prévenus à leur tour, par les annonces de chaque étape ; celles
  qui attendaient encore quittent les cloches. Revenue à la DCH, la fiche
  le dit : « … transmise de nouveau à la DCH, objectifs corrigés ». Des
  objectifs retirés ou corrigés seulement ne préviennent personne.
- L'accueil de l'agent dit « Compléter mon auto-évaluation », et son
  statut « À compléter ». Sur l'auto-évaluation, un encart dit le jour de
  la correction et la date limite, et chaque nouvel objectif porte la
  marque « Nouvel objectif ». Les pages du N+1, de l'agent qui valide et
  du N+2 portent un encart qui dit la correction ; côté N+1, la liste de
  ce qui manque mène aux nouveaux objectifs, sans autre marque.
- Jusqu'à son retour à la DCH, la fiche quitte la synthèse et son
  classement, qui ne comptent que les fiches transmises à la DCH.
- Le PDF suit la fiche, puisqu'il se tire à chaque téléchargement : un
  PDF téléchargé avant la correction est périmé.
- Le suivi de la DCH marque la fiche « Objectifs corrigés ». Son
  historique garde les jours du premier passage, par exemple « Transmise
  au N+1 avant la correction », puis le jour de la correction.
- La correction change la version des saisies de la fiche : une page
  restée ouverte pendant l'import ne réécrit pas la fiche, elle demande de
  la recharger (ADR-0395).
- La première transmission de l'auto-évaluation reste (ADR-0296) ;
  l'identité de l'agent se fige de nouveau à l'arrivée à la DCH
  (ADR-0314).
