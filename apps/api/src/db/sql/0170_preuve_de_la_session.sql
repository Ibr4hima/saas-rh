-- Ce qui a ouvert chaque session (ADR-0399) : la clé d'accès ; le courriel
-- (le code ou le lien reçu, puis le mot de passe) ; ou le mot de passe seul.
-- Un compte d'administration ou de la DCH n'ouvre ses pages qu'avec une
-- session ouverte par sa clé d'accès ; une session venue du courriel lui
-- sert à la créer. Les sessions d'avant restent sans preuve : pour ces
-- comptes, elles valent le mot de passe seul.
SET lock_timeout = '5s';

ALTER TABLE sessions ADD COLUMN preuve text
  CONSTRAINT sessions_preuve CHECK (preuve IN ('cle', 'courriel', 'mot_de_passe'));
