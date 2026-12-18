#!/bin/bash
# Checks the CODE against the locale files: every i18n key the code asks for must
# exist in EVERY language file of the set it resolves against.
#
# CheckI18nKeys.sh only compares the locale files with each other, so a key that is
# in no locale at all -- or only in the code as an English `defaultValue` -- passes
# it. On screen the first shows the raw key ("auth.alreadyHaveToken") and the second
# shows English to every language. Both break the rule that no key ever appears raw
# and no language silently falls back to English; this script fails on both.
#
# What it reads. The source is parsed with the TypeScript compiler (from
# src/naTerenuApp/node_modules), not grepped, so multi-line calls are seen whole and
# keys mentioned in comments are not. Four things are collected:
#   1. translate calls: t('k'), t("k"), t(`k`), tx('k') and any other name bound by
#      `const { t: name } = useTranslation()`, i18n.t('k'), i18next.t('k'). Both arms
#      of t(cond ? 'a' : 'b') count. The namespace comes from { ns: 'help' }, a
#      'help:k' prefix, or the useTranslation('help') that bound the function --
#      'help' resolves against src/assets/i18n/help/, 'exercises' against
#      src/assets/i18n/exercises/, everything else against the default set.
#   2. key-shaped string literals ANYWHERE else (/^[a-z][A-Za-z0-9]*\.[A-Za-z0-9_.]+$/):
#      lookup maps whose VALUES are keys (HISTORY_EVENT_LABELS), guardWrite('k'),
#      useSiteMeta('k', 'k'). Only reported when the first segment is a section that
#      exists in the set (`company.`, `web.` ...) or when some language has the key
#      and another does not -- otherwise 'logo.png' and 'com.naterenu.app' would
#      be noise. A key under a section that does not exist yet is therefore only
#      caught when it goes through t() directly. ALLOW below silences the rest.
#   3. props that the component turns into a key: <HelpHint hintKey="x"> reads
#      help `hint.x`, <HelpLink articleId="x"> reads help `articles.x.title`.
#   4. dynamic call sites -- t(`a.${b}`), t(variable) -- which it cannot resolve. They
#      are LISTED with file:line for a human and never fail the run. errorcode.* keys
#      built from a server code are dynamic by design, and so are the exercise texts
#      (t(`${x.key}.name`, { ns: 'exercises' })) -- CheckI18nKeys.sh --exercises checks
#      those against utils/exerciseCatalogue.ts.
#
# Code sets, each against its own locales:
#   app   src/naTerenuApp + src/library      -> 'app' + the shared set (src/assets/i18n/app/ over
#                                              src/assets/i18n/, hr en), 'staff' ->
#                                              src/assets/i18n/staff/ (hr en), 'help' ->
#                                              src/assets/i18n/help/ (hr en)
#   srv   src/naTerenuSrv/src                -> the shared set + 'srv' (src/assets/i18n/srv/, hr en)
#   web   src/naTerenuWeb/src                -> src/naTerenuWeb/src/locales/*.json, plus
#                                              the shared `errorcode` section (merged
#                                              at runtime by ensureErrorCodes()),
#                                              help namespace -> src/assets/i18n/help/
# Ported from the sibling project's bin/CheckI18nCodeKeys.sh on 2026-10-28.
#
# Plurals: t('k', { count }) is satisfied by a plain `k`, or by EVERY plural form the
# language uses for counts 0..1000 (Intl.PluralRules: HR needs k_one/k_few/k_other,
# PO k_one/k_few/k_many/k_other). For 3 in Croatian i18next asks for k_few, then a
# plain k, and finding neither takes the ENGLISH k_other -- so a language with only
# k_one/k_other is reported. Without `count`, only a plain `k` counts: t('k') never
# reads k_one.
# PO is checked with Polish (pl) rules. On a phone i18next hands Intl the code 'po',
# which is no locale Intl knows, so Polish plurals there follow the DEVICE locale:
# PO's k_other must read right for any count, not only for fractions as in Polish.
#
# Exit codes: 0 every key present, 1 something missing, 2 the script could not run.
#
# Usage:  bin/CheckI18nCodeKeys.sh                # app + web; non-zero if any key is missing
#         bin/CheckI18nCodeKeys.sh --app          # naTerenuApp + library only
#         bin/CheckI18nCodeKeys.sh --web          # naTerenuWeb only
#         bin/CheckI18nCodeKeys.sh --no-dynamic   # (with any of the above) omit the
#                                                 # list of unresolvable call sites
#         bin/CheckI18nKeys.sh --code             # the same, through the main checker
#         bin/CheckI18nKeys.sh --all              # runs this after the three file checks
#
# To check a locale merge BEFORE it lands, point the script at copies:
#         SHARED_I18N_DIR=/tmp/x/i18n WEB_I18N_DIR=/tmp/x/locales bin/CheckI18nCodeKeys.sh
# (SHARED_I18N_DIR must hold the EN and HR files and the help/ and srv/ subdirectories,
# like the real one.)

