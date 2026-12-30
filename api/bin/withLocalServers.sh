#!/bin/bash
# ---------------------------------------------------------------------------
# RUN A CHECK AGAINST LOCAL SERVERS, IN THE FOREGROUND, AND STOP THEM AFTER (task 13). Starts what is not running yet:
# the API from dist/ (`node dist/main`, code profile, 5190 or API_PORT) and, when asked, the previews of the built front ends; runs
# the command; then stops ONLY what it started. Nothing outlives the call -- for a run (an agent's, or yours) that must
# leave no server behind.
#
#   bash bin/withLocalServers.sh [--site] [--app] [--srv] [--klub] [--metro] -- <command ...>
#     --site   the site's preview on 4974  (app/src/naTerenuWeb: npm run build:code first)
#     --app    the app's web build on 4975 (app/src/naTerenuApp: npm run build:web first)
#     --srv    our console's preview on 4973 (app/src/naTerenuSrv: npm run build:code first): our admin's screens
#     --klub   the clubs' console's preview on 4976 (app/src/naTerenuSrv: npm run build:klub:code first; task 75): the board's
#     --metro  the app's Metro on 8095, the code as it is now, no build (task 35, for ../app/bin/webShot.mjs): what
#              `npm run web` serves, without its --web (which opens a browser window); the first bundle takes a minute
#
#   bash bin/withLocalServers.sh -- bash bin/e2eTask13.sh
#   bash bin/withLocalServers.sh --site --app --klub -- bash bin/e2eTask13ui.sh
#
# Each server's output goes to /tmp/nt-local-<port>.out (the API's real log is logs/<YYYYMM>/<date>.log). Exits with the
# command's exit code. Code profile only (the API refuses to start on a server without its secrets anyway).
#
# API_PORT=<port> (task 30; the code profile's own variable, configEnv.code.ts, and bin/rehearsal.sh's): the API on that
# port instead of 5190, a second one beside a local API that keeps 5190. Exported to the API and to <command>. The
# e2eTask scripts and the built front ends (--site / --app / --srv / --klub) still call 5190 (hosts.ts LOCAL.api), so run them
# without it; a command that takes the address (`curl`, API=http://localhost:<port> bash bin/CheckMemberResponses.sh) can.
# ---------------------------------------------------------------------------
cd "$(dirname "${0}")/.." || exit 1
export API_PORT="${API_PORT:-5190}"
API_DIR="$(pwd)"
APP_DIR="${API_DIR}/../app/src"
WANT_SITE=0; WANT_APP=0; WANT_SRV=0; WANT_KLUB=0; WANT_METRO=0
while [ $# -gt 0 ]; do
    case "$1" in
        --site) WANT_SITE=1 ;; --app) WANT_APP=1 ;; --srv) WANT_SRV=1 ;; --klub) WANT_KLUB=1 ;; --metro) WANT_METRO=1 ;;
        --) shift; break ;;
        *) echo "usage: $0 [--site] [--app] [--srv] [--klub] [--metro] -- <command ...>" >&2; exit 2 ;;
    esac
    shift
done
[ $# -gt 0 ] || { echo "usage: $0 [--site] [--app] [--srv] [--klub] [--metro] -- <command ...>" >&2; exit 2; }

listening(){ lsof -nP -iTCP:"$1" -sTCP:LISTEN -t 2>/dev/null | head -1; }
STARTED_PORTS=()
start(){ # port dir command...
    local port=$1 dir=$2; shift 2
    if [ -n "$(listening "$port")" ]; then echo "== $port already answers: using it"; return 0; fi
    echo "== starting $port: $*"
    (cd "$dir" && exec "$@") > "/tmp/nt-local-$port.out" 2>&1 &
    STARTED_PORTS+=("$port")
    for _ in $(seq 1 120); do [ -n "$(listening "$port")" ] && return 0; sleep 0.5; done
    echo "ERROR: nothing listens on $port after 60 s (see /tmp/nt-local-$port.out)" >&2; return 1
}
stop_all(){
    for port in "${STARTED_PORTS[@]}"; do
        local pids; pids=$(lsof -nP -iTCP:"$port" -sTCP:LISTEN -t 2>/dev/null)
        [ -n "$pids" ] && kill $pids 2>/dev/null
        echo "== stopped $port"
    done
    sleep 1
    for port in "${STARTED_PORTS[@]}"; do
        local pids; pids=$(lsof -nP -iTCP:"$port" -sTCP:LISTEN -t 2>/dev/null)
        [ -n "$pids" ] && kill -9 $pids 2>/dev/null
    done
}
trap stop_all EXIT INT TERM

[ -f "${API_DIR}/dist/main.js" ] || { echo "ERROR: no dist/ -- npm run build first" >&2; exit 1; }
start "${API_PORT}" "${API_DIR}" node dist/main || exit 1
for _ in $(seq 1 60); do curl -s -o /dev/null -w '%{http_code}' "http://localhost:${API_PORT}/api/v1/check" 2>/dev/null | grep -q 200 && break; sleep 0.5; done
[ "${WANT_SITE}" = "1" ] && { start 4974 "${APP_DIR}/naTerenuWeb" npm run preview || exit 1; }
[ "${WANT_APP}" = "1" ] && { start 4975 "${APP_DIR}/naTerenuApp" npm run preview:web || exit 1; }
[ "${WANT_SRV}" = "1" ] && { start 4973 "${APP_DIR}/naTerenuSrv" npm run preview || exit 1; }
[ "${WANT_KLUB}" = "1" ] && { start 4976 "${APP_DIR}/naTerenuSrv" npm run preview:klub || exit 1; }
[ "${WANT_METRO}" = "1" ] && { start 8095 "${APP_DIR}/naTerenuApp" env CI=1 EXPO_PUBLIC_APP_ENV=coding npx expo start --port 8095 --clear || exit 1; }

"$@"
