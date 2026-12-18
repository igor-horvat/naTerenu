#!/bin/bash
# Tags the commit being published with the versions it carries, so any published
# build can be found again later:
#
#   v<APPVERSION>   annotated, from APPVERSION.txt (app, console, site and API share it)
#   db-<N>          annotated, from api/mysql/currentDBversion.txt -- the first commit
#                   that carries schema N. A later release on the same schema keeps
#                   the existing db-N tag, so it always marks where N started.
#
# Refuses to tag:
#   * a working tree with changes (the tag would not describe what was built)
#   * an app version whose tag already points at another commit -- bump APPVERSION.txt
#   * a DB version the files disagree on: currentDBversion.txt, the highest row of the
#     VersionDB seed (mysql/defaultData/exportDefaultData.sql), the newest transform
#     (ver<N-1>_to_ver<N>.sql; none at version 1, where the schema starts) and the
#     version line in api/CLAUDE.md must all say N
#   * a VersionDB seed that is not one row per version, VALUES (1), (2), ..., (N): a
#     fresh database must hold the same rows as one migrated up from 1
#   * a file bin/syncVersion.js writes (its `targets`) that does not say APPVERSION.txt
#   * a folder that is not the top of its own repository (below)
#
# The same script in every app (written in eventDrawMe, task 22; tempoLab copies it;
# Na Terenu took it in task 31): only NAME below differs, and Na Terenu's own-repository
# check. The version files are read from bin/syncVersion.js, so their list lives in one
# place.
#
# Na Terenu has no git repository yet (root CLAUDE.md, "git later"): until it gets one
# this refuses with "No repository of its own yet".
#
# Never moves or deletes a tag, and never pushes: `git push origin --tags` is yours.
#
# Usage:  bin/tagVersion.sh            # tag HEAD
#         bin/tagVersion.sh --check    # only report what it would do

NAME="Na Terenu"        # the public name, for the tag messages

set -u
cd "$(dirname "${0}")/.." || exit 1

CHECK_ONLY=0
[ "${1:-}" = "--check" ] && CHECK_ONLY=1

fail() { echo "❌ $*" >&2; exit 1; }

# Na Terenu's OWN repository only. The folder sits inside ~/_mycode, which is a repository of
# its own (and ignores naTerenu/): without this check `git` here would answer for THAT one, and a
# clean parent tree would get Na Terenu's tags.
TOP=$(git rev-parse --show-toplevel 2>/dev/null || true)
[ -n "${TOP}" ] && [ "$(cd "${TOP}" && pwd -P)" = "$(pwd -P)" ] \
    || fail "No repository of its own yet (root CLAUDE.md: \"git later\"): nothing to tag."
git rev-parse --verify HEAD >/dev/null 2>&1 || fail "No commit yet: make the first commit, then tag it."

