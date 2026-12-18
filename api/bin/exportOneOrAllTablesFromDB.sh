#!/bin/bash
#set -xv
# printf '\33c\e[3J'
clear

helpFunction() {
   echo ""
   echo "Usage: $0 [-h hostname -u user -p password -d database] [-t table || -a DB]"
   echo ""
   exit 1
}

source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}
echo ${HOMEDIR}

# DB_HOST / DB_USER / DB_PASSWORD / DB_NAME from this home's .env (or the
# laptop's api/.env) -- see resolveDbCreds in basicExports.sh.
resolveDbCreds || exit 1
TABLE=""
DB=""

if [[ "$#" -ne 0 ]]; then
   while getopts "h:u:p:d:t:a:" opt; do
      case "${opt}" in
      h) HOSTNAME="$OPTARG" ;;
      u) USER="$OPTARG" ;;
      p) PASSWORD="$OPTARG" ;;
      d) DATABASE="$OPTARG" ;;
      t) TABLE="$OPTARG" ;;
      a) DB="$OPTARG" ;;
      ?) helpFunction ;;
      esac
   done
fi

if [[ ${HOSTNAME} == "" || ${USER} == ""  || ${PASSWORD} == "" || ${DATABASE} == "" ]] || [[ ${TABLE} == "" && ${DB} == "" ]]; then
   helpFunction
fi

if [ "${TABLE}" != "" ]; then
    if [ "${ON_SERVER}" = "1" ]; then
        EXPORTNAME=${HOMEDIR}"dbexports/"${TABLE}"."$(date +%Y%m%d_%H%M%S)".export.sql"
    else
        EXPORTNAME=${HOMEDIR}"mysql/exports/"${TABLE}"."$(date +%Y%m%d_%H%M%S)".export.sql"
    fi
    mysqldump --default-character-set=utf8mb4 -h ${HOSTNAME} -u ${USER} --password="${PASSWORD}" ${DATABASE} ${TABLE} > ${EXPORTNAME}
else
    if [ "${ON_SERVER}" = "1" ]; then
        EXPORTNAME=${HOMEDIR}"dbexports/"${DB}"."$(date +%Y%m%d_%H%M%S)".export.sql"
    else
        EXPORTNAME=${HOMEDIR}"mysql/exports/"${DB}"."$(date +%Y%m%d_%H%M%S)".export.sql"
    fi
    mysqldump --default-character-set=utf8mb4 -h ${HOSTNAME} -u ${USER} --password="${PASSWORD}" ${DB} > ${EXPORTNAME}
fi
