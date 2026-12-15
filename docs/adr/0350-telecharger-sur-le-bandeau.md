# ADR-0350 : « Télécharger » sur le bandeau de l'auto-évaluation, à côté de « Modifier »

**Statut** : acceptée · 2026-12-15 · révise l'[ADR-0303](0303-telecharger-l-auto-evaluation.md), complète l'[ADR-0242](0242-bandeau-de-l-auto-evaluation.md)

## Contexte

Sur l'auto-évaluation transmise, « Télécharger » se tenait dans la barre du
haut, à gauche de la date (ADR-0303). Quand la barre manque de place, à
côté de « Suivi des évaluations » par exemple, le bouton descend sur sa
propre ligne, au-dessus du retour à l'accueil, loin de la fiche.

## Décision

« Télécharger » rejoint le bandeau bleu de « Mon auto-évaluation », à côté
de « Modifier », avec le même bouton blanc. Il ouvre toujours l'aperçu du
PDF, d'où le fichier s'enregistre (ADR-0303, ADR-0304). Sur un téléphone,
les deux boutons se partagent la largeur du bandeau. Sans « Modifier »,
quand le N+1 a commencé l'évaluation, « Télécharger » se tient seul.

## Conséquences

- Toutes les pages de la fiche ont leur « Télécharger » dans le bandeau :
  celles de l'agent, du N+1, du N+2 et de la DCH (ADR-0268, ADR-0279).
- La fenêtre de l'aperçu s'ouvre à la racine de la page : le bleu du
  bandeau ne la teinte pas et ne l'enferme pas.
