-- Les objectifs corrigés en cours de campagne (ADR-0441). Un nouvel import
-- des objectifs compare la fiche objectif par objectif : un objectif ajouté
-- sur une fiche dont l'auto-évaluation est déjà transmise la rend à
-- l'agent, qui note seulement les nouveaux objectifs (objectifs_a_noter),
-- puis la fiche refait son parcours, tout le reste gardé. Le jour de la
-- correction (objectifs_corriges_le) le dit au suivi de la DCH, et change
-- la version des saisies : une page restée ouverte pendant l'import ne
-- réécrit pas la fiche, elle demande de recharger (ADR-0395). Les dates du
-- parcours d'avant la correction restent à l'historique
-- (avant_la_correction) : la plus ancienne de chaque étape, quand
-- plusieurs corrections se suivent.
SET lock_timeout = '5s';

ALTER TABLE fiches_entretien
  ADD COLUMN objectifs_corriges_le timestamptz,
  ADD COLUMN objectifs_a_noter jsonb
    CHECK (objectifs_a_noter IS NULL OR jsonb_typeof(objectifs_a_noter) = 'array'),
  ADD COLUMN avant_la_correction jsonb
    CHECK (avant_la_correction IS NULL OR jsonb_typeof(avant_la_correction) = 'object');
