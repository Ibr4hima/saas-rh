# ADR-0411 : Le fond des pages revient à #FAFAFA

**Statut** : acceptée · 2026-12-17 · révise l'[ADR-0375](0375-fond-de-la-plateforme-de-vote.md) pour le fond

## Contexte

L'ADR-0375 avait aligné le fond clair des pages sur celui de la plateforme
de vote, le gris froid #F5F7F9, et rendu blanche la barre de la campagne.
Une fois la plateforme en ligne, la DCH demande le retour du gris neutre
#FAFAFA, celui de l'ADR-0213.

## Décision

**En clair, le fond des pages est à nouveau #FAFAFA** : le jeton `--tg-bg`,
qui est aussi le fond de l'écran de connexion (ADR-0116). Le texte
secondaire y garde 6:1.

La barre de la campagne reste blanche, soulignée de son filet toujours
visible (ADR-0375). Le fond sombre ne change pas, ni la page publique d'une
offre, qui garde son propre fond.

## Conséquences

- Le fond est plus neutre, et la barre blanche s'en détache par son filet.
- Les courriels gardent leur fond #F5F7F9, autour de la feuille blanche.
