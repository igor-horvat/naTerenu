#/bin/bash
# Shared paths for the server-side deploy of the APP'S WEB BUILD (naTerenuApp exported for the
# browser, task 06) at app.naterenu.app / app.dev.naterenu.app. A copy of the site's
# naTerenuWeb/bin/basicWebExports.sh with its own APPWEB* names.
#
# Separate APPWEB* paths rather than reusing the site's WEB* ones: the two deploy to two
# different document roots on the same box, and sharing a backup directory would mean an
# app --rollback could restore the site over the app host (and every club's sign-up form with it).

# ---------------------------------------------------------------------------
# WHICH ENVIRONMENT -- NODE_ENV from this home's .env, cross-checked against the
# directory name. Same rule as api/bin/basicExports.sh (these scripts also ship in
# the API archive and live in the same bin/):
#   ~/naTerenu_prod/  NODE_ENV=production   -> prod
#   ~/naTerenu_dev/   NODE_ENV=development  -> dev
# Choosing wrong here overwrites the other environment's live site, so any doubt
# -- no NODE_ENV, or one that disagrees with the directory -- is a refusal. (It
# used to read NODE_ENV from the shell, where ~/.bashrc said `development` in
# both homes.)
# ---------------------------------------------------------------------------
APPWEB_SELF_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." 2>/dev/null && pwd)"
APPWEB_ENV_ERR=""
case "${APPWEB_SELF_ROOT}" in
    /home/ec2-user/naTerenu_prod|/home/ec2-user/naTerenu_dev)
        export ON_SERVER=1
        APPWEB_DIR_ENV="${APPWEB_SELF_ROOT##*_}"
        APPWEB_NODE_ENV=$(sed -n 's/^[[:space:]]*NODE_ENV=//p' "${APPWEB_SELF_ROOT}/.env" 2>/dev/null \
            | tail -1 | sed -e "s/^[\"']//" -e "s/[\"']$//" | tr -d '[:space:]' || true)
        case "${APPWEB_NODE_ENV}" in
            production)  export DEPLOY_ENV=prod ;;
            development) export DEPLOY_ENV=dev ;;
            *) echo "ERROR: NODE_ENV in ${APPWEB_SELF_ROOT}/.env is '${APPWEB_NODE_ENV}' -- expected production or development." >&2
               APPWEB_ENV_ERR=1 ;;
        esac
        if [ -z "${APPWEB_ENV_ERR}" ] && [ "${DEPLOY_ENV}" != "${APPWEB_DIR_ENV}" ]; then
            echo "ERROR: ${APPWEB_SELF_ROOT}/.env says NODE_ENV=${APPWEB_NODE_ENV}, but this is the ${APPWEB_DIR_ENV} home." >&2
            APPWEB_ENV_ERR=1
        fi
        ;;
    *)  export ON_SERVER=0 DEPLOY_ENV="${DEPLOY_ENV:-dev}" ;;
esac
if [ -n "${APPWEB_ENV_ERR}" ]; then
    return 1 2>/dev/null || exit 1
fi

# An already-exported HOMEDIR wins, so the deploy can be rehearsed against a
# throwaway directory instead of the real one (with HOMEDIR_REHEARSAL=1).
if [ -n "${HOMEDIR:-}" ]; then
    export HOMEDIR
elif [ "${ON_SERVER}" = "1" ]; then
    export HOMEDIR="${APPWEB_SELF_ROOT}/"
else
    export HOMEDIR="$(cd "${APPWEB_SELF_ROOT}/../../.." 2>/dev/null && pwd)/"
fi

# The app host for this environment, and the regex that finds its vhost.
# (^|[^.[:alnum:]-]) in front (added where the regex is used) rejects any longer name -- so
# the prod pattern app\.naterenu\.app cannot match app.dev.naterenu.app (the dot before it),
# and neither matches admin., api. or the site. Hosts: PLAN §1.5, api/src/configs/hosts.ts.
if [ "${DEPLOY_ENV}" = "dev" ]; then
    export APPWEB_HOST="app.dev.naterenu.app"
    APPWEB_HOST_RE='app\.dev\.naterenu\.app'
else
    export APPWEB_HOST="app.naterenu.app"
    APPWEB_HOST_RE='app\.naterenu\.app'
fi

# Where uploaded bundles land (naTerenu/app/bin/exportAppWebToAWSgen.sh scps here).
export APPWEBEXPORTS="${HOMEDIR}exports"
# Timestamped tars of whatever was in the docroot before each deploy.
export APPWEBBACKUPS="${HOMEDIR}appwebbackups"
# Unpacked copy of what is currently live, for reference/diffing.
export APPWEBRUNNING="${HOMEDIR}appwebrunning"

# Apache document root for ${APPWEB_HOST} — where the clubs' sign-up forms and claim codes point.
#
# Not hardcoded: it is not recorded anywhere in the repo, and getting it wrong
# means writing over the wrong site. Resolution order:
#   1. $APPWEB_DOCROOT if you exported it
#   2. asked from Apache's own live config
#   3. give up and tell the human
#
# The grep is anchored so the prod name cannot match app.dev.naterenu.app, nor any other
# naterenu vhost. The leading-boundary check is the whole point of this function; do not
# loosen it.
appWebDetectDocroot() {
    if [ -n "${APPWEB_DOCROOT:-}" ]; then
        echo "${APPWEB_DOCROOT}"
        return 0
    fi

    local vhostFile docroot
    # Amazon Linux 2023's apachectl has NO -S (it only wraps systemctl), so ask httpd itself. As ec2-user httpd may
    # not read the certificates and print nothing -- then the files' own ServerName / ServerAlias lines decide: the name
    # must be a WHOLE word there (`ServerName api.naterenu.app` is not naterenu.app; a redirect vhost's
    # `Redirect ... https://naterenu.app/` is not a ServerName). Last: /var/www/<host> (PLAN §1.5), if it is there.
    local hostRe
    hostRe=$(printf '%s' "${APPWEB_HOST}" | sed 's/\./\\./g')
    vhostFile=$( { httpd -S 2>/dev/null || apachectl -S 2>/dev/null; } \
        | grep -iE "namevhost ${hostRe}( |$)" \
        | grep -oE '\(/[^:]+:[0-9]+\)' \
        | head -1 | tr -d '()' | cut -d: -f1)

    if [ -z "${vhostFile}" ]; then
        vhostFile=$(grep -rliE "^[[:space:]]*Server(Name|Alias)[[:space:]](.*[[:space:]])?${hostRe}([[:space:]:]|$)" /etc/httpd/conf.d/ 2>/dev/null \
            | sort | head -1)
    fi
    if [ -z "${vhostFile}" ] && [ -d "/var/www/${APPWEB_HOST}" ]; then
        echo "/var/www/${APPWEB_HOST}"
        return 0
    fi

    if [ -n "${vhostFile}" ] && [ -f "${vhostFile}" ]; then
        # First DocumentRoot in the file that is not commented out.
        docroot=$(grep -iE '^[[:space:]]*DocumentRoot' "${vhostFile}" \
            | head -1 | awk '{print $2}' | tr -d '"')
        if [ -n "${docroot}" ]; then
            echo "${docroot}"
            return 0
        fi
    fi

    return 1
}
