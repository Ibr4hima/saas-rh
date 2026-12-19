#!/usr/bin/env bash
# Teranga RH · déployer une version, ou revenir à la précédente (ADR-0407).
#
#   sudo saas-rh-mettre-a-jour BRANCHE     la première fois, ou pour changer de branche
#   sudo saas-rh-mettre-a-jour             la même branche, à son dernier commit
#   sudo saas-rh-mettre-a-jour --revenir   la version précédente, sans rien recompiler
#
# La nouvelle version se prépare à côté de celle en ligne, dans son propre
# dossier : récupérée, installée, compilée, puis la base sauvegardée et
# migrée. Rien ne change pour les agents avant la bascule, un lien qui change
# d'un coup ; un échec avant elle laisse la version en ligne intacte. Après
# la bascule, si l'API ou le site ne répond pas, la version précédente
# revient d'elle-même. Les migrations n'ajoutent que ce que l'ancienne
# version ignore (ADR-0010) : revenir en arrière ne touche pas à la base.
set -euo pipefail
# shellcheck source=commun.sh
source "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/commun.sh"

# Les versions gardées sur le disque, en plus de la courante et de la précédente.
GARDER=2

# lancer UNITÉ : une unité « oneshot », son journal affiché pendant qu'elle tourne.
lancer() {
  local unite=$1 suivi statut=0
  journalctl --no-pager --output=cat --follow --lines=0 --unit="$unite" &
  suivi=$!
  systemctl start "$unite" || statut=$?
  sleep 1
  kill "$suivi" 2>/dev/null || true
  wait "$suivi" 2>/dev/null || true
  return "$statut"
}

lien() { ln -sfn "$2" "$1.nouveau" && mv -Tf "$1.nouveau" "$1"; }

verifier() {
  attendre "L'API" "$API_LOCALE/v1/health" '"status":"ok"' && attendre "Le site" "$SITE_LOCAL/login"
}

# origine URL : son schéma, son hôte et son port, sans le chemin.
origine() { sed -E 's|^([A-Za-z][A-Za-z0-9+.-]*://[^/?#]+).*$|\1|' <<<"$1" | tr '[:upper:]' '[:lower:]'; }

# Le site qui appelle l'API à sa propre adresse (ADR-0452) ne se compile
# qu'une fois Caddy prêt à l'y servir. Sans quoi la nouvelle version
# n'aurait plus ses données, et la vérification d'après la bascule, faite
# sur le serveur même, ne le verrait pas.
exiger_l_api_du_site() {
  local api site
  api=$(lire "$REGLAGES" NEXT_PUBLIC_API_URL)
  site=$(lire "$REGLAGES" PUBLIC_WEB_URL)
  [[ -n $api && $(origine "$api") == "$(origine "$site")" ]] || return 0
  attendre "L'API à l'adresse du site" "${api%/}/v1/health" '"status":"ok"' ||
    arreter "NEXT_PUBLIC_API_URL donne l'adresse du site, où l'API ne répond pas encore : lancez d'abord sudo saas-rh-publier (README, « L'API à l'adresse du site »). Rien n'a changé en ligne."
}

redemarrer() {
  systemctl enable saas-rh-api.service saas-rh-web.service saas-rh-sauvegarde.timer >/dev/null 2>&1
  systemctl restart saas-rh-api.service saas-rh-web.service
}

nettoyer() {
  local courante precedente d n=0
  courante=$(readlink -f "$COURANTE" 2>/dev/null || true)
  precedente=$(readlink -f "$PRECEDENTE" 2>/dev/null || true)
  while IFS= read -r d; do
    [[ $d == "$courante" || $d == "$precedente" ]] && continue
    n=$((n + 1))
    ((n <= GARDER)) && continue
    rm -rf -- "$d"
  done < <(find "$VERSIONS" -mindepth 1 -maxdepth 1 -type d | sort -r)
}

