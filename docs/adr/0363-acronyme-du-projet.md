# ADR-0363 : L'acronyme du projet, et les agents que la colonne « Direction » y place

**Statut** : acceptée · 2026-12-16 · précise les ADR [0013](0013-coherence-organigramme.md), [0160](0160-l-import-ecrit-les-unites-sans-faute.md) et [0361](0361-unite-projet.md)

## Contexte

Un projet porte un nom et un acronyme, comme une direction : le Projet de
Développement Touristique de Saly se dit PDT/SL. Le fichier du personnel de
la DCH écrit cet acronyme dans sa colonne « Direction », là où les autres
lignes écrivent DGE, DFC ou DCH. L'import n'y reconnaissait que les
directions : les agents d'un projet arrivaient sans unité, avec
l'avertissement « n'est pas une direction de l'organigramme ». La base
refusait d'ailleurs un acronyme à toute unité autre qu'une direction
(ADR-0013), et le format de l'acronyme refusait la barre oblique.

## Décision

- **Un projet peut avoir son acronyme.** La migration 0167 l'admet pour une
  direction ou un projet, jamais pour un département ou un service.
  Obligatoire pour une direction, il reste facultatif pour un projet. Il est
  unique dans l'organisation, directions et projets confondus, et admet la
  barre oblique : « PDT/SL ». Un projet changé en service perd le sien.
- **L'organigramme le saisit** : le champ « Acronyme » paraît pour un
  projet, à la création comme à la modification, avec la mention
  « Facultatif ».
- **Le poste et les phrases le reprennent**, comme pour une direction :
  « Chef de projet PDT/SL », « Cheffe de projet PDT/SL », « Responsable du
  projet PDT/SL » sans genre connu, « du projet PDT/SL ». Un projet sans
  acronyme se dit par son nom (ADR-0361).
- **L'import lit l'acronyme du projet dans la colonne « Direction ».** Il
  cherche d'abord l'acronyme d'une direction ou d'un projet, casse et signes
  mis à part (« pdt sl », « PDT-SL »), puis le nom d'une direction, à une
  faute près (ADR-0160), puis le nom d'un projet. La ligne qui nomme un
  projet y place son agent ; sa colonne « Département » ne compte pas.
- **Le chef ou la cheffe de projet en prend la tête.** Parmi ces agents, la
  personne dont le poste est « Chef de projet », « Cheffe de projet » ou
  « Responsable du projet », avec ou sans le nom du projet, est désignée à
  sa tête ; les agents du projet relèvent d'office de cette personne. Deux
  chefs pour un projet : la première ligne l'emporte, et la personne de la
  seconde reste agent du projet, avec l'avertissement « … dirige déjà
  PDT/SL », comme pour toute unité.
- **Sans chef de projet dans le fichier**, le projet paraît parmi les
  « Unités sans responsable » de l'aperçu (ADR-0179) : la DCH y désigne sa
  tête, parmi les agents du projet puis le reste de sa direction, ou en confie
  l'intérim (ADR-0362), ou le laisse « Non désigné ».
- **Les autres postes ne désignent rien dans un projet.** Un « Directeur »
  ou un « Chef de service » que la colonne place dans un projet y reste
  agent, avec un avertissement ; un « Chef de projet » qui nomme un autre
  projet aussi. Le DG et le DGA gardent le sommet.
- **Le poste peut aussi nommer le projet par son acronyme** : « Chef de
  projet PDT/SL », écrit sur une ligne de la direction du projet, en prend
  la tête, comme « Chef de projet ZES Diass » par son nom (ADR-0361).
- **L'import ne crée pas de projet.** Un acronyme inconnu laisse l'agent
  sans unité, avec l'avertissement « « PDT/XX » n'est ni une direction ni un
  projet de l'organigramme ». La DCH crée le projet et son acronyme dans
  l'organigramme, puis relance l'import : les fiches encore sans unité
  rejoignent le projet.

## Conséquences

- Une fiche déjà rangée dans une autre unité ne change pas d'unité par
  l'import : l'aperçu le signale, et la mutation se fait depuis la fiche.
- Un projet ne peut pas reprendre l'acronyme d'une direction : « Cet
  acronyme est déjà utilisé par une autre unité ».
- Quand l'acronyme arrive après la désignation, la tête du projet garde son
  intitulé ; une nouvelle désignation écrit « Chef de projet PDT/SL ».
