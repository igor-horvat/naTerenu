#!/bin/bash
# Checks that every error code the API can actually raise has somewhere to be read:
#
#   raised by   src/**/dto/*.ts        class-validator  message: 'NNNNN' (not in *.spec.ts)
#               src/**/*.ts            new HttpException('NNNNN', ...), any *Exception(.., 'NNNNN'),
#                                      return 'NNNNN' (a refusal helper), errorMessage: 'NNNNN'
#               mysql/proc/**/*.sql    SET mycode = NNNNN, SELECT NNNNN AS exit_code,
#                                      SET _Code = NNNNN (a helper proc's OUT code)
#   read from   src/common/errors/errorCode.service.ts   the API's descMessage
#               ../app/src/assets/i18n/*.json            "errorcode", what the user sees
#
# The two sides drift silently and in both directions (this platform once shipped a
# block of codes to every client locale and to none of the registry, and three DTO blocks
# raised codes with no client string, so the app rendered a bare number).
#
# The client locales are naTerenu's (app/src/assets/i18n: HR.json first), shared by the
# app, the console and the site. Until they exist (task 03) only the registry side is
# checked.
#
# FAILS on a code that can be raised and cannot be read. WARNS on the reverse --
# a registered or translated code that nothing raises -- because this schema is
# still shedding inherited blocks and those are noise, not bugs.
#
# Usage:  bin/CheckErrorCodes.sh            # fail on unreadable codes
#         bin/CheckErrorCodes.sh --dead     # also list the dead ones
#         bin/CheckErrorCodes.sh --texts    # also diff registry text against HR.json

source "$(dirname "${0}")/basicExports.sh"

REGISTRY="${HOMEDIR}src/common/errors/errorCode.service.ts"
I18N_DIR="${HOMEDIR}../app/src/assets/i18n"
MODE="${1}"

if [ ! -f "${REGISTRY}" ]; then
    echo "Registry not found: ${REGISTRY}"
    exit 1
fi
if [ ! -d "${I18N_DIR}" ]; then
    echo "NOTE: no client locales yet (${I18N_DIR}) -- checking the registry side only."
fi

# The DTOs' class-validator messages, and the codes a controller or service throws
# itself: `new HttpException('NNNNN', ...)`, and an exception of its own that takes
# the code as a later argument (`new ReauthRefusedException('missing', '46901')`); a
# refusal helper that RETURNS a code for its route to throw; the throttler's
# `errorMessage: 'NNNNN'`. Only the first used to be read, so a code thrown in code was
# checked by nobody; one without a string reaches the app as a bare number (weAndMe's
# check, tasks 30 and 37; Na Terenu task 31).
# Specs left out (as weAndMe's): their test-only DTOs raise made-up codes (9990x in
# src/_globals/validationPipe.spec.ts, task 30) that no user ever sees.
DTO_CODES=$( { grep -rhoE "message: *'[0-9]{4,6}'" "${HOMEDIR}src" --include='*.ts' --exclude='*.spec.ts';
               grep -rhoE "[A-Za-z]*Exception\([^()]*['\"][0-9]{4,6}['\"]" "${HOMEDIR}src" --include='*.ts' --exclude='*.spec.ts';
               grep -rhoE "return +['\"][0-9]{4,6}['\"]" "${HOMEDIR}src" --include='*.ts' --exclude='*.spec.ts';
               grep -rhoE "errorMessage: *['\"][0-9]{4,6}['\"]" "${HOMEDIR}src" --include='*.ts' --exclude='*.spec.ts'; } \
            | grep -oE "[0-9]{4,6}" | sort -u)
# Two ways a procedure raises a code, and missing the second one hid 4039
# (UserSubscriptionSetAutoRenew) until a live request returned it with an empty
# descMessage:
#   SET mycode = 4039 ...
#   SELECT 4039 AS exit_code;
# and a third (weAndMe's task 37): a helper proc that answers through an OUT parameter,
# which its callers turn into their exit code:
#   SET _Code = 117895;
PROC_CODES=$( { grep -rhoE "mycode *= *[0-9]{4,6}" "${HOMEDIR}mysql/proc";
                grep -rhoiE "SELECT +[0-9]{4,6} +AS +exit_code" "${HOMEDIR}mysql/proc";
                grep -rhoE "SET +_Code *= *[0-9]{4,6}" "${HOMEDIR}mysql/proc"; } \
            | grep -oE "[0-9]{4,6}" | sort -u)

