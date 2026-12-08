# ADR-0312 : La plateforme complète à côté de la campagne, en local

**Statut** : acceptée · 2026-12-08 · complète l'[ADR-0211](0211-mode-campagne-et-accueil.md)

## Contexte

En mode campagne (ADR-0211), un agent ne voit que l'évaluation annuelle,
et l'API ferme le reste (ADR-0290). La campagne part en production ;
la plateforme complète reste en développement, en local.

Ce que la campagne construit (l'organigramme, les fiches, les objectifs
de 2027) devra se retrouver dans la plateforme complète. Il faut pouvoir
le vérifier, et continuer à travailler sur la plateforme pendant la
campagne. Le compte d'administration garde la plateforme complète, par
l'adresse d'une page (`/dashboard`, `/employees`), mais pas les écrans
d'un agent, d'un N+1 ou de la DCH. Vider `CAMPAGNE_D_EVALUATION` rend
tout, mais retire la campagne : on ne voit jamais les deux en même temps.

## Décision

**Une commande, `pnpm dev:complet`**, lance la plateforme complète à côté
de la campagne, sur la même base locale : une seconde API, sur le port
3011, sans le mode campagne, et un second site, sur http://localhost:3012.
`pnpm dev` garde la campagne, sur http://localhost:3002.

- **La même base** : ce qui se fait dans la campagne se voit aussitôt dans
  la plateforme complète, et inversement.
- **La même session** : un cookie ne distingue pas les ports. Se connecter
  sur l'un des deux sites connecte sur l'autre, avec le même compte, et
  chaque site le montre dans son mode. Pour être une autre personne sur
  l'autre site, une fenêtre de navigation privée.
- **Seule ou à côté de la campagne** : la commande tourne aussi sans
  `pnpm dev`. Elle refuse de démarrer si ses ports sont pris. Ctrl+C arrête
  les deux serveurs ; si l'un tombe, l'autre s'arrête aussi.
- Le second site compile dans son propre dossier, `.next-complet`, à côté
  de `.next-dev` : deux serveurs de développement ne partagent pas un
  dossier.
- Les tâches de fond tournent dans les deux API sans se doubler : les
  courriels se prennent sous verrou, la veille aussi (ADR-0067). Un
  courriel part de l'une ou de l'autre, et ses liens mènent au site de
  l'API qui l'envoie.

**Rien ne change en production** : la plateforme suit
`CAMPAGNE_D_EVALUATION`, comme avant.

## Conséquences

- Pendant la campagne, la plateforme complète se développe et se vérifie
  en local, sur les mêmes données que la campagne.
- « Mon évaluation » de la plateforme complète ne montre pas encore la
  fiche de la campagne : c'est la prochaine étape du pont.
- Pour voir les vraies données de la campagne de production, il faudra
  restaurer une copie de sa base en local.
