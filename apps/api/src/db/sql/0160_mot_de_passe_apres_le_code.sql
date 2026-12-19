-- La connexion par code mène au mot de passe (ADR-0321).
--
-- Le code juste n'ouvre plus la session : il marque la connexion en cours,
-- qui attend alors le mot de passe à créer, ou à changer quand il a été
-- oublié. La session s'ouvre une fois le mot de passe enregistré.
SET lock_timeout = '5s';

ALTER TABLE connexions_en_attente ADD COLUMN code_verifie_le timestamptz;
