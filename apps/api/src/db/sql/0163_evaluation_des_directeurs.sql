-- L'évaluation des capacités managériales de la personne qui dirige la
-- direction (ADR-0344) : la dernière partie de l'auto-évaluation, anonyme.
-- Elle remplace l'évaluation des N+1 (ADR-0326, ADR-0328), dont la période
-- et les réponses ne servent plus ; une prochaine migration retirera leurs
-- tables.
--
-- evaluation_des_directeurs_resultats : pour chaque personne évaluée dans
-- l'année, les comptes de ses niveaux, compétence par compétence, chiffrés
-- par l'application (ADR-0328). Une réponse envoyée s'y ajoute et se perd
-- dans le total. C'est tout ce que lit la DCH.
--
-- evaluation_des_directeurs_reponses : pour chaque agent, sa réponse de
-- l'année, d'abord en brouillon, puis envoyée avec la transmission de son
-- auto-évaluation ; l'agent la relit ensuite. Dans la table, l'agent ne
-- figure que par une empreinte à clé, que seule l'application sait
-- recalculer ; la réponse, et la personne évaluée, sont chiffrées pour
-- cette ligne.
--
-- Ni journal d'audit, ni heure, sur ces deux tables : le déclencheur
-- audit_row y noterait l'auteur de chaque réponse, avec ce qu'elle change.
SET lock_timeout = '5s';

CREATE TABLE evaluation_des_directeurs_resultats (
  tenant_id              uuid NOT NULL REFERENCES tenants (id),
  annee                  smallint NOT NULL CHECK (annee BETWEEN 2000 AND 2100),
  directeur_employee_id  uuid NOT NULL REFERENCES employees (id) ON DELETE CASCADE,
  comptes                bytea NOT NULL,
  PRIMARY KEY (tenant_id, annee, directeur_employee_id)
);

ALTER TABLE evaluation_des_directeurs_resultats ENABLE ROW LEVEL SECURITY;
ALTER TABLE evaluation_des_directeurs_resultats FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON evaluation_des_directeurs_resultats
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
GRANT SELECT, INSERT, UPDATE ON evaluation_des_directeurs_resultats TO app_user;

CREATE TABLE evaluation_des_directeurs_reponses (
  tenant_id  uuid NOT NULL REFERENCES tenants (id),
  annee      smallint NOT NULL CHECK (annee BETWEEN 2000 AND 2100),
  empreinte  bytea NOT NULL CHECK (octet_length(empreinte) = 32),
  reponse    bytea NOT NULL,
  envoyee    boolean NOT NULL DEFAULT false,
  PRIMARY KEY (tenant_id, annee, empreinte)
);

ALTER TABLE evaluation_des_directeurs_reponses ENABLE ROW LEVEL SECURITY;
ALTER TABLE evaluation_des_directeurs_reponses FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON evaluation_des_directeurs_reponses
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
GRANT SELECT, INSERT, UPDATE ON evaluation_des_directeurs_reponses TO app_user;
