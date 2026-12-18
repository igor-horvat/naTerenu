#!/usr/bin/env node
// ---------------------------------------------------------------------------
// The OIBs of the demo members (task 08), as SQL on stdout -- called by bin/seedDemo.sh, which pipes
// it into the LOCAL database. A member's OIB is stored only ENCRYPTED, with the API's key
// (FIELD_ENCRYPTION_KEY in .env) and a keyed hash beside it (PLAN §5.7), so plain SQL cannot seed
// one: this script uses THE API'S OWN HELPER (dist/common/crypto/fieldCrypto.js -- `npm run build`
// first) and writes only ciphertext and hashes.
//
//   node bin/seedDemoOibs.js <ClubID>      # prints UPDATE statements; nothing is written here
//
// The numbers are MADE UP (a fixed digit pattern per member number, with a valid check digit:
// ISO 7064, MOD 11,10). Twelve of the 39 demo members get none, on purpose: the list then shows
// "12 članova bez OIB-a". A row that already has an OIB is left alone.
// ---------------------------------------------------------------------------
const fs = require('fs');
const path = require('path');

const home = path.resolve(__dirname, '..');
const clubID = Number(process.argv[2]);
if (!Number.isInteger(clubID) || clubID < 1) {
    console.error('usage: node bin/seedDemoOibs.js <ClubID>');
    process.exit(2);
}
// The key: the environment first, then api/.env (only the three field-encryption keys are read).
const envFile = path.join(home, '.env');
if (fs.existsSync(envFile)) {
    for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
        const m = /^\s*(FIELD_ENCRYPTION_KEY|FIELD_ENCRYPTION_KEY_ID|FIELD_ENCRYPTION_KEYS_OLD|FIELD_HASH_KEY)=(.*)$/.exec(line);
        if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    }
}
// The helpers from dist/ (`npm run build` first), or with SEED_FROM_SRC=1 from src/ through ts-node (task 33: the throwaway
// MySQL of `pnpm test` seeds the demo with no build, from the code the specs run).
const code = process.env.SEED_FROM_SRC === '1' ? (require('ts-node').register({ transpileOnly: true }), 'src') : 'dist';
let crypto; let rules;
try {
    crypto = require(path.join(home, code, 'common/crypto/fieldCrypto'));
    rules = require(path.join(home, code, 'modules/core/members/memberRules'));
} catch (err) {
    if (code === 'src') { console.error(`seedDemoOibs: src/ did not load through ts-node: ${err && err.message}`); process.exit(3); }
    console.error('seedDemoOibs: the API is not built (dist/ is missing): run `npm run build`, then bin/seedDemo.sh again.');
    process.exit(3);
}
const keys = crypto.loadFieldKeys();
if (!crypto.fieldKeysReady(keys)) {
    console.error('seedDemoOibs: no FIELD_ENCRYPTION_KEY in .env (bash bin/ensureSecrets.sh): the demo members get no OIB.');
    process.exit(4);
}
const checkDigit = (ten) => {
    let p = 10;
    for (const c of ten) { let s = (Number(c) + p) % 10; if (s === 0) s = 10; p = (2 * s) % 11; }
    return String((11 - p) % 10);
};
const WITHOUT = new Set([10, 11, 12, 15, 18, 21, 24, 27, 30, 33, 36, 39]);
const scope = rules.memberOibScope(clubID);
const out = [];
for (let no = 1; no <= 39; no++) {
    if (WITHOUT.has(no)) continue;
    const ten = `90${String(no).padStart(2, '0')}${String(no * 7919 % 1000000).padStart(6, '0')}`;
    const oib = ten + checkDigit(ten);
    out.push(`UPDATE \`ClubMembers\` SET \`OibEnc\` = '${crypto.encryptField(keys, scope, oib)}', \`OibHash\` = '${crypto.oibHash(keys, scope, oib)}' `
        + `WHERE \`ClubID\` = ${String(clubID)} AND \`MemberNo\` = ${String(no)} AND \`OibHash\` IS NULL;`);
}
console.log(out.join('\n'));
