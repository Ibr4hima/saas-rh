# ADR-0327 : Le bouton « Évaluation des N+1 », blanc comme les boutons du bandeau, sans son état ; « Synthèse des évaluations »

**Statut** : acceptée · 2026-12-13 · révise l'[ADR-0326](0326-evaluation-des-n1-anonyme.md)

## Contexte

Sur le bandeau du suivi des évaluations, le bouton « Évaluation des N+1 »
(ADR-0326) était translucide et écrivait son état sous son libellé :
« Fermée », « Ouverte jusqu'au … ». L'APIX le veut comme les autres boutons
posés sur le bleu, « Continuer mon auto-évaluation » par exemple, et sans
ce texte. La fenêtre « Évaluer les N+1 » perd aussi sa phrase
d'introduction, et le bouton « Synthèse » de la barre dit en entier ce
qu'il ouvre.

## Décision

**Le bouton.** Il prend le style des boutons du bandeau (ADR-0227) : blanc,
le libellé en bleu de la charte, l'icône à sa gauche. L'icône reste le
cadenas, fermé, puis ouvert pendant l'évaluation. L'état ne s'écrit plus :
le cadenas le montre, la fenêtre le détaille, et les lecteurs d'écran
l'entendent encore dans le nom du bouton.

**La fenêtre.** Elle commence par l'état de l'évaluation quand il y en a
un : « Ouverture programmée le … », « Ouverte depuis le … », ou la dernière
ouverture, puis les champs. La phrase sur l'anonymat n'y figure plus ;
l'agent la lit sur sa propre page. Le bouton principal dit « Ouvrir » dès
que l'ouverture choisie est passée, et « Programmer » sinon, sans attendre
que la fermeture soit remplie.

**« Synthèse des évaluations ».** Sur le suivi, le bouton de la barre
réservé à la personne qui dirige la DCH s'appelle désormais « Synthèse des
évaluations », comme la page qu'il ouvre.

## Conséquences

- Une évaluation programmée garde le cadenas fermé : son ouverture se lit
  dans la fenêtre.
