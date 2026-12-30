#/bin/bash
# Shared paths for the naTerenuWeb (the site) server-side deploy scripts. Ported from
# weAndMe's. Mirrors naTerenuSrv/bin/basicSrvExports.sh, which mirrors api/bin/basicExports.sh.
#
# Separate WEB* paths rather than reusing the SRV* ones: the two apps deploy to
# two different document roots on the same box, and sharing a backup directory
# would mean a naTerenuWeb --rollback could restore the admin console over the
# site.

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
WEB_SELF_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." 2>/dev/null && pwd)"
WEB_ENV_ERR=""
case "${WEB_SELF_ROOT}" in
    /home/ec2-user/naTerenu_prod|/home/ec2-user/naTerenu_dev)
        export ON_SERVER=1
        WEB_DIR_ENV="${WEB_SELF_ROOT##*_}"
        WEB_NODE_ENV=$(sed -n 's/^[[:space:]]*NODE_ENV=//p' "${WEB_SELF_ROOT}/.env" 2>/dev/null \
            | tail -1 | sed -e "s/^[\"']//" -e "s/[\"']$//" | tr -d '[:space:]' || true)
        case "${WEB_NODE_ENV}" in
            production)  export DEPLOY_ENV=prod ;;
            development) export DEPLOY_ENV=dev ;;
            *) echo "ERROR: NODE_ENV in ${WEB_SELF_ROOT}/.env is '${WEB_NODE_ENV}' -- expected production or development." >&2
               WEB_ENV_ERR=1 ;;
        esac
        if [ -z "${WEB_ENV_ERR}" ] && [ "${DEPLOY_ENV}" != "${WEB_DIR_ENV}" ]; then
            echo "ERROR: ${WEB_SELF_ROOT}/.env says NODE_ENV=${WEB_NODE_ENV}, but this is the ${WEB_DIR_ENV} home." >&2
            WEB_ENV_ERR=1
        fi
        ;;
    *)  export ON_SERVER=0 DEPLOY_ENV="${DEPLOY_ENV:-dev}" ;;
esac
if [ -n "${WEB_ENV_ERR}" ]; then
    return 1 2>/dev/null || exit 1
fi

# An already-exported HOMEDIR wins, so the deploy can be rehearsed against a
# throwaway directory instead of the real one (with HOMEDIR_REHEARSAL=1).
if [ -n "${HOMEDIR:-}" ]; then
    export HOMEDIR
elif [ "${ON_SERVER}" = "1" ]; then
    export HOMEDIR="${WEB_SELF_ROOT}/"
else
    export HOMEDIR="$(cd "${WEB_SELF_ROOT}/../../.." 2>/dev/null && pwd)/"
fi

# The site's hostname for this environment, and the regex that finds its vhost.
# (^|[^.[:alnum:]-]) in front (added where the regex is used) rejects any
# subdomain -- so the prod pattern refuses admin., app., api., dev. and www.naterenu.app
# (www is a redirect with no docroot), and the dev pattern refuses admin.dev., app.dev.
# and api.dev.naterenu.app. Hosts: PLAN §1.5, api/src/configs/hosts.ts.
if [ "${DEPLOY_ENV}" = "dev" ]; then
    export WEB_HOST="dev.naterenu.app"
    WEB_HOST_RE='dev\.naterenu\.app'
else
    export WEB_HOST="naterenu.app"
    WEB_HOST_RE='naterenu\.app'
fi

# Where uploaded bundles land (naTerenu/app/bin/exportWebToAWSgen.sh scps here).
export WEBEXPORTS="${HOMEDIR}exports"
# Timestamped tars of whatever was in the docroot before each deploy.
export WEBBACKUPS="${HOMEDIR}webbackups"
# Unpacked copy of what is currently live, for reference/diffing.
export WEBRUNNING="${HOMEDIR}webrunning"

# Apache document root for ${WEB_HOST} — the PUBLIC site of this environment.
#
# Not hardcoded: it is not recorded anywhere in the repo, and getting it wrong
# means writing over the wrong site. Resolution order:
#   1. $WEB_DOCROOT if you exported it
#   2. asked from Apache's own live config
#   3. give up and tell the human
#
# The grep is anchored so it cannot match admin.(dev.)naterenu.app or klub.(dev.)naterenu.app
# (the two consoles' vhosts; klub since task 76), app.(dev.)naterenu.app (the app's web build), api.* or
# www.naterenu.app (a redirect with no docroot at all). `grep -i` on a
# bare 'naterenu\.app' matches ALL of them, and `head -1` would then
# pick whichever Apache happened to print first — deploying the public site over
# the admin console. The leading-boundary check is the whole point of this
# function; do not loosen it.
webDetectDocroot() {
    if [ -n "${WEB_DOCROOT:-}" ]; then
        echo "${WEB_DOCROOT}"
        return 0
    fi

    local vhostFile docroot
    # Amazon Linux 2023's apachectl has NO -S (it only wraps systemctl), so ask httpd itself. As ec2-user httpd may
    # not read the certificates and print nothing -- then the files' own ServerName / ServerAlias lines decide: the name
    # must be a WHOLE word there (`ServerName api.naterenu.app` is not naterenu.app; a redirect vhost's
    # `Redirect ... https://naterenu.app/` is not a ServerName). Last: /var/www/<host> (RUNBOOK-environments.md §6), if it is there.
    local hostRe
    hostRe=$(printf '%s' "${WEB_HOST}" | sed 's/\./\\./g')
    vhostFile=$( { httpd -S 2>/dev/null || apachectl -S 2>/dev/null; } \
        | grep -iE "namevhost ${hostRe}( |$)" \
        | grep -oE '\(/[^:]+:[0-9]+\)' \
        | head -1 | tr -d '()' | cut -d: -f1)

    if [ -z "${vhostFile}" ]; then
        vhostFile=$(grep -rliE "^[[:space:]]*Server(Name|Alias)[[:space:]](.*[[:space:]])?${hostRe}([[:space:]:]|$)" /etc/httpd/conf.d/ 2>/dev/null \
            | sort | head -1)
    fi
    if [ -z "${vhostFile}" ] && [ -d "/var/www/${WEB_HOST}" ]; then
        echo "/var/www/${WEB_HOST}"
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
