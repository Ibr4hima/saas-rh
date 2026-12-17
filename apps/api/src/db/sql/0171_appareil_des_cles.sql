-- L'appareil d'une clé d'accès (ADR-0405) : son système et son navigateur
-- au moment de la créer (« iPhone · Safari »), tirés de l'en-tête du
-- navigateur. Une aide pour reconnaître la clé d'un appareil perdu dans la
-- liste du compte, rien de plus : l'en-tête se falsifie, il ne sert à
-- aucune décision. Les clés d'avant restent sans appareil.
SET lock_timeout = '5s';

ALTER TABLE cles_d_acces ADD COLUMN appareil text
  CONSTRAINT cles_d_acces_appareil CHECK (char_length(appareil) BETWEEN 1 AND 80);
