#!/bin/bash
set -xv
# printf '\33c\e[3J'
# clear

if [ $# -gt 0 ]; then
    echo ${1}
else
    echo "Script was invoked without parameters."
    exit
fi

echo "prepare export : "${1}
ARGV1=${1}
EXPORTFILE=$(basename "${1}")

# Which home this is (prod or dev) comes from where bin/ lives, cross-checked
# against NODE_ENV in that home's .env. It used to require `NODE_ENV=development`
# in ~/.bashrc, which then said "development" in the prod home too.
source $(dirname ${0})"/basicExports.sh" || exit 1
if [ "${ON_SERVER}" != "1" ]; then
    echo "prepareThatVersion.sh runs on the server only." >&2
    exit
fi
echo "home dir : "${HOMEDIR}"   env: "${DEPLOY_ENV}
cd ${HOMEDIR}

if [ ! -f "${1}" ]; then
    echo "EXPORT FILE ne postoji!"
    exit
fi

# Absolute path to the archive, resolved ONCE, after the `cd ${HOMEDIR}` above,
# because ${1} has always been interpreted relative to HOMEDIR.
#
# This replaces `cp ${ARGV1} <dir>` before each extract, which left a full copy of
# the archive in working/, mysql/ AND bin/ -- and, after `mv working running`, a
# fourth in running/. Extracting with `-C <dir>` needs no copy.
ARCHIVE="$(cd "$(dirname "${ARGV1}")" && pwd)/${EXPORTFILE}"

# Every extract goes through this. Each `tar` used to run unchecked, and with no
# `set -e` the script printed "DONE" and exited 0 even when every one had failed --
# leaving working/ empty for runWorkingToRunning.sh to move into running/ and
# restart pm2 onto nothing.
tarOrDie() {
    if ! tar xvfj "${ARCHIVE}" --warning=no-unknown-keyword "$@"; then
        echo >&2
        echo "ERROR: extract failed: tar ... $*" >&2
        echo "       archive: ${ARCHIVE}" >&2
        echo "       NOTHING has been moved into running/ -- the live API is untouched." >&2
        exit 1
    fi
}

APIWORKING="working"
APIEXPORTS="exports"
APIMYSQL="mysql"
APIBIN="bin"
APILOGS="logs"

cd ${HOMEDIR}
# db exports&imports
if [ ! -d "dbexports" ]; then
    mkdir dbexports
fi
if [ ! -d "dbimports" ]; then
    mkdir dbimports
fi

# WORKING
rm -rf ${APIWORKING}
mkdir ${APIWORKING}

tarOrDie -C ${APIWORKING} package.json
# The lockfile travels too, so the server installs the SAME dependency tree that
# was built and tested locally instead of re-resolving every range on the box.
# pnpm-workspace.yaml holds the install settings (nodeLinker: hoisted = the flat
# node_modules npm made; allowBuilds); without it pnpm lays node_modules out differently.
tarOrDie -C ${APIWORKING} pnpm-lock.yaml
tarOrDie -C ${APIWORKING} pnpm-workspace.yaml
tarOrDie --strip-components=1 -C ${APIWORKING} dist
cd ${APIWORKING}

# The exit code is CHECKED. A bare `npm install` that failed or half-finished went
# straight through to runWorkingToRunning.sh, which moved the broken tree into
# running/ and started pm2 on it -- MODULE_NOT_FOUND at boot, long after the deploy
# said it had worked.
#
# `pnpm install --prod --frozen-lockfile` (pnpm since 2026-10-29, ~/_mycode/PNPM-PLAN.md;
# before that it was `npm ci --omit=dev`): dist/ is already compiled, so the
# devDependencies (typescript, jest, eslint, @nestjs/cli ...) are dead weight here,
# and resolving them is what ran the sibling project's box out of memory.
# `--frozen-lockfile` also installs the lockfile EXACTLY, and fails instead of
# re-resolving if package.json and pnpm-lock.yaml disagree.
#
# pnpm must be on the server: the version in package.json "packageManager"
# (npm install -g pnpm@11.28.5), which needs Node >= 22.13.
if ! command -v pnpm >/dev/null 2>&1; then
    echo >&2
    echo "ERROR: pnpm is not installed on this server (node $(node -v))." >&2
    echo "       Install it: npm install -g pnpm@11.28.5   (needs Node >= 22.13)" >&2
    echo "       NOTHING has been moved into running/ -- the live API is untouched." >&2
    exit 1
fi
if ! pnpm install --prod --frozen-lockfile; then
    echo >&2
    echo "ERROR: pnpm install failed in ${APIWORKING}/." >&2
    echo "       NOTHING has been moved into running/ -- the live API is untouched." >&2
    echo "       Fix the install, then re-run this script." >&2
    exit 1
fi

# An install can exit 0 and still be unusable (an interrupted earlier run, a
# truncated tarball). Resolve the runtime's own entry points the way node will.
for mod in rxjs rxjs/operators @nestjs/core @nestjs/common mysql2 dotenv nodemailer; do
    if ! node -e "require.resolve('${mod}')" >/dev/null 2>&1; then
        echo >&2
        echo "ERROR: '${mod}' does not resolve after pnpm install." >&2
        echo "       node_modules is incomplete. NOTHING has been moved into" >&2
        echo "       running/ -- the live API is untouched." >&2
        echo "       Try: cd ${HOMEDIR%/}/${APIWORKING} && rm -rf node_modules && pnpm install --prod --frozen-lockfile" >&2
        exit 1
    fi
done
ls -al

# MYSQL
cd ${HOMEDIR}
rm -rf ${APIMYSQL}
mkdir ${APIMYSQL}
tarOrDie --strip-components=1 -C ${APIMYSQL} mysql

# BIN
cd ${HOMEDIR}
rm -rf ${APIBIN}
mkdir ${APIBIN}
tarOrDie --strip-components=1 -C ${APIBIN} bin

# LOGS
# Only logs/ itself. requestsApi/ and responsesApi/ are gone (2026-10-06): they held
# every failed request's body, sign-in passwords included, and nothing writes them
# any more -- bin/cleanLogs.sh deletes them if they are still there.
cd ${HOMEDIR}
[ -d ${APILOGS} ] || mkdir ${APILOGS}

# Refuse to report success on an empty unpack: runWorkingToRunning.sh moves
# working/ into running/ without looking inside it.
for required in "${APIWORKING}/main.js" "${APIWORKING}/loadEnv.js" "${APIWORKING}/package.json"; do
    if [ ! -f "${HOMEDIR%/}/${required}" ]; then
        echo >&2
        echo "ERROR: ${required} is missing after unpack -- do NOT run" >&2
        echo "       runWorkingToRunning.sh, it would move an incomplete tree" >&2
        echo "       into running/ and restart pm2 onto it." >&2
        exit 1
    fi
done

# The API refuses to start without these (src/loadEnv.ts). Say so NOW, while the
# live API is still the old one, rather than after the swap.
bash ${HOMEDIR}bin/ensureSecrets.sh --check || true

echo "DONE"
