# ADR-0344 : L'évaluation des capacités managériales du Directeur, dans l'auto-évaluation

**Statut** : acceptée · 2026-12-15 · remplace l'évaluation des N+1 des ADR [0326](0326-evaluation-des-n1-anonyme.md) à [0331](0331-merci-de-l-evaluation-du-n1.md) ; révise les ADR [0332](0332-synthese-des-evaluations.md), [0333](0333-simuler-une-campagne.md), [0334](0334-synthese-en-cinq-onglets.md) et [0343](0343-remise-a-zero-de-l-evaluation-des-n1.md)

## Contexte

L'évaluation des N+1 avait sa période, que la personne qui dirige la DCH
ouvrait et fermait, sa page « Évaluer mon N+1 » et son bouton dans la
barre. Chaque agent y évaluait son N+1 direct, puis la page ne laissait
qu'un merci.

L'APIX change d'approche. L'évaluation n'est plus une fonctionnalité à
paramétrer : elle se fait dans l'auto-évaluation. Chaque agent n'évalue
plus son N+1 direct, mais la personne qui dirige sa direction, même quand
cette personne est son N+3. Qui dirige une direction évalue le DG, comme le DGA. La
partie reste dans l'espace de l'agent, qui la relit avec son
auto-évaluation ; elle ne part pas au N+1. La DCH en lit les moyennes,
compétence par compétence, pour chaque personne évaluée.

## Décision

**La dernière partie de l'auto-évaluation.** Après « Préoccupations et
souhaits », une section : « Évaluation des capacités managériales du
Directeur · Prénom Nom », ou « de la Directrice », selon le sexe inscrit au
dossier. Sans sexe renseigné, le titre dit « Évaluation des capacités
managériales · Prénom Nom ». Dessous, le cadenas et la phrase « Cette partie
est totalement anonyme et sera transmise uniquement à la DCH sans lien avec
votre identité. », comme l'encadré de l'ADR-0330. Puis l'échelle et les
sept compétences de l'ADR-0330, mot pour mot, notées de 4 à 1 comme la
grille des compétences juste au-dessus. Les sept sont obligatoires : la
transmission les attend, et l'avancement les compte.

**Qui évalue qui.** La direction de l'agent est la plus proche direction
au-dessus de l'unité de son affectation (`chaine.ts`). L'agent évalue la
personne qui la dirige, en activité. Qui dirige une direction évalue le DG,
comme le DGA, désigné au sommet (ADR-0126). À la Direction générale, au
sommet, l'agent évalue aussi le DG, qui la dirige. Le DG, hors de la
campagne, n'évalue personne. Dans une direction sans personne à sa tête,
la section ne s'affiche pas. La recherche tient dans `directeur.ts`, pour
l'auto-évaluation comme pour la simulation.

**Le brouillon, puis l'envoi.** Chaque choix s'enregistre aussitôt sur le
serveur, à part de la fiche : `PUT /campagne/auto-evaluation/directeur`. La
transmission porte les niveaux dans la même requête ; le serveur les ajoute
aux comptes de la personne évaluée dans la transaction de la transmission :
l'une ne part pas sans l'autre. Une évaluation par agent et par année :
après une reprise (ADR-0296), elle se relit et ne se refait pas.

**Ni au N+1, ni dans la fiche.** La partie n'entre pas dans l'auto-évaluation
que lit le N+1, ni dans le PDF de la fiche. Sous l'aperçu de « Valider », une
ligne le rappelle, et la fenêtre de la transmission le dit. Envoyée, elle se
relit dans « Mon auto-évaluation », sans plus changer.

**Ce que la base garde.** Migration 0163 :

- `evaluation_des_directeurs_resultats` : les comptes de chaque personne
  évaluée, chiffrés et de taille fixe, comme ceux de l'ADR-0328. C'est tout
  ce que lit la DCH ;
- `evaluation_des_directeurs_reponses` : la réponse de chaque agent, le
  brouillon puis la réponse envoyée, rangée sous une empreinte à clé de
  l'agent, chiffrée pour sa ligne, avec la personne évaluée. Elle ne sert
  qu'à la relecture par l'agent.

Ni journal d'audit, ni heure sur ces deux tables.

**La synthèse.** L'onglet « N+1 » devient « Évaluation des Directeurs » :
une carte par personne évaluée, avec sa direction, le nombre de réponses, la
moyenne de chacune des sept compétences, sur 4, dans l'ordre de
l'évaluation, et leur moyenne à toutes. Le filtre des directions s'y
applique, celui du personnel non : les réponses sont anonymes. Rien ne s'y
lit avant la fin de l'auto-évaluation : pendant, deux lectures, l'une avant
une transmission et l'autre après, diraient ce que contient la réponse de
l'agent. L'onglet donne la date à partir de laquelle les résultats se lisent.

**Retirés.** La période de l'évaluation des N+1, son bouton et sa fenêtre
sur le suivi, la page « Évaluer mon N+1 », son bouton dans la barre et sur
l'accueil de la plateforme, et les routes `POST /campagne/mon-n1`,
`PUT /campagne/dch/evaluation-des-n1` et
`POST /campagne/dch/evaluation-des-n1/fermeture`.

## Conséquences

- Les tables de l'évaluation des N+1 (migrations 0161 et 0162) restent,
  sans usage ; une prochaine migration les retirera (expand/contract,
  ADR-0010). Leurs réponses ne se lisent plus.
- Relire sa réponse a un prix : qui détiendrait à la fois la base et la clé
  de chiffrement de l'application pourrait relier un agent à sa réponse, en
  recalculant son empreinte. Avec les comptes seuls (ADR-0328), il
  fallait en plus les journaux d'écriture. L'accès à la base et à la clé doit
  rester restreint. Ni la DCH, ni le N+1, ni l'administration ne la lisent
  dans l'application.
- Une réponse vaut pour l'année : une autre personne à la tête de la
  direction n'ouvre pas une seconde évaluation, et la partie se relit avec
  la personne évaluée ce jour-là. Un brouillon commencé pour une personne
  partie entre-temps ne se reprend pas.
- Une auto-évaluation transmise avant ce changement n'a pas cette partie :
  reprise, elle la demande avant de partir à nouveau.
- `pnpm campagne:simuler` envoie, avec chaque auto-évaluation simulée,
  l'évaluation de la personne qui dirige la direction, et dit quand la
  synthèse la montrera. `pnpm campagne:reinitialiser --confirmer` efface les
  réponses de l'année, brouillons compris ; avec `--agent`, rien ne bouge :
  envoyée, la réponse compte déjà dans les résultats.
- Les sept phrases restent celles de l'évaluation des N+1 : elles disent ce
  que l'agent vit avec la personne évaluée, à la première personne.
