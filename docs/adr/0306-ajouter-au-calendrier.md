# ADR-0306 : Les courriels de l'entretien : « Ajouter au calendrier » vers Outlook, sans pièce jointe

**Statut** : acceptée · 2026-12-07 · révise l'[ADR-0301](0301-entretien-fixe-par-le-n1.md)

## Contexte

Depuis l'ADR-0301, le courriel d'un entretien fixé ou déplacé porte une
invitation en pièce jointe, une phrase pour l'expliquer, un bouton vers la
plateforme (« Relire mon auto-évaluation » pour l'agent, « Voir la fiche »
pour le N+1) et, dessous, « Le bouton ne fonctionne pas ? Copiez ce lien. ».
L'APIX veut un seul geste : un bouton qui ajoute l'entretien au calendrier
Outlook. Le refus d'un moment passé se lisait, lui, en deux morceaux :
« Ce moment est passé : Choisissez un jour et une heure à venir. »

## Décision

**Fixé ou déplacé, le courriel porte « Ajouter au calendrier »** à la place
du bouton vers la plateforme. Le bouton ouvre le calendrier Outlook de
Microsoft 365 sur un rendez-vous prérempli : le titre (« Entretien
d'évaluation 2026 avec » le N+1 pour l'agent, « Entretien d'évaluation 2026
de » l'agent pour le N+1), le jour et l'heure, « Microsoft Teams » pour lieu
en réunion Teams, et le lien de la fiche dans la description.
« Enregistrer » l'ajoute au calendrier.

**Plus de pièce jointe**, ni de phrase pour l'expliquer : le bouton est le
seul moyen, et l'entretien n'arrive pas deux fois dans le calendrier.

**Plus de « Le bouton ne fonctionne pas ? Copiez ce lien. »** dans ces
courriels : ce lien ne mène qu'à Outlook, et le jour et l'heure sont écrits
dans le courriel. Les autres courriels gardent cette ligne.

**Déplacé**, le courriel ajoute : « Si l'entretien est déjà dans votre
calendrier, retirez l'ancien rendez-vous. » **Annulé**, il garde son bouton
vers la plateforme et dit : « Si l'entretien est dans votre calendrier,
retirez-le. »

**Le refus d'un moment passé** tient en une phrase : « Choisissez un jour
et une heure à venir. » Celui d'un jour après la fin de la période aussi :
« L'entretien a lieu au plus tard le 30 décembre 2026. »

## Conséquences

- Outlook demande « Enregistrer » : un lien ne peut pas écrire seul dans un
  calendrier. Sans aucun geste, il faut les calendriers Microsoft 365
  branchés (ADR-0302) : l'entretien va alors dans les deux calendriers, et
  ces courriels ne partent plus.
- Le lien suit le format d'Outlook sur le web de Microsoft 365, que
  Microsoft ne documente pas officiellement. Il demande d'être connecté à
  Microsoft 365 dans le navigateur ; sur téléphone, il peut ouvrir la
  version web plutôt que l'application.
- Un entretien déplacé ou annulé ne se met plus à jour seul dans le
  calendrier : la personne retire l'ancien rendez-vous.
- Le code de l'invitation iCalendar de l'ADR-0301 est retiré.
