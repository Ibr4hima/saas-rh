-- L'intérim d'une unité sans responsable (ADR-0362). Une personne qui a déjà
-- son poste ailleurs couvre l'unité : les agents de l'unité relèvent de
-- cette personne, qui n'en prend pas le poste. Le responsable reste vide ;
-- le poste, les documents et les droits de la tête ne connaissent que le
-- responsable en titre.
SET lock_timeout = '5s';

ALTER TABLE org_units
  ADD COLUMN interim_employee_id uuid REFERENCES employees (id);

-- L'intérim ne vaut que pour une unité sans responsable : désigner un
-- responsable y met fin, dans la même écriture.
ALTER TABLE org_units
  ADD CONSTRAINT org_units_interim_sans_responsable
  CHECK (interim_employee_id IS NULL OR manager_employee_id IS NULL);

-- Jamais au sommet : la Direction Générale a toujours son DG.
ALTER TABLE org_units
  ADD CONSTRAINT org_units_interim_hors_sommet
  CHECK (interim_employee_id IS NULL OR parent_id IS NOT NULL);

-- Un intérim par personne, en plus de son poste.
CREATE UNIQUE INDEX org_units_un_interim_par_personne
  ON org_units (tenant_id, interim_employee_id)
  WHERE interim_employee_id IS NOT NULL AND deleted_at IS NULL;
