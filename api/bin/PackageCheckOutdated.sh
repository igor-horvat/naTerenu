#!/bin/bash
#set -xv
# printf '\33c\e[3J'
clear

source $(dirname ${0})"/basicExports.sh"
cd ${HOMEDIR}

pnpm outdated
