# ADR-0438 : L'auto-évaluation se transmet sans « Valider », d'un seul bouton

**Statut** : acceptée · 2026-12-19 · révise les ADR [0241](0241-valider-l-auto-evaluation.md) et [0242](0242-bandeau-de-l-auto-evaluation.md)

## Contexte

Au bas de l'auto-évaluation, une fois les réponses obligatoires données,
deux boutons se côtoient : « Valider » et « Transmettre à mon N+1 »
(ADR-0241). « Valider » ne transmet rien. Il replie la saisie et montre la
fiche de l'agent en PDF ; « Modifier », dans la barre et sur le bandeau
(ADR-0242), rouvre la saisie.

À l'essai, l'APIX le relève : les deux boutons prêtent à confusion.
« Valider » ne sert qu'à voir la fiche, et cela ne sert plus : une fois
transmise, l'auto-évaluation se télécharge depuis le bandeau (ADR-0303,
ADR-0350).

## Décision

**La barre** au bas de l'auto-évaluation ne porte plus que « Transmettre à
mon N+1 », avec ce qu'elle dit de l'enregistrement (ADR-0241, ADR-0254). La
saisie reste ouverte jusqu'à la transmission.

**Disparaissent avec « Valider »** : la fiche en PDF à la place de la
saisie, et le « Modifier » qui en revenait, dans la barre et sur le
bandeau. Le « Modifier » de l'auto-évaluation transmise reste à côté de
« Télécharger » : il la reprend en brouillon (ADR-0296).

**L'API** retire la route qui composait ce PDF (`POST
/campagne/auto-evaluation/apercu`), que rien d'autre n'appelait. Le PDF de
l'auto-évaluation transmise (`GET /campagne/auto-evaluation/pdf`,
ADR-0303) ne change pas.

## Conséquences

- Avant la transmission, l'agent relit ses réponses dans la saisie. Le PDF
  ne s'obtient qu'après, par « Télécharger ».
- Chez le N+1, « Valider » garde son rôle : il montre la fiche en PDF avant
  la transmission à l'agent (ADR-0260). Cette décision ne le touche pas.
- Une page ouverte avant la mise à jour garde son « Valider ». Cliqué, il
  montre une erreur au lieu du PDF ; « Modifier » rend la saisie intacte, et
  recharger la page retire le bouton.
