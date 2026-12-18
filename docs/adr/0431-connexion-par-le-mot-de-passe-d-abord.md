# ADR-0431 : La connexion s'ouvre toujours sur l'adresse et le mot de passe

**Statut** : acceptée · 2026-12-18 · révise les ADR [0247](0247-cles-d-acces.md) et [0321](0321-mot-de-passe-apres-le-code.md) sur la clé proposée d'abord

## Contexte

Sur un appareil qui avait déjà servi une clé d'accès, l'écran de connexion
proposait d'abord « Se connecter avec ma clé d'accès », le mot de passe en
second (ADR-0247, ADR-0321). En arrivant sur la plateforme, on ne trouvait
pas le formulaire habituel. La DCH veut toujours l'adresse et le mot de
passe à l'arrivée.

## Décision

**L'écran de connexion s'ouvre toujours sur l'adresse professionnelle et
le mot de passe**, quel que soit l'appareil. La clé d'accès reste à un
geste, sous le bouton « Se connecter » : « Se connecter avec une clé
d'accès », celle de l'appareil, d'un téléphone, ou synchronisée depuis un
autre appareil.

Le navigateur ne retient plus qu'il a servi une clé : la marque gardée
jusqu'ici n'est plus lue ni écrite, ni par la connexion des agents, ni par
celle de l'administration, ni à la création d'une clé.

## Conséquences

- Les clés d'accès créées restent valables ; leur proposition après le
  premier code et leur retrait (ADR-0405) ne changent pas.
- La marque déjà gardée par un navigateur y reste, sans effet ; elle ne
  contient rien de secret.
