#!/bin/bash
# Fails when MySQL cannot convert a NAMED timezone.
#
# Every reminder's FireAt is a UTC instant computed from Users.Timezone (default
# 'Europe/Zagreb') with CONVERT_TZ(..., 'Europe/Zagreb', 'UTC'). That function needs MySQL's timezone tables
# to be populated. They are EMPTY on a fresh install, and when they are, CONVERT_TZ
# does not raise -- it returns NULL. The feeders then fall back to a server-offset
# approximation, which is right only for users in the server's own zone.
#
# So the failure is silent, and it shows up as a reminder arriving at the wrong hour
# for exactly the users least likely to report it. This script makes it loud instead.
#
# THE FIX (once, as root, on every database server):
#   mysql_tzinfo_to_sql /usr/share/zoneinfo | mysql -u root -p mysql
# On this Mac:
#   /usr/local/mysql/bin/mysql_tzinfo_to_sql /usr/share/zoneinfo \
#       | /usr/local/mysql/bin/mysql -u root -p mysql
# Then restart MySQL and run this script again.
#
# Usage:  bin/CheckDbTimezones.sh

source "$(dirname "${0}")/basicExports.sh" || exit 1
cd "${HOMEDIR}" || exit 1

# DB_HOST / DB_USER / DB_PASSWORD / DB_NAME from this home's .env (resolveDbCreds).
# They used to be grepped out of configEnv.*, which holds no credential any more.
resolveDbCreds || exit 1

MYSQL=$(command -v mysql || echo /usr/local/mysql/bin/mysql)

# A zone with a DST rule, so this also proves the rules are loaded and not just the names.
RESULT=$(MYSQL_PWD="${PASSWORD}" "${MYSQL}" -h "${HOSTNAME}" -u "${USER}" "${DATABASE}" -N -B \
    -e "SELECT IFNULL(CONVERT_TZ('2026-07-01 12:00:00','Europe/Zagreb','UTC'),'NULL');" 2>/dev/null)

echo "CONVERT_TZ('2026-07-01 12:00:00','Europe/Zagreb','UTC') = ${RESULT}"

if [ "${RESULT}" = "NULL" ] || [ -z "${RESULT}" ]; then
    echo ""
    echo "FAIL: named timezones do not resolve -- MySQL's timezone tables are not loaded."
    echo "      Reminder FireAt values will fall back to the server's offset, which is"
    echo "      wrong for every user outside the server's own timezone."
    echo ""
    echo "      Fix, as root, then restart MySQL:"
    echo "        mysql_tzinfo_to_sql /usr/share/zoneinfo | mysql -u root -p mysql"
    exit 1
fi

# 12:00 Zagreb in July is CEST (+02:00), so the UTC answer must be 10:00.
if [ "${RESULT}" != "2026-07-01 10:00:00" ]; then
    echo ""
    echo "FAIL: expected '2026-07-01 10:00:00' (CEST is +02:00 in July), got '${RESULT}'."
    echo "      The tables are loaded but the DST rules look wrong."
    exit 1
fi

echo "OK - named timezones resolve, and the summer-time rule is right."
exit 0
