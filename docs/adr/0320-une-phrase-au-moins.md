# ADR-0320 : Une phrase au moins : vécu de l'année, avenir professionnel, bilan général du N+1

**Statut** : acceptée · 2026-12-13 · complète l'[ADR-0238](0238-reponses-oui-non-et-puces.md)

## Contexte

Deux questions de l'auto-évaluation se répondent en texte libre :
« Comment avez-vous vécu l'année ? » et « Comment envisagez-vous votre
avenir professionnel ? ». Un caractère suffisait pour les transmettre :
« RAS » ou un tiret passaient. La partie 8.2 de la fiche, le texte libre du
N+1, s'appelait « Observations du N+1 » et pouvait rester vide
(ADR-0216).

## Décision

**Ces réponses demandent une phrase au moins : 30 caractères.** Les blancs
du début et de la fin ne comptent pas, une suite de blancs compte pour un
seul, et une lettre accentuée compte pour une. Le brouillon s'enregistre à
toute longueur : la règle joue à la transmission, la même à l'écran et dans
l'API.

**La partie 8.2 devient « Bilan général du N+1 »** : sur l'écran du N+1, à
la lecture du N+2 et de la DCH, et dans le PDF, fiche vierge comprise. Elle
devient obligatoire, avec la même règle, et porte l'astérisque des champs
obligatoires. La donnée garde son nom, `observations` : rien ne migre.

**À l'écran**, une réponse commencée mais trop courte affiche sous sa zone
« Encore 12 caractères », au style du compteur de la limite haute.
« Valider » reste grisé tant que la phrase n'y est pas ; chez l'agent,
l'avancement ne compte pas encore la réponse.

**L'API** refuse la transmission comme pour toute réponse qui manque : 422,
« À compléter : le vécu de l'année, l'avenir professionnel. », ou
« À compléter : le bilan général. » pour le N+1.

## Conséquences

- 30 caractères refusent « RAS », « Bien » ou « Bonne année », et acceptent
  une phrase courte, comme « Rester au service du personnel. ».
- Les fiches déjà transmises ne changent pas. Une auto-évaluation reprise
  (ADR-0296) repart avec la règle.
