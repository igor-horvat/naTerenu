#!/bin/bash
# Full logical backup of the naTerenu schema, with a retention ladder.
#
# WHY --routines MATTERS MORE HERE THAN ALMOST ANYWHERE: every query this API makes is
# a CALL. A dump without --routines restores 44 tables and 0 procedures, which is a
# database with no API on top of it -- and you find out at restore time, which is the
# worst possible moment. It is not optional, and the verify step below checks for it.
#
# Retention ladder, ported from weAndMe:
#     hourly   kept 24 hours
#     daily    kept  3 days
#     weekly   kept  8 weeks
#     monthly  kept 12 months
# A backup is promoted, not re-dumped: the hourly file is hard-linked into daily/ the
# first time a day is seen, and so on, so twelve months of history costs one dump a
# run rather than four.
#
# Usage:
#   bin/backupDatabase.sh              # take a backup, then prune
#   bin/backupDatabase.sh --verify     # take one, then prove it restores (needs a
#                                      # scratch schema -- see RESTORE below)
#   bin/backupDatabase.sh --list       # what is on disk, and how big
#
# RESTORE (do this by hand, deliberately):
#   gunzip -c backups/hourly/naterenu<stamp>.sql.gz | mysql -h HOST -u USER -p SCHEMA
# Restoring into the LIVE schema is destructive; restore into a scratch one first and
# call a procedure in it before you trust the file.
#
# CRON -- one line per home, each backs up its own database (crontab -e):
#    7 * * * * /bin/bash /home/ec2-user/naTerenu_prod/bin/backupDatabase.sh >> /home/ec2-user/naTerenu_prod/logs/backup.log 2>&1
#   37 * * * * /bin/bash /home/ec2-user/naTerenu_dev/bin/backupDatabase.sh  >> /home/ec2-user/naTerenu_dev/logs/backup.log  2>&1
# The home is derived from where this script lives, not from the shell, so cron
# needs nothing set.

source "$(dirname "${0}")/basicExports.sh" || exit 1
cd "${HOMEDIR}" || exit 1

# DB_HOST / DB_USER / DB_PASSWORD / DB_NAME from this home's .env (or the laptop's
# api/.env) -- see resolveDbCreds in basicExports.sh. They used to be grepped out
# of a config file, which on the server read the DEV profile in both homes and
# could not parse the compiled env-lookup lines at all.
resolveDbCreds || exit 1

# mysqldump lives beside mysql; prefer the one on PATH, fall back to the usual mac path.
DUMP=$(command -v mysqldump || echo /usr/local/mysql/bin/mysqldump)
[ -x "${DUMP}" ] || { echo "mysqldump not found"; exit 1; }

# BACKUP_ROOT=<dir> for a throwaway run (to prove a dump restores); the homes use backups/.
BACKUP_ROOT="${BACKUP_ROOT:-${HOMEDIR}backups}"
mkdir -p "${BACKUP_ROOT}"/{hourly,daily,weekly,monthly}

STAMP=$(date +%Y%m%d-%H%M%S)
OUT="${BACKUP_ROOT}/hourly/${DATABASE}-${STAMP}.sql.gz"

if [ "${1}" = "--list" ]; then
    for tier in hourly daily weekly monthly; do
        n=$(ls -1 "${BACKUP_ROOT}/${tier}" 2>/dev/null | wc -l | tr -d ' ')
        sz=$(du -sh "${BACKUP_ROOT}/${tier}" 2>/dev/null | cut -f1)
        printf '%-8s %4s file(s)  %s\n' "${tier}" "${n}" "${sz}"
    done
    exit 0
fi

echo "==> dumping ${DATABASE} to ${OUT}"
"${DUMP}" -h "${HOSTNAME}" -u "${USER}" --password="${PASSWORD}" \
    --routines --triggers --events \
    --single-transaction --skip-lock-tables \
    --set-gtid-purged=OFF \
    --default-character-set=utf8mb4 \
    --databases "${DATABASE}" 2>/dev/null | gzip > "${OUT}"

if [ ! -s "${OUT}" ]; then
    echo "!! dump produced an empty file -- removing it"
    rm -f "${OUT}"
    exit 1
fi