source "$(dirname "${0}")/basicExports.sh"

SCOPE="all"
SHOW_DYNAMIC=1
for arg in "$@"; do
    case "${arg}" in
        --app)        SCOPE="app" ;;
        --srv)        SCOPE="srv" ;;
        --web)        SCOPE="web" ;;
        --no-dynamic) SHOW_DYNAMIC=0 ;;
        *)
            echo "Unknown option: ${arg}"
            echo "Usage: bin/CheckI18nCodeKeys.sh [--app|--srv|--web] [--no-dynamic]"
            exit 2
            ;;
    esac
done

SHARED_I18N_DIR="${SHARED_I18N_DIR:-${HOMEDIR}/src/assets/i18n}"
WEB_I18N_DIR="${WEB_I18N_DIR:-${HOMEDIR}/src/naTerenuWeb/src/locales}"
# Any front end's TypeScript will do (the app's from task 05; until then the console's).
TS_MODULE=""
for d in naTerenuApp naTerenuSrv library; do
    if [ -d "${HOMEDIR}/src/${d}/node_modules/typescript" ]; then TS_MODULE="${HOMEDIR}/src/${d}/node_modules/typescript"; break; fi
done

if [ -z "${TS_MODULE}" ]; then
    echo "TypeScript not found in src/naTerenuApp, src/naTerenuSrv or src/library -- run pnpm install in one of them first."
    exit 2
fi

node - "${HOMEDIR}" "${SHARED_I18N_DIR}" "${WEB_I18N_DIR}" "${TS_MODULE}" "${SCOPE}" "${SHOW_DYNAMIC}" <<'NODE'
const fs   = require('fs');
const path = require('path');

const [homeDir, sharedDir, webDir, tsModule, scope, showDynamicArg] = process.argv.slice(2);
const showDynamic = showDynamicArg === '1';
const ts = require(tsModule);

// The shared files are upper-case, the site's lower-case; the order is the same.
// Na Terenu is in hr and en everywhere (PLAN §5.1). The two lists are mojaRunda's (its guest
// sets had de and it too); both are kept so a set is still checked in its own languages
// (a set's languages are the keys of its object).
const GUEST_LANGS = ['EN', 'HR'];
const STAFF_LANGS = ['EN', 'HR'];
const LANGS = GUEST_LANGS;
// PO is the repo's code for Polish; Intl knows it as pl.
const BCP47 = { PO: 'pl' };

// The plural forms i18next will ask for in each language, for any count a person can
// plausibly see (0..1000). FR/ES/IT 'many' only starts at a million, so is left out.
const PLURAL_FORMS = {};
for (const lang of LANGS) {
    const rules = new Intl.PluralRules((BCP47[lang] || lang).toLowerCase());
    const forms = new Set(['other']);
    for (let n = 0; n <= 1000; n++) forms.add(rules.select(n));
    PLURAL_FORMS[lang] = [...forms].sort();
}

