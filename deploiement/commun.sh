# shellcheck shell=bash
# Teranga RH · ce que partagent les scripts du déploiement (ADR-0407).
# Se charge avec « source » ; ne se lance jamais seul.
# shellcheck disable=SC2034 # ses variables servent aux scripts qui le chargent

RACINE=/srv/saas-rh
DEPOT=$RACINE/depot
VERSIONS=$RACINE/versions
RESSOURCES=$RACINE/ressources
COURANTE=$RACINE/courante
PRECEDENTE=$RACINE/precedente
ETC=${SAAS_RH_ETC:-/etc/saas-rh}
REGLAGES=$ETC/saas-rh.env
PROPRIETAIRE_ENV=$ETC/proprietaire.env
KIT=${SAAS_RH_KIT:-/usr/local/lib/saas-rh}
BASE=saas_rh
ROLE_PROPRIETAIRE=saas_rh_proprietaire
# Le compte qui fait tourner l'API et le site : il lit le code, sans pouvoir l'écrire.
UTILISATEUR=saas-rh
# Le compte qui récupère, installe et compile le code, et lance les migrations.
UTILISATEUR_CODE=saas-rh-code
GROUPE=saas-rh
API_LOCALE=${SAAS_RH_API:-http://127.0.0.1:3001}
SITE_LOCAL=http://127.0.0.1:3000

etape() { printf '\n\033[1m== %s\033[0m\n' "$*"; }
info() { printf '%s\n' "$*"; }
arreter() {
  printf '\n\033[31mArrêt : %s\033[0m\n' "$*" >&2
  exit 1
}
exiger_root() { [[ $EUID -eq 0 ]] || arreter "à lancer avec sudo."; }
systemd_actif() { [[ -d /run/systemd/system ]]; }

# Une commande sous le compte du code, dans un environnement propre : rien
# de la session de root ne la suit, et ce qu'elle crée reste illisible des
# autres comptes (umask 027).
en_code() {
  runuser -u "$UTILISATEUR_CODE" -- env -i \
    HOME="/var/lib/$UTILISATEUR_CODE" PATH=/usr/bin:/bin LANG=C.UTF-8 \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0 NEXT_TELEMETRY_DISABLED=1 \
    bash -c 'umask 027 && exec "$@"' bash "$@"
}

# lire FICHIER CLE : la valeur de CLE, sans ses guillemets ; rien si elle manque.
lire() {
  [[ -r $1 ]] || return 0
  sed -n "s/^$2=//p" "$1" | tail -n 1 | sed -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'\$/\1/"
}

# poser FICHIER CLE VALEUR : remplace la ligne de CLE, même mise en
# commentaire, ou l'ajoute. Le fichier se réécrit à côté puis prend sa place.
poser() {
  local fichier=$1 cle=$2 valeur=$3 tmp
  tmp=$(mktemp "$fichier.XXXXXX")
  awk -v cle="$cle" -v ligne="$cle=$valeur" '
    $0 ~ "^(# ?)?" cle "=" { if (!fait) print ligne; fait = 1; next }
    { print }
    END { if (!fait) print ligne }
  ' "$fichier" >"$tmp"
  chmod --reference="$fichier" "$tmp"
  mv -f "$tmp" "$fichier"
}

# commenter FICHIER CLE : la ligne de CLE devient « # CLE= », sans sa valeur.
commenter() {
  local fichier=$1 cle=$2 tmp
  tmp=$(mktemp "$fichier.XXXXXX")
  awk -v cle="$cle" '$0 ~ "^" cle "=" { print "# " cle "="; next } { print }' "$fichier" >"$tmp"
  chmod --reference="$fichier" "$tmp"
  mv -f "$tmp" "$fichier"
}

# installer_le_kit DOSSIER : copie les scripts, les modèles, le Caddyfile et
# les unités du dossier « deploiement » d'une version là où seul root écrit.
# Root ne lance ainsi jamais un fichier que le compte de l'API pourrait
# modifier. Chaque fichier se remplace d'un coup (mv) : un script en cours
# garde sa version.
installer_le_kit() {
  local source=$1 f nom change=0
  install -d -m 0755 "$KIT" "$KIT/systemd"
  for f in "$source"/*.sh "$source"/*.exemple "$source"/Caddyfile "$source"/systemd/*; do
    [[ -f $f ]] || continue
    nom=${f#"$source"/}
    install -m 0644 "$f" "$KIT/$nom.nouveau"
    [[ $f != *.sh ]] || chmod 0755 "$KIT/$nom.nouveau"
    mv -f "$KIT/$nom.nouveau" "$KIT/$nom"
  done
  for nom in mettre-a-jour configurer creer-l-administration publier sauvegarder; do
    ln -sfn "$KIT/$nom.sh" "/usr/local/sbin/saas-rh-$nom"
  done
  for f in "$KIT"/systemd/*; do
    if ! cmp -s "$f" "/etc/systemd/system/${f##*/}"; then
      install -m 0644 "$f" "/etc/systemd/system/${f##*/}"
      change=1
    fi
  done
  if ((change)) && systemd_actif; then
    systemctl daemon-reload
  fi
}

# attendre LIBELLÉ URL [TEXTE] : jusqu'à 90 secondes pour un 2xx (et le
# texte, s'il est donné, dans la réponse).
attendre() {
  local libelle=$1 url=$2 attendu=${3:-} corps _
  for _ in $(seq 1 45); do
    if corps=$(curl -fsS --max-time 5 "$url" 2>/dev/null) && [[ -z $attendu || $corps == *"$attendu"* ]]; then
      info "$libelle répond."
      return 0
    fi
    sleep 2
  done
  info "$libelle ne répond pas ($url)."
  return 1
}
