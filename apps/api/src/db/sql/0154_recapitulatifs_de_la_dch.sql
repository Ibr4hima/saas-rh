-- Le récapitulatif quotidien de la DCH (ADR-0300) : du lundi au vendredi,
-- à 16 h, le nombre de fiches d'évaluation transmises à la DCH depuis le
-- récapitulatif précédent.
--
-- Une ligne par organisation et par jour, inscrite par la veille quand elle
-- fait le récapitulatif, même sans fiche : elle ne le fait qu'une fois, même
-- avec plusieurs instances, et le suivant part de son heure de fin. La ligne
-- est elle-même la trace : pas de déclencheur d'audit, comme les courriels.
SET lock_timeout = '5s';

CREATE TABLE recapitulatifs_dch (
  id          uuid PRIMARY KEY,
  tenant_id   uuid NOT NULL REFERENCES tenants (id),
  jour        date NOT NULL,
  -- La fin de la période comptée : ce jour-là à 16 h.
  jusqua      timestamptz NOT NULL,
  fiches      integer NOT NULL CHECK (fiches >= 0),
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT recapitulatifs_dch_un_par_jour UNIQUE (tenant_id, jour)
);

ALTER TABLE recapitulatifs_dch ENABLE ROW LEVEL SECURITY;
ALTER TABLE recapitulatifs_dch FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON recapitulatifs_dch
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
GRANT SELECT, INSERT ON recapitulatifs_dch TO app_user;
