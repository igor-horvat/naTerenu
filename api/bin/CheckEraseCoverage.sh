#!/bin/bash
# Checks that every table holding a person's data is either handled by the erase and
# the export procedures, or is kept out of them ON PURPOSE, with the reason written
# down. Ported from busLine's bin/CheckEraseCoverage.sh without its company side
# (the persons, guardian links, club roles and both kinds of invitation are covered).
#
# WHY IT EXISTS. AdminUserErase says it in its own header: "ANY TABLE ADDED TO THIS
# SCHEMA THAT STORES A USERID OR AN ADDRESS HAS TO BE ADDED HERE BY HAND, and to
# UserDataExportGet." Nothing enforces it -- several of these tables have no foreign
# key to Users at all, and a missed table raises no error: the data simply stays.
# In the sibling project an audit by hand found that rule broken five times in each
# direction. This is that audit, as a script, so a miss is caught the day the table
# is added. CheckS3UrlColumns.sh is the same idea for the S3 sweep.
#
# WHAT IT CHECKS, from information_schema of the configured database (base tables
# only; views are skipped):
#
#   USER side     every table with a column that identifies a PERSON:
#                 ...UserID / User1ID (any `User<n>ID` suffix, so ActorUserID,
#                 OwnerUserID, ManagedBy_UserID, RevokedByUserID... all count),
#                 UserDeviceID, anything with Mail (Email, ToMail, InviteEmail,
#                 TargetEmail) or Phone in its name
#                 -> mysql/proc/Users/AdminUserErase.sql
#                 -> mysql/proc/Users/UserDataExportGet.sql
#
# plus a short INDIRECT list below: tables that hold such data with no column that
# says so.
#
# Each table is judged on each proc separately, so a table can be erased but not
# exported, or the reverse, and say why. For each (table, proc) the verdict is:
#
#   ok    the table's name appears in the proc's SQL OUTSIDE comments (-- , #,
#         /* */ stripped; whole-word, case-sensitive, backticks optional)
#   kept  the proc carries a marker line, in a comment, next to its own prose on
#         what it keeps:
#             -- coverage-keep: <Table> -- <why it is deliberately left alone>
#         The reason is mandatory; a marker without one does not count.
#   GAP   neither. Exit 1.
#
# WHAT IT CANNOT TELL YOU. "ok" means the proc names the table, not that it does
# the right thing with it: a proc that only reads a table for a check counts. It
# catches the FORGOTTEN table -- which is the failure that has
# actually happened -- not a wrong WHERE clause.
#
# A NEW TABLE THAT HOLDS A UserID OR AN ADDRESS therefore needs one of:
#   * the erase and the export procs handle it (and the proc is re-imported), or
#   * a `-- coverage-keep:` marker in the proc that deliberately leaves it, next to
#     that proc's prose about what it keeps -- a decision, not a dismissal, so the
#     reason says why the law or the product needs the row to survive; or
#   * if it holds personal data with NO identifying column, an entry in INDIRECT
#     below, so this script looks at it at all.
#
# A table that is in the database but not in mysql/tables/ is flagged as well: it
# is usually one a migration should have dropped (schema drift on that database),
# and it still holds whatever it held.
#
# Read-only: it SELECTs from information_schema and reads the proc files. It reads
# no table data, so it is quick and can run on every pre-publish check.
#
# Usage:  bash bin/CheckEraseCoverage.sh [--verbose]
#           --verbose   every table, the columns that put it in scope, and its verdict
#           --help      this text
# Exit:   0 every table in scope is handled or deliberately kept, on both procs
#         1 at least one GAP
#         2 could not run (no database, a proc file missing, node missing)

set -eo pipefail

VERBOSE=0
case "${1:-}" in
    "")          ;;
    --verbose)   VERBOSE=1 ;;
    -h|--help)   sed -n '2,/^$/s/^# \{0,1\}//p' "${0}"; exit 0 ;;
    *)           echo "Unknown option: ${1} (try --help)"; exit 2 ;;
esac

source "$(dirname "${0}")/basicExports.sh"
cd "${HOMEDIR}"

# The exported env, then .env (the server's, or the laptop's api/.env).
resolveDbCreds || exit 2

PROC_DIR="${HOMEDIR}mysql/proc"
for p in Users/AdminUserErase Users/UserDataExportGet; do
    if [ ! -f "${PROC_DIR}/${p}.sql" ]; then
        echo "FAILED to read ${PROC_DIR}/${p}.sql"
        exit 2
    fi
