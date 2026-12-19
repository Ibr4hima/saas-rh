-- Les noms de famille s'écrivent en capitales, partout (ADR-0360) : « Dia »
-- devient DIA, « Cissé » CISSÉ, accents gardés. La base y veille elle-même :
-- chaque écriture d'un nom, d'où qu'elle vienne (fiche, import, invitation,
-- inscription, script), le passe en capitales. Puis les noms déjà
-- enregistrés s'y mettent ; leur graphie d'avant reste au journal d'audit
-- des personnes.
--
-- upper() suit la locale du serveur, et sous la locale C il ne connaît que
-- l'ASCII. La table de correspondance couvre les lettres accentuées du
-- français et du wolof, quelle que soit la locale.
SET lock_timeout = '5s';

CREATE OR REPLACE FUNCTION en_capitales(texte text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT translate(upper(texte),
    'àáâãäåæçèéêëìíîïñòóôõöœøùúûüýÿŋ',
    'ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÑÒÓÔÕÖŒØÙÚÛÜÝŸŊ')
$$;

-- Le compte : son nom de famille.
CREATE OR REPLACE FUNCTION nom_du_compte_en_capitales() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.family_name := en_capitales(NEW.family_name);
  RETURN NEW;
END
$$;

-- La personne : son nom de famille, et celui de sa mère.
CREATE OR REPLACE FUNCTION noms_de_la_personne_en_capitales() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.family_name := en_capitales(NEW.family_name);
  NEW.nom_de_la_mere := en_capitales(NEW.nom_de_la_mere);
  RETURN NEW;
END
$$;

CREATE TRIGGER users_nom_en_capitales
  BEFORE INSERT OR UPDATE OF family_name ON users
  FOR EACH ROW EXECUTE FUNCTION nom_du_compte_en_capitales();

CREATE TRIGGER persons_noms_en_capitales
  BEFORE INSERT OR UPDATE OF family_name, nom_de_la_mere ON persons
  FOR EACH ROW EXECUTE FUNCTION noms_de_la_personne_en_capitales();

UPDATE users
   SET family_name = en_capitales(family_name)
 WHERE family_name IS DISTINCT FROM en_capitales(family_name);

UPDATE persons
   SET family_name = en_capitales(family_name),
       nom_de_la_mere = en_capitales(nom_de_la_mere)
 WHERE family_name IS DISTINCT FROM en_capitales(family_name)
    OR nom_de_la_mere IS DISTINCT FROM en_capitales(nom_de_la_mere);
