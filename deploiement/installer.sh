#!/usr/bin/env bash
# Teranga RH · préparer le serveur (ADR-0407). Se relance sans dommage.
#
#   sudo bash /srv/saas-rh/depot/deploiement/installer.sh
#
# Sur Ubuntu 24.04 : le système à jour et ses mises à jour de sécurité
# automatiques ; PostgreSQL 16 (paquets d'Ubuntu), Node.js 22 (dépôt de
# NodeSource), Caddy (son dépôt officiel) ; le pare-feu (SSH, HTTP, HTTPS) ;
# 4 Go de mémoire d'échange ; des journaux bornés ; les comptes et dossiers de
# l'application ; enfin les commandes « saas-rh-… ». Ne touche pas à SSH :
# les fichiers de configuration déjà modifiés sont gardés tels quels.
set -euo pipefail
ICI=$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")
# shellcheck source=commun.sh
source "$ICI/commun.sh"

export DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a
APT=(apt-get -y -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold)

systeme() {
  etape "Le système"
  # shellcheck source=/dev/null
  . /etc/os-release
  [[ ${VERSION_ID:-} == 24.04 ]] || info "Attention : prévu pour Ubuntu 24.04, ici ${PRETTY_NAME:-un autre système}."
  "${APT[@]}" update
  "${APT[@]}" upgrade
  "${APT[@]}" install ca-certificates curl gnupg git openssl ufw unattended-upgrades
  cat >/etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF
}

depots() {
  etape "Les dépôts de Node.js et de Caddy"
  install -d -m 0755 /etc/apt/keyrings
  if [[ ! -s /etc/apt/keyrings/nodesource.gpg ]]; then
    curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key |
      gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg
  fi
  if [[ ! -s /etc/apt/keyrings/caddy-stable.gpg ]]; then
    curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key |
      gpg --dearmor --yes -o /etc/apt/keyrings/caddy-stable.gpg
  fi
  chmod 0644 /etc/apt/keyrings/nodesource.gpg /etc/apt/keyrings/caddy-stable.gpg
  echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_22.x nodistro main" \
    >/etc/apt/sources.list.d/nodesource.list
  echo "deb [signed-by=/etc/apt/keyrings/caddy-stable.gpg] https://dl.cloudsmith.io/public/caddy/stable/deb/debian any-version main" \
    >/etc/apt/sources.list.d/caddy-stable.list
  # Le Node.js de NodeSource l'emporte sur celui d'Ubuntu (18).
  cat >/etc/apt/preferences.d/nodejs <<'EOF'
Package: nodejs
Pin: origin deb.nodesource.com
Pin-Priority: 600
EOF
}

logiciels() {
  etape "PostgreSQL 16, Node.js 22, Caddy"
  "${APT[@]}" update
  "${APT[@]}" install postgresql-16 postgresql-client-16 nodejs caddy
  [[ $(node --version) == v22.* ]] || arreter "Node.js 22 attendu, trouvé $(node --version)."
  # pnpm, dans la version que fixe package.json (packageManager).
  corepack enable
}

pare_feu() {
  etape "Le pare-feu"
  # SSH d'abord : la connexion en cours ne se coupe pas.
  ufw allow 22/tcp comment 'SSH'
  ufw allow 80/tcp comment 'HTTP (certificats, redirection)'
  ufw allow 443/tcp comment 'HTTPS'
  ufw allow 443/udp comment 'HTTP/3'
  ufw --force enable
  ufw status verbose
}

memoire_d_echange() {
  etape "La mémoire d'échange"
  if [[ -n $(swapon --noheadings --show) ]]; then
    info "Déjà en place :"
    swapon --show
    return 0
  fi
  if { fallocate -l 4G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=4096 status=none; } &&
    chmod 0600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile; then
    grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >>/etc/fstab
    info "4 Go de mémoire d'échange ajoutés."
  else
    swapoff /swapfile 2>/dev/null || true
    rm -f /swapfile
    info "Mémoire d'échange impossible ici : la compilation risque de manquer de mémoire avec 2 Go."
  fi
}

journaux() {
  etape "Des journaux bornés"
  install -d -m 0755 /etc/systemd/journald.conf.d
  cat >/etc/systemd/journald.conf.d/saas-rh.conf <<'EOF'
[Journal]
SystemMaxUse=500M
MaxRetentionSec=3month
EOF
  systemctl restart systemd-journald
}

comptes_et_dossiers() {
  etape "Les comptes et les dossiers"
  getent group "$GROUPE" >/dev/null || groupadd --system "$GROUPE"
  id -u "$UTILISATEUR" >/dev/null 2>&1 ||
    useradd --system --gid "$GROUPE" --home-dir "/var/lib/$UTILISATEUR" --create-home --shell /usr/sbin/nologin "$UTILISATEUR"
  id -u "$UTILISATEUR_CODE" >/dev/null 2>&1 ||
    useradd --system --gid "$GROUPE" --home-dir "/var/lib/$UTILISATEUR_CODE" --create-home --shell /usr/sbin/nologin "$UTILISATEUR_CODE"
  chmod 0750 "/var/lib/$UTILISATEUR" "/var/lib/$UTILISATEUR_CODE"
  install -d -o root -g root -m 0755 "$RACINE"
  install -d -o "$UTILISATEUR_CODE" -g "$GROUPE" -m 0750 "$VERSIONS"
  install -d -o root -g "$GROUPE" -m 0750 "$RESSOURCES"
  install -d -o root -g root -m 0700 "$ETC"
  install -d -o postgres -g postgres -m 0700 /var/backups/saas-rh
  [[ -d $DEPOT/.git ]] || arreter "le dépôt $DEPOT manque : faites d'abord l'amorce (README, étape 4)."
  # pnpm se télécharge une fois, pour le compte du code.
  # shellcheck disable=SC2016 # le script de bash -c lit ses propres arguments
  en_code bash -c 'cd "$1" && pnpm --version >/dev/null' bash "$DEPOT"
}

main() {
  exiger_root
  cd /
  systeme
  depots
  logiciels
  pare_feu
  memoire_d_echange
  journaux
  comptes_et_dossiers
  etape "Les commandes saas-rh-…"
  installer_le_kit "$ICI"
  etape "Prêt"
  # shellcheck disable=SC2016 # le script de bash -c lit ses propres arguments
  info "node $(node --version) · pnpm $(en_code bash -c 'cd "$1" && pnpm --version' bash "$DEPOT") · $(psql --version) · $(caddy version | cut -d' ' -f1)"
  info "Suite : sudo saas-rh-configurer (README, étape 5)."
}

main "$@"; exit $?
