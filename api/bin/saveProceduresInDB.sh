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

# Two environments share the server: say which database this is about to touch.
echo
echo "    environment: ${DEPLOY_ENV}"
echo "    importing procedures into:  ${DATABASE}  on  ${HOSTNAME}"
echo

# On an empty database DropAllProceduresSelect does not exist yet -- it is one of
# the procedures about to be imported. Nothing to drop, so not an error.
# The list goes to a temp file first: mysql/db/dropAllProcedures.sql is tracked (in
# git, once the repository exists), and `> file` truncates it before the CALL even
# runs, so a failed CALL used to leave it emptied. It is written back only when the
# list could be read and is not empty (weAndMe's script, task 30). The temp file goes
# on every exit (the trap). A failed CALL still ends the script non-zero: every import
# below fails too (the count at the end).
DROPLIST=$(mktemp) || exit 1
trap 'rm -f "${DROPLIST}"' EXIT
if mysql --default-character-set=utf8mb4 -h ${HOSTNAME} -u ${USER} --password="${PASSWORD}" ${DATABASE} -B -N -e "CALL DropAllProceduresSelect();" > "${DROPLIST}" 2>/dev/null && [ -s "${DROPLIST}" ]; then
    cat "${DROPLIST}" > 'mysql/db/dropAllProcedures.sql'
    cat 'mysql/db/dropAllProcedures.sql'
    mysql --default-character-set=utf8mb4 -h ${HOSTNAME} -u ${USER} --password="${PASSWORD}" ${DATABASE} < "${DROPLIST}";
else
    echo "(no DropAllProceduresSelect procedure -- empty database, nothing to drop)"
fi

# Each file under mysql/proc/ opens with a USE naming one fixed schema, but the
# schema it belongs in comes from the environment (naTerenu_code locally, naTerenu_dev
# / naTerenu_prod on the server) and mysql is already connected to it. So the USE is
# stripped on the way in rather than obeyed. The files are canonical and this
# script never modifies them.
#
# --default-character-set=utf8mb4 on every call is load-bearing, not tidiness.
# Without it the client negotiates the server default, and a UTF-8 character
# inside a procedure BODY -- an em-dash in a string a proc returns, a Croatian
# letter in a message -- is stored double-encoded and reaches the client as
# mojibake. Comments are unaffected, which is what makes it easy to miss.
#
# Every file that fails is counted and named, and the script exits 1 when any did
# (weAndMe's script, task 34, from myTasks): it used to print mysql's error in the
# middle of ~530 file names and end 0, so a deploy carried on with a proc missing.
failed=0
for i in $(ls -d mysql/proc/* | grep -v NOT); do
    echo "----->"${i}
    for oneFile in $(ls ${i}); do
        echo ${oneFile}
        sed '/^USE /d' ${i}/${oneFile} \
            | mysql --default-character-set=utf8mb4 -h ${HOSTNAME} -u ${USER} --password="${PASSWORD}" ${DATABASE} \
            || { echo "ERROR: ${i}/${oneFile} failed" >&2; failed=$((failed + 1)); }
    done
done
if [ "${failed}" -gt 0 ]; then
    echo "ERROR: ${failed} procedure file(s) failed -- see above." >&2
    exit 1
fi
