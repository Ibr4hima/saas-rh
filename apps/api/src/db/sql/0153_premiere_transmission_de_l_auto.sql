-- La reprise de l'auto-évaluation (ADR-0296) : transmise, l'agent peut la
-- reprendre et la transmettre à nouveau. Le jour de la première
-- transmission se garde ici : la date de l'entretien ne tombe pas avant lui
-- (ADR-0265), et une reprise ne le repousse pas. Vide, c'est la
-- transmission en cours qui compte.
SET lock_timeout = '5s';

ALTER TABLE fiches_entretien ADD COLUMN auto_premiere_transmission_le timestamptz;
