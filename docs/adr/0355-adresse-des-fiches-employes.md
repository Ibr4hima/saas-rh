# ADR-0355 : Les fiches employés saisissent l'adresse professionnelle comme la connexion

**Statut** : acceptée · 2026-12-15 · révise l'[ADR-0354](0354-adresse-sans-arobase.md)

## Contexte

L'ADR-0354 a réglé la saisie de l'adresse professionnelle sur les écrans de
connexion : la partie locale seule, sans « @ » ni domaine. Le champ de
l'adresse des fiches employés, à la création comme à la modification, porte
lui aussi le domaine à droite (ADR-0158), mais suivait sa propre règle :
tout ce qui suit « @ » tombait, si bien qu'un « @ » tapé au milieu effaçait
la fin de la saisie, et les espaces s'écrivaient. L'APIX veut la même règle
partout.

## Décision

- **Une seule saisie.** Le champ des fiches employés suit l'ADR-0354 :
  « @ » ne s'écrit pas, ni le domaine tapé à sa suite ; une adresse collée
  laisse sa partie locale ; seuls les caractères d'une adresse s'écrivent,
  en minuscules et sans accents.
- **Une adresse déjà enregistrée ne change que si l'on touche au champ** :
  le formulaire n'envoie que ce qui a été modifié. Touchée, elle suit la
  règle : ses majuscules passent en minuscules, et ce qu'une adresse ne
  porte pas en tombe.

## Conséquences

- La saisie vit dans un seul hook du site (`useSaisieDeLaPartieLocale`),
  posé sur les deux champs : celui de la connexion et celui des fiches
  employés.
- Rien ne change côté serveur : une adresse professionnelle se termine
  toujours par @apix.sn (ADR-0158).