# A dump that silently lost the procedures is the failure this whole script exists to
# prevent, so it is checked every single run rather than trusted.
PROC_COUNT=$(gunzip -c "${OUT}" | grep -c "CREATE.*PROCEDURE")
TABLE_COUNT=$(gunzip -c "${OUT}" | grep -c "^CREATE TABLE")
echo "    ${TABLE_COUNT} table(s), ${PROC_COUNT} procedure(s), $(du -h "${OUT}" | cut -f1)"
if [ "${PROC_COUNT}" -lt 1 ]; then
    echo "!! NO PROCEDURES IN THE DUMP -- --routines did not take. Refusing to keep it."
    rm -f "${OUT}"
    exit 1
fi

# ---- promote into the longer tiers (hard links: one dump, four retentions) ----
promote() {
    local tier="${1}" key="${2}"
    if ! ls "${BACKUP_ROOT}/${tier}/${DATABASE}-${key}"* >/dev/null 2>&1; then
        ln "${OUT}" "${BACKUP_ROOT}/${tier}/${DATABASE}-${key}-${STAMP}.sql.gz" 2>/dev/null \
            && echo "    promoted -> ${tier}"
    fi
}
promote daily   "$(date +%Y%m%d)"
promote weekly  "$(date +%G-W%V)"
promote monthly "$(date +%Y%m)"

# ---- prune ----
prune() {
    local tier="${1}" mins="${2}"
    local n
    n=$(find "${BACKUP_ROOT}/${tier}" -name "*.sql.gz" -mmin "+${mins}" -print -delete 2>/dev/null | wc -l | tr -d ' ')
    [ "${n}" -gt 0 ] && echo "    pruned ${n} from ${tier}"
}
prune hourly  $((24 * 60))          # 24 hours
prune daily   $((3 * 24 * 60))      # 3 days
prune weekly  $((8 * 7 * 24 * 60))  # 8 weeks
prune monthly $((365 * 24 * 60))    # 12 months

echo "==> done"

# ---- optional: prove it actually restores ----
if [ "${1}" = "--verify" ]; then
    SCRATCH="${DATABASE}_restoretest"
    echo "==> verifying into ${SCRATCH}"
    echo "    (needs CREATE privilege on ${SCRATCH}; see the note in this script)"
    mysql -h "${HOSTNAME}" -u "${USER}" --password="${PASSWORD}" \
        -e "DROP DATABASE IF EXISTS \`${SCRATCH}\`; CREATE DATABASE \`${SCRATCH}\`;" 2>/dev/null || {
            echo "!! cannot create ${SCRATCH} -- grant it once (as root; RUNBOOK-environments.md §3):"
            echo "   GRANT ALL PRIVILEGES ON \`${SCRATCH}\`.* TO '${USER}'@'127.0.0.1';"
            exit 1
        }
    gunzip -c "${OUT}" | sed "s/\`${DATABASE}\`/\`${SCRATCH}\`/g" \
        | mysql -h "${HOSTNAME}" -u "${USER}" --password="${PASSWORD}" "${SCRATCH}" 2>/dev/null
    T=$(mysql -h "${HOSTNAME}" -u "${USER}" --password="${PASSWORD}" -N -B -e \
        "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='${SCRATCH}';" 2>/dev/null)
    P=$(mysql -h "${HOSTNAME}" -u "${USER}" --password="${PASSWORD}" -N -B -e \
        "SELECT COUNT(*) FROM information_schema.routines WHERE routine_schema='${SCRATCH}';" 2>/dev/null)
    echo "    restored: ${T} table(s), ${P} procedure(s)"
    # The real test is not "did rows appear" but "does the API's only access path work": a CALL (AppConfigGet,
    # what every app start asks; the modules catalogue was not ported from weAndMe).
    CALLED=$(mysql -h "${HOSTNAME}" -u "${USER}" --password="${PASSWORD}" "${SCRATCH}" -N -B \
        -e "CALL AppConfigGet();" 2>&1 | grep -v "Using a password" | head -1)
    echo "    CALL AppConfigGet() -> ${CALLED:-(no rows)}"
    mysql -h "${HOSTNAME}" -u "${USER}" --password="${PASSWORD}" \
        -e "DROP DATABASE \`${SCRATCH}\`;" 2>/dev/null
    echo "==> verify finished, scratch schema dropped"
    if [ "${T:-0}" -lt 1 ] || [ "${P:-0}" -lt 1 ] || [[ "${CALLED}" == ERROR* ]]; then
        echo "!! THE DUMP DID NOT RESTORE AS IT SHOULD (tables ${T:-0}, procedures ${P:-0}) -- do not trust it." >&2
        exit 1
    fi
fi
