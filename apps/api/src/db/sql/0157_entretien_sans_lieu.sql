-- Le lieu de l'entretien : en présentiel ou en réunion Teams, au choix du
-- N+1, sans rien à saisir (ADR-0305). Un entretien en présentiel n'a plus
-- de lieu écrit ; ceux qui en ont un le gardent.
SET lock_timeout = '5s';

ALTER TABLE entretiens DROP CONSTRAINT entretiens_lieu_en_presentiel;
