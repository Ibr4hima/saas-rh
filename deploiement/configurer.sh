#!/usr/bin/env bash
# Teranga RH · la base et les secrets (ADR-0407). Se relance sans rien perdre.
#
#   sudo saas-rh-configurer          la base, ses deux rôles et les réglages
#   sudo saas-rh-configurer --smtp   l'identifiant et la clé SMTP de Brevo, à saisir ou à changer
#
# Écrit, lisibles par root uniquement (0600) :
#   /etc/saas-rh/saas-rh.env        les réglages de l'API et de la compilation
#   /etc/saas-rh/proprietaire.env   l'adresse du propriétaire de la base, pour les migrations
#
# Les mots de passe de la base et la clé de chiffrement se tirent au hasard
# (openssl rand) : rien ne s'affiche, rien ne passe par une conversation. Une
# clé de chiffrement en place n'est jamais remplacée (ADR-0406). La clé SMTP
# se saisit sans s'afficher.
set -euo pipefail
# shellcheck source=commun.sh
source "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/commun.sh"

NOUVELLE_CLE=0

sql() { runuser -u postgres -- psql -X -q -v ON_ERROR_STOP=1 "$@"; }

# La base porte déjà des comptes : une clé neuve rendrait illisible ce que
# l'ancienne chiffre.
base_en_service() {
  [[ -n $(sql -tA -d postgres -c "SELECT 1 FROM pg_database WHERE datname = '$BASE'") ]] || return 1
  [[ $(sql -tA -d "$BASE" -c "SELECT to_regclass('public.users') IS NOT NULL") == t ]] || return 1
  [[ $(sql -tA -d "$BASE" -c 'SELECT EXISTS (SELECT 1 FROM users)') == t ]]
}

roles_et_base() {
  local mdp_app=$1 mdp_proprietaire=$2
  # Le propriétaire n'est pas superutilisateur (ADR-0288), mais passe outre la
  # RLS : les fonctions privilégiées qui lui appartiennent lisent chaque
  # organisation, la file des courriels la première. app_user, le rôle de
  # l'application, y reste soumis (ADR-0002) ; la migration 0001 ne le crée
  # que s'il manque.
  sql -d postgres <<SQL
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '$ROLE_PROPRIETAIRE') THEN
    CREATE ROLE $ROLE_PROPRIETAIRE;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user;
  END IF;
END
\$\$;
ALTER ROLE $ROLE_PROPRIETAIRE WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION BYPASSRLS PASSWORD '$mdp_proprietaire';
ALTER ROLE app_user WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '$mdp_app';
SQL
  if [[ -z $(sql -tA -d postgres -c "SELECT 1 FROM pg_database WHERE datname = '$BASE'") ]]; then
    runuser -u postgres -- createdb --owner="$ROLE_PROPRIETAIRE" --encoding=UTF8 \
      --locale=C.UTF-8 --template=template0 "$BASE"
    info "Base $BASE créée."
  fi
  # btree_gist sert aux versions datées (ADR-0003) ; posée ici, la migration
  # 0001 la trouve en place.
  sql -d "$BASE" -c 'CREATE EXTENSION IF NOT EXISTS btree_gist'
}

# Le mot de passe d'une adresse postgres://ROLE:MOT_DE_PASSE@…, s'il est l'un des nôtres.
mot_de_passe_de() { sed -n "s#^postgres://$1:\([0-9a-f]\{48\}\)@.*#\1#p"; }

