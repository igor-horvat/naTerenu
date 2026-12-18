#/bin/bash
#
# SERVER-SIDE deploy of the APP'S WEB BUILD (naTerenuApp for the browser, task 06) at
# app.naterenu.app / app.dev.naterenu.app -- where the clubs' sign-up forms and claim codes point. Runs on the
# Staronaut box, not on your laptop. A copy of the site's deploy script (naTerenuWeb/bin/)
# with its own names. Nothing is deployed yet: the domain naterenu.app exists (2026-12-09), the server homes do not (ORDERTODO.md).
#
#   bash bin/deployAppWebVersion.sh exports/appweb_dev_2026-11-08T21-00-00.tar.bz2
#   bash bin/deployAppWebVersion.sh --rollback          # undo the last deploy
#   bash bin/deployAppWebVersion.sh --list              # show available backups
#
# There is no working/running two-phase split like the API has: that exists so
# `npm install` can finish before the swap. A static bundle has nothing to prepare
# — the files ARE the deploy — so this is one step, with a backup taken first.
#
# `set -e` rather than the bare `set -xv` the API scripts use: this one overwrites
# a live document root, and a half-finished extract is worse than a clean abort.
set -eo pipefail

# Which home (prod or dev) comes from where bin/ lives, cross-checked against
# NODE_ENV in that home's .env -- see basicAppWebExports.sh.
source $(dirname ${0})"/basicAppWebExports.sh" || exit 1
set -u

if [ "${ON_SERVER}" != "1" ] && [ -z "${HOMEDIR_REHEARSAL:-}" ]; then
    echo "Ovaj script se pokrece SAMO na serveru, iz ~/naTerenu_prod/bin (prod) ili ~/naTerenu_dev/bin (dev)." >&2
    exit 1
fi
echo "==> env     : ${DEPLOY_ENV}  (${APPWEB_HOST})"

# Which site to verify after deploying. Overridable so a rehearsal can point
# somewhere harmless, or be skipped with APPWEB_BASE_URL=.
APPWEB_BASE_URL="${APPWEB_BASE_URL-https://${APPWEB_HOST}}"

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
mkdir -p "${APPWEBBACKUPS}"

# ── resolve the document root ────────────────────────────────────────────────
DOCROOT=$(appWebDetectDocroot || true)
if [ -z "${DOCROOT}" ]; then
    cat >&2 <<EOF2
ERROR: could not work out the Apache document root for ${APPWEB_HOST}.

Find it with either of:
    sudo httpd -S 2>&1 | grep -i naterenu          # (Amazon Linux 2023: apachectl has no -S)
    grep -ri documentroot /etc/httpd/conf.d/

Note there are several naterenu vhosts — the site (dev.)naterenu.app, the consoles
admin.(dev.)naterenu.app, the API api.(dev.)naterenu.app and this one, the app's web build
app.(dev.)naterenu.app. Take the docroot of ${APPWEB_HOST}.

then re-run with it set explicitly:
    APPWEB_DOCROOT=/var/www/${APPWEB_HOST} bash bin/deployAppWebVersion.sh <export.tar.bz2>
EOF2
    exit 1
fi

if [ ! -d "${DOCROOT}" ]; then
    echo "ERROR: document root '${DOCROOT}' is not a directory." >&2
    exit 1
fi

# Last line of defence against a vhost mix-up: the docroot must be named after this host
# (/var/www/<host>, PLAN §1.5), never the site's or the console's -- unless given by hand.
case "${DOCROOT}" in
    */${APPWEB_HOST}|*/${APPWEB_HOST}/) ;;
    *) if [ -z "${APPWEB_DOCROOT:-}" ]; then
           echo "ERROR: resolved docroot '${DOCROOT}' is not named after ${APPWEB_HOST}. Refusing;" >&2
           echo "       pass APPWEB_DOCROOT=<dir> if that really is the app host's." >&2
           exit 1
       fi ;;
esac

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
    echo "backups : ${APPWEBBACKUPS}"
    ls -1t "${APPWEBBACKUPS}" 2>/dev/null || echo "  (none yet)"
    exit 0
fi

