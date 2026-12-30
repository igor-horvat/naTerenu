#/bin/bash
#
# SERVER-SIDE deploy of the naTerenuSrv console: our admin's (staff) or, with --klub, the clubs' (task 76). Runs on the
# Staronaut box, not on your laptop. Counterpart to the API/bin/prepareThatVersion.sh + runWorkingToRunning.sh.
#
#   bash bin/deploySrvVersion.sh exports/srv_dev_2026-07-31T09-47-00.tar.bz2          # admin(.dev).naterenu.app
#   bash bin/deploySrvVersion.sh --klub exports/klub_dev_2026-12-23T10-00-00.tar.bz2  # klub(.dev).naterenu.app
#   printf 'y\n' | bash bin/deploySrvVersion.sh [--klub] --rollback                   # undo that console's last deploy
#   bash bin/deploySrvVersion.sh [--klub] --list                                      # that console's backups
#
# The console is one source built twice (task 75): each build has its own archive (srv_ / klub_), host, docroot, backups
# (srvbackups/ / klubbackups/) and live copy (srvrunning/ / klubrunning/) -- basicSrvExports.sh. --klub deploys ONLY into
# /var/www/klub(.dev).naterenu.app (the vhost of RUNBOOK-environments.md §4b) and refuses any other docroot; without it the
# script is admin's, as before, and refuses a docroot that is klub's.
#
# There is no working/running two-phase split like the API has: that exists so
# `npm install` can finish before the swap. A static bundle has nothing to prepare
# — the files ARE the deploy — so this is one step, with a backup taken first.
#
# `set -e` rather than the bare `set -xv` the API scripts use: this one overwrites
# a live document root, and a half-finished extract is worse than a clean abort.
set -eo pipefail

# Which console. Parsed before basicSrvExports.sh is sourced: the host, the backups and the live copy follow it.
SRV_CONSOLE="staff"
if [ "${1:-}" = "--klub" ]; then
    SRV_CONSOLE="klub"
    shift
fi
export SRV_CONSOLE
SELF_DIR="$(cd "$(dirname "${0}")" && pwd)"
FLAG=""; [ "${SRV_CONSOLE}" = "klub" ] && FLAG="--klub "

# Which home (prod or dev) comes from where bin/ lives, cross-checked against
# NODE_ENV in that home's .env -- see basicSrvExports.sh.
source "${SELF_DIR}/basicSrvExports.sh" || exit 1
set -u

if [ "${ON_SERVER}" != "1" ] && [ -z "${HOMEDIR_REHEARSAL:-}" ]; then
    echo "Ovaj script se pokrece SAMO na serveru, iz ~/naTerenu_prod/bin (prod) ili ~/naTerenu_dev/bin (dev)." >&2
    exit 1
fi
if [ "${SRV_CONSOLE}" = "klub" ]; then
    echo "==> console : klub, the clubs' console  (${SRV_HOST})"
else
    echo "==> console : staff, our admin's console  (${SRV_HOST})"
fi
echo "==> env     : ${DEPLOY_ENV}"

# Which site to verify after deploying. Overridable so a rehearsal can point
# somewhere harmless, or be skipped with SRV_BASE_URL=.
SRV_BASE_URL="${SRV_BASE_URL-https://${SRV_HOST}}"

# --warning=... is GNU tar only. The server has GNU tar (so the flag suppresses the
# macOS-xattr keyword noise the API scripts also silence), but BSD/macOS tar aborts
# on the unknown option — which would make this script impossible to rehearse
# locally. Probe instead of assuming. No spaces in the value, so unquoted use below
# is safe and keeps it out of the way when empty.
if tar --help 2>&1 | grep -q -- '--warning'; then
    TAR_WARN="--warning=no-unknown-keyword"
else
    TAR_WARN=""
fi

cd "${HOMEDIR}"
mkdir -p "${SRVBACKUPS}"

# ── resolve the document root ────────────────────────────────────────────────
DOCROOT=$(srvDetectDocroot || true)
if [ -z "${DOCROOT}" ]; then
    if [ "${SRV_CONSOLE}" = "klub" ]; then ENVVAR="KLUB_DOCROOT"; else ENVVAR="SRV_DOCROOT"; fi
    cat >&2 <<EOF
ERROR: could not work out the Apache document root for
${SRV_HOST}.

Find it with either of:
    sudo httpd -S 2>&1 | grep -i naterenu          # (Amazon Linux 2023: apachectl has no -S)
    grep -ri documentroot /etc/httpd/conf.d/