deployer() {
  local ref=${1:-} sha nom cible courante precedente logo
  [[ -n $ref ]] || ref=$(cat "$RACINE/reference" 2>/dev/null || true)
  [[ -n $ref ]] || arreter "précisez la branche à déployer : sudo saas-rh-mettre-a-jour BRANCHE"
  [[ -s $REGLAGES && -s $PROPRIETAIRE_ENV ]] || arreter "les réglages manquent : lancez d'abord sudo saas-rh-configurer."
  [[ -d $DEPOT/.git ]] || arreter "le dépôt $DEPOT manque (README, étape 4)."
  exiger_l_api_du_site

  etape "Récupération de « $ref »"
  en_code git -C "$DEPOT" fetch --prune --tags --force --quiet origin
  sha=$(en_code git -C "$DEPOT" rev-parse --verify --quiet "refs/remotes/origin/$ref^{commit}") ||
    sha=$(en_code git -C "$DEPOT" rev-parse --verify --quiet "$ref^{commit}") ||
    arreter "« $ref » n'existe pas dans le dépôt."
  nom="$(date +%Y%m%d-%H%M%S)-${sha:0:12}"
  cible="$VERSIONS/$nom"
  info "Commit $sha, dossier $cible"
  # Un échec avant la bascule efface la version en préparation, et rien d'autre.
  echec() {
    rm -rf -- "$cible"
    arreter "$1 Rien n'a changé en ligne."
  }

  en_code mkdir "$cible"
  # shellcheck disable=SC2016 # le script de bash -c lit ses propres arguments
  en_code bash -c 'set -o pipefail; git -C "$1" archive --format=tar "$2" | tar -x -C "$3"' bash "$DEPOT" "$sha" "$cible" ||
    echec "l'export du code a échoué."
  # Les logos de l'organisation, hors du dépôt (README, étape 5).
  for logo in "$RESSOURCES"/logo-apix.*; do
    [[ -f $logo ]] || continue
    en_code cp "$logo" "$cible/apps/web/public/"
    en_code cp "$logo" "$cible/apps/api/assets/"
  done
  compgen -G "$RESSOURCES/logo-apix.*" >/dev/null || info "Aucun logo dans $RESSOURCES : le site affichera « CH »."

  etape "Dépendances"
  # shellcheck disable=SC2016 # le script de bash -c lit ses propres arguments
  en_code bash -c 'cd "$1" && pnpm install --frozen-lockfile --reporter=append-only' bash "$cible" ||
    echec "l'installation des dépendances a échoué."

  etape "Compilation : quelques minutes, la version en ligne continue de servir"
  lancer "saas-rh-construction@$nom.service" || echec "la compilation a échoué (journalctl -u saas-rh-construction@$nom)."
  # Le cache de la compilation ne sert plus ; celui du site, oui, et le site l'écrit.
  # shellcheck disable=SC2016 # le script de bash -c lit ses propres arguments
  en_code bash -c 'c="$1/apps/web/.next/cache"; rm -rf "$c/webpack"; mkdir -p "$c" && chmod -R g+rwX "$c"' bash "$cible"

  etape "Sauvegarde de la base, puis migrations"
  systemctl start saas-rh-sauvegarde.service || echec "la sauvegarde a échoué : pas de migration sans elle."
  lancer "saas-rh-migrations@$nom.service" ||
    echec "les migrations ont échoué ; la base garde la dernière qui a réussi (journalctl -u saas-rh-migrations@$nom)."

  etape "Bascule"
  courante=$(readlink -f "$COURANTE" 2>/dev/null || true)
  precedente=$(readlink -f "$PRECEDENTE" 2>/dev/null || true)
  installer_le_kit "$cible/deploiement"
  lien "$COURANTE" "$cible"
  [[ -z $courante ]] || lien "$PRECEDENTE" "$courante"
  printf '%s\n' "$ref" >"$RACINE/reference"
  redemarrer
  if ! verifier; then
    journalctl --no-pager --lines=40 --unit=saas-rh-api.service --unit=saas-rh-web.service || true
    if [[ -n $courante && -d $courante ]]; then
      info "La nouvelle version ne répond pas : retour à ${courante##*/}."
      installer_le_kit "$courante/deploiement"
      lien "$COURANTE" "$courante"
      if [[ -n $precedente ]]; then lien "$PRECEDENTE" "$precedente"; else rm -f "$PRECEDENTE"; fi
      redemarrer
      verifier || true
    fi
    arreter "la version $nom ne répond pas."
  fi
  nettoyer
  etape "En ligne : $nom ($ref)"
}

revenir() {
  local courante precedente
  courante=$(readlink -f "$COURANTE" 2>/dev/null || true)
  precedente=$(readlink -f "$PRECEDENTE" 2>/dev/null || true)
  [[ -n $precedente && -d $precedente && $precedente != "$courante" ]] || arreter "aucune version précédente à remettre."
  etape "Retour à ${precedente##*/}"
  installer_le_kit "$precedente/deploiement"
  lien "$COURANTE" "$precedente"
  lien "$PRECEDENTE" "$courante"
  redemarrer
  verifier || arreter "la version remise ne répond pas non plus : journalctl -u saas-rh-api -u saas-rh-web"
  etape "En ligne : ${precedente##*/}. Relancer --revenir remet ${courante##*/}."
}

main() {
  exiger_root
  cd /
  case "${1:-}" in
    -h | --aide) sed -n '2,14p' "$(readlink -f "${BASH_SOURCE[0]}")" ;;
    --revenir) revenir ;;
    -*) arreter "option inconnue : $1" ;;
    *) deployer "${1:-}" ;;
  esac
}

main "$@"; exit $?
