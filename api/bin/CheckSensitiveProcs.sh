#!/bin/bash
# ---------------------------------------------------------------------------
# THE SENSITIVE-DATA CHECK (PLAN §5.8; task 20, extended by task 21): fails when a stored procedure TOUCHES health or
# criminal-record data and does NOT write the sensitive-data log in the same call.
#
#   "Every proc that returns or changes a MedicalChecks or BackgroundChecks row for someone other than the caller and
#    the caller's own children writes the row in the same call, so no route can read without a trace."
#
# WHAT "TOUCHES" MEANS. The proc's SQL -- with comments removed and string literals blanked -- names `MedicalChecks` or
# `BackgroundChecks` or `ChildWorkBans` (task 21), or `Obligations` (task 25: its medical / criminal-record lines name a
# member's certificate or a person's check -- the list logs the look, the fill and the counts say why not), or CALLs a proc marked as a SENSITIVE SOURCE (one that fills a temporary
# table from those tables for its caller to return: MedicalStatusFill, MemberMedicalSets, BackgroundStatusFill,
# BackgroundPersonSets), transitively.
#
# A TOUCHING PROC PASSES WHEN ONE OF:
#   log      it CALLs SensitiveAccessLogAdd (the one writer of the log)
#   source   it carries, in a comment:   -- sensitive-source: <what it fills / selects, and that every caller logs>
#   exempt   it carries, in a comment:   -- sensitive-exempt: <why no log is due: own records only, counts only, ...>
#            The reason is mandatory (10 characters at least); a marker without one does not count.
# Everything else is a FAIL.
#
# AND, WHATEVER THE MARKERS SAY:
#   * our admin's procs (Admin*) and the accountant's / the books' procs (*Accountant*, *Books*, *Treasury*) never touch
#     the sensitive tables (PLAN §5.8: "our admin's support view and every export for the accountant leave these tables
#     out") -- except AdminUserErase, which only clears the erased account's ids (exempt, with its reason);
#   * the log is APPEND-ONLY: only SensitiveAccessLogAdd inserts into SensitiveAccessLog / SensitiveAccessSubjects, and
#     nothing updates or deletes them except AdminUserErase (the anonymised row);
#   * MedicalChecks has NO free-text column: no TEXT / BLOB / JSON, and no VARCHAR but the two names of who entered and
#     who confirmed (PLAN §4.11 "no diagnosis, no restriction text, no scan"; tables/285_MedicalChecks.sql);
#   * BackgroundChecks and ChildWorkBans neither (PLAN §4.13 "no document, no content", "never the offence"): no TEXT /
#     BLOB / JSON / BINARY, and no VARCHAR but the names of the person and of who entered / changed / recorded / lifted it
#     (tables/293_BackgroundChecks.sql, 294_ChildWorkBans.sql).
#
# WHAT IT CANNOT TELL YOU: that the proc logs on every PATH (a LEAVE before the CALL), or logs the right members. It
# catches the forgotten call -- the failure the rule is about. medical.spec.ts and bin/e2eTask20.sh check the rest.
#
# Usage:  bash bin/CheckSensitiveProcs.sh [--verbose] [--procs <dir>] [--tables <dir>]
#         (jest runs it too: medical.spec.ts)
# Read-only: it reads the .sql files only (no database).
# ---------------------------------------------------------------------------
cd "$(dirname "$0")/.." || exit 1
command -v node >/dev/null 2>&1 || { echo "ERROR: node not found" >&2; exit 2; }
node - "$@" <<'JS'
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? args[i + 1] : dflt; };
const VERBOSE = args.includes('--verbose');
const PROCS = opt('--procs', 'mysql/proc');
const TABLES = opt('--tables', 'mysql/tables');

const SENSITIVE_TABLES = ['MedicalChecks', 'BackgroundChecks', 'ChildWorkBans', 'Obligations'];
const LOG_TABLES = ['SensitiveAccessLog', 'SensitiveAccessSubjects'];
const LOG_WRITER = 'SensitiveAccessLogAdd';
const ERASE = 'AdminUserErase';
const FORBIDDEN = [/^Admin/, /Accountant/, /Books/, /Treasury/];
// the only text columns each sensitive table may have: the names of people (never a diagnosis, a document, an offence)
const TEXT_ALLOWED = {
    MedicalChecks: ['EnteredByName', 'ConfirmedByName'],
    BackgroundChecks: ['PersonName', 'EnteredByName', 'ChangedByName'],
    ChildWorkBans: ['PersonName', 'CreatedByName', 'LiftedByName'],
};

