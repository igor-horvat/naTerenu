#!/bin/bash
# ---------------------------------------------------------------------------
# Creates this environment's EMPTY schema and its database user, once, from the
# DB_NAME / DB_USER / DB_PASSWORD in the home's .env (resolveDbCreds in
# basicExports.sh). Then: bin/createTablesInDB.sh (answer YES) and
# bin/saveProceduresInDB.sh.
#
#   bash bin/createDBAndUser.sh                       # asks for the MySQL root password
#   ADMIN_ARGS="-u admin -p" bash bin/createDBAndUser.sh
#
# * Needs an account that may CREATE DATABASE / CREATE USER / GRANT (root locally).
#   That login is typed at mysql's own prompt and never stored anywhere.
# * DB_PASSWORD empty in .env -> a random one (openssl rand -hex 24) is written there
#   first. It is never printed.
# * The user gets ALL on this one schema (tables, procedures) and nothing else, for
#   'localhost' (socket) and '127.0.0.1' (TCP, what DB_HOST=127.0.0.1 uses), plus
#   ALL on <schema>_restoretest, the scratch schema `backupDatabase.sh --verify`
#   restores into.
# * Idempotent: an existing schema or user is kept; the user's password is set to
#   the .env value again, so the two cannot drift.
# * Local only: on the server the schema is made once by hand
#   (docs/RUNBOOK-environments.md).
# ---------------------------------------------------------------------------

source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}

if [ "${ON_SERVER}" = "1" ]; then
    echo "ERROR: local use only. On the server see docs/RUNBOOK-environments.md." >&2
    exit 1
fi

ENV_FILE="${HOMEDIR%/}/.env"
if [ ! -f "${ENV_FILE}" ]; then
    echo "ERROR: ${ENV_FILE} not found. cp .env.example .env, then bash bin/ensureSecrets.sh" >&2
    exit 1
fi

if [ -z "$(envFileGet DB_PASSWORD "${ENV_FILE}")" ] && [ -z "${DB_PASSWORD:-}" ]; then
    command -v openssl >/dev/null 2>&1 || { echo "ERROR: openssl not found" >&2; exit 1; }
    NEWPW="$(openssl rand -hex 24)"
    if grep -qE '^[[:space:]]*DB_PASSWORD=' "${ENV_FILE}"; then
        tmp="$(mktemp)"
        awk -v pw="${NEWPW}" '{ if ($0 ~ /^[ \t]*DB_PASSWORD=/) print "DB_PASSWORD=" pw; else print }' "${ENV_FILE}" > "${tmp}"
        cat "${tmp}" > "${ENV_FILE}"   # cat, not mv: keeps the file's owner and mode
        rm -f "${tmp}"
    else
        printf '\nDB_PASSWORD=%s\n' "${NEWPW}" >> "${ENV_FILE}"
    fi
    unset NEWPW
    echo "DB_PASSWORD was empty: a random one is now in ${ENV_FILE} (not printed)."
fi

resolveDbCreds || exit 1

# Identifiers go into SQL as-is, so allow only what a schema / user name needs.
for v in "${DATABASE}" "${USER}"; do
    if ! [[ "${v}" =~ ^[A-Za-z0-9_]+$ ]]; then
        echo "ERROR: DB_NAME / DB_USER may hold letters, digits and _ only (got '${v}')." >&2
        exit 1
    fi
done
# The password goes into a quoted SQL literal: refuse a quote or a backslash rather
# than escape it.
if [[ "${PASSWORD}" == *"'"* || "${PASSWORD}" == *'\'* ]]; then
    echo "ERROR: DB_PASSWORD must not contain ' or \\ (use a hex one)." >&2
    exit 1
fi

echo
echo "    environment: ${DEPLOY_ENV}"
echo "    schema:      ${DATABASE}  on  ${HOSTNAME}${MYSQL_TCP_PORT:+:${MYSQL_TCP_PORT}}"
echo "    user:        ${USER}@localhost, ${USER}@127.0.0.1"
echo

# The SQL goes in on stdin, so the password is never on a command line (ps).
mysql --default-character-set=utf8mb4 -h "${HOSTNAME}" ${ADMIN_ARGS:--u root -p} <<SQL || exit 1
CREATE DATABASE IF NOT EXISTS \`${DATABASE}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '${USER}'@'localhost' IDENTIFIED BY '${PASSWORD}';
CREATE USER IF NOT EXISTS '${USER}'@'127.0.0.1' IDENTIFIED BY '${PASSWORD}';
ALTER USER '${USER}'@'localhost' IDENTIFIED BY '${PASSWORD}';
ALTER USER '${USER}'@'127.0.0.1' IDENTIFIED BY '${PASSWORD}';
GRANT ALL PRIVILEGES ON \`${DATABASE}\`.* TO '${USER}'@'localhost';
GRANT ALL PRIVILEGES ON \`${DATABASE}\`.* TO '${USER}'@'127.0.0.1';
GRANT ALL PRIVILEGES ON \`${DATABASE}_restoretest\`.* TO '${USER}'@'localhost';
GRANT ALL PRIVILEGES ON \`${DATABASE}_restoretest\`.* TO '${USER}'@'127.0.0.1';
FLUSH PRIVILEGES;
SQL

echo "OK - ${DATABASE} and ${USER} are ready. Next:"
echo "    bash bin/createTablesInDB.sh      # answer YES"
echo "    bash bin/saveProceduresInDB.sh"
