#/bin/bash
#set -xv
# NO_CLEAR=1 keeps the screen: set by api/bin/exportVersionToAWSgen.sh when it
# chains this script after its own upload, so the API output stays readable.
if [ "${NO_CLEAR:-0}" != "1" ]; then printf '\33c\e[3J'; fi
# clear

# Build naTerenuSrv (the console) and ship it to the server. ONE SCRIPT FOR ITS TWO BUILDS (task 75: one source, built
# twice; task 76: their archives):
#
#   bash bin/exportSrvToAWSgen.sh                        # our admin's console -> srv_dev_<stamp>.tar.bz2   admin.dev.naterenu.app
#   bash bin/exportSrvToAWSgen.sh --klub                 # the clubs' console  -> klub_dev_<stamp>.tar.bz2  klub.dev.naterenu.app
#   TARGET=prod bash bin/exportSrvToAWSgen.sh [--klub]   # prod: srv_prod_ / klub_prod_, admin. / klub.naterenu.app
#   DRY_RUN=1 bash bin/exportSrvToAWSgen.sh [--klub]     # build, check and pack; no upload
#
# Mirrors api/bin/exportVersionToAWSgen.sh: build, tar, scp into
# ~/naTerenu_dev/exports/ (TARGET=dev, the default) or ~/naTerenu_prod/exports/
# (TARGET=prod). The archive carries its own deploy scripts, exactly as the
# API export carries bin/ -- so the server side is
# `bash bin/deploySrvVersion.sh [--klub] exports/<tar>` and nothing has to be kept in sync
# by hand between here and there.
#
# Archive layout (srv_ and klub_ alike):
#   web/     the built bundle (the contents of dist/ or dist-klub/, .htaccess included)
#   bin/     deploySrvVersion.sh + basicSrvExports.sh + checkSrvBundle.sh, run on the server
#   TARGET   dev | prod      (the server refuses an archive built for the other home)
#   CONSOLE  staff | klub    (the server refuses a klub archive for admin's docroot, and the other way round)
#
# naTerenuSrv is a plain static site: no EAS, no store review, no pm2. Whatever
# lands in the docroot IS the deployed app.

# DRY_RUN=1 builds and packs but skips the upload -- use it to check the bundle
# before anything leaves the machine.
DRY_RUN="${DRY_RUN:-0}"

# Which console: our admin's (staff, the default) or the clubs' (--klub). Forgetting the flag builds admin's, and the
# server refuses that on klub's address (bin/deploySrvVersion.sh --klub reads the bundle's mark).
CONSOLE="staff"
case "${1:-}" in
    --klub)        CONSOLE="klub" ;;
    --staff|"")    ;;
    *) echo "usage: bash bin/exportSrvToAWSgen.sh [--klub]   (TARGET=dev|prod, DRY_RUN=1)" >&2; exit 1 ;;
esac

# `-u` is switched on only AFTER sourcing: none of the other bin/ scripts run
# under `set -u`.
set -eo pipefail
source $(dirname ${0})"/basicExports.sh"
set -u

# EC2_HOST / EC2_KEY / EC2_EXPORTS / TARGET / TARGET_HOME come from
# bin/basicExports.sh. TARGET=prod builds the production profile (API https://api.naterenu.app),
# dev (the default) the development profile (https://api.dev.naterenu.app). Each console's
# origin must be in that profile's cors.accConAllowOrigin (the API's hosts.ts names admin
# and klub, task 75). The console moved off naterenu.app, which is the public naTerenuWeb site.
if [ "${CONSOLE}" = "klub" ]; then
    PREFIX="klub"; OUTDIR="dist-klub"; LABEL="the clubs' console (klub)"; DEPLOY_FLAG="--klub "
    if [ "${TARGET}" = "prod" ]; then
        BUILDSCRIPT="build:klub:prod"; HOST="klub.naterenu.app"
    else
        BUILDSCRIPT="build:klub:dev"; HOST="klub.dev.naterenu.app"
    fi
else
    PREFIX="srv"; OUTDIR="dist"; LABEL="our admin's console (staff)"; DEPLOY_FLAG=""
    if [ "${TARGET}" = "prod" ]; then
        BUILDSCRIPT="build:prod"; HOST="admin.naterenu.app"
    else
        BUILDSCRIPT="build:dev"; HOST="admin.dev.naterenu.app"
    fi
fi

cd "${HOMEGUIDESERVERDIR}"

echo "==> building ${LABEL} for ${HOST} (${TARGET}: npm run ${BUILDSCRIPT} -> ${OUTDIR}/)"
npm run ${BUILDSCRIPT}

