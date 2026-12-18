#!/bin/bash
# ============================================================================
# Deletes old log files from one home's logs/ directory (ported 2026-10-06 from
# the sibling project, where the API also runs the same rules as a worker; in
# naTerenu this script is the only cleaner, so it belongs in cron). The rules:
#
#   1. logs/requestsApi/ and logs/responsesApi/ are removed OUTRIGHT, whatever
#      their age. The exception filter wrote every failed request's full body there
#      -- sign-in passwords in plain text included -- until it was removed; nothing
#      writes them any more.
#   2. Every other regular file under logs/, up to three levels down, whose
#      modification time is older than N days (default 30, --days N, never below
#      7). A file still being appended to (today's log, backup.log, this script's
#      own cleanLogs.log) is recent by definition and stays.
#   3. Folders left empty, up to three levels down, are removed -- never logs/
#      itself.
#   Symbolic links are never followed and never deleted (except a legacy name in 1).
#
# IT REFUSES any directory whose name is not exactly `logs` -- both the path you
# gave and where it really points (symlinks resolved). A mistyped argument is
# refused, not "cleaned".
#
# IT PRINTS COUNTS ONLY: how many files and folders, and the size of logs/ before
# and after. Never a file name, never a line of a log -- those lines carry IP
# addresses and user agents, and this output goes into a log of its own.
#
# Works with GNU find (Amazon Linux) and BSD find (macOS): only -mindepth,
# -maxdepth, -mmin, -path, -prune, -empty, -delete and -print are used, which
# both have.
#
# Usage:
#     bash bin/cleanLogs.sh                    # the logs/ next to this bin/
#     bash bin/cleanLogs.sh --dry-run          # say what would go, delete nothing
#     bash bin/cleanLogs.sh --days 60          # keep 60 days instead of 30
#     bash bin/cleanLogs.sh --dry-run /some/other/logs
#
# Exit codes: 0 ok | 1 refused / bad arguments | 2 something could not be deleted.
#
# Crontab lines on the server -- ONE PER HOME, each cleans its own logs/ (the home
# is derived from the script's path, so the same file serves both). Nightly, a few
# clear of the backups at :07 and :37:
#    51 3 * * * /bin/bash /home/ec2-user/naTerenu_prod/bin/cleanLogs.sh >> /home/ec2-user/naTerenu_prod/logs/cleanLogs.log 2>&1
#    56 3 * * * /bin/bash /home/ec2-user/naTerenu_dev/bin/cleanLogs.sh  >> /home/ec2-user/naTerenu_dev/logs/cleanLogs.log  2>&1
# Before installing them, run each once by hand with --dry-run.
# ============================================================================

set -uo pipefail

MIN_DAYS=7
DAYS=30
DRYRUN=0
TARGET=""

usage() {
    echo "Usage: $0 [--dry-run] [--days N] [LOGS_DIR]" >&2
    echo "       LOGS_DIR defaults to the logs/ next to this script's bin/;" >&2
    echo "       it must be named 'logs'. N defaults to 30 and is never below ${MIN_DAYS}." >&2
    exit 1
}

while [ "$#" -gt 0 ]; do
    case "$1" in
        --dry-run|-n) DRYRUN=1 ;;
        --days)       [ "$#" -ge 2 ] || usage; DAYS="$2"; shift ;;
        --days=*)     DAYS="${1#--days=}" ;;
        -h|--help)    usage ;;
        -*)           echo "ERROR: unknown option '$1'" >&2; usage ;;
        *)            [ -z "${TARGET}" ] || usage; TARGET="$1" ;;
    esac
    shift
done

# ---- days -------------------------------------------------------------------
if ! [[ "${DAYS}" =~ ^[0-9]+$ ]]; then
    echo "ERROR: --days needs a whole number of days, got '${DAYS}'" >&2
    exit 1
