# ADR-0303 : « Télécharger » sur l'auto-évaluation transmise : l'aperçu du PDF, puis le fichier

**Statut** : acceptée · 2026-12-07 · complète l'[ADR-0241](0241-valider-l-auto-evaluation.md) et l'[ADR-0285](0285-valider-mon-evaluation-en-haut.md)

## Contexte

Une fois son auto-évaluation transmise, l'agent la relit sur la
plateforme, mais ne la voit plus en PDF : l'aperçu de « Valider »
(ADR-0241) n'existe que pendant la saisie (ADR-0289), et « Télécharger »
n'arrive qu'avec l'évaluation validée (ADR-0269). L'APIX veut que l'agent
puisse consulter la fiche de son auto-évaluation dès sa transmission, puis
l'enregistrer.

## Décision

**Sur « Mon auto-évaluation », une fois transmise, « Télécharger » se place
en haut, à gauche de la date**, dans la place que la coque réserve au geste
de la page (ADR-0285) : en bleu, avec son icône, à la hauteur de la date.
Sous 1 024 px, il descend en tête de la page, à droite, comme les autres
gestes de la barre.

**Le bouton ouvre d'abord la fiche en aperçu**, dans une fenêtre : la
partie de l'agent, celle que « Valider » montrait avant la transmission,
page après page, à la largeur de la fenêtre. Au pied de la fenêtre,
« Télécharger » enregistre le PDF sur le poste, « Fermer » ramène à la
page. Sur téléphone, la fenêtre prend tout l'écran.

**Le PDF se relit à chaque ouverture** : il suit l'auto-évaluation telle
qu'elle est enregistrée, y compris après une reprise et une nouvelle
transmission (ADR-0296).

**Pendant la saisie, rien ne change** : « Valider » montre déjà la fiche en
PDF, et le bouton n'apparaît qu'une fois l'auto-évaluation transmise.

**L'API** : `GET /v1/campagne/auto-evaluation/pdf` sert la partie de
l'agent de sa fiche, à partir de l'auto-évaluation enregistrée ; tant
qu'elle n'est pas transmise, la réponse est un refus (409). La vue de
l'auto-évaluation donne le matricule, pour le nom du fichier.

## Conséquences

- L'agent garde une trace de son auto-évaluation dès sa transmission, sans
  attendre l'évaluation du N+1.
- Le PDF ne porte que ce que l'agent a écrit, avec l'identification de
  l'agent et du N+1 : ni l'évaluation du N+1, ni la partie réservée.
- Le fichier se nomme `auto-evaluation-2026-<matricule>.pdf`, pour ne pas
  se confondre avec la fiche complète (`fiche-entretien-2026-<matricule>.pdf`).
