# ADR-0413 : La clé d'accès redevient un choix pour l'administration et la DCH

**Statut** : acceptée · 2026-12-17

Remplace l'ADR-0399, dont reste la preuve que chaque session garde ; révise
la règle de la dernière clé de l'ADR-0405.

## Contexte

L'ADR-0399 a rendu la clé d'accès obligatoire pour l'administration et la
DCH : leur mot de passe seul n'ouvrait plus rien. À l'usage, la DCH et
l'administration le trouvent fastidieux. Leur demande : la clé reste un
choix, et la personne qui le veut se connecte avec son mot de passe.

## Décision

**Le mot de passe ouvre chaque compte**, celui d'administration et ceux de
la DCH compris, comme avant l'ADR-0399. La clé d'accès reste proposée
partout (écran de connexion, après le premier code, menu du compte), et
s'utilise si la personne le veut.

Ce qui disparaît :

- le refus `auth.cle_exigee` du mot de passe juste, et la porte qui
  fermait les pages à une session sans clé (garde de session et porte des
  corps, `common/cle-exigee.ts`) ;
- l'état `cleDAcces` de la session, et l'écran qui forçait la création de
  la clé, sans « Plus tard » : « Plus tard » revient pour chaque compte ;
- la session ouverte par le lien de « Mot de passe oublié » à ces
  comptes : le nouveau mot de passe enregistré, la connexion suit (204),
  pour chaque compte ;
- la règle de la dernière clé (`auth.derniere_cle`, ADR-0405) : la
  dernière se retire aussi, puisque le mot de passe ouvre toujours le
  compte.

Ce qui reste : chaque session garde ce qui l'a ouverte (`sessions.preuve`,
migration 0170), pour mémoire ; rien ne s'en déduit plus.

## Conséquences

- Un mot de passe volé ouvre de nouveau un compte d'administration ou de la
  DCH, qui lit dossiers et évaluations. Les parades : un mot de passe
  robuste (dix caractères au moins, sans le prénom ni un mot courant,
  ADR-0401), la limite des essais, et la double authentification de la
  boîte aux lettres, qui reçoit les liens de « Mot de passe oublié ».
- Une personne de la DCH ou de l'administration qui crée sa clé se connecte
  sans mot de passe, et sans risque d'hameçonnage.
- Le déploiement ne demande plus de clé : l'étape 8 du runbook choisit le
  mot de passe de l'administration, la clé vient ensuite si on la veut.
