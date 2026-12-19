# ADR-0422 : La partie réservée se remplit avec l'évaluation, avant la transmission pour signature

**Statut** : acceptée · 2026-12-18 · révise l'[ADR-0356](0356-partie-reservee-apres-la-transmission.md) pour le moment de la partie réservée, l'[ADR-0357](0357-formations-sans-justification.md) pour sa note, et l'[ADR-0417](0417-parcours-de-signature.md) pour la signature du N+1

## Contexte

Depuis l'ADR-0356, le N+1 transmet l'évaluation pour signature, puis
remplit la partie strictement réservée à la hiérarchie, hors de la présence
de l'agent. Depuis l'ADR-0417, il la valide ensuite d'un bouton, « Valider
la partie réservée » : c'est sa signature de la fiche, et la fiche
n'avance qu'après elle.

La DCH trouve ce parcours peu intuitif : l'évaluation transmise, le N+1
peut oublier la partie réservée, et la fiche reste bloquée. Elle demande de
revenir à la saisie d'avant l'ADR-0356 : le N+1 remplit la partie réservée
en même temps que l'évaluation.

## Décision

**1. La partie réservée fait partie de la saisie de l'évaluation.** Sur la
page de l'agent, la fiche du N+1 enchaîne les préoccupations et les souhaits
de l'agent, la confirmation de l'entretien, puis la partie réservée : la
compréhension et la tenue du poste, et le bilan général du N+1. L'entretien
ferme toujours ce qui se fait devant l'agent ; la partie réservée vient
après, et s'enregistre seule avec le reste de l'évaluation (ADR-0280). Tant
qu'elle n'est pas complète, une note en tête le rappelle : « L'agent ne
voit jamais cette partie : remplissez-la hors de sa présence, avant de
transmettre pour signature. »

**2. « Transmettre pour signature » l'attend complète.** Ce qui manque à la
transmission compte, après l'entretien, la compréhension du poste, la tenue
du poste et le bilan général, en une phrase au moins (ADR-0320). Le bouton
reste grisé et, touché, dit ce qui manque (ADR-0394). Le serveur refuse une
transmission incomplète (422, `campagne.evaluation_incomplete`).

**3. L'agent ne la voit toujours pas.** L'aperçu de « Valider » reste la
fiche que l'agent signera, sans la partie réservée (ADR-0356). La fenêtre
de transmission garde le texte de l'APIX et ajoute : « Elle ne pourra plus
être modifiée, partie réservée comprise. »

**4. La transmission vaut la signature du N+1.** Elle valide la partie
réservée du même geste : la partie réservée ne change plus, et le bouton
« Valider la partie réservée » n'apparaît plus. À la validation de l'agent,
la fiche part d'elle-même au N+2 si le N+1 l'a choisi, sinon à la DCH
(ADR-0417). La case du N+2 dit : « Une fois la fiche validée par l'agent.
Sinon, elle part directement à la DCH. » Sur le PDF, la signature du N+1
prend toujours le jour de la validation de l'agent, qui clôt la fiche
(ADR-0417).

**5. Le courriel de la validation de l'agent** dit au N+1 où la fiche est
partie : « La fiche est partie au N+2 pour ses commentaires. » ou « La
fiche a été transmise à la DCH. ».

## Les fiches déjà transmises

Une fiche transmise pour signature avant cette décision, sans sa partie
réservée validée, garde le parcours de l'ADR-0417 : le N+1 remplit la
partie réservée après la transmission, avec la note de l'ADR-0357, puis la
valide au bas de la page. Les routes `PUT /campagne/equipe/:id/reservee` et
`POST /campagne/equipe/:id/reservee/validation` ne servent plus qu'à elles.

## Conséquences

- Pas de migration : la transmission écrit `reservee_validee_le`, la
  colonne de l'ADR-0417.
- Le suivi de la DCH passe, à la transmission, à « En attente de l'agent
  pour validation ». « En attente du N+1 pour validation » et « En attente
  de l'agent et du N+1 pour validation » ne concernent plus que les fiches
  transmises avant.
- La campagne simulée suit le même parcours : signée du N+1 à la
  transmission, une fiche en chemin attend l'agent ; validée de l'agent,
  elle est partie.
