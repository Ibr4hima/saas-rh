-- L'acronyme d'un projet (ADR-0363) : « PDT/SL », comme « DCH » pour une
-- direction. Le fichier du personnel le donne dans sa colonne « Direction »,
-- et l'import y place les agents du projet. Un département ou un service se
-- désigne toujours par son nom. L'unicité de 0012 vaut pour les deux : un
-- acronyme ne désigne qu'une unité, direction ou projet.
SET lock_timeout = '5s';

ALTER TABLE org_units DROP CONSTRAINT org_units_short_name_direction_only;
ALTER TABLE org_units ADD CONSTRAINT org_units_short_name_direction_ou_projet
  CHECK (short_name IS NULL OR unit_type IN ('direction', 'project'));
