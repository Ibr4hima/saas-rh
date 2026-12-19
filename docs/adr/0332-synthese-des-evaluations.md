# ADR-0332 : La synthèse des évaluations : compétences, écarts, avis sur les N+1, agents à valoriser et à accompagner

**Statut** : acceptée · 2026-12-13 · complète les ADR [0326](0326-evaluation-des-n1-anonyme.md) et [0327](0327-bouton-evaluation-des-n1-du-bandeau.md)

## Contexte

Le bouton « Synthèse des évaluations » du suivi ouvrait une page d'attente
(ADR-0326, ADR-0327). La personne qui dirige la DCH veut y lire l'année
d'un coup d'œil : le niveau des compétences de la grille « Évaluation des
compétences et des performances », l'écart entre la note que les agents se
donnent et celle du N+1, le niveau des N+1 et la façon dont leurs agents
les voient, les cadres face aux non-cadres, les agents qui se démarquent et
les agents à accompagner.

## Décision

**Les données.** `GET /campagne/dch/synthese`, pour la personne qui dirige
la DCH seulement ; les autres membres de la DCH reçoivent une erreur 403
`campagne.synthese_reservee`. La réponse porte :

- chaque fiche de l'année transmise à la DCH, avec l'identité figée le jour
  de sa transmission (ADR-0314) : la note obtenue chez le N+1 et ses parts,
  la même note calculée sur l'auto-évaluation (`noteDeLAgent` : mêmes parts,
  mêmes poids, sans l'arrondi à 50, qui n'appartient qu'au N+1), et le
  niveau de chaque compétence de la grille, chez l'agent et chez le N+1 ;
- les comptes de l'évaluation des N+1, N+1 par N+1, une fois l'évaluation
  fermée, et rien avant (ADR-0330). Ils se déchiffrent à leur place et ne
  disent jamais qui a répondu.

La page fait les calculs : filtrer ne redemande rien au serveur.

**La page**, de haut en bas :

1. Les repères de l'année : agents à évaluer, fiches transmises, N+1
   évalués, évaluations des N+1 reçues.
2. Une ligne de filtres, la direction et le personnel (tous, cadres,
   non-cadres), que suivent les graphiques. Les directions se comparent
   toutes, quelle que soit la direction choisie ; les cadres et les
   non-cadres aussi, quel que soit le personnel choisi.
3. Quatre grands nombres : la note obtenue moyenne, la moyenne de
   l'auto-évaluation, leur écart, et la part des fiches dont les objectifs
   sont atteints (50 et plus).
4. « Évaluation des compétences et des performances » : chaque compétence
   en barre divergente, À améliorer et Non acceptable à gauche du centre,
   Satisfaisant et Excellent à droite, de la mieux notée à la moins bien
   notée par le N+1, avec la moyenne du N+1, celle de l'auto-évaluation et
   leur écart. Les capacités managériales viennent à part.
5. « Auto-évaluation et évaluation du N+1 » : chaque fiche en un point,
   l'auto-évaluation en abscisse, le N+1 en ordonnée, la diagonale pour la
   même note ; un point ouvre la fiche. À côté, l'écart partie par partie,
   et combien d'agents se notent plus haut, s'accordent à 5 points près ou
   se notent plus bas.
6. « L'avis des agents sur leur N+1 » : les sept compétences, tous N+1
   réunis, puis chaque N+1, avec la moyenne de ses évaluations et la note
   de ses capacités managériales sur sa propre fiche. Avant la fermeture,
   la section dit quand elle s'affichera.
7. « Cadres et non-cadres » : pour chaque groupe, les trois moyennes, les
   notes obtenues rangées par niveau, et l'écart partie par partie.
8. « Par direction » : la moyenne du N+1 pour la note obtenue et pour
   chacune des dix compétences, direction par direction, chaque case dans
   la couleur du niveau le plus proche.
9. « À valoriser » : une note obtenue de 87,5 et plus. « À accompagner » :
   une note sous 62,5, des objectifs non atteints ou une compétence non
   acceptable, avec la raison et les compétences à travailler. Chaque nom
   ouvre la fiche.

**Les seuils.** Une note sur 100 se range au niveau le plus proche : A dès
87,5, B dès 62,5, C dès 37,5, D en dessous, à mi-chemin des points de
chaque lettre (ADR-0322). Les écarts se calculent sur les notes telles
qu'elles s'affichent, au dixième, pour que la soustraction se vérifie à
l'œil.

**Les couleurs.** Une échelle à quatre paliers, réservée aux graphiques
(`--tg-chart-a` à `--tg-chart-d`, de jour et de nuit) : deux bleus pour
Excellent et Satisfaisant, deux oranges pour À améliorer et Non
acceptable, le plus soutenu aux extrêmes. Les pastilles des niveaux ne
conviennent pas aux marques : leur vert et leur olive se confondent pour
un œil daltonien. L'échelle est passée au validateur de palette, de jour
comme de nuit. Les nombres restent dans les encres du texte. Chaque
graphique répond au survol et au clavier par une infobulle, et a sa vue en
tableau.

## Conséquences

- La synthèse ne lit que les fiches transmises à la DCH : une fiche qui
  n'y est pas encore n'y compte pas.
- Une fiche transmise avant que l'auto-évaluation ne porte les compétences
  (ADR-0297) n'a pas de note d'agent : elle compte dans la moyenne du N+1,
  pas dans celle de l'auto-évaluation.
- Les réponses d'un N+1 évalué par un agent unique se lisent telles
  quelles, ce que l'APIX a accepté (ADR-0330).
- Les seuils de 87,5, de 62,5 et de 5 points sont des choix de la page :
  ils se changent sans toucher aux données.