# ── --rollback ───────────────────────────────────────────────────────────────
if [ "${1:-}" = "--rollback" ]; then
    LAST=$(ls -1t "${APPWEBBACKUPS}"/docroot_*.tar.bz2 2>/dev/null | head -1 || true)
    if [ -z "${LAST}" ]; then
        echo "ERROR: no backup to roll back to in ${APPWEBBACKUPS}" >&2
        exit 1
    fi
    echo "==> rolling back ${DOCROOT} from $(basename "${LAST}")"
    read -r -p "    this replaces the live site. continue? [y/N] " ok
    [ "${ok}" = "y" ] || { echo "aborted."; exit 1; }

    # Back up the (broken) current state too, so a rollback is itself undoable.
    ${SUDO} tar cfj "${APPWEBBACKUPS}/docroot_prerollback_$(date +%Y-%m-%dT%H-%M-%S).tar.bz2" \
        --no-xattrs -C "${DOCROOT}" . 2>/dev/null || true

    ${SUDO} find "${DOCROOT}" -mindepth 1 -delete
    ${SUDO} tar xfj "${LAST}" ${TAR_WARN} -C "${DOCROOT}"
    echo "==> rolled back. hard-refresh the browser."
    exit 0
fi

# ── deploy ───────────────────────────────────────────────────────────────────
if [ $# -lt 1 ]; then
    echo "Script was invoked without parameters." >&2
    echo "usage: bash bin/deployAppWebVersion.sh <exports/appweb_*.tar.bz2> | --rollback | --list" >&2
    exit 1
fi

ARCHIVE="${1}"
[ -f "${ARCHIVE}" ] || { echo "EXPORT FILE ne postoji: ${ARCHIVE}" >&2; exit 1; }

echo "==> archive : ${ARCHIVE}"
echo "==> docroot : ${DOCROOT}"

# Refuse an archive that is not what we think it is, BEFORE touching the docroot.
# The bundle lives under web/ in the tar; .htaccess is the SPA rewrite, without which every
# /p/<code> would 404 on a cold load. web/_expo/ marks an Expo web export (the site and
# the console are Vite builds).
ARCHIVE_LIST=$(tar tfj "${ARCHIVE}")
for required in "web/index\.html" "web/\.htaccess" "web/robots\.txt" "web/_expo/" "web/\.well-known/apple-app-site-association" "web/\.well-known/assetlinks\.json"; do
    # (\./)? — the whole "./" prefix is optional, not just the slash: GNU and BSD
    # tar disagree about whether entries are listed with it.
    if ! printf '%s\n' "${ARCHIVE_LIST}" | grep -qE "^(\./)?${required}$"; then
        echo "ERROR: ${required//\\/} missing from the archive — wrong or broken export." >&2
        exit 1
    fi
done

# Refuse an archive built for the OTHER environment. The API URL is baked into the
# bundle, so a dev build in the prod docroot takes real parents' sign-ups into the
# test API, and a prod build on the dev host sends test data to the live clubs.
# The export writes TARGET at the archive root; this
# home's environment comes from where bin/ lives.
ARCHIVE_TARGET=$(tar xOfj "${ARCHIVE}" TARGET 2>/dev/null | tr -d '[:space:]' || true)
if [ "${ARCHIVE_TARGET}" != "${DEPLOY_ENV}" ]; then
    echo "ERROR: this archive was built for '${ARCHIVE_TARGET:-<no TARGET file: an export from before 2026-10-06>}'," >&2
    echo "       but this is the '${DEPLOY_ENV}' home (${HOMEDIR})." >&2
    echo "       Rebuild with:  TARGET=${DEPLOY_ENV} bash bin/exportAppWebToAWSgen.sh" >&2
    exit 1
fi
echo "==> target  : ${ARCHIVE_TARGET}"

# ── 1. stage ─────────────────────────────────────────────────────────────────
# Unpack somewhere harmless first, so a corrupt tar cannot leave the live site
# half-written.
STAGE=$(mktemp -d "${HOMEDIR}appwebstage.XXXXXX")
trap 'rm -rf "${STAGE}"' EXIT
tar xfj "${ARCHIVE}" ${TAR_WARN} --strip-components=1 -C "${STAGE}" web
[ -f "${STAGE}/index.html" ] || { echo "ERROR: staging looks wrong." >&2; exit 1; }
echo "==> staged $(find "${STAGE}" -type f | wc -l | tr -d ' ') files"

# ── 2. back up what is live now ──────────────────────────────────────────────
BACKUP="${APPWEBBACKUPS}/docroot_$(date +%Y-%m-%dT%H-%M-%S).tar.bz2"
if [ -n "$(ls -A "${DOCROOT}" 2>/dev/null)" ]; then
    echo "==> backing up current docroot -> $(basename "${BACKUP}")"
    ${SUDO} tar cfj "${BACKUP}" --no-xattrs -C "${DOCROOT}" .
else
    echo "==> docroot is empty, nothing to back up"
fi

# ── 3. replace ───────────────────────────────────────────────────────────────
# Clear then copy, so stale files from the previous build do not linger.
echo "==> replacing docroot contents"
${SUDO} find "${DOCROOT}" -mindepth 1 -delete
${SUDO} cp -a "${STAGE}/." "${DOCROOT}/"

# Apache must be able to read them; .htaccess is easy to forget because `cp -a`
# preserves whatever the tar carried.
${SUDO} chmod -R a+rX "${DOCROOT}"

# ── 4. keep an unpacked copy of what is live ─────────────────────────────────
rm -rf "${APPWEBRUNNING}"
mkdir -p "${APPWEBRUNNING}"
cp -a "${STAGE}/." "${APPWEBRUNNING}/"

# ── 5. verify ────────────────────────────────────────────────────────────────
echo "==> deployed:"
ls -la "${DOCROOT}"

if [ -z "${APPWEB_BASE_URL}" ]; then
    echo
    echo "DONE (live check skipped: APPWEB_BASE_URL is empty)."
    exit 0
fi

echo
echo "==> checking ${APPWEB_BASE_URL}"
# / must serve the app, and a deep route must be REWRITTEN to index.html rather
# than 404 — a wrong AllowOverride or a missing mod_rewrite is the one failure that
# leaves the home page working and everything else broken. /p/<code> is the deep route
# worth checking by name: it is printed on the clubs' letters. It must also carry
# X-Robots-Tag: noindex (PLAN §2.6), and the universal-link file must be JSON.
ROOT_CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "${APPWEB_BASE_URL}/" || echo "000")
DEEP_CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 \
    "${APPWEB_BASE_URL}/p/DEPLOYCHK" || echo "000")
