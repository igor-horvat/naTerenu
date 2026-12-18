#/bin/bash
#set -xv
# NO_CLEAR=1 keeps the screen: set by api/bin/exportVersionToAWSgen.sh when it
# chains this script after its own upload, so the API output stays readable.
if [ "${NO_CLEAR:-0}" != "1" ]; then printf '\33c\e[3J'; fi
# clear

# Build naTerenuSrv (the admin console) and ship it to the server.
#
# Mirrors api/bin/exportVersionToAWSgen.sh: build, tar, scp into
# ~/naTerenu_dev/exports/ (TARGET=dev, the default) or ~/naTerenu_prod/exports/
# (TARGET=prod). The archive carries its own deploy script, exactly as the
# API export carries bin/ — so the server side is
# `bash bin/deploySrvVersion.sh exports/<tar>` and nothing has to be kept in sync
# by hand between here and there.
#
# Archive layout:
#   web/   the built bundle (contents of dist, .htaccess included)
#   bin/   deploySrvVersion.sh + basicSrvExports.sh, run on the server
#
# naTerenuSrv is a plain static site: no EAS, no store review, no pm2. Whatever
# lands in the docroot IS the deployed app.

# DRY_RUN=1 builds and packs but skips the upload — use it to check the bundle
# before anything leaves the machine.
DRY_RUN="${DRY_RUN:-0}"

# `-u` is switched on only AFTER sourcing: none of the other bin/ scripts run
# under `set -u`.
set -eo pipefail
source $(dirname ${0})"/basicExports.sh"
set -u

# EC2_HOST / EC2_KEY / EC2_EXPORTS / TARGET / TARGET_HOME come from
# bin/basicExports.sh. TARGET=prod builds the production profile (api.naterenu.*) for
# admin.naterenu.app; dev (default) builds the development profile
# (api.dev.naterenu.*) for admin.dev.naterenu.app.
if [ "${TARGET}" = "prod" ]; then
    BUILDSCRIPT="build:prod"
else
    BUILDSCRIPT="build:dev"
fi

cd "${HOMEGUIDESERVERDIR}"

# `development` is the profile for admin.dev.naterenu.app (API
# https://api.dev.naterenu.app), `production` the one for
# admin.naterenu.app (API https://api.naterenu.app). Each origin must be in the API's
# dev cors.accConAllowOrigin — it was added when the console moved off
# naterenu.app, which is the public naTerenuWeb site now.
echo "==> building (${TARGET}: npm run ${BUILDSCRIPT})"
npm run ${BUILDSCRIPT}

# Fail loudly rather than shipping a bundle without its SPA rewrite: every route
# except / would 404 on a cold load, which is a confusing thing to debug later.
if [ ! -f dist/.htaccess ]; then
    echo "ERROR: dist/.htaccess is missing — the SPA rewrite would not be deployed." >&2
    echo "       It should be copied verbatim from public/.htaccess by the build." >&2
    exit 1
fi

# A browser bundle: react-native must not appear in it (a barrel import from
# @library pulls it in, builds fine, and fails in the browser).
if grep -l "react-native" dist/assets/*.js >/dev/null 2>&1; then
    echo "ERROR: react-native reached the browser bundle -- refusing to ship." >&2
    grep -l "react-native" dist/assets/*.js >&2
    exit 1
fi

NAME="export/srv_${TARGET}_$(date +%Y-%m-%dT%H-%M-%S).tar.bz2"
mkdir -p export

# Stage web/ + bin/ so the archive has the same shape the server script expects.
# The bundle goes under web/ rather than at the root so that bin/ can travel in
# the same tar without the deploy scripts ending up inside a public document root.
STAGE=$(mktemp -d)
trap 'rm -rf "${STAGE}"' EXIT
mkdir -p "${STAGE}/web" "${STAGE}/bin"
# `dist/.` (not `dist/*`) so dotfiles come along — .htaccess is the SPA rewrite.
cp -R dist/. "${STAGE}/web/"
cp bin/deploySrvVersion.sh bin/basicSrvExports.sh "${STAGE}/bin/"
# The server-side deploy refuses an archive built for the other environment: the
# API host is compiled into the bundle, so a dev build in the prod docroot is a
# live console talking to the test API.
echo "${TARGET}" > "${STAGE}/TARGET"

# --no-xattrs + COPYFILE_DISABLE=1: on macOS the AppleDouble "._name" members come
# from copyfile(3), not tar's xattr handling, and land on the server as junk files.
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

  # The deploy script normally arrives in the API archive (bin/ is refilled by
  # every API deploy). Only if it is missing, lift it out of this one:
  #   tar xvfj exports/${BASENAME} bin/deploySrvVersion.sh bin/basicSrvExports.sh

  bash bin/deploySrvVersion.sh exports/${BASENAME}

The script backs up the current docroot first, then verifies the live site and
tells you to roll back if the SPA rewrite is not working:

  bash bin/deploySrvVersion.sh --list        # available backups
  bash bin/deploySrvVersion.sh --rollback    # undo the last deploy

It works the docroot out from Apache's own config. If it cannot, pass it:
  SRV_DOCROOT=/var/www/<host> bash bin/deploySrvVersion.sh exports/${BASENAME}

EOF
