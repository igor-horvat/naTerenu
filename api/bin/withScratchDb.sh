#!/bin/bash
# ---------------------------------------------------------------------------------------------------------------------------
# RUN A COMMAND AGAINST A THROWAWAY naTerenu_code, IN THE FOREGROUND (task 35; myBooks' bin/withScratchDb.sh, built the way
# bin/rehearsal.sh builds its database). For anything that needs the local API and an account but must not touch YOUR
# naTerenu_code (the owner's test accounts live there, and the demo passwords are stored nowhere): a web shot
# (../app/bin/webShot.mjs, app/CLAUDE.md "Looking at a screen"), a UI script you want to run on a clean database.
#
#   bash bin/withScratchDb.sh -- <command ...>
#   bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh --metro -- node ../app/bin/webShot.mjs /tmp/prijava.png
#
# YOUR LOCAL MYSQL IS NOT TOUCHED: this starts ITS OWN mysqld (--initialize-insecure in a temp dir, the time-zone tables
# loaded, log_bin_trust_function_creators on) on a free port from 3410 (SCRATCH_DB_PORT=<port> picks one; never the
# rehearsals' 3399, which other queues share), checks that the server answering there IS that one (its datadir), builds
# naTerenu_code in it (bin/createDBAndUser.sh, the procedures, bin/createTablesInDB.sh with the demo seed, the procedures
# again), then runs the command with these exported -- so `node dist/main` (bin/withLocalServers.sh) and every bin/ script
# talk to it (an exported variable wins over .env):
#   DB_HOST=127.0.0.1 DB_PORT=<port>      the throwaway server
#   UPLOADS_DIR=<temp>/uploads            files the API stores (api/uploads/ is not touched)
#   MAIL_SEND=0 PUSH_SEND=0 JOBS=0        mail only logged, no push, no jobs worker
#   SCRATCH_SEED=<temp>/seed.txt          THIS run's demo logins (createTablesInDB.sh's output; deleted with the run):
#                                         awk '$1=="mama.horvat@naterenu.test" {print $2}' "$SCRATCH_SEED"
# Port 5190 (or API_PORT) must be free: an API already running there talks to another database, and withLocalServers.sh
# would use it. Everything is stopped and deleted on the way out, also on Ctrl+C. Exits with the command's exit code.
# Code profile only. ~1 minute to build.
# ---------------------------------------------------------------------------------------------------------------------------
set -u
HERE="$(cd "$(dirname "$0")/.." && pwd)"
cd "${HERE}" || exit 1
[ "${1:-}" = "--" ] && shift
[ $# -gt 0 ] || { echo "usage: $0 -- <command ...>" >&2; exit 2; }
source bin/basicExports.sh >/dev/null || exit 1
if [ "${ON_SERVER:-0}" = "1" ] || [ "${DEPLOY_ENV:-code}" != "code" ]; then echo "ERROR: code profile only" >&2; exit 1; fi
for t in mysql mysqladmin lsof; do command -v $t >/dev/null 2>&1 || { echo "ERROR: $t not found" >&2; exit 1; }; done

listening(){ lsof -nP -iTCP:"$1" -sTCP:LISTEN -t 2>/dev/null | head -1; }
API_AT="${API_PORT:-5190}"
[ -n "$(listening "${API_AT}")" ] && { echo "ERROR: port ${API_AT} is in use: an API there talks to another database -- stop it first (lsof -nP -iTCP:${API_AT} -sTCP:LISTEN)" >&2; exit 1; }
if [ -n "${SCRATCH_DB_PORT:-}" ]; then
    PORT="${SCRATCH_DB_PORT}"
    [ -n "$(listening "${PORT}")" ] && { echo "ERROR: port ${PORT} is in use" >&2; exit 1; }
else
    PORT=""
    for p in $(seq 3410 3430); do [ -z "$(listening "$p")" ] && { PORT=$p; break; }; done
    [ -n "${PORT}" ] || { echo "ERROR: no free port in 3410-3430 (SCRATCH_DB_PORT=<port>)" >&2; exit 1; }
fi

WORK="$(mktemp -d /tmp/naterenu-scratch.XXXXXX)"
MYSQLD=$(command -v mysqld || echo /usr/local/mysql/bin/mysqld)
[ -x "${MYSQLD}" ] || { echo "ERROR: no mysqld" >&2; rm -rf "${WORK}"; exit 1; }
MYBASE="$(cd "$(dirname "${MYSQLD}")/.." && pwd)"
ROOT=(mysql --no-defaults -u root --protocol=TCP -h 127.0.0.1 -P "${PORT}")

cleanup() {
    if [ -f "${WORK}/mysqld.pid" ]; then
        mysqladmin --no-defaults -u root --protocol=TCP -h 127.0.0.1 -P "${PORT}" shutdown 2>/dev/null \
            || kill "$(cat "${WORK}/mysqld.pid")" 2>/dev/null
        for _ in $(seq 1 30); do [ -f "${WORK}/mysqld.pid" ] || break; sleep 1; done
    fi
    rm -rf "${WORK}"           # the data and this run's demo logins (seed.txt) always go
}
trap cleanup EXIT
trap 'exit 130' INT TERM
fail(){ echo "ERROR: $1" >&2; [ -n "${2:-}" ] && [ -f "$2" ] && tail -30 "$2" >&2; exit 1; }

echo "== a throwaway MySQL on ${PORT} (${WORK}, deleted at the end)"
"${MYSQLD}" --no-defaults --initialize-insecure --basedir="${MYBASE}" --datadir="${WORK}/data" > "${WORK}/init.log" 2>&1 \
    || fail "mysqld --initialize-insecure failed" "${WORK}/init.log"
"${MYSQLD}" --no-defaults --basedir="${MYBASE}" --datadir="${WORK}/data" --port="${PORT}" --bind-address=127.0.0.1 \
    --socket="${WORK}/mysql.sock" --mysqlx=0 --pid-file="${WORK}/mysqld.pid" --log-error="${WORK}/error.log" \
    --log-bin-trust-function-creators=1 --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci > /dev/null 2>&1 &
for _ in $(seq 1 60); do "${ROOT[@]}" -e 'SELECT 1' >/dev/null 2>&1 && break; sleep 1; done
"${ROOT[@]}" -e 'SELECT 1' >/dev/null 2>&1 || fail "the throwaway MySQL did not start" "${WORK}/error.log"
# The server on that port must be OURS before anything is created or dropped there.
DATADIR=$("${ROOT[@]}" -N -B -e 'SELECT @@datadir' 2>/dev/null)
case "${DATADIR}" in "${WORK}"/data*) ;; *) fail "the server on ${PORT} is not the throwaway one (datadir ${DATADIR})";; esac
mysql_tzinfo_to_sql /usr/share/zoneinfo 2>/dev/null | "${ROOT[@]}" mysql 2>/dev/null

