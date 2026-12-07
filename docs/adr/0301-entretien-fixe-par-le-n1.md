# ADR-0301 : Le N+1 fixe l'entretien d'évaluation, et l'invitation part aux deux calendriers

**Statut** : acceptée · 2026-12-07 · complète l'[ADR-0265](0265-entretien-confirme-et-date.md) et l'[ADR-0299](0299-courriels-d-etape-de-la-campagne.md)

## Contexte

L'entretien entre le N+1 et l'agent se fixait hors de la plateforme, par
téléphone ou par courriel, sans trace. La campagne n'en connaissait que la
date, saisie après coup par le N+1 au bout de l'évaluation (ADR-0265).
L'APIX veut que le N+1 le fixe sur la plateforme, que l'agent en soit
prévenu par courriel, et que l'entretien arrive dans les deux calendriers.

## Décision

**Sur la page de l'agent, le N+1 fixe l'entretien** : la date, l'heure (de
quart d'heure en quart d'heure, de 8 h à 16 h 45), la durée (30 min,
45 min, 1 h, 1 h 30 ou 2 h) et le lieu, puis le modifie ou l'annule.
Cela se fait dans les conditions de l'évaluation : l'auto-évaluation
transmise, pendant la période, tant que l'évaluation n'est pas transmise.
Le moment doit être à venir, et au plus tard le dernier jour de la période.

**L'agent le lit sur son accueil**, sous « Évaluation par le N+1 » : le
jour, l'heure et le lieu, jusqu'à la transmission de l'évaluation.

**À chaque changement, l'agent et le N+1 reçoivent un courriel avec
l'invitation pour leur calendrier** (iCalendar), qu'Outlook, Gmail ou un
téléphone ajoutent en un geste. L'invitation garde le même identifiant d'un
envoi à l'autre, avec un numéro qui croît : une modification déplace
l'entretien dans le calendrier, une annulation l'en retire. L'organisateur
de l'invitation est l'adresse qui envoie (rh@apix.sn), sans réponse
demandée. Le courriel de l'agent mène à son auto-évaluation, celui du N+1
à la fiche de l'agent.

**Pas de courriel en trop** : une invitation pas encore partie quand
l'entretien change ne part plus, la nouvelle la remplace ; une annulation
ne part qu'à qui avait reçu l'invitation ; le même entretien enregistré
deux fois ne fait rien partir.

**La date de l'entretien** que le N+1 confirme au bout de l'évaluation
(ADR-0265) reprend celle de l'entretien fixé, au moment où la case est
cochée, si elle tombe dans les bornes.

**Microsoft Teams** : le choix viendra avec le branchement des calendriers
Microsoft 365. D'ici là, l'entretien se tient en présentiel.

**La remise à zéro** d'une fiche (ADR-0270, ADR-0271) annule l'entretien,
sans courriel.

**L'API** : la migration 0155 crée `entretiens`, un par fiche ; les routes
`PUT` et `DELETE /v1/campagne/equipe/:employeeId/entretien` le fixent et
l'annulent. La vue du N+1 donne `entretien` et `teamsDisponible`,
l'accueil `monEntretien`.

## Conséquences

- Le N+1 reçoit un courriel pour son propre geste : c'est ce qui met
  l'entretien dans son calendrier.
- Une adresse professionnelle manquante prive la personne de l'invitation ;
  l'entretien se fixe quand même.
- L'heure se choisit à l'heure de Dakar ; chaque calendrier l'affiche à
  l'heure de son propriétaire.
