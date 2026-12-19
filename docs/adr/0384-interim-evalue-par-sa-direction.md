# ADR-0384 : L'intérim d'une direction, évalué par les agents de cette direction

**Statut** : acceptée · 2026-12-16 · révise l'[ADR-0344](0344-evaluation-du-directeur.md) et complète l'[ADR-0362](0362-interim.md)

## Contexte

Dans son auto-évaluation, l'agent évalue la personne qui dirige sa
direction sur les cinq capacités managériales (ADR-0344, ADR-0346).
L'évaluation visait uniquement la personne responsable en titre de la
direction. Or une direction sans responsable peut être couverte par
intérim (ADR-0362) : la personne qui l'assure a son poste ailleurs, et la
direction reste sans responsable en titre. Les agents de cette direction
n'avaient donc personne à évaluer.
L'APIX veut que la personne qui assure l'intérim soit évaluée sur son
management par les agents de la direction couverte.

## Décision

- **La personne évaluée** : dans une direction sans responsable en titre,
  l'agent évalue la personne qui en assure l'intérim. Le reste ne change
  pas : la direction est la plus proche au-dessus de l'unité de l'agent,
  et la personne évaluée est en activité et participe à l'évaluation de
  l'année (ADR-0365).
- **Qui assure l'intérim de sa propre direction** évalue le DG, comme une
  personne responsable en titre. Avec un poste dans une autre direction,
  cette personne évalue la personne qui dirige sa direction d'affectation.
- **Dans la synthèse**, l'onglet « Évaluation des Directeurs » range la
  personne sous la direction couverte, avec la mention « par intérim » :
  « DSI par intérim · 5 réponses ». Une personne qui dirige une direction
  en titre et en couvre une autre par intérim reçoit les réponses des
  deux ; la carte nomme la direction dirigée en titre.

## Conséquences

- Pas de migration : l'intérim est déjà en base (ADR-0362). Le contrat
  de la synthèse gagne `interim` pour chaque personne évaluée.
- Une évaluation déjà envoyée ne change pas : elle reste à la personne
  évaluée ce jour-là.
- Les droits ne changent pas : la synthèse reste réservée à la personne
  qui dirige la DCH en titre, comme le veut l'ADR-0362 pour les droits de
  la tête d'une unité.