export DB_HOST=127.0.0.1 DB_PORT="${PORT}" MYSQL_TCP_PORT="${PORT}"
export UPLOADS_DIR="${WORK}/uploads" MAIL_SEND=0 PUSH_SEND=0 JOBS=0
mkdir -p "${UPLOADS_DIR}"
resolveDbCreds || fail "no database settings in .env"
[ "${DATABASE}" = "naTerenu_code" ] || fail "the code profile's database is expected to be naTerenu_code (got ${DATABASE})"
echo "== a fresh naTerenu_code there: the schema, the procedures, the demo seed"
ADMIN_ARGS="-u root --protocol=TCP -P ${PORT}" bash bin/createDBAndUser.sh > "${WORK}/createdb.txt" 2>&1 \
    || fail "createDBAndUser.sh failed" "${WORK}/createdb.txt"
bash bin/saveProceduresInDB.sh > "${WORK}/procs0.txt" 2>&1 || true          # the seed calls procs: they must exist first
printf 'YES\n' | bash bin/createTablesInDB.sh > "${WORK}/seed.txt" 2>&1 || fail "createTablesInDB.sh failed" "${WORK}/seed.txt"
bash bin/saveProceduresInDB.sh > "${WORK}/procs.txt" 2>&1 || fail "saveProceduresInDB.sh failed" "${WORK}/procs.txt"
grep -q "Na Terenu demo logins" "${WORK}/seed.txt" || fail "the demo seed did not load" "${WORK}/seed.txt"
export SCRATCH_SEED="${WORK}/seed.txt"
echo "== ready: DB_HOST=${DB_HOST} DB_PORT=${DB_PORT}, mail only logged, JOBS=0; this run's demo logins in \$SCRATCH_SEED"

"$@"
