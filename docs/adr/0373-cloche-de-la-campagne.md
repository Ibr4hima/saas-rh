# ADR-0373 : La cloche de la campagne : les courriels d'étape, et chaque fiche transmise à la DCH

**Statut** : acceptée · 2026-12-16 · complète l'ADR [0299](0299-courriels-d-etape-de-la-campagne.md) ; révise l'ADR [0290](0290-api-fermee-hors-campagne.md) ; remplace les ADR [0300](0300-recapitulatif-quotidien-de-la-dch.md) et [0308](0308-recapitulatif-sans-campagne.md)

## Contexte

À chaque étape de la campagne, la personne qui doit agir ensuite l'apprend
par courriel (ADR-0299). La barre de la campagne n'avait pas de cloche ; la
plateforme complète en a une. La DCH recevait aussi, chaque jour ouvré à
16 h, un courriel qui comptait les fiches transmises (ADR-0300). L'APIX
veut retrouver dans une cloche les mêmes annonces que les courriels, et ne
veut plus du courriel de 16 h.

## Décision

- **La cloche, à droite du compte**, dans la barre de la campagne : celle
  de la plateforme, sa boîte et ses archives, sans le bouton des réglages,
  dont la page est fermée en campagne.
- **Chaque courriel d'étape a son double dans la cloche de la même
  personne.** Son titre est l'objet du courriel : « X a validé son
  évaluation », « Votre évaluation est à valider »… Un clic mène à la page
  du bouton du courriel : la fiche de l'agent chez le N+1, « Mon
  évaluation », la fiche du N+2. Aucun second courriel ne part. L'annonce
  naît avec l'étape, serveur de courrier ou non, adresse professionnelle ou
  non ; la plus récente d'une étape remplace la précédente sur la même
  fiche. L'auto-évaluation reprise retire son annonce, la fiche remise à
  zéro toutes les siennes.
- **La fiche transmise à la DCH** : la personne qui dirige la DCH reçoit
  « L'évaluation de X a été transmise à la DCH », dans sa cloche seulement,
  sans courriel. Un clic ouvre la fiche de l'agent dans le suivi. Rien
  pour une fiche transmise de sa propre main.
- **Le récapitulatif de 16 h disparaît** : plus de courriel quotidien à la
  DCH ; celui resté en file ne part pas. Sa table reste le temps d'une
  version (ADR-0010).
- **En campagne, l'API ouvre la boîte de la cloche** : lire, marquer lu,
  ranger, vider. Les réglages des notifications restent fermés (ADR-0290).
  La boîte n'y montre que les annonces de la campagne, sans les rappels de
  la plateforme. Hors campagne, ces annonces paraissent dans la cloche de
  la plateforme, dans la boîte de l'espace de leur page.

## Conséquences

- Le catalogue des sujets gagne « Évaluation annuelle », qui ne se règle
  pas : son courriel part de toute façon, ou n'existe pas.
- Une notification peut ne pas se doubler par courriel ; seules les
  annonces de la campagne le demandent.
