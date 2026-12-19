-- L'entretien d'évaluation, fixé par le N+1 avec l'agent (ADR-0301) : le
-- jour, l'heure, la durée, en présentiel (et où) ou sur Microsoft Teams.
--
-- Un par fiche : le N+1 le déplace ou l'annule sur la même ligne ; fixé à
-- nouveau après une annulation, il la reprend. `version` compte les
-- changements : l'invitation envoyée pour le calendrier porte ce numéro,
-- pour que la dernière remplace les précédentes.
SET lock_timeout = '5s';

CREATE TABLE entretiens (
  id               uuid PRIMARY KEY,
  tenant_id        uuid NOT NULL REFERENCES tenants (id),
  fiche_id         uuid NOT NULL REFERENCES fiches_entretien (id) ON DELETE CASCADE,
  debut            timestamptz NOT NULL,
  duree            smallint NOT NULL CHECK (duree IN (30, 45, 60, 90, 120)),
  mode             text NOT NULL CHECK (mode IN ('presentiel', 'teams')),
  lieu             text CHECK (lieu IS NULL OR length(lieu) BETWEEN 1 AND 200),
  -- Le N+1 qui l'a fixé, et qui l'organise.
  par_employee_id  uuid NOT NULL REFERENCES employees (id) ON DELETE CASCADE,
  version          integer NOT NULL DEFAULT 0 CHECK (version >= 0),
  annule_le        timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT entretiens_un_par_fiche UNIQUE (fiche_id),
  CONSTRAINT entretiens_lieu_en_presentiel CHECK (mode <> 'presentiel' OR lieu IS NOT NULL)
);
CREATE INDEX entretiens_par ON entretiens (par_employee_id);

ALTER TABLE entretiens ENABLE ROW LEVEL SECURITY;
ALTER TABLE entretiens FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON entretiens
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
CREATE TRIGGER entretiens_audit
  AFTER INSERT OR UPDATE OR DELETE ON entretiens
  FOR EACH ROW EXECUTE FUNCTION audit_row();
GRANT SELECT, INSERT, UPDATE ON entretiens TO app_user;
