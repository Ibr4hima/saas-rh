-- L'entretien dans le calendrier Microsoft 365 du N+1 (ADR-0302).
--
-- Les calendriers branchés, l'entretien se met dans le calendrier du N+1,
-- l'agent invité, juste après le geste qui le fixe, le déplace ou l'annule.
-- `calendrier` dit où en est cette mise à jour : à faire, faite, ou en échec
-- (l'invitation est alors partie par courriel, ADR-0301) ; NULL sans
-- calendriers branchés. La réunion garde son identifiant Outlook, la boîte
-- où elle se trouve, son mode, et le lien de la réunion Teams.
SET lock_timeout = '5s';

ALTER TABLE entretiens
  ADD COLUMN calendrier text CHECK (calendrier IN ('a_faire', 'fait', 'echec')),
  ADD COLUMN calendrier_changement text
    CHECK (calendrier_changement IN ('fixe', 'deplace', 'annule')),
  ADD COLUMN calendrier_erreur text CHECK (length(calendrier_erreur) <= 500),
  ADD COLUMN evenement_id text CHECK (length(evenement_id) <= 400),
  ADD COLUMN evenement_organisateur text CHECK (length(evenement_organisateur) <= 320),
  ADD COLUMN evenement_mode text CHECK (evenement_mode IN ('presentiel', 'teams')),
  ADD COLUMN lien_teams text CHECK (length(lien_teams) <= 2000);
CREATE INDEX entretiens_calendrier_a_faire ON entretiens (updated_at)
  WHERE calendrier = 'a_faire';
