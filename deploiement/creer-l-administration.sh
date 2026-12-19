#!/usr/bin/env bash
# Teranga RH · le premier compte d'administration, créé depuis le serveur (ADR-0407).
#
#   sudo saas-rh-creer-l-administration
#
# Sur une base vide, l'inscription crée l'organisation et son compte
# d'administration, puis se ferme pour de bon (INSCRIPTION_OUVERTE=false).
# Ce script la fait passer par l'API locale, avant que Caddy ne publie le
# site (saas-rh-publier) : personne ne peut la prendre de vitesse depuis
# Internet.
#
# Le mot de passe se tire au hasard et ne s'affiche jamais : la personne qui
# administre passe ensuite par « Mot de passe oublié ? » pour choisir le
# sien ; la clé d'accès est retirée pour le moment (ADR-0434).
set -euo pipefail
# shellcheck source=commun.sh
source "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/commun.sh"

inscription_fermee() {
  local etat
  etat=$(curl -fsS --max-time 10 "$API_LOCALE/v1/auth/inscription") ||
    arreter "l'API ne répond pas sur $API_LOCALE : déployez d'abord (sudo saas-rh-mettre-a-jour BRANCHE)."
  [[ $etat == *'"ouverte":false'* ]]
}

main() {
  local organisation prenom nom email corps code reponse
  command -v node >/dev/null || arreter "Node.js manque."
  if inscription_fermee; then
    info "L'inscription est déjà fermée : le compte d'administration existe."
    return 0
  fi
  read -r -p "Nom de l'organisation : " organisation
  read -r -p "Prénom de la personne qui administre : " prenom
  read -r -p "Son nom de famille : " nom
  read -r -p "Son adresse email : " email
  # Les quatre classes de caractères, dans un mot de passe que personne ne lira.
  corps=$(ORGANISATION=$organisation PRENOM=$prenom NOM=$nom EMAIL=$email \
    MOT_DE_PASSE="$(openssl rand -hex 16)Aa1!" node -e '
      const e = process.env;
      process.stdout.write(JSON.stringify({
        organizationName: e.ORGANISATION,
        givenName: e.PRENOM,
        familyName: e.NOM,
        email: e.EMAIL,
        password: e.MOT_DE_PASSE,
      }));')
  reponse=$(mktemp)
  # shellcheck disable=SC2064 # le chemin se fixe maintenant : la variable locale aura disparu à la sortie
  trap "rm -f -- '$reponse'" EXIT
  # Le corps passe par l'entrée standard : rien n'apparaît dans la liste des processus.
  code=$(curl -sS --max-time 30 -o "$reponse" -w '%{http_code}' -H 'Content-Type: application/json' \
    --data-binary @- "$API_LOCALE/v1/auth/register" <<<"$corps") || arreter "l'API ne répond pas."
  if [[ $code != 2?? ]]; then
    cat "$reponse" >&2
    echo >&2
    arreter "inscription refusée (HTTP $code)."
  fi
  inscription_fermee || arreter "l'inscription est restée ouverte : vérifiez INSCRIPTION_OUVERTE dans $REGLAGES."
  etape "Compte créé, inscription fermée"
  info "Suite : sudo saas-rh-publier (README, étape 6), puis le mot de passe (étape 8)."
}

main "$@"; exit $?
