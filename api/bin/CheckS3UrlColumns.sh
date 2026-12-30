#!/bin/bash
# Fails when a table holds a column that can point at an S3 object and the orphan
# sweep's reference list (mysql/proc/Admin/S3ReferencedKeysGet.sql) does not name it.
#
# The sweep deletes whatever is in the bucket and not in that list. A photo column the
# list forgets is a column whose files are deleted while still in use -- so this check
# is the sweep's real safety catch, and it must run before every release.
#
# A column counts when its name ends in Url, S3Key, Picture or Photo (case-sensitive,
# the schema's own spelling). A column that is a URL but NOT one of our objects can be
# exempted below, with a reason.
#
# Usage:  bin/CheckS3UrlColumns.sh

cd "$(dirname "${0}")/.." || exit 1

PROC="mysql/proc/Admin/S3ReferencedKeysGet.sql"
# Table.Column pairs that are URLs but never one of our S3 objects:
#   ObligationKinds.RegulationUrl  (task 25) a public link to the law or the ministry (narodne-novine.nn.hr, zakon.hr, mfin.gov.hr), seeded by us
#   Assemblies.OnlineUrl  (task 82) the meeting link the board types for members online (Teams, Meet, Zoom...), not a file of ours
EXEMPT="ObligationKinds.RegulationUrl Assemblies.OnlineUrl"

if [ ! -f "${PROC}" ]; then
    echo "Reference list not found: ${PROC}"
    exit 1
fi

missing=0
checked=0
for f in mysql/tables/*.sql; do
    table=$(grep -oE "CREATE TABLE (IF NOT EXISTS )?\`[A-Za-z0-9_]+\`" "${f}" | head -1 | grep -oE "\`[A-Za-z0-9_]+\`" | tr -d '`')
    [ -z "${table}" ] && continue
    for col in $(grep -oE "^\s+\`[A-Za-z0-9_]*(Url|S3Key|Picture|Photo)\`" "${f}" | tr -d ' `\t'); do
        pair="${table}.${col}"
        checked=$((checked + 1))
        if echo " ${EXEMPT} " | grep -q " ${pair} "; then
            continue
        fi
        if ! grep -q "'${pair}'" "${PROC}"; then
            echo "FAIL  ${pair} (${f}) is not in ${PROC}"
            missing=$((missing + 1))
        fi
    done
done

if [ "${missing}" -gt 0 ]; then
    echo ""
    echo "${missing} column(s) the S3 orphan sweep does not know about -- their files would be deleted."
    exit 1
fi
echo "OK - all ${checked} URL / photo / S3 key columns are known to the S3 orphan sweep (or exempt)."
