#!/bin/bash
# set -xv
# printf '\33c\e[3J'
# clear

if [ $# -gt 0 ]; then
    echo ${1}
else
    echo "Script was invoked without parameters."
    exit
fi

echo "getPrepareScript : "${1}

# --warning=no-unknown-keyword => razlika izmenu tar-a na MACOS i GNU linux-u
tar xvfj ${1} --warning=no-unknown-keyword bin/basicExports.sh bin/prepareThatVersion.sh bin/runWorkingToRunning.sh ORDERTODO.md

CHECK=""
read -p "DALI zelite premjestiti scripte u parent script direktorij i izbrisati sve postojece [YES/NO] " CHECK

if [[ ${CHECK} == "YES" ]]; then
    rm -rf ../bin
    mv bin ../.
    mv ORDERTODO.md ../.
    cd ..
else
    mv bin/* .
    rmdir bin
fi


