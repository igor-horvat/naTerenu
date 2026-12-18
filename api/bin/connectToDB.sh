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

echo "environment: ${DEPLOY_ENV}   database: ${DATABASE}"

mysql --default-character-set=utf8mb4 -h ${HOSTNAME} -u ${USER} --password="${PASSWORD}" ${DATABASE}