APP=$(tr -d '[:space:]' < APPVERSION.txt)
[[ "${APP}" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail "APPVERSION.txt must hold x.y.z, found '${APP}'."

DB=$(tr -d '[:space:]' < api/mysql/currentDBversion.txt)
[[ "${DB}" =~ ^[0-9]+$ ]] || fail "api/mysql/currentDBversion.txt must hold a number, found '${DB}'."

# ---- the DB version, everywhere it is written ----------------------------------
# The seed: one line, INSERT INTO `VersionDB` (`Version`) VALUES (1), (2), ..., (N);
SEED_LINE=$(grep '^INSERT INTO `VersionDB` (`Version`) VALUES' api/mysql/defaultData/exportDefaultData.sql | tail -1)
[ -n "${SEED_LINE}" ] || fail "No VersionDB seed (INSERT INTO \`VersionDB\` ...) in api/mysql/defaultData/exportDefaultData.sql."
SEED_VALUES="${SEED_LINE#*VALUES}"; SEED_VALUES="${SEED_VALUES%%;*}"   # not a comment after the ;
SEED_ROWS=$(echo "${SEED_VALUES}" | grep -o '[0-9][0-9]*' | tr '\n' ' ' | sed 's/ *$//')
SEED=$(echo "${SEED_ROWS}" | tr ' ' '\n' | sort -n | tail -1)
[ "${SEED}" = "${DB}" ] || fail "VersionDB seed's highest row is '${SEED}', currentDBversion.txt says ${DB}."
WANT_ROWS="" WANT_VALUES=""
for ((n = 1; n <= DB; n++)); do
    WANT_ROWS="${WANT_ROWS:+${WANT_ROWS} }${n}"
    WANT_VALUES="${WANT_VALUES:+${WANT_VALUES}, }(${n})"
done
[ "${SEED_ROWS}" = "${WANT_ROWS}" ] \
    || fail "VersionDB seed has rows '${SEED_ROWS}': one per version, 1 to ${DB} -- VALUES ${WANT_VALUES};"

# Version 1 is where the schema starts: no transform leads to it.
NEWEST=$(ls api/mysql/transform/ | sed -n 's/^ver[0-9]*_to_ver\([0-9]*\)\.sql$/\1/p' | sort -n | tail -1)
if [ "${DB}" = "1" ]; then
    [ -z "${NEWEST}" ] || fail "currentDBversion.txt says 1, but a transform goes to ${NEWEST}."
else
    [ "${NEWEST}" = "${DB}" ] || fail "Newest transform goes to ${NEWEST}, currentDBversion.txt says ${DB}."
    [ -f "api/mysql/transform/ver$((DB - 1))_to_ver${DB}.sql" ] || fail "api/mysql/transform/ver$((DB - 1))_to_ver${DB}.sql is missing."
    grep -q "VersionDB\` (\`Version\`)" "api/mysql/transform/ver$((DB - 1))_to_ver${DB}.sql" \
        && grep -q "SELECT ${DB} FROM DUAL" "api/mysql/transform/ver$((DB - 1))_to_ver${DB}.sql" \
        || fail "ver$((DB - 1))_to_ver${DB}.sql does not insert VersionDB ${DB}."
fi

grep -q "currentDBversion.txt\` is at \*\*${DB}\*\*" api/CLAUDE.md \
    || fail "api/CLAUDE.md does not say currentDBversion.txt is at **${DB}**."

# ---- the app version, in every file syncVersion.js writes ----------------------
# Its targets, one per line: ['<file>', <count>, <required>],
VERSION_FILES=$(sed -En "s/^ *\['([^']+)', *[0-9]+, *(true|false)\],?.*$/\1 \2/p" bin/syncVersion.js)
[ -n "${VERSION_FILES}" ] || fail "No version files found in bin/syncVersion.js (its targets list)."
while read -r f required; do
    if [ ! -f "${f}" ]; then
        [ "${required}" = "true" ] && fail "${f} is missing (bin/syncVersion.js requires it)."
        continue
    fi
    V=$(sed -n 's/^ *"version": *"\([^"]*\)".*/\1/p' "${f}" | head -1)
    [ "${V}" = "${APP}" ] || fail "${f} says ${V}, APPVERSION.txt says ${APP}: run node bin/syncVersion.js."
done <<< "${VERSION_FILES}"

# ---- the tree and the tags -----------------------------------------------------
[ -z "$(git status --porcelain)" ] || fail "The working tree has changes: commit them first (git status)."

HEAD=$(git rev-parse HEAD)
TAG_APP="v${APP}"
TAG_DB="db-${DB}"

if git rev-parse -q --verify "refs/tags/${TAG_APP}" >/dev/null; then
    AT=$(git rev-parse "${TAG_APP}^{commit}")
    [ "${AT}" = "${HEAD}" ] || fail "${TAG_APP} already marks $(git rev-parse --short "${AT}"): bump APPVERSION.txt for a new release."
    DO_APP=0
else
    DO_APP=1
fi
git rev-parse -q --verify "refs/tags/${TAG_DB}" >/dev/null && DO_DB=0 || DO_DB=1

echo "HEAD ${HEAD:0:8}  app ${APP}  db ${DB}"
[ ${DO_APP} -eq 1 ] && echo "  would tag ${TAG_APP}" || echo "  ${TAG_APP} already here"
[ ${DO_DB} -eq 1 ] && echo "  would tag ${TAG_DB}" || echo "  ${TAG_DB} exists ($(git rev-parse --short "${TAG_DB}^{commit}")): schema ${DB} started there"
[ ${CHECK_ONLY} -eq 1 ] && { echo "✅ check only, nothing tagged"; exit 0; }

[ ${DO_APP} -eq 1 ] && git tag -a "${TAG_APP}" -m "${NAME} ${APP} (DB ${DB})"
[ ${DO_DB} -eq 1 ] && git tag -a "${TAG_DB}" -m "Database schema ${DB} (first in ${NAME} ${APP})"
echo "✅ tagged. Publish with: git push origin main --tags"
