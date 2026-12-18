#!/usr/bin/env node
// ---------------------------------------------------------------------------
// One CLAIM CODE for the demo data (task 10) -- called by bin/seedDemo.sh. A claim code is stored only as a keyed
// hash made with the API's key (FIELD_ENCRYPTION_KEY in .env), so plain SQL cannot seed one: this script uses THE
// API'S OWN HELPERS (dist/: `npm run build` first) and prints
//
//   <code as printed: XXXXX-XXXXX> <tab> <its keyed hash>
//
// Nothing is written here; seedDemo.sh puts the hash on one demo member and shows the code once.
// ---------------------------------------------------------------------------
const fs = require('fs');
const path = require('path');

const home = path.resolve(__dirname, '..');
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
    rules = require(path.join(home, code, 'modules/core/members/claimRules'));
} catch (err) {
    if (code === 'src') { console.error(`seedDemoClaimCode: src/ did not load through ts-node: ${err && err.message}`); process.exit(3); }
    console.error('seedDemoClaimCode: the API is not built (dist/ is missing): run `npm run build`, then bin/seedDemo.sh again.');
    process.exit(3);
}
const keys = crypto.loadFieldKeys();
if (!crypto.fieldKeysReady(keys)) {
    console.error('seedDemoClaimCode: no FIELD_ENCRYPTION_KEY in .env (bash bin/ensureSecrets.sh): no demo claim code.');
    process.exit(4);
}
const code = rules.newClaimCode();
console.log(`${rules.formatClaimCode(code)}\t${crypto.hashField(keys, rules.CLAIM_CODE_SCOPE, code)}`);
