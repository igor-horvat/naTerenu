#!/bin/bash
# set -xv
# printf '\33c\e[3J'
# clear
# ---------------------------------------------------------------------------
# WHICH ENVIRONMENT -- NODE_ENV from THIS HOME'S .env, checked against the
# directory name.
#
# Two environments share one server, each in its own home:
#
#   ~/naTerenu_prod/  NODE_ENV=production   pm2 naTerenuApiProd  5192  naTerenu_prod  api.naterenu.app
#   ~/naTerenu_dev/   NODE_ENV=development  pm2 naTerenuApiDev   5191  naTerenu_dev   api.dev.naterenu.app
#
# NODE_ENV is NOT read from ~/.bashrc -- one shell variable cannot name two
# environments, and with `export NODE_ENV=development` there every script run in
# ~/naTerenu_prod believed it was dev. It lives in <home>/.env, next to DB_NAME and
# the secrets, so everything that makes a home prod or dev is in one file.
#
# The directory name is the CROSS-CHECK: ~/naTerenu_prod with NODE_ENV=development
# in its .env (a .env copied from dev and not edited, say) refuses to run rather
# than importing procedures into -- or starting pm2 against -- the wrong database.
#
# Exported for the scripts that source this:
#   ON_SERVER       1 on the server, 0 on the laptop
#   DEPLOY_ENV      prod | dev | code
#   API_NODE_ENV    NODE_ENV from .env. runWorkingToRunning.sh starts pm2 with
#                   it EXPLICITLY, so a stale value in the pm2 daemon's own
#                   environment cannot win.
#   PM2_NAME        the pm2 process of this home
#   TARGET / TARGET_HOME / EC2_HOST / EC2_KEY / EC2_EXPORTS  (laptop exports)
# ---------------------------------------------------------------------------
# Records the failure; the source is aborted once, after the case below. (A
# `return` in here would only leave this function, and the sourcing script would
# carry on as if nothing had happened.)
BASIC_EXPORTS_ERR=""
basicExportsFail() {
    echo "ERROR: $*" >&2
    BASIC_EXPORTS_ERR=1
}