// Key-shaped literals that are NOT keys although their first segment is a section
// name. Add here, with the reason, rather than loosening KEY_RE.
const ALLOW = new Set([
]);

const KEY_RE = /^[a-z][A-Za-z0-9]*\.[A-Za-z0-9_.]+$/;
const NS_KEY_RE = /^(app|staff|help|srv|translation):([a-z][A-Za-z0-9]*\.[A-Za-z0-9_.]+)$/;
const PLURAL_SUFFIXES = ['zero', 'one', 'two', 'few', 'many', 'other'];
// __tests__: the tests (`npm test`, task 35) name made-up keys on purpose and ship nothing.
const SKIP_DIRS = new Set(['node_modules', 'ios', 'android', 'dist', 'dist-update', 'build', 'web-build', '.expo', 'export', '__tests__']);
const EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx']);

// Components that build a key out of a string prop: name -> prop -> [ns, template].
const JSX_KEY_PROPS = {
    HelpHint: { hintKey:   ['help', 'hint.%s'] },
    HelpLink: { articleId: ['help', 'articles.%s.title'] },
};

const readJson = (file) => {
    try {
        return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (err) {
        console.error(`FAILED to read ${file}: ${err.message}`);
        process.exit(2);
    }
};

const loadSet = (dir, nameOf, langs) => {
    const out = {};
    for (const lang of langs) out[lang] = readJson(path.join(dir, nameOf(lang)));
    return out;
};

/** The languages a set is in. */
const setLangs = (set) => Object.keys(set || {});

/** b over a, recursively (objects only): the app's own namespace over the shared one. */
const deepMerge = (a, b) => {
    const out = { ...a };
    for (const [k, v] of Object.entries(b || {})) {
        out[k] = v && typeof v === 'object' && !Array.isArray(v) && a && typeof a[k] === 'object' && !Array.isArray(a[k])
            ? deepMerge(a[k], v) : v;
    }
    return out;
};

const shared = loadSet(sharedDir, (l) => `${l}.json`, GUEST_LANGS);
const help   = loadSet(path.join(sharedDir, 'help'), (l) => `${l}.json`, GUEST_LANGS);
const srvSet = loadSet(path.join(sharedDir, 'srv'), (l) => `${l}.json`, STAFF_LANGS);
// The app (task 05): its default namespace is 'app', falling back to the shared
// 'translation' (i18n.ts fallbackNS) -- so for the app's code both read as the merge.
const hasApp = fs.existsSync(path.join(sharedDir, 'app'));
const appOwn   = hasApp ? loadSet(path.join(sharedDir, 'app'), (l) => `${l}.json`, GUEST_LANGS) : {};
const appSet   = {};
for (const l of GUEST_LANGS) appSet[l] = deepMerge(shared[l], appOwn[l] || {});
const staffSet = hasApp && fs.existsSync(path.join(sharedDir, 'staff')) ? loadSet(path.join(sharedDir, 'staff'), (l) => `${l}.json`, STAFF_LANGS) : {};

// A target whose folders do not exist yet (the app before task 05, the site before 04)
// is skipped with a note, not failed.
const TARGETS = {
    app: {
        title: 'naTerenuApp + library',
        roots: ['src/naTerenuApp', 'src/library'],
        sets:  { translation: appSet, app: appSet, staff: staffSet, help },
        setLabel: {
            translation: 'src/assets/i18n/app + src/assets/i18n (hr, en)',
            staff: 'src/assets/i18n/staff (hr, en)', help: 'src/assets/i18n/help (hr, en)',
        },
    },
    srv: {
        title: 'naTerenuSrv',
        roots: ['src/naTerenuSrv/src'],
        sets:  { translation: shared, srv: srvSet },
        setLabel: { translation: 'src/assets/i18n', srv: 'src/assets/i18n/srv' },
    },
    web: {
        title: 'naTerenuWeb',
        roots: ['src/naTerenuWeb/src'],
        sets:  null, // built lazily: the site's files + the shared errorcode section
        setLabel: { translation: 'src/naTerenuWeb/src/locales (+ shared errorcode)', help: 'src/assets/i18n/help' },
    },
};

const webSets = () => {
    const site = loadSet(webDir, (l) => `${l.toLowerCase()}.json`, STAFF_LANGS);
    const merged = {};
    for (const lang of STAFF_LANGS) merged[lang] = { ...site[lang], errorcode: shared[lang].errorcode };
    return { translation: merged, help };
};

// ---------------------------------------------------------------- key lookup

const resolvePath = (obj, key) => {
    let node = obj;
    for (const part of key.split('.')) {
        if (!node || typeof node !== 'object' || Array.isArray(node) || !(part in node)) return undefined;
        node = node[part];
    }
    return node;
};

// Any form at all -- used to decide whether a bare literal is a key.
const hasAnyForm = (obj, key) => resolvePath(obj, key) !== undefined
    || PLURAL_SUFFIXES.some((s) => resolvePath(obj, `${key}_${s}`) !== undefined);

// What `lang` lacks for this key, or null if nothing. A key resolves to a string, or to
// an object/array read with returnObjects. With `count`, a plain key or the full set of
// that language's plural forms; a partial set names the forms that are missing.
const lacks = (obj, key, lang, plural) => {
    if (resolvePath(obj, key) !== undefined) return null;
    if (!plural) return lang;
    const absent = PLURAL_FORMS[lang].filter((f) => resolvePath(obj, `${key}_${f}`) === undefined);
    if (absent.length === 0) return null;
    if (absent.length === PLURAL_FORMS[lang].length) return lang;
    return `${lang} (${absent.map((f) => `_${f}`).join(' ')})`;
};

const missingLangs = (set, key, plural) => setLangs(set).map((l) => lacks(set[l], key, l, plural)).filter(Boolean);

const isSection = (set, key) => {
    const head = key.split('.')[0];
    return setLangs(set).some((l) => set[l] && typeof set[l][head] === 'object');
};

// ---------------------------------------------------------------- source walk

const listFiles = (dir, out = []) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
            if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith('.')) listFiles(path.join(dir, entry.name), out);
        } else if (EXTENSIONS.has(path.extname(entry.name)) && !entry.name.endsWith('.d.ts')) {
            out.push(path.join(dir, entry.name));
        }
    }
    return out;
};

