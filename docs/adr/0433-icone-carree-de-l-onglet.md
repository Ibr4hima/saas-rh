# ADR-0433 : L'icône de l'onglet : le logo de l'APIX centré dans un carré, à ses proportions

**Statut** : acceptée · 2026-12-18 · révise l'[ADR-0426](0426-icone-de-l-onglet-en-svg.md) sur le logo servi tel quel

## Contexte

Depuis l'ADR-0426, l'icône de l'onglet est le fichier du logo, tel quel. Le
logo de l'APIX est plus large que haut, environ une fois et demie. Chrome
force toute icône dans un carré, en l'étirant : dans l'onglet, les lettres
d'« APIX » s'allongeaient et l'ellipse orange devenait un cercle. L'autre
plateforme de l'APIX a une icône carrée de 256 pixels, au fond
transparent, le logo centré à ses proportions : on la veut pareille.

## Décision

**L'icône est le logo installé, centré dans un carré sans fond**, servi par
`/icone-carree.svg`. Pour un logo SVG, seule sa balise racine change : un
cadre carré, centré sur le sien, et 256 pixels de côté. Le dessin reste
celui du fichier : l'icône est un SVG, nette à toutes les tailles, et la
place laissée au-dessus et au-dessous du logo reste transparente.

Un logo dont le cadre ne se lit pas (sans `viewBox`, mesuré en
millimètres), ou le PNG quand il est seul, est posé tel quel dans le carré,
à ses proportions.

L'adresse porte la date du logo. L'écran d'accueil d'un téléphone reçoit
le PNG, s'il n'y a que lui, comme avant.

## Conséquences

- Le logo occupe toute la largeur de l'icône, comme sur l'autre
  plateforme : à 16 pixels, il est petit, mais à ses proportions.
- Rien à déposer de plus : l'icône se construit à partir du logo déjà
  installé, sans outil d'image sur le serveur.
- Ouverte seule dans un onglet, l'icône n'exécute rien : sa politique de
  sécurité du contenu n'autorise aucun script.
- L'adresse de l'icône change : les navigateurs la rechargent à la
  prochaine visite.