# THE BUNDLE'S CHECK (bin/checkSrvBundle.sh; the server runs the same one on the archive before it touches a docroot):
# index.html and the SPA rewrite (.htaccess: without it every route but / would 404 on a cold load), noindex, no
# react-native (a barrel import from @library pulls it in, builds fine, and fails in the browser), the bundle talks to
# THIS environment's API and names no host of the other, and it is THIS console's build (its mark), not the other's.
# A refusal stops here, before anything is packed.
bash bin/checkSrvBundle.sh "${OUTDIR}" "${TARGET}" "${CONSOLE}"

NAME="export/${PREFIX}_${TARGET}_$(date +%Y-%m-%dT%H-%M-%S).tar.bz2"
mkdir -p export

# Stage web/ + bin/ so the archive has the same shape the server script expects.
# The bundle goes under web/ rather than at the root so that bin/ can travel in
# the same tar without the deploy scripts ending up inside a public document root.
STAGE=$(mktemp -d)
trap 'rm -rf "${STAGE}"' EXIT
mkdir -p "${STAGE}/web" "${STAGE}/bin"
# `dist/.` (not `dist/*`) so dotfiles come along — .htaccess is the SPA rewrite.
cp -R "${OUTDIR}/." "${STAGE}/web/"
cp bin/deploySrvVersion.sh bin/basicSrvExports.sh bin/checkSrvBundle.sh "${STAGE}/bin/"
# The server-side deploy refuses an archive built for the other environment (the
# API host is compiled into the bundle, so a dev build in the prod docroot is a
# live console talking to the test API) or for the other console (our admin's
# screens on the clubs' address). It reads these two lines AND the bundle itself.
echo "${TARGET}" > "${STAGE}/TARGET"
echo "${CONSOLE}" > "${STAGE}/CONSOLE"

# --no-xattrs + COPYFILE_DISABLE=1: on macOS the AppleDouble "._name" members come
# from copyfile(3), not tar's xattr handling, and land on the server as junk files.
echo "==> packing ${NAME}"
COPYFILE_DISABLE=1 tar cvfj "${NAME}" --no-xattrs -C "${STAGE}" web bin TARGET CONSOLE

BASENAME=$(basename "${NAME}")

if [ "${DRY_RUN}" = "1" ]; then
    echo
    echo "==> DRY_RUN=1 — skipping upload. Archive contents:"
    tar tvfj "${NAME}"
    echo
    echo "    Would have run: scp -i ${EC2_KEY} ${NAME} ${EC2_HOST}:${EC2_EXPORTS}"
    echo "    Then on the server: bash bin/deploySrvVersion.sh ${DEPLOY_FLAG}exports/${BASENAME}   (${HOST})"
    exit 0
fi

echo "==> uploading to ${EC2_HOST}:${EC2_EXPORTS}"
scp -i ${EC2_KEY} "${NAME}" "${EC2_HOST}:${EC2_EXPORTS}"

if [ "${CONSOLE}" = "klub" ]; then
    DOCROOT_LINE="KLUB_DOCROOT=/var/www/${HOST} bash bin/deploySrvVersion.sh --klub exports/${BASENAME}"
else
    DOCROOT_LINE="SRV_DOCROOT=/var/www/${HOST} bash bin/deploySrvVersion.sh exports/${BASENAME}"
fi

cat <<EOF

==> uploaded: ${BASENAME}   (${LABEL}, ${HOST})

Finish on the server:

  ssh -i ${EC2_KEY} ${EC2_HOST}
  cd ${TARGET_HOME}

  # The deploy scripts normally arrive in the API archive (bin/ is refilled by
  # every API deploy). Only if they are missing or older -- the first klub deploy
  # comes before the API that carries them -- lift them out of this one:
  #   tar xvfj exports/${BASENAME} bin/deploySrvVersion.sh bin/basicSrvExports.sh bin/checkSrvBundle.sh

  bash bin/deploySrvVersion.sh ${DEPLOY_FLAG}exports/${BASENAME}

The script checks the archive's bundle again, backs up the current docroot first,
then verifies the live site and tells you to roll back if it is not right:

  bash bin/deploySrvVersion.sh ${DEPLOY_FLAG}--list                     # available backups
  printf 'y\n' | bash bin/deploySrvVersion.sh ${DEPLOY_FLAG}--rollback  # undo the last deploy

It works the docroot out from Apache's own config (${HOST}). If it cannot, pass it:
  ${DOCROOT_LINE}

EOF
