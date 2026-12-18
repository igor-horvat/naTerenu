#!/bin/bash
#set -xv
# printf '\33c\e[3J'
clear

helpFunction() {
   echo ""
   echo "Usage: $0 [-h hostname -u user -p password -d database] -f file"
   echo ""
   exit 1
}

source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}
echo ${HOMEDIR}

# DB_HOST / DB_USER / DB_PASSWORD / DB_NAME from this home's .env (or the
# laptop's api/.env) -- see resolveDbCreds in basicExports.sh.
resolveDbCreds || exit 1
FILETOIMPORT=""

if [[ "$#" -ne 0 ]]; then
   while getopts "h:u:p:d:f:" opt; do
      case "${opt}" in
      h) HOSTNAME="$OPTARG" ;;
      u) USER="$OPTARG" ;;
      p) PASSWORD="$OPTARG" ;;
      d) DATABASE="$OPTARG" ;;
      f) FILETOIMPORT="$OPTARG" ;;
      ?) helpFunction ;;
      esac
   done
fi

if [[ ${HOSTNAME} == "" || ${USER} == ""  || ${PASSWORD} == "" || ${DATABASE} == "" || ${FILETOIMPORT} == "" ]]; then
   helpFunction
fi

# A wrong path used to reach `sed` and the pipe, print sed's error and still say
# "done" (weAndMe's script, task 34, from myTasks).
if [ ! -f "${FILETOIMPORT}" ]; then
    echo "ERROR: no file ${FILETOIMPORT} (relative to ${HOMEDIR})" >&2
    exit 1
fi

# The dump names the schema it came from (USE `naTerenu_code`; CREATE DATABASE ...),
# but mysql is already connected to THIS environment's database. Those lines are
# dropped on the way in. This used to be a `sed -i` that rewrote the dump file
# itself, on dev only -- so the same file then imported somewhere else carried the
# wrong name.
echo
echo "    environment: ${DEPLOY_ENV}"
echo "    importing ${FILETOIMPORT}  into  ${DATABASE}  on  ${HOSTNAME}"
echo
if [ "${DEPLOY_ENV}" = "prod" ]; then
    CHECK=""
    read -p "THIS IS PRODUCTION. Type the database name to import into it: " CHECK
    if [[ ${CHECK} != "${DATABASE}" ]]; then
        echo "Aborted -- nothing imported."
        exit 1
    fi
fi
echo "importing"
# pipefail: the pipe's status is mysql's (or sed's) failure, not the last command's
# success -- a transform that stopped half-way used to end "done", exit 0.
set -o pipefail
sed -e '/^USE /d' -e '/^CREATE DATABASE /d' "${FILETOIMPORT}" \
    | mysql --default-character-set=utf8mb4 -h ${HOSTNAME} -u ${USER} --password="${PASSWORD}" ${DATABASE} \
    || { echo "FAILED: mysql reported an error (see above); the import stopped at that statement." >&2; exit 1; }
echo "done"
# The version the database is at now, so the next transform is the one after it
# (kenoLogic's applyTransform.sh did this; TODO4future item 1, 2026-11-22). A failed
# read only warns: the import itself has worked.
mysql --default-character-set=utf8mb4 -h ${HOSTNAME} -u ${USER} --password="${PASSWORD}" ${DATABASE} -N \
    -e "SELECT CONCAT('database version now ', MAX(Version)) FROM VersionDB;" \
    || echo "WARNING: could not read MAX(Version) from VersionDB." >&2
