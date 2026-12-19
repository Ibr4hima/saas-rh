# ADR-0445 : L'évaluation du N+1 se transmet sans « Valider », d'un seul bouton

**Statut** : acceptée · 2026-12-19 · remplace l'[ADR-0260](0260-valider-l-evaluation-du-n1.md), révise les ADR [0356](0356-partie-reservee-apres-la-transmission.md) et [0422](0422-partie-reservee-avec-l-evaluation.md) pour l'aperçu de « Valider », complète l'[ADR-0438](0438-auto-evaluation-sans-valider.md)

## Contexte

Au bas de l'évaluation du N+1, une fois l'obligatoire rempli, deux boutons
se côtoient : « Valider » et « Transmettre pour signature » (ADR-0260,
ADR-0284). « Valider » ne transmet rien. Il replie la saisie et montre à sa
place, en PDF, la fiche que l'agent signera, sans la partie réservée
(ADR-0356, ADR-0422) ; « Modifier » rouvre la saisie.

L'auto-évaluation a perdu le sien : les deux boutons prêtaient à confusion
(ADR-0438). L'APIX demande le même changement chez le N+1.

## Décision

**La barre** au bas de l'évaluation ne porte plus que « Transmettre pour
signature », avec ce qu'elle dit de l'enregistrement (ADR-0254). Touché
avant que tout soit rempli, le bouton dit toujours ce qui manque
(ADR-0394). La saisie reste ouverte jusqu'à la transmission. La fenêtre de
confirmation ne change pas, ni sa case de l'envoi au N+2 (ADR-0417), ni son
texte (ADR-0422).

**Disparaissent avec « Valider »** : la fiche en PDF à la place de la
saisie, et le « Modifier » qui en revenait. Une fois l'évaluation
transmise, la fiche complète se télécharge toujours depuis le bandeau
(ADR-0279).

**L'API** retire la route qui composait ce PDF (`POST
/campagne/equipe/{agent}/apercu`), que rien d'autre n'appelait. Le PDF de
la fiche transmise (`GET /campagne/equipe/{agent}/pdf`, ADR-0279) ne change
pas. Partent aussi le composant d'aperçu que partageaient l'auto-évaluation
et le N+1 (ADR-0260), et la place que la barre du bas gardait à sa gauche
pour un second geste.

## Conséquences

- Avant la transmission, le N+1 relit la fiche dans la saisie, partie
  réservée comprise. Le PDF ne s'obtient qu'après, par « Télécharger ».
- Les tests qui lisaient le PDF de « Valider » lisent celui de la fiche
  transmise : la date de l'entretien confirmée, au lieu de « À fixer »
  (ADR-0265), et la partie 5 réduite aux besoins en formation (ADR-0272).
- « Valider la partie réservée », pour une fiche transmise sans elle avant
  l'ADR-0422, ne change pas : c'est un autre geste.
- Une page ouverte avant la mise à jour garde son « Valider ». Cliqué, il
  montre une erreur au lieu du PDF ; « Modifier » rend la saisie intacte, et
  recharger la page retire le bouton.