Note there are several naterenu vhosts -- admin.naterenu.app and klub.naterenu.app (the
two consoles of ~/naTerenu_prod), admin.dev.naterenu.app and klub.dev.naterenu.app (those
of ~/naTerenu_dev), the sites and the app hosts. Take the docroot of ${SRV_HOST}
(RUNBOOK-environments.md §4: /var/www/${SRV_HOST}). No vhost for klub yet: §4b first.

then re-run with it set explicitly:
    ${ENVVAR}=/var/www/${SRV_HOST} bash bin/deploySrvVersion.sh ${FLAG}<export.tar.bz2>
EOF
    exit 1
fi

# ONE CONSOLE, ONE DOCROOT. The clubs' build goes into /var/www/klub(.dev).naterenu.app and nowhere else (on a rehearsal
# off the server: a folder of that name); our admin's never into a klub docroot. A wrong vhost, a mistyped KLUB_DOCROOT or a
# docroot found for the other console stops here, before a backup or a file is touched.
DOCROOT="${DOCROOT%/}"
if [ "${SRV_CONSOLE}" = "klub" ]; then
    if [ "${ON_SERVER}" = "1" ] && [ "${DOCROOT}" != "${KLUB_DOCROOT_ONLY}" ]; then
        echo "ERROR: the clubs' console deploys into ${KLUB_DOCROOT_ONLY} only, not '${DOCROOT}'." >&2
        echo "       Check the vhost of ${SRV_HOST} (RUNBOOK-environments.md §4b) and KLUB_DOCROOT." >&2
        exit 1
    fi
    if [ "$(basename "${DOCROOT}")" != "${SRV_HOST}" ]; then
        echo "ERROR: the clubs' console deploys into a folder named ${SRV_HOST} only, not '${DOCROOT}'." >&2
        exit 1
    fi
else
    case "$(basename "${DOCROOT}")" in
        klub.*)
            echo "ERROR: '${DOCROOT}' is the clubs' console's docroot; our admin's console never goes there." >&2
            echo "       For klub: bash bin/deploySrvVersion.sh --klub exports/klub_${DEPLOY_ENV}_<stamp>.tar.bz2" >&2
            exit 1 ;;
    esac
fi

if [ ! -d "${DOCROOT}" ]; then
    echo "ERROR: document root '${DOCROOT}' is not a directory." >&2
    exit 1
fi

# Only escalate if we actually have to. A docroot owned by ec2-user needs no sudo,
# and asking for it anyway turns an unattended deploy into a password prompt.
if [ -w "${DOCROOT}" ]; then
    SUDO=""
else
    SUDO="sudo"
fi

# ── --list ───────────────────────────────────────────────────────────────────
if [ "${1:-}" = "--list" ]; then
    echo "docroot : ${DOCROOT}"
    echo "backups : ${SRVBACKUPS}"
    ls -1t "${SRVBACKUPS}" 2>/dev/null || echo "  (none yet)"
    exit 0
fi

# ── --rollback ───────────────────────────────────────────────────────────────
if [ "${1:-}" = "--rollback" ]; then
    LAST=$(ls -1t "${SRVBACKUPS}"/docroot_*.tar.bz2 2>/dev/null | head -1 || true)
    if [ -z "${LAST}" ]; then
        echo "ERROR: no backup to roll back to in ${SRVBACKUPS}" >&2
        exit 1
    fi
    echo "==> rolling back ${DOCROOT} from $(basename "${LAST}")"
    read -r -p "    this replaces the live site. continue? [y/N] " ok
    [ "${ok}" = "y" ] || { echo "aborted."; exit 1; }

    # Back up the (broken) current state too, so a rollback is itself undoable.
    ${SUDO} tar cfj "${SRVBACKUPS}/docroot_prerollback_$(date +%Y-%m-%dT%H-%M-%S).tar.bz2" \
        --no-xattrs -C "${DOCROOT}" . 2>/dev/null || true

    ${SUDO} find "${DOCROOT}" -mindepth 1 -delete
    ${SUDO} tar xfj "${LAST}" ${TAR_WARN} -C "${DOCROOT}"
    echo "==> rolled back. hard-refresh the browser."
    exit 0
fi

