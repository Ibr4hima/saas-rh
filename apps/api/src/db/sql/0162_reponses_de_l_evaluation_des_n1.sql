-- Les réponses à l'évaluation des N+1 (ADR-0328), rangées pour que
-- personne ne sache qui a répondu quoi : ni la DCH, ni le N+1, ni qui lit
-- la base.
--
-- evaluation_des_n1_resultats : pour chaque N+1 évalué dans l'année, les
-- comptes de ses niveaux, compétence par compétence, chiffrés par
-- l'application. Une réponse s'ajoute aux comptes et ne laisse aucune
-- ligne à elle : ni identifiant, ni heure, ni auteur.
--
-- evaluation_des_n1_participations : qui a déjà répondu dans l'année, pour
-- ne pas répondre deux fois. L'agent n'y figure que par une empreinte à
-- clé, que seule l'application sait recalculer.
--
-- Pas de journal d'audit sur ces deux tables : le déclencheur audit_row
-- y noterait l'auteur de chaque réponse, avec ce qu'elle change.
SET lock_timeout = '5s';

CREATE TABLE evaluation_des_n1_resultats (
  tenant_id       uuid NOT NULL REFERENCES tenants (id),
  annee           smallint NOT NULL CHECK (annee BETWEEN 2000 AND 2100),
  n1_employee_id  uuid NOT NULL REFERENCES employees (id) ON DELETE CASCADE,
  comptes         bytea NOT NULL,
  PRIMARY KEY (tenant_id, annee, n1_employee_id)
);

ALTER TABLE evaluation_des_n1_resultats ENABLE ROW LEVEL SECURITY;
ALTER TABLE evaluation_des_n1_resultats FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON evaluation_des_n1_resultats
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
GRANT SELECT, INSERT, UPDATE ON evaluation_des_n1_resultats TO app_user;

CREATE TABLE evaluation_des_n1_participations (
  tenant_id  uuid NOT NULL REFERENCES tenants (id),
  annee      smallint NOT NULL CHECK (annee BETWEEN 2000 AND 2100),
  empreinte  bytea NOT NULL CHECK (octet_length(empreinte) = 32),
  PRIMARY KEY (tenant_id, annee, empreinte)
);

ALTER TABLE evaluation_des_n1_participations ENABLE ROW LEVEL SECURITY;
ALTER TABLE evaluation_des_n1_participations FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON evaluation_des_n1_participations
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
GRANT SELECT, INSERT ON evaluation_des_n1_participations TO app_user;
