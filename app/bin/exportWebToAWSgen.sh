#/bin/bash
#set -xv
# NO_CLEAR=1 keeps the screen: set by api/bin/exportVersionToAWSgen.sh when it
# chains this script after its own upload, so the API output stays readable.
if [ "${NO_CLEAR:-0}" != "1" ]; then printf '\33c\e[3J'; fi
# clear

# Build naTerenuWeb (the site) and ship it to the server. WRITTEN, NOT RUN: nothing is
# deployed before task 27's runbook (the domain naterenu.app is registered since 2026-12-09, PLAN §1.5).
#
# Ported from weAndMe's. Mirrors bin/exportSrvToAWSgen.sh: build, tar, scp into
# ~/naTerenu_dev/exports/ (TARGET=dev, the DEFAULT) or ~/naTerenu_prod/exports/
# (TARGET=prod). The archive carries its own deploy script, so the server side is
# `bash bin/deployWebVersion.sh exports/<tar>` and nothing has to be kept in sync by hand.
#
#   bash bin/exportWebToAWSgen.sh                 # dev  -> dev.naterenu.app  (build:dev)
#   TARGET=prod bash bin/exportWebToAWSgen.sh     # prod -> naterenu.app      (build:prod)
#   DRY_RUN=1 bash bin/exportWebToAWSgen.sh       # build and pack, no upload
#
# Archive layout:
#   web/   the built bundle (contents of dist: .htaccess, robots.txt and .well-known/ included)
#   bin/   deployWebVersion.sh + basicWebExports.sh, run on the server
#   TARGET dev | prod (the server refuses an archive built for the other home)
#
# The site serves every link the API mails (verify, new password, invitation), so a
# broken deploy breaks sign-up and invitations for the app, not just this site --
# hence the checks here and the deep-route check the server script runs afterwards.

# DRY_RUN=1 builds and packs but skips the upload: check the bundle before anything
# leaves the machine.
DRY_RUN="${DRY_RUN:-0}"

# `-u` is switched on only AFTER sourcing: none of the other bin/ scripts run under `set -u`.
set -eo pipefail
source $(dirname ${0})"/basicExports.sh"
set -u

# EC2_HOST / EC2_KEY / EC2_EXPORTS / TARGET / TARGET_HOME come from bin/basicExports.sh.
# TARGET picks the profile, because the API host is compiled INTO the bundle:
# dev -> api.dev.naterenu.app, prod -> api.naterenu.app (PLAN §1.5).
if [ "${TARGET}" = "prod" ]; then
    BUILDSCRIPT="build:prod"
else
    BUILDSCRIPT="build:dev"
fi

cd "${HOMEGUIDEWEBDIR}"

echo "==> building (${TARGET}: npm run ${BUILDSCRIPT})"
npm run ${BUILDSCRIPT}

# Fail loudly rather than ship a bundle without its SPA rewrite: every route except /
# would 404 on a cold load, the mailed /verifyemail and /invite links included.
if [ ! -f dist/.htaccess ]; then
    echo "ERROR: dist/.htaccess is missing — the SPA rewrite would not be deployed." >&2
    echo "       It should be copied verbatim from public/.htaccess by the build." >&2
    exit 1
fi

# The universal-link files for /invite/* (vite.config.ts writes them from appLinks.json)
# and the profile's robots.txt (dev: Disallow everything).
for f in dist/robots.txt dist/.well-known/apple-app-site-association dist/.well-known/assetlinks.json; do
    if [ ! -f "${f}" ]; then
        echo "ERROR: ${f} is missing from the build." >&2
        exit 1
    fi
done
if [ "${TARGET}" != "prod" ] && ! grep -q "Disallow: /$" dist/robots.txt; then
    echo "ERROR: a ${TARGET} build must disallow every crawler (dist/robots.txt)." >&2
    exit 1
fi
if [ "${TARGET}" != "prod" ] && ! grep -q 'name="robots" content="noindex' dist/index.html; then
    echo "ERROR: a ${TARGET} build must carry <meta name=\"robots\" content=\"noindex\"> (dist/index.html)." >&2
    exit 1
fi

# A browser bundle: react-native must not appear in it (a barrel import from @library
# pulls it in, builds fine, and fails in the browser).
if grep -l "react-native" dist/assets/*.js >/dev/null 2>&1; then
    echo "ERROR: react-native reached the browser bundle -- refusing to ship." >&2
    grep -l "react-native" dist/assets/*.js >&2
    exit 1
fi

# Until the Team ID and the signing fingerprints are in appLinks.json, /invite/* simply
# opens in the browser instead of the app. Not an error: say it.
if grep -q "PLACEHOLDER" appLinks.json; then
    echo "==> NOTE: appLinks.json still has placeholders (Apple Team ID / Android SHA-256):"
    echo "          /invite/* links will open in the browser, not the app, until they are filled in."
fi

NAME="export/web_${TARGET}_$(date +%Y-%m-%dT%H-%M-%S).tar.bz2"
mkdir -p export

# Stage web/ + bin/ so the archive has the shape the server script expects. The bundle goes
# under web/ so that bin/ can travel in the same tar without the deploy scripts ending up
# inside a public document root.
STAGE=$(mktemp -d)
trap 'rm -rf "${STAGE}"' EXIT
mkdir -p "${STAGE}/web" "${STAGE}/bin"
# `dist/.` (not `dist/*`) so dotfiles come along: .htaccess and .well-known/.
cp -R dist/. "${STAGE}/web/"
cp bin/deployWebVersion.sh bin/basicWebExports.sh "${STAGE}/bin/"
# The server-side deploy refuses an archive built for the other environment: a dev build
# in the prod docroot is a live site talking to the test API.
echo "${TARGET}" > "${STAGE}/TARGET"

# --no-xattrs + COPYFILE_DISABLE=1: on macOS the AppleDouble "._name" members come from
# copyfile(3), not tar's xattr handling, and land on the server as junk files.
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

cat <<EOF

==> uploaded: ${BASENAME}

Finish on the server:

  ssh -i ${EC2_KEY} ${EC2_HOST}
  cd ${TARGET_HOME}

  # The deploy script normally arrives in the API archive (bin/ is refilled by every API
  # deploy). Only if it is missing, lift it out of this one:
  #   tar xvfj exports/${BASENAME} bin/deployWebVersion.sh bin/basicWebExports.sh

  bash bin/deployWebVersion.sh exports/${BASENAME}

The script backs up the current docroot first, then checks the live site (a deep route,
its noindex header, the universal-link file) and tells you to roll back if it fails:

  bash bin/deployWebVersion.sh --list        # available backups
  bash bin/deployWebVersion.sh --rollback    # undo the last deploy

It works the docroot out from Apache's own config. If it cannot, pass it:
  WEB_DOCROOT=/var/www/<host> bash bin/deployWebVersion.sh exports/${BASENAME}

EOF
