#!/bin/bash
#
# THE CONSOLE BUNDLE'S CHECK (task 76). One script for both sides of a console release:
#   - the laptop: app/bin/exportSrvToAWSgen.sh runs it on dist/ or dist-klub/ right after the build, before anything is packed;
#   - the server: bin/deploySrvVersion.sh runs it on the staged web/ of an archive, before the docroot is touched.
#
#   bash bin/checkSrvBundle.sh <bundle dir> <dev|prod> <staff|klub>
#
# The console is built twice (task 75): staff = our admin's, admin(.dev).naterenu.app, `npm run build:*` -> dist/; klub = the
# clubs' boards', klub(.dev).naterenu.app, `npm run build:klub:*` -> dist-klub/. The API's address and the kind of console are
# compiled INTO the bundle, so a wrong one looks fine until somebody signs in:
#   - a dev bundle in a prod docroot is a live console talking to the test API (and the other way round);
#   - our admin's build on klub's address shows a board our screens' login; the clubs' build on admin's locks us out.
# So this refuses (exit 1, saying why), and it reads the bundle itself, not a file name or a TARGET line someone could get wrong:
#   1. index.html, .htaccess (the SPA rewrite: without it every route but / is a 404 on a cold load) and the JS are there;
#   2. index.html carries `noindex` (no console is for search engines);
#   3. no `react-native` in the JS (a barrel import from @library builds fine and fails in the browser);
#   4. THE API: the bundle names its environment's API and not the other's, nor the other environment's consoles or app;
#   5. THE KIND: exactly this console's mark is in the JS, `naterenu-console:klub` or `naterenu-console:staff`
#      (src/environment/console.ts CONSOLE_MARK; the bundler keeps only the build's own); a klub bundle has none of our admin's
#      routes (`/api/v1/admin/`: task 75 took them out of it).
# Only `assets/*.js` is read: the source maps (`*.js.map`) carry every profile's source text, configEnv.prod.ts in a dev build too.
#
# The addresses below are the console's own configEnv.{dev,prod}.ts (api.baseUrl, consoles) and the API's hosts.ts:
# app/src/naTerenuApp/__tests__/klubRelease.test.ts holds them together. Plain bash + grep: it runs on the Mac and on the box.

set -o pipefail

DIR="${1:-}"
TARGET="${2:-}"
KIND="${3:-}"

if [ -z "${DIR}" ] || [ -z "${TARGET}" ] || [ -z "${KIND}" ]; then
    echo "usage: bash bin/checkSrvBundle.sh <bundle dir> <dev|prod> <staff|klub>" >&2
    exit 1
fi
case "${TARGET}" in dev|prod) ;; *) echo "ERROR: the target must be dev or prod, got '${TARGET}'." >&2; exit 1 ;; esac
case "${KIND}" in staff|klub) ;; *) echo "ERROR: the console must be staff or klub, got '${KIND}'." >&2; exit 1 ;; esac

# ── the addresses (configEnv.dev.ts / configEnv.prod.ts) ─────────────────────────────────────────────────────────────────
API_DEV="https://api.dev.naterenu.app"
API_PROD="https://api.naterenu.app"
# A dev bundle may name none of prod's hosts; a prod bundle none of dev's.
PROD_HOSTS=("${API_PROD}" "https://admin.naterenu.app" "https://klub.naterenu.app" "https://app.naterenu.app")
DEV_HOSTS=("${API_DEV}" "https://admin.dev.naterenu.app" "https://klub.dev.naterenu.app" "https://app.dev.naterenu.app")

if [ "${TARGET}" = "prod" ]; then
    OWN_API="${API_PROD}"; FOREIGN=("${DEV_HOSTS[@]}"); OTHER_TARGET="dev"
else
    OWN_API="${API_DEV}"; FOREIGN=("${PROD_HOSTS[@]}"); OTHER_TARGET="prod"
fi
if [ "${KIND}" = "klub" ]; then
    OTHER_KIND="staff"; LABEL="the clubs' console (klub)"
else
    OTHER_KIND="klub"; LABEL="our admin's console (staff)"
fi

FAILED=0
refuse() { echo "ERROR: $*" >&2; FAILED=1; }

# ── 1. the files ─────────────────────────────────────────────────────────────────────────────────────────────────────────
[ -d "${DIR}" ] || { echo "ERROR: ${DIR} is not a directory." >&2; exit 1; }
for f in index.html .htaccess; do
    [ -f "${DIR}/${f}" ] || refuse "${DIR}/${f} is missing$([ "${f}" = ".htaccess" ] && echo ' -- the SPA rewrite would not be deployed')."
done
JS=()
for f in "${DIR}"/assets/*.js; do [ -f "${f}" ] && JS+=("${f}"); done
if [ ${#JS[@]} -eq 0 ]; then
    echo "ERROR: ${DIR}/assets/ has no .js -- not a built console." >&2
    exit 1
fi
has() { grep -qF -- "$1" "${JS[@]}"; }

# ── 2. noindex ───────────────────────────────────────────────────────────────────────────────────────────────────────────
if [ -f "${DIR}/index.html" ] && ! grep -q 'name="robots" content="noindex' "${DIR}/index.html"; then
    refuse "${DIR}/index.html has no <meta name=\"robots\" content=\"noindex\">."
fi

# ── 3. react-native ──────────────────────────────────────────────────────────────────────────────────────────────────────
if has "react-native"; then
    refuse "react-native reached the browser bundle: $(grep -lF -- react-native "${JS[@]}" | xargs -n1 basename | tr '\n' ' ')"
fi

# ── 4. the environment ───────────────────────────────────────────────────────────────────────────────────────────────────
if ! has "${OWN_API}"; then
    refuse "the bundle does not name the ${TARGET} API (${OWN_API}): it is not a ${TARGET} build."
fi
for h in "${FOREIGN[@]}"; do
    if has "${h}"; then
        refuse "the bundle names ${h}, a ${OTHER_TARGET} host: it talks to the ${OTHER_TARGET} environment, not ${TARGET}."
    fi
done

# ── 5. the kind of console ───────────────────────────────────────────────────────────────────────────────────────────────
if ! has "naterenu-console:${KIND}"; then
    if has "naterenu-console:${OTHER_KIND}"; then
        refuse "this is the ${OTHER_KIND} console's build, not ${KIND}'s (its mark is naterenu-console:${OTHER_KIND})."
    else
        refuse "the bundle carries no console mark (naterenu-console:${KIND}): built before task 76, or not the console."
    fi
elif has "naterenu-console:${OTHER_KIND}"; then
    refuse "the bundle carries both consoles' marks: rebuild it."
fi
if [ "${KIND}" = "klub" ] && has "/api/v1/admin/"; then
    refuse "the clubs' bundle holds our admin's routes (/api/v1/admin/): task 75's split is broken, do not ship it."
fi

if [ "${FAILED}" != "0" ]; then
    echo "REFUSED: ${DIR} is not ${LABEL} for ${TARGET}." >&2
    exit 1
fi
echo "==> bundle  : ${LABEL} for ${TARGET}, API ${OWN_API} (${#JS[@]} JS files checked)"
exit 0
