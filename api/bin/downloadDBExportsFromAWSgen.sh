#!/bin/bash
#set -xv
printf '\33c\e[3J'
# clear

# The server home's dbexports/* -> local mysql/imports/. TARGET=dev (default) or
# TARGET=prod picks the home. A prod dump is real people's data: it lands on this
# laptop, so delete it when you are done with it.
source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}

mkdir -p mysql/imports
scp -i ${EC2_KEY} ${EC2_HOST}:${TARGET_HOME}/dbexports/* mysql/imports/.
