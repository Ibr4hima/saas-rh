# ADR-0365 : Qui évalue qui, liste cochable : décochée, la personne n'est pas évaluée cette année

**Statut** : acceptée · 2026-12-16 · complète l'[ADR-0222](0222-administration-de-la-campagne.md) et révise l'[ADR-0246](0246-code-au-dossier-en-campagne.md)

## Contexte

Certaines personnes sont toujours à l'APIX sans avoir travaillé toute
l'année : une disponibilité, un arrêt maladie. On ne les évalue pas.
Jusqu'ici, « Qui évalue qui » listait tout le personnel en activité, hors
stage et hors DG, sans moyen d'y retirer une personne pour l'année, et le
compte de chaque agent s'ouvrait pendant la campagne.

## Décision

- **Une case par agent, cochée d'office.** « Qui évalue qui » devient une
  liste cochable : la colonne « À évaluer » est cochée pour tout le monde.
  La base ne garde que les exceptions, année par année (table
  `agents_non_evalues`, migration 0168) ; le journal d'audit dit qui a
  décoché qui, et quand. L'import du personnel ne touche pas aux cases.
- **Décochée, la personne sort de l'évaluation de l'année.** Pas
  d'auto-évaluation, et personne pour l'évaluer : la personne quitte « Mon
  équipe » de son évaluateur, le suivi de la DCH, ses nombres et le
  récapitulatif quotidien, et aucun courriel d'étape ne la concerne.
- **Une personne décochée n'évalue personne cette année.** Les agents
  qu'évalue cette personne s'affichent « À remplacer » et comptent parmi
  les « Sans évaluateur » : l'administration désigne quelqu'un d'autre
  depuis leur ligne, et ne peut pas choisir une personne décochée. Comme
  N+2, la personne décochée ne reçoit aucune fiche : le N+1 transmet sans
  N+2. Les agents de sa direction ne l'évaluent pas dans leur
  auto-évaluation (ADR-0344), et la synthèse ne montre pas les réponses
  déjà reçues.
- **Son compte reste fermé pendant la campagne.** À la première
  connexion, aucun code ne part : l'écran répond comme pour un nom ou une
  adresse inconnus, et le journal du serveur dit pourquoi. Décochée après
  l'envoi du code, la personne s'arrête au code, et aucun compte ne
  s'ouvre. Le mot de passe répond « Vous ne participez pas à l'évaluation
  de cette année » ; une clé d'accès, « Accès fermé » ; le lien « mot de
  passe oublié » ne part pas ; une session déjà ouverte se ferme à la
  requête suivante. Un compte d'administration s'ouvre toujours : la
  campagne s'administre avec ce compte. La plateforme complète, hors
  campagne, ne change pas.
- **Rien ne s'efface.** La fiche d'une personne décochée reste telle
  quelle ; recocher la case rend la personne à l'évaluation, sa fiche là
  où elle en était.
- **Une fiche transmise à la DCH ne se décoche pas** : sa case reste
  cochée, grisée.
- **L'écran.** Décocher ouvre une fenêtre qui dit ce que cela change, et
  nomme les agents que la personne évalue. Recocher se fait d'un clic. La
  ligne décochée passe en gris, « Hors évaluation » à la place de
  l'évaluateur, sans boutons. Le filtre « Hors évaluation » liste les
  personnes décochées ; le bandeau compte les « Agents à évaluer », cochés,
  et les « Hors évaluation ».
- **L'API** : `PUT /v1/campagne/administration/agents/{agent}/participation`
  avec `{ "evalue": false }` décoche, `true` recoche, réservé à
  l'administration ; 409 `campagne.fiche_transmise` pour une fiche
  transmise, 404 hors de la campagne (le DG, un stage). Chaque agent de la
  liste porte `evalue` et `evaluateurDecoche`. Le choix d'une personne
  décochée comme évaluateur est refusé (422
  `campagne.evaluateur_non_evalue`), comme la connexion par mot de passe
  (403 `auth.hors_de_l_evaluation`).

## Conséquences

- La case vaut pour l'année de la campagne : l'année suivante, tout le
  monde repart coché.
- Le compte reste fermé tant que la campagne de l'année est en cours,
  fixation des objectifs de l'année suivante comprise : le N+1 fixe les
  objectifs de la personne, qui les lira l'année d'après.
- La personne qui dirige la DCH, décochée, n'ouvre plus le suivi pendant
  la campagne ; l'administration le garde.
- Une seule définition dit qui la campagne évalue (`evaluable`, sur
  l'année) : les équipes, le suivi, les courriels, le récapitulatif, la
  simulation de la campagne et l'évaluation de la tête de la direction la
  partagent. La liste de « Qui évalue qui » et la fixation des objectifs
  gardent tout le personnel de la campagne, décoché compris.
