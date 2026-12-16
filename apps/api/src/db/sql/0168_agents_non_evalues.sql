-- Les agents qu'on n'évalue pas cette année (ADR-0365) : toujours à
-- l'APIX, mais absents une bonne part de l'année (disponibilité, arrêt
-- maladie). Une fois la case de « Qui évalue qui » décochée, la personne ne
-- s'auto-évalue pas, personne ne l'évalue, et son compte ne s'ouvre pas
-- pendant la campagne. Par défaut, tout le personnel est évalué : la table ne garde
-- que les exceptions, année par année. Le journal d'audit dit qui a décoché
-- qui, et quand.
SET lock_timeout = '5s';

CREATE TABLE agents_non_evalues (
  id           uuid PRIMARY KEY,
  tenant_id    uuid NOT NULL REFERENCES tenants (id),
  annee        smallint NOT NULL CHECK (annee BETWEEN 2000 AND 2100),
  employee_id  uuid NOT NULL REFERENCES employees (id) ON DELETE CASCADE,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT agents_non_evalues_un_par_annee UNIQUE (tenant_id, annee, employee_id)
);
CREATE INDEX agents_non_evalues_agent ON agents_non_evalues (employee_id, annee);

ALTER TABLE agents_non_evalues ENABLE ROW LEVEL SECURITY;
ALTER TABLE agents_non_evalues FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON agents_non_evalues
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
CREATE TRIGGER agents_non_evalues_audit
  AFTER INSERT OR UPDATE OR DELETE ON agents_non_evalues
  FOR EACH ROW EXECUTE FUNCTION audit_row();
GRANT SELECT, INSERT, DELETE ON agents_non_evalues TO app_user;
