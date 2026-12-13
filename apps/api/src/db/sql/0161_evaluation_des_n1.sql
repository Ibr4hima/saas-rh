-- L'évaluation des N+1 (ADR-0326) : pendant une période que la personne
-- qui dirige la DCH ouvre depuis le suivi des évaluations, chaque agent de
-- la campagne qui a un N+1 dans l'organigramme l'évalue, de façon anonyme.
--
-- Ici, la période seulement : une par année de campagne, à la minute près.
-- La fermer avant la fin avance sa fermeture ; annuler une ouverture
-- programmée retire la ligne. Les réponses viendront avec les questions,
-- dans des tables qui ne garderont pas qui a répondu.
SET lock_timeout = '5s';

CREATE TABLE evaluation_des_n1_periodes (
  id          uuid PRIMARY KEY,
  tenant_id   uuid NOT NULL REFERENCES tenants (id),
  annee       smallint NOT NULL CHECK (annee BETWEEN 2000 AND 2100),
  ouverture   timestamptz NOT NULL,
  fermeture   timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT evaluation_des_n1_periodes_une_par_annee UNIQUE (tenant_id, annee),
  CONSTRAINT evaluation_des_n1_periodes_dans_l_ordre CHECK (ouverture <= fermeture)
);

ALTER TABLE evaluation_des_n1_periodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE evaluation_des_n1_periodes FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON evaluation_des_n1_periodes
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
CREATE TRIGGER evaluation_des_n1_periodes_audit
  AFTER INSERT OR UPDATE OR DELETE ON evaluation_des_n1_periodes
  FOR EACH ROW EXECUTE FUNCTION audit_row();
GRANT SELECT, INSERT, UPDATE, DELETE ON evaluation_des_n1_periodes TO app_user;
