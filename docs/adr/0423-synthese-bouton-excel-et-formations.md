# ADR-0423 : La synthèse : le bouton « Excel », et les besoins en formation avant les agents

**Statut** : acceptée · 2026-12-18 · révise l'[ADR-0386](0386-classeur-de-la-synthese.md) pour le libellé du bouton de la bande bleue, et l'[ADR-0367](0367-synthese-note-moyenne-et-formations.md) pour la place des besoins en formation exprimés

## Contexte

Sur la page « Synthèse des évaluations », le bouton blanc de la bande bleue
s'appelle « Télécharger », avec l'icône du téléchargement (ADR-0386). La DCH
veut qu'il dise ce qu'il donne : le classeur Excel. Elle veut aussi lire les
besoins en formation exprimés plus haut dans la vue d'ensemble : la carte
suit aujourd'hui les agents à valoriser et à accompagner (ADR-0367).

## Décision

**Le bouton s'appelle « Excel »**, avec l'icône « table » de Material
Symbols, au lieu de « Télécharger » et de l'icône du téléchargement. Il fait
la même chose : il prépare le classeur et l'enregistre sur le poste sous le
nom « Synthèse des évaluations 2026.xlsx ». Son nom pour les lecteurs
d'écran est « Télécharger la synthèse en Excel », qui contient le libellé
affiché.

**La carte « Besoins en formation exprimés » passe avant les agents** à
valoriser et à accompagner. La vue d'ensemble se lit donc : les grands
nombres, les notes par direction et par catégorie de personnel, les
compétences, l'écart de notation, les besoins en formation exprimés, puis
les agents à valoriser et à accompagner. Les tuiles « À valoriser » et « À
accompagner » restent en tête, avec les grands nombres.

**L'icône rejoint la police d'icônes servie par le site**, qui ne contient
que les icônes utilisées. Comme le navigateur garde cette police une
semaine (ADR-0282), son adresse porte désormais sa version, l'empreinte du
fichier, dans la feuille de style comme dans le préchargement : une police
changée se lit aussitôt, sans afficher le nom de l'icône en toutes lettres.
Le script `icons:fetch` écrit cette version à chaque régénération.

## Conséquences

- Le classeur, ses feuilles et sa route ne changent pas.
- Rien ne change dans les données.
- La première visite après le déploiement télécharge une fois la police
  d'icônes, sous sa nouvelle adresse.
