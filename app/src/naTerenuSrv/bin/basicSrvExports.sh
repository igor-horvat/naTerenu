#/bin/bash
# Shared paths for the naTerenuSrv (the console: our admin's and, since task 76, the clubs' klub build)
# server-side deploy scripts. Mirrors the API/bin/basicExports.sh.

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
SRV_SELF_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." 2>/dev/null && pwd)"
SRV_ENV_ERR=""
case "${SRV_SELF_ROOT}" in
    /home/ec2-user/naTerenu_prod|/home/ec2-user/naTerenu_dev)
        export ON_SERVER=1
        SRV_DIR_ENV="${SRV_SELF_ROOT##*_}"
        SRV_NODE_ENV=$(sed -n 's/^[[:space:]]*NODE_ENV=//p' "${SRV_SELF_ROOT}/.env" 2>/dev/null \
            | tail -1 | sed -e "s/^[\"']//" -e "s/[\"']$//" | tr -d '[:space:]' || true)
        case "${SRV_NODE_ENV}" in
            production)  export DEPLOY_ENV=prod ;;
            development) export DEPLOY_ENV=dev ;;
            *) echo "ERROR: NODE_ENV in ${SRV_SELF_ROOT}/.env is '${SRV_NODE_ENV}' -- expected production or development." >&2
               SRV_ENV_ERR=1 ;;
        esac
        if [ -z "${SRV_ENV_ERR}" ] && [ "${DEPLOY_ENV}" != "${SRV_DIR_ENV}" ]; then
            echo "ERROR: ${SRV_SELF_ROOT}/.env says NODE_ENV=${SRV_NODE_ENV}, but this is the ${SRV_DIR_ENV} home." >&2
            SRV_ENV_ERR=1
        fi
        ;;
    *)  export ON_SERVER=0 DEPLOY_ENV="${DEPLOY_ENV:-dev}" ;;
esac
if [ -n "${SRV_ENV_ERR}" ]; then
    return 1 2>/dev/null || exit 1
fi

# An already-exported HOMEDIR wins, so the deploy can be rehearsed against a
# throwaway directory instead of the real one (with HOMEDIR_REHEARSAL=1).
if [ -n "${HOMEDIR:-}" ]; then
    export HOMEDIR
elif [ "${ON_SERVER}" = "1" ]; then
    export HOMEDIR="${SRV_SELF_ROOT}/"
else
    export HOMEDIR="$(cd "${SRV_SELF_ROOT}/../../.." 2>/dev/null && pwd)/"
fi

# WHICH CONSOLE (task 76): the console is built twice (task 75) and each build has its own host, docroot, backups and
# live copy. `SRV_CONSOLE` is set by deploySrvVersion.sh from its `--klub` flag before it sources this file:
#   staff (the default)  our admin's console    admin(.dev).naterenu.app   srvbackups/   srvrunning/
#   klub                 the clubs' console     klub(.dev).naterenu.app    klubbackups/  klubrunning/
# The backups are apart so that `--rollback` of one console can never put the other's files back.
export SRV_CONSOLE="${SRV_CONSOLE:-staff}"
case "${SRV_CONSOLE}" in
    staff|klub) ;;
    *) echo "ERROR: SRV_CONSOLE must be staff or klub, got '${SRV_CONSOLE}'." >&2
       return 1 2>/dev/null || exit 1 ;;
esac

# Where uploaded bundles land (naTerenu/bin/exportSrvToAWSgen.sh scps here).
export SRVEXPORTS="${HOMEDIR}exports"
if [ "${SRV_CONSOLE}" = "klub" ]; then
    # Timestamped tars of whatever was in the docroot before each deploy.
    export SRVBACKUPS="${HOMEDIR}klubbackups"
    # Unpacked copy of what is currently live, for reference/diffing.
    export SRVRUNNING="${HOMEDIR}klubrunning"
else
    export SRVBACKUPS="${HOMEDIR}srvbackups"
    export SRVRUNNING="${HOMEDIR}srvrunning"
fi

# The host this home deploys this console to.
if [ "${SRV_CONSOLE}" = "klub" ]; then
    if [ "${DEPLOY_ENV}" = "prod" ]; then
        export SRV_HOST="klub.naterenu.app"
    else
        export SRV_HOST="klub.dev.naterenu.app"
    fi
elif [ "${DEPLOY_ENV}" = "prod" ]; then
    export SRV_HOST="admin.naterenu.app"
else
    export SRV_HOST="admin.dev.naterenu.app"
fi
# The only document root a klub deploy may write (RUNBOOK-environments.md §4b's vhost): deploySrvVersion.sh refuses any other.
export KLUB_DOCROOT_ONLY="/var/www/${SRV_HOST}"

# Apache document root for ${SRV_HOST} (admin.* / klub.*, prod or dev).
#
# The console MOVED here from naterenu.app, which is now the public
# naTerenuWeb site. Every hostname ends in naterenu.app, so the pattern
# below is anchored on the full host (admin.* or klub.*) — a bare grep for 'naterenu\.app'
# matches EVERY vhost and `head -1` would then pick whichever Apache printed
# first, deploying a console over the public site or over the other console. Do not loosen it.
#
# Not hardcoded: it is not recorded anywhere in the repo, and getting it wrong
# means writing over the wrong site. Resolution order:
#   1. $SRV_DOCROOT (our admin's) or $KLUB_DOCROOT (the clubs') if you exported it -- two names, so a SRV_DOCROOT left in
#      the shell from an admin deploy never sends a klub deploy into admin's docroot
#   2. asked from Apache's own live config
#   3. give up and tell the human
srvDetectDocroot() {
    if [ "${SRV_CONSOLE}" = "klub" ]; then
        if [ -n "${KLUB_DOCROOT:-}" ]; then
            echo "${KLUB_DOCROOT}"
            return 0
        fi
    elif [ -n "${SRV_DOCROOT:-}" ]; then
        echo "${SRV_DOCROOT}"
        return 0
    fi

    local vhostFile docroot
    # Amazon Linux 2023's apachectl has NO -S (it only wraps systemctl), so ask httpd itself. As ec2-user httpd may
    # not read the certificates and print nothing -- then the files' own ServerName / ServerAlias lines decide: the name
    # must be a WHOLE word there (`ServerName api.naterenu.app` is not naterenu.app; a redirect vhost's
    # `Redirect ... https://naterenu.app/` is not a ServerName). Last: /var/www/<host> (RUNBOOK-environments.md §6), if it is there.
    local hostRe
    hostRe=$(printf '%s' "${SRV_HOST}" | sed 's/\./\\./g')
    vhostFile=$( { httpd -S 2>/dev/null || apachectl -S 2>/dev/null; } \
        | grep -iE "namevhost ${hostRe}( |$)" \
        | grep -oE '\(/[^:]+:[0-9]+\)' \
        | head -1 | tr -d '()' | cut -d: -f1)

    if [ -z "${vhostFile}" ]; then
        vhostFile=$(grep -rliE "^[[:space:]]*Server(Name|Alias)[[:space:]](.*[[:space:]])?${hostRe}([[:space:]:]|$)" /etc/httpd/conf.d/ 2>/dev/null \
            | sort | head -1)
    fi
    if [ -z "${vhostFile}" ] && [ -d "/var/www/${SRV_HOST}" ]; then
        echo "/var/www/${SRV_HOST}"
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
