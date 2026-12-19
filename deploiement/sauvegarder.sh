#!/usr/bin/env bash
# Teranga RH · sauvegarder la base, et vérifier qu'une sauvegarde se relit (ADR-0407).
#
#   sudo saas-rh-sauvegarder                          une sauvegarde, tout de suite
#   sudo saas-rh-sauvegarder --essai-de-restauration  relit la dernière dans une base jetable
#   saas-rh-sauvegarde.timer                          chaque nuit vers 2 h 30, et avant chaque migration
#
# Un fichier par sauvegarde, au format de pg_dump (-Fc), lisible par root et
# postgres uniquement (0600), vérifié par pg_restore --list, gardé 30 jours
# dans /var/backups/saas-rh. Ce dossier est SUR LE SERVEUR : une copie hors
# du serveur reste à organiser (README, étape 9). Les données chiffrées ne se
# relisent qu'avec DATA_ENCRYPTION_KEY, à garder elle aussi hors du serveur.
set -euo pipefail
BASE=${SAAS_RH_BASE:-saas_rh}
DOSSIER=${SAAS_RH_SAUVEGARDES:-/var/backups/saas-rh}
JOURS=${SAAS_RH_JOURS:-30}

# Root passe la main à postgres, l'unique compte que la base reconnaît ici.
if [[ $EUID -eq 0 ]]; then
  exec runuser -u postgres -- env SAAS_RH_BASE="$BASE" SAAS_RH_SAUVEGARDES="$DOSSIER" \
    SAAS_RH_JOURS="$JOURS" PGPORT="${PGPORT:-5432}" "$(readlink -f "${BASH_SOURCE[0]}")" "$@"
fi
umask 077
cd /

sauvegarder() {
  local fichier
  fichier="$DOSSIER/$BASE-$(date +%Y%m%d-%H%M%S).dump"
  pg_dump --format=custom --compress=6 --no-password --file="$fichier.partiel" "$BASE"
  pg_restore --list "$fichier.partiel" >/dev/null
  mv -f "$fichier.partiel" "$fichier"
  find "$DOSSIER" -maxdepth 1 -type f -name "$BASE-*.dump" -mtime +"$JOURS" -delete
  find "$DOSSIER" -maxdepth 1 -type f -name "$BASE-*.dump.partiel" -mmin +720 -delete
  echo "Sauvegarde : $fichier ($(du -h "$fichier" | cut -f1))"
}

# La dernière sauvegarde, relue dans une base jetable, puis comparée à la base en service.
essai_de_restauration() {
  local dernier essai="${BASE}_essai_de_restauration" t avant apres
  dernier=$(find "$DOSSIER" -maxdepth 1 -type f -name "$BASE-*.dump" | sort | tail -n 1)
  [[ -n $dernier ]] || {
    echo "Aucune sauvegarde dans $DOSSIER."
    exit 1
  }
  echo "Relecture de $dernier dans la base $essai…"
  PGOPTIONS="-c client_min_messages=warning" dropdb --if-exists "$essai"
  createdb --template=template0 --encoding=UTF8 --locale=C.UTF-8 "$essai"
  # shellcheck disable=SC2064 # le nom se fixe maintenant : la variable locale aura disparu à la sortie
  trap "dropdb --if-exists '$essai'" EXIT
  pg_restore --dbname="$essai" --exit-on-error --no-password "$dernier"
  for t in schema_migrations tenants users; do
    avant=$(psql -X -tA -d "$BASE" -c "SELECT count(*) FROM $t")
    apres=$(psql -X -tA -d "$essai" -c "SELECT count(*) FROM $t")
    echo "  $t : $apres lignes relues, $avant en service"
  done
  echo "Restauration réussie ; la base $essai s'efface."
}

case "${1:-}" in
  "") sauvegarder ;;
  --essai-de-restauration) essai_de_restauration ;;
  *)
    echo "Option inconnue : $1"
    exit 1
    ;;
esac