valeur_sure() { [[ -n $1 && $1 != *[\"\\\$\`\']* && $1 != *[[:space:]]* ]]; }

saisir_smtp() {
  local identifiant cle_smtp
  info "Brevo : menu du compte > SMTP & API > onglet SMTP. L'identifiant ressemble à 1a2b3c001@smtp-brevo.com."
  read -r -p "Identifiant SMTP (vide : plus tard) : " identifiant
  if [[ -z $identifiant ]]; then
    commenter "$REGLAGES" SMTP_USER
    commenter "$REGLAGES" SMTP_PASSWORD
    poser "$REGLAGES" MAIL_TRANSPORT aucun
    info "Aucun courriel ne partira avant : sudo saas-rh-configurer --smtp"
    return 0
  fi
  read -r -s -p "Clé SMTP (rien ne s'affiche) : " cle_smtp
  echo
  valeur_sure "$identifiant" || arreter "identifiant SMTP vide ou avec un caractère non pris en charge."
  valeur_sure "$cle_smtp" || arreter "clé SMTP vide ou avec un caractère non pris en charge."
  poser "$REGLAGES" SMTP_USER "\"$identifiant\""
  poser "$REGLAGES" SMTP_PASSWORD "\"$cle_smtp\""
  poser "$REGLAGES" MAIL_TRANSPORT smtp
  info "SMTP enregistré."
}

# Les réglages que le modèle a gagnés depuis la dernière fois, sans toucher
# aux autres : une valeur changée à la main reste.
completer() {
  local ligne cle ajoutes=()
  while IFS= read -r ligne; do
    [[ $ligne =~ ^([A-Z_][A-Z0-9_]*)= ]] || continue
    cle=${BASH_REMATCH[1]}
    grep -Eq "^(# ?)?$cle=" "$REGLAGES" && continue
    [[ $ligne != *A_GENERER* && $ligne != *A_SAISIR* ]] || continue
    printf '%s\n' "$ligne" >>"$REGLAGES"
    ajoutes+=("$cle")
  done <"$KIT/saas-rh.env.exemple"
  ((${#ajoutes[@]} == 0)) || info "Ajoutés depuis le modèle : ${ajoutes[*]}"
}

reglages() {
  local mdp_app=$1 smtp=$2 cle tmp
  if [[ ! -s $REGLAGES ]]; then
    tmp=$(mktemp "$ETC/.saas-rh.env.XXXXXX")
    cp "$KIT/saas-rh.env.exemple" "$tmp"
    chmod 0600 "$tmp"
    mv -f "$tmp" "$REGLAGES"
    info "Réglages créés : $REGLAGES"
  else
    completer
  fi
  poser "$REGLAGES" APP_DATABASE_URL "postgres://app_user:$mdp_app@127.0.0.1:5432/$BASE"
  cle=$(lire "$REGLAGES" DATA_ENCRYPTION_KEY)
  if [[ -z $cle || $cle == A_GENERER ]]; then
    ! base_en_service || arreter "la base porte déjà des comptes, et $REGLAGES n'a pas de DATA_ENCRYPTION_KEY : remettez la clé sauvegardée hors du serveur (ADR-0406), jamais une nouvelle."
    poser "$REGLAGES" DATA_ENCRYPTION_KEY "$(openssl rand -base64 32)"
    NOUVELLE_CLE=1
  fi
  if ((smtp)) || [[ $(lire "$REGLAGES" SMTP_PASSWORD) == A_SAISIR ]]; then
    saisir_smtp
  fi
}

proprietaire() {
  local mdp=$1 url tmp
  url="postgres://$ROLE_PROPRIETAIRE:$mdp@127.0.0.1:5432/$BASE"
  if [[ ! -s $PROPRIETAIRE_ENV ]]; then
    tmp=$(mktemp "$ETC/.proprietaire.env.XXXXXX")
    cp "$KIT/proprietaire.env.exemple" "$tmp"
    chmod 0600 "$tmp"
    mv -f "$tmp" "$PROPRIETAIRE_ENV"
  fi
  poser "$PROPRIETAIRE_ENV" DATABASE_URL "$url"
}

main() {
  exiger_root
  cd /
  local smtp=0 mdp_app mdp_proprietaire
  case "${1:-}" in
    --smtp) smtp=1 ;;
    "") ;;
    *) arreter "option inconnue : $1 (voir l'en-tête du script)." ;;
  esac
  command -v psql >/dev/null || arreter "PostgreSQL manque : lancez d'abord installer.sh."
  [[ -r $KIT/saas-rh.env.exemple && -r $KIT/proprietaire.env.exemple ]] ||
    arreter "les modèles manquent dans $KIT : lancez d'abord installer.sh."
  install -d -o root -g root -m 0700 "$ETC"
  umask 077

  # Les mots de passe déjà écrits se gardent ; sinon, des neufs.
  mdp_app=$(lire "$REGLAGES" APP_DATABASE_URL | mot_de_passe_de app_user)
  [[ -n $mdp_app ]] || mdp_app=$(openssl rand -hex 24)
  mdp_proprietaire=$(lire "$PROPRIETAIRE_ENV" DATABASE_URL | mot_de_passe_de "$ROLE_PROPRIETAIRE")
  [[ -n $mdp_proprietaire ]] || mdp_proprietaire=$(openssl rand -hex 24)

  etape "Les rôles et la base"
  roles_et_base "$mdp_app" "$mdp_proprietaire"
  etape "Les réglages"
  reglages "$mdp_app" "$smtp"
  proprietaire "$mdp_proprietaire"

  if systemd_actif; then
    systemctl enable --now saas-rh-sauvegarde.timer >/dev/null 2>&1 || true
    # L'API relit ses réglages, si elle tourne déjà.
    systemctl try-restart saas-rh-api.service || true
  fi

  etape "Prêt"
  info "Réglages : $REGLAGES et $PROPRIETAIRE_ENV (root uniquement)."
  if ((NOUVELLE_CLE)); then
    info ""
    info "UNE CLÉ DE CHIFFREMENT VIENT D'ÊTRE CRÉÉE. Copiez-la maintenant dans un"
    info "gestionnaire de mots de passe, hors du serveur, et nulle part ailleurs :"
    info "  sudo grep '^DATA_ENCRYPTION_KEY=' $REGLAGES"
    info "Sans elle, une sauvegarde de la base ne se relit pas entièrement (ADR-0406)."
  fi
  info "Suite : sudo saas-rh-mettre-a-jour BRANCHE (README, étape 6)."
}

main "$@"; exit $?
