# ADR-0329 : Évaluer son N+1 se reprend : un brouillon dans le navigateur, et le questionnaire sans phrase d'introduction

**Statut** : acceptée · 2026-12-13 · révise l'[ADR-0328](0328-questions-de-l-evaluation-des-n1.md)

## Contexte

L'APIX veut que l'évaluation de son N+1 s'enregistre au fur et à mesure,
comme l'auto-évaluation : on commence, on quitte, on revient, et on
retrouve ce qu'on avait coché. L'ADR-0328 ne gardait rien avant l'envoi.

Elle ne veut plus non plus des deux phrases du questionnaire : « Pour
chaque compétence, choisissez la phrase qui décrit le mieux votre N+1. »
sous le titre, et « Rien ne s'enregistre avant l'envoi. Une fois envoyée,
votre évaluation ne se modifie plus. » dans la barre du bas. Et la phrase
de l'encadré sur l'anonymat « Les résultats ne se lisent que regroupés, à
partir de trois réponses. » ne se comprenait pas. Enfin, la fenêtre de
confirmation doit dire autrement que l'évaluation part sans le nom de
l'agent.

## Décision

**Un brouillon dans le navigateur.** Chaque choix s'enregistre aussitôt
dans le navigateur, au nom du compte et de l'année, avec les autres copies
des saisies de la campagne (ADR-0280, ADR-0291). En revenant sur la page,
même après avoir fermé le navigateur, l'agent retrouve ses choix ; la
barre du bas dit « Brouillon enregistré sur cet appareil à 14 h 32 », ou
« le 12 décembre à 9 h » un autre jour. Le brouillon s'efface à l'envoi, à
la déconnexion, quand un autre compte se connecte dans ce navigateur, et
au bout de trente jours.

**Aucun brouillon sur le serveur.** C'est la règle de l'ADR-0326. Un
brouillon au nom de l'agent dirait ce que l'agent pense de son N+1, à qui
peut lire la base avec la clé de l'application, et en laisserait la trace
dans les sauvegardes. Le brouillon ne suit donc pas l'agent d'un appareil
à l'autre : commencé sur un ordinateur, il ne se retrouve pas sur un
téléphone.

**Le questionnaire.** Sous le titre « Compétences managériales », il ne
reste que l'échelle, de A Excellent à D Non acceptable. La barre du bas
porte l'état du brouillon et « Envoyer mon évaluation ».

**L'anonymat, dit simplement.** L'encadré dit maintenant : « Votre
évaluation est enregistrée sans votre nom : ni votre N+1 ni la DCH ne
peuvent savoir ce que vous avez répondu. La DCH ne verra que le total des
réponses reçues pour votre N+1, et seulement s'il y en a au moins trois. »,
puis la fermeture. C'est la règle de la synthèse (ADR-0328) : avec une ou
deux réponses, le total trahirait qui a répondu quoi.

**La confirmation.** La fenêtre dit : « Votre évaluation de … sera envoyée
anonymement. Elle ne pourra plus être modifiée. », avec le nom du N+1.

## Conséquences

- La fenêtre de confirmation reste le seul endroit qui dit qu'une
  évaluation envoyée ne se modifie plus.
- Quitter la page ne demande plus de confirmation : rien ne s'y perd.
- Une évaluation fermée avant l'envoi garde son brouillon : il revient si
  elle rouvre.
- Sur un poste partagé, la déconnexion efface le brouillon : la personne
  suivante ne le trouve pas.
