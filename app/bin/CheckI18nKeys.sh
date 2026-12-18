#!/bin/bash
# Checks that every language JSON in a locale directory has the same set of keys.
# Counts leaf keys recursively (so nested objects are walked; an array counts as
# one leaf, so a list may legitimately have a different number of bullets per
# language). Reports missing / extra keys per language against a reference file.
#
# Na Terenu's locale sets, all in hr and en (PLAN §5.1; none is a subset of another):
#   src/assets/i18n/          the shared strings: the library's auth / errors and the
#                             `errorcode` block every client reads (the API's
#                             bin/CheckErrorCodes.sh checks it against the registry)
#   src/assets/i18n/help/     the 'help' i18next namespace (the app's How to)
#   src/assets/i18n/srv/      the 'srv' namespace: the console's own screens, kept out
#                             of the phone app's bundle
#   src/assets/i18n/app/, staff/  the app's own namespaces (app/ since task 05; checked if present)
#   src/naTerenuWeb/src/locales/  the site's own copy (task 04; + the shared errorcode at runtime)
#
# Usage:  bin/CheckI18nKeys.sh              # shared locales, against EN.json
#         bin/CheckI18nKeys.sh HR.json      # shared, against another reference
#         bin/CheckI18nKeys.sh --help       # the help namespace
#         bin/CheckI18nKeys.sh --app        # the app's own namespace
#         bin/CheckI18nKeys.sh --staff      # the app's second namespace
#         bin/CheckI18nKeys.sh --srv        # the console's namespace
#         bin/CheckI18nKeys.sh --web        # naTerenuWeb's locales, against en.json
#         bin/CheckI18nKeys.sh --code       # the CODE against the locales: every key the
#                                           # app + library, the console and the site ask
#                                           # for exists -- see bin/CheckI18nCodeKeys.sh
#         bin/CheckI18nKeys.sh --all        # every set, then --code; non-zero if any fails
#
# The comparison below cannot see a key that is in NO file -- a key only in the code
# (raw on screen) or only as an English defaultValue passes it. That is what --code is for.

source "$(dirname "${0}")/basicExports.sh"

# The code scan is its own script (it parses the source with the TypeScript compiler);
# --code passes any further options through, e.g. --code --no-dynamic.
if [ "${1}" = "--code" ]; then
    shift
    exec bash "$(dirname "${0}")/CheckI18nCodeKeys.sh" "$@"
fi

# --all runs each set through this same script so there is exactly one implementation
# of the comparison, and fails if any set fails rather than reporting only the last.
if [ "${1}" = "--all" ]; then
    rc=0
    echo "################ shared (src/assets/i18n) ################"
    bash "${0}" || rc=1
    echo
    echo "################ help namespace (src/assets/i18n/help) ################"
    bash "${0}" --help || rc=1
    echo
    if [ -d "${HOMEDIR}/src/assets/i18n/app" ]; then
        echo "################ app namespace (src/assets/i18n/app) ################"
        bash "${0}" --app || rc=1
        echo
    fi
    if [ -d "${HOMEDIR}/src/assets/i18n/staff" ]; then
        echo "################ staff namespace (src/assets/i18n/staff) ################"
        bash "${0}" --staff || rc=1
        echo
    fi
    echo "################ srv namespace (src/assets/i18n/srv) ################"
    bash "${0}" --srv || rc=1
    echo
    if [ -d "${HOMEDIR}/src/naTerenuWeb/src/locales" ]; then
        echo "################ naTerenuWeb ################"
        bash "${0}" --web || rc=1
        echo
    fi
    echo "################ code -> locales (app + library, console, site) ################"
    bash "${0}" --code --no-dynamic || rc=1
    exit ${rc}
fi

if [ "${1}" = "--help" ]; then
    shift
    I18N_DIR="${HOMEDIR}/src/assets/i18n/help"
    REFERENCE="${1:-EN.json}"
elif [ "${1}" = "--app" ]; then
    shift
    I18N_DIR="${HOMEDIR}/src/assets/i18n/app"
    REFERENCE="${1:-EN.json}"
elif [ "${1}" = "--staff" ]; then
    shift
    I18N_DIR="${HOMEDIR}/src/assets/i18n/staff"
    REFERENCE="${1:-EN.json}"
elif [ "${1}" = "--srv" ]; then
    shift
    I18N_DIR="${HOMEDIR}/src/assets/i18n/srv"
    REFERENCE="${1:-EN.json}"
elif [ "${1}" = "--web" ]; then
    shift
    I18N_DIR="${HOMEDIR}/src/naTerenuWeb/src/locales"
    REFERENCE="${1:-en.json}"
else
    I18N_DIR="${HOMEDIR}/src/assets/i18n"
    REFERENCE="${1:-EN.json}"
fi

if [ ! -d "${I18N_DIR}" ]; then
    echo "i18n directory not found: ${I18N_DIR}"
    exit 1
fi

if [ ! -f "${I18N_DIR}/${REFERENCE}" ]; then
    echo "Reference file not found: ${I18N_DIR}/${REFERENCE}"
    exit 1
fi

node - "${I18N_DIR}" "${REFERENCE}" <<'NODE'
const fs   = require('fs');
const path = require('path');

const [dir, reference] = process.argv.slice(2);

const collectLeafKeys = (obj, prefix = '', out = []) => {
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        for (const k of Object.keys(obj)) {
            collectLeafKeys(obj[k], prefix ? `${prefix}.${k}` : k, out);
        }
    } else {
        out.push(prefix);
    }
    return out;
};

const files = fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort();

const data = {};
for (const f of files) {
    try {
        const raw = fs.readFileSync(path.join(dir, f), 'utf8');
        const json = JSON.parse(raw);
        data[f] = collectLeafKeys(json);
    } catch (err) {
        console.error(`FAILED to parse ${f}: ${err.message}`);
        process.exit(2);
    }
}

const pad = s => s.padEnd(12);
console.log('Key counts per language file:');
console.log('-----------------------------------');
const counts = new Set();
for (const f of files) {
    console.log(`  ${pad(f)} ${data[f].length}`);
    counts.add(data[f].length);
}
console.log('-----------------------------------');

if (counts.size === 1) {
    console.log(`OK: all ${files.length} files have ${[...counts][0]} keys.`);
} else {
    console.log(`MISMATCH: counts differ (${[...counts].sort((a, b) => a - b).join(', ')}).`);
}

if (!data[reference]) {
    console.error(`Reference ${reference} not loaded.`);
    process.exit(2);
}

const refSet = new Set(data[reference]);
let hasDiff = false;

console.log('');
console.log(`Diff against reference (${reference}):`);
console.log('-----------------------------------');
for (const f of files) {
    if (f === reference) continue;
    const otherSet = new Set(data[f]);
    const missing = data[reference].filter(k => !otherSet.has(k));
    const extra   = data[f].filter(k => !refSet.has(k));
    if (missing.length === 0 && extra.length === 0) {
        console.log(`  ${pad(f)} OK`);
    } else {
        hasDiff = true;
        console.log(`  ${pad(f)} missing=${missing.length} extra=${extra.length}`);
        for (const k of missing) console.log(`     - missing: ${k}`);
        for (const k of extra)   console.log(`     + extra:   ${k}`);
    }
}
console.log('-----------------------------------');

process.exit(counts.size === 1 && !hasDiff ? 0 : 1);
NODE