done

if ! command -v node >/dev/null 2>&1; then
    echo "FAILED: node is not on the PATH"
    exit 2
fi

mysqlq() {
    mysql -h "${HOSTNAME}" -u "${USER}" -p"${PASSWORD}" "${DATABASE}" -N -B -e "${1}" 2>/dev/null
}

# side <TAB> table <TAB> column. REGEXP on information_schema is case-insensitive.
COLUMNS_TSV=$(mysqlq "
    SELECT 'user', c.TABLE_NAME, c.COLUMN_NAME
    FROM information_schema.COLUMNS c
    JOIN information_schema.TABLES t
      ON t.TABLE_SCHEMA = c.TABLE_SCHEMA AND t.TABLE_NAME = c.TABLE_NAME
    WHERE c.TABLE_SCHEMA = '${DATABASE}' AND t.TABLE_TYPE = 'BASE TABLE'
      AND (c.COLUMN_NAME REGEXP 'User[0-9]*ID\$'
           OR c.COLUMN_NAME = 'UserDeviceID'
           OR c.COLUMN_NAME LIKE '%Mail%'
           OR c.COLUMN_NAME LIKE '%Phone%')
    ORDER BY 1, 2, 3;
") || { echo "FAILED to query information_schema of ${DATABASE}"; exit 2; }

BASE_TABLES=$(mysqlq "
    SELECT TABLE_NAME FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = '${DATABASE}' AND TABLE_TYPE = 'BASE TABLE'
    ORDER BY TABLE_NAME;
") || { echo "FAILED to list the tables of ${DATABASE}"; exit 2; }

if [ -z "${COLUMNS_TSV}" ] || [ -z "${BASE_TABLES}" ]; then
    echo "FAILED: ${DATABASE} has no tables in scope -- wrong database?"
    exit 2
fi

echo "Database: ${DATABASE}"
echo ""

# `|| status=$?` on the node line itself: under set -e a bare exit 1 from node
# would end this script before the explanation below is printed.
status=0
COVERAGE_COLUMNS="${COLUMNS_TSV}" COVERAGE_TABLES="${BASE_TABLES}" \
node - "${PROC_DIR}" "${HOMEDIR}mysql/tables" "${VERBOSE}" <<'NODE' || status=$?
const fs = require('fs');
const path = require('path');
const [procDir, tablesDir, verboseArg] = process.argv.slice(2);
const verbose = verboseArg === '1';

// Tables that hold a person's data with NO column the query above can see. Without
// an entry here this script would never look at them. Each line says how the data
// is reached, which is also why the procs must name the table.
const INDIRECT = {
    user: {
        // the groups a coach's role covers hang off the ClubRoles row: ClubRoleID, no UserID
        GroupCoaches: 'ClubRoleID -> ClubRoles.UserID',
        // the children a guardian invitation names hang off the invitation: InviteID, no address
        GuardianInviteChildren: 'InviteID -> GuardianInvites.Email / InvitedByUserID',
    },
};

const SIDES = {
    user: { erase: 'Users/AdminUserErase', export: 'Users/UserDataExportGet' },
};

// -- , # and /* */ comments out. MySQL needs a space or tab after -- (or the end
// of the line), and a # is only taken as a comment at a line start or after a
// space, so one inside a string does not swallow the rest of the line -- and the
// table named on it.
const stripComments = (sql) => sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--([ \t][^\n]*)?$/gm, ' ')
    .replace(/(^|[ \t])#[^\n]*/gm, ' ');

const MARKER = /^\s*--\s*coverage-keep:\s*([A-Za-z0-9_]+)\s+--\s+(\S.*?)\s*$/gm;

const procs = {};
for (const side of Object.keys(SIDES)) {
    for (const [kind, rel] of Object.entries(SIDES[side])) {
        const raw = fs.readFileSync(path.join(procDir, rel + '.sql'), 'utf8');
        const keeps = new Map();
        for (const m of raw.matchAll(MARKER)) keeps.set(m[1], m[2]);
        procs[rel] = { name: path.basename(rel), body: stripComments(raw), keeps };
    }
}

const references = (proc, table) =>
    new RegExp('(^|[^A-Za-z0-9_])' + table + '($|[^A-Za-z0-9_])').test(proc.body);

const baseTables = new Set((process.env.COVERAGE_TABLES || '').split('\n').filter(Boolean));
let inTablesDir = null;
if (fs.existsSync(tablesDir)) {
    inTablesDir = new Set(fs.readdirSync(tablesDir)
        .filter((f) => f.endsWith('.sql'))
        .map((f) => f.replace(/^[0-9]+(_[0-9]+)*_/, '').replace(/\.sql$/, '')));   // a numbered sub-file (243_1_X.sql) too
}

const scope = { user: new Map() };
for (const line of (process.env.COVERAGE_COLUMNS || '').split('\n').filter(Boolean)) {
    const [side, table, column] = line.split('\t');
    if (!scope[side].has(table)) scope[side].set(table, []);
    scope[side].get(table).push(column);
}
for (const side of Object.keys(INDIRECT)) {
    for (const [table, how] of Object.entries(INDIRECT[side])) {
        if (baseTables.has(table) && !scope[side].has(table)) scope[side].set(table, ['(' + how + ')']);
    }
}

let gaps = 0;
const notes = [];
const pad = (s, n) => (s + ' '.repeat(n)).slice(0, Math.max(n, s.length));

for (const side of Object.keys(SIDES)) {
    const erase = procs[SIDES[side].erase];
    const exp = procs[SIDES[side].export];
    const tables = [...scope[side].keys()].sort();
    let ok = 0, kept = 0, gapRows = 0;
    console.log(side.toUpperCase() + ' side: ' + erase.name + ' + ' + exp.name + ', ' + tables.length + ' tables');
    console.log('---------------------------------------------------------------');
    for (const table of tables) {
        const verdicts = [erase, exp].map((proc) => {
            if (references(proc, table)) return { v: 'ok' };
            if (proc.keeps.has(table)) return { v: 'kept', why: proc.keeps.get(table), proc: proc.name };
            return { v: 'MISSING' };
        });
        const isGap = verdicts.some((x) => x.v === 'MISSING');
        const isKept = !isGap && verdicts.some((x) => x.v === 'kept');
        const drift = inTablesDir && !inTablesDir.has(table);
        if (isGap) { gaps++; gapRows++; } else if (isKept) kept++; else ok++;
        if (!verbose && !isGap && !isKept) continue;
        const tag = isGap ? 'GAP ' : isKept ? 'KEEP' : 'ok  ';
        console.log('  ' + tag + '  ' + pad(table, 26)
            + 'erase: ' + pad(verdicts[0].v, 8) + ' export: ' + pad(verdicts[1].v, 8)
            + ' [' + scope[side].get(table).join(', ') + ']');
        for (const x of verdicts) if (x.v === 'kept') console.log('          kept by ' + x.proc + ': ' + x.why);
        if (drift) console.log('          NOT in mysql/tables/ -- a table a migration should have dropped?');
    }
    console.log('---------------------------------------------------------------');
    console.log('  ' + ok + ' handled, ' + kept + ' kept on purpose, ' + gapRows + ' with a gap');
    console.log('');

    // Markers that no longer do anything: the proc names the table anyway, or the
    // table is not in scope on this side (renamed, dropped, or a typo).
    for (const proc of [erase, exp]) {
        for (const table of proc.keeps.keys()) {
            if (!scope[side].has(table)) notes.push(proc.name + ': coverage-keep for ' + table + ', which is not in scope on the ' + side + ' side (dropped, renamed or a typo?)');
            else if (references(proc, table)) notes.push(proc.name + ': coverage-keep for ' + table + ', which the proc names anyway -- the marker can go');
        }
    }
}

if (notes.length) {
    console.log('Notes (not failures):');
    for (const n of notes) console.log('  - ' + n);
    console.log('');
}

process.exit(gaps ? 1 : 0);
NODE

if [ ${status} -eq 1 ]; then
    cat <<'TXT'
At least one table holds a person's data and a proc neither handles it nor says
why it leaves it alone.

Nothing errors when that happens: an erasure simply leaves the rows behind, or an
export silently omits them. For each GAP, either
  * handle the table in the proc and re-import it (bin/saveProceduresInDB.sh,
    API stopped), or
  * if it is kept on purpose, add next to that proc's list of what it keeps:
        -- coverage-keep: <Table> -- <the reason>
    A table NOT in mysql/tables/ is usually one a migration dropped everywhere
    else: drop it from this database instead.
TXT
    exit 1
fi
[ ${status} -eq 0 ] || exit 2

echo "OK: every table in scope is handled or deliberately kept, on both procs."
