#!/bin/bash
#set -xv
printf '\33c\e[3J'
# clear

# Build-and-ship for a release. Uploads up to FIVE archives to
# ~/naTerenu_dev/exports (or ~/naTerenu_prod/exports with TARGET=prod), in the order
# they have to be deployed:
#
#   1. the API       api_<target>_<stamp>.tar.bz2   (this script)
#   2. naTerenuSrv, our admin's console   srv_<target>_<stamp>.tar.bz2   (app/bin/exportSrvToAWSgen.sh, task 03)
#   3. naTerenuSrv, the clubs' console    klub_<target>_<stamp>.tar.bz2  (app/bin/exportSrvToAWSgen.sh --klub, task 76)
#   4. naTerenuWeb     web_<target>_<stamp>.tar.bz2   (app/bin/exportWebToAWSgen.sh, task 04)
#   5. the app's web build  appweb_<target>_<stamp>.tar.bz2  (app/bin/exportAppWebToAWSgen.sh, task 06)
#
# The console is one source built twice (task 75): admin(.dev).naterenu.app for us, klub(.dev).naterenu.app for a club's
# board. The klub archive comes right after admin's and before the site: the site links it ("Prijava za upravu kluba").
# naTerenuWeb is the public site and the mailed links (naterenu.app); the app's web build is
# app.naterenu.app, where the sign-up form and the claim codes point. The static builds ride along because their deploys are gated on this one: the console's
# admin endpoints and the CORS origins travel in the API's dist/, so shipping them
# separately is how they end up out of step. Until tasks 03, 04 and 06 have written their
# export scripts, those steps are skipped with a note. (Ported from weAndMe.)
# Uploading is not deploying -- the server side is still manual steps, in
# that order. See ORDERTODO.md and docs/RUNBOOK-environments.md.
#
# Flags (env vars):
#   TARGET=dev    (default) ship to ~/naTerenu_dev  -- api/admin/klub/app .dev.naterenu.app
#   TARGET=prod   ship to ~/naTerenu_prod -- the live environment. Asks for confirmation.
#   DRY_RUN=1     build and pack everything, upload nothing
#   SKIP_SRV=1    without our admin's console
#   SKIP_KLUB=1   without the clubs' console
#   SKIP_WEB=1    without the site
#   SKIP_APPWEB=1 without the app's web build
#   API_ONLY=1    just the API archive
DRY_RUN="${DRY_RUN:-0}"
SKIP_SRV="${SKIP_SRV:-0}"
SKIP_KLUB="${SKIP_KLUB:-0}"
SKIP_WEB="${SKIP_WEB:-0}"
SKIP_APPWEB="${SKIP_APPWEB:-0}"
API_ONLY="${API_ONLY:-0}"
if [ "${API_ONLY}" = "1" ]; then
    SKIP_SRV=1
    SKIP_KLUB=1
    SKIP_WEB=1
    SKIP_APPWEB=1
fi

# EC2_HOST / EC2_KEY / EC2_EXPORTS / TARGET come from bin/basicExports.sh. Do NOT
# set them above this line -- basicExports.sh uses ${EC2_HOST:-default}, so an
# earlier assignment silently wins.
source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}

# The API archive itself is the SAME for both targets -- the profile is picked at
# runtime from NODE_ENV, which pm2 gets from the deploy home's .env. What TARGET
# changes is where it is uploaded, and which profile the two static sites are
# BUILT with (they are compiled per host).
echo "############################################################"
echo "## TARGET=${TARGET}  ->  ${EC2_HOST}:${EC2_EXPORTS}"
echo "############################################################"
if [ "${TARGET}" = "prod" ] && [ "${DRY_RUN}" != "1" ]; then
    CONFIRM=""
    read -p "Shipping to PRODUCTION. Type 'prod' to continue: " CONFIRM
    if [ "${CONFIRM}" != "prod" ]; then
        echo "Aborted -- nothing built, nothing uploaded."
        exit 1
    fi
fi

# Always ship what is in src/ NOW. Packing whatever dist/ happened to hold is how a
# release goes out without the fix it was cut for.
echo "==> npm run build"
npm run build || { echo "ERROR: build failed -- nothing packed." >&2; exit 1; }

mkdir -p export
NAME=export/api_${TARGET}_$(date +%Y-%m-%dT%H-%M-%S).tar.bz2
echo ${NAME}

