-- L'ancien modèle d'évaluation, les grilles (ADR-0149), est retiré
-- (ADR-0316) : l'évaluation annuelle se fait sur la fiche de la campagne.
--
-- Ses avis quittent les boîtes ; ses appels, renommés, ne se relancent plus.
-- La table des grilles reste, inutilisée, jusqu'à une migration qui se
-- déclarera destructive (ADR-0010). La table des périodes reste : la campagne
-- y lit ses dates.
SET lock_timeout = '5s';

UPDATE notifications
   SET remplacee_le = coalesce(remplacee_le, now()),
       dedupe_key = replace(dedupe_key, ':appel:', ':appel-retire:')
 WHERE type = 'evaluation' OR dedupe_key LIKE 'evaluation:%';
