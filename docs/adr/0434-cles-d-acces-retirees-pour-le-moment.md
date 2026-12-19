# ADR-0434 : Les clés d'accès, retirées pour le moment à la demande de la DCH

**Statut** : acceptée · 2026-12-18 · suspend les ADR [0247](0247-cles-d-acces.md) et [0405](0405-retrait-des-cles-d-acces.md), révise les ADR [0321](0321-mot-de-passe-apres-le-code.md), [0413](0413-cle-d-acces-facultative-a-nouveau.md) et [0431](0431-connexion-par-le-mot-de-passe-d-abord.md)

## Contexte

La clé d'accès (Face ID, l'empreinte, le code de l'appareil) se proposait
sous le bouton de la connexion, celle des agents comme celle de
l'administration, après le mot de passe de la première connexion, et dans
le menu du compte (ADR-0247, ADR-0405, ADR-0413, ADR-0431). La DCH demande
de la retirer pour le moment : elle viendra avec le SaaS.

Chaque compte qui a une clé a aussi un mot de passe. Le code de la première
connexion n'ouvre la session qu'une fois le mot de passe enregistré,
l'invitation en fait choisir un, et partout où un mot de passe s'efface, les
clés du compte s'effacent avec lui. Retirer les clés ne ferme aucun compte.

## Décision

**Un interrupteur, éteint** : `CLES_D_ACCES_OUVERTES`, dans les contrats
partagés, que lisent le web et l'API. Éteint :

- les écrans de connexion, celui des agents et celui de l'administration,
  n'ont que l'adresse et le mot de passe : ni le lien « Se connecter avec
  une clé d'accès », ni la place qui lui était gardée sous le bouton ;
- le mot de passe enregistré, la session mène droit à la suite, sans
  l'écran « Créez votre clé d'accès » ;
- le menu du compte n'a plus la rangée « Clés d'accès » ;
- `/login/cle` et `/compte/cles-d-acces`, ouverts quand même par un ancien
  lien ou l'historique, ne montrent rien et passent à la suite, sans rien
  demander à l'API ;
- l'API refuse chaque route `auth/cles`, avant même de demander la
  session : 404, `auth.cles_fermees`, « Les clés d'accès ne sont pas
  proposées pour le moment. Connectez-vous avec votre mot de passe. » Un
  onglet ouvert avant la mise à jour, qui montre encore le lien, reçoit ce
  message.

Ce qui reste : le code des clés et ses tests, les tables `cles_d_acces` et
`defis_de_cle`. Les clés déjà créées y restent, sans effet ; « Mot de passe
oublié ? » les efface toujours (ADR-0288). Un test lance les routes des clés
sans base : toutes refusées l'interrupteur éteint, rien de touché derrière
la garde, et tout revient tel qu'avant une fois rallumé.

## Conséquences

- Chaque compte se connecte avec son adresse et son mot de passe,
  l'administration et la DCH comprises. Les parades de l'ADR-0413
  demeurent : un mot de passe robuste, la limite des essais, la double
  authentification de la boîte aux lettres.
- Les appareils gardent les clés qu'ils ont créées (iCloud, Google…) ;
  aucune page ne les leur demande plus.
- Rallumer l'interrupteur (`true`) rend tout tel qu'avant : sur le même
  domaine, les clés gardées en base resservent ; sur un autre, elles ne
  valent plus rien (ADR-0247).
- L'étape 8 du runbook ne parle plus de la clé de l'administration.