# The laptop's own profile never ships: the example (no local paths) is copied over
# it in dist/ for the tar, and the real one is put back right after, so a local
# `bin/start.sh` from dist/ does not boot the example profile.
cp dist/configs/configEnv.code.js dist/configs/configEnv.code.js.local
cp dist/configs/configEnv.code.d.ts dist/configs/configEnv.code.d.ts.local
restoreLocalProfile() {
    [ -f dist/configs/configEnv.code.js.local ] && mv -f dist/configs/configEnv.code.js.local dist/configs/configEnv.code.js
    [ -f dist/configs/configEnv.code.d.ts.local ] && mv -f dist/configs/configEnv.code.d.ts.local dist/configs/configEnv.code.d.ts
}
trap restoreLocalProfile EXIT
cp dist/configs/configEnv.example.d.ts dist/configs/configEnv.code.d.ts
cp dist/configs/configEnv.example.js dist/configs/configEnv.code.js

# bin/ is shipped as an EXPLICIT ALLOWLIST, not wholesale. This script, the two DB
# scp helpers and the local check scripts reach the server FROM the laptop; a copy
# on the server is at best noise and at worst something run there by mistake. An
# allowlist (not --excludes) means a new LOCAL script is never shipped by accident;
# the cost is that a new SERVER script must be added here.
#
# The first four are the BOOTSTRAP SET: bin/getPrepareScript.sh pulls exactly
# basicExports.sh + prepareThatVersion.sh + runWorkingToRunning.sh + ORDERTODO.md
# out of the archive on a first deploy.
SERVER_BIN=(
    bin/basicExports.sh             # sourced by all of them; HOMEDIR + resolveDbCreds
    bin/prepareThatVersion.sh       # unpack + pnpm install --prod into working/
    bin/runWorkingToRunning.sh      # working/ -> running/ + pm2
    bin/getPrepareScript.sh         # the bootstrap extractor itself
    bin/connectToDB.sh              # interactive mysql on the server
    bin/createTablesInDB.sh         # schema from mysql/tables
    bin/saveProceduresInDB.sh       # re-import mysql/proc
    bin/importInDBFromFile.sh       # restore a dump
    bin/exportOneOrAllTablesFromDB.sh   # dump into dbexports/
    bin/backupDatabase.sh           # hourly cron, one per home
    bin/backupToS3.sh               # daily cron: the daily dumps to s3://staronaut-backups/naTerenu-<env>/
    bin/cleanLogs.sh                # nightly cron, one per home
    bin/ensureSecrets.sh            # JWT/cookie secrets into the home's .env, never printed
    bin/CheckDbTimezones.sh         # read-only: the server's time-zone tables (RUNBOOK §5's check)
    bin/uptimeCheck.sh              # cron every 5 minutes (RUNBOOK §7): mails once when the health check fails, once when it is back
    bin/CheckVoteChain.js           # read-only: a vote's hash chain (task 81; `node running/bin/CheckVoteChain.js --all`)
    bin/start.sh
)
for f in "${SERVER_BIN[@]}" ORDERTODO.md pnpm-lock.yaml pnpm-workspace.yaml; do
    if [ ! -f "${f}" ]; then
        echo "ERROR: ${f} is missing -- the archive would not be deployable." >&2
        exit 1
    fi
done

# The SERVER-SIDE deploy scripts of the static builds live in the app tree,
# but they have to travel in THIS archive too: prepareThatVersion.sh does
# `rm -rf bin` and refills bin/ from the API archive alone, so copies lifted out of
# a srv_/web_ archive are deleted by the very next API deploy -- and since the API
# deploys FIRST, `bash bin/deploySrvVersion.sh` would then be a file that is no
# longer there. The srv_/klub_/web_ archives still carry their own copies. The console's three
# (deploySrvVersion.sh, basicSrvExports.sh, checkSrvBundle.sh: the bundle's check, task 76) serve
# both of its archives: `bash bin/deploySrvVersion.sh [--klub] exports/<srv_|klub_ archive>`.
FRONTEND_BIN=()
if [ -n "${HOMEFRONTENDDIR}" ] && [ -d "${HOMEFRONTENDDIR}" ]; then
    if [ -f "${HOMEFRONTENDDIR}/src/naTerenuSrv/bin/deploySrvVersion.sh" ]; then
        FRONTEND_BIN+=( -C "${HOMEFRONTENDDIR}/src/naTerenuSrv"
                        bin/deploySrvVersion.sh bin/basicSrvExports.sh bin/checkSrvBundle.sh )
    fi
    if [ -f "${HOMEFRONTENDDIR}/src/naTerenuWeb/bin/deployWebVersion.sh" ]; then
        FRONTEND_BIN+=( -C "${HOMEFRONTENDDIR}/src/naTerenuWeb"
                        bin/deployWebVersion.sh bin/basicWebExports.sh )
    fi
    if [ -f "${HOMEFRONTENDDIR}/src/naTerenuApp/bin/deployAppWebVersion.sh" ]; then
        FRONTEND_BIN+=( -C "${HOMEFRONTENDDIR}/src/naTerenuApp"
                        bin/deployAppWebVersion.sh bin/basicAppWebExports.sh )
    fi
