#!/bin/bash
# CheckDataRights.sh -- THE TABLE LIST OF DATA RIGHTS (task 26; api/docs/DATA-rights.md) against the schema.
#
# docs/DATA-rights.md has ONE ROW PER TABLE AND VIEW: what it holds about a person, what the person's export gives from it
# (the sets of UserDataExportGet), what an erase (AdminUserErase) does to it and why, and whether the rule is a guess for the
# lawyer. This script fails when
#   * a table or view of mysql/tables/ is NOT ON THE LIST (a new table must be decided there, in the same change), or the list
#     names one that does not exist (dropped, renamed, a typo), or names one twice;
#   * a row is not six cells, or a table holding something about a person (Holds U / P / A / H / T) says nothing for the export or
#     the erase;
#   * an export set the list names (`memberRecords`) is not a set of mysql/proc/Users/UserDataExportGet.sql ('<set>' AS _set);
#   * with --db: a base table or view of the configured database is not on the list (schema drift on that database).
# Read-only. clubExit.spec.ts runs it (without --db).
#
# Usage:  bash bin/CheckDataRights.sh [--db] [--verbose]
# Exit:   0 the list covers the schema | 1 a problem | 2 could not run
cd "$(dirname "$0")/.." || exit 2
command -v node >/dev/null 2>&1 || { echo "ERROR: node not found" >&2; exit 2; }
DB_TABLES=""
if [[ " $* " == *" --db "* ]]; then
    source bin/basicExports.sh >/dev/null 2>&1 || exit 2
    resolveDbCreds >/dev/null 2>&1 || { echo "ERROR: no database credentials" >&2; exit 2; }
    DB_TABLES=$(MYSQL_PWD="${PASSWORD}" mysql -h "${HOSTNAME}" -u "${USER}" "${DATABASE}" -N -B -e \
        "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME" 2>/dev/null) \
        || { echo "ERROR: could not list the database's tables" >&2; exit 2; }
fi
DATA_RIGHTS_DB_TABLES="${DB_TABLES}" node - "$@" <<'JS'
const fs = require('fs');
const path = require('path');
const verbose = process.argv.includes('--verbose');
const problems = [];

// ---- the schema: every CREATE TABLE / CREATE OR REPLACE VIEW of mysql/tables/ --------------------------------------------------
const dir = 'mysql/tables';
const schema = new Map();   // lower-case name -> { name, view }
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
    const sql = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const m of sql.matchAll(/CREATE\s+(?:TABLE\s+IF\s+NOT\s+EXISTS|TABLE|OR\s+REPLACE\s+VIEW|VIEW)\s+`?([A-Za-z0-9_]+)`?/gi)) {
        const view = /VIEW/i.test(m[0]);
        schema.set(m[1].toLowerCase(), { name: m[1], view, file: f });
    }
}

// ---- the list ----------------------------------------------------------------------------------------------------------------------
const doc = fs.readFileSync('docs/DATA-rights.md', 'utf8');
const rows = new Map();
for (const line of doc.split('\n')) {
    const m = /^\|\s*`([A-Za-z0-9_]+)`( \(view\))?\s*\|/.exec(line);
    if (!m) continue;
    const cells = line.replace(/^\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim());
    const name = m[1];
    if (cells.length !== 6) { problems.push(`${name}: the row has ${String(cells.length)} cells, not 6 (Table | Holds | Export | Erase | Why | L)`); continue; }
    if (rows.has(name.toLowerCase())) problems.push(`${name}: listed twice`);
    rows.set(name.toLowerCase(), { name, view: !!m[2], holds: cells[1], exp: cells[2], erase: cells[3], why: cells[4], lawyer: cells[5] });
}

for (const [k, t] of schema) if (!rows.has(k)) problems.push(`${t.name} (${t.file}): NOT ON THE LIST -- decide its export and erase in docs/DATA-rights.md`);
for (const [k, r] of rows) if (!schema.has(k)) problems.push(`${r.name}: on the list, but no table or view of that name in mysql/tables/`);

const dbNames = (process.env.DATA_RIGHTS_DB_TABLES || '').split('\n').map((s) => s.trim()).filter(Boolean);
for (const t of dbNames) if (!rows.has(t.toLowerCase())) problems.push(`${t}: in the database, NOT ON THE LIST (schema drift?)`);

// ---- each row ------------------------------------------------------------------------------------------------------------------
const exportSql = fs.readFileSync('mysql/proc/Users/UserDataExportGet.sql', 'utf8');
const sets = new Set([...exportSql.matchAll(/'([A-Za-z]+)' AS _set/g)].map((m) => m[1]));
let personal = 0, lawyer = 0;
for (const r of rows.values()) {
    const holdsPerson = /\b[UPAHT]\b/.test(r.holds);
    if (!/^(—|[UPAHT]( [UPAHT])*|— \(files\))$/.test(r.holds)) problems.push(`${r.name}: Holds "${r.holds}" -- use U P A H T or —`);
    if (holdsPerson) {
        personal += 1;
        if (!r.exp || r.exp === '—') problems.push(`${r.name}: holds ${r.holds} but says nothing for the export`);
        if (!r.erase || r.erase === '—') problems.push(`${r.name}: holds ${r.holds} but says nothing for the erase`);
    }
    if (r.lawyer === 'L') lawyer += 1; else if (r.lawyer !== '') problems.push(`${r.name}: the last cell is "L" or empty`);
    // every `identifier` in the export cell that is not a table is a set of UserDataExportGet
    for (const m of r.exp.matchAll(/`([A-Za-z]+)(?:\.[A-Za-z]+)?`/g)) {
        const id = m[1];
        if (schema.has(id.toLowerCase())) continue;
        if (!sets.has(id)) problems.push(`${r.name}: the export set \`${id}\` is not a set of UserDataExportGet`);
    }
    if (verbose) console.log(`  ${r.name.padEnd(28)} ${r.holds.padEnd(10)} ${r.lawyer ? 'L ' : '  '} ${r.exp.slice(0, 60)}`);
}

console.log(`CheckDataRights: ${String(rows.size)} rows, ${String(schema.size)} tables and views in mysql/tables/${dbNames.length ? `, ${String(dbNames.length)} in the database` : ''}; `
    + `${String(personal)} hold something about a person, ${String(lawyer)} marked L for the lawyer.`);
if (problems.length) {
    for (const p of problems) console.log(`FAIL  ${p}`);
    process.exit(1);
}
console.log('OK: every table is on the list, every export set exists.');
JS
