#!/bin/bash
#set -xv
printf '\33c\e[3J'
# clear

# Local mysql/exports/* -> the server home's dbimports/. TARGET=dev (default) or
# TARGET=prod picks the home; the host and key come from basicExports.sh.
source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}

scp -i ${EC2_KEY} mysql/exports/* ${EC2_HOST}:${TARGET_HOME}/dbimports/.