fi
if [ ${#FRONTEND_BIN[@]} -eq 0 ]; then
    echo "WARNING: the naTerenuSrv / naTerenuWeb deploy scripts were not found and are NOT in" >&2
    echo "         this archive; the API deploy wipes bin/, so re-extract them from the" >&2
    echo "         srv_/web_ archives by hand before deploying either." >&2
fi

# COPYFILE_DISABLE=1 alongside --no-xattrs: on macOS the AppleDouble "._name"
# members come from copyfile(3), not from tar's xattr handling, and they land on
# the Linux box as junk files next to every real one.
COPYFILE_DISABLE=1 tar cvfj ${NAME} --no-xattrs --exclude="mysql/exports" --exclude="mysql/imports" \
    --exclude="*.local" \
    package.json pnpm-lock.yaml pnpm-workspace.yaml dist mysql "${SERVER_BIN[@]}" ORDERTODO.md \
    "${FRONTEND_BIN[@]}" || { echo "ERROR: tar failed." >&2; exit 1; }
restoreLocalProfile

if [ "${DRY_RUN}" = "1" ]; then
    echo
    echo "==> DRY_RUN=1 -- skipping the API upload."
else
    scp -i ${EC2_KEY} ${NAME} ${EC2_HOST}:${EC2_EXPORTS} || exit 1
fi

API_ARCHIVE=$(basename ${NAME})
SRV_ARCHIVE=""
KLUB_ARCHIVE=""
WEB_ARCHIVE=""
APPWEB_ARCHIVE=""

# ---------------------------------------------------------------------------
# naTerenuSrv + naTerenuWeb, from the app tree. Each script builds first and refuses
# to ship a bad bundle; a failure stops the chain rather than shipping the site
# after the console failed. A script not written yet (tasks 02 / 03) is skipped.
# ---------------------------------------------------------------------------
runFrontendExport() {
    local label="${1}" script="${2}"
    shift 2   # what is left is the script's own arguments (--klub)
    if [ ! -f "${HOMEFRONTENDDIR}/${script}" ]; then
        echo "NOTE: ${HOMEFRONTENDDIR}/${script} not there yet -- ${label} skipped." >&2
        return 2
    fi
    echo
    echo "############################################################"
    echo "## ${label}"
    echo "############################################################"
    # A subshell, not a source: those scripts run under `set -eo pipefail -u`.
    NO_CLEAR=1 DRY_RUN="${DRY_RUN}" TARGET="${TARGET}" bash "${HOMEFRONTENDDIR}/${script}" "$@"
}

newestArchive() {
    local newest
    newest=$(ls -t "${HOMEFRONTENDDIR}/src/${1}/export/${2}_${TARGET}"_*.tar.bz2 2>/dev/null | head -1)
    [ -n "${newest}" ] && basename "${newest}"
}

if [ "${SKIP_SRV}" != "1" ] || [ "${SKIP_KLUB}" != "1" ] || [ "${SKIP_WEB}" != "1" ] || [ "${SKIP_APPWEB}" != "1" ]; then
    if [ -z "${HOMEFRONTENDDIR}" ] || [ ! -d "${HOMEFRONTENDDIR}" ]; then
        echo "ERROR: the app tree was not found next to api/. The API archive uploaded;" >&2
        echo "       naTerenuSrv and naTerenuWeb did not. Re-run with API_ONLY=1." >&2
        exit 1
    fi
fi

if [ "${SKIP_SRV}" != "1" ]; then
    runFrontendExport "naTerenuSrv, our admin's console (admin)" "bin/exportSrvToAWSgen.sh"; rc=$?
    if [ ${rc} -eq 0 ]; then
        SRV_ARCHIVE=$(newestArchive naTerenuSrv srv)
    elif [ ${rc} -ne 2 ]; then
        echo "ERROR: the naTerenuSrv export failed. ${API_ARCHIVE} is already uploaded;" >&2
        echo "       klub, naTerenuWeb and the app's web build were NOT exported." >&2
        exit 1
    fi
fi

if [ "${SKIP_KLUB}" != "1" ]; then
    runFrontendExport "naTerenuSrv, the clubs' console (klub)" "bin/exportSrvToAWSgen.sh" --klub; rc=$?
    if [ ${rc} -eq 0 ]; then
        KLUB_ARCHIVE=$(newestArchive naTerenuSrv klub)
    elif [ ${rc} -ne 2 ]; then
        echo "ERROR: the clubs' console export failed. ${API_ARCHIVE}${SRV_ARCHIVE:+ and ${SRV_ARCHIVE}} already uploaded;" >&2
        echo "       naTerenuWeb and the app's web build were NOT exported." >&2
        exit 1
    fi
fi

if [ "${SKIP_WEB}" != "1" ]; then
    runFrontendExport "naTerenuWeb (site and direct links)" "bin/exportWebToAWSgen.sh"; rc=$?
    if [ ${rc} -eq 0 ]; then
        WEB_ARCHIVE=$(newestArchive naTerenuWeb web)
    elif [ ${rc} -ne 2 ]; then
        echo "ERROR: the naTerenuWeb export failed. The archives before it are already uploaded." >&2
        exit 1
    fi
fi

if [ "${SKIP_APPWEB}" != "1" ]; then
    runFrontendExport "the app's web build (app host: sign-up forms, claim codes)" "bin/exportAppWebToAWSgen.sh"; rc=$?
    if [ ${rc} -eq 0 ]; then
        APPWEB_ARCHIVE=$(newestArchive naTerenuApp appweb)
    elif [ ${rc} -ne 2 ]; then
        echo "ERROR: the app's web export failed. The archives before it are already uploaded." >&2
        exit 1
    fi
fi

echo
echo "############################################################"
if [ "${DRY_RUN}" = "1" ]; then
    echo "## DRY_RUN -- packed, nothing uploaded"
else
    echo "## uploaded to ${EC2_EXPORTS} -- deploy IN THIS ORDER"
fi
echo "############################################################"
echo
echo "  ssh -i ${EC2_KEY} ${EC2_HOST}"
echo "  cd ${TARGET_HOME}"
echo
echo "  1. API          ${API_ARCHIVE}"
echo "                  bash bin/prepareThatVersion.sh exports/${API_ARCHIVE}"
echo "                  bash bin/saveProceduresInDB.sh      # only if mysql/proc changed"
echo "                  bash bin/runWorkingToRunning.sh"
if [ -n "${SRV_ARCHIVE}" ]; then
echo "  2. admin        bash bin/deploySrvVersion.sh exports/${SRV_ARCHIVE}"
else
echo "  2. admin        skipped"
fi
if [ -n "${KLUB_ARCHIVE}" ]; then
echo "  3. klub         bash bin/deploySrvVersion.sh --klub exports/${KLUB_ARCHIVE}"
else
echo "  3. klub         skipped"
fi
if [ -n "${WEB_ARCHIVE}" ]; then
echo "  4. naTerenuWeb  bash bin/deployWebVersion.sh exports/${WEB_ARCHIVE}"
else
echo "  4. naTerenuWeb  skipped"
fi
if [ -n "${APPWEB_ARCHIVE}" ]; then
echo "  5. app on the web bash bin/deployAppWebVersion.sh exports/${APPWEB_ARCHIVE}"
else
echo "  5. app on the web skipped"
fi
echo
if [ "${TARGET}" = "prod" ]; then
echo "  Check our admin can sign in at admin.naterenu.app and a club's president at klub.naterenu.app before step 4."
else
echo "  DEV: check our admin can sign in at admin.dev.naterenu.app and a club's president at klub.dev.naterenu.app."
fi
echo "  The first klub deploy into a home: api/docs/RUNBOOK-environments.md §4b (DNS, vhost, certificate first)."
echo