const scriptKind = (file) => ({
    '.ts': ts.ScriptKind.TS, '.tsx': ts.ScriptKind.TSX, '.js': ts.ScriptKind.JS, '.jsx': ts.ScriptKind.JSX,
}[path.extname(file)]);

const isStringLike = (n) => n && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n));

const isScope = (n) => ts.isSourceFile(n) || ts.isBlock(n) || ts.isFunctionLike(n) || ts.isModuleBlock(n);

// Literal values an expression can take, or null where any part is dynamic.
// `cond ? 'a' : 'b'` -> ['a', 'b'];  `x ?? 'a'` -> null (x is unknown).
const literalValues = (expr) => {
    if (!expr) return null;
    if (isStringLike(expr)) return [expr.text];
    if (ts.isParenthesizedExpression(expr) || ts.isAsExpression(expr) || ts.isNonNullExpression(expr)) {
        return literalValues(expr.expression);
    }
    if (ts.isConditionalExpression(expr)) {
        const a = literalValues(expr.whenTrue);
        const b = literalValues(expr.whenFalse);
        return a && b ? [...a, ...b] : null;
    }
    return null;
};

const propOf = (obj, name) => {
    if (!obj || !ts.isObjectLiteralExpression(obj)) return undefined;
    for (const p of obj.properties) {
        if ((ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) && p.name && p.name.text === name) return p;
    }
    return undefined;
};

const shorten = (s, n = 90) => {
    const one = s.replace(/\s+/g, ' ');
    return one.length > n ? `${one.slice(0, n - 1)}…` : one;
};

