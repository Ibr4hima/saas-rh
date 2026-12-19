-- La fiche d'évaluation s'enregistre d'elle-même à chaque pause de frappe :
-- une ligne d'audit par pause, la fiche entière avant et après, faisait
-- d'une séance d'écriture du N+1 des centaines de copies de la fiche, en
-- clair, dans un journal qui ne s'efface pas (ADR-0393).
--
-- Comme pour la fiche d'objectifs (0066) : qui écrit le brouillon d'une
-- fiche y laisse au plus une trace toutes les dix minutes. Rien ne se perd :
-- l'« avant » de chaque trace contient tout ce qui a été écrit depuis la
-- précédente, et le dernier état est la fiche elle-même. Tout autre
-- changement (transmission, validation, envoi au N+2, commentaires transmis,
-- envoi à la DCH, évaluateur, objectifs, identité figée, remise à zéro) se
-- trace toujours.
SET lock_timeout = '5s';

-- Avec les droits de son propriétaire, comme les autres déclencheurs
-- d'audit : le rôle de l'application n'écrit pas dans le journal (0150).
CREATE OR REPLACE FUNCTION audit_fiche_entretien() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS
$$
DECLARE
  -- Ce que les brouillons écrivent, et rien d'autre.
  brouillon CONSTANT text[] := ARRAY[
    'auto', 'evaluation', 'reservee', 'commentaires_n2', 'commentaires_agent',
    'objectifs_brouillon', 'updated_at',
    'evaluation_par_employee_id', 'commentaires_n2_par', 'objectifs_par_employee_id'];
  v_ref record;
BEGIN
  IF TG_OP = 'UPDATE'
     AND (to_jsonb(NEW) - brouillon) = (to_jsonb(OLD) - brouillon)
     AND EXISTS (
       SELECT 1 FROM audit_log a
        WHERE a.table_name = TG_TABLE_NAME AND a.row_id = NEW.id
          AND a.actor_user_id IS NOT DISTINCT FROM app_user_id()
          AND a.occurred_at > now() - interval '10 minutes')
  THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN v_ref := OLD; ELSE v_ref := NEW; END IF;
  INSERT INTO audit_log (tenant_id, table_name, row_id, action, actor_user_id, old_data, new_data)
  VALUES (v_ref.tenant_id, TG_TABLE_NAME, v_ref.id, TG_OP, app_user_id(),
          CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END,
          CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END);
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER fiches_entretien_audit ON fiches_entretien;
CREATE TRIGGER fiches_entretien_audit
  AFTER INSERT OR UPDATE OR DELETE ON fiches_entretien
  FOR EACH ROW EXECUTE FUNCTION audit_fiche_entretien();
