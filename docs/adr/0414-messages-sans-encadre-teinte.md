# ADR-0414 : Des messages sans encadré teinté, comme dans les grands logiciels en ligne

**Statut** : acceptée · 2026-12-17

## Contexte

Les erreurs et les avis s'affichaient dans des encadrés au fond pâle, rose,
orangé ou vert, au texte souvent centré : « Email ou mot de passe incorrect »
sur la connexion, le délai du code, les erreurs au pied des fenêtres. La DCH
les trouve lourds, l'air d'une interface générée. Elle demande quelque chose
de net et simple, à la manière des grands logiciels en ligne.

## Décision

**Un message tient sur une ligne, sans fond ni cadre** : l'icône de son ton,
puis le texte, aligné à gauche (`MessageEnLigne`, `components/message.tsx`).

| Ton         | Icône          | Couleur                   |
| ----------- | -------------- | ------------------------- |
| `erreur`    | `error`        | rouge (`danger`), mi-gras |
| `attention` | `warning`      | ambre (`warning`)         |
| `succes`    | `check_circle` | vert (`success`)          |
| `info`      | `info_i`       | gris (`ink-muted`)        |

Une icône plus parlante peut remplacer celle du ton : l'enveloppe d'un lien
envoyé, l'horloge d'un code à attendre. Une erreur s'annonce aussitôt
(`role="alert"`), le reste à son tour (`status`).

**Une remarque posée dans une page ou une fenêtre** (aucun N+1 désigné, un
résumé qui ne s'ouvre pas) prend un `Encart` : un filet neutre sur le fond de
la carte, l'icône seule en couleur, le texte dans l'encre de la page.

Partout : écrans de connexion, de première connexion, du code, du mot de
passe oublié et de la clé d'accès ; pied des fenêtres ; messages en tête de
page ; avertissements des formulaires. Les pastilles de statut (badges,
lignes d'un import, vérification d'un certificat) gardent leur fond : ce ne
sont pas des messages.

## Conséquences

- Un seul composant pour tous les messages : un ton, une icône, une place ;
  les écrans cessent d'avoir chacun leur encadré.
- Les messages pèsent moins sur la page : le regard va au champ ou au bouton
  concerné, le message se lit à côté.
- Le thème sombre suit sans réglage : les couleurs viennent des jetons.