const scanTarget = (target) => {
    const files = [];
    for (const root of target.roots) {
        const abs = path.join(homeDir, root);
        if (fs.existsSync(abs)) listFiles(abs, files);
    }

    const uses = new Map();     // `${ns}\u0000${key}` -> { ns, key, sites: [{ at, defaultValue, viaT, plural }] }
    const dynamic = [];         // { at, text }

    const addUse = (ns, key, at, defaultValue, viaT, plural = false) => {
        const id = `${ns}\u0000${key}`;
        if (!uses.has(id)) uses.set(id, { ns, key, sites: [] });
        uses.get(id).sites.push({ at, defaultValue, viaT, plural });
    };

    for (const file of files) {
        const rel = path.relative(homeDir, file);
        const text = fs.readFileSync(file, 'utf8');
        const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, scriptKind(file));
        const lineOf = (node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;

        // Names bound by `const { t, t: alias } = useTranslation(ns?)`, per scope.
        const bindings = new Map(); // scope node -> Map(name -> ns)
        const translatorNames = new Set(['t']);
        const collectBindings = (node) => {
            if (ts.isVariableDeclaration(node) && node.initializer && ts.isObjectBindingPattern(node.name)) {
                const init = node.initializer;
                if (ts.isCallExpression(init) && ts.isIdentifier(init.expression) && init.expression.text === 'useTranslation') {
                    const ns = isStringLike(init.arguments[0]) ? init.arguments[0].text : 'translation';
                    let scopeNode = node.parent;
                    while (scopeNode && !isScope(scopeNode)) scopeNode = scopeNode.parent;
                    for (const el of node.name.elements) {
                        const prop = el.propertyName ? el.propertyName.text : (ts.isIdentifier(el.name) ? el.name.text : '');
                        if (prop !== 't' || !ts.isIdentifier(el.name)) continue;
                        if (!bindings.has(scopeNode)) bindings.set(scopeNode, new Map());
                        bindings.get(scopeNode).set(el.name.text, ns);
                        translatorNames.add(el.name.text);
                    }
                }
            }
            ts.forEachChild(node, collectBindings);
        };
        collectBindings(sf);

        // Which namespace the function `name` called at `node` was bound to. A
        // parameter of the same name (t: TFunction) ends the search: default ns.
        const nsOfBinding = (node, name) => {
            for (let n = node.parent; n; n = n.parent) {
                if (ts.isFunctionLike(n) && n.parameters
                    && n.parameters.some((p) => ts.isIdentifier(p.name) && p.name.text === name)) return 'translation';
                const scoped = bindings.get(n);
                if (scoped && scoped.has(name)) return scoped.get(name);
            }
            return 'translation';
        };

        const consumed = new Set(); // literal nodes already counted as a t() argument

        const visit = (node) => {
            if (ts.isCallExpression(node)) {
                const callee = node.expression;
                let calleeName = null;
                let isTranslate = false;
                if (ts.isIdentifier(callee) && translatorNames.has(callee.text)) {
                    isTranslate = true;
                    calleeName = callee.text;
                } else if (ts.isPropertyAccessExpression(callee) && callee.name.text === 't'
                    && /i18n/i.test(callee.expression.getText(sf))) {
                    isTranslate = true;
                }
                if (isTranslate && node.arguments.length > 0) {
                    const [keyArg, optArg] = node.arguments;
                    const at = `${rel}:${lineOf(node)}`;

                    let ns = calleeName ? nsOfBinding(node, calleeName) : 'translation';
                    const nsProp = propOf(optArg, 'ns');
                    if (nsProp && ts.isPropertyAssignment(nsProp) && isStringLike(nsProp.initializer)) ns = nsProp.initializer.text;

                    let defaultValue;
                    if (isStringLike(optArg)) defaultValue = optArg.text;
                    const dvProp = propOf(optArg, 'defaultValue');
                    if (dvProp && ts.isPropertyAssignment(dvProp)) {
                        defaultValue = isStringLike(dvProp.initializer) ? dvProp.initializer.text : dvProp.initializer.getText(sf);
                    }

                    const plural = !!propOf(optArg, 'count');

                    const values = literalValues(keyArg);
                    if (values) {
                        for (const raw of values) {
                            let key = raw;
                            let keyNs = ns;
                            const colon = raw.indexOf(':');
                            if (colon > 0 && !raw.includes(' ')) { keyNs = raw.slice(0, colon); key = raw.slice(colon + 1); }
                            addUse(keyNs, key, at, defaultValue, true, plural);
                        }
                        const mark = (n) => {
                            if (isStringLike(n)) consumed.add(n);
                            ts.forEachChild(n, mark);
                        };
                        mark(keyArg);
                    } else {
                        dynamic.push({ at, text: `${callee.getText(sf)}(${shorten(keyArg.getText(sf))})` });
                    }
                }
            }

            if (ts.isJsxAttribute(node) && node.initializer && ts.isStringLiteral(node.initializer)) {
                const el = node.parent && node.parent.parent;
                const tag = el && (ts.isJsxSelfClosingElement(el) || ts.isJsxOpeningElement(el)) ? el.tagName.getText(sf) : '';
                const rule = JSX_KEY_PROPS[tag] && JSX_KEY_PROPS[tag][node.name.getText(sf)];
                if (rule) {
                    addUse(rule[0], rule[1].replace('%s', node.initializer.text), `${rel}:${lineOf(node)}`, undefined, true);
                    consumed.add(node.initializer);
                }
            }

            // A literal with its namespace in front ('app:nav.tabHome', 'staff:nav.tabBoard'):
            // lookup lists such as navigation/appTabs.ts hold these, and the t() that reads
            // them takes the namespace from the prefix (task 07).
            const nsKey = isStringLike(node) && !consumed.has(node) ? NS_KEY_RE.exec(node.text) : null;
            if (nsKey) addUse(nsKey[1], nsKey[2], `${rel}:${lineOf(node)}`, undefined, false);

            if (isStringLike(node) && !consumed.has(node) && KEY_RE.test(node.text) && !ALLOW.has(node.text)) {
                const parent = node.parent;
                const isModulePath = parent && (ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent)
                    || ts.isExternalModuleReference(parent) || ts.isImportTypeNode(parent.parent || parent)
                    || (ts.isCallExpression(parent) && (parent.expression.kind === ts.SyntaxKind.ImportKeyword
                        || (ts.isIdentifier(parent.expression) && parent.expression.text === 'require'))));
                if (!isModulePath) addUse('?', node.text, `${rel}:${lineOf(node)}`, undefined, false);
            }

            ts.forEachChild(node, visit);
        };
        visit(sf);
    }

    return { files: files.length, uses, dynamic };
};

