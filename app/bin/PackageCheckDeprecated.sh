#/bin/bash
#set -xv
# printf '\33c\e[3J'
clear

source $(dirname ${0})"/basicExports.sh"
cd ${HOMEDIR}

KEYWORDS="dependencies devDependencies"

# how to create loop over HOMEGUIDEAPPDIR HOMEGUIDESERVERDIR HOMEGUIDEWEBDIR
for dirToCheck in ${HOMEDIR} ${HOMELIBRARYDIR} ${HOMEGUIDEAPPDIR} ${HOMEGUIDESERVERDIR} ${HOMEGUIDEWEBDIR}; do
    cd ${dirToCheck}
    echo ${dirToCheck}
    SOURCEFILE=${dirToCheck}"/package.json"
    if [ ! -f ${SOURCEFILE} ]; then
        echo "Source file not found"
        continue
    fi

    NC='\033[0m' # No Color
    GREEN='\033[0;32m' # Green
    for keyword in ${KEYWORDS}; do
        for module in $(grep -A 1000 "${keyword}" "${SOURCEFILE}" | tr -d '\n' | cut -d'{' -f2 | cut -d'}' -f1 | tr ',' '\n' | cut -d'"' -f2); do
            echo -n "${module} "
            EXIST=$(npm show ${module} | grep DEPRECATED | awk '{print $1}')
            if ! test ${EXIST}; then
                echo -e "${GREEN}OK${NC}"
            else
                echo ${EXIST}
            fi
        done
    done
done

