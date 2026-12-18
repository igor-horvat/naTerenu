#/bin/bash
# set -xv
# printf '\33c\e[3J'
# clear

# Laptop-side paths for the app tree's scripts (exports, checks). The SERVER-side
# deploy scripts of the two static sites have their own basic*Exports.sh, which
# derive the environment from the home they run in.
BASIC_APP_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." 2>/dev/null && pwd)"
export HOMEDIR="${BASIC_APP_ROOT}"
export HOMELIBRARYDIR="${BASIC_APP_ROOT}/src/library"
export HOMEGUIDEAPPDIR="${BASIC_APP_ROOT}/src/naTerenuApp"
export HOMEGUIDESERVERDIR="${BASIC_APP_ROOT}/src/naTerenuSrv"
export HOMEGUIDEWEBDIR="${BASIC_APP_ROOT}/src/naTerenuWeb"

# ---------------------------------------------------------------------------
# TARGET picks the server home: dev (DEFAULT -- forgetting it must never ship to
# the live site) or prod. Same rule and same default as api/bin/basicExports.sh;
# the API's exportVersionToAWSgen.sh exports it when it chains these scripts.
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
# The server. ONE definition per repo half, and it MUST agree with
# api/bin/basicExports.sh: if the two disagree, the three archives of one release
# land in two different places and the server-side deploy cannot find them.
# Override for a one-off: EC2_HOST=ec2-user@<box> EC2_KEY=~/_sslCerts/<key>.pem
# ---------------------------------------------------------------------------
export EC2_HOST="${EC2_HOST:-ec2-user@ec2-63-185-243-214.eu-central-1.compute.amazonaws.com}"
export EC2_KEY="${EC2_KEY:-~/_sslCerts/staronaut/aws_staronaut_gen.pem}"
export EC2_EXPORTS="${EC2_EXPORTS:-${TARGET_HOME}/exports}"

alias l='ls -l'
alias la='ls -lA'
alias ld='ls -ld */'
alias ll='ls -alF'
alias ls='ls --color=auto'
alias ltr='ls -ltr'
alias du1='du -h --max-depth=1'
alias du2='du -h -d 1'