/** The SQL without comments, with string literals blanked; `identifiers` keep their text. */
function code(sql) {
    let out = '';
    let i = 0;
    while (i < sql.length) {
        const c = sql[i], n = sql[i + 1];
        if (c === '-' && n === '-' && (sql[i + 2] === ' ' || sql[i + 2] === '\t' || sql[i + 2] === '\n' || sql[i + 2] === '\r' || sql[i + 2] === undefined)) {
            while (i < sql.length && sql[i] !== '\n') i++;
            continue;
        }
        if (c === '#') { while (i < sql.length && sql[i] !== '\n') i++; continue; }
        if (c === '/' && n === '*') { i += 2; while (i < sql.length && !(sql[i] === '*' && sql[i + 1] === '/')) i++; i += 2; continue; }
        if (c === "'" || c === '"') {
            const q = c; i++;
            while (i < sql.length) {
                if (sql[i] === '\\') { i += 2; continue; }
                if (sql[i] === q && sql[i + 1] === q) { i += 2; continue; }
                if (sql[i] === q) { i++; break; }
                i++;
            }
            out += "''";
            continue;
        }
        out += c; i++;
    }
    return out;
}
const marker = (sql, kind) => {
    const m = sql.match(new RegExp(`--\\s*sensitive-${kind}:\\s*(.*)$`, 'm'));
    return m ? m[1].trim() : null;
};
const names = (re, s) => { const out = new Set(); let m; while ((m = re.exec(s)) !== null) out.add(m[1]); return out; };
const word = (t) => new RegExp('`?\\b' + t + '\\b`?');

// ---- read every proc
const files = [];
const walk = (d) => { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) walk(p); else if (p.endsWith('.sql')) files.push(p); } };
if (!fs.existsSync(PROCS)) { console.error(`ERROR: no procedures at ${PROCS}`); process.exit(2); }
walk(PROCS);
const procs = new Map();
for (const f of files) {
    const raw = fs.readFileSync(f, 'utf8');
    const m = raw.match(/CREATE\s+PROCEDURE\s+`?(\w+)`?/i);
    if (!m) continue;
    const c = code(raw);
    procs.set(m[1], {
        name: m[1], file: path.relative(process.cwd(), f), raw, code: c,
        direct: SENSITIVE_TABLES.some((t) => word(t).test(c)),
        calls: names(/\bCALL\s+`?(\w+)`?/gi, c),
        source: marker(raw, 'source'), exempt: marker(raw, 'exempt'),
    });
}
const reasonOk = (r) => typeof r === 'string' && r.length >= 10;

// ---- touching, transitively through the sources
const touching = new Set([...procs.values()].filter((p) => p.direct).map((p) => p.name));
for (let changed = true; changed;) {
    changed = false;
    for (const p of procs.values()) {
        if (touching.has(p.name)) continue;
        for (const q of p.calls) {
            const qp = procs.get(q);
            if (qp && touching.has(q) && qp.source !== null) { touching.add(p.name); changed = true; break; }
        }
    }
}

const fails = [];
const rows = [];
for (const name of [...touching].sort()) {
    const p = procs.get(name);
    let verdict;
    if (p.calls.has(LOG_WRITER)) verdict = 'log';
    else if (p.source !== null) verdict = reasonOk(p.source) ? 'source' : 'FAIL (a sensitive-source marker without its reason)';
    else if (p.exempt !== null) verdict = reasonOk(p.exempt) ? 'exempt' : 'FAIL (a sensitive-exempt marker without its reason)';
    else verdict = 'FAIL (touches sensitive data and does not call SensitiveAccessLogAdd)';
    if (FORBIDDEN.some((re) => re.test(name)) && name !== ERASE) verdict = 'FAIL (our admin\'s / the accountant\'s procs never touch health or criminal-record data)';
    if (name === ERASE && !reasonOk(p.exempt)) verdict = 'FAIL (AdminUserErase must say why it may touch them: -- sensitive-exempt: <reason>)';
    if (p.source !== null && p.exempt !== null) verdict = 'FAIL (a proc is a source or exempt, not both)';
    rows.push([name, verdict, p.file]);
    if (verdict.startsWith('FAIL')) fails.push(`${name}: ${verdict}  (${p.file})`);
}

