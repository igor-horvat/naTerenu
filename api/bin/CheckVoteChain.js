#!/usr/bin/env node
// ---------------------------------------------------------------------------
// THE CHECK OF A VOTE'S HASH CHAIN (task 81; PLAN §4.26 step 4), straight on the database: every event of the vote from its
// first to its last (VoteChain: each carries the fingerprint of the one before), and the tables against it -- the content locked
// at the opening, every cast, a public vote's ballots, the secret box, the close's counts and hashes, the register's entry. A
// changed, removed or added row is a finding. The rules are the API's own (dist/modules/core/votes/voteChain.js: `npm run build`
// first; CHECK_FROM_SRC=1 reads src/ through ts-node, as the specs do).
//
//   node bin/CheckVoteChain.js <VoteID> [--expect <hash>]... [--json]     # one vote; --expect = a hash a member kept
//   node bin/CheckVoteChain.js --all [--json]                             # every vote with a chain
//
// Exit 0 = no finding, 1 = findings, 2 = usage, connection or build. READS ONLY (CALL VoteAuditSets). It prints ids, kinds,
// counts and hashes -- never a choice of a secret vote (the box's rows are not printed) nor a name.
// Task 82: a session (its agenda, attendance, proxies, the rounds it opened, the end's hashes of their closes, the minutes) and
// each of its rounds (who could vote, paper ballots, a secret round's paper totals) are checked the same way: --all takes them all.
// The database: the exported DB_* first (bin/rehearsal.sh, bin/withScratchDb.sh; DB_SOCKET a socket instead of DB_HOST / DB_PORT:
// votes2.db.spec.ts), else api/.env's (on the box: the home's .env, above running/).
// ---------------------------------------------------------------------------
const fs = require('fs');
const path = require('path');

const HOME = path.resolve(__dirname, '..');
// api/.env locally; on the box the home's .env, one level above running/ (`node running/bin/CheckVoteChain.js --all`)
const envFile = [path.join(HOME, '.env'), path.join(HOME, '..', '.env')].find((f) => fs.existsSync(f));
if (envFile) {
    for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
        const m = /^\s*(DB_HOST|DB_PORT|DB_USER|DB_PASSWORD|DB_NAME)=(.*)$/.exec(line);
        if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    }
}

const args = process.argv.slice(2);
const json = args.includes('--json');
const all = args.includes('--all');
const expect = [];
let voteID = 0;
for (let i = 0; i < args.length; i++) {
    if (args[i] === '--expect') { expect.push(String(args[++i] ?? '')); continue; }
    if (/^\d+$/.test(args[i])) voteID = Number(args[i]);
}
if (!all && !voteID) {
    console.error('usage: node bin/CheckVoteChain.js <VoteID> [--expect <hash>]... [--json] | --all [--json]');
    process.exit(2);
}

const code = process.env.CHECK_FROM_SRC === '1' ? (require('ts-node').register({ transpileOnly: true }), 'src') : 'dist';
let chainRules;
try {
    chainRules = require(path.join(HOME, code, 'modules/core/votes/voteChain'));
} catch (err) {
    console.error(`CheckVoteChain: ${code}/ did not load (npm run build first): ${err && err.message}`);
    process.exit(2);
}
const mysql = require(path.join(HOME, 'node_modules/mysql2/promise'));

// the sets as verifyChain reads them (voteChain.ts auditSetsOf: task 82's round and session sets too)
const setsOf = (results) => chainRules.auditSetsOf(results);

async function main() {
    let db;
    try {
        const where = process.env.DB_SOCKET ? { socketPath: process.env.DB_SOCKET }
            : { host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306) };
        db = await mysql.createConnection({
            ...where, user: process.env.DB_USER, password: process.env.DB_PASSWORD,
            database: process.env.DB_NAME, dateStrings: true, charset: 'utf8mb4', multipleStatements: false,
        });
    } catch (err) {
        console.error(`CheckVoteChain: no connection to the database: ${err && err.code}`);
        process.exit(2);
    }
    const ids = all
        ? (await db.query('SELECT DISTINCT VoteID FROM VoteChain ORDER BY VoteID'))[0].map((r) => Number(r.VoteID))
        : [voteID];
    const report = [];
    let bad = 0;
    for (const id of ids) {
        const [results] = await db.query('CALL VoteAuditSets(?)', [id]);
        const sets = setsOf(results);
        if (!sets.vote) { report.push({ VoteID: id, Ok: 0, Findings: [{ Seq: 0, Code: 'missing', Detail: 'no such vote' }] }); bad++; continue; }
        const findings = chainRules.verifyChain(sets, { expect });
        const r = chainRules.chainReport(sets, findings, 'en');
        report.push({ VoteID: id, Ok: r.Ok, Events: r.Events, LastHash: r.LastHash, ContentHash: r.ContentHash, Findings: r.Findings.map(({ Seq, Code, Detail }) => ({ Seq, Code, Detail })) });
        if (!r.Ok) bad++;
    }
    await db.end();
    if (json) {
        process.stdout.write(`${JSON.stringify({ Votes: report.length, Bad: bad, Report: report })}\n`);
    } else {
        for (const r of report) {
            console.log(`vote #${r.VoteID}: ${r.Ok ? 'OK' : 'FINDINGS'}${r.Events !== undefined ? ` -- ${r.Events} event(s), last ${String(r.LastHash).slice(0, 16)}…` : ''}`);
            for (const f of r.Findings) console.log(`   seq ${f.Seq}: ${f.Code} -- ${f.Detail}`);
        }
        console.log(`${report.length} vote(s) checked, ${bad} with findings`);
    }
    process.exit(bad > 0 ? 1 : 0);
}

main().catch((err) => {
    console.error(`CheckVoteChain: ${err && (err.code || err.message)}`);
    process.exit(2);
});