node - "${REGISTRY}" "${I18N_DIR}" "${MODE}" \
     3<<<"${DTO_CODES}" 4<<<"${PROC_CODES}" <<'NODE'
const fs   = require('fs');
const path = require('path');

const [registryPath, i18nDir, mode] = process.argv.slice(2);
const readFd = (fd) => new Set(
    fs.readFileSync(fd, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean)
);

// The registry is a template literal of `CODE=text` lines, with // comments.
const registry = new Map();
for (const line of fs.readFileSync(registryPath, 'utf8').split('\n')) {
    const m = line.match(/^\s*([0-9]{4,6})=(.*)$/);
    if (m) { registry.set(m[1], m[2].trim()); }
}

const dtoCodes  = readFd(3);
const procCodes = readFd(4);
const raised    = new Set([...dtoCodes, ...procCodes]);

const localeFiles = fs.existsSync(i18nDir)
    ? fs.readdirSync(i18nDir).filter((f) => f.endsWith('.json')).sort()
    : [];
const locales = new Map();
for (const f of localeFiles) {
    const json = JSON.parse(fs.readFileSync(path.join(i18nDir, f), 'utf8'));
    // _comment_* section markers live alongside the codes; they are not codes.
    const codes = Object.keys(json.errorcode || {}).filter((k) => /^[0-9]{4,6}$/.test(k));
    locales.set(f, new Map(codes.map((k) => [k, json.errorcode[k]])));
}

const bySize = (a, b) => Number(a) - Number(b);
let failures = 0;

const fail = (label, list) => {
    if (list.length === 0) { return; }
    failures += list.length;
    console.log(`\nFAIL  ${label} (${list.length}):`);
    console.log('      ' + list.sort(bySize).join(', '));
};
const warn = (label, list) => {
    if (list.length === 0) { return; }
    console.log(`\nWARN  ${label} (${list.length}):`);
    console.log('      ' + list.sort(bySize).join(', '));
};

console.log(`Raised:    ${raised.size} codes (${dtoCodes.size} in DTOs and code, ${procCodes.size} in procedures)`);
console.log(`Registry:  ${registry.size} codes`);
console.log(`Locales:   ${localeFiles.length} files (${localeFiles.join(' ')})`);

// 1. Raised, but the registry has never heard of it -> descMessage comes back empty.
fail('RAISED, NOT IN THE REGISTRY',
    [...raised].filter((c) => !registry.has(c)));

// 2. Raised, but a locale has no string -> the app renders the number to the user.
for (const [f, codes] of locales) {
    fail(`RAISED, MISSING FROM ${f}`,
        [...raised].filter((c) => !codes.has(c)));
}

// 3. Nothing raises it. Inherited blocks, mostly -- noise, not a bug.
if (mode === '--dead') {
    warn('IN THE REGISTRY, RAISED BY NOTHING',
        [...registry.keys()].filter((c) => !raised.has(c)));
    if (locales.size > 0) {
        const [firstFile, firstCodes] = [...locales][0];
        warn(`IN ${firstFile}, RAISED BY NOTHING`,
            [...firstCodes.keys()].filter((c) => !raised.has(c)));
    }
} else {
    const deadReg = [...registry.keys()].filter((c) => !raised.has(c)).length;
    const deadLoc = locales.size > 0 ? [...[...locales][0][1].keys()].filter((c) => !raised.has(c)).length : 0;
    console.log(`\n(${deadReg} registry and ${deadLoc} locale codes are raised by nothing -- bin/CheckErrorCodes.sh --dead lists them.)`);
}

// 4. Same code, different sentence. Only meaningful against the Croatian source.
if (mode === '--texts' && locales.has('HR.json')) {
    const hr = locales.get('HR.json');
    warn('TEXT DIFFERS BETWEEN THE REGISTRY AND HR.json',
        [...registry.entries()].filter(([c, t]) => hr.has(c) && hr.get(c) !== t).map(([c]) => c));
}

if (failures === 0) {
    console.log(`\nOK - every code the API can raise is in the registry${localeFiles.length ? ` and in all ${localeFiles.length} locales` : ' (no client locales yet)'}.`);
} else {
    console.log(`\n${failures} problem(s).`);
}
process.exit(failures === 0 ? 0 : 1);
NODE
