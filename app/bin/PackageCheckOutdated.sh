#/bin/bash
#set -xv
# printf '\33c\e[3J'
clear

source $(dirname ${0})"/basicExports.sh"
cd ${HOMEDIR}

for dirToCheck in ${HOMEDIR} ${HOMELIBRARYDIR} ${HOMEGUIDEAPPDIR} ${HOMEGUIDESERVERDIR} ${HOMEGUIDEWEBDIR}; do

    cd ${dirToCheck}
    echo ${dirToCheck}
    SOURCEFILE=${dirToCheck}"/package.json"
    if [ ! -f ${SOURCEFILE} ]; then
        echo "Source file not found"
        continue
    fi

    pnpm outdated
    
done
