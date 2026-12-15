-- Le projet, quatrième type d'unité (ADR-0361) : au même étage qu'un
-- service, sous une direction ou sous un département, que dirige un chef
-- ou une cheffe de projet. La règle des rattachements vit dans les
-- contrats (ORG_UNIT_PARENT_TYPES) ; la base n'admet que le type.
SET lock_timeout = '5s';

ALTER TABLE org_units DROP CONSTRAINT org_units_unit_type_check;
ALTER TABLE org_units ADD CONSTRAINT org_units_unit_type_check
  CHECK (unit_type IN ('direction', 'department', 'service', 'project'));
