# ADR-0400 : Deux risques connus, gardés en connaissance de cause

**Statut** : acceptée · 2026-12-17

## Contexte

L'audit de production a posé quatre décisions à la direction de projet.
Deux ont changé la plateforme : le compte d'administration limité aux
réglages (ADR-0398), la clé d'accès obligatoire (ADR-0399). Les deux autres
gardent l'existant. Elles s'écrivent ici, avec ce qu'elles laissent
ouvert, pour qu'aucun audit ne les redécouvre comme des oublis.

## Décision

**L'« Évaluation des Directeurs » reste affichée dès la première réponse**
(ADR-0349). Le risque, connu : cette évaluation part avec l'auto-évaluation ;
la synthèse en montre les comptes dès la première réponse, et le suivi
montre qui vient de transmettre son auto-évaluation. En regardant l'un puis
l'autre, la personne qui dirige la DCH peut retrouver la réponse d'une
personne. Écartés : un seuil de réponses avant tout affichage, une
publication par lots, une publication à la clôture.

**La durée des sessions ne change pas** : 72 heures sans activité, 30 jours
au plus, et une session qui survit à la fermeture du navigateur, pour tous
les comptes. Le risque, connu : un poste laissé ouvert, ou un cookie volé,
garde l'accès jusque-là. Il est réduit pour les comptes d'administration et
de la DCH, qui n'ouvrent leurs pages qu'avec une session de leur clé
d'accès (ADR-0399). Écarté : 30 minutes sans activité et 12 heures au plus
pour ces comptes, avec une session fermée avec le navigateur.

## Conséquences

- La promesse d'anonymat de l'« Évaluation des Directeurs » tient pour la
  base de données (comptes chiffrés, sans heure ni journal, ADR-0328) et
  pour les autres lecteurs ; elle ne tient pas face à qui lit à la fois la
  synthèse et le suivi. L'annonce faite aux agents doit en tenir compte.
- Revenir sur l'une ou l'autre décision demande un nouvel ADR ; les
  variantes écartées sont décrites ci-dessus.