DEEP_ROBOTS=$(curl -s -o /dev/null -D - --max-time 15 \
    "${APPWEB_BASE_URL}/p/DEPLOYCHK" | grep -i '^x-robots-tag' | tr -d '\r' || true)
AASA=$(curl -s -o /dev/null -w '%{http_code} %{content_type}' --max-time 15 \
    "${APPWEB_BASE_URL}/.well-known/apple-app-site-association" || echo "000")
echo "    /                       HTTP ${ROOT_CODE}"
echo "    /p/<code>               HTTP ${DEEP_CODE}   (must be 200 — 404 means the SPA rewrite is not active)"
echo "                            ${DEEP_ROBOTS:-NO X-Robots-Tag (mod_headers missing?)}"
echo "    /.well-known/apple-app-site-association  ${AASA}   (must be 200 application/json)"

if [ "${DEEP_CODE}" != "200" ]; then
    cat <<EOF2

WARNING: the deep route did not rewrite. Check that the vhost allows .htaccess:

    <Directory "${DOCROOT}">
        AllowOverride All
    </Directory>

and that mod_rewrite is loaded (sudo httpd -M | grep rewrite).

This one matters more than usual: the clubs' letters print
${APPWEB_BASE_URL}/p/..., so a broken rewrite stops every parent without the app.

Roll back with: bash bin/deployAppWebVersion.sh --rollback
EOF2
    exit 1
fi

echo
echo "DONE. No Apache restart needed — static files and .htaccess are read per request."
echo "Hard-refresh once; the previous index.html may still be in your browser cache."
