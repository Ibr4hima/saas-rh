-- Les commentaires de l'agent sur son évaluation (ADR-0294) : à la
-- validation, l'agent répond d'abord oui ou non à « Souhaitez-vous ajouter
-- des commentaires à votre évaluation ? », puis, sur un oui, les écrit. Le
-- brouillon se garde ici tant que l'évaluation n'est pas validée ; validée,
-- la réponse ne change plus.
SET lock_timeout = '5s';

ALTER TABLE fiches_entretien ADD COLUMN commentaires_agent jsonb;
