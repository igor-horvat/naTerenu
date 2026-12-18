#/bin/bash
#set -xv
# NO_CLEAR=1 keeps the screen: set by api/bin/exportVersionToAWSgen.sh when it
# chains this script after its own upload, so the API output stays readable.
if [ "${NO_CLEAR:-0}" != "1" ]; then printf '\33c\e[3J'; fi

# Build the app's WEB build (naTerenuApp exported for the browser, task 06) and ship it to the
# server. WRITTEN, NOT RUN: nothing is deployed yet (the domain is not
# registered, PLAN §10 step 1).
#
# Mirrors bin/exportWebToAWSgen.sh (the site): build, check, tar, scp into
# ~/naTerenu_dev/exports/ (TARGET=dev, the DEFAULT) or ~/naTerenu_prod/exports/ (TARGET=prod).
# The archive carries its own deploy script, so the server side is
# `bash bin/deployAppWebVersion.sh exports/<tar>`.
#
#   bash bin/exportAppWebToAWSgen.sh                 # dev  -> app.dev.naterenu.app  (build:dev:web)
#   TARGET=prod bash bin/exportAppWebToAWSgen.sh     # prod -> app.naterenu.app      (build:prod:web)
#   DRY_RUN=1 bash bin/exportAppWebToAWSgen.sh       # build and pack, no upload
#
# Archive layout (appweb_<target>_<stamp>.tar.bz2):
#   web/   the built app (contents of dist: .htaccess, robots.txt and .well-known/ included)
#   bin/   deployAppWebVersion.sh + basicAppWebExports.sh, run on the server
#   TARGET dev | prod (the server refuses an archive built for the other home)
#
# THE APP HOST IS WHERE THE CLUBS' SIGN-UP FORMS AND THE PRINTED CLAIM CODES POINT
# (https://app.naterenu.app/k/<slug>/upis, /p/<code>; PLAN §1.5): a broken deploy stops every
# parent who has not installed the app.
# Hence the checks here and the deep-route check the server script runs afterwards.

DRY_RUN="${DRY_RUN:-0}"

# `-u` is switched on only AFTER sourcing: none of the other bin/ scripts run under `set -u`.
set -eo pipefail
source $(dirname ${0})"/basicExports.sh"
set -u

# TARGET picks the profile, because the API host is compiled INTO the bundle:
# dev -> api.dev.naterenu.app, prod -> api.naterenu.app (PLAN §1.5). The build's own
# post-export step (scripts/postWebExport.js) refuses a bundle that talks to another one.
if [ "${TARGET}" = "prod" ]; then
    BUILDSCRIPT="build:prod:web"
    APP_HOST="app.naterenu.app"
else
    BUILDSCRIPT="build:dev:web"
    APP_HOST="app.dev.naterenu.app"
fi

cd "${HOMEGUIDEAPPDIR}"

echo "==> building (${TARGET}: npm run ${BUILDSCRIPT})"
npm run ${BUILDSCRIPT}

# Fail loudly rather than ship a bundle without its SPA rewrite: every address but / would
# 404 on a cold load -- a claim code from a letter first.
for f in dist/index.html dist/.htaccess dist/robots.txt dist/.well-known/apple-app-site-association dist/.well-known/assetlinks.json; do
    if [ ! -f "${f}" ]; then
        echo "ERROR: ${f} is missing from the build." >&2
        exit 1
    fi
done
if [ "$(node -e "console.log(require('./appLinks').variantFor('${TARGET}').host)")" != "${APP_HOST}" ]; then
    echo "ERROR: appLinks.js does not name ${APP_HOST} for ${TARGET}." >&2
    exit 1
fi
if [ "${TARGET}" != "prod" ] && ! grep -q "Disallow: /$" dist/robots.txt; then
    echo "ERROR: a ${TARGET} build must disallow every crawler (dist/robots.txt)." >&2
    exit 1
fi
if [ "${TARGET}" != "prod" ] && ! grep -q 'name="robots" content="noindex' dist/index.html; then
    echo "ERROR: a ${TARGET} build must carry <meta name=\"robots\" content=\"noindex\"> (dist/index.html)." >&2
    exit 1
fi

# Until the Team ID and the signing fingerprints are in ../naTerenuWeb/appLinks.json, /k/* and
# /p/* simply open in the browser instead of the app. Not an error: say it.
if grep -q "PLACEHOLDER" dist/.well-known/apple-app-site-association dist/.well-known/assetlinks.json; then
    echo "==> NOTE: the universal-link files still have placeholders (Apple Team ID / Android SHA-256):"
    echo "          these links will open in the browser, not the app, until naTerenuWeb/appLinks.json is filled in."
fi

NAME="export/appweb_${TARGET}_$(date +%Y-%m-%dT%H-%M-%S).tar.bz2"
mkdir -p export

# Stage web/ + bin/ so the archive has the shape the server script expects. The bundle goes
# under web/ so that bin/ can travel in the same tar without the deploy scripts ending up
# inside a public document root.
STAGE=$(mktemp -d)
trap 'rm -rf "${STAGE}"' EXIT
mkdir -p "${STAGE}/web" "${STAGE}/bin"
# `dist/.` (not `dist/*`) so dotfiles come along: .htaccess and .well-known/.
cp -R dist/. "${STAGE}/web/"
cp bin/deployAppWebVersion.sh bin/basicAppWebExports.sh "${STAGE}/bin/"
echo "${TARGET}" > "${STAGE}/TARGET"

echo "==> packing ${NAME}"
COPYFILE_DISABLE=1 tar cvfj "${NAME}" --no-xattrs -C "${STAGE}" web bin TARGET

BASENAME=$(basename "${NAME}")

if [ "${DRY_RUN}" = "1" ]; then
    echo
    echo "==> DRY_RUN=1 — skipping upload. Archive contents:"
    tar tvfj "${NAME}"
    echo
    echo "    Would have run: scp -i ${EC2_KEY} ${NAME} ${EC2_HOST}:${EC2_EXPORTS}"
    exit 0
fi

echo "==> uploading to ${EC2_HOST}:${EC2_EXPORTS}"
scp -i ${EC2_KEY} "${NAME}" "${EC2_HOST}:${EC2_EXPORTS}"

cat <<EOF2

==> uploaded: ${BASENAME}

Finish on the server:

  ssh -i ${EC2_KEY} ${EC2_HOST}
  cd ${TARGET_HOME}

  # The deploy script normally arrives in the API archive (bin/ is refilled by every API
  # deploy). Only if it is missing, lift it out of this one:
  #   tar xvfj exports/${BASENAME} bin/deployAppWebVersion.sh bin/basicAppWebExports.sh

  bash bin/deployAppWebVersion.sh exports/${BASENAME}

The script backs up the current docroot first, then checks ${APP_HOST} (a claim code's address,
its noindex header, the universal-link file) and tells you to roll back if it fails:

  bash bin/deployAppWebVersion.sh --list        # available backups
  bash bin/deployAppWebVersion.sh --rollback    # undo the last deploy

It works the docroot out from Apache's own config. If it cannot, pass it:
  APPWEB_DOCROOT=/var/www/${APP_HOST} bash bin/deployAppWebVersion.sh exports/${BASENAME}

EOF2
