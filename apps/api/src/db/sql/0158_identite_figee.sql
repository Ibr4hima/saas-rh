-- L'identité de l'agent sur sa fiche, figée le jour où la fiche part à la
-- DCH (ADR-0314) : son nom, son matricule, son poste, sa catégorie, sa
-- direction, son département, son service, son N+1, et le jour où son poste
-- a commencé, d'où l'ancienneté. La fiche d'une année reste celle de cette
-- année, même après une mutation. NULL : pas encore transmise ; une fiche
-- transmise avant cette colonne se fige au passage suivant de la veille.
SET lock_timeout = '5s';

ALTER TABLE fiches_entretien ADD COLUMN identite_figee jsonb;
