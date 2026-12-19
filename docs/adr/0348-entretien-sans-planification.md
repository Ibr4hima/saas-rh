# ADR-0348 : L'entretien ne se fixe plus sur la plateforme

**Statut** : acceptée · 2026-12-15 · remplace les ADR [0301](0301-entretien-fixe-par-le-n1.md), [0302](0302-entretien-dans-le-calendrier-du-n1.md), [0305](0305-lieu-de-l-entretien-au-choix.md) et [0306](0306-ajouter-au-calendrier.md) ; révise l'[ADR-0310](0310-definir-comme-n1.md)

## Contexte

Depuis l'ADR-0301, le N+1 fixait l'entretien d'évaluation sur la
plateforme : le jour, l'heure, la durée, en présentiel ou en réunion Teams
(ADR-0305). L'agent et le N+1 recevaient un courriel avec « Ajouter au
calendrier » (ADR-0306) ; avec Microsoft 365, la réunion se créait dans le
calendrier du N+1 (ADR-0302). L'APIX y renonce : l'entretien se tient à la
convenance de l'agent et du N+1, sans passer par la plateforme.

## Décision

**Retirés.** La carte de l'entretien sur la page de l'agent chez le N+1, et
sous la période d'évaluation sur l'accueil de l'agent ; les routes `PUT` et
`DELETE /campagne/equipe/:employeeId/entretien` ; les courriels de
l'entretien fixé, déplacé ou annulé, et leur « Ajouter au calendrier » ; la
réunion dans le calendrier Microsoft 365 du N+1, et son rattrapage par la
veille ; les variables `CALENDRIERS`, `GRAPH_CALENDRIERS_CLIENT_ID` et
`GRAPH_CALENDRIERS_CLIENT_SECRET`. Le changement d'évaluateur et la remise
à zéro n'annulent plus d'entretien (ADR-0310, ADR-0271).

**Gardés.** La case « Je confirme avoir eu un entretien avec … » et la date
de l'entretien, que le N+1 donne avant de transmettre (ADR-0265) ; la date
ne reprend plus le jour d'un entretien fixé. L'application Microsoft 365
des courriels (`GRAPH_*`, Mail.Send) ne change pas.

## Conséquences

- La table `entretiens` (migrations 0155 à 0157) reste, sans usage : une
  prochaine migration la retirera (expand/contract, ADR-0010). Ses lignes
  ne se lisent plus.
- Un courriel d'entretien encore en file ne part pas : il s'annule au
  moment d'envoyer, comme tout courriel qui n'a plus lieu d'être.
- Une réunion déjà créée dans un calendrier Outlook y reste : la plateforme
  ne l'annule plus, le N+1 la retire au besoin. La permission
  Calendars.ReadWrite, si elle a été donnée à une application Microsoft 365,
  ne sert plus et peut se retirer dans Entra ID.
