-- Le parcours de signature (ADR-0417). Le N+1 choisit, en transmettant
-- l'évaluation pour signature, que la fiche passe ensuite par le N+2
-- (n2_apres_signature) ; elle ne lui parvient qu'une fois signée par
-- l'agent et par le N+1, qui signe en validant la partie réservée
-- (reservee_validee_le). Sans passage par le N+2, elle part alors seule à
-- la DCH.
SET lock_timeout = '5s';

ALTER TABLE fiches_entretien
  ADD COLUMN n2_apres_signature boolean NOT NULL DEFAULT false,
  ADD COLUMN reservee_validee_le timestamptz;

-- Les fiches envoyées au N+2 par la règle d'avant (ADR-0278) passent par
-- le N+2. Celles qu'il n'a ni commentées, ni rendues par une reprise, et
-- qui ne sont pas à la DCH, lui parviendront après les deux signatures :
-- ses commentaires en brouillon restent.
UPDATE fiches_entretien SET n2_apres_signature = true WHERE envoyee_n2_le IS NOT NULL;

UPDATE fiches_entretien
   SET envoyee_n2_le = NULL
 WHERE n2_apres_signature
   AND commentaires_n2_transmis_le IS NULL AND reprise_n2_le IS NULL
   AND transmise_dch_le IS NULL;

-- Les fiches déjà parties à la DCH sans passer par le N+2 : le N+2 de leur
-- N+1, en activité, en garde la copie finale, comme toute fiche qui part
-- désormais (ADR-0417).
UPDATE fiches_entretien f
   SET envoyee_n2_a = (
         SELECT n2.id
           FROM employees n1
           LEFT JOIN fiches_entretien f1 ON f1.employee_id = n1.id AND f1.annee = f.annee
           JOIN employees n2 ON n2.id = COALESCE(f1.evaluateur_employee_id, n1.manager_employee_id)
                            AND n2.status = 'active' AND n2.id <> f.employee_id
          WHERE n1.id = f.transmise_dch_par
            AND NOT EXISTS (SELECT 1 FROM agents_non_evalues x
                             WHERE x.employee_id = n2.id AND x.annee = f.annee))
 WHERE f.transmise_dch_le IS NOT NULL AND f.envoyee_n2_a IS NULL;
