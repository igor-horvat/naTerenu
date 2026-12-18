#!/bin/bash
#set -xv
# printf '\33c\e[3J'
clear

helpFunction() {
   echo ""
   echo "Usage: $0 [-h hostname -u user -p password -d database]"
   echo ""
   exit 1
}

source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}
echo ${HOMEDIR}

# DB_HOST / DB_USER / DB_PASSWORD / DB_NAME from this home's .env (or the
# laptop's api/.env) -- see resolveDbCreds in basicExports.sh.
resolveDbCreds || exit 1

if [[ "$#" -ne 0 ]]; then
   while getopts "h:u:p:d:" opt; do
      case "${opt}" in
      h) HOSTNAME="$OPTARG" ;;
      u) USER="$OPTARG" ;;
      p) PASSWORD="$OPTARG" ;;
      d) DATABASE="$OPTARG" ;;
      ?) helpFunction ;;
      esac
   done
fi

if [[ ${HOSTNAME} == "" || ${USER} == ""  || ${PASSWORD} == "" || ${DATABASE} == "" ]]; then
   helpFunction
fi

# On a brand-new, EMPTY database DropAllTablesSelect does not exist yet (it is a
# procedure, imported by saveProceduresInDB.sh). That is not an error here: there
# is nothing to drop.
# The DROP list goes to a temp file first: mysql/db/dropAllTables.sql is tracked (in
# git, once the repository exists), and `> file` truncates it before the CALL even
# runs, so a failed CALL or an empty schema used to leave the tracked file emptied.
# It is written back only when the list could be read AND names at least one table
# (the procedures can already be there while the tables are not: a first run, and the
# rehearsal, import them before this script -- 2026-11-09 that emptied the file once).
# The temp file goes on every exit (the trap). As weAndMe's script (task 30).
DROPLIST=$(mktemp) || exit 1
trap 'rm -f "${DROPLIST}"' EXIT
if mysql --default-character-set=utf8mb4 -h ${HOSTNAME} -u ${USER} --password="${PASSWORD}" ${DATABASE} -B -N -e "CALL DropAllTablesSelect();" > "${DROPLIST}" 2>/dev/null && [ -s "${DROPLIST}" ]; then
    cat "${DROPLIST}" > mysql/db/dropAllTables.sql
    echo ${HOMEDIR}'mysql/db/dropAllTables.sql';
else
    echo "(no tables yet, or no DropAllTablesSelect procedure -- nothing to drop)"
    : > "${DROPLIST}"
fi

# Two environments share the server, so the prompt names the one it will wipe. On
# prod a plain YES is not enough: you type the database name, which you cannot do
# on autopilot from muscle memory built on dev.
echo
echo "    environment: ${DEPLOY_ENV}"
echo "    database:    ${DATABASE}  on  ${HOSTNAME}"
echo
CHECK=""
if [ "${DEPLOY_ENV}" = "prod" ]; then
    read -p "THIS IS PRODUCTION. Type the database name to DELETE EVERYTHING in it: " CHECK
    [[ ${CHECK} == "${DATABASE}" ]] && CHECK="YES" || CHECK="NO"
else
    read -p "ARE YOU SURE TO DELETE EVERYTHING AND CREATE NEW DATABASE???? [YES/NO] " CHECK
fi

if [[ ${CHECK} == "YES" ]]; then
    pwd
    # DropAllTablesSelect emits the DROPs in information_schema order, which is not
    # FK order — dropping Clubs while ClubRoles still points at it aborts
    # the whole file (errno 3730). Checks off for this one connection only.
    mysql --default-character-set=utf8mb4 -h ${HOSTNAME} -u ${USER} --password="${PASSWORD}" --init-command="SET FOREIGN_KEY_CHECKS=0" ${DATABASE} < "${DROPLIST}";
    # sort -V, not plain ls: the file numbers are dependency order (3_Users before
    # 13_UserDevices), but lexicographic ls puts 13_ first and the FK create fails
    # with errno 1824 "Failed to open the referenced table".
    # USE stripped on the way in, same as saveProceduresInDB.sh: mysql is already
    # connected to the schema the environment chose.
    for i in $(ls -d mysql/tables/* | grep -v NOT | sort -V); do
        echo "---->"${i}
        sed '/^USE /d' ${i} \
            | mysql --default-character-set=utf8mb4 -h ${HOSTNAME} -u ${USER} --password="${PASSWORD}" ${DATABASE} || {
                echo "ERROR: ${i} failed -- the schema is incomplete. Fix the file and re-run." >&2
                exit 1
            }
    done
    echo ${HOMEDIR}'mysql/defaultData/exportDefaultData.sql';
    # The seed (Themes, Languages, VersionDB, VersionAPP) fails the script like a
    # table does (weAndMe's script, task 34, from myTasks): it used to end 0 with no
    # VersionDB row. The treasury's types and the demo data below the same.
    sed '/^USE /d' 'mysql/defaultData/exportDefaultData.sql' \
        | mysql --default-character-set=utf8mb4 -h ${HOSTNAME} -u ${USER} --password="${PASSWORD}" ${DATABASE} || {
            echo "ERROR: the seed data (mysql/defaultData/exportDefaultData.sql) failed." >&2
            exit 1
        }
    # The treasury's income and expense types (task 22): the one seed file the accountant's answer changes.
    echo ${HOMEDIR}'mysql/defaultData/treasuryTypes.sql';
    sed '/^USE /d' 'mysql/defaultData/treasuryTypes.sql' \
        | mysql --default-character-set=utf8mb4 -h ${HOSTNAME} -u ${USER} --password="${PASSWORD}" ${DATABASE} || {
            echo "ERROR: the treasury's types (mysql/defaultData/treasuryTypes.sql) failed." >&2
            exit 1
        }
    # The demo data (two clubs, their people, parents with children): on the laptop only. Its
    # logins are printed once (bin/seedDemo.sh). SKIP_DEMO=1 builds an empty schema.
    if [ "${DEPLOY_ENV}" = "code" ] && [ "${ON_SERVER}" != "1" ] && [ "${SKIP_DEMO:-0}" != "1" ]; then
        bash "${HOMEDIR}bin/seedDemo.sh" || {
            echo "ERROR: the demo data (bin/seedDemo.sh) failed." >&2
            exit 1
        }
    fi
fi
exit 0
