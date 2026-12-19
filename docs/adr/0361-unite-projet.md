# ADR-0361 : Le projet, quatrième type d'unité

**Statut** : acceptée · 2026-12-15 · précise les ADR [0013](0013-coherence-organigramme.md) et [0034](0034-n-plus-un-des-chefs-d-unite.md)

## Contexte

L'organigramme connaissait trois types d'unité : la direction, le
département et le service (ADR-0013). Une partie du personnel de l'APIX
travaille pourtant dans un projet, que dirige un chef ou une cheffe de
projet. La DCH veut le créer comme les autres unités.

## Décision

- **Le projet est un type d'unité** (`project`, « Projet »). La migration
  0165 l'admet dans `org_units.unit_type`.
- **Il se range comme un service** : sous une direction, la Direction
  Générale comprise, ou sous un département ; jamais au sommet. Rien ne se
  range sous un projet.
- **Son responsable est chef ou cheffe de projet**, au genre de la
  personne : « Chef de projet ZES Diass », « Cheffe de projet ZES Diass »,
  le mot « Projet » du nom de l'unité ne se répétant pas. Sans genre connu,
  « Responsable du projet ZES Diass ». La désignation écrit ce poste dans
  l'affectation, comme pour toute tête d'unité.
- **La chaîne ne change pas** : le chef de projet relève du responsable de
  l'unité qui coiffe la sienne (règle 3 bis, ADR-0034), les agents du projet
  relèvent d'office du chef de projet, comme dans un service.
- **Les écrans** proposent « Projet » à la création et à la modification
  d'une unité. Le choix de l'affectation propose les projets sous la
  direction et sous le département. Dans l'organigramme, la pastille d'un
  projet porte un drapeau, sur son bloc comme dans sa fenêtre, et les
  projets suivent les services. Le « + » qui rattache une unité sous un
  bloc ne paraît plus sur un service ni sur un projet, puisque rien ne s'y
  range.
- **Les phrases** disent « au projet ZES Diass », « dans le projet ZES
  Diass », au masculin. La fiche d'évaluation écrit le projet à la ligne du
  service.
- **L'import** lit « Chef de projet ZES Diass » : le projet de ce nom, dans
  la direction de l'agent, prend son chef. L'import ne crée pas de projet,
  la DCH le crée dans l'organigramme. Sans projet de ce nom, ou sans nom
  (« Chef de projet »), le poste est un métier : l'agent se place comme les
  autres, sans avertissement.

## Conséquences

- Un projet compte dans l'effectif de son département et de sa direction,
  comme un service.
- Un projet qui s'arrête se dissout comme une autre unité ; ses agents
  partent ailleurs avant (ADR-0013).
