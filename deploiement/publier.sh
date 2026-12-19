#!/usr/bin/env bash
# Teranga RH · mettre le site en ligne : Caddy devant le site et l'API (ADR-0407).
#
#   sudo saas-rh-publier
#
# Refuse tant que l'inscription est ouverte : le compte d'administration se
# crée d'abord, depuis le serveur (saas-rh-creer-l-administration). Caddy
# demande alors les certificats HTTPS de app.rh-apix.com, api.rh-apix.com,
# rh-apix.com et www.rh-apix.com : leurs enregistrements DNS doivent déjà
# mener à ce serveur (README, étape 2). Se relance après chaque changement du
# Caddyfile.
set -euo pipefail
# shellcheck source=commun.sh
source "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/commun.sh"

main() {
  exiger_root
  cd /
  local etat
  etat=$(curl -fsS --max-time 10 "$API_LOCALE/v1/auth/inscription") ||
    arreter "l'API ne répond pas sur $API_LOCALE : déployez d'abord (sudo saas-rh-mettre-a-jour BRANCHE)."
  [[ $etat == *'"ouverte":false'* ]] ||
    arreter "l'inscription est encore ouverte : lancez d'abord sudo saas-rh-creer-l-administration."

  etape "Le Caddyfile"
  install -m 0644 "$KIT/Caddyfile" /etc/caddy/Caddyfile.nouveau
  if ! caddy validate --config /etc/caddy/Caddyfile.nouveau --adapter caddyfile >/dev/null 2>&1; then
    caddy validate --config /etc/caddy/Caddyfile.nouveau --adapter caddyfile || true
    rm -f /etc/caddy/Caddyfile.nouveau
    arreter "le Caddyfile ne se valide pas ; l'ancien reste en place."
  fi
  [[ ! -f /etc/caddy/Caddyfile ]] || cp -f /etc/caddy/Caddyfile /etc/caddy/Caddyfile.avant
  mv -f /etc/caddy/Caddyfile.nouveau /etc/caddy/Caddyfile
  systemctl reload caddy.service || systemctl restart caddy.service

  etape "Vérification depuis Internet (les certificats peuvent prendre une minute)"
  local bon=1
  attendre "https://api.rh-apix.com" https://api.rh-apix.com/v1/health '"status":"ok"' || bon=0
  attendre "https://app.rh-apix.com" https://app.rh-apix.com/login || bon=0
  # L'API à l'adresse du site, prête pour le passage (ADR-0452).
  attendre "https://app.rh-apix.com/v1" https://app.rh-apix.com/v1/health '"status":"ok"' || bon=0
  if ((bon)); then
    etape "En ligne"
  else
    info "Pistes : les DNS mènent-ils ici (dig +short app.rh-apix.com) ? Les ports 80 et 443 sont-ils ouverts (sudo ufw status) ?"
    info "Journal de Caddy : sudo journalctl -u caddy -n 50"
    exit 1
  fi
}

main "$@"; exit $?