BASIC_EXPORTS_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." 2>/dev/null && pwd)"
case "${BASIC_EXPORTS_ROOT}" in
    /home/ec2-user/naTerenu_prod|/home/ec2-user/naTerenu_dev)
        export ON_SERVER=1
        export HOMEDIR="${BASIC_EXPORTS_ROOT}/"
        DIR_ENV="${BASIC_EXPORTS_ROOT##*_}"         # prod | dev
        DEPLOY_ENV=""

        # Only uncommented NODE_ENV=... lines; last wins; one layer of quotes off.
        API_NODE_ENV=$(sed -n 's/^[[:space:]]*NODE_ENV=//p' "${HOMEDIR}.env" 2>/dev/null \
            | tail -1 | sed -e "s/^[\"']//" -e "s/[\"']$//" | tr -d '[:space:]' || true)
        case "${API_NODE_ENV}" in
            production)  DEPLOY_ENV=prod ;;
            development) DEPLOY_ENV=dev ;;
            "")  basicExportsFail "NODE_ENV is not set in ${HOMEDIR}.env." \
                     "Add NODE_ENV=$([ "${DIR_ENV}" = prod ] && echo production || echo development) to it." ;;
            *)   basicExportsFail "NODE_ENV='${API_NODE_ENV}' in ${HOMEDIR}.env -- expected production or development." ;;
        esac
        if [ -z "${BASIC_EXPORTS_ERR}" ] && [ "${DEPLOY_ENV}" != "${DIR_ENV}" ]; then
            basicExportsFail "${HOMEDIR}.env says NODE_ENV=${API_NODE_ENV} (${DEPLOY_ENV})," \
                "but this is the ${DIR_ENV} home. One of the two is wrong -- fix the .env" \
                "before anything here touches a database."
        fi
        export DEPLOY_ENV API_NODE_ENV
        # pm2 names: naTerenuApiProd / naTerenuApiDev, as every app's (weAndMeApiDev,
        # eventDrawMeApiDev, ...). Dev had the name with no suffix until task 31
        # (2026-11-20); nothing had been deployed, so no `pm2 save` list had to match.
        if [ "${DEPLOY_ENV}" = "prod" ]; then
            export PM2_NAME="naTerenuApiProd"
        else
            export PM2_NAME="naTerenuApiDev"
        fi
        ;;
    /home/ec2-user/*)
        # Sourced from somewhere else on the server -- e.g. exports/ during the
        # getPrepareScript.sh bootstrap. Refuse to guess an environment: guessing
        # wrong here is a proc import into the other database.
        basicExportsFail "bin/ is in ${BASIC_EXPORTS_ROOT}, which is neither" \
            "/home/ec2-user/naTerenu_prod nor /home/ec2-user/naTerenu_dev."
        ;;
    *)
        export ON_SERVER=0 DEPLOY_ENV=code API_NODE_ENV=code PM2_NAME=""
        # The laptop checkout, wherever it is.
        export HOMEDIR="${BASIC_EXPORTS_ROOT}/"
        # The sibling frontend tree. exportVersionToAWSgen.sh reaches into it to
        # chain the naTerenuSrv / naTerenuWeb / app web build exports and to ship their server-side
        # deploy scripts inside the API archive. Local only.
        export HOMEFRONTENDDIR="$(cd "${BASIC_EXPORTS_ROOT}/../app" 2>/dev/null && pwd)"
        ;;
esac
if [ -n "${BASIC_EXPORTS_ERR}" ]; then
    return 1 2>/dev/null || exit 1
fi

# ---------------------------------------------------------------------------
# TARGET -- which server home a LAPTOP export ships to. dev | prod.
#
# DEFAULT IS dev, on purpose: forgetting the variable must land a build on the
# test environment, never on the one customers use. Shipping to prod is always
# spelled out:   TARGET=prod bash bin/exportVersionToAWSgen.sh
# ---------------------------------------------------------------------------
export TARGET="${TARGET:-dev}"
case "${TARGET}" in
    dev)  TARGET_HOME="/home/ec2-user/naTerenu_dev" ;;
    prod) TARGET_HOME="/home/ec2-user/naTerenu_prod" ;;
    *)
        echo "ERROR: TARGET must be 'dev' or 'prod', got '${TARGET}'." >&2
        return 1 2>/dev/null || exit 1
        ;;
esac
export TARGET_HOME
# ---------------------------------------------------------------------------
# The server. ONE definition: it used to be hardcoded in five scripts, and a box
# move then means five edits, one of which gets missed. Must agree with
# app/bin/basicExports.sh.
#
# Override for a one-off without editing anything:
#   EC2_HOST=ec2-user@<other-box> EC2_KEY=~/_sslCerts/<key>.pem bash bin/<script>.sh
#
# ~ in EC2_KEY is not expanded by the shell through a variable; OpenSSH expands it
# itself for -i, which is why `scp -i ${EC2_KEY}` works.
# ---------------------------------------------------------------------------
export EC2_HOST="${EC2_HOST:-ec2-user@ec2-63-185-243-214.eu-central-1.compute.amazonaws.com}"
export EC2_KEY="${EC2_KEY:-~/_sslCerts/staronaut/aws_staronaut_gen.pem}"
export EC2_EXPORTS="${EC2_EXPORTS:-${TARGET_HOME}/exports}"

# ---------------------------------------------------------------------------
# resolveDbCreds
#
# Sets HOSTNAME / USER / PASSWORD / DATABASE for the DB helper scripts.
#
# They used to be scraped out of a config file with `grep "host: '"`. Locally
# that read configEnv.code.ts; on the server it read running/configs/configEnv.dev.js
# -- in BOTH homes, so a script run in ~/naTerenu_prod targeted the dev profile --
# and the compiled dev/prod lines are `host: process.env.DB_HOST || '...'`, which
# that grep does not match at all. On the server every DB script was broken.
#
# Precedence, highest first:
#   1. a real exported env var (DB_HOST/DB_USER/DB_PASSWORD/DB_NAME)
#   2. the same key in ${HOMEDIR}.env    <- where they live, laptop and server alike
# (-h/-u/-p/-d on the command line still override both, in each script.)
# ---------------------------------------------------------------------------
envFileGet() {
    local key="${1}" file="${2}"
    [ -f "${file}" ] || return 1
    # only uncommented KEY=... lines; last wins; strip one layer of quotes
    sed -n "s/^[[:space:]]*${key}=//p" "${file}" 2>/dev/null \
        | tail -1 \
        | sed -e "s/^[\"']//" -e "s/[\"']$//"
}

resolveDbCreds() {
    local envFile="${HOMEDIR%/}/.env"

    HOSTNAME="${DB_HOST:-$(envFileGet DB_HOST     "${envFile}")}"
    USER="${DB_USER:-$(envFileGet DB_USER         "${envFile}")}"
    PASSWORD="${DB_PASSWORD:-$(envFileGet DB_PASSWORD "${envFile}")}"
    DATABASE="${DB_NAME:-$(envFileGet DB_NAME     "${envFile}")}"
    # Optional DB_PORT: the mysql client and mysqldump read MYSQL_TCP_PORT, so every
    # script picks it up without a -P of its own.
    local port="${DB_PORT:-$(envFileGet DB_PORT "${envFile}")}"
    [ -n "${port}" ] && export MYSQL_TCP_PORT="${port}"

    # Fail loudly rather than handing mysql an empty -h/-u and letting it try
    # something unintended.
    local missing=""
    [ -n "${HOSTNAME}" ] || missing="${missing} DB_HOST"
    [ -n "${USER}" ]     || missing="${missing} DB_USER"
    [ -n "${PASSWORD}" ] || missing="${missing} DB_PASSWORD"
    [ -n "${DATABASE}" ] || missing="${missing} DB_NAME"
    if [ -n "${missing}" ]; then
        echo "ERROR: could not resolve database credentials:${missing}" >&2
        echo "       looked at: exported env, then ${envFile}" >&2
        return 1
    fi
    return 0
}

alias l='ls -l'
alias la='ls -lA'
alias ld='ls -ld */'
alias ll='ls -alF'
alias ls='ls --color=auto'
alias ltr='ls -ltr'