fi
DAYS=$((10#${DAYS}))
if [ "${DAYS}" -lt "${MIN_DAYS}" ]; then
    echo "note: --days ${DAYS} is below the minimum; using ${MIN_DAYS}"
    DAYS=${MIN_DAYS}
fi
MINUTES=$((DAYS * 1440))

# ---- which logs/ --------------------------------------------------------------
# Default: <home>/logs, where this script is <home>/bin/cleanLogs.sh. Derived from
# the script's own path, NOT from NODE_ENV or basicExports.sh -- cron runs without
# a login shell, and this must work there with nothing set.
if [ -z "${TARGET}" ]; then
    SELFROOT=$(cd "$(dirname "${0}")/.." 2>/dev/null && pwd -P)
    if [ -z "${SELFROOT}" ]; then
        echo "ERROR: cannot work out where this script lives (\$0='${0}')" >&2
        exit 1
    fi
    TARGET="${SELFROOT}/logs"
fi

# The name as given (trailing slashes off) must be `logs` ...
GIVEN="${TARGET}"
while [ "${GIVEN}" != "/" ] && [ "${GIVEN%/}" != "${GIVEN}" ]; do GIVEN="${GIVEN%/}"; done
if [ "$(basename -- "${GIVEN}")" != "logs" ]; then
    echo "ERROR: refusing '${TARGET}': not a directory named 'logs'" >&2
    exit 1
fi
if [ ! -d "${TARGET}" ]; then
    echo "ERROR: refusing '${TARGET}': no such directory" >&2
    exit 1
fi
# ... and so must where it really is. A `logs` symlink to / or to $HOME stops here.
LOGS=$(cd "${TARGET}" 2>/dev/null && pwd -P)
case "${LOGS}" in
    /*/logs) ;;
    *)  echo "ERROR: refusing '${TARGET}': it resolves to '${LOGS:-?}', which is not a directory named 'logs'" >&2
        exit 1 ;;
esac

# Everything below runs INSIDE logs/ on relative paths, so no expansion of a
# variable can point a deletion anywhere else.
cd "${LOGS}" || { echo "ERROR: cannot enter ${LOGS}" >&2; exit 1; }
if [ "$(pwd -P)" != "${LOGS}" ]; then
    echo "ERROR: ended up in '$(pwd -P)' instead of '${LOGS}'" >&2
    exit 1
fi

LEGACY="requestsApi responsesApi"

count() { wc -l | tr -d ' '; }
line() { printf '  %-42s %s\n' "$1" "$2"; }
sizeKB() { du -sk . 2>/dev/null | awk '{print $1}'; }

# Regular files older than the cutoff, up to three levels down, outside the legacy
# folders (those go whole in step 1). Extra find actions are appended by the caller.
oldFiles() {
    find . -mindepth 1 -maxdepth 3 -type f -mmin "+${MINUTES}" \
        ! -path './requestsApi/*' ! -path './responsesApi/*' "$@"
}

# The folders the file pass would leave empty, for the dry run. A folder (depth
# 1-3) survives if anything beneath it survives: a file that is not old, anything
# that is not a regular file or folder, or anything deeper than three levels (which
# the pass never touches). Folders are counted bottom-up by that rule in awk.
wouldEmpty() {
    {
        find . -mindepth 1 \( -path ./requestsApi -o -path ./responsesApi \) -prune -o \
            \( -path './*/*/*/*' -print -prune \) -o \
            \( ! -type d ! \( -type f -mmin "+${MINUTES}" \) -print \) | sed 's/^/S /'
        find . -mindepth 1 -maxdepth 3 \( -path ./requestsApi -o -path ./responsesApi \) -prune -o \
            -type d -print | sed 's/^/D /'
    } | awk '
        /^S / { p = substr($0, 3); while (sub(/\/[^\/]*$/, "", p) && p != ".") kept[p] = 1; next }
        /^D / { dirs[substr($0, 3)] = 1 }
        END   { n = 0; for (d in dirs) if (!(d in kept)) n++; print n }'
}

STAMP=$(date '+%Y-%m-%d %H:%M:%S')
MODE=$([ "${DRYRUN}" = "1" ] && echo "DRY RUN -- nothing deleted" || echo "deleting")
echo "${STAMP} cleanLogs ${LOGS}: files older than ${DAYS} days; ${MODE}"
BEFORE_KB=$(sizeKB)
FAILED=0

# ---- 1. legacy dumps ---------------------------------------------------------
LEG_DIRS=0
LEG_FILES=0
for name in ${LEGACY}; do
    if [ ! -e "./${name}" ] && [ ! -L "./${name}" ]; then continue; fi
    LEG_DIRS=$((LEG_DIRS + 1))
    if [ -d "./${name}" ] && [ ! -L "./${name}" ]; then
        n=$(find "./${name}" -type f | count)
        LEG_FILES=$((LEG_FILES + n))
        [ "${DRYRUN}" = "1" ] || rm -rf -- "./${name}"
    else
        # A file or a symlink under the legacy name: remove the entry, never follow it.
        [ "${DRYRUN}" = "1" ] || rm -f -- "./${name}"
    fi
    if [ "${DRYRUN}" != "1" ] && { [ -e "./${name}" ] || [ -L "./${name}" ]; }; then
        echo "  WARNING: could not remove ${name}" >&2
        FAILED=1
    fi
done

# ---- 2. old files --------------------------------------------------------------
OLD=$(oldFiles -print | count)

# ---- 3. emptied folders ----------------------------------------------------------
if [ "${DRYRUN}" = "1" ]; then
    EMPTIED=$(wouldEmpty)
    line "legacy dumps (requestsApi, responsesApi):" "${LEG_DIRS} folder(s), ${LEG_FILES} file(s) would be removed"
    line "log files older than ${DAYS} days:" "${OLD} would be deleted"
    line "folders left empty:" "${EMPTIED} would be removed"
    line "size of logs/ now:" "${BEFORE_KB} KB"
    exit 0
fi

oldFiles -delete 2>/dev/null
LEFT=$(oldFiles -print | count)
if [ "${LEFT}" -gt 0 ]; then
    echo "  WARNING: ${LEFT} old file(s) could not be deleted" >&2
    FAILED=1
fi
DELETED=$((OLD - LEFT))

# -depth: a folder is looked at after its contents, so a month folder whose files
# just went is empty by the time find reaches it.
EMPTIED=$(find . -mindepth 1 -maxdepth 3 -depth -type d -empty \
    ! -path './requestsApi' ! -path './responsesApi' -delete -print 2>/dev/null | count)

AFTER_KB=$(sizeKB)
line "legacy dumps (requestsApi, responsesApi):" "${LEG_DIRS} folder(s), ${LEG_FILES} file(s) removed"
line "log files older than ${DAYS} days:" "${DELETED} deleted"
line "folders left empty:" "${EMPTIED} removed"
line "size of logs/:" "${BEFORE_KB} KB -> ${AFTER_KB} KB"

[ "${FAILED}" = "0" ] || exit 2
exit 0
