# ADR-0336 : Le poids des compétences en pour cent : 60 % au lieu du coefficient 6

**Statut** : acceptée · 2026-12-14 · complète l'ADR [0322](0322-notes-des-competences-sur-100.md)

## Contexte

Le relevé des notes des compétences (ADR-0322) affichait le coefficient de
chaque compétence, de 2 à 6, à l'écran comme dans le PDF. La personne qui
dirige la DCH préfère y lire un poids en pour cent.

## Décision

- La colonne « Coefficient » devient « Poids », dans le relevé de la fiche
  à l'écran et dans le PDF : fiche complète, partie de l'agent, fiche
  vierge.
- Le poids d'une compétence est son coefficient multiplié par dix, en pour
  cent : 2 devient 20 %, 6 devient 60 % (`poidsDeLaCompetence`).
- Le calcul ne change pas : la note sur 100 d'un groupe reste la moyenne
  des points pondérée par les coefficients. Multiplier tous les
  coefficients par dix ne change aucune moyenne.

## Conséquences

- Les poids se lisent l'un par rapport à l'autre : ceux des dix
  compétences font 400 % ensemble, ceux des cinq capacités managériales
  200 %. Ce ne sont pas des parts de la note.
- Les coefficients restent dans les données : aucune fiche ni aucune note
  enregistrée ne change.
