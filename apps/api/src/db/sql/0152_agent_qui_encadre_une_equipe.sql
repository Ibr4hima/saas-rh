-- Les compétences managériales (ADR-0295) : quand l'agent encadre une
-- équipe, au moins une personne dans sa liste « Mon équipe », sa grille
-- compte cinq compétences de plus. La réponse se fige ici quand le N+1
-- transmet l'évaluation ; avant, elle suit l'équipe d'aujourd'hui. Une
-- évaluation transmise avant cette colonne la laisse vide et garde la
-- grille commune.
SET lock_timeout = '5s';

ALTER TABLE fiches_entretien ADD COLUMN encadre_une_equipe boolean;