# ── deploy ───────────────────────────────────────────────────────────────────
if [ $# -lt 1 ]; then
    echo "Script was invoked without parameters." >&2
    echo "usage: bash bin/deploySrvVersion.sh [--klub] <exports/srv_*.tar.bz2 | exports/klub_*.tar.bz2> | --rollback | --list" >&2
    exit 1
fi

ARCHIVE="${1}"
[ -f "${ARCHIVE}" ] || { echo "EXPORT FILE ne postoji: ${ARCHIVE}" >&2; exit 1; }

echo "==> archive : ${ARCHIVE}"
echo "==> docroot : ${DOCROOT}"

# Refuse an archive that is not what we think it is, BEFORE touching the docroot.
# The bundle lives under web/ in the tar; .htaccess is the SPA rewrite, without
# which every route but / would 404 on a cold load.
#
# Matched with a leading `./` optional: GNU and BSD tar disagree about whether
# entries are listed as "web/index.html" or "./web/index.html" depending on how the
# archive was created, and an exact match silently rejects valid exports.
ARCHIVE_LIST=$(tar tfj "${ARCHIVE}")
for required in "web/index\.html" "web/\.htaccess"; do
    # (\./)? — the whole "./" prefix is optional, not just the slash.
    if ! printf '%s\n' "${ARCHIVE_LIST}" | grep -qE "^(\./)?${required}$"; then
        echo "ERROR: ${required//\\/} missing from the archive — wrong or broken export." >&2
        exit 1
    fi
done

# Refuse an archive built for the OTHER environment. The API URL is baked into the
# bundle, so a dev build in the prod docroot is a live site talking to the test
# API -- and nothing would look wrong until someone's data went missing. The export
# writes TARGET at the archive root; this home's environment comes from where bin/
# lives. (The bundle itself is checked too, below.)
ARCHIVE_TARGET=$(tar xOfj "${ARCHIVE}" TARGET 2>/dev/null | tr -d '[:space:]' || true)
if [ "${ARCHIVE_TARGET}" != "${DEPLOY_ENV}" ]; then
    echo "ERROR: this archive was built for '${ARCHIVE_TARGET:-<no TARGET file: an export from before 2026-10-06>}'," >&2
    echo "       but this is the '${DEPLOY_ENV}' home (${HOMEDIR})." >&2
    echo "       Rebuild with:  TARGET=${DEPLOY_ENV} bash bin/exportSrvToAWSgen.sh ${FLAG}" >&2
    exit 1
fi
echo "==> target  : ${ARCHIVE_TARGET}"

# Refuse an archive of the OTHER console (task 76): our admin's screens on the clubs' address, or the clubs' build where
# our admin signs in. The export writes CONSOLE at the archive root.
ARCHIVE_CONSOLE=$(tar xOfj "${ARCHIVE}" CONSOLE 2>/dev/null | tr -d '[:space:]' || true)
if [ "${ARCHIVE_CONSOLE}" != "${SRV_CONSOLE}" ]; then
    echo "ERROR: this archive is the '${ARCHIVE_CONSOLE:-<no CONSOLE file: an export from before task 76>}' console," >&2
    echo "       but this deploy is '${SRV_CONSOLE}' (${SRV_HOST})." >&2
    if [ "${ARCHIVE_CONSOLE}" = "klub" ]; then
        echo "       The clubs' console:  bash bin/deploySrvVersion.sh --klub ${ARCHIVE}" >&2
    elif [ "${ARCHIVE_CONSOLE}" = "staff" ]; then
        echo "       Our admin's console: bash bin/deploySrvVersion.sh ${ARCHIVE}" >&2
    else
        echo "       Rebuild with:  TARGET=${DEPLOY_ENV} bash bin/exportSrvToAWSgen.sh ${FLAG}" >&2
    fi
    exit 1
fi
echo "==> console : ${ARCHIVE_CONSOLE} (the archive says so)"

# ── 1. stage ─────────────────────────────────────────────────────────────────
# Unpack somewhere harmless first, so a corrupt tar cannot leave the live site
# half-written.
STAGE=$(mktemp -d "${HOMEDIR}srvstage.XXXXXX")
trap 'rm -rf "${STAGE}"' EXIT
tar xfj "${ARCHIVE}" ${TAR_WARN} --strip-components=1 -C "${STAGE}" web
[ -f "${STAGE}/index.html" ] || { echo "ERROR: staging looks wrong." >&2; exit 1; }
echo "==> staged $(find "${STAGE}" -type f | wc -l | tr -d ' ') files"

# THE BUNDLE ITSELF (bin/checkSrvBundle.sh, the export's own check): this environment's API and no other's, this console's
# mark, the SPA rewrite, noindex. The TARGET and CONSOLE lines above are what the export wrote; this is what was built.
CHECKER="${SELF_DIR}/checkSrvBundle.sh"
if [ ! -f "${CHECKER}" ]; then
    echo "ERROR: ${CHECKER} is missing (it comes in the API archive since task 76). Lift it out of this archive:" >&2
    echo "       tar xvfj ${ARCHIVE} bin/checkSrvBundle.sh" >&2
    exit 1
fi
bash "${CHECKER}" "${STAGE}" "${DEPLOY_ENV}" "${SRV_CONSOLE}" || {
    echo "ERROR: the archive's bundle was refused (above). Nothing was touched." >&2
    exit 1
}

# ── 2. back up what is live now ──────────────────────────────────────────────
BACKUP="${SRVBACKUPS}/docroot_$(date +%Y-%m-%dT%H-%M-%S).tar.bz2"
if [ -n "$(ls -A "${DOCROOT}" 2>/dev/null)" ]; then
    echo "==> backing up current docroot -> $(basename "${BACKUP}")"
    ${SUDO} tar cfj "${BACKUP}" --no-xattrs -C "${DOCROOT}" .
else
    echo "==> docroot is empty, nothing to back up"
fi

# ── 3. replace ───────────────────────────────────────────────────────────────
# Clear then copy, so stale files from the previous build do not linger. On the
# first deploy to a console's subdomain the docroot is empty, and there is nothing
# to clear.
echo "==> replacing docroot contents"
${SUDO} find "${DOCROOT}" -mindepth 1 -delete
${SUDO} cp -a "${STAGE}/." "${DOCROOT}/"

# Apache must be able to read them; .htaccess is easy to forget because `cp -a`
# preserves whatever the tar carried.
${SUDO} chmod -R a+rX "${DOCROOT}"

# ── 4. keep an unpacked copy of what is live ─────────────────────────────────
rm -rf "${SRVRUNNING}"
mkdir -p "${SRVRUNNING}"
cp -a "${STAGE}/." "${SRVRUNNING}/"

# ── 5. verify ────────────────────────────────────────────────────────────────
echo "==> deployed:"
ls -la "${DOCROOT}"

if [ -z "${SRV_BASE_URL}" ]; then
    echo
    echo "DONE (live check skipped: SRV_BASE_URL is empty)."
    exit 0
fi

# A route of THIS console: the clubs' Pregled, our admin's Korisnici. Any path is rewritten to index.html; the name only
# makes the line readable.
if [ "${SRV_CONSOLE}" = "klub" ]; then DEEP_PATH="/club/overview"; else DEEP_PATH="/users"; fi

echo
echo "==> checking ${SRV_BASE_URL}"
# / must serve the app, and a deep route must be REWRITTEN to index.html rather
# than 404 — a wrong AllowOverride or a missing mod_rewrite is the one failure that
# leaves the home page working and everything else broken, so it is worth an
# explicit check rather than trusting the upload. And the page / serves must be the
# index.html just deployed: another one means the host's vhost points at another
# docroot (the other console's, say), which no status code shows.
ROOT_CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "${SRV_BASE_URL}/" || echo "000")
DEEP_CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "${SRV_BASE_URL}${DEEP_PATH}" || echo "000")
DEEP_ROBOTS=$(curl -s -o /dev/null -D - --max-time 15 "${SRV_BASE_URL}${DEEP_PATH}" | grep -i '^x-robots-tag' | tr -d '\r' || true)
SERVED=$(mktemp)
curl -s --max-time 15 -o "${SERVED}" "${SRV_BASE_URL}/" || true
if cmp -s "${SERVED}" "${DOCROOT}/index.html"; then SAME="the index.html just deployed"; else SAME="NOT the index.html just deployed"; fi
rm -f "${SERVED}"
printf '    %-14s HTTP %s   (%s)\n' "/" "${ROOT_CODE}" "${SAME}"
printf '    %-14s HTTP %s   (must be 200 — 404 means the SPA rewrite is not active)\n' "${DEEP_PATH}" "${DEEP_CODE}"
printf '    %-14s %s\n' "" "${DEEP_ROBOTS:-NO X-Robots-Tag (the NOINDEX line of the vhost, RUNBOOK §4)}"

if [ "${DEEP_CODE}" != "200" ]; then
    cat <<EOF

WARNING: the deep route did not rewrite. Check that the vhost allows .htaccess:

    <Directory "${DOCROOT}">
        AllowOverride All
    </Directory>

and that mod_rewrite is loaded (sudo httpd -M | grep rewrite).
Roll back with: printf 'y\n' | bash bin/deploySrvVersion.sh ${FLAG}--rollback
EOF
    exit 1
fi
if [ "${SAME}" != "the index.html just deployed" ]; then
    cat <<EOF

WARNING: ${SRV_BASE_URL}/ does not serve the index.html just written into ${DOCROOT}.
The vhost of ${SRV_HOST} points at another document root:
    sudo httpd -S 2>&1 | grep -i ${SRV_HOST}
    grep -i documentroot /etc/httpd/conf.d/*.conf
Roll back with: printf 'y\n' | bash bin/deploySrvVersion.sh ${FLAG}--rollback
EOF
    exit 1
fi

echo
echo "DONE. No Apache restart needed — static files and .htaccess are read per request."
echo "Hard-refresh once; the previous index.html may still be in your browser cache."
