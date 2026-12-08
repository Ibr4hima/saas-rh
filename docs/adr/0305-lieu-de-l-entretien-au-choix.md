# ADR-0305 : Le lieu de l'entretien : présentiel ou réunion Teams, au choix, sans rien à saisir

**Statut** : acceptée · 2026-12-07 · révise l'[ADR-0301](0301-entretien-fixe-par-le-n1.md) et l'[ADR-0302](0302-entretien-dans-le-calendrier-du-n1.md)

## Contexte

L'APIX voulait que le N+1 choisisse entre Teams et le présentiel. La
fenêtre « Fixer l'entretien » demandait pourtant un lieu à saisir
(ADR-0301), et ne proposait Teams qu'avec les calendriers Microsoft 365
branchés (ADR-0302) : sans eux, le N+1 ne voyait qu'un champ « Lieu » à
remplir.

## Décision

**« Lieu » est un choix : « Présentiel » ou « Réunion Teams »**, toujours
proposé, que les calendriers Microsoft 365 soient branchés ou non. Rien
n'est coché d'avance : « Fixer l'entretien » attend le choix, comme la
date et l'heure. Il n'y a plus de lieu à saisir.

**La carte de l'entretien, l'accueil de l'agent et les courriels** disent
« En présentiel » ou « Sur Microsoft Teams ». Un entretien fixé avant
garde le lieu saisi.

**En réunion Teams, sans Microsoft 365 branché**, l'invitation part par
courriel comme pour le présentiel (ADR-0301), avec « Microsoft Teams »
pour lieu, sans lien : le lien se crée une fois les calendriers branchés
(ADR-0302).

**L'API** : l'entretien fixé ne porte plus de lieu, et un lieu envoyé est
ignoré ; Teams n'est plus refusé sans calendriers ; la migration 0157
retire l'obligation d'un lieu en présentiel. La vue du N+1 ne donne plus
`teamsDisponible`.

## Conséquences

- Tant que Microsoft 365 n'est pas branché, une réunion Teams n'a pas de
  lien sur la plateforme : le N+1 la crée dans Teams ou Outlook et envoie
  le lien à l'agent.
- L'invitation d'un entretien en présentiel ne précise pas de salle.
