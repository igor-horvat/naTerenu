#!/bin/bash
#set -xv
printf '\33c\e[3J'
# clear

source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}

if [ "${ON_SERVER}" = "1" ]; then
    echo "na serveru smo (${DEPLOY_ENV}): pm2 reload ${PM2_NAME} --update-env  -- ili bash bin/runWorkingToRunning.sh"
    exit
else
    # startanje servera  sa konfigom CODE
    export CONFIG="code"
    clear
    node --stack-size=8192 dist/main.js ${CONFIG}
fi