// ---------------------------------------------------------------- report

const reportTarget = (name) => {
    const target = TARGETS[name];
    const sets = target.sets || webSets();
    const { files, uses, dynamic } = scanTarget(target);

    const missing = [];     // { ns, key, langs, sites }
    let checked = 0;
    for (const u of uses.values()) {
        if (u.ns === '?') {
            // A bare literal: a key if any language of either set knows it, or if its
            // section exists. Check whichever set it belongs to.
            let ns = null;
            for (const cand of Object.keys(sets)) {
                if (setLangs(sets[cand]).some((l) => hasAnyForm(sets[cand][l], u.key))) { ns = cand; break; }
            }
            if (!ns && isSection(sets.translation, u.key)) ns = 'translation';
            if (!ns) continue;
            checked++;
            // Lenient: a literal handed to t() somewhere this scan cannot see may
            // carry a count, so any one complete reading is enough here.
            const langs = missingLangs(sets[ns], u.key, false)
                .filter((l) => !PLURAL_SUFFIXES.some((s) => resolvePath(sets[ns][l], `${u.key}_${s}`) !== undefined));
            if (langs.length) missing.push({ ...u, ns, langs });
            continue;
        }
        // In the console every `t` comes from useTranslation('srv'), also when it is
        // handed to a helper as a `t: TFunction` parameter (read here as the default
        // namespace): a key that is not in the shared set is looked up in 'srv'.
        if (name === 'srv' && u.ns === 'translation' && missingLangs(sets.translation, u.key, false).length
            && !missingLangs(sets.srv, u.key, u.sites.some((s) => s.plural)).length) continue;
        if (!sets[u.ns]) {
            missing.push({ ...u, langs: ['(unknown namespace)'] });
            continue;
        }
        checked++;
        const langs = missingLangs(sets[u.ns], u.key, u.sites.some((s) => s.plural));
        if (langs.length) missing.push({ ...u, langs });
    }

    // A literal that is also passed to t() elsewhere is one key, not two.
    const seen = new Set();
    const rows = [];
    for (const m of missing.sort((a, b) => a.key.localeCompare(b.key))) {
        const id = `${m.ns}\u0000${m.key}`;
        if (seen.has(id)) {
            rows.find((r) => `${r.ns}\u0000${r.key}` === id).sites.push(...m.sites);
            continue;
        }
        seen.add(id);
        rows.push({ ...m, sites: [...m.sites] });
    }

    console.log(`Code set: ${target.title}  (${files} files, ${checked} distinct keys checked)`);
    console.log(`  default namespace -> ${target.setLabel.translation}`);
    if (target.setLabel.help) console.log(`  'help' namespace  -> ${target.setLabel.help}`);
    if (target.setLabel.srv) console.log(`  'srv'             -> ${target.setLabel.srv}`);
    if (target.setLabel.staff) console.log(`  'staff'           -> ${target.setLabel.staff}`);
    console.log('-----------------------------------');

    if (rows.length === 0) {
        console.log('OK: every key the code names exists in every language of its set.');
    } else {
        console.log(`MISSING: ${rows.length} key(s) absent from at least one language.`);
        for (const r of rows) {
            const langsOf = setLangs(sets[r.ns]);
            const all = r.langs.length === langsOf.length && r.langs.every((l) => langsOf.includes(l));
            const dv = r.sites.find((s) => s.defaultValue !== undefined);
            const effect = !r.sites.some((s) => s.viaT)
                ? 'held in a lookup -- the t() that reads it decides between a fallback and the raw key'
                : all
                    ? (dv ? 'every language shows the English defaultValue' : 'RAW KEY on screen in every language')
                    : (dv ? 'those languages show the English defaultValue' : 'those languages fall back to English');
            const nsTag = r.ns === 'translation' ? '' : ` [${r.ns}]`;
            console.log(`  - ${r.key}${nsTag}`);
            console.log(`      missing in: ${all ? `all ${langsOf.length}` : r.langs.join(', ')} -- ${effect}`);
            if (dv) console.log(`      defaultValue: ${shorten(JSON.stringify(dv.defaultValue), 100)}`);
            const sites = [...new Set(r.sites.map((s) => s.at + (s.viaT ? '' : ' (literal)')))];
            for (const s of sites) console.log(`      at ${s}`);
        }
    }
    console.log('-----------------------------------');

    if (showDynamic) {
        const errorcode = dynamic.filter((d) => /errorcode/.test(d.text));
        const rest = dynamic.filter((d) => !/errorcode/.test(d.text));
        console.log(`Dynamic call sites (not checked -- verify by hand): ${rest.length}`
            + (errorcode.length ? `, plus ${errorcode.length} errorcode.* lookup(s) by server code` : ''));
        for (const d of rest) console.log(`  ${d.at}  ${d.text}`);
        console.log('-----------------------------------');
    }

    return rows.length === 0;
};

const names = (scope === 'all' ? ['app', 'srv', 'web'] : [scope])
    .filter((n) => {
        const there = TARGETS[n].roots.some((r) => fs.existsSync(path.join(homeDir, r)));
        if (!there) console.log(`(${TARGETS[n].title}: not built yet, skipped)\n`);
        return there;
    });
let ok = true;
names.forEach((n, i) => {
    if (i > 0) console.log('');
    ok = reportTarget(n) && ok;
});
process.exit(ok ? 0 : 1);
NODE
