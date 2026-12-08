# ADR-0313 : Le dossier de l'agent montre ses fiches d'évaluation annuelle

**Statut** : acceptée · 2026-12-08 · révise l'[ADR-0151](0151-paraphes-et-notes-au-dossier.md)

## Contexte

Dans la plateforme complète, la carte « Évaluations annuelles » de la fiche
employé listait les grilles de l'ancien modèle d'évaluation, terminées et
transmises à la DCH (ADR-0151). L'évaluation annuelle se fait désormais sur
la fiche S1/EN05 de la campagne (ADR-0211), et l'ancien modèle ne compte
plus pour l'APIX. Une fiche transmise à la DCH n'apparaissait donc pas au
dossier : la carte affichait « Aucune grille transmise à la DCH ».

## Décision

**La carte « Évaluations annuelles » montre les fiches d'évaluation de la
campagne transmises à la DCH**, et seulement elles : une ligne par année,
la plus récente d'abord. Les grilles de l'ancien modèle n'y figurent plus.

Chaque ligne donne l'année, les deux notes de la synthèse générale du N+1
(compréhension et tenue du poste, en toutes lettres), le jour de la
transmission à la DCH, et le PDF de la fiche complète, partie réservée
comprise : il s'ouvre en aperçu dans la page, et se télécharge. Sans fiche
transmise : « Aucune évaluation transmise à la DCH ».

**Toutes les années restent** : la fiche de 2026 se relit en 2027 et
après, que la campagne soit finie ou non.

**Les règles du suivi des évaluations s'appliquent** : la carte s'affiche
à qui pilote (`pilotage`), et jamais sur sa propre fiche. L'API refuse
aussi la liste de sa propre fiche, sauf à la personne qui dirige la DCH
(ADR-0311).

Sur un téléphone, les marges des cellules se resserrent : l'année, les
deux notes et le bouton du PDF tiennent dans la largeur.

**L'API** :

- `GET /v1/campagne/dossiers/{agent}` : les fiches transmises à la DCH,
  toutes les années.
- `GET /v1/campagne/dch/{agent}` et `GET /v1/campagne/dch/{agent}/pdf`
  acceptent `?annee=2025`, pour une autre année que celle de la campagne.
  Le PDF accepte aussi `disposition=inline`, pour l'aperçu.

## Conséquences

- La DCH retrouve au dossier de chaque agent sa fiche de l'année, puis
  celles des années suivantes, sans passer par le suivi.
- Le PDF se compose à chaque ouverture, avec le poste et la direction du
  jour. Pour que la fiche d'une année reste exactement celle de cette
  année, il faudra figer ces données au moment de la transmission.
- Les autres écrans de la plateforme complète qui s'appuient encore sur
  l'ancien modèle (« Mon évaluation » de l'agent, les évaluations de
  l'équipe) passeront à la fiche ensuite. La route
  `GET /v1/evaluations/dossiers/{agent}` n'a plus d'écran.
