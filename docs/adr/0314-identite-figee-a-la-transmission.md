# ADR-0314 : La fiche fige l'identité de l'agent le jour de sa transmission à la DCH

**Statut** : acceptée · 2026-12-08 · complète l'[ADR-0313](0313-fiches-d-evaluation-au-dossier.md)

## Contexte

La fiche d'évaluation et son PDF présentent l'agent : son nom, son
matricule, son poste, sa catégorie, sa direction, son département, son
service, son N+1 et son ancienneté dans le poste. Ces données se lisaient
au jour de la lecture. Une fiche de 2026 rouverte en 2028 aurait montré le
poste et la direction de 2028, et une ancienneté comptée jusqu'en 2028.

Les signatures gardaient déjà le poste du jour de leur geste : le N+1 qui
transmet l'évaluation, le N+2, et le N+1 qui transmet la fiche à la DCH
(ADR-0221, ADR-0289). Le contenu de la fiche (auto-évaluation, évaluation,
partie réservée, commentaires) est enregistré tel quel.

## Décision

**Le jour où la fiche part à la DCH, l'identité de l'agent s'y fige** : le
nom, le matricule, le poste, la catégorie, la direction et son abrégé, le
département, le service, l'adresse professionnelle, le N+1, et le début du
poste. L'ancienneté se compte jusqu'à ce jour.

La fiche transmise se lit ensuite avec cette identité, partout : la
lecture et le PDF de la DCH, au suivi comme au dossier de l'agent
(ADR-0313), la fiche que le N+1 et le N+2 ouvrent et leurs PDF, et le PDF
de l'agent. Une mutation, un autre N+1 ou une réorganisation après la
transmission ne la changent plus. Avant la transmission, la fiche suit
l'organigramme du jour, comme avant.

**Les fiches transmises avant cette version** se figent au passage suivant
de la veille, chaque minute, avec les données de ce jour-là.

**La remise à zéro** (ADR-0270, ADR-0271) efface aussi l'identité figée :
la fiche se figera de nouveau à sa prochaine transmission.

L'identité figée est enregistrée dans la fiche (`identite_figee`,
migration 0158). L'API ne change pas.

## Conséquences

- La fiche d'une année reste celle de cette année : la DCH la relit à
  l'identique les années suivantes, avec son PDF.
- Les écrans qui présentent la personne aujourd'hui (l'accueil, les cartes
  de « Mon équipe », la liste du personnel) suivent toujours l'organigramme
  du jour.
