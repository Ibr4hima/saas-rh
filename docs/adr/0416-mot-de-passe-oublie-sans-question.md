# ADR-0416 : « Mot de passe oublié » de l'administration, sans « Vous l'avez retrouvé ? »

**Statut** : acceptée · 2026-12-17

## Contexte

Au pied de l'écran « Mot de passe oublié » de l'administration, une
question menait à la connexion : « Vous l’avez retrouvé ? Connectez-vous. »
La DCH demande de retirer la question.

## Décision

Le pied de la carte ne garde que le lien, **« Retour à la connexion »**,
vers `/admin/connexion`. L'écran « Mot de passe oublié » des agents ne
change pas : son pied dit déjà « Contactez la DCH en cas de soucis. »

## Conséquences

- Le chemin vers la connexion reste au même endroit, en moins de mots.
