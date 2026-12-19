-- La campagne de l'année réinitialisée depuis l'administration (ADR-0455).
-- Comme la commande pnpm campagne:reinitialiser sans --agent (ADR-0270),
-- le bouton efface aussi l'évaluation des capacités managériales de
-- l'année (ADR-0344) : les réponses des agents, brouillons compris, et les
-- comptes de chaque personne évaluée. L'application peut désormais effacer
-- ces lignes, dans son organisation seulement : la RLS de 0163 vaut pour
-- DELETE comme pour le reste.
SET lock_timeout = '5s';

GRANT DELETE ON evaluation_des_directeurs_resultats TO app_user;
GRANT DELETE ON evaluation_des_directeurs_reponses TO app_user;
