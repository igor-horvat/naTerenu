#!/bin/bash
set -xv
# printf '\33c\e[3J'
# clear

source $(dirname ${0})"/basicExports.sh" || exit 1
if [ "${ON_SERVER}" != "1" ]; then
    exit
fi
echo "home dir : "${HOMEDIR}"   env: "${DEPLOY_ENV}"   pm2: "${PM2_NAME}"   NODE_ENV: "${API_NODE_ENV}
cd ${HOMEDIR}

APIWORKING="working"
APIRUNNING="running"

pm2 list

if [ ! -d ${APIWORKING} ]; then
    echo "PAZNJA: working direktorij ne postoji"
    exit
fi

rm -rf ${APIRUNNING}
mv ${APIWORKING} ${APIRUNNING}

pm2 list

# ako je aplikacija vec startana
pm2 describe ${PM2_NAME} > /dev/null
EXITCHECK=$?

# NODE_ENV is passed EXPLICITLY on both paths, with the value from this home's
# .env (basicExports.sh read it and checked it against the directory name). It
# selects the API profile (configEnv.ts). Passing it here rather than trusting
# dotenv matters because dotenv never overrides a variable that is already set,
# and the pm2 daemon may still carry the NODE_ENV an old ~/.bashrc exported.
# `--update-env` on reload is what makes pm2 take the new value instead of the
# one frozen at first start.
if [ "${EXITCHECK}" -ne 0 ]; then
    # --cwd ${HOMEDIR}: the .env lives there, one level above running/ (which this
    # script wipes on every deploy). src/loadEnv.ts also looks beside the build,
    # so either alone is enough; both make it independent of pm2's defaults.
    NODE_ENV=${API_NODE_ENV} pm2 start ${HOMEDIR}${APIRUNNING}/main.js --name=${PM2_NAME} --cwd ${HOMEDIR}
    # Survive a reboot: pm2 resurrect replays the saved list.
    pm2 save
else
    NODE_ENV=${API_NODE_ENV} pm2 reload ${PM2_NAME} --update-env
    pm2 info ${PM2_NAME}
fi

pm2 list

# A refusal to start (missing secrets, missing DB_*) is printed by loadEnv before
# the app's own logger exists, so it only reaches pm2's log.
sleep 3
pm2 logs ${PM2_NAME} --lines 30 --nostream
ls -lt ${HOMEDIR}logs/ | head