// ---- the log is append-only
for (const p of procs.values()) {
    for (const t of LOG_TABLES) {
        if (new RegExp(`\\bINSERT\\s+(IGNORE\\s+)?INTO\\s+\`?${t}\`?`, 'i').test(p.code) && p.name !== LOG_WRITER) {
            fails.push(`${p.name}: writes ${t} -- only ${LOG_WRITER} inserts into the log  (${p.file})`);
        }
        const upd = new RegExp(`\\bUPDATE\\s+\`?${t}\`?`, 'i').test(p.code);
        const del = new RegExp(`\\bDELETE\\s+(\\w+\\s+)?FROM\\s+\`?${t}\`?`, 'i').test(p.code) || new RegExp(`\\bDELETE\\s+\\w+\\s+FROM[^;]*\\b${t}\\b`, 'i').test(p.code);
        if (del) fails.push(`${p.name}: deletes from ${t} -- the log is append-only  (${p.file})`);
        if (upd && p.name !== ERASE) fails.push(`${p.name}: updates ${t} -- the log is append-only (only ${ERASE} anonymises the actor)  (${p.file})`);
    }
}
const erase = procs.get(ERASE);
if (erase) {
    const m = erase.code.match(/UPDATE\s+`?SensitiveAccessLog`?\s+SET\s+([^;]*?)\s+WHERE/i);
    if (m && !/^`?ByUserID`?\s*=\s*NULL\s*,\s*`?ByName`?\s*=\s*''$/i.test(m[1].trim())) {
        fails.push(`${ERASE}: may only anonymise the log's actor (SET ByUserID = NULL, ByName = '')`);
    }
}
if (!procs.has(LOG_WRITER)) fails.push(`${LOG_WRITER} is missing (mysql/proc/Medical/)`);

// ---- MedicalChecks, BackgroundChecks, ChildWorkBans have no free-text column
for (const [table, allowed] of Object.entries(TEXT_ALLOWED)) {
    const tableFile = fs.existsSync(TABLES) ? fs.readdirSync(TABLES).find((n) => new RegExp(`_${table}\\.sql$`).test(n)) : undefined;
    if (!tableFile) {
        fails.push(`no ${table} table file in ${TABLES}`);
        continue;
    }
    const ddl = code(fs.readFileSync(path.join(TABLES, tableFile), 'utf8'));
    for (const line of ddl.split('\n')) {
        const m = line.match(/^\s*`(\w+)`\s+(\w+)/);
        if (!m) continue;
        const [, col, type] = m;
        if (/^(tiny|medium|long)?(text|blob)$|^json$|^(var)?binary$/i.test(type)) fails.push(`${table}.${col} is ${type}: no free text, no file, no scan (PLAN §4.11, §4.13)`);
        if (/^(var)?char$/i.test(type) && !allowed.includes(col) && !/^`\w+`\s+char\(36\)/i.test(line.trim())) {
            fails.push(`${table}.${col} is ${type}: only ${allowed.join(' / ')} may hold text (no diagnosis, no document, no offence)`);
        }
    }
}

// ---- report
if (VERBOSE || fails.length) {
    console.log('proc'.padEnd(34) + 'verdict'.padEnd(12) + 'file');
    for (const [n, v, f] of rows) console.log(n.padEnd(34) + (v.startsWith('FAIL') ? 'FAIL' : v).padEnd(12) + f);
    console.log('');
}
if (fails.length) {
    console.log(`CheckSensitiveProcs: ${fails.length} problem(s):`);
    for (const f of fails) console.log('  - ' + f);
    process.exit(1);
}
const count = (v) => rows.filter((r) => r[1] === v).length;
console.log(`CheckSensitiveProcs: OK -- ${rows.length} proc(s) touch health / criminal-record data: ${count('log')} write the log, ${count('source')} sensitive source(s), ${count('exempt')} exempt with a reason.`);
JS
