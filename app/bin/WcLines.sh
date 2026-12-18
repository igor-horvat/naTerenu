#/bin/bash
#set -xv
# printf '\33c\e[3J'
clear

temp=0
ukupno_part=0
ukupno=0

source $(dirname ${0})"/basicExports.sh"
cd ${HOMEDIR}
LOGFILE="${HOMEDIR}/logs/allCalcLines/$(date +%Y-%m-%d_%H-%M-%S).log"

log() { echo "$1" | tee -a ${LOGFILE}; }

log "======================================="
log "============== BIN & HOME ============="
log "======================================="
for i in $(find bin/* .vscode/* *.md  -print | grep -v 'package-lock.json'); do
    temp=$(wc -l $i | awk '{ print $1 }')
    log "$i = $temp"
    ukupno_part=$(($ukupno_part+$temp))
done
log "UKUPNOdio = $ukupno_part"
ukupno=$(($ukupno+$ukupno_part))

for dirToCheck in ${HOMELIBRARYDIR} ${HOMEGUIDEAPPDIR} ${HOMEGUIDESERVERDIR} ${HOMEGUIDEWEBDIR}; do
    dirName=$(basename ${dirToCheck})
    log "======================================="
    log "============== ${dirName} =========="
    log "======================================="
    cd ${dirToCheck}
    ukupno_part=0
    EXCLUDE_DIRS=".expo|.git|android|assets|ios|node_modules"
    for i in $(find . -type f -print | grep -vE "$EXCLUDE_DIRS" | grep -v 'package-lock.json'); do
        temp=$(wc -l $i | awk '{ print $1 }')
        log "$i = $temp"
        ukupno_part=$(($ukupno_part+$temp))
    done
    log "UKUPNOdio = $ukupno_part"
    ukupno=$(($ukupno+$ukupno_part))
done

log "======================================="
log "UKUPNO = $ukupno"
log "======================================="
grep "UKUPNOdio" ${LOGFILE} | tee -a ${LOGFILE}
log "======================================="
