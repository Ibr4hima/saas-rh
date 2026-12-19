# ADR-0366 : La fiche d'un agent d'un projet : direction et projet, sans département ni service

**Statut** : acceptée · 2026-12-16 · révise l'[ADR-0361](0361-unite-projet.md) et complète l'[ADR-0224](0224-en-tete-de-l-agent.md)

## Contexte

Un projet se range comme un service, et l'ADR-0361 l'écrivait à la ligne
du service : sous le bandeau d'un agent d'un projet, la fiche disait
« Service » suivi du nom complet du projet, souvent coupé, et le PDF de la
fiche faisait de même. Pour l'APIX, un agent d'un projet relève d'abord de
ce projet, et de la direction qui le porte.

## Décision

- **Un agent d'un projet se présente par sa direction et son projet**,
  sur la fiche à l'écran comme sur le PDF de la fiche : « Direction », puis
  « Projet ». Ni « Département » ni « Service », même quand le projet se
  range sous un département ou un service.
- **Le projet par son acronyme** quand il en a un (ADR-0363), son nom
  complet en infobulle ; sans acronyme, son nom complet, sur autant de
  lignes qu'il faut, sans le mot « Projet » en tête (ADR-0264).
- **La direction s'abrège**, comme avec un département ou un service
  (ADR-0224) : son sigle, son nom en infobulle. Le PDF l'écrit en entier,
  comme pour tout agent.
- **L'adresse professionnelle** ne prend pas la place laissée libre : deux
  lignes d'unité suffisent, comme avec un département ou un service.
- **Les données** : la fiche de l'agent porte `projet` (son nom et son
  acronyme), à côté de la direction, du département et du service, qui
  restent ceux de l'organigramme. L'identité figée à la transmission à la
  DCH (ADR-0314) le garde aussi. Une fiche figée avant ne le porte pas :
  elle garde l'identité de sa transmission, sans projet.

## Conséquences

- L'écran et le PDF suivent une seule règle, la même pour l'accueil, la
  page de l'agent dans « Mon équipe », celle du N+2 et la lecture de la
  DCH.
- Le suivi des évaluations et « Qui évalue qui » ne changent pas : le
  suivi range chaque agent sous sa direction, et « Qui évalue qui » nomme
  son unité sous la direction (ADR-0364).
- La fiche vierge garde ses lignes Direction, Département et Service.
