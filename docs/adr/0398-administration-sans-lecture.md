# ADR-0398 : Le compte d'administration règle la campagne sans en lire le contenu

**Statut** : acceptée · 2026-12-17

## Contexte

Le rôle d'administrateur donne de lui-même le « Tableau de bord »
(`pilotage`). Dans la campagne, cette habilitation ouvrait tout :
le suivi de la DCH, chaque fiche transmise, partie réservée comprise, ses
PDF, les évaluations au dossier de l'agent sur la plateforme complète
(ADR-0313). Le mot de passe d'un compte d'administration volé donnait donc
toutes les évaluations de l'organisation.

Un compte d'administration relié à un dossier d'agent pouvait aussi régler
sa propre évaluation : remettre sa fiche à zéro, se retirer de
l'évaluation, choisir qui l'évalue, importer ses propres objectifs. Il
pouvait même se désigner évaluateur d'un agent, et lire sa fiche comme son
N+1.

L'audit de production a posé la question ; la réponse retenue : « Réglages
techniques seuls ».

## Décision

**Les évaluations annuelles se lisent avec le « Tableau de bord » tenu de
la DCH** : la personne qui la dirige, ou à qui elle le confie. Le suivi, les
fiches, leurs PDF, les évaluations au dossier, la synthèse et son classeur
demandent ce pilotage-là ; le rôle d'administrateur ne le donne pas pour
elles. La session porte `pilotageDeLaDCH`, calculé à chaque requête avec
les autres habilitations ; `litLesEvaluations` (contrats) en décide, côté
API comme côté site.

**Le compte d'administration garde les réglages** : les dates, qui évalue
qui, la participation, les imports, les remises à zéro, l'avancement de
chaque fiche, et sur la plateforme complète le tableau de bord, dont les
indicateurs ne lisent aucune fiche. Un administrateur qui dirige la DCH, ou
à qui elle confie le tableau de bord, lit les évaluations à ce titre-là.

**Sa propre évaluation ne se règle pas depuis son compte.** Relié à un
dossier d'agent (l'ancien d'une personne réembauchée compris), il ne remet
pas sa fiche à zéro, ne change ni sa participation ni son évaluateur, et
ne se désigne évaluateur de personne : 403 `campagne.administration_de_soi`.
À l'import des objectifs, sa ligne est refusée, les autres passent. Un
autre compte d'administration le fait.

Côté site, le bouton « Suivi des évaluations », les pages du suivi et la
carte « Évaluations annuelles » de la fiche employé suivent la même règle.

## Conséquences

- Un compte d'administration volé n'ouvre plus aucune évaluation.
- La DCH lit comme avant : sa direction, et les membres à qui elle confie
  le tableau de bord.
- L'accueil de la campagne ne donne plus au compte d'administration le
  suivi en bref ; sa page d'administration montre l'avancement de chaque
  fiche.
- Reste ouvert : un compte d'administration relié à un dossier d'agent
  garde l'import du personnel, qui peut placer ce dossier à la tête d'une
  unité, donc en N+1 de ses agents. La parade : des comptes
  d'administration sans dossier d'agent, comme le prévoit le modèle
  (compte technique, hors organigramme).
