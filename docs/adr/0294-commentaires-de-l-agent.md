# ADR-0294 : La validation par l'agent : ses commentaires, et « Valider mon évaluation » au bas de la fiche

**Statut** : acceptée · 2026-12-02 · révise l'[ADR-0208](0208-fiche-d-entretien-vierge.md), l'[ADR-0217](0217-validation-par-l-agent.md) et l'[ADR-0285](0285-valider-mon-evaluation-en-haut.md)

## Contexte

Quand le N+1 transmet la fiche pour signature, l'agent ne pouvait que la
valider (ADR-0217, ADR-0267). Un agent en désaccord sur un point n'avait
aucun moyen de s'en expliquer, et « Valider mon évaluation » se tenait en
haut de la page (ADR-0285), avant même la lecture de la fiche.

## Décision

**« Valider mon évaluation » quitte le haut de la page** : le bouton se
trouve seulement en bas, dans la barre qui ferme la fiche.

**Au bas de la fiche, une carte « Commentaires de l'agent »** pose la
question « Souhaitez-vous ajouter des commentaires à votre évaluation ? »,
avec Oui et Non :

- la réponse est obligatoire : sans elle, « Valider mon évaluation » reste
  inactif ;
- sur un oui, le bloc de saisie s'ouvre, le curseur dedans ; un oui demande
  un texte ;
- sur un non, le bloc se replie, et un texte déjà écrit ne part pas.

La réponse s'enregistre seule, comme les autres saisies de la campagne
(ADR-0280) : un brouillon que l'agent est seul à lire. Elle part avec la
validation et ne change plus ensuite.

**Le N+1, le N+2 et la DCH la lisent** au bas de la fiche, une fois
l'évaluation validée ; c'est à la DCH d'apprécier. **Le PDF** l'imprime
dans la partie 7, « Validation et suivi », avant les signatures ; la fiche
vierge y laisse la place de répondre. Une fiche validée avant la question
n'a pas de réponse.

**L'API** : `PUT /v1/campagne/mon-evaluation/commentaires` garde le
brouillon ; `POST /v1/campagne/mon-evaluation/validation` reçoit la
réponse, `{ aDesCommentaires, commentaires }`, et refuse une réponse
incomplète (`422 campagne.validation_incomplete`). La migration 0151 ajoute
la colonne `commentaires_agent`, que la remise à zéro efface aussi.

## Conséquences

- Un onglet ouvert avant ce changement qui valide sans réponse reçoit le
  refus : il suffit de recharger la page.
