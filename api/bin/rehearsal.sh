#!/bin/bash
# ---------------------------------------------------------------------------------------------------------------------------
# THE REHEARSAL (task 27; ../docs/REHEARSAL.md is the written script it follows, R0-R37): PLAN §3 and §4 walked from start to
# end through the API, as ONE STORY -- a new club, "NK Proba", from its request to its export -- on a FRESH naTerenu_code,
# with the local API and MAIL ONLY LOGGED (the code profile; MAIL_SEND is forced to 0, PUSH_SEND=0). Each step's result is
# recorded (R<n>.<k>); RECORD=1 writes them into ../docs/REHEARSAL.md between its two markers.
#
#   bash bin/rehearsal.sh               # build, a throwaway MySQL with a fresh naTerenu_code + the demo seed, the API, the walk
#   RECORD=1 bash bin/rehearsal.sh      # ... and write the results into ../docs/REHEARSAL.md
#   SKIP_BUILD=1 ...                    # use dist/ as it is (after `npm run build`)
#   KEEP=1 ...                          # keep the work dir (/tmp/naterenu-rehearsal.*) also when everything passed
#   API_PORT=5199 ...                   # its API on another port, beside a local API that keeps 5190 (the code profile's
#                                       # API_PORT, task 30: the same variable bin/withLocalServers.sh honours)
#
# YOUR LOCAL DATABASE IS NOT TOUCHED: the script starts ITS OWN MySQL (mysqld --initialize-insecure in its work dir, port
# 3399, the time-zone tables loaded, log_bin_trust_function_creators on), builds naTerenu_code there with
# bin/createDBAndUser.sh + bin/createTablesInDB.sh (the demo seed included: its logins are read from the seed's output, used
# for this run and deleted with it) + bin/saveProceduresInDB.sh, and starts the API from dist/ on API_PORT (5190) against it, with
# UPLOADS_DIR in the work dir (your api/uploads/ is not touched either) and JOBS=0 -- the jobs worker's steps are run BY HAND
# here (POST /admin/jobs/run), in the order the story needs them. Everything it started is stopped on the way out (also on
# Ctrl+C); the MySQL data dir is deleted. Port 5190 must be free (stop `npm run start:dev` first, or give the rehearsal
# API_PORT=<another free port>). ~4-6 minutes.
# The API's log is the usual logs/<YYYYMM>/<date>.log: the mailed links are read from the lines this run appended.
# Exit 0 = every check passed.
# ---------------------------------------------------------------------------------------------------------------------------
set -u
HERE="$(cd "$(dirname "$0")/.." && pwd)"       # api/
DOC="${HERE}/../docs/REHEARSAL.md"
source "${HERE}/bin/basicExports.sh" || exit 1
if [ "${ON_SERVER}" = "1" ] || [ "${DEPLOY_ENV}" != "code" ]; then
    echo "ERROR: the rehearsal runs in the local code profile only (it builds a throwaway database)." >&2; exit 1
fi
cd "${HERE}" || exit 1
for t in curl jq node unzip openssl lsof; do command -v $t >/dev/null 2>&1 || { echo "ERROR: $t not found" >&2; exit 1; }; done
# The API's port: API_PORT, as the code profile reads it (configEnv.code.ts); unset or empty = 5190. Exported to the API below.
API_PORT="${API_PORT:-5190}"; V1="http://localhost:${API_PORT}/api/v1"
RUN_ID=$(date +%s)
RUNDIR="$(mktemp -d /tmp/naterenu-rehearsal.XXXXXX)"
TMP="${RUNDIR}/tmp"; OUT="${RUNDIR}/files"; mkdir -p "${TMP}" "${OUT}"
RESULTS="${RUNDIR}/results.txt"; : > "${RESULTS}"
START_TS=$(date +%s)
SCRATCH_PORT=3399; SCRATCH="${RUNDIR}/mysql"
API_PID=""; FAIL=0; PASS=0; DONE=""

cleanup() {
    [ -n "${API_PID}" ] && kill "${API_PID}" 2>/dev/null
    local p; p=$(lsof -nP -iTCP:${API_PORT} -sTCP:LISTEN -t 2>/dev/null); [ -n "$p" ] && [ -n "${API_PID}" ] && kill $p 2>/dev/null
    if [ -f "${SCRATCH}/mysqld.pid" ]; then
        mysqladmin --no-defaults -u root --protocol=TCP -h 127.0.0.1 -P "${SCRATCH_PORT}" shutdown 2>/dev/null \
            || kill "$(cat "${SCRATCH}/mysqld.pid")" 2>/dev/null
        for _ in $(seq 1 30); do [ -f "${SCRATCH}/mysqld.pid" ] || break; sleep 1; done
    fi
    sleep 1
    [ -n "${API_PID}" ] && kill -9 "${API_PID}" 2>/dev/null
    wait 2>/dev/null
    rm -rf "${SCRATCH}"          # the throwaway MySQL's data (and the demo logins in seed.txt) always go
    rm -f "${RUNDIR}/seed.txt"
    if [ "${FAIL}" = "0" ] && [ "${KEEP:-0}" != "1" ] && [ -n "${DONE}" ]; then rm -rf "${RUNDIR}"; else echo "  (the work dir is kept: ${RUNDIR})"; fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM

# ---- recording ----------------------------------------------------------------------------------------------------------
STEP=""; N=0
clean() { printf '%s' "$1" | tr '|\n' '/ ' | cut -c1-300; }
section() { STEP="$1"; N=0; echo; echo "== $1  $2"; echo "## $1|$2" >> "${RESULTS}"; }
ok()  { N=$((N + 1)); PASS=$((PASS + 1)); echo "  ok    ${STEP}.${N}  $1"; echo "${STEP}.${N}|ok|$(clean "$1")" >> "${RESULTS}"; }
no()  { N=$((N + 1)); FAIL=$((FAIL + 1)); echo "  FAIL  ${STEP}.${N}  $1  -- got: ${STATUS:-} ${BODY:0:400}"; echo "${STEP}.${N}|FAIL|$(clean "$1") -- got: $(clean "${STATUS:-} ${BODY:0:200}")" >> "${RESULTS}"; }
die() { echo "ERROR: $*" >&2; exit 1; }

# ---- HTTP (as the e2e scripts) --------------------------------------------------------------------------------------------
STATUS=""; BODY=""; PROOF=""
req() { local m=$1 p=$2 t=$3 b=${4:-}; local o
  if [ -n "$b" ]; then o=$(curl -s -w '\n%{http_code}' -X "$m" "${V1}$p" -H 'Content-Type: application/json' ${t:+-H "Authorization: Bearer $t"} ${PROOF:+-H "X-Reauth-Proof: $PROOF"} --data "$b")
  else o=$(curl -s -w '\n%{http_code}' -X "$m" "${V1}$p" ${t:+-H "Authorization: Bearer $t"} ${PROOF:+-H "X-Reauth-Proof: $PROOF"}); fi
  STATUS=$(echo "$o" | tail -1); BODY=$(echo "$o" | sed '$d'); }
# upload PATH TOKEN FILE [more curl -F args]
upload() { local p=$1 t=$2 f=$3; shift 3; local o
  o=$(curl -s -w '\n%{http_code}' -X POST "${V1}$p" ${t:+-H "Authorization: Bearer $t"} ${PROOF:+-H "X-Reauth-Proof: $PROOF"} -F "file=@$f" "$@")
  STATUS=$(echo "$o" | tail -1); BODY=$(echo "$o" | sed '$d'); }
# fetch PATH TOKEN OUTFILE [METHOD] [JSON] -> a file (a PDF, an Excel, a ZIP)
fetch() { local p=$1 t=$2 f=$3 m=${4:-GET} b=${5:-}
  if [ -n "$b" ]; then STATUS=$(curl -s -o "$f" -w '%{http_code}' -X "$m" "${V1}$p" -H 'Content-Type: application/json' ${t:+-H "Authorization: Bearer $t"} --data "$b")
  else STATUS=$(curl -s -o "$f" -w '%{http_code}' -X "$m" "${V1}$p" ${t:+-H "Authorization: Bearer $t"}); fi
  BODY=$(head -c 200 "$f" 2>/dev/null | tr -d '\0'); }
j() { echo "$BODY" | jq -r "$1" 2>/dev/null; }
expect() { local want=$2; [ "$want" = 200 ] && [ "$STATUS" = 201 ] && want=201; [ "$want" = 201 ] && [ "$STATUS" = 200 ] && want=200
  if [ "$STATUS" = "$want" ] && { [ -z "${3:-}" ] || [ "$(j "$3")" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
expectCode() { if [ "$STATUS" = "$2" ] && echo "$BODY" | grep -q "$3"; then ok "$1"; else no "$1 (want $2 $3)"; fi; }
check() { if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="'$2' (want '$3')"; no "$1"; fi; }
# the database (the throwaway one): for what a person cannot see -- a ciphertext, a mail's receivers, an id
Q() { MYSQL_PWD="${DBPW}" mysql --no-defaults --default-character-set=utf8mb4 --protocol=TCP -h 127.0.0.1 -P "${SCRATCH_PORT}" -u "${DBUSER}" "${DBNAME}" -N -B -e "$1" 2>/dev/null; }
LOG="${HERE}/logs/$(date +%Y%m)/$(date +%Y-%m-%d).log"
LOG0=0
newlog() { tail -n +$((LOG0 + 1)) "${LOG}" 2>/dev/null; }
lastLink() { newlog | grep "kind=$1 links:" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
PW='Proba2026x'
E() { echo "reh27-${RUN_ID}-$1@example.com"; }
devOf() { printf '%s' "reh27-${RUN_ID}-$1-000000000000000000000000" | cut -c1-36; }
login() { req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"$(devOf "$3")\",\"DeviceInfo\":\"rehearsal\",\"AppVersion\":\"0.0.1\",\"AppName\":\"${4:-naterenu}\"}"; TOKEN=$(j '.Token // empty'); }
account() { req POST /user/signup "" "{\"Email\":\"$(E "$1")\",\"Password\":\"${PW}\",\"Name\":\"$2\",\"Surname\":\"$3\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"
  req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E "$1")" "${PW}" "$1"; }
inviteSignup() { local b="{\"Name\":\"$2\",\"Surname\":\"$3\",\"Password\":\"${PW}\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"${4:+,\"Relation\":\"$4\"}}"
  req POST "/invites/$1/signup" "" "$b"; if [ "$STATUS" = 429 ]; then echo "      (invitation sign-ups are throttled: waiting 61 s)"; sleep 61; req POST "/invites/$1/signup" "" "$b"; fi; }
uidOf() { Q "SELECT UserID FROM Users WHERE Email='$(E "$1")'"; }
proofOf() { local keep="${PROOF}"; PROOF=""; req POST /user/reauth "$1" "{\"Password\":\"$2\"}"; local p; p=$(j '.Proof // .ReauthProof // empty'); PROOF="${keep}"; echo "$p"; }
runJob() { local b="{\"Step\":\"$1\"${2:+,\"AsOf\":\"$2\"}}" i
  for i in $(seq 1 20); do PROOF=""; req POST /admin/jobs/run "${ADM}" "$b"
    if [ "$STATUS" = 406 ] && echo "$BODY" | grep -q 4690; then ADM_PROOF=$(proofOf "${ADM}" "${ADMIN_PW}"); PROOF="${ADM_PROOF}"; req POST /admin/jobs/run "${ADM}" "$b"; PROOF=""; fi
    [ "$STATUS" = 406 ] && echo "$BODY" | grep -q 118603 && { sleep 1; continue; }; break; done; }
day() { node -e 'const d=new Date(Date.now()+Number(process.argv[1])*86400000);console.log(d.toLocaleDateString("sv-SE",{timeZone:"Europe/Zagreb"}))' -- "$1"; }
# pickDay FROM TO STEP WEEKDAY... -> the first Zagreb day at offset FROM..TO (STEP 1 / -1) on one of the weekdays (0 Sunday .. 6 Saturday)
pickDay() { node -e '
const [from, to, step, ...days] = process.argv.slice(1).map(Number);
for (let i = from; step > 0 ? i <= to : i >= to; i += step) {
  const s = new Date(Date.now() + i * 86400000).toLocaleDateString("sv-SE", { timeZone: "Europe/Zagreb" });
  if (days.includes(new Date(s + "T12:00:00Z").getUTCDay())) { console.log(s); break; }
}' -- "$@"; }
# waitFor QUERY WANT [SECS]: a worker kicked by a request runs on its own -- wait until the database says it is done
waitFor() { local i; for i in $(seq 1 "${3:-60}"); do [ "$(Q "$1")" = "$2" ] && return 0; sleep 1; done; return 1; }
mailsTo() { Q "SELECT COUNT(*) FROM MailLog WHERE Kind='$1' AND ToMail='$2' AND MailLogID > ${MAIL0}"; }
TODAY=$(day 0); YEAR=${TODAY:0:4}; PERIOD="${TODAY:0:4}${TODAY:5:2}"

# ===========================================================================================================================
echo "Na Terenu rehearsal -- $(date '+%Y-%m-%d %H:%M %Z'), version $(cat "${HERE}/../APPVERSION.txt"), DB version $(cat "${HERE}/mysql/currentDBversion.txt")"
echo "  work dir ${RUNDIR}"
lsof -nP -iTCP:${API_PORT} -sTCP:LISTEN >/dev/null 2>&1 && die "port ${API_PORT} is in use -- stop the local API first (lsof -nP -iTCP:${API_PORT} -sTCP:LISTEN), or run with API_PORT=<a free port>"
lsof -nP -iTCP:${SCRATCH_PORT} -sTCP:LISTEN >/dev/null 2>&1 && die "port ${SCRATCH_PORT} is in use"
if [ "${SKIP_BUILD:-0}" != "1" ]; then
    echo "-- npm run build"; npm run build > "${RUNDIR}/build.log" 2>&1 || die "the build failed: ${RUNDIR}/build.log"
fi
[ -f dist/main.js ] || die "no dist/main.js (npm run build)"

echo "-- a throwaway MySQL on ${SCRATCH_PORT} (its data in ${SCRATCH}, deleted at the end)"
MYSQLD=$(command -v mysqld || echo /usr/local/mysql/bin/mysqld); [ -x "${MYSQLD}" ] || die "no mysqld"
MYBASE="$(cd "$(dirname "${MYSQLD}")/.." && pwd)"
mkdir -p "${SCRATCH}"
"${MYSQLD}" --no-defaults --initialize-insecure --basedir="${MYBASE}" --datadir="${SCRATCH}/data" > "${SCRATCH}/init.log" 2>&1 \
    || die "mysqld --initialize-insecure failed: ${SCRATCH}/init.log"
"${MYSQLD}" --no-defaults --basedir="${MYBASE}" --datadir="${SCRATCH}/data" --port="${SCRATCH_PORT}" --bind-address=127.0.0.1 \
    --socket="${SCRATCH}/mysql.sock" --mysqlx=0 --pid-file="${SCRATCH}/mysqld.pid" --log-error="${SCRATCH}/error.log" \
    --log-bin-trust-function-creators=1 --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci > /dev/null 2>&1 &
for _ in $(seq 1 60); do mysql --no-defaults -u root --protocol=TCP -h 127.0.0.1 -P "${SCRATCH_PORT}" -e 'SELECT 1' >/dev/null 2>&1 && break; sleep 1; done
mysql --no-defaults -u root --protocol=TCP -h 127.0.0.1 -P "${SCRATCH_PORT}" -e 'SELECT 1' >/dev/null 2>&1 || die "the throwaway MySQL did not start: ${SCRATCH}/error.log"
mysql_tzinfo_to_sql /usr/share/zoneinfo 2>/dev/null | mysql --no-defaults -u root --protocol=TCP -h 127.0.0.1 -P "${SCRATCH_PORT}" mysql 2>/dev/null
export DB_HOST=127.0.0.1 DB_PORT="${SCRATCH_PORT}"
resolveDbCreds || die "no database settings in .env"
DBUSER="${USER}"; DBPW="${PASSWORD}"; DBNAME="${DATABASE}"
[ "${DBNAME}" = "naTerenu_code" ] || die "the code profile's database is expected to be naTerenu_code (got ${DBNAME})"
ADMIN_ARGS="-u root --protocol=TCP -P ${SCRATCH_PORT}" bash bin/createDBAndUser.sh > "${RUNDIR}/createdb.txt" 2>&1 \
    || die "createDBAndUser.sh failed: ${RUNDIR}/createdb.txt"
echo "-- a fresh ${DBNAME}: the schema, the default data, the demo seed (bin/createTablesInDB.sh), the procedures"
bash bin/saveProceduresInDB.sh > "${RUNDIR}/procs0.txt" 2>&1 || true      # the seed calls procs: they must exist first
printf 'YES\n' | bash bin/createTablesInDB.sh > "${RUNDIR}/seed.txt" 2>&1 || die "createTablesInDB.sh failed: ${RUNDIR}/seed.txt"
bash bin/saveProceduresInDB.sh > "${RUNDIR}/procs.txt" 2>&1 || die "saveProceduresInDB.sh failed: ${RUNDIR}/procs.txt"
grep -q "Na Terenu demo logins" "${RUNDIR}/seed.txt" || die "the demo seed did not load: ${RUNDIR}/seed.txt"
ADMIN_PW=$(awk '$1=="admin@naterenu.test" {print $2}' "${RUNDIR}/seed.txt" | head -1)
[ -n "${ADMIN_PW}" ] || die "no demo password for admin@naterenu.test"
DBVER=$(Q "SELECT ConfigValue FROM AppConfig WHERE ConfigKey='db_version'" 2>/dev/null)

echo "-- the API from dist/ on ${API_PORT} (the code profile, mail only logged, JOBS=0, UPLOADS_DIR in the work dir)"
LOG0=$(wc -l < "${LOG}" 2>/dev/null || echo 0); LOG0=${LOG0// /}
( export API_PORT DB_HOST=127.0.0.1 DB_PORT="${SCRATCH_PORT}" MAIL_SEND=0 PUSH_SEND=0 JOBS=0 UPLOADS_DIR="${RUNDIR}/uploads"; exec node dist/main ) > "${RUNDIR}/api.out" 2>&1 &
API_PID=$!
for _ in $(seq 1 90); do curl -s -o /dev/null -w '%{http_code}' "${V1}/check" 2>/dev/null | grep -q 200 && break; sleep 1; done
curl -s -o /dev/null -w '%{http_code}' "${V1}/check" | grep -q 200 || die "the API did not start: ${RUNDIR}/api.out"
[ -f "${LOG}" ] || die "no API log at ${LOG}"
MAIL0=0

# ===========================================================================================================================
section R0 "Prije početka: baza, API, provjera zdravlja"
req GET /check ""; expect "GET /check answers: the database answers; the jobs worker is off here (JOBS=0), so ok is false" 200 '.api == "ok" and .db == "ok" and .jobs == "off" and (.daily | IN("ok","late"))'
req GET /check/health ""; check "GET /check/health is 503 with the timer off -- the uptime check would mail" "$STATUS $(j .jobs)" "503 off"
APPV=$(cat "${HERE}/../APPVERSION.txt"); DBV=$(cat mysql/currentDBversion.txt)
req GET /health ""; expect "GET /health (public, no token): ok, the code profile, version ${APPV} (read from package.json at runtime), the database up at DB version ${DBV} -- those six fields and no one's name or address" 200 "(keys == [\"config\",\"db\",\"ok\",\"schema\",\"time\",\"version\"]) and .ok == true and .config == \"code\" and .version == \"${APPV}\" and .db == true and .schema == ${DBV} and (.time | endswith(\"Z\")) and (tostring | test(\"@\") | not)"
req GET /docs-json ""; expect "the API's documentation (Swagger, open on the laptop only) names the same version, ${APPV}" 200 ".info.version == \"${APPV}\""
check "a fresh ${DBNAME} at DB version $(cat mysql/currentDBversion.txt), the demo seed loaded" "$(Q "SELECT COUNT(*) FROM Clubs WHERE ShortName IN ('NK Primjer','KK Primjer')")" "2"
check "the time-zone tables answer (event times are Zagreb's wall clock)" "$(Q "SELECT CONVERT_TZ('2026-07-01 12:00:00','Europe/Zagreb','UTC')")" "2026-07-01 10:00:00"
login "admin@naterenu.test" "${ADMIN_PW}" adm; ADM=$TOKEN
[ -n "${ADM}" ] && ok "our admin signs in (the demo seed's account)" || no "our admin's login"
ADM_PROOF=$(proofOf "${ADM}" "${ADMIN_PW}")
# Maintenance on for a moment (the console's switch; the password asked): /health stays open, an ordinary route is refused.
PROOF="${ADM_PROOF}"; req PUT /admin/flags "${ADM}" '{"MaintenanceEnabled":1}'; PROOF=""; expect "our admin turns maintenance ON (behind the password)" 200 '.maintenance.enabled == true'
req GET /health ""; expect "in maintenance GET /health still answers, with no token: ok, the database up" 200 '.ok == true and .db == true'
req GET /user/profile/me "${ADM}"; check "... while an ordinary route is refused with 503" "$STATUS" "503"
req PUT /admin/flags "${ADM}" '{"MaintenanceEnabled":0}'; expect "maintenance OFF again (no password needed to reopen)" 200 '.maintenance.enabled == false'
runJob s3-sweep; expect "a daily step run by hand finishes (s3-sweep)" 200 '.Status == "done"'
req GET /check ""; expect "GET /check now names the last finished daily step and when" 200 '.lastDailyStep.step == "s3-sweep" and (.lastDailyStep.finishedAt | test("Z$")) and .lastDailyStep.ageSeconds < 120 and .daily == "ok"'
# The socket's sign-in (task 32, weAndMe's handshake): bin/socketCheck.js speaks Socket.IO over Node's own WebSocket.
sock() { node "${HERE}/bin/socketCheck.js" "http://localhost:${API_PORT}" "$@" 2>/dev/null; }
check "the live socket lets a signed-in session in (auth: { token }, as the apps send it)" "$(sock auth "${ADM}")" "accepted"
check "... and refuses the same token in the URL (?token=: Apache would log it)" "$(sock query "${ADM}")" "refused"
check "... and a socket with no token" "$(sock none)" "refused"
login "admin@naterenu.test" "${ADMIN_PW}" adm-out; OUTTOK=$TOKEN
req POST /user/sessions/current/revoke "${OUTTOK}"; expect "a second session of our admin signs out" 201 '.SessionsRevoked == 1'
check "the signed-out session's token is refused by the socket too" "$(sock auth "${OUTTOK}")" "refused"
# How long a sign-in lasts (task 38; api/CLAUDE.md "Sessions", the same in every app): the token's own exp - iat and its app.
life() { node -e 'try { const p = JSON.parse(Buffer.from(String(process.argv[1]).split(".")[1], "base64url")); console.log(`${p.exp - p.iat} ${p.app ?? "-"}`); } catch { console.log("unreadable"); }' "$1"; }
check "the phone app's sign-in (AppName naterenu: a phone and the app in a browser) lasts 30 days" "$(life "${ADM}")" "2592000 naterenu"
login "admin@naterenu.test" "${ADMIN_PW}" adm-srv srv; SRVTOK=$TOKEN
check "the console's (srv) keeps its hours: 4 in this code profile (8 on dev / prod), and it is not renewed" "$(life "${SRVTOK}")" "14400 srv"
req GET /refresh/token "${ADM}"; RENEWED=$(echo "$BODY" | tr -d '"')
check "a renewal (the app renews at every open) gives the phone 30 more days, the same session" "$(life "${RENEWED}") $(node -e 'const c = (t) => JSON.parse(Buffer.from(t.split(".")[1], "base64url")).jti; console.log(c(process.argv[1]) === c(process.argv[2]))' "${ADM}" "${RENEWED}")" "2592000 naterenu true"

# ===========================================================================================================================
section R1 "Zahtjev kluba i odobrenje (PLAN §3.1 koraci 1 i 3)"
account pres Petra Proba; PRES=$TOKEN; PRES_UID=$(uidOf pres)
[ -n "${PRES}" ] && ok "Petra makes an account and verifies her e-mail (the link from the log)" || no "Petra's account"
CLUB_OIB=99000001003
req GET "/club-requests/lookup/${CLUB_OIB}" "${PRES}"
expect "the lookup by OIB finds the club in our copy of the RNO register: name, RNO number, address, legal form" 200 '.Found == 1 and (.Name | test("Zaprešić")) and .RnoNumber == "900100" and .LegalFormKey == "udruga"'
CLUB_NAME=$(j .Name)
# task 69: "Koji sport?" -- the sports list, and what each switches on (a football club: nothing beyond the basics)
req GET /clubs/sports "${PRES}"
expect "Koji sport?: the list (Nogomet a team sport, Tenis a racket sport with its six features, Ostalo last)" 200 '([.sports[] | select(.Code == "nogomet")][0].Kind == "team") and ([.sports[] | select(.Code == "tenis")][0].Kind == "racket") and (.sports[-1].Code == "ostalo") and ([.features[] | select(.kinds | index("racket"))] | length) == 6'
NOGOMET=$(j '[.sports[] | select(.Code == "nogomet")][0].SportID')
REQ="{\"Oib\":\"${CLUB_OIB}\",\"LegalName\":\"${CLUB_NAME}\",\"ShortName\":\"NK Proba\",\"Address\":\"Ulica Sportova 1\",\"PostalCode\":\"10290\",\"City\":\"Zaprešić\",\"RnoNumber\":\"900100\",\"LegalForm\":\"udruga\",\"InVat\":0,\"ProfitTaxPayer\":0,\"Bookkeeping\":\"single\",\"FoundedYear\":1998,\"RoleClaimed\":\"president\",\"Sports\":[{\"SportID\":${NOGOMET}}]}"
req POST /club-requests "${PRES}" "${REQ}"; expect "she asks for the club as its president, with the tax profile and its sport (Nogomet)" 201 '.Status == "open" and .InRegistry == 1 and .Sports == 1'; REQID=$(j .RequestID)
req GET /club-requests "${PRES}"; expect "and sees her request waiting" 200 '.requests[0].Status == "open"'
req GET "/clubs/admin/requests/${REQID}" "${ADM}"; expect "our admin sees what was typed beside the register's row, and the sport asked for" 200 '.request.ClubStatus == "requested" and .registry.RnoNumber == "900100" and .sports[0].Code == "nogomet" and .sports[0].MedicalMonths == 12'
C=$(j .request.ClubID)
PROOF="${ADM_PROOF}"; req POST "/clubs/admin/requests/${REQID}/approve" "${ADM}"; PROOF=""; expectCode "approval without the signed DPA is refused (117024)" 406 117024
req POST "/clubs/admin/${C}/contracts" "${ADM}" "{\"Kind\":\"dpa\",\"Status\":\"signed\",\"SignedOn\":\"${TODAY}\",\"SignedByName\":\"Petra Proba\"}"; K=$(j .ContractID)
printf '%%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%%%EOF\n' > "${TMP}/dpa.pdf"
upload "/clubs/admin/contracts/${K}/file" "${ADM}" "${TMP}/dpa.pdf;type=application/pdf"; expect "the signed DPA's PDF is on the contract record" 201 '.Stored == 1'
req POST "/clubs/admin/requests/${REQID}/approve" "${ADM}"; expectCode "with the DPA, the approval still needs our admin's password again (the step-up, 46901)" 406 46901
PROOF="${ADM_PROOF}"; req POST "/clubs/admin/requests/${REQID}/approve" "${ADM}"; PROOF=""; expect "approved: the club is in SETUP, Petra is its president, its Nogomet section made with the default 12 months" 201 '.Status == "setup" and .Role == "president" and (.sections | length) == 1 and .sections[0].Sport == "Nogomet" and .sections[0].MedicalMonths == 12'
SEC=$(j .sections[0].SectionID)
req GET /clubs "${PRES}"; expect "Petra's clubs: NK Proba, president, setup" 200 "[.clubs[] | select(.ClubID == ${C})][0] | .Status == \"setup\" and .Roles == \"president\""
SLUG=$(Q "SELECT Slug FROM Clubs WHERE ClubID=${C}")

# ===========================================================================================================================
section R2 "Porezni profil (§3.1 korak 2)"
req GET "/clubs/${C}" "${PRES}"; expect "the plain case: an udruga outside VAT, single-entry -- the books offered, no fiscal notice" 200 '.tax.PlainCase == 1 and .tax.OffersBooks == 1 and .tax.FiscalNotice == 0'
req PUT "/clubs/${C}" "${PRES}" '{"Bookkeeping":"double"}'; req GET "/clubs/${C}" "${PRES}"; expect "double-entry: the books are not offered" 200 '.tax.OffersBooks == 0'
req PUT "/clubs/${C}" "${PRES}" '{"Bookkeeping":"single","InVat":1}'; req GET "/clubs/${C}" "${PRES}"; expect "in VAT: every money screen carries the fiscal notice" 200 '.tax.FiscalNotice == 1'
req PUT "/clubs/${C}" "${PRES}" '{"InVat":0}'; req GET "/clubs/${C}" "${PRES}"; expect "back to the plain case (the pilot's, question 14)" 200 '.tax.PlainCase == 1 and .tax.FiscalNotice == 0'

# ===========================================================================================================================
section R3 "Podaci kluba, račun, sportovi, tereni (§3.1 korak 4)"
IBAN="HR1210010051863000160"
req PUT "/clubs/${C}" "${PRES}" "{\"LegalName\":\"NOGOMETNI KLUB PROBA ZAPREŠIĆ\",\"RegistryNumber\":\"21001234\",\"ActivityCode\":\"93.12\",\"ContactEmail\":\"$(E klub)\"}"
expect "the name exactly as the bank has it, the Registar udruga number, the activity code, the contact" 200
req POST "/clubs/${C}/bank-accounts" "${PRES}" "{\"Iban\":\"${IBAN}\",\"BankName\":\"Proba banka\",\"HolderName\":\"NK PROBA ZAPRESIC\",\"IsDefault\":1,\"OpeningBalance\":100000,\"OpeningDate\":\"${YEAR}-01-01\"}"
expectCode "the IBAN needs the password again (the step-up, 46901)" 406 46901
req POST "/clubs/${C}/bank-accounts" "${PRES}" "{\"Iban\":\"${IBAN}\",\"BankName\":\"Proba banka\",\"HolderName\":\"NK PROBA ZAPRESIC\",\"IsDefault\":1,\"OpeningBalance\":100000,\"OpeningDate\":\"${YEAR}-01-01\",\"Password\":\"${PW}\"}"
expect "with it: the default account (the slips' IBAN), opening 1.000,00 on 1 January" 201 '.BankAccountID > 0'; BANKACC=$(j .BankAccountID)
req GET "/clubs/${C}" "${PRES}"; expect "the sport from the request is the club's section (Nogomet, a team sport: the Pravilnik's class IIC, 12 months)" 200 "(.sections | length) == 1 and .sections[0].SectionID == ${SEC} and .sections[0].SportCode == \"nogomet\" and .sections[0].SportKind == \"team\" and .sections[0].MedicalMonths == 12"
check "a football club is offered the team's matches only (Postavke kluba › Moduli: Utakmice, task 79), no racket module" "$(j '[.features[].Feature] | join(",")')" "matches"
req POST "/clubs/${C}/sections" "${PRES}" "{\"SportID\":${NOGOMET}}"; expectCode "one active section per sport (117028)" 406 117028
req PUT "/clubs/${C}/features/courts" "${PRES}" '{"Enabled":0}'; expectCode "a module its sports do not offer cannot be switched (118036)" 406 118036
req PUT "/clubs/${C}/sections/${SEC}" "${PRES}" "{\"SportID\":${NOGOMET},\"MedicalMonths\":12}"; expect "the sport with its medical class: 12 months (editable, 1 to 24)" 200 ".SectionID == ${SEC} and .MedicalMonths == 12"
req POST "/clubs/${C}/places" "${PRES}" '{"Name":"Glavni teren","Address":"Ulica Sportova 1","Kind":"field"}'; expect "a field" 201 '.PlaceID > 0'; FIELD=$(j .PlaceID)
req POST "/clubs/${C}/places" "${PRES}" '{"Name":"Školska dvorana","Kind":"hall"}'; expect "and a hall" 201 '.PlaceID > 0'

# ===========================================================================================================================
section R4 "Uprava: tajnica, blagajnik, osoba za zaštitu djece (§3.1 korak 5)"
req POST "/clubs/${C}/roles/invite" "${PRES}" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\"}"; expectCode "the secretary's role (OIBs, medical certificates) needs the president's password again (46901)" 406 46901
req POST "/clubs/${C}/roles/invite" "${PRES}" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"${PW}\"}"; expect "with it, the president invites the secretary by e-mail" 201
T=$(lastLink club_role_invite invite); [ -n "$T" ] && ok "the invitation's link is in the mail (logged only)" || no "no invitation link"
inviteSignup "$T" Tanja Proba; expect "Tanja sets a password on the link: the role attaches (the link proves the address)" 201
login "$(E taj)" "${PW}" taj; TAJ=$TOKEN
req POST "/clubs/${C}/roles/invite" "${PRES}" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\"}"; expectCode "the treasurer's role (the money) needs it too (46901)" 406 46901
req POST "/clubs/${C}/roles/invite" "${PRES}" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"${PW}\"}"; T=$(lastLink club_role_invite invite)
inviteSignup "$T" Boris Proba; login "$(E blag)" "${PW}" blag; BLAG=$TOKEN
req GET /clubs "${BLAG}"; expect "the treasurer has his role" 200 "[.clubs[] | select(.ClubID == ${C})][0].Roles == \"treasurer\""
req PUT "/clubs/${C}/safeguarding" "${PRES}" "{\"UserID\":$(uidOf taj)}"; expectCode "naming the safeguarding contact (the reports, the kept copies) needs the password (46901)" 406 46901
req PUT "/clubs/${C}/safeguarding" "${PRES}" "{\"UserID\":$(uidOf taj),\"Password\":\"${PW}\"}"; expect "with it, the secretary is named the safeguarding contact" 200 '(.SafeguardingName | test("Tanja"))'
req GET "/clubs/${C}/checklist" "${PRES}"; expect "the checklist: club data and the board are green" 200 '([.lines[] | select(.Key == "clubData" or .Key == "board") | .State] | unique) == ["done"]'

# ===========================================================================================================================
section R5 "Sezona, grupe, treneri (§3.1 korak 6, §4.1 korak 1)"
req POST "/clubs/${C}/seasons" "${TAJ}" "{\"Name\":\"2026/27\",\"StartDate\":\"2026-08-01\",\"EndDate\":\"2027-07-31\"}"; expect "the season 2026/27 (current)" 201 '.IsCurrent == 1'; SEASON=$(j .SeasonID)
req POST "/clubs/${C}/groups" "${TAJ}" "{\"Name\":\"U9\",\"SectionID\":${SEC},\"BornFrom\":\"2017-01-01\",\"BornTo\":\"2018-12-31\",\"PlaceID\":${FIELD},\"TakesNewMembers\":1}"; G9=$(j .GroupID)
req POST "/clubs/${C}/groups" "${TAJ}" "{\"Name\":\"U11\",\"SectionID\":${SEC},\"BornFrom\":\"2015-01-01\",\"BornTo\":\"2016-12-31\",\"PlaceID\":${FIELD},\"TakesNewMembers\":1}"; G11=$(j .GroupID)
req POST "/clubs/${C}/groups" "${TAJ}" "{\"Name\":\"U13\",\"SectionID\":${SEC},\"BornFrom\":\"2013-01-01\",\"BornTo\":\"2014-12-31\",\"PlaceID\":${FIELD},\"TakesNewMembers\":0}"; G13=$(j .GroupID)
[ -n "$G9" ] && [ -n "$G11" ] && [ -n "$G13" ] && ok "three groups with their age limits and the field: U9, U11, U13" || no "the groups"
req POST "/clubs/${C}/roles/invite" "${TAJ}" "{\"Email\":\"$(E tren)\",\"Role\":\"coach\",\"GroupIDs\":[${G11},${G13}]}"; expect "the secretary invites a coach for U11 and U13 -- no password: a coach's role opens no money and no certificates" 201; T=$(lastLink club_role_invite invite)
inviteSignup "$T" Toni Trener; login "$(E tren)" "${PW}" tren; TREN=$TOKEN
req POST "/clubs/${C}/roles/invite" "${TAJ}" "{\"Email\":\"$(E tren2)\",\"Role\":\"coach\",\"GroupIDs\":[${G9}]}"; T=$(lastLink club_role_invite invite)
inviteSignup "$T" Iva Trenerica; login "$(E tren2)" "${PW}" tren2; TREN2=$TOKEN
req GET "/clubs/${C}/groups" "${TREN}"; expect "the coach sees his groups: U11 and U13" 200 '([.groups[]?.Name] | sort) == ["U11","U13"]'

# ===========================================================================================================================
section R6 "Uvoz članova iz Excela (§3.1 korak 7, §4.1 korak 3)"
SAMPLE="${HERE}/docs/samples/clanovi-primjer.xlsx"
upload "/clubs/${C}/imports" "${TAJ}" "${SAMPLE}"; expect "the secretary uploads the club's Excel: the columns are guessed from the Croatian headers" 201 '.BatchID > 0 and .Rows == 24'
B=$(j .BatchID); MAPPING=$(echo "$BODY" | jq -c .mapping)
req POST "/imports/${B}/dry-run" "${TAJ}" "{\"Mapping\":${MAPPING}}"
expect "the dry run: 24 rows = 19 new, 2 duplicates, 3 wrong (a bad OIB, an impossible date, a group the club does not have)" 201 '.counts.New == 19 and .counts.Duplicate == 2 and .counts.Wrong == 3'
FP=$(j .Fingerprint)
check "the dry run wrote no member" "$(Q "SELECT COUNT(*) FROM ClubMembers WHERE ClubID=${C}")" "0"
req POST "/imports/${B}/apply" "${TAJ}" "{\"Fingerprint\":\"${FP}\"}"; expect "apply: one transaction" 201
check "19 members in, numbered 1-19, their OIBs encrypted" "$(Q "SELECT CONCAT(COUNT(*),'/',MIN(MemberNo),'-',MAX(MemberNo),'/',SUM(OibEnc IS NOT NULL AND OibEnc LIKE 'v%'),'/',SUM(OibEnc REGEXP '^[0-9]{11}\$')) FROM ClubMembers WHERE ClubID=${C}")" "19/1-19/$(Q "SELECT SUM(OibEnc IS NOT NULL) FROM ClubMembers WHERE ClubID=${C}")/0"
check "nothing was sent by the import" "$(Q "SELECT COUNT(*) FROM MailLog WHERE Kind IN ('member_invite','slip','announcement') AND ToMail LIKE '%example.com' AND ToMail NOT LIKE 'reh27-%'")" "0"
upload "/clubs/${C}/imports" "${TAJ}" "${SAMPLE}"; B2=$(j .BatchID); M2=$(echo "$BODY" | jq -c .mapping)
req POST "/imports/${B2}/dry-run" "${TAJ}" "{\"Mapping\":${M2}}"; expect "the same file again: nothing new" 201 '.counts.New == 0'
# the story's own members, typed in (the mother's and the father's contacts as the club has them)
req POST "/clubs/${C}/members" "${TAJ}" "{\"Name\":\"Luka\",\"Surname\":\"Proba\",\"BirthDate\":\"2015-05-05\",\"Sex\":\"m\",\"JoinedDate\":\"2024-09-01\",\"Address\":\"Ilica 13\",\"PostalCode\":\"10000\",\"City\":\"Zagreb\",\"GroupIDs\":[${G11}],\"Contacts\":[{\"Name\":\"Marta Proba\",\"Relation\":\"mother\",\"Email\":\"$(E mama)\",\"Phone\":\"+385911112222\",\"IsPayer\":1},{\"Name\":\"Tomo Proba\",\"Relation\":\"father\",\"Email\":\"$(E tata)\"}]}"
expect "Luka Proba typed in (U11) with his mother's and father's contacts: member no. 20" 201 '.MemberNo == 20'; LUKA=$(j .MemberID)
req POST "/clubs/${C}/members" "${TAJ}" "{\"Name\":\"Filip\",\"Surname\":\"Kodić\",\"BirthDate\":\"2016-03-03\",\"Sex\":\"m\",\"JoinedDate\":\"2025-09-01\",\"GroupIDs\":[${G11}],\"Contacts\":[{\"Name\":\"Stipe Kodić\",\"Relation\":\"father\",\"Phone\":\"+385913334444\"}]}"
expect "Filip Kodić, whose father has no e-mail at the club (a letter with a code)" 201 '.MemberNo == 21'; FILIP=$(j .MemberID)
req GET "/clubs/${C}/members?GroupID=${G11}" "${TREN}"; expect "the coach's roster: his group, no OIB, no address" 200 '(.members | length) >= 2 and ([.members[] | has("OibEnc") or has("Oib") or has("Address")] | any | not)'
fetch "/clubs/${C}/members/export?Format=pdf&Date=${TODAY}" "${TAJ}" "${OUT}/popis-clanova.pdf"
check "the statutory members list (čl. 12) as a PDF for a day" "${STATUS} $(head -c 4 "${OUT}/popis-clanova.pdf")" "200 %PDF"

# ===========================================================================================================================
section R7 "Prije nego što roditelji išta dobiju, pa aktivacija (§3.1 koraci 10 i 11)"
req POST "/clubs/${C}/members/invites" "${TAJ}" "{\"MemberIDs\":[${LUKA},${FILIP}]}"
expect "the invitation batch in setup: Luka's mother and father queued (Filip's father has no e-mail: skipped), PREPARED" 201 '.summary.Queued == 2 and .summary.Skipped == 1 and .summary.Prepared == 1'
runJob member-invites
check "the worker sends nothing while the club is in setup: both wait, no token" "$(Q "SELECT CONCAT(SUM(Status='queued'),'/',SUM(TokenHash IS NULL)) FROM MemberInvites WHERE ClubID=${C}")" "2/2"
req GET "/clubs/${C}/members/invites/preview?Seen=1" "${PRES}"; expect "the board sees what the parents will get: the mail and the letter" 200 '(.mail.Subject | length) > 0 and (.letter.Link | contains("/p/"))'
req GET "/clubs/${C}/fees/slips/sample" "${PRES}"; expect "and a sample slip (a made-up Luka H., the club's real IBAN)" 200 '(tostring | contains("HR1210010051863000160"))'
req GET "/clubs/${C}/checklist" "${PRES}"; expect "every ● line is green: it may go active" 200 '.Blocking == 0 and .CanGoActive == 1'
check "in setup nothing went to a parent: no invitation, slip or reminder mail" "$(Q "SELECT COUNT(*) FROM MailLog WHERE Kind IN ('member_invite','slip','fee_reminder','announcement','payment_confirmation') AND ToMail LIKE 'reh27-${RUN_ID}-%'")" "0"
req POST "/clubs/${C}/go-active" "${PRES}"; expect "the president goes active" 201 '.Status == "active"'

# ===========================================================================================================================
section R8 "Pozivnice i kodovi: mama, tata, baka na jednom djetetu (§3.2)"
account tata Tomo Proba; TATA=$TOKEN; account baka Barica Proba; BAKA=$TOKEN; account kod Stipe Kodić; KOD=$TOKEN
runJob member-invites; waitFor "SELECT COUNT(*) FROM MemberInvites WHERE ClubID=${C} AND (Status='queued' OR (Status='pending' AND TokenHash IS NULL))" 0; sleep 1
TOKENS=$(newlog | grep "kind=member_invite links:" | grep -oE "/invite/[0-9a-fA-F-]{36}" | sed 's#/invite/##')
check "active: the two queued invitations go out by themselves (mails, logged only)" "$(echo "${TOKENS}" | grep -c .)" "2"
T=""; for t in ${TOKENS}; do req GET "/invites/$t" ""; [ "$(j .Email)" = "$(E mama)" ] && { T=$t; break; }; done
expect "the mother's link (the site's page): 'NK Proba vas je povezao s članom Luka P.', no account yet" 200 '.Kind == "member" and .Children == "Luka P." and .EmailHasAccount == 0 and .Relation == "mother"'
inviteSignup "$T" Marta Proba mother; expect "Marta sets a password on the link: the claim attaches (the link proves the address)" 201 '.Attached == 1'
login "$(E mama)" "${PW}" mama; MAMA=$TOKEN
req GET /members/mine "${MAMA}"; expect "the mother sees Luka in NK Proba, level full" 200 "[.members[] | select(.MemberID == ${LUKA})][0].Level == \"full\""
LUKAP=$(j "[.members[] | select(.MemberID == ${LUKA})][0].PersonID")
req GET /members/invites/received "${TATA}"; ID=$(j '.received[0].InviteID')
expect "the father already has an account: the app shows 'NK Proba: Luka P.' (an alert, nothing attaches unasked)" 200 '.received[0].MemberName == "Luka P."'
req POST "/members/invites/${ID}/decide" "${TATA}" '{"Accept":1}'; expect "he confirms: a second guardian of the same child" 201 ".MemberID == ${LUKA} and .PersonID == ${LUKAP}"
req POST /persons/invites "${MAMA}" "{\"Email\":\"$(E baka)\",\"Relation\":\"grandmother\",\"ChildIDs\":[${LUKAP}]}"; expect "the mother invites the grandmother: pratnja (helper)" 201 '.Level == "helper"'
req GET /persons/invites/received "${BAKA}"; req POST "/persons/invites/$(j '.received[0].InviteID')/decide" "${BAKA}" '{"Accept":1}'; expect "the grandmother accepts" 201 '.Attached == 1'
req GET "/persons/${LUKAP}" "${TATA}"; expect "Luka's adults: mother, father (full), grandmother (helper) -- names and relations, never a contact" 200 '([.adults[] | "\(.Relation):\(.Level)"] | sort) == ["father:full","grandmother:helper","mother:full"] and ([.adults[] | has("Email") or has("Phone")] | any | not)'
fetch "/clubs/${C}/members/claim-letters" "${TAJ}" "${OUT}/pisma.pdf" POST "{\"MemberIDs\":[${FILIP}]}"
CODE=$(node bin/pdfClaimCodes.js "${OUT}/pisma.pdf" 2>/dev/null | head -1)
[ "${STATUS}" = 201 ] && [ ${#CODE} = 11 ] && ok "the letter for Filip's father: a PDF with his code and its QR" || no "the claim letter (${CODE})"
req POST /members/claim/check "${KOD}" "{\"Code\":\"${CODE}\"}"; expect "the father types the code: the child's name and date of birth, to check" 201 '.claim.Name == "Filip" and (.claim.BirthDate | startswith("2016-03-03"))'
req POST /members/claim "${KOD}" "{\"Code\":\"${CODE}\",\"As\":\"guardian\",\"Relation\":\"father\"}"; expect "he confirms: the code claims the child" 201 ".MemberID == ${FILIP}"
req POST /members/claim "${TATA}" "{\"Code\":\"${CODE}\",\"As\":\"guardian\",\"Relation\":\"father\"}"; expectCode "a second use is refused: the code is dead (117548)" 406 117548
req GET "/members/mine/${LUKA}" "${BAKA}"; expect "the grandmother sees only what a helper may (name, club, groups)" 200 '(.member | has("Address") | not) and (.member | has("BirthDate") | not)'

# ===========================================================================================================================
section R9 "Upisnica kluba i privole (§3.3)"
FORM="{\"Open\":1,\"IntroText\":\"Dobro došli u NK Proba!\",\"Purposes\":[\"photos_internal\",\"social_media\"],\"RulesText\":\"1. Dolazimo na vrijeme.\",\"PublicPage\":1,\"Questions\":[{\"Kind\":\"text\",\"Label\":\"Prethodni klub\"}],\"OpenGroupIDs\":[${G9},${G11}]}"
req PUT "/clubs/${C}/signup-form" "${TAJ}" "${FORM}"; expect "the secretary opens the sign-up form: one question, two consents asked, U9 and U11 take new members" 200
req GET "/public/clubs/${SLUG}" ""; expect "the club's public page (no account): its name, sports, the groups that take new members -- never a member" 200 '(tostring | test("NK Proba")) and (tostring | test("Luka|Marta|Filip") | not)'
req GET "/public/clubs/${SLUG}/signup-form" ""; expect "the form opens without an account; its consent texts are marked as drafts" 200 '(tostring | test("photos_internal"))'
account upis Sanja Upisić; UPIS=$TOKEN
CONS='"Consents":{"Notice":1,"Rules":1,"Purposes":{"photos_internal":1,"social_media":0}}'
req POST "/signup/${SLUG}/requests" "${UPIS}" "{\"Who\":\"child\",\"Name\":\"Ana\",\"Surname\":\"Upisić\",\"BirthDate\":\"2017-04-04\",\"Sex\":\"f\",\"Relation\":\"mother\",\"GroupID\":${G9},\"Answers\":[],${CONS}}"
expect "a mother sends the form for her daughter (U9), photos inside the club yes, social media no" 201 '.RequestID > 0'; R1=$(j .RequestID)
req POST "/signup-requests/${R1}/decide" "${BLAG}" '{"Action":"approve"}'; expectCode "the treasurer does not decide (117002)" 403 117002
req POST "/signup-requests/${R1}/decide" "${TAJ}" '{"Action":"approve"}'; expect "the secretary approves into U9: the next member number, already claimed" 201 '.Status == "approved" and .MemberNo == 22'
ANA=$(Q "SELECT MemberID FROM ClubMembers WHERE ClubID=${C} AND MemberNo=22")
check "the consents are rows (append-only) with the text's version and who signed" "$(Q "SELECT CONCAT(COUNT(*),'/',SUM(Given),'/',SUM(TextVersion<>'')) FROM MemberConsents WHERE MemberID=${ANA}")" "4/3/4"
req POST "/members/mine/${ANA}/consents" "${UPIS}" '{"Items":[{"Purpose":"photos_internal","Given":0}],"AppName":"naterenu","Locale":"hr"}'; expect "☰ Privole: she revokes the photos -- a new row, nothing edited" 201
check "five rows now, the newest says no" "$(Q "SELECT CONCAT(COUNT(*),'/',(SELECT Given FROM MemberConsents WHERE MemberID=${ANA} AND Purpose='photos_internal' ORDER BY ConsentID DESC LIMIT 1)) FROM MemberConsents WHERE MemberID=${ANA}")" "5/0"

# ===========================================================================================================================
section R10 "Članarina, obračun, uplatnice (§4.3, §4.4)"
# the due day three days back (1-28), so that R13's reminders "as of" +10 days are the 'after' step on any day of the month (it was
# the 15th: from the 26th the run reached the warning step, before the 12th not yet the reminder; found on 2026-12-27, task 77)
DUEDAY=$(node -e 'console.log(Math.min(28, Math.max(1, Number(process.argv[1].slice(8, 10)) - 3)))' -- "${TODAY}")
PLAN="{\"SeasonID\":${SEASON},\"Name\":\"Trenarina\",\"IncomeType\":\"training\",\"AmountCents\":3500,\"Rhythm\":\"monthly\",\"Months\":[],\"DueDay\":${DUEDAY},\"GroupIDs\":[${G9},${G11}]}"
req POST "/clubs/${C}/fees/plans" "${TAJ}" "${PLAN}"; expectCode "the secretary does not make fee plans (117002)" 403 117002
req POST "/clubs/${C}/fees/plans" "${BLAG}" "${PLAN}"; expect "the treasurer: Trenarina U9/U11, 35,00 monthly, due on day ${DUEDAY} of the month, income type training" 201 '.FeePlanID > 0'; PL=$(j .FeePlanID)
req POST "/fees/members/${FILIP}/rules" "${BLAG}" "{\"Kind\":\"discount\",\"FeePlanID\":${PL},\"Percent\":20,\"Reason\":\"sibling\"}"; expect "a 20 % sibling discount for Filip" 201
req POST "/clubs/${C}/fees/runs" "${BLAG}" "{\"Period\":\"${PERIOD}\"}"; expect "the charge run's draft for this month" 201 '.RunID > 0'; RUNID=$(j .RunID)
req GET "/fees/runs/${RUNID}" "${BLAG}"; expect "the draft lists U11 with Filip's discount (28,00)" 200 "[.lines[] | select(.MemberID == ${FILIP})][0].AmountCents == 2800"
req POST "/fees/runs/${RUNID}/issue" "${BLAG}"; expect "issued: the charges are owed and their slips are made" 201 '.Slips > 0'
CHL=$(Q "SELECT ChargeID FROM Charges WHERE MemberID=${LUKA} AND Status='open' LIMIT 1"); REF=$(Q "SELECT Reference FROM Charges WHERE ChargeID=${CHL}")
[[ "${REF}" =~ ^20-${PERIOD}-[0-9]+[0-9]$ ]] && ok "Luka's reference: HR01 ${REF} (member-period-plan + MOD11INI)" || { BODY="${REF}"; no "the reference"; }
runJob slip-mails; waitFor "SELECT COUNT(*) FROM Slips WHERE ClubID=${C} AND MailState IN ('queued','sending')" 0
check "THE SLIPS' MAIL: one per payer and child -- the mother and the father (every guardian pays unless one is named), never the grandmother" "$(mailsTo slip "$(E mama)") $(mailsTo slip "$(E tata)") $(mailsTo slip "$(E baka)")" "1 1 0"
ST=""; for t in $(newlog | grep "kind=slip links:" | grep -oE "/u/[0-9a-fA-F-]{36}" | sed 's#/u/##'); do req GET "/public/slips/$t" ""; [ "$(j .slip.Member)" = "Luka P." ] && { ST=$t; break; }; done
req GET "/fees/mine/charges/${CHL}/slip" "${MAMA}"; expect "\"Plati\": the amount, the IBAN, HR01 and the reference, the barcode" 200 '.slip.State == "open" and .copy.Iban == "HR1210010051863000160" and .copy.Model == "HR01" and (.barcode.Path | length) > 100'
req GET "/fees/mine/charges/${CHL}/slip" "${BAKA}"; expectCode "the grandmother (not a payer) gets no slip (117302)" 403 117302
req GET "/public/slips/${ST}" ""; expect "the slip by link (/u/<token>) opens with no account" 200 '.slip.State == "open"'
fetch "/fees/mine/charges/${CHL}/slip/pdf" "${MAMA}" "${OUT}/uplatnica.pdf"; check "the HUB-3A slip as a PDF" "${STATUS} $(head -c 4 "${OUT}/uplatnica.pdf")" "200 %PDF"
if [ "$(uname)" = "Darwin" ] && command -v swift >/dev/null 2>&1; then
    D=$(swift bin/decodeSlipPdf.swift "${OUT}/uplatnica.pdf" 2>/dev/null | head -1)
    echo "$D" | grep -q "HRVHUB30" && echo "$D" | grep -q "${REF}" && ok "its PDF417 read back by macOS's own reader: HRVHUB30 ... HR01 ${REF}" || { BODY="$D"; no "the barcode read back"; }
fi

# ===========================================================================================================================
section R11 "Bankovni izvadak: uvoz i uparivanje (§4.5)"
FREF=$(Q "SELECT Reference FROM Charges WHERE MemberID=${FILIP} AND Status='open' LIMIT 1")
ntry() { printf '<Ntry><Amt Ccy="EUR">%s</Amt><CdtDbtInd>%s</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>%s</Dt></BookgDt><AcctSvcrRef>REH%s%02d</AcctSvcrRef><NtryDtls><TxDtls><RltdPties><%s><Nm>%s</Nm></%s></RltdPties><RmtInf><Ustrd>%s</Ustrd>%s</RmtInf></TxDtls></NtryDtls></Ntry>\n' \
    "$1" "$2" "${TODAY}" "${RUN_ID}" "$3" "$([ "$2" = CRDT ] && echo Dbtr || echo Cdtr)" "$4" "$([ "$2" = CRDT ] && echo Dbtr || echo Cdtr)" "$5" \
    "$([ -n "$6" ] && echo "<Strd><CdtrRefInf><Tp><CdOrPrtry><Cd>SCOR</Cd></CdOrPrtry></Tp><Ref>$6</Ref></CdtrRefInf></Strd>")"; }
{
  echo '<?xml version="1.0" encoding="UTF-8"?>'
  echo '<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02"><BkToCstmrStmt><GrpHdr><MsgId>REH27</MsgId></GrpHdr><Stmt><Id>REH27-1</Id><ElctrncSeqNb>1</ElctrncSeqNb>'
  echo "<FrToDt><FrDtTm>${TODAY}T00:00:00</FrDtTm><ToDtTm>${TODAY}T23:59:59</ToDtTm></FrToDt><Acct><Id><IBAN>${IBAN}</IBAN></Id><Ccy>EUR</Ccy></Acct>"
  echo "<Bal><Tp><CdOrPrtry><Cd>OPBD</Cd></CdOrPrtry></Tp><Amt Ccy=\"EUR\">1000.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>${TODAY}</Dt></Dt></Bal>"
  echo "<Bal><Tp><CdOrPrtry><Cd>CLBD</Cd></CdOrPrtry></Tp><Amt Ccy=\"EUR\">1520.70</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>${TODAY}</Dt></Dt></Bal>"
  ntry 35.00 CRDT 1 "MARTA PROBA" "Trenarina Luka" "HR01 ${REF}"           # exact: paid with no click
  ntry 28.00 CRDT 2 "STIPE KODIC" "Trenarina HR01 ${FREF} Filip" ""      # the reference typed into the text: exact too
  ntry 500.00 CRDT 3 "GRAD ZAPRESIC" "Potpora 2026" ""                   # not a fee: a grant
  ntry 42.30 DBIT 4 "HEP" "Struja listopad" ""                            # outgoing: a suggested expense
  echo '</Stmt></BkToCstmrStmt></Document>'
} > "${OUT}/izvadak.xml"
upload "/clubs/${C}/statements" "${BLAG}" "${OUT}/izvadak.xml"
expect "the camt.053 imported: 4 lines, LUKA'S AND FILIP'S FEES MATCHED WITH NO CLICK, a grant unmatched, an outgoing line; the balances add up" 201 '.LinesNew == 4 and .Matched == 2 and .Unmatched == 1 and .Outgoing == 1 and .BalanceOk == 1'
STMT=$(j .StatementID)
check "Luka's and Filip's charges are paid" "$(Q "SELECT GROUP_CONCAT(Status ORDER BY ChargeID) FROM Charges WHERE ChargeID IN (${CHL}, (SELECT ChargeID FROM Charges WHERE Reference='${FREF}' AND MemberID=${FILIP}))")" "paid,paid"
req GET "/fees/mine/${LUKA}" "${MAMA}"; expect "the mother sees \"Plaćeno\" at once" 200 "[.charges[] | select(.ChargeID == ${CHL}) | .Status] == [\"paid\"]"
req GET "/public/slips/${ST}" ""; expect "the slip's link now says paid (and shows no barcode)" 200 '.slip.State == "paid" and .barcode == null'
upload "/clubs/${C}/statements" "${BLAG}" "${OUT}/izvadak.xml"; expect "the same file again adds nothing" 201 '.Known == 1 and .LinesNew == 0'
GRANT=$(Q "SELECT TransactionID FROM BankTransactions WHERE StatementID=${STMT} AND AmountCents=50000")
req POST "/bank-lines/${GRANT}/not-fee" "${BLAG}" '{"Type":"grant","Note":"Grad Zaprešić, potpora 2026"}'; expect "the grant: not a fee -- a treasury income of type grant" 201

# ===========================================================================================================================
section R12 "Gotovina: blagajnik naplaćuje (§4.5 korak 5)"
MEMX=$(Q "SELECT m.MemberID FROM ClubMembers m JOIN Charges c ON c.MemberID=m.MemberID AND c.Status='open' WHERE m.ClubID=${C} AND m.MemberID NOT IN (${LUKA},${FILIP}) ORDER BY m.MemberNo LIMIT 1")
CHX=$(Q "SELECT ChargeID FROM Charges WHERE MemberID=${MEMX} AND Status='open' LIMIT 1"); AMX=$(Q "SELECT AmountCents FROM Charges WHERE ChargeID=${CHX}")
req POST "/fees/members/${MEMX}/cash" "${TAJ}" "{\"AmountCents\":${AMX},\"Allocations\":[{\"ChargeID\":${CHX},\"AmountCents\":${AMX}}],\"PayerName\":\"Roditelj\"}"; expectCode "the secretary does not take cash (117002)" 403 117002
req POST "/fees/members/${MEMX}/cash" "${BLAG}" "{\"AmountCents\":${AMX},\"Allocations\":[{\"ChargeID\":${CHX},\"AmountCents\":${AMX}}],\"PayerName\":\"Roditelj\"}"
expect "the treasurer records cash: the payment, the confirmation's number of the year" 201 '.PaymentID > 0 and (.ConfirmationNo // .Number // 0) >= 1'; PAYX=$(j .PaymentID)
fetch "/payments/${PAYX}/confirmation" "${BLAG}" "${OUT}/potvrda.pdf"; check "the confirmation of payment as a PDF (\"NACRT\", not an invoice)" "${STATUS} $(head -c 4 "${OUT}/potvrda.pdf")" "200 %PDF"
check "and its cash entry has an uplatnica number" "$(Q "SELECT COUNT(*) FROM TreasuryEntries WHERE PaymentID=${PAYX} AND CashDocNo IS NOT NULL")" "1"

# ===========================================================================================================================
section R13 "Opomene i njihova zaustavljanja (§4.6)"
CH2=$(Q "SELECT ChargeID FROM Charges WHERE MemberID IN (SELECT MemberID FROM ClubMembers WHERE ClubID=${C}) AND Status='open' ORDER BY ChargeID LIMIT 1")
M2X=$(Q "SELECT MemberID FROM Charges WHERE ChargeID=${CH2}")
D10=$(day 10)
req GET "/clubs/${C}/dunning?Day=${D10}" "${BLAG}"; expect "the preview 10 days on: the 'after' step is due for the open charges; the steps are the plan's defaults" 200 '([.steps[] | "\(.StepKey):\(.Days)"] == ["before:-3","after:7","warning:21","monthly:30"]) and .state.Stop == ""'
req POST "/fees/members/${M2X}/dunning-pause" "${BLAG}" "{\"Until\":\"$(day 40)\",\"Reason\":\"Socijalni slučaj\"}"; expect "a pause for one member (a reason only the board sees)" 201 '.PauseID > 0'
req GET "/clubs/${C}/dunning?Day=${D10}" "${BLAG}"; expect "the preview: that member PAUSED" 200 "[.preview[] | select(.MemberID == ${M2X}) | .Status] | all(. == \"paused\")"
req GET "/clubs/${C}/dunning?Day=$(day 12)" "${BLAG}"; expect "12 days on the last statement import is too old: EVERY ROW STOPPED, srv asks to import first" 200 '.state.Stop == "statementOld"'
runJob dunning "${D10}"; expect "the daily step 'dunning' as of +10 days runs" 200 '.Status == "done"'
check "it queued the 'after' reminder of Ana's open fee to her mother; nothing for the paused member" "$(Q "SELECT CONCAT(SUM(MemberID=${ANA} AND StepKey='after'), '/', SUM(MemberID=${M2X})) FROM DunningSent WHERE ClubID=${C}")" "1/0"
N1=$(Q "SELECT COUNT(*) FROM DunningSent WHERE ClubID=${C}")
runJob dunning "${D10}"; check "the step again the same day adds nothing (once per step)" "$(Q "SELECT COUNT(*) FROM DunningSent WHERE ClubID=${C}")" "${N1}"
runJob dunning-messages; waitFor "SELECT COUNT(*) FROM DunningSent WHERE ClubID=${C} AND State IN ('queued','sending')" 0
check "THE REMINDER GOES TO THE PAYERS ONLY: Ana's mother by mail (with the slip); never a child, never the grandmother" "$(mailsTo fee_reminder "$(E upis)")/$(Q "SELECT COUNT(*) FROM MailLog WHERE Kind='fee_reminder' AND ToMail='$(E baka)'")" "1/0"
Q "DELETE FROM JobRuns WHERE RunDate > CURDATE()" >/dev/null
req GET "/clubs/${C}/debtors" "${TAJ}"; expect "the secretary's debtors: names only (owes / doesn't)" 200 '.View == "owes"'
req GET "/clubs/${C}/debtors" "${TREN}"; expect "the coach's: the icon only, never an amount" 200 '.View == "icon" and (tostring | test("Cents") | not)'

# ===========================================================================================================================
section R14 "Tjedan treninga: raspored, dolazim / ne dolazim, prisutnost (§4.7, §4.8)"
SERIES="{\"Kind\":\"training\",\"Title\":\"Trening U11\",\"GroupIDs\":[${G11}],\"PlaceID\":${FIELD},\"StartLocal\":\"$(day -7) 17:00\",\"EndLocal\":\"$(day -7) 18:30\",\"MeetMinutes\":15,\"RepeatDays\":21,\"RepeatUntil\":\"$(day 30)\",\"RsvpOn\":1,\"RsvpDeadlineHours\":2,\"RsvpReasonNeeded\":1}"
req POST "/clubs/${C}/events" "${TREN}" "${SERIES}"; expect "the coach makes U11's weekly series: Monday, Wednesday, Friday 17:00 (Zagreb's clock), RSVP on" 201 '.EventID > 0'; EV=$(j .EventID)
NEXT=$(pickDay 1 7 1 1 3 5); PAST=$(pickDay 0 -6 -1 1 3 5); WED=$(pickDay 8 14 1 3)
req GET "/events/mine?From=${TODAY}&To=$(day 7)" "${MAMA}"; expect "the mother's Raspored: Luka's trainings this week (one row per occurrence and child)" 200 "[.events[] | select(.MemberID == ${LUKA})] | length >= 2"
req PUT "/events/${EV}/replies" "${MAMA}" "{\"Date\":\"${NEXT}\",\"MemberID\":${LUKA},\"Answer\":\"yes\"}"; expect "the mother: \"Dolazim\" for the next training" 200
req PUT "/events/${EV}/replies" "${BAKA}" "{\"Date\":\"${NEXT}\",\"MemberID\":${LUKA},\"Answer\":\"no\",\"Reason\":\"Kod bake\"}"; expect "the grandmother (pratnja) may answer RSVP too: \"Ne dolazim\" with a reason" 200
req PUT "/events/${EV}/replies" "${KOD}" "{\"Date\":\"${NEXT}\",\"MemberID\":${LUKA},\"Answer\":\"yes\"}"; expectCode "another child's parent may not answer for Luka (117712)" 403 117712
req GET "/events/${EV}?Date=${NEXT}" "${TREN}"; expect "the coach's list for that day: Luka not coming, with the reason" 200 "[.replies[]? | select(.MemberID == ${LUKA})][0].Answer == \"no\""
N0=$(Q "SELECT COUNT(*) FROM Notifications WHERE Type='event_cancelled' AND UserID=$(uidOf mama)")
req POST "/events/${EV}/cancel" "${TREN}" "{\"Scope\":\"one\",\"Date\":\"${WED}\",\"Reason\":\"Teren pod vodom\"}"; expect "cancel with one tap: \"Trening otkazan: teren pod vodom\"" 201
check "the group's adults are told at once (the mother's alert)" "$(Q "SELECT COUNT(*) - ${N0} FROM Notifications WHERE Type='event_cancelled' AND UserID=$(uidOf mama)")" "1"
req PUT "/events/${EV}/attendance" "${TREN}" "{\"Date\":\"${PAST}\",\"AllPresentAt\":\"$(date -u +%Y-%m-%dT%H:%M:%S.000Z)\",\"Marks\":[{\"MemberID\":${FILIP},\"Status\":\"absent\",\"TappedAt\":\"$(date -u +%Y-%m-%dT%H:%M:%S.000Z)\"}]}"
expect "attendance in two taps: \"Svi prisutni\", then Filip absent" 200 '.saved >= 1 or (.results | length) >= 1'
SHEET=$(Q "SELECT CONCAT(COUNT(*),'/',SUM(Status='absent')) FROM Attendance WHERE EventID=${EV} AND OccurDate='${PAST}' AND Kind='member'")
TAP=$(date -u +%Y-%m-%dT%H:%M:%S.000Z)
req PUT "/events/${EV}/attendance" "${TREN}" "{\"Date\":\"${PAST}\",\"Marks\":[{\"MemberID\":${FILIP},\"Status\":\"absent\",\"TappedAt\":\"${TAP}\"}]}"
req PUT "/events/${EV}/attendance" "${TREN}" "{\"Date\":\"${PAST}\",\"Marks\":[{\"MemberID\":${FILIP},\"Status\":\"absent\",\"TappedAt\":\"${TAP}\"}]}"
check "the same taps sent twice (a phone's offline queue) change nothing" "$(Q "SELECT CONCAT(COUNT(*),'/',SUM(Status='absent')) FROM Attendance WHERE EventID=${EV} AND OccurDate='${PAST}' AND Kind='member'")" "${SHEET}"
req GET "/members/${LUKA}/attendance" "${MAMA}"; expect "the mother sees Luka's attendance (her own child only)" 200
req GET "/members/${FILIP}/attendance" "${MAMA}"; expectCode "not another child's (117501)" 403 117501

# ===========================================================================================================================
section R15 "Svlačionica: pravila zaštite djece (§4.9)"
CONV=$(Q "SELECT ConversationID FROM Conversations WHERE ClubID=${C} AND SystemKey='group:${G11}'")
[ -n "${CONV}" ] && ok "U11's group conversation was made by the roster rule" || no "no U11 conversation"
check "its members: the coach, the mother and the father -- NOT the grandmother (pratnja has no chat)" \
    "$(Q "SELECT CONCAT(SUM(UserID=$(uidOf tren)),SUM(UserID=$(uidOf mama)),SUM(UserID=$(uidOf tata)),SUM(UserID=$(uidOf baka))) FROM ConversationMembers WHERE ConversationID=${CONV} AND LeftAt IS NULL")" "1110"
SECRET="Sutra trening u 17h, ponesite kopacke ${RUN_ID}"
req POST "/chat/conversations/${CONV}/messages" "${TREN}" "{\"Body\":\"${SECRET}\"}"; expect "the coach writes to U11" 201 '.MessageID > 0'; MSG=$(j .MessageID)
check "the text is stored ENCRYPTED (no plain text in the database)" "$(Q "SELECT (Body LIKE 'v%:%') AND (Body NOT LIKE '%kopacke%') FROM Messages WHERE MessageID=${MSG}")" "1"
req GET "/chat/conversations/${CONV}/messages" "${MAMA}"; expect "the mother reads it, opened" 200 "(tostring | contains(\"${SECRET}\"))"
req POST /chat/direct "${BAKA}" "{\"ClubID\":${C},\"UserID\":$(uidOf tren)}"; expectCode "the grandmother has no chat (117809)" 406 117809
req POST /chat/direct "${MAMA}" "{\"ClubID\":${C},\"UserID\":$(uidOf kod)}"; expectCode "parent ↔ parent only when the club allows it (117807)" 406 117807
req POST /chat/direct "${TREN}" "{\"ClubID\":${C},\"UserID\":$(uidOf mama)}"; expect "staff ↔ a parent: allowed" 201 '.ConversationID > 0'
req POST /chat/for-member "${TREN}" "{\"MemberID\":${LUKA}}"; expect "\"Poruka igraču i roditeljima\": a minor is never alone with an adult -- his guardians are in it" 201 '.ConversationID > 0'
PCONV=$(j .ConversationID)
check "the three-way holds the coach and both guardians" "$(Q "SELECT COUNT(*) FROM ConversationMembers WHERE ConversationID=${PCONV} AND LeftAt IS NULL AND UserID IN ($(uidOf tren),$(uidOf mama),$(uidOf tata))")" "3"
req GET "/chat/conversations/${CONV}/messages" "${ADM}"; check "our admin reads no conversation (no back door)" "${STATUS}" "403"
req POST "/chat/messages/${MSG}/report" "${MAMA}" '{"Reason":"inappropriate","Note":"Provjera prijave."}'; expect "a parent reports a message: it goes to the safeguarding contact" 201
req GET "/chat/safeguarding?ClubID=${C}" "${TAJ}"; expect "the safeguarding contact (the secretary) sees the report" 200 '(.reports | length) >= 1'
req DELETE "/chat/messages/${MSG}?ForEveryone=1" "${TREN}"; expect "the coach deletes it for everyone" 200
check "with a minor in the conversation, a copy is kept for 90 days for the safeguarding contact" "$(Q "SELECT COUNT(*) FROM MessageKept WHERE MessageID=${MSG} AND KeptUntil > NOW() + INTERVAL 80 DAY")" "1"
req GET "/chat/admin/clubs/${C}" "${ADM}"; expect "our admin sees counts only" 200 '(tostring | contains("kopacke") | not)'

# ===========================================================================================================================
section R16 "Obavijest (§4.10)"
o=$(curl -s -w '\n%{http_code}' -X POST "${V1}/clubs/${C}/announcements" -H "Authorization: Bearer ${TAJ}" -F "Title=Roditeljski sastanak" -F "Body=U ponedjeljak u 19:00 u svlačionici." -F "Scope=groups" -F "GroupIDs=${G11}" -F "ToParents=1" -F "Important=1")
STATUS=$(echo "$o" | tail -1); BODY=$(echo "$o" | sed '$d')
expect "the secretary to U11's parents, important" 201 '.announcement.AnnouncementID > 0 and .announcement.IsImportant == 1'; ANN=$(j .announcement.AnnouncementID)
runJob announcement-mails; waitFor "SELECT COUNT(*) FROM ClubAnnouncementRecipients WHERE AnnouncementID=${ANN} AND MailState IN ('queued','sending')" 0
check "the mail went to U11's adults (the grandmother as pratnja too), not to U9's mother" "$(mailsTo announcement "$(E mama)")$(mailsTo announcement "$(E baka)")$(mailsTo announcement "$(E upis)")" "110"
req POST "/club-announcements/${ANN}/seen" "${MAMA}"; expect "the mother opens it" 201
req GET "/club-announcements/${ANN}/seen-by" "${TAJ}"; expect "\"seen by\": the mother, by name -- never a contact" 200 '(tostring | test("Marta")) and (tostring | test("@") | not)'

# ===========================================================================================================================
section R17 "Liječnički pregledi i zapis uvida (§4.11, §5.8)"
req POST "/members/${LUKA}/medical" "${TAJ}" "{\"ExamDate\":\"$(day -340)\",\"GuardianConsent\":1}"; expect "the secretary records Luka's exam: only the date and the consent tick" 201
req GET "/medical/groups/${G11}" "${TREN}"; expect "the coach's roster: the 🩺 status (Luka's runs out within 30 days)" 200 "[.rows[]? // .members[]? | select(.MemberID == ${LUKA})][0].Status == \"expiring\""
req GET "/medical/groups/${G11}" "${BLAG}"; expect "the treasurer sees no health data" 200 '((.my.CanSee // 0) == 0)'
req GET "/members/${LUKA}/medical" "${BAKA}"; expectCode "the grandmother neither (117872)" 403 117872
req GET "/members/${LUKA}/medical" "${MAMA}"; expect "the mother sees her own child's dates" 200
check "every staff look is in the sensitive-data log (the coach's roster, the secretary's entry)" "$(Q "SELECT COUNT(DISTINCT ByUserID) >= 2 FROM SensitiveAccessLog WHERE ClubID=${C}")" "1"
req GET "/members/${LUKA}/sensitive-log" "${MAMA}"; expect "\"Tko je gledao\": the mother sees who looked at Luka's data" 200 '(tostring | test("Toni|Tanja"))'
req GET "/clubs/${C}/sensitive-log?From=$(day -1)&To=${TODAY}" "${PRES}"; expect "the president reads the club's log" 200
req GET "/clubs/${C}/sensitive-log?From=$(day -1)&To=${TODAY}" "${TAJ}"; expectCode "nobody else (117878)" 403 117878

# ===========================================================================================================================
section R18 "Registar trenera, upozorenja, posebno uvjerenje i zabrana (§4.12, §4.13)"
TONI=$(uidOf tren)
req PUT "/clubs/${C}/coaches/${TONI}" "${TAJ}" '{"Level":1,"InRegister":1,"RegisterNumber":"RSK-2026-0042","Pedagogical":0,"HasContract":1,"ContractFrom":"2025-09-01","BirthDate":"1995-04-04"}'
expect "the secretary enters Toni's profile: level 1, in the register" 200
req GET "/clubs/${C}/coaches" "${TAJ}"; expect "the warnings: a level 1 coach alone with under-16s; no criminal-record check -- they block nothing" 200 '(tostring | test("level1Alone")) and (tostring | test("noCheck"))'
PPROOF=$(proofOf "${PRES}" "${PW}")
PROOF=""; req POST "/clubs/${C}/background/checks" "${PRES}" "{\"UserID\":${TONI},\"ConsentOn\":\"$(day -20)\",\"RequestedOn\":\"$(day -19)\",\"IssuedOn\":\"$(day -10)\",\"Clear\":1}"
expectCode "the criminal-record check needs the step-up (46901)" 406 46901
PROOF="${PPROOF}"; req POST "/clubs/${C}/background/checks" "${PRES}" "{\"UserID\":${TONI},\"ConsentOn\":\"$(day -20)\",\"RequestedOn\":\"$(day -19)\",\"IssuedOn\":\"$(day -10)\",\"Clear\":1}"; PROOF=""
expect "the president records it: dates and \"uredno\" only" 201
req GET "/clubs/${C}/background" "${TAJ}"; expectCode "the secretary does not see it while the president's switch is off (117891)" 403 117891
TWO=$(uidOf tren2)
PROOF="${PPROOF}"; req POST "/clubs/${C}/background/bans" "${PRES}" "{\"UserID\":${TWO},\"Kind\":\"pending\"}"; PROOF=""
expect "a pending case for Iva: \"ne smije raditi s djecom\"" 201
check "IN THE SAME CALL she is out of U9 and its conversation" \
    "$(Q "SELECT CONCAT((SELECT COUNT(*) FROM GroupCoaches gc JOIN ClubRoles r ON r.ClubRoleID=gc.ClubRoleID WHERE r.UserID=${TWO} AND gc.GroupID=${G9}), '/', (SELECT COUNT(*) FROM ConversationMembers cm JOIN Conversations cv ON cv.ConversationID=cm.ConversationID WHERE cv.SystemKey='group:${G9}' AND cm.UserID=${TWO} AND cm.LeftAt IS NULL))")" "0/0"
req PUT "/clubs/${C}/groups/${G9}/coaches" "${TAJ}" "{\"Coaches\":[{\"ClubRoleID\":$(Q "SELECT ClubRoleID FROM ClubRoles WHERE UserID=${TWO} AND ClubID=${C} AND Role='coach'"),\"Kind\":\"main\"}]}"
expectCode "nobody puts her back (117895)" 406 117895
BAN=$(Q "SELECT BanID FROM ChildWorkBans WHERE ClubID=${C} AND LiftedAt IS NULL LIMIT 1")
PROOF="${PPROOF}"; req POST "/background/bans/${BAN}/lift" "${PRES}" '{"Reason":"case_closed"}'; PROOF=""; expect "the case closed: the president lifts the ban (the groups are given back by hand)" 201
check "every look and change of criminal-record data is in the log" "$(Q "SELECT COUNT(*) >= 3 FROM SensitiveAccessLog WHERE ClubID=${C} AND Kind='background'")" "1"

# ===========================================================================================================================
section R19 "Blagajna i obje knjige (§4.14)"
req GET "/clubs/${C}/treasury" "${BLAG}"; CASH=$(j '[.accounts[] | select(.Kind == "cash")][0].AccountID')
expect "Blagajna: the cash box and the bank account" 200 '(.accounts | length) >= 2'
req PUT "/clubs/${C}/treasury/accounts/${CASH}" "${BLAG}" "{\"OpeningCents\":20000,\"OpeningDate\":\"${YEAR}-01-01\"}"; expect "the cash box opens with 200,00 on 1 January" 200
req POST "/clubs/${C}/treasury/entries" "${BLAG}" "{\"AccountID\":${CASH},\"EntryDate\":\"${TODAY}\",\"Kind\":\"out\",\"AmountCents\":4500,\"Type\":\"equipment\",\"Description\":\"Lopte\",\"PartnerName\":\"Sport d.o.o.\",\"DocumentNo\":\"R-77\"}"
expect "a bill paid in cash: an isplatnica with the next number" 201; BILL=$(Q "SELECT MAX(EntryID) FROM TreasuryEntries WHERE ClubID=${C} AND Kind='out'")
fetch "/treasury/entries/${BILL}/document" "${BLAG}" "${OUT}/isplatnica.pdf"; check "the isplatnica as a PDF" "${STATUS} $(head -c 4 "${OUT}/isplatnica.pdf")" "200 %PDF"
check "the fees paid have their entries: the bank's (Luka, Filip), the cash payment's, the grant" "$(Q "SELECT COUNT(*) >= 4 FROM TreasuryEntries WHERE ClubID=${C} AND Status='booked' AND Kind='in'")" "1"
SUG=$(Q "SELECT EntryID FROM TreasuryEntries WHERE ClubID=${C} AND Status='suggested' LIMIT 1")
req PUT "/clubs/${C}/treasury/entries/${SUG}" "${BLAG}" '{"Type":"utilities","PartnerName":"HEP d.d.","DocumentNo":"10/2026"}'
[ "$STATUS" = 200 ] || req PUT "/clubs/${C}/treasury/entries/${SUG}" "${BLAG}" '{"Type":"other","PartnerName":"HEP d.d.","DocumentNo":"10/2026"}'
expect "the statement's outgoing line was a SUGGESTED expense: the treasurer gives it its type" 200
req GET "/clubs/${C}/treasury/books?From=${YEAR}-01-01&To=${YEAR}-12-31" "${BLAG}"; expect "the books' preview: both books' sums and the checks; the columns NOT confirmed by the accountant (Nacrt)" 200 '(tostring | test("\"Confirmed\":(0|false)")) and (tostring | test("\"Confirmed\":(1|true)") | not)'
fetch "/clubs/${C}/treasury/books/cash?Format=pdf&From=${YEAR}-01-01&To=${YEAR}-12-31" "${BLAG}" "${OUT}/knjiga-blagajne.pdf"
TXT=$(node bin/pdfText.js "${OUT}/knjiga-blagajne.pdf" 2>/dev/null | tr '\n' ' ')
[ "${STATUS}" = 200 ] && echo "${TXT}" | grep -qi "NACRT" && echo "${TXT}" | grep -qi "blagajn" && ok "knjiga blagajne as a PDF, \"NACRT\" until the accountant confirms the columns" || no "the cash book PDF"
fetch "/clubs/${C}/treasury/books/receipts?Format=xlsx&From=${YEAR}-01-01&To=${YEAR}-12-31" "${BLAG}" "${OUT}/knjiga-primitaka.xlsx"
check "knjiga primitaka i izdataka as Excel" "${STATUS} $(head -c 2 "${OUT}/knjiga-primitaka.xlsx")" "200 PK"
fetch "/clubs/${C}/treasury/books/cash?Format=pdf&From=${YEAR}-01-01&To=${YEAR}-12-31" "${TAJ}" "${OUT}/x.pdf"; check "the secretary gets no book (403)" "${STATUS}" "403"

# ===========================================================================================================================
section R20 "Anketa i odluka (§4.15)"
CLOSES=$(node -e 'console.log(new Date(Date.now()+48*3600000).toISOString().slice(0,19)+"Z")')
req POST "/clubs/${C}/polls" "${TAJ}" "{\"Question\":\"Termin roditeljskog sastanka?\",\"Options\":[\"Utorak 18:00\",\"Srijeda 18:00\"],\"Multiple\":0,\"Anonymous\":0,\"ResultsWhen\":\"closed\",\"ClosesAt\":\"${CLOSES}\",\"Scope\":\"club\",\"GroupIDs\":[],\"ToParents\":1,\"ToPlayers\":1}"
expect "the secretary asks the club a poll (one recipient per account; pratnja left out)" 201 '.poll.PollID > 0'; POLL=$(j .poll.PollID)
req GET "/polls/${POLL}" "${MAMA}"; expect "every poll says: \"Anketa: savjetodavno, nije odluka kluba\"" 200 '(.notice.hr | test("savjetodavno, nije odluka kluba"))'
OPT=$(j '.options[0].OptionID')
req PUT "/polls/${POLL}/answer" "${MAMA}" "{\"OptionIDs\":[${OPT}]}"; expect "the mother answers -- once, as herself" 200
req PUT "/polls/${POLL}/answer" "${MAMA}" "{\"OptionIDs\":[${OPT}]}"; expectCode "a second answer is refused (117969)" 406 117969
req GET "/polls/${POLL}" "${BAKA}"; check "the grandmother (pratnja) is not asked" "${STATUS}" "403"
req POST "/clubs/${C}/decisions" "${PRES}" "{\"Body\":\"board\",\"SessionDate\":\"${TODAY}\",\"Session\":\"1. sjednica UO\",\"Title\":\"Termin sastanka\",\"Text\":\"Roditeljski sastanak u utorak u 18:00.\",\"Visibility\":\"members\",\"PollID\":${POLL}}"
expect "the president enters a decision: number 1/${YEAR} of the register" 201 '.decision.Number == 1'; DEC=$(j .decision.DecisionID)
req PUT "/decisions/${DEC}" "${PRES}" '{"Title":"Promijenjeno"}'; expectCode "a decision is never edited (117979)" 406 117979
req GET /decisions/mine "${MAMA}"; expect "members read the published decisions (☰ › Odluke)" 200 "(tostring | test(\"Termin sastanka\"))"

# ===========================================================================================================================
section R21 "Obveze (§4.16)"
req POST "/clubs/${C}/obligations/refresh" "${PRES}"; expect "Obveze filled from the club's data and the calendar of the law" 201
req GET "/clubs/${C}/obligations" "${PRES}"; expect "the president's list: missing medical certificates, members without an OIB or a birth date, Iva's missing criminal-record check, the annual report" 200 '(tostring | test("medical_missing")) and (tostring | test("member_data")) and (tostring | test("background_")) and (tostring | test("annual"))'
req GET "/clubs/${C}/obligations" "${TAJ}"; expect "the secretary's has no criminal-record line" 200 '(tostring | test("background_") | not)'
req GET /home/mine "${MAMA}"; expect "the mother's Početna in ONE call: Luka (full), his trainings, his certificate running out" 200 "([.people[] | select(.PersonID == ${LUKAP}) | .Level] == [\"full\"]) and ([.events[] | select(.MemberID == ${LUKA})] | length > 0) and ([.warnings[] | select(.Kind == \"medical\" and .MemberID == ${LUKA})] | length == 1)"
req GET /home/mine "${BAKA}"; expect "the grandmother's: the trainings only -- no fees, no health, no polls" 200 "([.events[] | select(.MemberID == ${LUKA})] | length > 0) and ([.warnings[]? | select(.Kind == \"medical\")] | length == 0) and ((.fees // []) | length == 0)"

# ===========================================================================================================================
section R22 "Prava na podatke: izvoz i brisanje korisnika (GDPR čl. 15, 17, 20)"
# our admin's password again: R0's proof lasts five minutes, and a slower run reaches this step later (task 80)
ADM_PROOF=$(proofOf "${ADM}" "${ADMIN_PW}")
req GET /user/export/me "${TATA}"; expect "the father's own export" 200 '.data | type == "object"'
req POST /user/deletion-request "${TATA}" '{"Reason":"rehearsal"}'; expect "he asks for his account to be deleted" 201
TUID=$(uidOf tata)
check "until the erase his socket still connects" "$(sock auth "${TATA}")" "accepted"
PROOF="${ADM_PROOF}"; req GET "/user/admin/${TUID}/export" "${ADM}"; PROOF=""; expect "our admin exports it first (the step-up)" 200
PROOF="${ADM_PROOF}"; req POST "/user/admin/${TUID}/erase" "${ADM}" "{\"ConfirmEmail\":\"$(E tata)\"}"; PROOF=""; expect "and erases it (typed address, the step-up)" 201
check "the erased account's token is refused by the socket" "$(sock auth "${TATA}")" "refused"
req GET "/persons/${LUKAP}" "${MAMA}"; expect "Luka keeps his mother and grandmother; the father's link is gone" 200 '([.adults[].Relation] | sort) == ["grandmother","mother"]'
check "the club's statutory record of Luka is unchanged" "$(Q "SELECT CONCAT(Name,' ',Surname,'/',MemberNo) FROM ClubMembers WHERE MemberID=${LUKA}")" "Luka Proba/20"

# ===========================================================================================================================
section R23 "Izvoz kluba (PLAN §3.1 'Kad klub odlazi')"
req POST "/clubs/${C}/exports" "${TREN}" '{"WithSensitive":0}'; check "a coach may not export the club (403)" "${STATUS}" "403"
req POST "/clubs/${C}/exports" "${PRES}" '{"WithSensitive":0}'; expect "the president asks for the club's export" 201 '.Status == "queued"'; X=$(j .ExportID)
runJob club-exports; waitFor "SELECT Status FROM ClubExports WHERE ExportID=${X}" ready 90
req GET "/clubs/${C}/exports" "${PRES}"; expect "the jobs worker built the ZIP" 200 "[.exports[] | select(.ExportID == ${X})][0].Status == \"ready\""
STATUS=$(curl -s -o "${OUT}/klub.zip" -w '%{http_code}' -H "Authorization: Bearer ${PRES}" "${V1}/club-exports/${X}/file")
unzip -tq "${OUT}/klub.zip" >/dev/null 2>&1 && ok "the ZIP opens" || no "the ZIP"
LIST=$(unzip -l "${OUT}/klub.zip" 2>/dev/null)
W=0; for f in podaci-csv/01-clanovi.csv podaci-csv/10-zaduzenja.csv podaci-csv/11-uplate.csv podaci-csv/17-evidencija-dolazaka.csv podaci-excel/podaci-kluba.xlsx \
    "popis-clanova/Popis-clanova-${TODAY}.pdf" "blagajna/${YEAR}/unosi-${YEAR}.xlsx" "knjige/${YEAR}/Knjiga-blagajne-${YEAR}.pdf" "knjige/${YEAR}/Knjiga-primitaka-i-izdataka-${YEAR}.pdf" odluke/Knjiga-odluka.pdf PROCITAJ-ME.txt; do
    echo "${LIST}" | grep -qF "$f" || { W=1; BODY="missing $f"; }; done
[ "$W" = 0 ] && ok "CSV, Excel and PDF: the members list, charges and payments, attendance, the treasury, both books, the register of decisions, a README" || no "the ZIP's parts"
unzip -p "${OUT}/klub.zip" podaci-csv/01-clanovi.csv 2>/dev/null | grep -q "Proba" && ok "the members' CSV holds the club's records" || no "the members CSV"
unzip -p "${OUT}/klub.zip" 2>/dev/null | grep -aq "${SECRET}" && no "a chat text is in the ZIP" || ok "no chat text, no health or criminal-record data unless the president asks"

# ===========================================================================================================================
section R24 "Tereni i rezervacije (§4.18)"
# Task 70: a racket section switches Tereni and Rezervacije on; the mother books a court for Luka, nobody else gets the hour,
# the coach's training over it shows it in the clash warning, the board cancels it with a reason and the mother is told.
req GET "/clubs/${C}/courts" "${PRES}"; expectCode "a football club has no Tereni (118036: no racket sport)" 406 118036
TENIS=$(Q "SELECT SportID FROM Sports WHERE Code='tenis'")
req POST "/clubs/${C}/sections" "${PRES}" "{\"SportID\":${TENIS}}"; expect "the president adds Tenis (a racket sport) as a section" 201 '.SectionID > 0'; TSEC=$(j .SectionID)
req GET /clubs "${MAMA}"; expect "the mother's clubs now carry Rezervacije switched on (the app's Rezerviraj teren row)" 200 "[.features[] | select(.ClubID == ${C} and .Feature == \"booking\")][0].IsOn == 1"
req POST "/clubs/${C}/courts" "${PRES}" "{\"Name\":\"Teren 1\",\"Surface\":\"clay\",\"Lights\":1,\"SectionIDs\":[${TSEC}]}"; expect "Tereni: a clay court with lights, for the tennis section, bookable" 201 '.PlaceID > 0'; COURT=$(j .PlaceID)
HOURS=$(node -e 'console.log(JSON.stringify([0,1,2,3,4,5,6].map((w) => ({ Weekday: w, OpensAt: "07:00", ClosesAt: "22:00" }))))')
req POST "/clubs/${C}/court-periods" "${TAJ}" "{\"PlaceID\":0,\"Name\":\"Zima\",\"FromDate\":\"$(day -1)\",\"ToDate\":\"$(day 60)\",\"Hours\":${HOURS}}"; expect "the secretary sets the winter hours for every court: 07:00-22:00 every day" 201 '.PeriodID > 0'
req PUT "/clubs/${C}/court-rules" "${PRES}" '{"SlotMinutes":60,"MinMinutes":60,"MaxMinutes":120,"DaysAhead":14,"MaxOpen":2,"CancelHours":48,"MembersSeeNames":0}'
expect "the rules: an hour's slot, 1-2 hours, 14 days ahead, 2 open bookings, cancel up to 48 h before, members see no names" 200 '.rules.CancelHours == 48 and .rules.MembersSeeNames == 0'
D1=$(day 1); D3=$(day 3)
req GET "/clubs/${C}/courts/day?Date=${D1}" "${MAMA}"; expect "Rezerviraj teren: tomorrow Teren 1 is open 07:00-22:00, and the mother may book for Luka" 200 "([.courts[] | select(.PlaceID == ${COURT})][0].OpensAt == \"07:00\") and ([.mine[].MemberID] | index(${LUKA}) != null)"
req POST "/clubs/${C}/bookings" "${MAMA}" "{\"PlaceID\":${COURT},\"StartLocal\":\"${D1} 18:00\",\"EndLocal\":\"${D1} 19:00\",\"ForMemberID\":${LUKA},\"Players\":[{\"Name\":\"Ivan Gost\"}]}"
expect "the mother books Teren 1 tomorrow 18-19 for Luka, with a guest by name" 201 '.BookingID > 0'; BK=$(j .BookingID)
req POST "/clubs/${C}/bookings" "${KOD}" "{\"PlaceID\":${COURT},\"StartLocal\":\"${D1} 18:00\",\"EndLocal\":\"${D1} 19:00\",\"ForMemberID\":${FILIP}}"; expectCode "the same hour is refused to Filip's father (118058: never two bookings at one time)" 406 118058
req POST "/clubs/${C}/bookings" "${BAKA}" "{\"PlaceID\":${COURT},\"StartLocal\":\"${D1} 20:00\",\"EndLocal\":\"${D1} 21:00\",\"ForMemberID\":${LUKA}}"; expectCode "the grandmother (pratnja) cannot book for Luka (118062)" 403 118062
req GET "/clubs/${C}/courts/day?Date=${D1}" "${KOD}"; expect "Filip's father sees the hour as taken, with no name (zauzeto)" 200 "([.busy[] | select(.Kind == \"booking\" and .StartLocal == \"${D1} 18:00\")][0].Title == \"\") and (tostring | test(\"Luka|Ivan\") | not)"
req GET "/clubs/${C}/courts/day?Date=${D1}" "${TAJ}"; expect "the board sees whose it is" 200 "[.busy[] | select(.Kind == \"booking\" and .StartLocal == \"${D1} 18:00\")][0].Title == \"Luka Proba\""
req GET "/bookings/mine?From=${TODAY}&To=${D3}" "${MAMA}"; expect "the booking is in the mother's Raspored, beside the trainings" 200 "[.bookings[] | select(.BookingID == ${BK})] | length == 1"
req POST "/clubs/${C}/bookings" "${MAMA}" "{\"PlaceID\":${COURT},\"StartLocal\":\"${D3} 19:00\",\"EndLocal\":\"${D3} 20:00\",\"ForMemberID\":${LUKA}}"; BK3=$(j .BookingID)
req POST "/bookings/${BK3}/cancel" "${MAMA}" '{}'; expect "Otkaži rezervaciju: a booking in three days, more than 48 h away, is cancelled by the mother" 201 '.Status == "cancelled"'
req POST "/clubs/${C}/bookings" "${MAMA}" "{\"PlaceID\":${COURT},\"StartLocal\":\"${D1} 20:00\",\"EndLocal\":\"${D1} 21:00\",\"ForMemberID\":${LUKA}}"; BK2=$(j .BookingID)
req POST "/bookings/${BK2}/cancel" "${MAMA}" '{}'; expectCode "one tomorrow is inside the 48 h: no longer hers to cancel (118066; the page shows the club's contact)" 406 118066
TENISEV="{\"Kind\":\"training\",\"Title\":\"Tenis U11\",\"GroupIDs\":[${G11}],\"PlaceID\":${COURT},\"StartLocal\":\"${D1} 18:00\",\"EndLocal\":\"${D1} 19:30\",\"RsvpOn\":0}"
req POST "/clubs/${C}/events" "${TREN}" "${TENISEV}"; expect "the coach's training on Teren 1 tomorrow 18:00 is saved, and the clash warning names Luka's booking" 201 "[.bookingClashes[] | select(.BookingID == ${BK})][0].ForName == \"Luka Proba\""
req POST "/clubs/${C}/bookings/cancel" "${TAJ}" "{\"BookingIDs\":[${BK}],\"Reason\":\"Trening tenisa U11\"}"; expect "the secretary cancels it from the warning, with a reason" 201 ".cancelled == [${BK}]"
check "the mother gets the alert (booking_cancelled, pushed)" "$(Q "SELECT COUNT(*) FROM Notifications WHERE Type='booking_cancelled' AND RefID=${BK} AND UserID=$(uidOf mama)")" "1"
req GET "/bookings/${BK}" "${MAMA}"; expect "the booking's page: cancelled, with the club's reason" 200 '.booking.Status == "cancelled" and .booking.CancelReason == "Trening tenisa U11"'
req POST "/clubs/${C}/bookings" "${KOD}" "{\"PlaceID\":${COURT},\"StartLocal\":\"${D1} 18:00\",\"EndLocal\":\"${D1} 19:00\",\"ForMemberID\":${FILIP}}"; expectCode "the hour is the training's now: a club event blocks the court by itself (118059)" 406 118059
req POST "/clubs/${C}/court-blocks" "${PRES}" "{\"PlaceID\":${COURT},\"Reason\":\"Održavanje terena\",\"StartLocal\":\"${D3} 07:00\",\"EndLocal\":\"${D3} 10:00\"}"; expect "the president blocks Teren 1 in three days 07-10 (maintenance)" 201 '.BlockID > 0'
req POST "/clubs/${C}/bookings" "${KOD}" "{\"PlaceID\":${COURT},\"StartLocal\":\"${D3} 08:00\",\"EndLocal\":\"${D3} 09:00\",\"ForMemberID\":${FILIP}}"; expectCode "a booking under the block is refused (118060)" 406 118060

# ===========================================================================================================================
section R25 "Cijene terena na računu člana (§4.18 koraci 11-16)"
# Task 71: the treasurer prices the courts (members free in the day and 8 EUR an hour after 18:00, guests 12 EUR); the mother's booking
# with a guest is 12 EUR, a charge with its HR01 reference and slip on Luka's account, PAID BY ITS SLIP (a second camt.053 matches it
# with no click); a late cancel by the secretary keeps its charge.
D2=$(day 2)
req GET "/clubs/${C}/courts" "${BLAG}"; expect "Tereni: with a racket section the prices are on, and the treasurer may set them" 200 '.my.PricesOn == 1 and .my.CanPrice == 1'
req POST "/clubs/${C}/court-prices" "${TAJ}" '{"PlaceID":0,"Label":"Dan","Days":127,"FromTime":"07:00","ToTime":"18:00","MemberCents":0,"GuestCents":1200,"LightsCents":0}'
expectCode "the secretary does not set prices (117002: the money is the president's and the treasurer's)" 403 117002
req POST "/clubs/${C}/court-prices" "${BLAG}" '{"PlaceID":0,"Label":"Dan","Days":127,"FromTime":"07:00","ToTime":"18:00","MemberCents":0,"GuestCents":1200,"LightsCents":0}'
expect "Cijene: in the day members free, guests 12 EUR an hour" 201 '.RuleID > 0'
req POST "/clubs/${C}/court-prices" "${BLAG}" '{"PlaceID":0,"Label":"Večer","Days":127,"FromTime":"18:00","ToTime":"22:00","MemberCents":800,"GuestCents":1200,"LightsCents":0}'
expect "after 18:00 members 8 EUR an hour, guests 12 EUR" 201 '.RuleID > 0'
req POST "/clubs/${C}/court-prices" "${BLAG}" '{"PlaceID":0,"Label":"Vikend","Days":96,"FromTime":"09:00","ToTime":"12:00","MemberCents":500,"GuestCents":500,"LightsCents":0}'
expectCode "a rule over another is refused, naming it (118078: Dan)" 406 118078
req PUT "/clubs/${C}/court-price-settings" "${BLAG}" '{"Billing":"booking","DueDays":8,"LateCancel":"all","NoShowCents":0,"StopOverdueCents":0}'
expect "Naplata terena: a charge per booking, due in 8 days, a late cancel the whole price" 200 '.settings.Billing == "booking" and .settings.DueDays == 8'
req GET "/clubs/${C}/courts/day?Date=${D2}" "${MAMA}"; expect "the mother's day sheet carries the club's prices (the summary works the price out from them)" 200 '(.priceRules | length) == 2 and .my.PricesOn == 1'
req POST "/clubs/${C}/bookings" "${MAMA}" "{\"PlaceID\":${COURT},\"StartLocal\":\"${D2} 19:00\",\"EndLocal\":\"${D2} 20:00\",\"ForMemberID\":${LUKA},\"Players\":[{\"Name\":\"Ivan Gost\"}]}"
expect "the mother books Teren 1 in two days 19-20 for Luka with a guest: 12,00 EUR, charged at once" 201 '.Priced == 1 and .PriceCents == 1200 and .BillCents == 1200 and .ChargeID > 0'
BKP=$(j .BookingID); CHP=$(j .ChargeID)
PREF=$(Q "SELECT Reference FROM Charges WHERE ChargeID=${CHP}")
check "the charge: Najam terena on Luka's account, 12,00 EUR, open, with its HR01 reference" "$(Q "SELECT CONCAT(IncomeType,'|',MemberID,'|',AmountCents,'|',Status,'|',Reference IS NOT NULL) FROM Charges WHERE ChargeID=${CHP}")" "court|${LUKA}|1200|open|1"
check "... and its slip, like every charge" "$(Q "SELECT COUNT(*) > 0 FROM Slips WHERE ChargeID=${CHP}")" "1"
req GET "/fees/mine/${LUKA}" "${MAMA}"; expect "Članarine i uplate: the court charge by its own name (Teren 1, <day> 19:00-20:00)" 200 "[.charges[] | select(.ChargeID == ${CHP})][0].PlanName | test(\"^Teren 1, \")"
{
  echo '<?xml version="1.0" encoding="UTF-8"?>'
  echo '<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02"><BkToCstmrStmt><GrpHdr><MsgId>REH27-2</MsgId></GrpHdr><Stmt><Id>REH27-2</Id><ElctrncSeqNb>2</ElctrncSeqNb>'
  echo "<FrToDt><FrDtTm>${TODAY}T00:00:00</FrDtTm><ToDtTm>${TODAY}T23:59:59</ToDtTm></FrToDt><Acct><Id><IBAN>${IBAN}</IBAN></Id><Ccy>EUR</Ccy></Acct>"
  echo "<Bal><Tp><CdOrPrtry><Cd>OPBD</Cd></CdOrPrtry></Tp><Amt Ccy=\"EUR\">1520.70</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>${TODAY}</Dt></Dt></Bal>"
  echo "<Bal><Tp><CdOrPrtry><Cd>CLBD</Cd></CdOrPrtry></Tp><Amt Ccy=\"EUR\">1532.70</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>${TODAY}</Dt></Dt></Bal>"
  ntry 12.00 CRDT 5 "MARTA PROBA" "Teren Luka" "HR01 ${PREF}"           # the court's slip paid: exact, no click
  echo '</Stmt></BkToCstmrStmt></Document>'
} > "${OUT}/izvadak2.xml"
upload "/clubs/${C}/statements" "${BLAG}" "${OUT}/izvadak2.xml"
expect "the next statement imported: the court's payment MATCHED WITH NO CLICK, the balances add up" 201 '.LinesNew == 1 and .Matched == 1 and .BalanceOk == 1'
check "the court charge is paid" "$(Q "SELECT Status FROM Charges WHERE ChargeID=${CHP}")" "paid"
req GET "/bookings/${BKP}" "${MAMA}"; expect "the booking's page: 12,00 EUR, its charge paid" 200 ".booking.PriceCents == 1200 and ([.charges[] | select(.ChargeID == ${CHP})][0].Status == \"paid\")"
check "the payment is in Blagajna as Najam terena (the charge's income type)" "$(Q "SELECT COUNT(*) > 0 FROM TreasuryEntries e JOIN Payments p ON p.PaymentID = e.PaymentID JOIN PaymentAllocations a ON a.PaymentID = p.PaymentID WHERE a.ChargeID=${CHP} AND e.Type='court'")" "1"
req POST "/clubs/${C}/bookings" "${TAJ}" "{\"PlaceID\":${COURT},\"StartLocal\":\"${D1} 21:00\",\"EndLocal\":\"${D1} 22:00\",\"ForMemberID\":${LUKA}}"
expect "the secretary books tomorrow 21-22 for Luka (the board for a member): 8,00 EUR" 201 '.PriceCents == 800 and .ChargeID > 0'; BKL=$(j .BookingID); CHK=$(j .ChargeID)
req POST "/bookings/${BKL}/cancel" "${MAMA}" '{}'; expectCode "inside the 48 h the mother cannot cancel it (118066)" 406 118066
req POST "/bookings/${BKL}/cancel" "${TAJ}" '{"Reason":"Javili su se kasno"}'; expect "the secretary cancels it late: the club's rule keeps the whole price" 201 '.Late == 1 and .BillCents == 800'
check "... and the charge stays on Luka's account" "$(Q "SELECT CONCAT(Status,'|',AmountCents) FROM Charges WHERE ChargeID=${CHK}")" "open|800"

# ===========================================================================================================================
section R26 "Privatni sati s trenerom (§4.19)"
# Task 72: the secretary marks Toni "Daje privatne sate"; he sets his type with a pack of 5 and opens Tuesdays 17-18 on Teren 1 --
# the court is then not free for Filip's father --; the grandmother (pratnja) cannot book for Luka, the mother can: she buys the
# pack of 5 with the first lesson (one charge, 4 left); Toni marks it Održan once it took place (moved back by SQL: the day of the
# lesson does not come during a rehearsal) and the pack still shows 4; the coach hours count it.
req GET /clubs "${MAMA}"; expect "the mother's clubs carry Privatni sati switched on (a racket section since R24)" 200 "[.features[] | select(.ClubID == ${C} and .Feature == \"lessons\")][0].IsOn == 1"
req PUT "/clubs/${C}/lesson-coaches" "${TAJ}" "{\"CoachUserID\":${TONI},\"Gives\":1}"; expect "the secretary marks Toni: Daje privatne sate" 200 '.GivesLessons == 1'
req POST "/clubs/${C}/lesson-types" "${TREN}" "{\"CoachUserID\":${TONI},\"Name\":\"Privatni sat 60 min\",\"Minutes\":60,\"MaxPlayers\":1,\"PriceCents\":2500,\"Offers\":[{\"Lessons\":5,\"PriceCents\":11000,\"ValidWeeks\":10}]}"
expect "Toni's type: Privatni sat 60 min, 25 EUR, and a pack of 5 for 110 EUR valid 10 weeks" 201 '.TypeID > 0'; LTYPE=$(j .TypeID)
req GET "/clubs/${C}/lessons/me?From=${TODAY}&To=$(day 30)" "${TREN}"; expect "his page: he gives lessons, and minors too (his clear check since R18)" 200 '.me.GivesLessons == 1 and .me.MinorsOk == 1'
LOFFER=$(echo "$BODY" | jq -r "[.offers[] | select(.TypeID == ${LTYPE})][0].OfferID")
LTUE=$(day 3); while [ "$(node -e 'console.log(new Date(process.argv[1]+"T12:00:00Z").getUTCDay())' -- "${LTUE}")" != 2 ]; do LTUE=$(node -e 'const d=new Date(process.argv[1]+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+1);console.log(d.toISOString().slice(0,10))' -- "${LTUE}"); done
LUNTIL=$(node -e 'const d=new Date(process.argv[1]+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+21);console.log(d.toISOString().slice(0,10))' -- "${LTUE}")
req POST "/clubs/${C}/lessons/slots" "${TREN}" "{\"CoachUserID\":${TONI},\"PlaceID\":${COURT},\"StartLocal\":\"${LTUE} 17:00\",\"EndLocal\":\"${LTUE} 18:00\",\"RepeatUntil\":\"${LUNTIL}\"}"
expect "Otvori termine: Tuesdays 17-18 on Teren 1, four weeks" 201 '.Created == 4'
LSLOT=$(Q "SELECT SlotID FROM LessonSlots WHERE ClubID=${C} AND CoachUserID=${TONI} AND StartLocal='${LTUE} 17:00:00' AND Status='open'")
req POST "/clubs/${C}/bookings" "${KOD}" "{\"PlaceID\":${COURT},\"StartLocal\":\"${LTUE} 17:00\",\"EndLocal\":\"${LTUE} 18:00\",\"ForMemberID\":${FILIP}}"
expectCode "the court is the lesson's: Filip's father cannot book Teren 1 then (118083)" 406 118083
req POST /lessons "${BAKA}" "{\"SlotID\":${LSLOT},\"TypeID\":${LTYPE},\"ForMemberID\":${LUKA},\"OfferID\":${LOFFER}}"; expectCode "the grandmother (pratnja) cannot book a lesson for Luka (118103)" 403 118103
req GET "/clubs/${C}/lessons/free?CoachUserID=${TONI}&TypeID=${LTYPE}&ForMemberID=${LUKA}&From=${TODAY}&To=${LUNTIL}" "${MAMA}"
expect "Privatni sati › Kada?: the mother sees Tuesday 17:00 on Teren 1 for Luka" 200 "[.slots[] | select(.SlotID == ${LSLOT})][0].PlaceName == \"Teren 1\""
req POST /lessons "${MAMA}" "{\"SlotID\":${LSLOT},\"TypeID\":${LTYPE},\"ForMemberID\":${LUKA},\"OfferID\":${LOFFER}}"
expect "Rezerviraj: Tuesday 17:00 for Luka, buying the pack of 5 -- 4 left" 201 '.LessonID > 0 and .PackLeft == 4 and .PackChargeID > 0'
LESSON=$(j .LessonID); LPACK=$(j .PackID); LCH=$(j .PackChargeID)
check "the pack's one charge on Luka's account: training, 110,00 EUR, with its HR01 reference" "$(Q "SELECT CONCAT(IncomeType,'|',MemberID,'|',AmountCents,'|',Reference IS NOT NULL) FROM Charges WHERE ChargeID=${LCH}")" "training|${LUKA}|11000|1"
check "Toni is alerted (lesson_booked, pushed)" "$(Q "SELECT COUNT(*) FROM Notifications WHERE Type='lesson_booked' AND RefID=${LESSON} AND UserID=${TONI}")" "1"
req GET "/lessons/mine?From=${TODAY}&To=${LUNTIL}" "${MAMA}"; expect "the lesson is in the mother's Raspored" 200 "[.lessons[] | select(.LessonID == ${LESSON})][0].PackLeft == 4"
req GET "/lessons/mine?From=${TODAY}&To=${LUNTIL}" "${BAKA}"; expect "... and not in the grandmother's (a helper's never)" 200 "[.lessons[] | select(.LessonID == ${LESSON})] | length == 0"
req POST "/lessons/${LESSON}/mark" "${TREN}" "{\"MemberID\":${LUKA},\"Outcome\":\"held\"}"; expectCode "Održan waits for the lesson to start (118099)" 406 118099
LAT=$(Q "SELECT DATE_FORMAT(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb') - INTERVAL 2 HOUR, '%Y-%m-%d %H:00:00')")
Q "UPDATE Lessons SET StartLocal='${LAT}', EndLocal='${LAT}' + INTERVAL Minutes MINUTE, StartUtc=CONVERT_TZ('${LAT}','Europe/Zagreb','UTC'), EndUtc=CONVERT_TZ('${LAT}','Europe/Zagreb','UTC') + INTERVAL Minutes MINUTE WHERE LessonID=${LESSON}"
Q "UPDATE LessonSlots s JOIN Lessons l ON l.SlotID = s.SlotID SET s.StartLocal=l.StartLocal, s.EndLocal=l.EndLocal, s.StartUtc=l.StartUtc, s.EndUtc=l.EndUtc WHERE l.LessonID=${LESSON}"
req POST "/lessons/${LESSON}/mark" "${TREN}" "{\"MemberID\":${LUKA},\"Outcome\":\"held\"}"; expect "the lesson took place: Toni marks it Održan in one tap (the pack paid: nothing more)" 201 '.Outcome == "held" and .BillCents == 0'
req GET /lessons/options "${MAMA}"; expect "the pack shows 4 on the mother's page" 200 "[.packs[] | select(.PackID == ${LPACK})][0].Left == 4"
LMONTH=$(Q "SELECT DATE_FORMAT(StartLocal, '%Y%m') FROM Lessons WHERE LessonID=${LESSON}")
req GET "/clubs/${C}/lessons/hours?Month=${LMONTH}" "${PRES}"; expect "Sati trenera: the president sees Toni's held lesson in the month" 200 "[.hours[] | select(.CoachUserID == ${TONI})][0].Held == 1"

# ===========================================================================================================================
section R27 "Rang-lista i izazovi (§4.20)"
# Task 73: the president makes "Juniori do 14" on the tennis section for U11; the mother puts Luka on it, Filip's father Filip (each at
# the bottom); the grandmother (pratnja) sees no ladder; Filip challenges Luka, the mother accepts with two times, Filip's father books
# Teren 1 with Luka as his son's player (a minor, but the opponent: allowed) and enters 6:4 6:3; he may not confirm his own entry,
# the mother does: Filip takes Luka's place. Every move logged; the board moves a player by hand with a reason (audited); NO
# CONVERSATION is made between the two families by any of it (§4.9 rule 1).
CONV0=$(Q "SELECT COUNT(*) FROM Conversations"); CONVM0=$(Q "SELECT COUNT(*) FROM ConversationMembers")
req GET /clubs "${MAMA}"; expect "the mother's clubs carry Rang-lista switched on (a racket section since R24)" 200 "[.features[] | select(.ClubID == ${C} and .Feature == \"ladder\")][0].IsOn == 1"
LADBODY="{\"SectionID\":${TSEC},\"Name\":\"Juniori do 14\",\"JoinScope\":\"groups\",\"GroupIDs\":[${G11}],\"RangeUp\":3,\"AnswerDays\":7,\"PlayDays\":14,\"Unanswered\":\"loss\",\"SafeDays\":7,\"DropPlaces\":0,\"DropDays\":30}"
req POST "/clubs/${C}/ladders" "${TREN}" "${LADBODY}"; expectCode "the coach does not make ladders (117002: the president or the secretary)" 403 117002
req POST "/clubs/${C}/ladders" "${PRES}" "${LADBODY}"; expect "Rang-liste: the president makes Juniori do 14 on Tenis, for U11 (3 places up, 7 days to answer, 14 to play)" 201 '.LadderID > 0 and .Created == 1'
LAD=$(j .LadderID)
check "... audited (ladder.add), the coach's refused try too" "$(Q "SELECT COUNT(*) FROM AdminActions WHERE Action='ladder.add' AND TargetID=${C} AND Result=1")|$(Q "SELECT COUNT(*) FROM AdminActions WHERE Action='ladder.add' AND TargetID=${C} AND Result=0")" "1|1"
req POST "/ladders/${LAD}/join" "${BAKA}" "{\"MemberID\":${LUKA}}"; expectCode "the grandmother (pratnja) cannot put Luka on it -- she sees no ladder (118109)" 403 118109
req POST "/ladders/${LAD}/join" "${MAMA}" "{\"MemberID\":${LUKA}}"; expect "the mother puts Luka on it (the join page said: name, place and results are shown to the club's members): 1st" 201 '.Position == 1'
LUKAL=$(j .LadderPlayerID)
req POST "/ladders/${LAD}/join" "${KOD}" "{\"MemberID\":${FILIP}}"; expect "Filip's father puts Filip on it: at the bottom, 2nd" 201 '.Position == 2'
FILIPL=$(j .LadderPlayerID)
req GET "/ladders/${LAD}" "${KOD}"; expect "Filip's father sees the ladder: two names and places, no contact" 200 '(.players | length) == 2 and ([.players[] | has("Email") or has("Phone")] | any | not)'
req GET "/ladders/${LAD}" "${BAKA}"; expectCode "the grandmother does not (118109)" 403 118109
req POST /ladder/challenges "${KOD}" "{\"ChallengerID\":${FILIPL},\"ChallengedID\":${LUKAL}}"; expect "Izazovi: Filip (2nd) challenges Luka (1st)" 201 '.ChallengeID > 0'
LCH=$(j .ChallengeID)
check "Luka's mother and father are told (ladder_challenged), not the grandmother" "$(Q "SELECT GROUP_CONCAT(UserID ORDER BY UserID) FROM Notifications WHERE Type='ladder_challenged' AND RefID=${LCH}")" "$(Q "SELECT GROUP_CONCAT(UserID ORDER BY UserID) FROM Users WHERE Email IN ('$(E mama)', '$(E tata)')")"
LT1=$(day 4); LT2=$(day 5)
req POST "/ladder/challenges/${LCH}/answer" "${BAKA}" "{\"Accept\":1,\"Times\":[\"${LT1} 10:00\"]}"; expectCode "the grandmother cannot answer for Luka (118116)" 403 118116
req POST "/ladder/challenges/${LCH}/answer" "${MAMA}" "{\"Accept\":1,\"Times\":[\"${LT1} 10:00\",\"${LT2} 11:00\"]}"; expect "the mother: Prihvaćam, with two times -- fields, not a chat" 201 '.Status == "accepted"'
req POST "/ladder/challenges/${LCH}/pick" "${KOD}" '{"Pick":1}'; expect "Filip's father picks the first time" 201 '.PickedTime == 1'
LBD=${LT1}; [ "$(node -e 'console.log(new Date(process.argv[1]+"T12:00:00Z").getUTCDay())' -- "${LBD}")" = 2 ] && LBD=${LT2}
req POST "/clubs/${C}/bookings" "${KOD}" "{\"PlaceID\":${COURT},\"StartLocal\":\"${LBD} 10:00\",\"EndLocal\":\"${LBD} 11:00\",\"ForMemberID\":${FILIP},\"Players\":[{\"MemberID\":${LUKA}}]}"
expect "Rezerviraj teren: Filip's father books Teren 1 for Filip with Luka as the player (a minor, his opponent)" 201 '.BookingID > 0'
LBK=$(j .BookingID)
req POST "/ladder/challenges/${LCH}/booking" "${KOD}" "{\"BookingID\":${LBK}}"; expect "... the court is the challenge's" 201 ".BookingID == ${LBK}"
req POST "/ladder/challenges/${LCH}/result" "${KOD}" '{"Kind":"sets","Sets":[[6,4],[6,3]]}'; expect "Upiši rezultat: Filip's father enters 6:4 6:3, waiting 48 hours for Luka's side" 201 '.Status == "pending" and .ScoreText == "6:4 6:3"'
req POST "/ladder/challenges/${LCH}/confirm" "${KOD}"; expectCode "he cannot confirm his own entry (118120)" 406 118120
req POST "/ladder/challenges/${LCH}/confirm" "${MAMA}"; expect "the mother confirms: Potvrđujem" 201 '.Status == "confirmed" and .Moved == 1'
check "Filip takes Luka's place: Filip 1st, Luka 2nd" "$(Q "SELECT GROUP_CONCAT(Name ORDER BY Position SEPARATOR ', ') FROM LadderPlayers WHERE LadderID=${LAD} AND Position IS NOT NULL")" "Filip Kodić, Luka Proba"
check "every move logged with the challenge (LadderMoves)" "$(Q "SELECT GROUP_CONCAT(CONCAT(FromPos,'>',ToPos,':',Reason) ORDER BY MoveID) FROM LadderMoves WHERE ChallengeID=${LCH}")" "2>1:challenge,1>2:challenge"
req POST "/ladder-players/${LUKAL}/move" "${PRES}" '{"ToPos":1,"Reason":""}'; expectCode "a move by hand needs a reason (118122)" 406 118122
req POST "/ladder-players/${LUKAL}/move" "${PRES}" '{"ToPos":1,"Reason":"Rezultat upisan pogrešno, potvrdio trener."}'; expect "the president moves Luka back to 1st by hand, with the reason" 201 '.ToPos == 1'
check "... logged with who and why, and audited (ladder.move)" "$(Q "SELECT COUNT(*) FROM LadderMoves WHERE LadderPlayerID=${LUKAL} AND Reason='hand' AND Main=1 AND Note LIKE 'Rezultat upisan%' AND ByUserID=$(uidOf pres)")|$(Q "SELECT COUNT(*) FROM AdminActions WHERE Action='ladder.move' AND TargetID=${LUKAL} AND Result=1")" "1|1"
check "NO CONVERSATION WAS MADE between the two families by the challenge (PLAN §4.9 rule 1)" "$(Q "SELECT COUNT(*) FROM Conversations")|$(Q "SELECT COUNT(*) FROM ConversationMembers")" "${CONV0}|${CONVM0}"

# ===========================================================================================================================
section R28 "Turnir kluba (§4.21)"
# Task 74: the president makes a one-day tournament with "Juniori do 12" (a knockout, 5 EUR); the mother enters Luka (the fee on his
# account), the grandmother (pratnja) cannot, Filip's father enters Filip, the board adds a guest; Luka is the seed from R27's ladder
# and gets the bye; the first round holds Teren 1; the coach enters it from the court side, the final's result is entered by the
# mother and confirmed by Filip's father, and the event has its winner; the draw's PDF; no name on the site, no conversation.
TD=$(day 6); TDL=$(day 5)
req GET /clubs "${MAMA}"; expect "the mother's clubs carry Turniri switched on (a racket section since R24)" 200 "[.features[] | select(.ClubID == ${C} and .Feature == \"tournaments\")][0].IsOn == 1"
TBODY="{\"SectionID\":${TSEC},\"Name\":\"Proljetni turnir\",\"StartDate\":\"${TD}\",\"EndDate\":\"${TD}\",\"MatchMinutes\":60,\"Note\":\"\",\"Status\":\"published\"}"
req POST "/clubs/${C}/tournaments" "${TREN}" "${TBODY}"; expectCode "the coach does not make tournaments (117002: the president or the secretary)" 403 117002
req POST "/clubs/${C}/tournaments" "${PRES}" "${TBODY}"; expect "Turniri: the president makes Proljetni turnir on Tenis, one day, published" 201 '.TournamentID > 0 and .Created == 1'
TOUR=$(j .TournamentID)
req POST "/tournaments/${TOUR}/events" "${PRES}" "{\"Name\":\"Juniori do 12\",\"Kind\":\"singles\",\"JoinScope\":\"all\",\"BornFrom\":\"2014-01-01\",\"MaxEntries\":8,\"EntryDeadline\":\"${TDL}\",\"FeeCents\":500,\"Format\":\"knockout\"}"
expect "... its event Juniori do 12: born 2014 or later, a knockout, kotizacija 5,00 EUR" 201 '.TournamentEventID > 0'
TEV=$(j .TournamentEventID)
req POST "/tournament-events/${TEV}/entries" "${BAKA}" "{\"MemberID\":${LUKA}}"; expectCode "the grandmother (pratnja) cannot enter Luka -- she sees no tournament (118130)" 403 118130
req POST "/tournament-events/${TEV}/entries" "${MAMA}" "{\"MemberID\":${LUKA}}"; expect "Prijavi se: the mother enters Luka, the fee on his account" 201 '.Status == "entered" and .ChargeID > 0'
TCH=$(j .ChargeID)
check "the fee: 5,00 EUR on Luka's account, income type event_fee, with its slip" "$(Q "SELECT CONCAT(MemberID,'|',AmountCents,'|',IncomeType,'|',(SELECT COUNT(*) > 0 FROM Slips s WHERE s.ChargeID=c.ChargeID)) FROM Charges c WHERE ChargeID=${TCH:-0}")" "${LUKA}|500|event_fee|1"
req POST "/tournament-events/${TEV}/entries" "${KOD}" "{\"MemberID\":${FILIP}}"; expect "Filip's father enters Filip" 201 '.Status == "entered"'
req POST "/tournament-events/${TEV}/entries" "${PRES}" '{"GuestName":"Ivan Gost"}'; expect "the president adds a guest by name (no fee: not a member)" 201 '.Status == "entered" and .ChargeID == null'
req PUT "/tournament-events/${TEV}/seeds" "${PRES}" "{\"LadderID\":${LAD},\"Count\":1}"; expect "one seed from R27's ladder: Luka (1st)" 200 "(.seeds | length) == 1"
req POST "/tournament-events/${TEV}/status" "${PRES}" '{"Status":"closed"}'; expect "the entries closed" 201 '.Status == "closed"'
req POST "/tournament-events/${TEV}/draw" "${PRES}"; expect "Ždrijeb: four lines, three matches" 201 '.Version == 1 and .Matches == 3'
req GET "/tournament-events/${TEV}" "${MAMA}"
expect "the seed has the bye: Luka in the final already, Filip against the guest in the first round" 200 '([.matches[] | select(.Round == 1 and .Status == "bye") | (if .Entry1ID then .Name1 else .Name2 end)] == ["Luka Proba"]) and ([.matches[] | select(.Round == 1 and .Status == "ready") | [.Name1, .Name2] | sort] == [["Filip Kodić", "Ivan Gost"]])'
TM1=$(Q "SELECT MatchID FROM TournamentMatches WHERE TournamentEventID=${TEV} AND Round=1 AND Status='ready'")
req PUT "/tournament-matches/${TM1}/schedule" "${TAJ}" "{\"PlaceID\":${COURT},\"StartLocal\":\"${TD} 10:00\"}"; expect "Raspored mečeva: the secretary puts it on Teren 1 at 10:00" 200 '.Scheduled == 1 and .BlockID > 0'
req POST "/clubs/${C}/bookings" "${MAMA}" "{\"PlaceID\":${COURT},\"StartLocal\":\"${TD} 10:00\",\"EndLocal\":\"${TD} 11:00\",\"ForMemberID\":${LUKA}}"; expectCode "the court is held: a booking then is refused (118060)" 406 118060
check "Filip's father is told when (tournament_match), the grandmother of nothing" "$(Q "SELECT COUNT(*) FROM Notifications WHERE Type='tournament_match' AND RefID=${TM1} AND UserID=$(uidOf kod)")|$(Q "SELECT COUNT(*) FROM Notifications WHERE Type LIKE 'tournament%' AND UserID=$(uidOf baka)")" "1|0"
req GET "/tournament-matches/${TM1}" "${TREN}"; S1=$(j 'if .match.Name1 == "Filip Kodić" then "[[6,3],[6,2]]" else "[[3,6],[2,6]]" end')
req POST "/tournament-matches/${TM1}/result" "${TREN}" "{\"Kind\":\"sets\",\"Sets\":${S1}}"; expect "the coach from the court side: Filip 6:3 6:2, confirmed at once" 201 '.Status == "confirmed"'
req GET "/tournament-events/${TEV}" "${MAMA}"; expect "the final is ready: Luka against Filip (the winner moved on by himself)" 200 '[.matches[] | select(.Round == 2 and .Status == "ready") | [.Name1, .Name2] | sort] == [["Filip Kodić", "Luka Proba"]]'
TFIN=$(j '[.matches[] | select(.Round == 2)][0].MatchID'); LS=$(j '[.matches[] | select(.Round == 2)][0].MySides')
[ "$LS" = 1 ] && S2='[[6,4],[7,5]]' || S2='[[4,6],[5,7]]'
req POST "/tournament-matches/${TFIN}/result" "${MAMA}" "{\"Kind\":\"sets\",\"Sets\":${S2}}"; expect "the mother enters the final: Luka 6:4 7:5, waiting for Filip's side" 201 '.Status == "pending"'
req POST "/tournament-matches/${TFIN}/confirm" "${KOD}"; expect "Filip's father confirms" 201 '.Status == "confirmed"'
req GET "/tournament-events/${TEV}" "${KOD}"; expect "the event is finished, with its winner" 200 '.event.Status == "finished" and .event.WinnerEntryID != null'
check "... the winner's entry is Luka's" "$(Q "SELECT en.MemberID FROM TournamentEvents e JOIN TournamentEntries en ON en.EntryID=e.WinnerEntryID WHERE e.TournamentEventID=${TEV}")" "${LUKA}"
curl -s -o "${OUT}/zdrijeb.pdf" -H "Authorization: Bearer ${MAMA}" "${V1}/tournament-events/${TEV}/draw/pdf"
node bin/pdfText.js "${OUT}/zdrijeb.pdf" 2>/dev/null | tr '\n' ' ' | grep -q "Luka Proba" && ok "Ždrijeb (PDF) for the notice board opens, with the names" || no "the draw's PDF"
req GET "/public/clubs/${SLUG}" ""; expect "the club's public page names no player of the draw (the names are the members' only)" 200 '(tostring | test("Luka|Filip|Ivan Gost|Proljetni") | not)'
check "NO CONVERSATION WAS MADE by the tournament (PLAN §4.9 rule 1)" "$(Q "SELECT COUNT(*) FROM Conversations")|$(Q "SELECT COUNT(*) FROM ConversationMembers")" "${CONV0}|${CONVM0}"

# ===========================================================================================================================
section R29 "Obitelj: zajednička uplatnica, rate, pretplata (§4.22)"
# Task 77: a family of three in NK Proba -- Luka and two more children the club types in, Mia (U9) and Ivo (U11), whose mother is
# Marta and whose father is Ante. ONE SLIP for the three; a SMALLER bank payment on its reference is spread oldest due first and the
# treasurer confirms the split; the same file again adds nothing; Ivo's rest in INSTALMENTS (asked by the mother, split by the
# treasurer, one part paid), then the charge CANCELLED INTO A CREDIT; Ivo LEAVES WITH THE CREDIT: part back in cash (an isplatnica),
# part moved to Mia with the mother's agreement (logged), the rest back by bank (prepared, paid by the next statement's outgoing
# line); FAMILY CASH in one entry with one confirmation; the TWO PARENTS each see what is open and who paid, never the other's own.
NX1=$(node -e 'const p=process.argv[1];const d=new Date(Date.UTC(+p.slice(0,4),+p.slice(4)-1+Number(process.argv[2]),1));console.log(d.toISOString().slice(0,7).replace("-",""))' -- "${PERIOD}" 1)
NX2=$(node -e 'const p=process.argv[1];const d=new Date(Date.UTC(+p.slice(0,4),+p.slice(4)-1+Number(process.argv[2]),1));console.log(d.toISOString().slice(0,7).replace("-",""))' -- "${PERIOD}" 2)
account otac Ante Proba; OTAC=$TOKEN; MARTA_UID=$(uidOf mama)
FAMC="\"Contacts\":[{\"Name\":\"Marta Proba\",\"Relation\":\"mother\",\"Email\":\"$(E mama)\",\"IsPayer\":1},{\"Name\":\"Ante Proba\",\"Relation\":\"father\",\"Email\":\"$(E otac)\"}]"
req POST "/clubs/${C}/members" "${TAJ}" "{\"Name\":\"Mia\",\"Surname\":\"Proba\",\"BirthDate\":\"2017-06-06\",\"Sex\":\"f\",\"JoinedDate\":\"${TODAY}\",\"GroupIDs\":[${G9}],${FAMC}}"
expect "the secretary types in Mia Proba (U9) with her mother's and father's contacts" 201 '.MemberID > 0'; MIA=$(j .MemberID)
req POST "/clubs/${C}/members" "${TAJ}" "{\"Name\":\"Ivo\",\"Surname\":\"Proba\",\"BirthDate\":\"2015-02-02\",\"Sex\":\"m\",\"JoinedDate\":\"${TODAY}\",\"GroupIDs\":[${G11}],${FAMC}}"
expect "... and her brother Ivo (U11)" 201 '.MemberID > 0'; IVO=$(j .MemberID)
req POST "/clubs/${C}/members/invites" "${TAJ}" "{\"MemberIDs\":[${MIA},${IVO}]}"; expect "the invitations: both parents of both children queued" 201 '.summary.Queued == 4'
runJob member-invites; waitFor "SELECT COUNT(*) FROM MemberInvites WHERE ClubID=${C} AND MemberID IN (${MIA},${IVO}) AND Status='queued'" 0
W=0; for T in "${MAMA}" "${OTAC}"; do req GET /members/invites/received "${T}"
    for ID in $(j '.received[] | select(.MemberName | test("^(Mia|Ivo) P")) | .InviteID'); do req POST "/members/invites/${ID}/decide" "${T}" '{"Accept":1}'; [ "$STATUS" = 201 ] || W=1; done; done
check "Marta and Ante already have accounts: each confirms both children in the app (four guardian links)" "${W}/$(Q "SELECT COUNT(*) FROM Guardians g JOIN ClubMembers m ON m.PersonID=g.ChildPersonID WHERE m.MemberID IN (${MIA},${IVO}) AND g.EndedAt IS NULL AND g.Level='full'")" "0/4"
req GET "/fees/members/${MIA}/family" "${BLAG}"
expect "the club sees one family: Mia's brothers Luka and Ivo (a common payer: the mother; the father erased in R22 is no payer of Luka's)" 200 "([.members[] | select(.IsAnchor == 0) | .MemberID] | sort) == ([${LUKA},${IVO}] | sort)"
CH3=""; for M in ${LUKA} ${MIA} ${IVO}; do req POST "/fees/members/${M}/charges" "${BLAG}" "{\"FeePlanID\":${PL},\"Period\":\"${NX1}\"}"; CH3="${CH3} $(j .ChargeID)"; done
read -r CHL1 CHM1 CHI1 <<< "${CH3}"
check "next month's Trenarina for the three: 35,00 each, open, each with its own HR01 reference" "$(Q "SELECT CONCAT(COUNT(*),'/',SUM(AmountCents),'/',SUM(Status='open'),'/',COUNT(DISTINCT Reference)) FROM Charges WHERE ChargeID IN (${CHL1},${CHM1},${CHI1})")" "3/10500/3/3"
req GET /fees/mine/family-slips "${MAMA}"
expect "Članarine › Zajednička uplatnica: the mother's open charges of the three, in one club" 200 "([.charges[].ChargeID] | index(${CHL1}) != null and index(${CHM1}) != null and index(${CHI1}) != null)"
req GET /fees/mine/family-slips "${BAKA}"; expect "the grandmother (pratnja, no payer) gets nothing to put on one" 200 '(.charges | length) == 0'
req POST /fees/mine/family-slips "${OTAC}" "{\"Charges\":[${CHL1},${CHM1},${CHI1}]}"; expectCode "the father may not put Luka on his (118162: not his to pay)" 403 118162
req POST /fees/mine/family-slips "${MAMA}" "{\"Charges\":[${CHL1},${CHM1},${CHI1}]}"
expect "THE MOTHER'S ONE SLIP: 105,00, one reference, one barcode; the three charges keep their own references" 201 ".slip.Reference as \$r | .slip.AmountCents == 10500 and (\$r | test(\"^0-[0-9]{6}-[0-9]+\$\")) and .copy.Model == \"HR01\" and .copy.Reference == \$r and (.charges | length) == 3 and ([.charges[].Reference | select(. == \$r)] | length) == 0 and (.barcode.Path | length) > 100"
FSLIP=$(j .slip.FamilySlipID); FREF3=$(j .slip.Reference)
fetch "/fees/mine/family-slips/${FSLIP}/pdf" "${MAMA}" "${OUT}/zajednicka.pdf"; check "the family slip as a HUB-3A PDF" "${STATUS} $(head -c 4 "${OUT}/zajednicka.pdf")" "200 %PDF"
if [ "$(uname)" = "Darwin" ] && command -v swift >/dev/null 2>&1; then
    D=$(swift bin/decodeSlipPdf.swift "${OUT}/zajednicka.pdf" 2>/dev/null | head -1)
    echo "$D" | grep -q "HRVHUB30" && echo "$D" | grep -q "${FREF3}" && echo "$D" | grep -q "000000000010500" && ok "its PDF417 read back by macOS's own reader: HRVHUB30 ... 105,00 ... HR01 ${FREF3}" || { BODY="$D"; no "the family barcode read back"; }
fi
req GET "/fees/mine/family-slips/${FSLIP}" "${OTAC}"; expectCode "the father does not see the mother's slip (118163)" 403 118163
{
  echo '<?xml version="1.0" encoding="UTF-8"?>'
  echo '<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02"><BkToCstmrStmt><GrpHdr><MsgId>REH77-3</MsgId></GrpHdr><Stmt><Id>REH77-3</Id><ElctrncSeqNb>3</ElctrncSeqNb>'
  echo "<FrToDt><FrDtTm>${TODAY}T00:00:00</FrDtTm><ToDtTm>${TODAY}T23:59:59</ToDtTm></FrToDt><Acct><Id><IBAN>${IBAN}</IBAN></Id><Ccy>EUR</Ccy></Acct>"
  echo "<Bal><Tp><CdOrPrtry><Cd>OPBD</Cd></CdOrPrtry></Tp><Amt Ccy=\"EUR\">1532.70</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>${TODAY}</Dt></Dt></Bal>"
  echo "<Bal><Tp><CdOrPrtry><Cd>CLBD</Cd></CdOrPrtry></Tp><Amt Ccy=\"EUR\">1612.70</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>${TODAY}</Dt></Dt></Bal>"
  ntry 80.00 CRDT 11 "MARTA PROBA" "Trenarina troje djece" "HR01 ${FREF3}"     # the family reference, 25,00 short
  echo '</Stmt></BkToCstmrStmt></Document>'
} > "${OUT}/izvadak3.xml"
NPAY=$(Q "SELECT COUNT(*) FROM Payments WHERE ClubID=${C}")
upload "/clubs/${C}/statements" "${BLAG}" "${OUT}/izvadak3.xml"
expect "80,00 on the family reference (25,00 short): SUGGESTED, not paid by itself; the balances add up" 201 '.LinesNew == 1 and .Suggested == 1 and .Matched == 0 and .BalanceOk == 1'
STMT3=$(j .StatementID); FTX=$(Q "SELECT TransactionID FROM BankTransactions WHERE StatementID=${STMT3} LIMIT 1")
req GET "/statements/${STMT3}" "${BLAG}"
expect "THE TREASURER SEES THE SPLIT before confirming: oldest due first (Luka 35,00, Mia 35,00, Ivo 10,00), each child by name" 200 "([.lines[] | select(.TransactionID == ${FTX})][0] | .MatchKind == \"family\" and .Why == \"familyShort\" and ([.allocations[] | \"\(.ChargeID):\(.AmountCents)\"] == [\"${CHL1}:3500\",\"${CHM1}:3500\",\"${CHI1}:1000\"]) and ([.allocations[].MemberName] | index(\"Ivo\") != null) and (.familyMembers | length) == 3)"
req POST "/bank-lines/${FTX}/accept-family" "${TAJ}" '{}'; expectCode "the secretary does not confirm money (117002)" 403 117002
req POST "/bank-lines/${FTX}/accept-family" "${BLAG}" '{}'; expect "Prihvati: one payment group, a payment per child" 201 '.PaymentGroupID > 0'
check "Luka's and Mia's paid, Ivo's partly (10,00 of 35,00)" "$(Q "SELECT GROUP_CONCAT(CONCAT(Status,':',PaidCents) ORDER BY ChargeID) FROM Charges WHERE ChargeID IN (${CHL1},${CHM1},${CHI1})")" "paid:3500,paid:3500,partly:1000"
check "... three payments in one group" "$(Q "SELECT COUNT(*) FROM Payments WHERE GroupID=(SELECT PaymentGroupID FROM BankTransactions WHERE TransactionID=${FTX})")" "3"
req GET "/fees/mine/family-slips/${FSLIP}" "${MAMA}"; expect "the mother's slip now SAYS SO: changed (what is left is Ivo's own slip)" 200 '.slip.State == "changed"'
upload "/clubs/${C}/statements" "${BLAG}" "${OUT}/izvadak3.xml"; expect "THE SAME FILE AGAIN adds nothing" 201 '.Known == 1 and .LinesNew == 0'
check "... no payment more than the three" "$(Q "SELECT COUNT(*) FROM Payments WHERE ClubID=${C}")" "$((NPAY + 3))"
# instalments: the mother asks, the club decides
req GET "/fees/mine/${IVO}" "${MAMA}"; expect "Ivo's rest may be asked in instalments (Plaćanje na rate)" 200 "[.charges[] | select(.ChargeID == ${CHI1})][0].MayAskInstalments == 1"
req POST "/fees/mine/charges/${CHI1}/instalment-request" "${MAMA}" '{"Parts":2,"Note":"Molimo na dvije rate."}'; expect "the mother asks for two instalments, with a note" 201 '.Status == "open" and .Parts == 2'; RQ=$(j .RequestID)
req POST "/fees/mine/charges/${CHI1}/instalment-request" "${OTAC}" '{"Parts":3}'; expectCode "the father's second request waits for the first (118169)" 406 118169
check "the treasurer and the president are told (instalment_asked); nobody else" "$(Q "SELECT COUNT(*) FROM Notifications WHERE Type='instalment_asked' AND RefID=${RQ} AND UserID IN ($(uidOf blag),${PRES_UID})")/$(Q "SELECT COUNT(*) FROM Notifications WHERE Type='instalment_asked' AND RefID=${RQ} AND UserID NOT IN ($(uidOf blag),${PRES_UID})")" "2/0"
req GET "/fees/mine/${IVO}" "${OTAC}"; expect "the father does not see the mother's request (her words are hers)" 200 '(.instalmentRequests | length) == 0'
req GET "/fees/mine/${IVO}" "${MAMA}"; expect "the mother sees hers: open" 200 "[.instalmentRequests[] | select(.RequestID == ${RQ})][0].Status == \"open\""
req GET "/clubs/${C}/fees/instalment-requests?Status=open" "${BLAG}"; expect "the console's Rate: the request, its charge and the mother's name" 200 "[.requests[] | select(.RequestID == ${RQ})][0] | .ChargeID == ${CHI1} and .Parts == 2"
P1D=$(day 5); P2D=$(day 35)
req POST "/fees/charges/${CHI1}/instalments" "${BLAG}" "{\"Parts\":[{\"DueDate\":\"${P1D}\",\"AmountCents\":1750},{\"DueDate\":\"${P2D}\",\"AmountCents\":1749}],\"RequestID\":${RQ}}"
expectCode "parts that miss the charge by a cent are refused (118168: they add up to the cent)" 406 118168
req POST "/fees/charges/${CHI1}/instalments" "${BLAG}" "{\"Parts\":[{\"DueDate\":\"${P1D}\",\"AmountCents\":1750},{\"DueDate\":\"${P2D}\",\"AmountCents\":1750}],\"RequestID\":${RQ}}"
expect "the treasurer splits it into 17,50 + 17,50 with their days: the request approved, each part its own reference" 201 "(.parts | length) == 2 and ([.parts[].AmountCents] | add) == 3500 and ([.parts[].Reference] | all(test(\"-9[0-9]{3}[0-9]\$\")))"
IP1=$(j '.parts[0].ChargeID'); IP2=$(j '.parts[1].ChargeID')
check "what was paid (10,00) lands on the first part; the charge itself is cancelled, the request approved, the mother told" "$(Q "SELECT CONCAT((SELECT CONCAT(Status,':',PaidCents) FROM Charges WHERE ChargeID=${IP1}),'|',(SELECT Status FROM Charges WHERE ChargeID=${CHI1}),'|',(SELECT Status FROM InstalmentRequests WHERE RequestID=${RQ}),'|',(SELECT COUNT(*) FROM Notifications WHERE Type='instalment_decided' AND UserID=${MARTA_UID}))")" "partly:1000|cancelled|approved|1"
req POST "/fees/members/${IVO}/cash" "${BLAG}" "{\"AmountCents\":750,\"Allocations\":[{\"ChargeID\":${IP1},\"AmountCents\":750}],\"PayerName\":\"Ante Proba\"}"
expect "the father pays the first part's rest in cash at training" 201 '.PaymentID > 0'
check "the first instalment is paid, the second open" "$(Q "SELECT GROUP_CONCAT(Status ORDER BY InstalmentNo) FROM Charges WHERE ChargeID IN (${IP1},${IP2})")" "paid,open"
req GET "/clubs/${C}/dunning?Day=$(day 43)" "${BLAG}"; expect "REMINDERS FOLLOW THE INSTALMENTS: a week after the second part's day only it is due, never the split charge" 200 "[.preview[] | select(.MemberID == ${IVO}) | .ChargeID] == [${IP2}]"
req POST "/fees/charges/${CHI1}/cancel-to-credit" "${BLAG}" '{"Reason":"Ivo prestaje trenirati"}'
expect "A CHARGE CANCELLED AFTER AN INSTALMENT WAS PAID: the parts go, what was paid (17,50) becomes Ivo's credit" 201 '.ReleasedCents == 1750'
check "both parts cancelled, Ivo's credit 17,50" "$(Q "SELECT GROUP_CONCAT(Status ORDER BY InstalmentNo) FROM Charges WHERE ChargeID IN (${IP1},${IP2})")/$(Q "SELECT IFNULL((SELECT CreditCents FROM MemberCredits WHERE MemberID=${IVO}),0)")" "cancelled,cancelled/1750"
# a member who leaves with a credit
req PUT "/members/${IVO}/left" "${TAJ}" "{\"LeftDate\":\"${TODAY}\",\"Reason\":\"Preselio se\"}"; expect "the secretary marks Ivo as left" 200
req GET "/clubs/${C}/fees/credits" "${BLAG}"; expect "Preplate: a member who left with a credit is listed first" 200 ".credits[0].MemberID == ${IVO} and .credits[0].CreditCents == 1750"
req POST "/fees/members/${IVO}/refunds" "${BLAG}" '{"Method":"cash","AmountCents":2000,"PayeeName":"Marta Proba"}'; expectCode "more than the credit is refused (118174)" 406 118174
req POST "/fees/members/${IVO}/refunds" "${BLAG}" '{"Method":"cash","AmountCents":1000,"PayeeName":"Marta Proba"}'
expect "10,00 PAID BACK IN CASH: an isplatnica with its number, 7,50 left" 201 '.refund.Status == "paid" and .refund.CashDocKind == "isplatnica" and .refund.CashDocNo > 0 and .refund.CreditLeftCents == 750'
check "... a treasury entry out of the cash box, of type refund" "$(Q "SELECT CONCAT(Kind,'|',Type,'|',Source) FROM TreasuryEntries WHERE EntryID=(SELECT TreasuryEntryID FROM CreditRefunds WHERE MemberID=${IVO} AND Method='cash' LIMIT 1)")" "out|refund|refund"
req GET "/fees/members/${IVO}/family" "${BLAG}"; expect "Prebaci bratu ili sestri: Mia, and the payers who may agree (the mother, the father)" 200 "([.members[].MemberID] | index(${MIA}) != null) and ([.payers[].UserID] | index(${MARTA_UID}) != null)"
req POST "/fees/members/${IVO}/credit-transfer" "${BLAG}" "{\"ToMemberID\":${MIA},\"AmountCents\":250,\"AgreedByUserID\":$(uidOf kod),\"AgreedHow\":\"phone\",\"AgreedOn\":\"${TODAY}\"}"
expectCode "only a payer of both may agree (118178: Filip's father is not)" 406 118178
req POST "/fees/members/${IVO}/credit-transfer" "${BLAG}" "{\"ToMemberID\":${MIA},\"AmountCents\":250,\"AgreedByUserID\":${MARTA_UID},\"AgreedHow\":\"phone\",\"AgreedOn\":\"${TODAY}\",\"Note\":\"Majka pristala telefonom\"}"
expect "2,50 MOVED TO MIA WITH THE MOTHER'S AGREEMENT (by phone, today)" 201 '.TransferID > 0'; TRF=$(j .TransferID)
check "logged with who agreed, how and when, and audited; Ivo 5,00 left, Mia 2,50" "$(Q "SELECT CONCAT(AgreedByName,'|',AgreedHow,'|',AgreedOn) FROM CreditTransfers WHERE TransferID=${TRF}")|$(Q "SELECT COUNT(*) FROM AdminActions WHERE Action='fees.credit-transfer' AND TargetID=${IVO} AND Result=1")|$(Q "SELECT IFNULL((SELECT CreditCents FROM MemberCredits WHERE MemberID=${IVO}),0)")|$(Q "SELECT IFNULL((SELECT CreditCents FROM MemberCredits WHERE MemberID=${MIA}),0)")" "Marta Proba|phone|${TODAY}|1|500|250"
req POST "/fees/members/${IVO}/refunds" "${BLAG}" '{"Method":"bank","AmountCents":500,"PayeeName":"Marta Proba","PayeeIban":"HR17 2360 0001 1012 3456 5"}'
expect "the rest BY BANK: prepared -- the order's data and its barcode for the club's own banking (the app sends no money)" 201 '.refund.Status == "prepared" and .order.ToIban == "HR1723600001101234565" and .order.Model == "HR99" and (.barcode.Path | length) > 100'
RFB=$(j .refund.RefundID)
{
  echo '<?xml version="1.0" encoding="UTF-8"?>'
  echo '<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02"><BkToCstmrStmt><GrpHdr><MsgId>REH77-4</MsgId></GrpHdr><Stmt><Id>REH77-4</Id><ElctrncSeqNb>4</ElctrncSeqNb>'
  echo "<FrToDt><FrDtTm>${TODAY}T00:00:00</FrDtTm><ToDtTm>${TODAY}T23:59:59</ToDtTm></FrToDt><Acct><Id><IBAN>${IBAN}</IBAN></Id><Ccy>EUR</Ccy></Acct>"
  echo "<Bal><Tp><CdOrPrtry><Cd>OPBD</Cd></CdOrPrtry></Tp><Amt Ccy=\"EUR\">1612.70</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>${TODAY}</Dt></Dt></Bal>"
  echo "<Bal><Tp><CdOrPrtry><Cd>CLBD</Cd></CdOrPrtry></Tp><Amt Ccy=\"EUR\">1607.70</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>${TODAY}</Dt></Dt></Bal>"
  echo "<Ntry><Amt Ccy=\"EUR\">5.00</Amt><CdtDbtInd>DBIT</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>${TODAY}</Dt></BookgDt><AcctSvcrRef>REH${RUN_ID}12</AcctSvcrRef><NtryDtls><TxDtls><RltdPties><Cdtr><Nm>MARTA PROBA</Nm></Cdtr><CdtrAcct><Id><IBAN>HR1723600001101234565</IBAN></Id></CdtrAcct></RltdPties><RmtInf><Ustrd>Povrat preplate Ivo</Ustrd></RmtInf></TxDtls></NtryDtls></Ntry>"
  echo '</Stmt></BkToCstmrStmt></Document>'
} > "${OUT}/izvadak4.xml"
upload "/clubs/${C}/statements" "${BLAG}" "${OUT}/izvadak4.xml"; expect "the next statement: the outgoing 5,00 to the mother's IBAN" 201 '.LinesNew == 1 and .Outgoing == 1 and .BalanceOk == 1'
check "IT PAYS THE PREPARED REFUND BY ITSELF (same amount, same IBAN), booked in Blagajna as a refund; Ivo's credit 0" "$(Q "SELECT CONCAT(r.Status,'|',e.Type,'|',e.Status) FROM CreditRefunds r JOIN BankTransactions t ON t.TransactionID=r.TransactionID JOIN TreasuryEntries e ON e.EntryID=t.TreasuryEntryID WHERE r.RefundID=${RFB}")|$(Q "SELECT IFNULL((SELECT CreditCents FROM MemberCredits WHERE MemberID=${IVO}),0)")" "paid|refund|booked|0"
# the credit is used on the next charge; family cash
req POST "/fees/members/${MIA}/charges" "${BLAG}" "{\"FeePlanID\":${PL},\"Period\":\"${NX2}\"}"; expect "Mia's next Trenarina USES HER CREDIT (2,50): 32,50 left to pay" 201 '.AmountCents == 3500 and .CreditCents == 250'; CHM2=$(j .ChargeID)
req POST "/fees/members/${LUKA}/charges" "${BLAG}" "{\"FeePlanID\":${PL},\"Period\":\"${NX2}\"}"; CHL2=$(j .ChargeID)
CASHB="{\"AmountCents\":7000,\"Allocations\":[{\"ChargeID\":${CHM2},\"AmountCents\":3250},{\"ChargeID\":${CHL2},\"AmountCents\":3500}],\"CreditMemberID\":${MIA},\"PayerName\":\"Marta Proba\"}"
req POST "/fees/members/${MIA}/cash-family" "${TAJ}" "${CASHB}"; expectCode "the secretary does not take cash (117002)" 403 117002
MAILF=$(Q "SELECT IFNULL(MAX(MailLogID),0) FROM MailLog")
req POST "/fees/members/${MIA}/cash-family" "${BLAG}" "${CASHB}"
expect "FAMILY CASH: 70,00 for Mia and Luka in ONE entry with ONE confirmation's number; the 2,50 over is Mia's credit" 201 '.GroupID > 0 and .ConfirmationNo >= 1 and (.payments | length) == 2'; GRP=$(j .GroupID)
check "one uplatnica in the cash box for the group; both charges paid; Mia's credit 2,50" "$(Q "SELECT COUNT(*) FROM TreasuryEntries WHERE PaymentID IN (SELECT PaymentID FROM Payments WHERE GroupID=${GRP}) AND StornoOfEntryID IS NULL AND CashDocNo IS NOT NULL")|$(Q "SELECT GROUP_CONCAT(Status ORDER BY ChargeID) FROM Charges WHERE ChargeID IN (${CHM2},${CHL2})")|$(Q "SELECT IFNULL((SELECT CreditCents FROM MemberCredits WHERE MemberID=${MIA}),0)")" "1|paid,paid|250"
check "the confirmation mailed to whoever pays for EVERY child on it: the mother (Luka and Mia); not the father, who pays for Mia only (it names Luka)" "$(Q "SELECT COUNT(*) FROM MailLog WHERE Kind='payment_confirmation' AND MailLogID > ${MAILF} AND ToMail='$(E mama)'") $(Q "SELECT COUNT(*) FROM MailLog WHERE Kind='payment_confirmation' AND MailLogID > ${MAILF} AND ToMail='$(E otac)'")" "1 0"
fetch "/payment-groups/${GRP}/confirmation" "${BLAG}" "${OUT}/potvrda-obitelj.pdf"; check "the group's confirmation as a PDF" "${STATUS} $(head -c 4 "${OUT}/potvrda-obitelj.pdf")" "200 %PDF"
# two parents
req GET "/fees/mine/${MIA}" "${MAMA}"; MP=$(j "[.payments[] | select(.GroupID == ${GRP})] | length")
req GET "/fees/mine/${MIA}" "${OTAC}"
expect "TWO PARENTS: the father sees Mia's charges paid and the family cash payment the mother sees" 200 "([.charges[] | select(.ChargeID == ${CHM2})][0].Status == \"paid\") and ([.payments[] | select(.GroupID == ${GRP})] | length) == ${MP} and ${MP} == 1"
echo "${BODY}" | grep -q "$(E mama)" && no "the mother's address in the father's answer" || ok "... and no address of the mother's anywhere in it"
fetch "/fees/mine/payment-groups/${GRP}/confirmation" "${MAMA}" "${OUT}/x.pdf"; check "the mother (a payer of both children) opens the group's confirmation" "${STATUS} $(head -c 4 "${OUT}/x.pdf")" "200 %PDF"
req GET "/fees/mine/payment-groups/${GRP}/confirmation" "${OTAC}"; expectCode "the father pays for Mia only: Luka's half is not his to read (118183)" 403 118183

# ===========================================================================================================================
section R30 "Članska iskaznica i dolazak skeniranjem (§4.23)"
# Task 78: Luka's card on his mother's phone (made once, with its key: the phone makes the code every 30 s with no signal), the
# grandmother holds it but prints nothing, a PRINTED card for a child without a phone (its PDF names "Luka P." and nothing more;
# printing again cancels the one before), the coach's CHECK-IN LIST (the keys, the cancelled cards, the fee as his role sees it);
# the codes checked as the coach's phone checks them (dist/'s cardRules: the same file the app's twin is held to); a scan sent
# from a phone with no signal, marked; TWO COACHES ON ONE CHILD: the later mark wins, the earlier one is logged as lost ONCE.
CR="${HERE}/dist/modules/core/cards/cardRules.js"
# appCode REF KEY SECONDS-FROM-NOW 0|1 (1 = made from the phone's copy, with no signal); printCode REF KEY; verdict LIST.json CODE
appCode() { node -e 'const c=require(process.argv[1]);console.log(c.appCode(process.argv[2],process.argv[3],Date.now()+Number(process.argv[4])*1000,process.argv[5]==="1"))' -- "${CR}" "$@"; }
printCode() { node -e 'const c=require(process.argv[1]);console.log(c.printCode(process.argv[2],process.argv[3]))' -- "${CR}" "$@"; }
verdict() { node -e 'const c=require(process.argv[1]);const l=JSON.parse(require("fs").readFileSync(process.argv[2],"utf8"));const v=c.verifyCode(process.argv[3],l.cards,l.cancelled,Date.parse(l.my.ServerTime));console.log(v.ok?(v.offline?"ok offline":"ok"):v.why)' -- "${CR}" "$@"; }
tamper() { node -e 'const s=process.argv[1];const l=s.slice(-1);console.log(s.slice(0,-1)+(l==="0"?"1":"0"))' -- "$1"; }
iso() { node -e 'console.log(new Date(Date.now()+Number(process.argv[1])*1000).toISOString())' -- "$1"; }
req GET /cards/mine "${MAMA}"; expect "the mother opens Članska iskaznica: Luka's card with its key (the phone makes the code itself)" 200 "[.members[] | select(.MemberID == ${LUKA})][0] | .card.CardID > 0 and (.card.Key | test(\"^[0-9a-f]{64}$\")) and (.card.Ref | length) == 16 and .MemberNo == 20 and .Level == \"full\""
CARD=$(j "[.members[] | select(.MemberID == ${LUKA})][0].card.CardID"); REF=$(j "[.members[] | select(.MemberID == ${LUKA})][0].card.Ref"); KEY=$(j "[.members[] | select(.MemberID == ${LUKA})][0].card.Key")
req GET /cards/mine "${MAMA}"; check "opened again: the same card (made once)" "$(j "[.members[] | select(.MemberID == ${LUKA})][0].card.CardID") $(Q "SELECT COUNT(*) FROM MemberCards WHERE MemberID=${LUKA} AND Kind='app'")" "${CARD} 1"
req GET /cards/mine "${BAKA}"; expect "the grandmother (pratnja) holds the same card, without the member number or the category" 200 "[.members[] | select(.MemberID == ${LUKA})][0] | .card.CardID == ${CARD} and .MemberNo == null and .Category == null and .CanPrint == 0"
req POST "/members/${LUKA}/cards/print" "${BAKA}" '{}'; expectCode "... and prints none (118187)" 403 118187
req POST "/members/${LUKA}/cards/print" "${KOD}" '{}'; expectCode "another child's parent: nothing of Luka's card (118186)" 403 118186
C1=$(appCode "${REF}" "${KEY}" 0 0)
echo "${C1}" | grep -qE '^NT1A\.[0-9A-Z]{16}\.[0-9A-Z]+\.N\.[0-9A-Z]{16}$' && ! echo "${C1}" | grep -qiE 'luka|proba|http' \
    && ok "THE CODE holds no name, no OIB, no health data, no link: NT1A.<the card's random ref>.<the 30-s window>.N.<a MAC>" || { BODY="${C1}"; no "the code's form"; }
req POST "/members/${LUKA}/cards/print" "${MAMA}" '{}'; expect "for a child without a phone the mother prints a card: Iskaznica 1" 201 '.Kind == "print" and .PrintNo == 1'; P1=$(j .CardID)
fetch "/cards/${P1}/pdf" "${MAMA}" "${OUT}/iskaznica-1.pdf"; TXT=$(node bin/pdfText.js "${OUT}/iskaznica-1.pdf" 2>/dev/null | tr '\n' ' ')
echo "${TXT}" | grep -q "Luka P\." && ! echo "${TXT}" | grep -qE "Luka Proba|Ilica|2015-05-05|5\. 5\. 2015" \
    && ok "its PDF: \"Luka P.\", the club, the group -- not the surname, the address, the birth date" || { BODY="${TXT:0:200}"; no "the printed card's PDF"; }
req POST "/members/${LUKA}/cards/print" "${MAMA}" '{}'; expect "printed again (the first one lost): Iskaznica 2" 201 '.PrintNo == 2'; P2=$(j .CardID)
check "... and Iskaznica 1 is cancelled by it, the reason kept" "$(Q "SELECT CONCAT(Status,' ',CancelReason) FROM MemberCards WHERE CardID=${P1}")" "cancelled reprint"
# Luka's stay in U11 began today (the rehearsal made him today), so the check-in is at today's extra training, made by the coach
req POST "/clubs/${C}/events" "${TREN}" "{\"Kind\":\"training\",\"Title\":\"Dodatni trening U11\",\"GroupIDs\":[${G11}],\"PlaceID\":${FIELD},\"StartLocal\":\"${TODAY} 08:00\",\"EndLocal\":\"${TODAY} 09:30\",\"RsvpOn\":0}"
expect "the coach adds an extra U11 training today" 201 '.EventID > 0'; EV2=$(j .EventID); PAST2="${TODAY}"
req GET "/events/${EV2}/attendance/cards?Date=${PAST2}" "${TREN}"; echo "${BODY}" > "${TMP}/checkin.json"
expect "the coach's CHECK-IN LIST for today's U11 training: Luka's app card and Iskaznica 2 with their keys, Iskaznica 1 among the cancelled" 200 "([.cards[] | select(.MemberID == ${LUKA})] | map(.Kind) | sort) == [\"app\",\"print\"] and ([.cancelled[] | select(.MemberID == ${LUKA})] | length) == 1 and .my.CanWrite == 1"
expect "... the fee as a coach sees it on his roster: the state only, no amount, nothing medical" 200 '.my.Fees == "state" and ([.fees[] | has("Owes")] | any | not) and (tostring | test("Cents|Medical|FitUntil|Oib") | not)'
req GET "/events/${EV2}/attendance/cards?Date=${PAST2}" "${TAJ}"; expect "the secretary's list: \"owes or not\" only, as on her roster" 200 '.my.Fees == "owes" and ([.fees[] | has("FeeState")] | any | not)'
req GET "/events/${EV2}/attendance/cards?Date=${PAST2}" "${TREN2}"; expectCode "Iva (U9's coach) gets no list of U11's (117721)" 403 117721
req GET "/events/${EV2}/attendance/cards?Date=${PAST2}" "${BLAG}"; expectCode "nor does the treasurer: the sheet is not hers (117721)" 403 117721
check "ON THE COACH'S PHONE, WITH NO SIGNAL: the mother's code now is accepted" "$(verdict "${TMP}/checkin.json" "$(appCode "${REF}" "${KEY}" 0 0)")" "ok"
check "... the card opened from her phone's copy (no signal there either) is accepted WITH THE MARK" "$(verdict "${TMP}/checkin.json" "$(appCode "${REF}" "${KEY}" 0 1)")" "ok offline"
check "... a screenshot of 3 minutes ago is not (expired)" "$(verdict "${TMP}/checkin.json" "$(appCode "${REF}" "${KEY}" -180 0)")" "expired"
P2KEY=$(jq -r "[.cards[] | select(.CardID == ${P2})][0].Key" "${TMP}/checkin.json")
check "... Iskaznica 2 (printed, its code fixed) is accepted" "$(verdict "${TMP}/checkin.json" "$(printCode "$(Q "SELECT Ref FROM MemberCards WHERE CardID=${P2}")" "${P2KEY}")")" "ok"
check "... Iskaznica 1 is cancelled" "$(verdict "${TMP}/checkin.json" "$(printCode "$(Q "SELECT Ref FROM MemberCards WHERE CardID=${P1}")" "${KEY}")")" "cancelled"
check "... a stranger's card (another club's) is unknown, a changed letter forged" "$(verdict "${TMP}/checkin.json" "$(node -e 'const c=require(process.argv[1]);console.log(c.appCode(c.newRef(),c.newKeyHex(),Date.now(),false))' -- "${CR}")") $(verdict "${TMP}/checkin.json" "$(tamper "$(appCode "${REF}" "${KEY}" 0 0)")")" "unknown forged"
T0=$(iso -600); T1=$(iso -300); T2=$(iso -120)
req PUT "/events/${EV2}/attendance" "${TREN}" "{\"Date\":\"${PAST2}\",\"Marks\":[{\"MemberID\":${LUKA},\"Status\":\"present\",\"TappedAt\":\"${T0}\",\"Via\":\"scan\",\"ScanMark\":\"offline\"}]}"
expect "the coach's scan, sent when the signal came back: Luka present" 200 '.results[0].Result == "new"'
check "... on the sheet as a scan of a card shown with no signal" "$(Q "SELECT CONCAT(Status,' ',Via,' ',ScanMark) FROM Attendance WHERE EventID=${EV2} AND OccurDate='${PAST2}' AND MemberID=${LUKA}")" "present scan offline"
req GET "/events/${EV2}/attendance?Date=${PAST2}" "${TREN}"; expect "the sheet says it too (Via, ScanMark) -- and an older app simply ignores the two fields" 200 "[.players[] | select(.MemberID == ${LUKA})][0] | .Via == \"scan\" and .ScanMark == \"offline\""
req PUT "/events/${EV2}/attendance" "${TAJ}" "{\"Date\":\"${PAST2}\",\"Marks\":[{\"MemberID\":${LUKA},\"Status\":\"late\",\"TappedAt\":\"${T2}\"}]}"
expect "TWO COACHES, ONE CHILD: the secretary, online, marks Luka late" 200 '.results[0].Result == "changed"'
OFF="{\"Date\":\"${PAST2}\",\"Marks\":[{\"MemberID\":${LUKA},\"Status\":\"absent\",\"TappedAt\":\"${T1}\"}]}"
req PUT "/events/${EV2}/attendance" "${TREN}" "${OFF}"; expect "... Toni's earlier tap (absent, made offline) arrives after hers: it does not win" 200 '.results[0].Result == "stale"'
check "THE LATER ONE WINS: Luka stays late, by the secretary" "$(Q "SELECT CONCAT(Status,' ',ByName) FROM Attendance WHERE EventID=${EV2} AND OccurDate='${PAST2}' AND MemberID=${LUKA}")" "late Tanja Proba"
check "... AND BOTH ARE IN THE LOG: her change (Toni's scan replaced) and his lost tap (whose mark stood, since when)" "$(Q "SELECT GROUP_CONCAT(CONCAT(Outcome,':',OldStatus,'>',NewStatus,':',ByName,':',PrevByName) ORDER BY ChangeID SEPARATOR ' | ') FROM AttendanceChanges WHERE AttendanceID=(SELECT AttendanceID FROM Attendance WHERE EventID=${EV2} AND OccurDate='${PAST2}' AND MemberID=${LUKA})")" "changed:present>late:Tanja Proba:Toni Trener | lost:late>absent:Toni Trener:Tanja Proba"
req PUT "/events/${EV2}/attendance" "${TREN}" "${OFF}"; req PUT "/events/${EV2}/attendance" "${TREN}" "${OFF}"
check "his phone sends the same batch twice more (no answer came): nothing more in the log" "$(Q "SELECT COUNT(*) FROM AttendanceChanges WHERE AttendanceID=(SELECT AttendanceID FROM Attendance WHERE EventID=${EV2} AND OccurDate='${PAST2}' AND MemberID=${LUKA})")" "2"
req GET "/events/${EV2}/attendance?Date=${PAST2}" "${TREN}"; expect "Promjene evidencije shows the lost tap with both names" 200 '[.changes[] | select(.Outcome == "lost")][0] | .ByName == "Toni Trener" and .PrevByName == "Tanja Proba" and .NewStatus == "absent" and .OldStatus == "late"'
req POST "/cards/${CARD}/cancel" "${MAMA}" '{"Reason":"renewed"}'; expect "the mother's phone is lost: Nova iskaznica na mobitelu cancels the app card" 201 '.Status == "cancelled" and .CancelReason == "renewed"'
req GET /cards/mine "${MAMA}"; NEWCARD=$(j "[.members[] | select(.MemberID == ${LUKA})][0].card.CardID"); [ -n "${NEWCARD}" ] && [ "${NEWCARD}" != "${CARD}" ] && [ "${NEWCARD}" != "null" ] && ok "the next opening makes a new one (a new key)" || no "a new app card"
req GET "/events/${EV2}/attendance/cards?Date=${PAST2}" "${TREN}"; echo "${BODY}" > "${TMP}/checkin2.json"
check "the coach's next list: the old phone's code reads \"cancelled\"" "$(verdict "${TMP}/checkin2.json" "$(appCode "${REF}" "${KEY}" 0 0)")" "cancelled"
req GET "/members/${LUKA}/cards" "${PRES}"; expect "the president's console: Luka's cards with who made and cancelled each, why -- never a key or a ref" 200 '(.cards | length) == 4 and ([.cards[] | select(.Status == "active")] | length) == 2 and (tostring | test("\"(Key|Ref|SecretEnc)\"") | not)'
req GET "/members/${LUKA}/cards" "${TREN}"; expectCode "a coach has no card history (118186)" 403 118186
req GET /user/export/me "${MAMA}"; expect "the mother's own export lists the four cards she made (one also cancelled) -- no key, no code" 200 '([.data.memberCardsByYou[] | select(.Member == "Luka Proba")] | length) == 4 and (.data.memberCardsByYou | tostring | test("Key|Ref|NT1") | not)'

# ===========================================================================================================================
section R31 "Utakmica momčadi: sastav, postava, zapisnik uživo, statistika (§4.24)"
# Task 79: the U11's match tonight at NK Gost, made by the coach in the calendar (the opponent, the gathering time); THE SQUAD FROM
# "DOLAZIM" ONLY, Filip without a valid certificate blocked (football's rule) and the look logged; THE CALL to Luka's adults with the
# gathering time; the lineup kept to the coach until he shows it; THE MATCH TAPPED BY ONE PERSON (a batch sent twice counts once, the
# secretary cannot tap over him, an undo), Filip's father sees the score but not who scored (Luka is under 12), Luka's mother does;
# the end tells the families once; the report to share names no child under 12 as a scorer; the coach's season and its CSV; the
# fixtures by CSV (checked first, then made); the age limit only stricter, the president's; the mother's export.
req POST "/clubs/${C}/events" "${TREN}" "{\"Kind\":\"match\",\"GroupIDs\":[${G11}],\"PlaceText\":\"Stadion NK Gost\",\"StartLocal\":\"${TODAY} 23:00\",\"EndLocal\":\"${TODAY} 23:59\",\"MeetMinutes\":45,\"RsvpOn\":1,\"RsvpDeadlineHours\":0,\"Opponent\":\"NK Gost\"}"
expect "the coach puts tonight's U11 match at NK Gost in the calendar, okupljanje 45 minutes before" 201 '.EventID > 0'; MEV=$(j .EventID)
req GET "/events/${MEV}/match?Date=${TODAY}" "${TREN}"; expect "Termin › Utakmica: a football match (two halves), the coach picks, the U11's list to pick from" 200 ".match.SportCode == \"nogomet\" and .match.Periods == 2 and .my.Picker == 1 and ([.candidates[] | select(.MemberID == ${LUKA} or .MemberID == ${FILIP})] | length) == 2"
req GET "/events/${MEV}/match?Date=${TODAY}" "${BLAG}"; expect "the treasurer (a club role) sees the match, but picks nobody: no list to pick from" 200 '.my.Picker == 0 and (.candidates | length) == 0'
req GET "/events/${MEV}/match?Date=${TODAY}" "${TATA}"; expect "the erased father's old token (R22) opens nothing" 401
req PUT "/events/${MEV}/match" "${TREN}" "{\"Date\":\"${TODAY}\",\"Venue\":\"away\",\"Competition\":\"Liga U11\",\"Periods\":2,\"PeriodMinutes\":25}"; expect "away, Liga U11, two halves of 25 minutes" 200 '.TeamMatchID > 0'
req PUT "/events/${MEV}/match/squad" "${TREN}" "{\"Date\":\"${TODAY}\",\"MemberIDs\":[${LUKA}]}"; expectCode "Luka has not said \"Dolazim\" yet: not in the squad (118194)" 406 118194
req PUT "/events/${MEV}/replies" "${MAMA}" "{\"Date\":\"${TODAY}\",\"MemberID\":${LUKA},\"Answer\":\"yes\"}"; expect "the mother: \"Dolazim\" for Luka" 200
req PUT "/events/${MEV}/replies" "${KOD}" "{\"Date\":\"${TODAY}\",\"MemberID\":${FILIP},\"Answer\":\"yes\"}"; expect "Filip's father: \"Dolazim\" for Filip" 200
LOGS0=$(Q "SELECT COUNT(*) FROM SensitiveAccessLog WHERE ClubID=${C} AND Context='squad'")
req PUT "/events/${MEV}/match/squad" "${TREN}" "{\"Date\":\"${TODAY}\",\"MemberIDs\":[${LUKA},${FILIP}]}"; expectCode "FILIP HAS NO VALID CERTIFICATE: football blocks him from the squad (118195)" 406 118195
check "... and that look at the certificates is in the sensitive-data log (context squad)" "$(Q "SELECT COUNT(*) FROM SensitiveAccessLog WHERE ClubID=${C} AND Context='squad'")" "$((LOGS0 + 1))"
req PUT "/events/${MEV}/match/squad" "${TREN}" "{\"Date\":\"${TODAY}\",\"MemberIDs\":[${LUKA}]}"; expect "the squad: Luka (his certificate runs out soon, but is valid today)" 200 '.squad.Called == 1'
req POST "/events/${MEV}/match/call" "${TREN}" "{\"Date\":\"${TODAY}\"}"; expect "Pošalji poziv: Luka's adults told (by mail too, where they have no phone with the app)" 201 '.Called == 1 and .Told == 2'
check "THE CALL with the gathering time: the mother and the grandmother (pratnja), once each -- the father erased his account in R22" "$(Q "SELECT COUNT(DISTINCT n.UserID), SUM(n.Message LIKE '%okupljanje 22:15%'), SUM(n.UserID IN ($(uidOf mama),$(uidOf baka))) FROM Notifications n WHERE n.Type='match_called' AND n.RefID=(SELECT TeamMatchID FROM TeamMatches WHERE EventID=${MEV})" | tr '\t' ' ')" "2 2 2"
req POST "/events/${MEV}/match/call" "${TREN}" "{\"Date\":\"${TODAY}\"}"; expectCode "sent again: nobody new to tell (118209)" 406 118209
req PUT "/events/${MEV}/match/lineup" "${TREN}" "{\"Date\":\"${TODAY}\",\"Lines\":[{\"MemberID\":${LUKA},\"Starter\":1,\"Position\":\"FW\",\"ShirtNo\":9,\"Captain\":1}],\"LineupShow\":\"now\"}"
expectCode "shown now, the lineup must be whole (five starters and a goalkeeper: 118201)" 406 118201
req PUT "/events/${MEV}/match/lineup" "${TREN}" "{\"Date\":\"${TODAY}\",\"Lines\":[{\"MemberID\":${LUKA},\"Starter\":1,\"Position\":\"FW\",\"ShirtNo\":9,\"Captain\":1}],\"LineupShow\":\"manual\"}"; expect "kept to the coach until he shows it: Luka, forward, no. 9, captain" 200
req GET "/events/${MEV}/match?Date=${TODAY}" "${MAMA}"; expect "the mother sees Luka in the squad, not the lineup yet" 200 ".match.LineupVisible == 0 and ([.players[] | select(.MemberID == ${LUKA})] | length) == 1 and ([.players[] | select(.Position != \"\" and .Position != null)] | length) == 0"
U1="r31-$(openssl rand -hex 4)-0001"; U2="r31-$(openssl rand -hex 4)-0002"; U3="r31-$(openssl rand -hex 4)-0003"; U4="r31-$(openssl rand -hex 4)-0004"
TAPS="{\"Date\":\"${TODAY}\",\"Taps\":[{\"ClientID\":\"${U1}\",\"Kind\":\"period_start\",\"Period\":1},{\"ClientID\":\"${U2}\",\"Kind\":\"goal\",\"Period\":1,\"Minute\":7,\"MemberID\":${LUKA}},{\"ClientID\":\"${U3}\",\"Kind\":\"goal\",\"Side\":\"them\",\"Period\":1,\"Minute\":9}]}"
req POST "/events/${MEV}/match/events" "${TREN}" "${TAPS}"; expect "THE COACH TAPS: kick-off, Luka's goal in the 7th minute, theirs in the 9th: 1:1" 201 '([.results[] | select(.Result == "new")] | length) == 3 and .match.OurScore == 1 and .match.TheirScore == 1 and .match.Status == "live"'
req POST "/events/${MEV}/match/events" "${TREN}" "${TAPS}"; expect "the same batch again (no answer came back to his phone): nothing counted twice" 201 '([.results[] | select(.Result == "same")] | length) == 3 and .match.OurScore == 1'
req POST "/events/${MEV}/match/events" "${TAJ}" "{\"Date\":\"${TODAY}\",\"Taps\":[{\"ClientID\":\"r31-taj-00000001\",\"Kind\":\"goal\",\"Period\":1,\"Minute\":10,\"MemberID\":${LUKA}}]}"
expect "ONE PERSON TAPS: the secretary's tap is refused while Toni scores it" 201 ".results[0].Result == \"refused\" and .results[0].Code == $((118000 + 202)) and .match.OurScore == 1"
req GET "/events/${MEV}/match?Date=${TODAY}" "${KOD}"; expect "FILIP'S FATHER (on the list) sees the score live, NOT WHO SCORED: Luka is under 12" 200 '.match.OurScore == 1 and ([.events[] | select(.Kind == "goal" and .Side == "us")] | all(.MemberID == null and .Hidden == 1))'
req GET "/events/${MEV}/match?Date=${TODAY}" "${MAMA}"; expect "Luka's mother sees his goal" 200 "[.events[] | select(.Kind == \"goal\" and .Side == \"us\")][0].MemberID == ${LUKA}"
req POST "/events/${MEV}/match/events" "${TREN}" "{\"Date\":\"${TODAY}\",\"Taps\":[{\"ClientID\":\"${U4}\",\"Kind\":\"undo\",\"UndoesClientID\":\"${U3}\"},{\"ClientID\":\"r31-end-0000001\",\"Kind\":\"end\",\"Period\":2}]}"
expect "Poništi: theirs was offside, 1:0; Kraj utakmice" 201 '.match.OurScore == 1 and .match.TheirScore == 0 and .match.Status == "finished"'
check "THE END told the squad's families once (Luka's mother and grandmother; not the coach who tapped it)" "$(Q "SELECT COUNT(*), COUNT(DISTINCT UserID), SUM(Message LIKE 'Rezultat: NK Gost – NK Proba U11 0:1%') FROM Notifications WHERE Type='match_result' AND RefID=(SELECT TeamMatchID FROM TeamMatches WHERE EventID=${MEV})" | tr '\t' ' ')" "2 2 2"
req GET "/events/${MEV}/match/report?Date=${TODAY}&Lang=hr" "${TREN}"
expect "Podijeli izvještaj: the score, the competition -- and NO SCORER NAMED UNDER 12" 200 '(.text | test("NK Gost – NK Proba U11 0:1")) and (.text | test("Liga U11")) and (.text | test("Strijelci se ne objavljuju za mlađe od 12 godina.")) and (.text | test("Strijelci:") | not)'
NAMED=$(Q "CALL MemberConsentCheck(${LUKA}, 'results_names', @h); SELECT @h")
[ "${NAMED}" = "1" ] && W="Luka Proba" || W="#9"
echo "${BODY}" | jq -r .text | grep -q "Nastupili: ${W}" && ok "... who played by name only with the parents' consent (results_names), else the shirt number: \"${W}\"" || no "the report's names"
req GET "/clubs/${C}/matches/stats?GroupID=${G11}" "${TREN}"; expect "the coach's season (Utakmice › Sezona): 1 won, Luka one match, one goal -- by surname, no ranking of the young" 200 ".record.won == 1 and ([.players[] | select(.MemberID == ${LUKA})][0] | .apps == 1 and .goals == 1) and (.scorers | length) == 0"
req GET "/clubs/${C}/matches/stats?GroupID=${G11}" "${MAMA}"; expectCode "a parent has no season table (118212)" 403 118212
fetch "/clubs/${C}/matches/stats.csv?GroupID=${G11}&Lang=hr" "${TREN}" "${OUT}/utakmice-u11.csv"
head -c 40 "${OUT}/utakmice-u11.csv" | grep -q "Prezime;Ime;Nastupi" && grep -q "Proba;Luka;1;" "${OUT}/utakmice-u11.csv" && ok "... and as a CSV for Excel (; and the BOM): Proba;Luka;1;…" || { BODY="$(head -c 200 "${OUT}/utakmice-u11.csv")"; no "the season's CSV"; }
FX="Datum;Vrijeme;Protivnik;Domaćin;Natjecanje\n$(day 14 | awk -F- '{print $3"."$2"."$1"."}');10:00;NK Sjever;D;Liga U11\n$(day 21 | awk -F- '{print $3"."$2"."$1"."}');11:30;NK Jug;G;Liga U11\n31.02.2027;10:00;NK Krivi;D;Liga U11"
req POST "/clubs/${C}/matches/import" "${TREN}" "{\"GroupID\":${G11},\"Csv\":\"${FX}\",\"Apply\":0}"; expect "the season's fixtures from a CSV, checked first: a 31st of February named on its line, nothing made" 201 '(.errors | length) == 1 and .errors[0].line == 4 and .errors[0].field == "date" and .made.Applied == 0'
FX2="Datum;Vrijeme;Protivnik;Domaćin;Natjecanje\n$(day 14 | awk -F- '{print $3"."$2"."$1"."}');10:00;NK Sjever;D;Liga U11\n$(day 21 | awk -F- '{print $3"."$2"."$1"."}');11:30;NK Jug;G;Liga U11"
req POST "/clubs/${C}/matches/import" "${TREN}" "{\"GroupID\":${G11},\"Csv\":\"${FX2}\",\"Apply\":1}"; expect "... corrected and made: two matches in the calendar" 201 '.made.New == 2 and .made.Applied == 1'
check "they are the U11's matches with their opponents, from the CSV" "$(Q "SELECT GROUP_CONCAT(CONCAT(e.Opponent,':',tm.Venue,':',tm.Source) ORDER BY e.StartLocal) FROM Events e JOIN TeamMatches tm ON tm.EventID=e.EventID WHERE e.ClubID=${C} AND tm.Source='csv'")" "NK Sjever:home:csv,NK Jug:away:csv"
req POST "/clubs/${C}/matches/import" "${TREN}" "{\"GroupID\":${G11},\"Csv\":\"${FX2}\",\"Apply\":1}"; expect "the same file again: both duplicates, nothing made" 201 '.made.New == 0 and .made.Duplicates == 2'
req PUT "/clubs/${C}/matches/settings" "${TREN}" '{"StatsMinAge":14}'; expectCode "the age limit is the board's, not the coach's (118212)" 403 118212
req PUT "/clubs/${C}/matches/settings" "${PRES}" '{"StatsMinAge":10}'; expectCode "... and only stricter than 12 (42254)" 406 42254
req PUT "/clubs/${C}/matches/settings" "${PRES}" '{"StatsMinAge":14}'; expect "the president makes it 14" 200
req GET /user/export/me "${MAMA}"; expect "the mother's own export: Luka's squad and his goal" 200 '([.data.teamMatchSquadsOfYou[] | select(.Name == "Luka" and .Opponent == "NK Gost")] | length) == 1 and ([.data.teamMatchTapsOfYou[] | select(.Kind == "goal")] | length) == 1'

# ===========================================================================================================================
section R32 "Glasanja: pravila iz statuta, popis birača, prigovor (§4.25)"
# Task 80: the president types the statute's rules (each with its article; a coach and the secretary cannot), another board member
# confirms them (not the one who typed); the preview shows the roll with every exclusion's reason; the call freezes it with its number
# and day; a member typed in later is not on it, a consent given later does not change it -- the mother objects, the secretary accepts
# and the row is corrected in the log; a minor under 14 gets no consent form; the grandmother (pratnja) sees nothing; a vote of the
# board, whose electronic voting the statute does not provide for, is only a consultation; the roll as a PDF starts with the notice.
req POST "/clubs/${C}/members" "${TAJ}" "{\"Name\":\"Ema\",\"Surname\":\"Proba\",\"BirthDate\":\"$((YEAR - 15))-04-04\",\"Sex\":\"f\",\"JoinedDate\":\"2023-09-01\",\"Contacts\":[{\"Name\":\"Marta Proba\",\"Relation\":\"mother\",\"Email\":\"$(E mama)\",\"IsPayer\":1}]}"
expect "Ema Proba, Luka's sister ($((YEAR - 15)), so 14 or 15), typed in as a member" 201 '.MemberID > 0'; EMA=$(j .MemberID)
fetch "/clubs/${C}/members/claim-letters" "${TAJ}" "${OUT}/pismo-ema.pdf" POST "{\"MemberIDs\":[${EMA}]}"
ECODE=$(node bin/pdfClaimCodes.js "${OUT}/pismo-ema.pdf" 2>/dev/null | head -1)
req POST /members/claim "${MAMA}" "{\"Code\":\"${ECODE}\",\"As\":\"guardian\",\"Relation\":\"mother\"}"; expect "the mother claims her with the letter's code: Ema's guardian" 201 ".MemberID == ${EMA}"
ZDRAVKO=$(Q "SELECT MemberID FROM ClubMembers WHERE ClubID=${C} AND Name='Zdravko' LIMIT 1")
STAT="{\"AdoptedOn\":\"2020-02-02\",\"Reference\":\"Statut NK Proba (primjer)\",\"VoterCategories\":[\"active\",\"executive\"],\"VotersArticle\":\"12\",\"FeeRule\":\"membership\",\"FeeArticle\":\"13\",\"MinorsVote\":1,\"MinorsArticle\":\"14\",\"ParentVotes\":0,\"ProxiesAllowed\":0,\"SecretAllowed\":1,\"SecretArticle\":\"21\",\"Bodies\":[{\"Body\":\"assembly\",\"Article\":\"18\",\"Quorum\":\"half\",\"QuorumArticle\":\"19\",\"EVote\":1,\"EVoteArticle\":\"20\"},{\"Body\":\"board\",\"Article\":\"25\",\"Quorum\":\"half\",\"QuorumArticle\":\"26\",\"EVote\":0}],\"Types\":[{\"TypeCode\":\"annual_report\",\"Body\":\"assembly\",\"Majority\":\"present_half\",\"Secret\":0,\"Article\":\"18\"},{\"TypeCode\":\"financial_report\",\"Body\":\"assembly\",\"Majority\":\"present_half\",\"Secret\":0,\"Article\":\"18\"},{\"TypeCode\":\"election\",\"Body\":\"assembly\",\"Majority\":\"present_half\",\"Secret\":1,\"Article\":\"22\"},{\"TypeCode\":\"statute_change\",\"Body\":\"assembly\",\"Majority\":\"all_two_thirds\",\"Secret\":0,\"Article\":\"23\"},{\"TypeCode\":\"fee\",\"Body\":\"assembly\",\"Majority\":\"present_half\",\"Secret\":0},{\"TypeCode\":\"other\",\"Body\":\"board\",\"Majority\":\"present_half\",\"Secret\":0}]}"
req GET "/clubs/${C}/votes" "${TREN}"; expectCode "Glasanja are the board's: the coach is refused (118225)" 403 118225
req PUT "/clubs/${C}/statute/draft" "${TAJ}" "${STAT}"; expectCode "the secretary does not type the statute's rules: the president does (118222)" 403 118222
req PUT "/clubs/${C}/statute/draft" "${PRES}" "$(echo "${STAT}" | sed 's/"MinorsArticle":"14"/"MinorsArticle":""/')"; expectCode "a rule that allows something needs its article (minors' votes without one: 42256)" 406 42256
req PUT "/clubs/${C}/statute/draft" "${PRES}" "${STAT}"; expect "the president types them: voters čl. 12, the fee čl. 13, minors 14+ čl. 14, the assembly votes electronically (čl. 20), the board does not" 200 '.statute.Status == "draft" and .statute.Version == 1'; STATID=$(j .statute.StatuteID)
req POST "/clubs/${C}/votes/preview" "${PRES}" '{"TypeCode":"annual_report"}'; expectCode "no vote before the rules are confirmed (118227)" 406 118227
req POST "/statutes/${STATID}/confirm" "${PRES}"; expectCode "the president cannot confirm what she typed (118223)" 403 118223
req POST "/statutes/${STATID}/confirm" "${BLAG}"; expect "the treasurer confirms them: version 1 is the club's rules" 200 '.statute.Status == "confirmed"'
req GET "/clubs/${C}/statute" "${TAJ}"; expect "Statut: the kinds the president left without an article read as the app's proposal, with its source" 200 '.current.Version == 1 and ([.current.Types[] | select(.TypeCode == "fee")][0].Article == "") and ([.defaults.Types[] | select(.TypeCode == "fee")][0].Source | length) > 5'
req PUT "/clubs/${C}/bodies/board" "${TAJ}" "{\"MemberIDs\":[${ZDRAVKO}]}"; expect "the secretary enters the board's members: Zdravko (a member of the club)" 200 '.result.Now == 1'
req POST "/clubs/${C}/votes/preview?Lang=hr" "${PRES}" '{"TypeCode":"annual_report"}'
expect "Pregled for the annual report: the assembly, binding (the statute's čl. 20), the roll with every reason -- writes nothing" 200 "(.preview.Binding == 1) and (.preview.Notice | test(\"Obvezujuće glasanje: statut kluba \\\\(čl. 20\\\\)\")) and (.preview.RollDate == \"${TODAY}\") and ([.roll[] | select(.MemberID == ${ZDRAVKO})][0].Eligible == 1) and ([.roll[] | select(.MemberID == ${LUKA})][0].Reason == \"minor_under14\") and ([.roll[] | select(.MemberID == ${EMA})][0].Reason == \"minor_no_consent\")"
check "... nothing written by the preview" "$(Q "SELECT COUNT(*) FROM Votes WHERE ClubID=${C}")" "0"
STARTS=$(node -e 'console.log(new Date(Date.now()+14*86400000).toISOString().slice(0,19)+"Z")')
ENDS=$(node -e 'console.log(new Date(Date.now()+21*86400000).toISOString().slice(0,19)+"Z")')
req POST "/clubs/${C}/votes" "${PRES}" "{\"Title\":\"Godišnja skupština: izvješća za ${YEAR}.\",\"TypeCode\":\"annual_report\",\"StartsAt\":\"${STARTS}\",\"EndsAt\":\"${ENDS}\",\"Proposals\":[{\"Title\":\"Godišnje izvješće za ${YEAR}.\",\"Kind\":\"yes_no\"}]}"
expect "RASPIŠI: vote 1/${YEAR}, binding, opening in 14 days, the roll frozen today" 201 ".vote.No == 1 and .vote.Year == ${YEAR} and .vote.Binding == 1 and .vote.RollEligible >= 1"; VOTE=$(j .vote.VoteID)
check "THE CALL told Ema's and Luka's mother once (the guardian of minors on the roll), the grandmother (pratnja) never" "$(Q "SELECT CONCAT(SUM(UserID=$(uidOf mama)),'/',SUM(UserID=$(uidOf baka))) FROM Notifications WHERE Type='vote_called' AND RefID=${VOTE}")" "1/0"
req POST "/clubs/${C}/members" "${TAJ}" '{"Name":"Nikola","Surname":"Kasnić","BirthDate":"1980-06-06","Sex":"m"}'; expect "a new adult member typed in after the call" 201 '.MemberID > 0'; NIKOLA=$(j .MemberID)
req GET "/votes/${VOTE}" "${TAJ}"; expect "THE ROLL IS FROZEN: the new member is not on it, its day is the call's" 200 "([.roll[] | select(.MemberID == ${NIKOLA})] | length) == 0 and .vote.RollDate == \"${TODAY}\" and .vote.Open == 1"
req GET /votes/mine "${MAMA}"; expect "Glasanja in the mother's app: Ema \"nema pravo glasa\": no parent's written consent; Ema votes herself, never the parent (the statute says nothing of it)" 200 "([.votes[] | select(.VoteID == ${VOTE} and .MemberID == ${EMA})][0] | .Eligible == 0 and .Reason == \"minor_no_consent\" and .Casts == \"self\") and ([.consents[] | select(.MemberID == ${EMA})][0] | .Has == 0 and .text.Purpose == \"minor_vote\")"
req PUT "/votes/consent/${LUKA}" "${MAMA}" '{"Given":1,"AppName":"naterenu","Locale":"hr"}'; expectCode "no consent form for Luka: under 14 (118241)" 406 118241
req PUT "/votes/consent/${EMA}" "${MAMA}" '{"Given":1,"AppName":"naterenu","Locale":"hr"}'; expect "Privola za glasanje: the mother's written consent for Ema (a consent row, like the others)" 200 ".Written == 1 and ([.consents[] | select(.MemberID == ${EMA})][0].Has == 1)"
check "... kept as the plan's other consents: append-only, with the text's version" "$(Q "SELECT CONCAT(COUNT(*),'/',SUM(Given),'/',SUM(TextVersion<>'')) FROM MemberConsents WHERE MemberID=${EMA} AND Purpose='minor_vote'")" "1/1/1"
req GET "/votes/${VOTE}/mine" "${MAMA}"; expect "... but a consent after the call does not change the frozen roll: Ema still has no right" 200 "[.mine[] | select(.MemberID == ${EMA})][0].Eligible == 0"
req POST "/votes/${VOTE}/objections" "${BAKA}" "{\"MemberID\":${LUKA},\"Text\":\"Prigovor pratnje na popis birača.\"}"; expectCode "the grandmother (pratnja) cannot object (118236)" 403 118236
req POST "/votes/${VOTE}/objections" "${MAMA}" "{\"MemberID\":${EMA},\"Text\":\"Privola je predana nakon raspisivanja, molim ispravak popisa.\"}"; expect "Prigovor na popis: the mother objects for Ema, before the vote opens" 200 '.objection.Status == "open"'; OBJ=$(j .objection.ObjectionID)
check "... the board is told (the president and the secretary)" "$(Q "SELECT COUNT(DISTINCT UserID) FROM Notifications WHERE Type='vote_objection' AND RefID=${VOTE} AND UserID IN ($(uidOf pres),$(uidOf taj))")" "2"
req POST "/votes/objections/${OBJ}/decide" "${BLAG}" '{"Accept":1,"Note":"Privola je predana."}'; expectCode "the treasurer does not decide objections: the president or the secretary (118226)" 403 118226
req POST "/votes/objections/${OBJ}/decide" "${TAJ}" '{"Accept":1,"Note":"Pisana privola roditelja je predana."}'; expect "the secretary accepts it: Ema's row is corrected in the same call" 200 '.objection.Status == "accepted" and .row.Eligible == 1'
check "THE CORRECTION IS IN THE LOG with its reason, the objection and who made it" "$(Q "SELECT CONCAT(COUNT(*),'/',SUM(ToEligible),'/',SUM(ObjectionID=${OBJ}),'/',SUM(ByRole='secretary')) FROM VoteRollChanges WHERE VoteID=${VOTE} AND MemberID=${EMA}")" "1/1/1/1"
check "... and the mother is told" "$(Q "SELECT COUNT(*) FROM Notifications WHERE Type='vote_objection_decided' AND RefID=${VOTE} AND UserID=$(uidOf mama)")" "1"
req GET /votes/mine "${MAMA}"; expect "\"Ima pravo glasa\": Ema now has the right" 200 "[.votes[] | select(.VoteID == ${VOTE} and .MemberID == ${EMA})][0].Eligible == 1"
req GET /votes/mine "${BAKA}"; expect "the grandmother (pratnja) sees no vote: pratnja does not vote and is not told" 200 '(.votes | length) == 0 and (.consents | length) == 0'
req GET "/votes/${VOTE}/mine" "${BAKA}"; expectCode "... nor this one (118231)" 403 118231
fetch "/votes/${VOTE}/roll/pdf?Lang=hr" "${PRES}" "${OUT}/popis-biraca.pdf"
ROLLTXT=$(node bin/pdfText.js "${OUT}/popis-biraca.pdf" 2>/dev/null | tr '\n' ' ')
[ "${STATUS}" = 200 ] && echo "${ROLLTXT}" | grep -q "POPIS BIRAČA 1/${YEAR}" && echo "${ROLLTXT}" | grep -q "Obvezujuće glasanje" && ok "the roll as a PDF: POPIS BIRAČA 1/${YEAR}, the notice first" || { BODY="${ROLLTXT:0:200}"; no "the roll's PDF"; }
req POST "/clubs/${C}/votes/preview?Lang=hr" "${TAJ}" '{"TypeCode":"other"}'
expect "a board's vote ('Ostalo'): the statute gives the board no electronic voting -- ONLY A CONSULTATION, never called a decision; its roll is the board" 200 '.preview.Binding == 0 and .preview.Body == "board" and (.preview.Notice | startswith("Savjetovanje, nije odluka kluba")) and .preview.RollSize == 1'
req POST "/votes/${VOTE}/cancel" "${TAJ}" '{"Reason":"x"}'; expectCode "cancelling needs a reason (42264)" 406 42264

# ===========================================================================================================================
section R33 "Obvezujuće glasanje: listić, tajnost, lanac, rezultat (§4.26)"
# Task 81: three adult members with their own accounts (and a fourth who leaves during the vote); the statute's second version
# sets the assembly's notice period (8 days, čl. 19): a call at shorter notice is refused. The election is SECRET by the statute:
# a board of two out of three candidates and a report, za / protiv / suzdržan. Before the opening: no ballot, no chain; the file is
# added (the opening locks it with the texts: ContentHash). THE REHEARSAL MOVES THE VOTE'S CLOCK BY SQL (the start to now, the end to
# a minute), rewriting the call's event and every hash after it -- exactly what PLAN §4.26 says the server's administrator could do
# before the close and the chain alone cannot see. Then: one ballot per member (a second tap refused), the receipt, no partial result
# for anybody, the reminder only to who has not voted and naming nobody, the member who left refused; nothing links a person to a
# secret choice; the count by the frozen rules with both bases; the chain checked by the API and by bin/CheckVoteChain.js (a tampered
# box found, put back); the register of decisions with the close's hash.
account tomo Tomo Proba; TOMO=$TOKEN   # the father of R5 (tata) erased his account in R22: Tomo signs up again
for V in tomo:Tomo:Proba:m:1 kod:Stipe:Kodić:m:2 otac:Ante:Proba:m:3 upis:Sanja:Upisić:f:4; do
  IFS=: read -r K NM SN SX DD <<< "${V}"
  req POST "/clubs/${C}/members" "${TAJ}" "{\"Name\":\"${NM}\",\"Surname\":\"${SN}\",\"BirthDate\":\"1982-03-0${DD}\",\"Sex\":\"${SX}\",\"Category\":\"active\"}"
  MID=$(j .MemberID); eval "M_${K}=${MID}"
  fetch "/clubs/${C}/members/claim-letters" "${TAJ}" "${OUT}/pismo-${K}.pdf" POST "{\"MemberIDs\":[${MID}]}"
  CODE=$(node bin/pdfClaimCodes.js "${OUT}/pismo-${K}.pdf" 2>/dev/null | head -1)
  TK=$(eval "echo \${$(echo "${K}" | tr '[:lower:]' '[:upper:]')}")
  req POST /members/claim "${TK}" "{\"Code\":\"${CODE}\",\"As\":\"self\"}"; [ "$(j .MemberID)" = "${MID}" ] || no "the member ${NM} claims their own record"
done
[ -n "${M_tomo}" ] && [ -n "${M_upis}" ] && ok "four adult members with their own accounts (Tomo, Stipe, Ante, Sanja): each claimed their record, 'this is me'" || no "the four voters"
STAT2=$(echo "${STAT}" | sed 's/"EVoteArticle":"20"}/"EVoteArticle":"20","NoticeDays":8,"NoticeArticle":"19"}/')
req PUT "/clubs/${C}/statute/draft" "${PRES}" "$(echo "${STAT2}" | sed 's/"NoticeArticle":"19"/"NoticeArticle":""/')"; expectCode "a notice period needs its article too (42256)" 406 42256
req PUT "/clubs/${C}/statute/draft" "${PRES}" "${STAT2}"; expect "the statute's second version: the assembly is called at least 8 days ahead (čl. 19)" 200 '.statute.Version == 2'; STAT2ID=$(j .statute.StatuteID)
req POST "/statutes/${STAT2ID}/confirm" "${TAJ}"; expect "the secretary confirms it" 200 '.statute.Status == "confirmed"'
req POST "/clubs/${C}/votes/preview?Lang=hr" "${PRES}" '{"TypeCode":"election"}'
expect "Pregled of an election: SECRET by the statute, the notice 8 days (čl. 19), the earliest start, no small-group warning" 200 '.preview.Secret == 1 and .preview.NoticeDays == 8 and .preview.NoticeArticle == "19" and (.preview.EarliestStart | length) > 10 and .preview.SmallGroup == 0'
at() { node -e "console.log(new Date(Date.now()+$1*3600000).toISOString().slice(0,19)+'Z')"; }
PROPS='[{"Title":"Upravni odbor: dva člana","Kind":"election","Seats":2,"Options":["Petra Proba","Tomo Proba","Stipe Kodić"]},{"Title":"Izvješće o radu za '"${YEAR}"'.","Text":"Skupština usvaja izvješće o radu kluba.","Kind":"yes_no"}]'
req POST "/clubs/${C}/votes" "${PRES}" "{\"Title\":\"Izborna skupština ${YEAR}.\",\"TypeCode\":\"election\",\"StartsAt\":\"$(at 72)\",\"EndsAt\":\"$(at 96)\",\"Proposals\":${PROPS}}"; expectCode "a call 3 days ahead: the statute's 8 days' notice (118246)" 406 118246
req POST "/clubs/${C}/votes" "${PRES}" "{\"Title\":\"Izborna skupština ${YEAR}.\",\"TypeCode\":\"election\",\"StartsAt\":\"$(at 216)\",\"EndsAt\":\"$(at 0)\",\"Proposals\":${PROPS}}"; expectCode "an end before the start (118247)" 406 118247
req POST "/clubs/${C}/votes" "${PRES}" "{\"Title\":\"Izborna skupština ${YEAR}.\",\"TypeCode\":\"election\",\"StartsAt\":\"$(at 216)\",\"EndsAt\":\"$(at 240)\",\"Proposals\":[{\"Title\":\"Odbor\",\"Kind\":\"election\",\"Seats\":3,\"Options\":[\"Petra Proba\"]}]}"; expectCode "an election of 3 seats with one candidate (118248)" 406 118248
req POST "/clubs/${C}/votes" "${PRES}" "{\"Title\":\"Izborna skupština ${YEAR}.\",\"TypeCode\":\"election\",\"StartsAt\":\"$(at 216)\",\"EndsAt\":\"$(at 240)\",\"Proposals\":${PROPS}}"
expect "RASPIŠI: vote 2/${YEAR}, 9 days ahead, the end a day later, two proposals, secret" 201 ".vote.No == 2 and .vote.Binding == 1"; V2=$(j .vote.VoteID); V2E=$(j .vote.RollEligible)
req GET "/votes/${V2}" "${PRES}"
expect "the call as the board sees it: called, the texts, the candidates in their order; THE ROLL FROZEN with the four on it" 200 ".ballot.Phase == \"called\" and (.proposals | length) == 2 and ([.proposals[0].Options[].Label] == [\"Petra Proba\",\"Tomo Proba\",\"Stipe Kodić\"]) and ([.roll[] | select(.MemberID == ${M_tomo} or .MemberID == ${M_upis}) | .Eligible] == [1,1])"
P1=$(j '.proposals[] | select(.Seq == 1) | .ProposalID'); P2=$(j '.proposals[] | select(.Seq == 2) | .ProposalID')
OPETRA=$(j '.proposals[0].Options[] | select(.Label == "Petra Proba") | .OptionID'); OTOMO=$(j '.proposals[0].Options[] | select(.Label == "Tomo Proba") | .OptionID')
check "THE CHAIN STARTS with the call: one event, its fingerprint over 64 zeros" "$(Q "SELECT CONCAT(COUNT(*),'/',SUM(Kind='called'),'/',SUM(PrevHash=REPEAT('0',64))) FROM VoteChain WHERE VoteID=${V2}")" "1/1/1"
B_T="[{\"ProposalID\":${P1},\"Answer\":\"option\",\"Picks\":[${OPETRA},${OTOMO}]},{\"ProposalID\":${P2},\"Answer\":\"for\"}]"
req POST "/votes/${V2}/ballot" "${TOMO}" "{\"MemberID\":${M_tomo},\"Choices\":${B_T}}"; expectCode "no ballot before the start (118249)" 406 118249
req GET "/votes/${V2}/chain" "${PRES}"; expectCode "... and no chain check before the end, not even for the board (118259)" 406 118259
cp "${OUT}/popis-biraca.pdf" "${OUT}/kandidati.pdf"
o=$(curl -s -w '\n%{http_code}' -X POST "${V1}/votes/${V2}/files" -H "Authorization: Bearer ${TAJ}" -F "files=@${OUT}/kandidati.pdf;type=application/pdf"); STATUS=$(echo "$o" | tail -1); BODY=$(echo "$o" | sed '$d')
expect "the secretary adds the candidates' list (a PDF) before the opening, with its fingerprint" 201 '(.files | length) == 1 and (.files[0].Sha256 | length) == 64'
# the clock, by SQL: the start a second ago, the end in 60 s -- the call's event and every hash after it rewritten consistently
Q "UPDATE Votes SET StartsAt = UTC_TIMESTAMP() - INTERVAL 1 SECOND, EndsAt = UTC_TIMESTAMP() + INTERVAL 60 SECOND WHERE VoteID=${V2}"
Q "UPDATE VoteChain c JOIN Votes v ON v.VoteID = c.VoteID SET c.Payload = CAST(JSON_SET(CAST(c.Payload AS JSON), '\$.Rules.StartsAt', DATE_FORMAT(v.StartsAt, '%Y-%m-%d %H:%i:%s'), '\$.Rules.EndsAt', DATE_FORMAT(v.EndsAt, '%Y-%m-%d %H:%i:%s')) AS CHAR CHARACTER SET utf8mb4) WHERE c.VoteID=${V2} AND c.Kind='called'"
Q "SET @h := REPEAT('0', 64); UPDATE VoteChain SET PrevHash = @h, Hash = (@h := SHA2(CONCAT_WS('|', @h, VoteID, Seq, Kind, DATE_FORMAT(At, '%Y-%m-%d %H:%i:%s'), Payload), 256)) WHERE VoteID=${V2} ORDER BY Seq"
req GET "/votes/${V2}" "${PRES}"; expect "THE VOTE OPENS (its clock runs first): the texts and the file locked by one fingerprint; no turnout, no result" 200 '.ballot.Phase == "open" and (.ballot.ContentHash | length) == 64 and .ballot.Casts == null and .result == null and (.receipts | length) == 0'
check "... the fingerprint is the opened event's content (texts, options, files, roll)" "$(Q "SELECT SUM(SHA2(c.Payload, 256) = v.ContentHash) FROM VoteChain c JOIN Votes v ON v.VoteID = c.VoteID WHERE c.VoteID=${V2} AND c.Kind='opened'")" "1"
o=$(curl -s -w '\n%{http_code}' -X POST "${V1}/votes/${V2}/files" -H "Authorization: Bearer ${TAJ}" -F "files=@${OUT}/kandidati.pdf;type=application/pdf"); STATUS=$(echo "$o" | tail -1); BODY=$(echo "$o" | sed '$d')
expectCode "a file after the opening is refused: a mistake means cancelling and calling again (118257)" 406 118257
req POST "/votes/${V2}/ballot" "${TOMO}" "{\"MemberID\":${M_tomo},\"Choices\":${B_T}}"
expect "TOMO VOTES (Glasaj › one proposal per screen › Pošalji glas): his receipt, never what he chose" 201 "(.cast.Receipt | test(\"^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$\")) and (.cast | has(\"Choices\") | not)"; RECEIPT_T=$(j .cast.Receipt); HASH_T=$(j .cast.ChainHash)
req POST "/votes/${V2}/ballot" "${TOMO}" "{\"MemberID\":${M_tomo},\"Choices\":${B_T}}"; expectCode "a second tap is refused: one ballot per member (118251)" 406 118251
req POST "/votes/${V2}/ballot" "${BAKA}" "{\"MemberID\":${M_tomo},\"Choices\":${B_T}}"; expectCode "nobody votes for somebody else's record (118231)" 403 118231
O3=$(Q "SELECT o.OptionID FROM VoteOptions o WHERE o.ProposalID=${P1} AND o.Label='Stipe Kodić'")
req POST "/votes/${V2}/ballot" "${KOD}" "{\"MemberID\":${M_kod},\"Choices\":[{\"ProposalID\":${P1},\"Answer\":\"option\",\"Picks\":[${OPETRA},${OTOMO},${O3}]},{\"ProposalID\":${P2},\"Answer\":\"for\"}]}"; expectCode "three candidates for two seats: the ballot is refused as a whole (118254)" 406 118254
req POST "/votes/${V2}/ballot" "${KOD}" "{\"MemberID\":${M_kod},\"Choices\":[{\"ProposalID\":${P1},\"Answer\":\"option\",\"Picks\":[${OPETRA}]},{\"ProposalID\":${P2},\"Answer\":\"against\"}]}"; expect "Stipe votes" 201 '(.cast.Receipt | length) == 14'
req GET "/votes/${V2}" "${PRES}"; expect "WHILE IT IS OPEN NOBODY SEES A COUNT: not the board" 200 '.ballot.Casts == null and .result == null and (.voters | length) == 0'
req GET "/votes/${V2}/mine" "${TOMO}"; expect "... nor a member: Tomo sees his own receipt only" 200 ".result == null and ([.casts[] | select(.MemberID == ${M_tomo})][0].Receipt == \"${RECEIPT_T}\") and (.myBallots | length) == 0"
req POST "/votes/${V2}/remind" "${BLAG}"; expectCode "the treasurer does not send the reminder (118226)" 403 118226
req POST "/votes/${V2}/remind" "${PRES}"; expect "Podsjeti: the president reminds those who have not voted" 201
check "THE REMINDER went to Ante and Sanja only, not to Tomo or Stipe who voted" "$(Q "SELECT CONCAT(SUM(UserID=$(uidOf otac)),'/',SUM(UserID=$(uidOf upis)),'/',SUM(UserID IN ($(uidOf tomo),$(uidOf kod)))) FROM Notifications WHERE Type='vote_reminder' AND RefID=${V2}")" "1/1/0"
check "... and it names nobody and counts nothing: the vote, the club, its end" "$(Q "SELECT COUNT(*) FROM Notifications WHERE Type='vote_reminder' AND RefID=${V2} AND Message LIKE 'Podsjetnik: glasanje 2/${YEAR} · NK Proba: Izborna skupština ${YEAR}. -- glas još nije predan; zatvara se %' AND Message NOT LIKE '%Tomo%' AND Message NOT LIKE '%Stipe%' AND UserID IN ($(uidOf otac),$(uidOf upis))")" "2"
req POST "/votes/${V2}/remind" "${PRES}"; expectCode "a second reminder within 6 hours is refused (118260)" 406 118260
req PUT "/members/${M_upis}/left" "${TAJ}" "{\"LeftDate\":\"${TODAY}\",\"Reason\":\"Istupila tijekom glasanja\"}"; expect "Sanja leaves the club during the vote" 200
req POST "/votes/${V2}/ballot" "${UPIS}" "{\"MemberID\":${M_upis},\"Choices\":${B_T}}"; expectCode "... and can no longer vote (118255); the frozen roll keeps her" 406 118255
req POST "/votes/${V2}/ballot" "${OTAC}" "{\"MemberID\":${M_otac},\"Choices\":[{\"ProposalID\":${P1},\"Answer\":\"abstain\"},{\"ProposalID\":${P2},\"Answer\":\"for\"}]}"; expect "Ante votes: suzdržan on the board, za the report" 201
check "THE SECRET: no named answer of this vote anywhere (VoteBallots), the box has no person column and no time" "$(Q "SELECT CONCAT((SELECT COUNT(*) FROM VoteBallots WHERE VoteID=${V2}),'/',(SELECT COUNT(*) FROM VoteSecretBallots WHERE VoteID=${V2}),'/',(SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='VoteSecretBallots'))")" "0/6/5"
check "... and the chain's cast events say who voted, never what" "$(Q "SELECT CONCAT(COUNT(*),'/',SUM(JSON_CONTAINS_PATH(CAST(Payload AS JSON), 'one', '\$.Choices'))) FROM VoteChain WHERE VoteID=${V2} AND Kind='cast'")" "3/0"
sleep "$(Q "SELECT GREATEST(0, TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), EndsAt)) + 2 FROM Votes WHERE VoteID=${V2}")"
req POST "/votes/${V2}/ballot" "${OTAC}" "{\"MemberID\":${M_otac},\"Choices\":[{\"ProposalID\":${P1},\"Answer\":\"abstain\"},{\"ProposalID\":${P2},\"Answer\":\"for\"}]}"; expectCode "after the end nothing is taken (118250)" 406 118250
req GET "/votes/${V2}" "${PRES}"
QOK=$([ $((3 * 2)) -gt "${V2E}" ] && echo true || echo false)
expect "COUNTED BY THE FROZEN RULES: 3 of ${V2E} voted, the quorum (more than half) $([ "${QOK}" = true ] && echo met || echo NOT met), both bases (of those who voted, of all with the right)" 200 ".ballot.Phase == \"finished\" and .result.Casts == 3 and .result.Eligible == ${V2E} and .result.QuorumMet == ${QOK} and .result.Proposals[1].For == 2 and .result.Proposals[1].Against == 1 and .result.Proposals[1].Present.Base == 3 and .result.Proposals[1].All.Base == ${V2E} and (.result.Head | length) >= 2"
expect "... the election: Petra 2, Tomo 1, Stipe 0 (one suzdržan); the report adopted exactly where the quorum is" 200 "([.result.Proposals[0].Options[] | .Votes] == [2,1,0]) and .result.Proposals[1].Adopted == ${QOK} and ((.result.Proposals[0].Elected | index(${OPETRA})) != null) == ${QOK}"
expect "... who voted (three names, never what: the vote is secret), and the receipts counted" 200 "(.voters | length) == 3 and (.named | length) == 0 and (.receipts | index(\"${RECEIPT_T}\")) != null"
req GET "/votes/${V2}/mine" "${TOMO}"; expect "Tomo's app: the result, his receipt on the counted list" 200 ".result.Casts == 3 and (.receipts | index(\"${RECEIPT_T}\")) != null"
req GET /votes/mine "${TOMO}"; expect "Glasanja's row: ended, his vote sent" 200 "[.votes[] | select(.VoteID == ${V2})][0] | .Phase == \"finished\" and .Voted == 1"
req GET "/votes/${V2}/chain?Lang=hr&Expect=${HASH_T}" "${PRES}"; expect "PROVJERI LANAC: every event has the fingerprint of the one before, Tomo's cast's hash is on it" 200 '.check.Ok == 1 and (.check.Findings | length) == 0 and .check.Events >= 7'
node bin/CheckVoteChain.js "${V2}" > "${RUNDIR}/chain.txt" 2>&1 && ok "bin/CheckVoteChain.js checks the vote from start to end: clean" || { BODY="$(tail -3 "${RUNDIR}/chain.txt")"; no "the chain script"; }
BK=$(Q "SELECT BallotKey FROM VoteSecretBallots WHERE VoteID=${V2} AND ProposalID=${P2} AND Answer='against' LIMIT 1")
Q "UPDATE VoteSecretBallots SET Answer='for' WHERE BallotKey='${BK}' AND ProposalID=${P2}"
node bin/CheckVoteChain.js "${V2}" > "${RUNDIR}/chain-bad.txt" 2>&1; RC=$?
[ "${RC}" = 1 ] && grep -q ": closed -- BoxHash" "${RUNDIR}/chain-bad.txt" && ok "A CHANGED ROW IN THE BOX (against made for, by SQL): the script finds it -- the close no longer matches the box" || { BODY="rc=${RC} $(tail -3 "${RUNDIR}/chain-bad.txt")"; no "the tampered box"; }
Q "UPDATE VoteSecretBallots SET Answer='against' WHERE BallotKey='${BK}' AND ProposalID=${P2}"
node bin/CheckVoteChain.js "${V2}" > /dev/null 2>&1 && ok "... put back: clean again" || no "the box put back"
req POST "/votes/${V2}/decision" "${BLAG}"; expectCode "the register is the president's or the secretary's (118226)" 403 118226
req POST "/votes/${V2}/decision" "${PRES}"; expect "UPIŠI U KNJIGU ODLUKA: the next number of the year, a decision (the statute's clause)" 201 '.decision.Number >= 1 and .decision.Consultation == 0'; DEC2=$(j .decision.DecisionID)
check "... its text carries the close's fingerprint (the anchor a later rewrite of the chain cannot match)" "$(Q "SELECT LOCATE(c.Hash, d.Text) > 0 FROM Decisions d JOIN VoteChain c ON c.VoteID=${V2} AND c.Kind='closed' WHERE d.DecisionID=${DEC2}")" "1"
req POST "/votes/${V2}/decision" "${PRES}"; expectCode "... once (118262)" 406 118262

# ===========================================================================================================================
section R34 "Sjednica skupštine: prisutnost, glasanje u dvorani, punomoć, zapisnik (§4.27)"
# Task 82: the statute's third version lets the assembly meet online too (čl. 22), with proxies (one per person, čl. 24), a tie
# repeated (čl. 23) and a 30-minute wait for the quorum, then a third (čl. 19). Two members are typed in before the call: Vesna (her
# own account: she gives Stipe her proxy, later withdraws it herself and joins online) and Dragica (no phone: she votes on paper).
# The president calls the regular assembly with four items; the roll is frozen. THE REHEARSAL MOVES THE START BY SQL (as R33) so the
# chair can open it. Presence: Stipe's card read at the door, Tomo by hand, Ante online from his phone, the others with the right on
# paper; the live quorum. Round 1 (public): the phones, the proxy's holder, each paper ballot typed by two people of the desk (the
# treasurer is not the desk). Round 2 (the secret election): the paper box's totals counted twice, a tie, the statute's repeated round
# of the two. Item 4 after the proxy is withdrawn. The end, the recorder's minutes from the app's draft, the PDF, the signed scan, the
# lock with what goes to the county office (Zakon o udrugama čl. 19, 27; the app sends nothing), every chain clean. Then a second
# session nobody comes to: no quorum, the statute's wait, postponed, called again as its repeat.
account vesna Vesna Proba; VESNA=$TOKEN
for V in vesna:Vesna:Proba:f:5 dragica:Dragica:Papić:f:6; do
  IFS=: read -r K NM SN SX DD <<< "${V}"
  req POST "/clubs/${C}/members" "${TAJ}" "{\"Name\":\"${NM}\",\"Surname\":\"${SN}\",\"BirthDate\":\"1975-05-0${DD}\",\"Sex\":\"${SX}\",\"Category\":\"active\"}"
  eval "M_${K}=$(j .MemberID)"
done
fetch "/clubs/${C}/members/claim-letters" "${TAJ}" "${OUT}/pismo-vesna.pdf" POST "{\"MemberIDs\":[${M_vesna}]}"
CODE=$(node bin/pdfClaimCodes.js "${OUT}/pismo-vesna.pdf" 2>/dev/null | head -1)
req POST /members/claim "${VESNA}" "{\"Code\":\"${CODE}\",\"As\":\"self\"}"
expect "two more adult members before the call: Vesna (her own account, 'this is me') and Dragica (no phone, no account)" 201 ".MemberID == ${M_vesna} and ${M_dragica:-0} > 0"
STAT3=$(echo "${STAT2}" | sed 's/"ProxiesAllowed":0/"ProxiesAllowed":1,"ProxyLimit":1,"ProxiesArticle":"24"/; s/"NoticeArticle":"19"}/"NoticeArticle":"19","Remote":1,"RemoteArticle":"22","TieRule":"repeat","TieArticle":"23","WaitMinutes":30,"WaitQuorum":"third","WaitArticle":"19"}/')
req PUT "/clubs/${C}/statute/draft" "${PRES}" "$(echo "${STAT3}" | sed 's/"RemoteArticle":"22"/"RemoteArticle":""/')"; expectCode "a session online needs the statute's article too (42256)" 406 42256
req PUT "/clubs/${C}/statute/draft" "${PRES}" "${STAT3}"
expect "the statute's third version: the assembly may meet online (čl. 22), proxies one per person (čl. 24), a tie repeated (čl. 23), a 30-minute wait, then a third (čl. 19)" 200 '.statute.Version == 3'; STAT3ID=$(j .statute.StatuteID)
req POST "/statutes/${STAT3ID}/confirm" "${TAJ}"; expect "the secretary confirms it" 200 '.statute.Status == "confirmed"'
req POST "/clubs/${C}/sessions/preview" "${PRES}" '{"Body":"assembly"}'
expect "Pregled of an assembly's session: online and proxies by the statute, a tie repeated, the wait, 8 days' notice, the roll it would freeze" 200 '.preview.Remote == 1 and .preview.ProxiesAllowed == 1 and .preview.ProxyLimit == 1 and .preview.TieRule == "repeat" and .preview.WaitMinutes == 30 and .preview.NoticeDays == 8 and .preview.Eligible >= 5'
AGENDA='[{"Title":"Izvješće predsjednice o radu","Text":"Predsjednica podnosi izvješće o radu kluba.","Decides":0},{"Title":"Financijsko izvješće za '"${YEAR}"'.","Text":"Skupština usvaja financijsko izvješće.","Decides":1,"TypeCode":"financial_report","Kind":"yes_no"},{"Title":"Izbor predsjednika kluba","Decides":1,"TypeCode":"election","Kind":"election","Seats":1,"Options":["Petra Proba","Stipe Kodić"],"Represents":1},{"Title":"Izmjena statuta, čl. 12","Text":"Novi tekst čl. 12.","Decides":1,"TypeCode":"statute_change","Kind":"yes_no"}]'
URL="https://meet.example.com/nk-proba-skupstina"
sess() { echo "{\"Body\":\"assembly\",\"Title\":\"$1\",\"Regular\":$2,\"Place\":\"Klupske prostorije, Ulica 1\",\"StartsAt\":\"$3\",\"Remote\":$4,\"OnlineUrl\":\"$5\",\"Items\":$6${7:+,\"RepeatOf\":$7}}"; }
REG="Redovna sjednica skupštine ${YEAR}."
req POST "/clubs/${C}/sessions" "${PRES}" "$(sess "${REG}" 1 "$(at 72)" 1 "${URL}" "${AGENDA}")"; expectCode "a session 3 days ahead: the statute's 8 days' notice (118246)" 406 118246
req POST "/clubs/${C}/sessions" "${PRES}" "$(sess "${REG}" 1 "$(at 216)" 1 "" "${AGENDA}")"; expectCode "online without the meeting's link (118271)" 406 118271
req POST "/clubs/${C}/sessions" "${PRES}" "$(sess "${REG}" 1 "$(at 216)" 1 "${URL}" '[{"Title":"Izbor odbora","Decides":1,"TypeCode":"election","Kind":"election","Seats":3,"Options":["Petra Proba","Tomo Proba"]}]')"; expectCode "an election of 3 seats with two candidates (118293)" 406 118293
req POST "/clubs/${C}/sessions" "${PRES}" "$(sess "${REG}" 1 "$(at 216)" 1 "${URL}" "${AGENDA}")"
expect "SAZOVI SJEDNICU: the regular assembly in 9 days, four items, online too; THE ROLL FROZEN today" 201 '.vote.VoteID > 0 and .vote.RollEligible >= 5'; S=$(j .vote.VoteID); SE=$(j .vote.RollEligible)
check "THE INVITATION: Tomo and Vesna told (the right to vote, an account), the grandmother (pratnja) not" "$(Q "SELECT CONCAT(SUM(UserID=$(uidOf tomo)),'/',SUM(UserID=$(uidOf vesna)),'/',SUM(UserID=$(uidOf baka))) FROM Notifications WHERE Type='vote_called' AND RefID=${S}")" "1/1/0"
req GET /votes/mine "${TOMO}"; expect "Glasanja in Tomo's app: the session's row, with his right to vote" 200 "[.votes[] | select(.VoteID == ${S})][0] | .Mode == \"session\" and .Eligible == 1"
req GET "/sessions/${S}/mine" "${TOMO}"
expect "the session's page: called, the agenda of four, Tomo on the roll, no round yet" 200 ".session.Status == \"called\" and .session.OpenedAt == null and (.items | length) == 4 and ([.mine[] | select(.MemberID == ${M_tomo})][0].Eligible == 1) and (.rounds | length) == 0"
req GET "/votes/${S}/mine" "${TOMO}"; expect "... its notice first: the assembly decides at its session, those present vote on their phones or on paper" 200 '.vote.Notice | startswith("Glasanje na sjednici: odluku donosi skupština")'
req POST "/sessions/${S}/join" "${OTAC}" "{\"MemberID\":${M_otac}}"; expectCode "Pridruži se na daljinu before the chair opens it (118268)" 406 118268
OFF="\"Chair\":{\"MemberID\":${M_tomo}},\"Recorder\":{\"MemberID\":${M_kod}},\"Verifier1\":{\"MemberID\":${M_otac}}"
req PUT "/sessions/${S}/officers" "${PRES}" "{${OFF},\"Verifier2\":{\"MemberID\":${M_tomo}}}"; expectCode "the chair, the recorder and the two verifiers are four different persons (118292)" 406 118292
req PUT "/sessions/${S}/officers" "${TOMO}" "{${OFF},\"Verifier2\":{\"Name\":\"Gost Ovjerovitelj\"}}"; expectCode "a member does not name them (118267)" 403 118267
req PUT "/sessions/${S}/officers" "${PRES}" "{${OFF},\"Verifier2\":{\"Name\":\"Gost Ovjerovitelj\"}}"
expect "the president names the officers: Tomo chairs, Stipe records, Ante and a guest verify" 200 '.officers.ChairName == "Tomo Proba" and .officers.RecorderName == "Stipe Kodić"'
req POST "/sessions/${S}/open" "${TOMO}"; expectCode "the chair cannot open it before its start (118269)" 406 118269
# the clock, by SQL (as R33): the start a minute ago, the call's event and every hash after it rewritten consistently
startNow() {
  Q "UPDATE Votes SET StartsAt = UTC_TIMESTAMP() - INTERVAL 60 SECOND WHERE VoteID=$1"
  Q "UPDATE VoteChain c JOIN Votes v ON v.VoteID = c.VoteID SET c.Payload = CAST(JSON_SET(CAST(c.Payload AS JSON), '\$.Rules.StartsAt', DATE_FORMAT(v.StartsAt, '%Y-%m-%d %H:%i:%s')) AS CHAR CHARACTER SET utf8mb4) WHERE c.VoteID=$1 AND c.Kind='called'"
  Q "SET @h := REPEAT('0', 64); UPDATE VoteChain SET PrevHash = @h, Hash = (@h := SHA2(CONCAT_WS('|', @h, VoteID, Seq, Kind, DATE_FORMAT(At, '%Y-%m-%d %H:%i:%s'), Payload), 256)) WHERE VoteID=$1 ORDER BY Seq"
}
startNow "${S}"
req POST "/sessions/${S}/open" "${BLAG}"; expectCode "the treasurer is not the desk (118266)" 403 118266
req POST "/sessions/${S}/open" "${TOMO}"; expect "OTVORI SJEDNICU: Tomo, the chair, opens it from his phone; the agenda locked by its fingerprint" 200 '(.session.ContentHash | length) == 64'
req GET /cards/mine "${KOD}"; SREF=$(j "[.members[] | select(.MemberID == ${M_kod})][0].card.Ref"); SKEY=$(j "[.members[] | select(.MemberID == ${M_kod})][0].card.Key")
req POST "/sessions/${S}/card" "${TAJ}" "{\"Code\":\"$(tamper "$(appCode "${SREF}" "${SKEY}" 0 0)")\"}"; expectCode "a card's code with a letter changed is no card of this session (118296)" 406 118296
req POST "/sessions/${S}/card" "${TAJ}" "{\"Code\":\"$(appCode "${SREF}" "${SKEY}" 0 0)\"}"; expect "AT THE DOOR: Stipe shows Članska iskaznica, the secretary's console reads it -- in the room" 200 ".member.MemberID == ${M_kod}"
req POST "/sessions/${S}/attend" "${TAJ}" "{\"MemberID\":${M_tomo}}"; expect "Tomo marked by hand at the desk" 200 '.live.Room >= 2'
req GET "/sessions/${S}" "${PRES}"; echo "${BODY}" > "${TMP}/sess.json"
PAPER=$(jq -r "[.roll[] | select(.Eligible == 1 and ([.MemberID] | inside([${M_tomo},${M_kod},${M_otac},${M_vesna}]) | not)) | .MemberID] | join(\" \")" "${TMP}/sess.json")
W=0; NP=0; for P in ${PAPER}; do req POST "/sessions/${S}/attend" "${TAJ}" "{\"MemberID\":${P},\"Paper\":1}"; [ "$STATUS" = 200 ] || [ "$STATUS" = 201 ] || W=1; NP=$((NP + 1)); done
[ "$W" = 0 ] && echo " ${PAPER} " | grep -q " ${M_dragica} " && ok "the others with the right to vote marked by hand, ON PAPER (no phone): ${NP}, Dragica among them" || no "the paper voters (${PAPER})"
req POST "/sessions/${S}/join" "${OTAC}" "{\"MemberID\":${M_otac}}"; expect "PRIDRUŽI SE NA DALJINU: Ante, from his phone, online" 200 '.live.Online == 1'
cp "${OUT}/popis-biraca.pdf" "${OUT}/punomoc.pdf"
mp() { local p=$1 t=$2 o; shift 2; o=$(curl -s -w '\n%{http_code}' -X POST "${V1}$p" -H "Authorization: Bearer $t" "$@"); STATUS=$(echo "$o" | tail -1); BODY=$(echo "$o" | sed '$d'); }
mp "/sessions/${S}/proxies" "${TAJ}" -F "Principal=${M_vesna}" -F "Holder=${M_kod}"; expectCode "a proxy needs its signed paper (118286)" 406 118286
mp "/sessions/${S}/proxies" "${TAJ}" -F "Principal=${M_vesna}" -F "Holder=${M_kod}" -F "files=@${OUT}/punomoc.pdf;type=application/pdf"
expect "PUNOMOĆ: Vesna (away) gives Stipe her proxy, the signed paper kept" 200 '.proxy.ProxyID > 0'; PX=$(j .proxy.ProxyID)
mp "/sessions/${S}/proxies" "${TAJ}" -F "Principal=${M_vesna}" -F "Holder=${M_tomo}" -F "files=@${OUT}/punomoc.pdf;type=application/pdf"; expectCode "... one proxy per member (118285)" 406 118285
req GET "/sessions/${S}" "${PRES}"; echo "${BODY}" > "${TMP}/sess.json"
expect "THE QUORUM, LIVE: all ${SE} counted -- $((2 + NP)) in the room (${NP} on paper), Ante online, Vesna by proxy; met" 200 ".live.Present == ${SE} and .live.Online == 1 and .live.Proxies == 1 and .live.PaperVoters == ${NP} and .live.QuorumMet == 1"
IT() { jq -r ".items[] | select(.Seq == $1) | .ItemID" "${TMP}/sess.json"; }
I1=$(IT 1); I2=$(IT 2); I3=$(IT 3); I4=$(IT 4)
req POST "/sessions/${S}/rounds" "${TOMO}" "{\"ItemID\":${I1},\"Minutes\":3}"; expectCode "a report is not voted on (118275)" 406 118275
req POST "/sessions/${S}/rounds" "${BLAG}" "{\"ItemID\":${I2},\"Minutes\":3}"; expectCode "the treasurer does not open a vote (118266)" 403 118266
req POST "/sessions/${S}/rounds" "${TOMO}" "{\"ItemID\":${I2},\"Minutes\":3}"
expect "OTVORI GLASANJE o točki 2 (the financial report) for 3 minutes: the voters frozen -- those present and the proxy" 200 ".round.ItemSeq == 2 and .round.RoundNo == 1 and .round.Present == ${SE} and .round.Proxies == 1 and .round.PaperVoters == ${NP}"; R1=$(j .round.VoteID)
req POST "/sessions/${S}/rounds" "${TOMO}" "{\"ItemID\":${I4},\"Minutes\":3}"; expectCode "one vote at a time (118273)" 406 118273
check "'Glasanje otvoreno' on the phones of the three present with the app (Stipe also for Vesna), never to Vesna, who is represented" "$(Q "SELECT CONCAT(SUM(UserID IN ($(uidOf tomo),$(uidOf kod),$(uidOf otac))),'/',SUM(UserID=$(uidOf vesna))) FROM Notifications WHERE Type='session_round' AND RefID=${R1}")" "3/0"
req GET "/sessions/${S}/mine" "${KOD}"; expect "Stipe's app: the vote open, two ballots for him to give (his own, Vesna's by proxy)" 200 "[.rounds[] | select(.VoteID == ${R1})][0] | .Open == 1 and .Mine == 2 and .Done == 0"
req GET "/votes/${R1}/mine" "${KOD}"; RP=$(j '.proposals[0].ProposalID')
yn() { echo "{\"MemberID\":$1,\"Choices\":[{\"ProposalID\":${RP},\"Answer\":\"$2\"}]}"; }
req POST "/votes/${R1}/ballot" "${VESNA}" "$(yn "${M_vesna}" for)"; expectCode "Vesna, away and represented, votes only through her holder (118277)" 406 118277
W=0; for V in "${TOMO}:${M_tomo}:for" "${OTAC}:${M_otac}:for" "${KOD}:${M_kod}:for" "${KOD}:${M_vesna}:against"; do
  IFS=: read -r TK MID A <<< "${V}"; req POST "/votes/${R1}/ballot" "${TK}" "$(yn "${MID}" "${A}")"; [ "$(j '.cast.Receipt | length')" = 14 ] || W=1; done
[ "$W" = 0 ] && ok "GLASAJ on the phones: Tomo, Ante (online), Stipe for himself and for Vesna (against, as her paper says): a receipt each" || no "the phones' ballots"
check "... Vesna's ballot cast BY PROXY in her name, once" "$(Q "SELECT CONCAT(COUNT(*),'/',SUM(CastAs='proxy')) FROM VoteCasts WHERE VoteID=${R1} AND MemberID=${M_vesna}")" "1/1"
req POST "/votes/${R1}/ballot" "${KOD}" "$(yn "${M_vesna}" for)"; expectCode "... a second one for her is refused: one vote per member per item (118251)" 406 118251
P1ST=$(echo "${PAPER}" | cut -d' ' -f1); PREST=$(echo "${PAPER}" | cut -s -d' ' -f2-)
req POST "/votes/${R1}/ballot" "${BLAG}" "$(yn "${P1ST}" for)"; expectCode "the treasurer does not type paper ballots (118231)" 403 118231
req POST "/votes/${R1}/ballot" "${TAJ}" "$(yn "${P1ST}" for)"; expect "PAPIR: the secretary types the first paper ballot -- it waits for a second person" 200 '.paper.State == "pending" and .cast.Receipt == null'
req POST "/votes/${R1}/ballot" "${TAJ}" "$(yn "${P1ST}" for)"; expectCode "... not by the same person (118279)" 406 118279
req POST "/votes/${R1}/ballot" "${KOD}" "$(yn "${P1ST}" abstain)"; expectCode "... the recorder reads it otherwise: refused, the paper is looked at again (118280)" 406 118280
req POST "/votes/${R1}/ballot" "${TOMO}" "$(yn "${P1ST}" for)"; expect "... the chair types the same: the paper ballot counts" 200 '(.cast.Receipt | length) == 14'
W=0; for P in ${PREST}; do req POST "/votes/${R1}/ballot" "${TAJ}" "$(yn "${P}" for)"; [ "$(j .paper.State)" = pending ] || W=1
  req POST "/votes/${R1}/ballot" "${TOMO}" "$(yn "${P}" for)"; [ "$(j '.cast.Receipt | length')" = 14 ] || W=1; done
[ "$W" = 0 ] && ok "the other paper ballots, each typed by two people" || no "the other paper ballots"
check "... ${NP} cast ON PAPER, each in its voter's name" "$(Q "SELECT COUNT(*) FROM VoteCasts WHERE VoteID=${R1} AND CastAs='paper'")" "${NP}"
req POST "/sessions/rounds/${R1}/paper/done" "${TOMO}"; expect "PAPIR JE GOTOV: every phone has voted and the paper is in -- counted at once" 200 '.round.Finished == 1'
req GET "/sessions/${S}" "${PRES}"
expect "TOČKA 2 USVOJENA: ${SE} ballots (phones, paper, the proxy), for $((SE - 1)), against 1, by the statute's majority" 200 "[.items[] | select(.Seq == 2)][0] | .Adopted == 1 and .Rounds[0].Result.Casts == ${SE} and .Rounds[0].Result.Proposals[0].For == $((SE - 1)) and .Rounds[0].Result.Proposals[0].Against == 1"
req POST "/sessions/${S}/rounds" "${TOMO}" "{\"ItemID\":${I3},\"Minutes\":3}"; expect "OTVORI GLASANJE o točki 3: the election of the president, SECRET by the statute" 200 '.round.ItemSeq == 3'; R2=$(j .round.VoteID)
opts() { req GET "/votes/$1/mine" "${KOD}"; RP=$(j '.proposals[0].ProposalID'); OPE=$(j '.proposals[0].Options[] | select(.Label == "Petra Proba") | .OptionID'); OST=$(j '.proposals[0].Options[] | select(.Label == "Stipe Kodić") | .OptionID'); }
pick() { echo "{\"MemberID\":$1,\"Choices\":[{\"ProposalID\":${RP},\"Answer\":\"option\",\"Picks\":[$2]}]}"; }
phones() { local R=$1 W=0 V TK MID O; shift; for V in "$@"; do IFS=: read -r TK MID O <<< "${V}"; req POST "/votes/${R}/ballot" "${TK}" "$(pick "${MID}" "${O}")"; [ "$(j '.cast.Receipt | length')" = 14 ] || W=1; done; return "$W"; }
totals() { echo "{\"Kind\":\"election\",\"ProposalID\":${RP},\"Ballots\":${NP},\"Invalid\":0,\"Abstain\":$1,\"Picks\":[{\"OptionID\":${OPE},\"Votes\":$2},{\"OptionID\":${OST},\"Votes\":$3}]}"; }
opts "${R2}"
req POST "/votes/${R2}/ballot" "${TAJ}" "$(pick "${P1ST}" "${OPE}")"; expectCode "a secret vote takes no single paper ballot at the desk: only the box's totals (118278)" 406 118278
phones "${R2}" "${TOMO}:${M_tomo}:${OPE}" "${OTAC}:${M_otac}:${OST}" "${KOD}:${M_kod}:${OST}" "${KOD}:${M_vesna}:${OPE}" && ok "the phones vote, the proxy too (nobody sees how until the count)" || no "the secret vote's phones"
HALF=$((NP / 2)); ABST=$((NP - 2 * HALF))
req POST "/sessions/rounds/${R2}/paper/totals" "${TAJ}" "$(totals 0 "${NP}" "${NP}")"; expectCode "the box's totals that do not add up are refused (118281)" 406 118281
req POST "/sessions/rounds/${R2}/paper/totals" "${TAJ}" "$(totals "${ABST}" "${HALF}" "${HALF}")"; expect "PAPIR (tajno): the secretary counts the box -- ${NP} ballot(s): Petra ${HALF}, Stipe ${HALF}, ${ABST} abstained; it waits for a second count" 200 '.entry.State == "pending"'
req POST "/sessions/rounds/${R2}/paper/totals" "${TOMO}" "$(totals "${ABST}" "${HALF}" "${HALF}")"; expect "... the chair counts it again, blind, and types the same: confirmed" 200 '.entry.State == "confirmed"'
req POST "/sessions/rounds/${R2}/paper/done" "${TOMO}"; expect "the paper is in: counted" 200 '.round.Finished == 1'
check "THE SECRET: no named ballot of this vote anywhere" "$(Q "SELECT COUNT(*) FROM VoteBallots WHERE VoteID=${R2}")" "0"
req GET "/sessions/${S}" "${PRES}"
expect "A TIE, $((2 + HALF)) : $((2 + HALF)): not adopted -- the statute (čl. 23) repeats the vote of the two" 200 "[.items[] | select(.Seq == 3)][0] | .Adopted == 0 and .Tie.Outcome == \"repeat\" and .Tie.Options == [\"Petra Proba\",\"Stipe Kodić\"]"
req POST "/sessions/${S}/rounds" "${TOMO}" "{\"ItemID\":${I3},\"Minutes\":3,\"Reason\":\"tie\",\"Options\":[\"Petra Proba\",\"Netko Treći\"],\"Seats\":1}"; expectCode "the repeated vote only of the two who tied (118276)" 406 118276
req POST "/sessions/${S}/rounds" "${TOMO}" "{\"ItemID\":${I3},\"Minutes\":3,\"Reason\":\"tie\",\"Options\":[\"Petra Proba\",\"Stipe Kodić\"],\"Seats\":1}"; expect "PONOVI GLASANJE: round 2 of item 3, the two candidates" 200 '.round.RoundNo == 2'; R3=$(j .round.VoteID)
opts "${R3}"
phones "${R3}" "${TOMO}:${M_tomo}:${OPE}" "${OTAC}:${M_otac}:${OPE}" "${KOD}:${M_kod}:${OST}" "${KOD}:${M_vesna}:${OPE}" && ok "round 2 on the phones" || no "round 2's phones"
req POST "/sessions/rounds/${R3}/paper/totals" "${TAJ}" "$(totals 0 "${NP}" 0)"; req POST "/sessions/rounds/${R3}/paper/totals" "${TOMO}" "$(totals 0 "${NP}" 0)"
expect "the box counted twice: all ${NP} for Petra" 200 '.entry.State == "confirmed"'
req POST "/sessions/rounds/${R3}/paper/done" "${TOMO}"; req GET "/sessions/${S}" "${PRES}"
expect "PETRA IS ELECTED in round 2 ($((3 + NP)) of ${SE}): item 3 adopted" 200 "[.items[] | select(.Seq == 3)][0] | .Adopted == 1 and (.Rounds | length) == 2 and ((.Rounds[1].Result.Proposals[0].Elected | index(${OPE})) != null)"
req GET "/sessions/${S}/mine" "${VESNA}"; expect "Vesna's app: her proxy to Stipe, active" 200 "[.proxiesGiven[] | select(.ProxyID == ${PX})][0].Status == \"active\""
req POST "/sessions/proxies/${PX}/withdraw" "${OTAC}"; expectCode "nobody else withdraws it (118287)" 403 118287
req POST "/sessions/proxies/${PX}/withdraw" "${VESNA}"; expect "POVUCI PUNOMOĆ: Vesna withdraws it herself, before item 4 opens" 200 '.proxy.Status == "withdrawn" and .proxy.WithdrawnHow == "member"'
req POST "/sessions/${S}/join" "${VESNA}" "{\"MemberID\":${M_vesna}}"; expect "... and joins online herself" 200 '.live.Online == 2 and .live.Proxies == 0'
req POST "/sessions/${S}/rounds" "${TOMO}" "{\"ItemID\":${I4},\"Minutes\":3}"
expect "OTVORI GLASANJE o točki 4 (the statute's change: two thirds of all): no proxy any more, Vesna online" 200 ".round.Proxies == 0 and .round.Present == ${SE} and .round.Online == 2"; R4=$(j .round.VoteID)
req GET "/votes/${R4}/mine" "${VESNA}"; RP=$(j '.proposals[0].ProposalID')
req POST "/votes/${R4}/ballot" "${KOD}" "$(yn "${M_vesna}" for)"; expectCode "Stipe holds no proxy any more (118231)" 403 118231
W=0; for V in "${TOMO}:${M_tomo}" "${OTAC}:${M_otac}" "${KOD}:${M_kod}" "${VESNA}:${M_vesna}"; do IFS=: read -r TK MID <<< "${V}"; req POST "/votes/${R4}/ballot" "${TK}" "$(yn "${MID}" for)"; [ "$(j '.cast.Receipt | length')" = 14 ] || W=1; done
[ "$W" = 0 ] && ok "four phones, Vesna's her own" || no "item 4's phones"
req POST "/sessions/${S}/end" "${TOMO}"; expectCode "the session does not end while a vote is open (118273)" 406 118273
W=0; for P in ${PAPER}; do req POST "/votes/${R4}/ballot" "${TAJ}" "$(yn "${P}" for)"; req POST "/votes/${R4}/ballot" "${TOMO}" "$(yn "${P}" for)"; [ "$(j '.cast.Receipt | length')" = 14 ] || W=1; done
req POST "/sessions/rounds/${R4}/paper/done" "${TOMO}"; [ "$W" = 0 ] && [ "$(j .round.Finished)" = 1 ] && ok "the paper typed twice, in: counted" || no "item 4's paper"
req GET "/sessions/${S}" "${PRES}"; expect "TOČKA 4 USVOJENA: all ${SE} for -- two thirds of everyone with the right to vote" 200 "[.items[] | select(.Seq == 4)][0] | .Adopted == 1 and .Rounds[0].Result.Proposals[0].For == ${SE}"
req PUT "/sessions/${S}/minutes" "${KOD}" '{"Text":"Zapisnik prije kraja sjednice."}'; expectCode "the minutes come after the end (118289)" 406 118289
req POST "/sessions/${S}/end" "${TOMO}"; expect "ZAVRŠI SJEDNICU: the chair closes it" 200 '.session.FinishedAt != null'
req GET "/sessions/${S}?Lang=hr" "${KOD}"; DRAFT=$(j .draft)
[ "${STATUS}" = 200 ] && echo "${DRAFT}" | grep -q "^ZAPISNIK" && echo "${DRAFT}" | grep -q "Mjesto: Klupske prostorije" && echo "${DRAFT}" | grep -q "Izbor predsjednika kluba" \
    && ok "the recorder opens THE APP'S DRAFT of the minutes: the time and place, the officers, those present in numbers, each item with its text and result" || { BODY="${DRAFT:0:200}"; no "the minutes' draft"; }
req PUT "/sessions/${S}/minutes" "${KOD}" "$(jq -n --arg t "${DRAFT}

Primjedbi na zapisnik nije bilo." '{Text: $t}')"; expect "he edits it and saves it" 200 '.minutes.SavedAt != null'
fetch "/sessions/${S}/minutes/pdf" "${PRES}" "${OUT}/zapisnik.pdf"; MTXT=$(node bin/pdfText.js "${OUT}/zapisnik.pdf" 2>/dev/null | tr '\n' ' ')
[ "${STATUS}" = 200 ] && echo "${MTXT}" | grep -q "ZAPISNIK" && echo "${MTXT}" | grep -q "Primjedbi na zapisnik nije bilo" && echo "${MTXT}" | grep -q "Prilog: popis prisutnih" && ! echo "${MTXT}" | grep -q "NACRT" \
    && ok "ZAPISNIK (PDF): the saved text, then the list of those present as its attachment; no NACRT" || { BODY="${MTXT:0:200}"; no "the minutes' PDF"; }
req POST "/sessions/${S}/minutes/lock?Lang=hr" "${PRES}"; expectCode "no lock before the signed scan is kept (118290)" 406 118290
cp "${OUT}/zapisnik.pdf" "${OUT}/zapisnik-potpisan.pdf"
mp "/sessions/${S}/minutes/scan" "${KOD}" -F "files=@${OUT}/zapisnik-potpisan.pdf;type=application/pdf"; expect "signed by hand (the chair, the recorder, the verifiers), the scan kept with its fingerprint" 200 '(.minutes.ScanSha256 | length) == 64'
req POST "/sessions/${S}/minutes/lock?Lang=hr" "${KOD}"; expectCode "the recorder does not lock it: the president or the secretary (118266)" 403 118266
req POST "/sessions/${S}/minutes/lock?Lang=hr" "${PRES}"
expect "ZAKLJUČAJ: locked; FOR THE COUNTY OFFICE a list -- the regular assembly's minutes (čl. 19), the new president and the statute's change within 60 days (čl. 27)" 200 "(.minutes.LockedAt != null) and ([.filings[].Kind] | sort) == [\"minutes\",\"representatives\",\"statute\"] and ([.filings[] | select(.Kind == \"statute\")][0] | (.Article | test(\"čl. 27\")) and (.DueOn | tostring | startswith(\"$(day 60)\")))"
FST=$(j '[.filings[] | select(.Kind == "statute")][0].FilingID')
req PUT "/sessions/${S}/minutes" "${KOD}" '{"Text":"Promjena nakon zaključavanja."}'; expectCode "after the lock nothing changes (118289)" 406 118289
req POST "/sessions/filings/${FST}/done" "${PRES}" "{\"DoneOn\":\"${TODAY}\",\"Note\":\"Predano osobno.\"}"; expect "Predano: the president marks the statute's request handed in (the app sends nothing)" 200 "(.filing.DoneOn | tostring | startswith(\"${TODAY}\"))"
W=0; for V in "${S}" "${R1}" "${R2}" "${R3}" "${R4}"; do node bin/CheckVoteChain.js "${V}" > "${RUNDIR}/chain-${V}.txt" 2>&1 || W=1; done
[ "$W" = 0 ] && ok "bin/CheckVoteChain.js: the session's chain and its four votes' chains are clean" || { BODY="$(cat "${RUNDIR}"/chain-*.txt | tail -5)"; no "the session's chains"; }
req GET "/sessions/${S}/mine" "${TOMO}"; expect "Tomo's app at the end: ended, four votes, none open" 200 ".session.FinishedAt != null and (.rounds | length) == 4 and ([.rounds[] | select(.Open == 1)] | length) == 0"
EXTRA='[{"Title":"Članarina za iduću sezonu","Decides":1,"TypeCode":"fee","Kind":"yes_no"}]'
req POST "/clubs/${C}/sessions" "${PRES}" "$(sess "Izvanredna sjednica skupštine" 0 "$(at 216)" 0 "" "${EXTRA}")"; expect "an extraordinary session called: one item, the fee" 201 '.vote.VoteID > 0'; S2=$(j .vote.VoteID)
startNow "${S2}"
req POST "/sessions/${S2}/open" "${PRES}"; expect "the president opens it at its time" 200 '(.session.ContentHash | length) == 64'
req GET "/sessions/${S2}" "${PRES}"; I21=$(j '.items[0].ItemID')
req POST "/sessions/${S2}/rounds" "${PRES}" "{\"ItemID\":${I21},\"Minutes\":3}"; expectCode "nobody came: no quorum, no vote (118274)" 406 118274
req POST "/sessions/${S2}/wait" "${PRES}"; expect "PRIČEKAJ: the statute's 30 minutes begin (čl. 19)" 200 '.wait.WaitEndsAt != null'
req POST "/sessions/${S2}/wait" "${PRES}"; expectCode "... once (118288)" 406 118288
Q "UPDATE Assemblies SET WaitStartedAt = UTC_TIMESTAMP() - INTERVAL 31 MINUTE WHERE VoteID=${S2}"
req POST "/sessions/${S2}/rounds" "${PRES}" "{\"ItemID\":${I21},\"Minutes\":3}"; expectCode "(the wait moved back 31 minutes by SQL) not even a third: still no vote (118274)" 406 118274
req POST "/sessions/${S2}/postpone" "${PRES}" '{"Reason":"Nema kvoruma ni nakon čekanja."}'; expect "ODGODI: postponed, with its reason" 200 '.session.Status == "postponed"'
req GET /votes/mine "${TOMO}"; expect "Tomo's Glasanja: the session postponed" 200 "[.votes[] | select(.VoteID == ${S2})][0].Status == \"postponed\""
req POST "/clubs/${C}/sessions" "${PRES}" "$(sess "Ponovljena izvanredna sjednica" 0 "$(at 216)" 0 "" "${EXTRA}" "${S}")"; expectCode "only a postponed session is repeated (118297)" 406 118297
req POST "/clubs/${C}/sessions" "${PRES}" "$(sess "Ponovljena izvanredna sjednica" 0 "$(at 216)" 0 "" "${EXTRA}" "${S2}")"; expect "SAZOVI PONOVLJENU SJEDNICU: called again, naming the postponed one" 201 '.vote.VoteID > 0'; S3=$(j .vote.VoteID)
check "... the repeat points at it" "$(Q "SELECT RepeatOfVoteID FROM Assemblies WHERE VoteID=${S3}")" "${S2}"

# ===========================================================================================================================
section R35 "Volonteri: akcija, dob, privola, ugovor, sati, troškovi, potvrda, izvješće (§4.28)"
# Zakon o volonterstvu (NN 58/07, 22/13, 84/21) and Pravilnik NN 109/2021. Members and parents sign up in the app; 15-17 only with a
# parent's written consent (čl. 12(1)), under 15 only an educational action (čl. 13(1)); an action with children only after the same
# criminal-record check as a coach (§4.13); the leader enters the hours, the volunteer confirms them; a cost paid back is a Blagajna
# expense, never a reward (čl. 15(2)); the confirmation as a PDF on request; the yearly report's numbers and a reminder from 1 March.
req POST "/clubs/${C}/volunteers/actions" "${TREN}" "{\"Title\":\"Čišćenje tribina\",\"StartsOn\":\"$(day -3)\",\"EndsOn\":\"$(day 10)\"}"
expectCode "Volonteri are the board's: the coach does not make an action (118301)" 403 118301
req POST "/clubs/${C}/volunteers/actions" "${TAJ}" "{\"Title\":\"Čišćenje tribina\",\"What\":\"Čistimo tribine i svlačionice prije nove sezone.\",\"Expected\":\"Dođite u radnoj odjeći, rukavice dobivate.\",\"Place\":\"Igralište Proba\",\"StartsOn\":\"$(day -3)\",\"StartTime\":\"09:00\",\"EndsOn\":\"$(day 10)\",\"EndTime\":\"13:00\",\"Needed\":5,\"LeaderUserID\":$(uidOf tren),\"Service\":\"physical\"}"
expect "NOVA AKCIJA: the secretary's 'Čišćenje tribina', 5 people, Toni leads it" 201 '.action.ActionID > 0'; VA=$(j .action.ActionID)
req POST "/clubs/${C}/volunteers/actions" "${TAJ}" "{\"Title\":\"Pomoć na treninzima U9\",\"What\":\"Pomoć treneru s najmlađima.\",\"Place\":\"Igralište Proba\",\"StartsOn\":\"$(day -3)\",\"StartTime\":\"17:00\",\"EndsOn\":\"$(day 90)\",\"EndTime\":\"18:30\",\"Needed\":2,\"LongTerm\":1,\"WithChildren\":1,\"Service\":\"social\"}"
expect "a second one, long-term, WITH CHILDREN (the board leads it)" 201 '.action.ActionID > 0'; VB=$(j .action.ActionID)
req POST "/clubs/${C}/members" "${TAJ}" "{\"Name\":\"Mario\",\"Surname\":\"Proba\",\"BirthDate\":\"$((YEAR - 16))-01-01\",\"Sex\":\"m\",\"JoinedDate\":\"2022-09-01\",\"Contacts\":[{\"Name\":\"Marta Proba\",\"Relation\":\"mother\",\"Email\":\"$(E mama)\",\"IsPayer\":1}]}"
expect "Mario Proba, Luka's brother (16), typed in as a member" 201 '.MemberID > 0'; MARIO=$(j .MemberID)
fetch "/clubs/${C}/members/claim-letters" "${TAJ}" "${OUT}/pismo-mario.pdf" POST "{\"MemberIDs\":[${MARIO}]}"
MCODE=$(node bin/pdfClaimCodes.js "${OUT}/pismo-mario.pdf" 2>/dev/null | head -1)
req POST /members/claim "${MAMA}" "{\"Code\":\"${MCODE}\",\"As\":\"guardian\",\"Relation\":\"mother\"}"; expect "the mother claims him with the letter's code" 201 ".MemberID == ${MARIO}"
req GET "/volunteering/mine?Lang=hr" "${MAMA}"
expect "the mother's ☰ › Više › Volontiranje: both actions, Mario with the consent's text to read (a minor), herself as an account" 200 "([.actions[] | select(.ActionID == ${VA} or .ActionID == ${VB})] | length) == 2 and ([.people[] | select(.MemberID == ${MARIO})][0].consent.Title | length) > 0 and ([.people[] | select(.MemberID == 0)] | length) >= 1"
req GET "/volunteering/mine" "${BAKA}"; expect "the grandmother (pratnja) has nobody to sign up but herself" 200 "([.people[] | select(.MemberID == ${LUKA} or .MemberID == ${MARIO})] | length) == 0"
req POST "/volunteering/actions/${VA}/sign-up" "${MAMA}" "{\"MemberID\":${MARIO}}"
expectCode "PRIJAVI SE for Mario (16) without the parent's written consent: refused (118311, čl. 12(1))" 406 118311
req PUT "/volunteering/consent/${MARIO}" "${MAMA}" '{"Given":1,"AppName":"naterenu","Locale":"hr"}'; expect "PRIVOLA ZA VOLONTIRANJE: the mother's Pristajem, a consent row" 200 '.Written == 1'
check "... kept in MemberConsents (purpose volunteering, its version)" "$(Q "SELECT CONCAT(Given,'|',TextVersion) FROM MemberConsents WHERE MemberID=${MARIO} AND Purpose='volunteering' ORDER BY ConsentID DESC LIMIT 1")" "1|2026-12-27"
req POST "/volunteering/actions/${VA}/sign-up" "${MAMA}" "{\"MemberID\":${MARIO}}"; expect "... and Mario is signed up" 200 '.signup.Status == "signed"'; SMA=$(j .signup.SignupID); VMA=$(j .signup.VolunteerID)
check "Toni, the action's leader, is told (volunteer_signup)" "$(Q "SELECT COUNT(*) >= 1 FROM Notifications WHERE UserID=$(uidOf tren) AND Type='volunteer_signup' AND RefID=${VA}")" "1"
req PUT "/volunteering/consent/${LUKA}" "${MAMA}" '{"Given":1,"AppName":"naterenu","Locale":"hr"}'
req POST "/volunteering/actions/${VA}/sign-up" "${MAMA}" "{\"MemberID\":${LUKA}}"
expectCode "Luka (under 15), even with the consent: only an educational action (118314, čl. 13(1))" 406 118314
req POST "/volunteering/actions/${VB}/sign-up" "${MAMA}" '{"MemberID":0,"WantsContract":1}'
expectCode "the mother for herself: the club does not know her birth date, so the app asks it -- without it, refused (118310)" 406 118310
req POST "/volunteering/actions/${VB}/sign-up" "${MAMA}" "{\"MemberID\":0,\"BirthDate\":\"$((YEAR - 38))-05-05\",\"Sex\":\"f\",\"ForeignCitizen\":0,\"WantsContract\":1}"
expect "... with them and 'Želim pisani ugovor': signed up for the action with children" 200 '.signup.Status == "signed"'; SMB=$(j .signup.SignupID); VMB=$(j .signup.VolunteerID)
req POST "/volunteer-signups/${SMA}/decide" "${BLAG}" '{"Decision":"accept"}'; expectCode "the treasurer does not accept people (118301)" 403 118301
req POST "/volunteer-signups/${SMA}/decide" "${TREN}" '{"Decision":"accept"}'; expect "PRIHVATI: Toni, the leader, accepts Mario" 200 '.signup.Status == "accepted"'
req GET "/volunteering/actions/${VA}" "${TREN}"
expect "the leader's page: his volunteer's name, never a birth date, a consent or a check" 200 "([.volunteers[] | select(.SignupID == ${SMA})] | length) == 1 and (.volunteers | tostring | test(\"BirthDate|Consent|Clear|Oib\") | not)"
req POST "/volunteer-signups/${SMB}/decide" "${TAJ}" '{"Decision":"accept"}'
expectCode "WITH CHILDREN: the mother is not accepted without a clear criminal-record check -- one neutral refusal (118307)" 406 118307
PPROOF=$(proofOf "${PRES}" "${PW}")
PROOF="${PPROOF}"; req POST "/clubs/${C}/background/checks" "${PRES}" "{\"UserID\":$(uidOf mama),\"ConsentOn\":\"$(day -20)\",\"RequestedOn\":\"$(day -19)\",\"IssuedOn\":\"$(day -10)\",\"Clear\":1}"; PROOF=""
expect "the president records the mother's posebno uvjerenje (dates and \"uredno\")" 201
req POST "/volunteer-signups/${SMB}/decide" "${TAJ}" '{"Decision":"accept"}'; expect "... then the secretary accepts her" 200 '.signup.Status == "accepted"'
req GET "/volunteering/mine" "${MAMA}"
expect "the contract's reasons: long-term, with children, she asked (čl. 26(3))" 200 "([.signups[] | select(.SignupID == ${SMB})][0].Reasons | contains([\"long\", \"children\", \"asked\"]))"
fetch "/volunteer-signups/${SMB}/contract/pdf" "${TAJ}" "${OUT}/ugovor.pdf"; TXT=$(node bin/pdfText.js "${OUT}/ugovor.pdf" 2>/dev/null | tr '\n' ' ')
check "UGOVOR O VOLONTIRANJU to sign, with the club and the action" "${STATUS}|$(echo "${TXT}" | grep -c "UGOVOR O VOLONTIRANJU")|$(echo "${TXT}" | grep -c "Pomoć na treninzima U9")" "200|1|1"
mp "/volunteer-signups/${SMB}/contract" "${TAJ}" -F "SignedOn=${TODAY}" -F "files=@${OUT}/ugovor.pdf;type=application/pdf"
expect "the signed copy kept with the volunteer" 200 ".contract.SignupID == ${SMB}"
check "... its fingerprint and day" "$(Q "SELECT CONCAT(LENGTH(ContractSha256),'|',ContractSignedOn) FROM VolunteerSignups WHERE SignupID=${SMB}")" "64|${TODAY}"
req POST "/volunteer-signups/${SMA}/hours" "${TREN}" "{\"Day\":\"$(day 5)\",\"FromTime\":\"09:00\",\"ToTime\":\"12:00\"}"; expectCode "hours for a day still to come: refused (118322)" 406 118322
req POST "/volunteer-signups/${SMA}/hours" "${TREN}" "{\"Day\":\"${TODAY}\",\"FromTime\":\"09:00\",\"ToTime\":\"12:00\"}"
expect "UPIŠI SATE: Toni enters Mario's 09:00-12:00" 200 '.hours.HoursID > 0'; HMA=$(j .hours.HoursID)
check "the mother, Mario's guardian, is asked to confirm (volunteer_hours)" "$(Q "SELECT COUNT(*) >= 1 FROM Notifications WHERE UserID=$(uidOf mama) AND Type='volunteer_hours'")" "1"
req POST "/volunteering/hours/${HMA}" "${MAMA}" '{"Answer":"confirm"}'; expect "TOČNO: confirmed in the app" 200 '.hours.Status == "confirmed"'
req PUT "/volunteer-hours/${HMA}" "${TREN}" "{\"Day\":\"${TODAY}\",\"FromTime\":\"09:00\",\"ToTime\":\"13:00\"}"; expectCode "a confirmed entry never changes (118325)" 406 118325
req POST "/volunteer-signups/${SMB}/hours" "${TAJ}" "{\"Day\":\"${TODAY}\",\"FromTime\":\"17:00\",\"ToTime\":\"18:30\"}"; HMB=$(j .hours.HoursID)
req POST "/volunteering/hours/${HMB}" "${MAMA}" '{"Answer":"dispute","Reason":"Ostala sam do 19 sati, pospremala opremu."}'
expect "NIJE TOČNO: the mother disputes her 17:00-18:30 with a reason" 200 '.hours.Status == "disputed"'
req PUT "/volunteer-hours/${HMB}" "${TAJ}" "{\"Day\":\"${TODAY}\",\"FromTime\":\"17:00\",\"ToTime\":\"19:00\"}"; expect "the secretary corrects it: entered again" 200 '.hours.HoursID > 0'
req POST "/volunteering/hours/${HMB}" "${MAMA}" '{"Answer":"confirm"}'; expect "... and she confirms 17:00-19:00" 200 '.hours.Status == "confirmed"'
req POST "/volunteers/${VMB}/costs" "${TAJ}" "{\"Kind\":\"travel\",\"AmountCents\":1200,\"Day\":\"${TODAY}\",\"DocumentNo\":\"Karta ZET 123\",\"ActionID\":${VB}}"
expectCode "a cost is paid back from Blagajna by the treasurer or the president, not the secretary (117002)" 403 117002
req POST "/volunteers/${VMB}/costs" "${BLAG}" "{\"Kind\":\"travel\",\"AmountCents\":1200,\"Day\":\"${TODAY}\",\"DocumentNo\":\"Karta ZET 123\",\"ActionID\":${VB}}"
expect "TROŠAK: her bus ticket (12,00) paid back from the cash box -- an isplatnica" 200 '.cost.CashDocKind == "isplatnica" and .cost.EntryID > 0'; VCE=$(j .cost.EntryID)
check "... a Blagajna expense of type 'volunteer' against the ticket, never a reward" "$(Q "SELECT CONCAT(Kind,'|',Type,'|',AmountCents,'|',DocumentNo) FROM TreasuryEntries WHERE EntryID=${VCE}")" "out|volunteer|1200|Karta ZET 123"
req POST "/volunteering/volunteers/${VMB}/confirmation" "${MAMA}" '{}'; expect "TREBAM POTVRDU: the mother asks for her confirmation" 200 '.confirmation.ConfirmationID > 0'; VCF=$(j .confirmation.ConfirmationID)
req POST "/volunteering/volunteers/${VMB}/confirmation" "${MAMA}" '{}'; expectCode "... once (118332)" 406 118332
req POST "/volunteer-confirmations/${VCF}/issue" "${TAJ}" '{}'; expect "the secretary issues it: her 2 confirmed hours" 200 '.confirmation.Minutes == 120'
fetch "/volunteer-confirmations/${VCF}/pdf" "${MAMA}" "${OUT}/potvrda-vol.pdf"; TXT=$(node bin/pdfText.js "${OUT}/potvrda-vol.pdf" 2>/dev/null | tr '\n' ' ')
check "POTVRDA O VOLONTIRANJU as a PDF in her app" "${STATUS}|$(echo "${TXT}" | grep -c "POTVRDA O VOLONTIRANJU")" "200|1"
fetch "/volunteer-confirmations/${VCF}/pdf" "${BAKA}" "${OUT}/potvrda-baka.pdf"; check "... nobody else's (the grandmother: 403)" "${STATUS}" "403"
req GET "/clubs/${C}/volunteers/report?Year=${YEAR}&Lang=hr" "${TREN}"; expectCode "the yearly report is the board's (118301)" 403 118301
req GET "/clubs/${C}/volunteers/report?Year=${YEAR}&Lang=hr" "${TAJ}"
expect "GODIŠNJE IZVJEŠĆE ${YEAR}: 2 people (M 1, Ž 1; 15-17 and 31-45), 1 long-term, 5 hours, 1 confirmation, travel 12,00" 200 '.numbers.people == 2 and .numbers.men == 1 and .numbers.women == 1 and .numbers.ages["15-17"] == 1 and .numbers.ages["31-45"] == 1 and .numbers.longTerm == 1 and .numbers.hours == 5 and .numbers.confirmations == 1 and .numbers.costs.travel == 1200 and .pending.Entries == 0'
fetch "/clubs/${C}/volunteers/report/csv?Year=${YEAR}&Lang=hr" "${TAJ}" "${OUT}/volonteri.csv"
check "... as CSV to copy from: 'Ukupan broj volontera;2', 'Ukupan broj sati volontiranja;5'" "${STATUS}|$(grep -c "Ukupan broj volontera;2" "${OUT}/volonteri.csv")|$(grep -c "Ukupan broj sati volontiranja;5" "${OUT}/volonteri.csv")" "200|1|1"
runJob volunteers "$((YEAR + 1))-03-01"; expect "the daily step 'volunteers' as of 1 March $((YEAR + 1)) runs" 200 '.Status == "done"'
check "THE REMINDER to the secretary: the report for ${YEAR} is due by 31 March (the app never sends it)" "$(Q "SELECT COUNT(*) FROM Notifications WHERE UserID=$(uidOf taj) AND Type='volunteer_report' AND RefID=${C}")" "1"
runJob volunteers "$((YEAR + 1))-03-02"; check "... once (the next day adds nothing)" "$(Q "SELECT COUNT(*) FROM Notifications WHERE UserID=$(uidOf taj) AND Type='volunteer_report' AND RefID=${C}")" "1"
# ===========================================================================================================================
section R36 "Pretplata kluba: besplatno razdoblje, uplata, kašnjenje (§4.29)"
# A record our staff keep by hand: no invoice is issued and nothing is charged. While beta_all_free is on nobody loses anything; here it is
# switched off for a moment, on this throwaway database, to see a club that did not pay: it reads and exports everything and enters nothing new.
S=/clubs/admin/subscriptions
req GET "${S}/list" "${ADM}"
expect "NAŠA KONZOLA › PRETPLATE: NK Proba is free since it went active (R7), the free beta is on, the price list is there" 200 ".BetaAllFree == 1 and ([.subscriptions[] | select(.ClubID == ${C})][0] | .State == \"free\" and .FreeUntil >= \"$(day 59)\" and .Due == 0) and (.prices | length) == 1 and .settings.subscription_iban == \"\""
req GET "${S}/list" "${PRES}"; check "our page is our admin's: the president gets a 403" "$STATUS" "403"
req GET "/clubs/${C}/subscription" "${PRES}"; expect "KONZOLA KLUBA › PAKET KLUBA: the president sees it: free, nothing read-only, no slip" 200 '.subscription.State == "free" and .subscription.UpravaReadOnly == 0 and .slip == null and ([.features[] | select(.IsReadOnly == 1)] | length) == 0'
req GET "/clubs/${C}/subscription" "${BLAG}"; expect "... and the treasurer" 200 '.subscription.State == "free"'
req GET "/clubs/${C}/subscription" "${TREN}"; expectCode "a coach gets a 403 (117002)" 403 117002
req GET "/clubs/${C}/subscription" "${TAJ}"; expectCode "... the secretary too (117002)" 403 117002
req GET "/clubs/${C}/subscription" "${MAMA}"; expectCode "... and a parent (117001)" 403 117001
SET="{\"TrialDays\":60,\"StartsOn\":\"2026-01-01\",\"GraceDays\":14,\"RemindBeforeDays\":14,\"RemindAfterDays\":7,\"Iban\":\"\"}"
req PUT "${S}/settings" "${ADM}" "${SET}"; expectCode "the settings need the password (46901)" 406 46901
SPROOF=$(proofOf "${ADM}" "${ADMIN_PW}"); PROOF="${SPROOF}"
req PUT "${S}/settings" "${ADM}" "${SET}"; expect "charging begins earlier on this throwaway database (the real day stays 1 September 2027)" 200 '.settings.subscription_starts_on == "2026-01-01"'
SAVE() { req PUT "${S}/${C}" "${ADM}" "{\"PlanID\":2,\"Courts\":0,\"Pilot\":${2:-0},\"FreeUntil\":$1,\"Period\":\"month\",\"AgreedCents\":null,\"Note\":\"Proba\"}"; }
SAVE "null" 1; expectCode "a pilot always has an end (117406)" 406 117406
SAVE "\"$(day 10)\""; expect "NK Proba takes Uprava, monthly, free for 10 more days: DUE SOON, by the price list 19,00 up to 100 members" 200 '.subscription.State == "soon" and .periods[0].AmountCents == 1900 and .periods[0].Estimate == 1'
SAVE "\"$(day -20)\""; expect "the free days ended 20 days ago and nothing is paid: LATE" 200 '.subscription.State == "late" and .subscription.IsReadOnly == 1 and .periods[0].Late == 1'
FROM=$(j .periods[0].PeriodFrom)
req GET "${S}/due?Days=30" "${ADM}"; expect "ZA RAČUNE: its late period is there, with the club's data" 200 "[.due[] | select(.ClubID == ${C})][0] | .PeriodFrom == \"${FROM}\" and .Late == 1 and .AmountCents == 1900 and (.Oib | length) == 11"
fetch "${S}/due.csv?Days=30" "${ADM}" "${OUT}/za-racune.csv"
check "... and as CSV for the program that makes the invoices" "${STATUS}|$(grep -c "NK Proba.*;19,00;da" "${OUT}/za-racune.csv")" "200|1"
req POST "/clubs/${C}/treasury/entries" "${BLAG}" "{\"AccountID\":${CASH},\"EntryDate\":\"${TODAY}\",\"Kind\":\"out\",\"AmountCents\":300,\"Type\":\"equipment\",\"Description\":\"Traka\",\"PartnerName\":\"Sport d.o.o.\",\"DocumentNo\":\"R-84a\"}"
expect "WITH THE FREE BETA ON a late club still works as before: the treasurer enters a bill" 201
runJob subscriptions; expect "the daily step 'subscriptions' runs" 200 '.Status == "done"'
check "... and mails nobody while the beta is on" "$(Q "SELECT COUNT(*) FROM MailLog WHERE Kind='subscription'")" "0"
PROOF="${SPROOF}"; req PUT /admin/flags "${ADM}" '{"BetaAllFree":0}'; expectCode "THE SWITCH: refused while a club that would lose something was not told (117405)" 406 117405
req GET "${S}/plan-loss" "${ADM}"; expect "TKO BI ŠTO IZGUBIO: NK Proba, Uprava; not told" 200 "[.loss[] | select(.ClubID == ${C})][0] | .LosesUprava == 1 and .IsTold == 0 and (.Uses | test(\"treasury\"))"
req POST "${S}/plan-notice" "${ADM}" "{\"FromDay\":\"$(day 10)\",\"How\":\"mail\"}"; expectCode "told less than 30 days before does not count (117407)" 406 117407
req POST "${S}/plan-notice" "${ADM}" "{\"FromDay\":\"${TODAY}\",\"How\":\"other\",\"ToldOn\":\"$(day -31)\",\"Note\":\"Na sastanku uprave\"}"; expect "it was told 31 days ago at a meeting: written down" 200 '.clubs >= 1 and .mails == 0'
req PUT /admin/flags "${ADM}" '{"BetaAllFree":0}'; PROOF=""; expect "now the switch goes off" 200 '.betaAllFree == false'
req GET "/clubs/${C}/subscription" "${PRES}"; expect "PAKET KLUBA says it: Uprava is read-only" 200 '.subscription.UpravaReadOnly == 1 and ([.features[] | select(.IsReadOnly == 1 and .Need == "uprava")] | length) == 7'
req GET /clubs "${TREN}"; expect "the clients know what is read-only (a list of features, no reason and no price)" 200 "([.readOnly[] | select(.ClubID == ${C}) | .Feature] | index(\"medical\") != null) and ([.readOnly[] | keys | length] | max) <= 3"
SMALL="{\"AccountID\":${CASH},\"EntryDate\":\"${TODAY}\",\"Kind\":\"out\",\"AmountCents\":200,\"Type\":\"equipment\",\"Description\":\"Traka\",\"PartnerName\":\"Sport d.o.o.\",\"DocumentNo\":\"R-84b\"}"
req POST "/clubs/${C}/treasury/entries" "${BLAG}" "${SMALL}"; expectCode "UPRAVA IS READ-ONLY: no new entry in Blagajna (117401)" 406 117401
req POST "/members/${LUKA}/medical" "${TAJ}" "{\"ExamDate\":\"$(day -5)\",\"GuardianConsent\":1}"; expectCode "... no new medical date (117401)" 406 117401
req GET "/clubs/${C}/treasury" "${BLAG}"; expect "... everything is seen: the cash box" 200 '(.accounts | length) >= 2'
fetch "/clubs/${C}/treasury/books/cash?Format=pdf&From=${YEAR}-01-01&To=${YEAR}-12-31" "${BLAG}" "${OUT}/knjiga-84.pdf"; check "... and exported: the cash book" "${STATUS} $(head -c 4 "${OUT}/knjiga-84.pdf")" "200 %PDF"
req GET "/clubs/${C}/background" "${PRES}"; expect "... the criminal-record checks, by their own rule" 200
req GET "/clubs/${C}/background" "${TREN}"; check "... which stays: a coach gets a 403" "$STATUS" "403"
fetch "/clubs/${C}/members/export?Format=pdf" "${TAJ}" "${OUT}/popis-84.pdf"; check "THE MEMBERS LIST THE LAW ASKS FOR exports" "${STATUS} $(head -c 4 "${OUT}/popis-84.pdf")" "200 %PDF"
req POST "/clubs/${C}/members" "${TAJ}" "{\"Name\":\"Nova\",\"Surname\":\"Članica\",\"BirthDate\":\"$((YEAR - 20))-05-05\",\"Sex\":\"f\",\"JoinedDate\":\"${TODAY}\"}"; expect "THE FREE CORE WORKS ON: a new member" 201 '.MemberID > 0'
runJob subscriptions; check "one mail after the date, to the president and the treasurer" "$(Q "SELECT COUNT(*) FROM MailLog WHERE Kind='subscription'")" "2"
runJob subscriptions; check "... once" "$(Q "SELECT COUNT(*) FROM MailLog WHERE Kind='subscription'")" "2"
check "... and nothing of it on the phone (no notification)" "$(Q "SELECT COUNT(*) FROM Notifications WHERE Type LIKE '%subscr%' OR Type LIKE '%plan%'")" "0"
SPROOF=$(proofOf "${ADM}" "${ADMIN_PW}"); PROOF="${SPROOF}"
req PUT "${S}/settings" "${ADM}" "${SET/\"Iban\":\"\"/\"Iban\":\"HR1210010051863000160\",\"Holder\":\"Na Terenu\",\"Address\":\"Ulica 1, 10000 Zagreb\"}"; expect "our account is typed in" 200 '.settings.subscription_iban == "HR1210010051863000160"'
req GET "/clubs/${C}/subscription" "${BLAG}"; expect "the treasurer now has a slip with a barcode, 19,00" 200 ".slip.AmountCents == 1900 and (.slip.copy.ModelReference | test(\"^HR01 ?${C}-\")) and (.slip.barcode.Path | length) > 100"
fetch "/clubs/${C}/subscription/slip.pdf?Lang=hr" "${BLAG}" "${OUT}/pretplata.pdf"; check "... and as a PDF" "${STATUS} $(head -c 4 "${OUT}/pretplata.pdf")" "200 %PDF"
PAY() { req POST "${S}/${C}/payments" "${ADM}" "{\"From\":\"$1\",\"Periods\":1,\"PaidOn\":\"${TODAY}\",\"AmountCents\":1900,\"InvoiceNo\":\"12-1-1\"}"; }
PAY "${FROM}"; expect "UPLATA: our staff see it on the account and record it: PAID or due soon, read-only no more" 201 '(.subscription.State | IN("paid","soon")) and .subscription.IsReadOnly == 0 and (.payments | length) == 1'; PAYID=$(j .payments[0].PaymentID)
PAY "${FROM}"; expectCode "a second tap records nothing (117409)" 406 117409
req POST "/clubs/${C}/treasury/entries" "${BLAG}" "${SMALL}"; expect "the same minute the treasurer enters the bill" 201
req POST "${S}/${C}/payments/${PAYID}/cancel" "${ADM}" '{"Reason":""}'; expectCode "a payment is not cancelled without a reason (42296)" 406 42296
req POST "${S}/${C}/payments/${PAYID}/cancel" "${ADM}" '{"Reason":"Uplata drugog kluba"}'; expect "PONIŠTI with a reason: late again; the payment stays in the list" 201 '.subscription.State == "late" and .payments[0].CancelReason == "Uplata drugog kluba"'
PAY "${FROM}"; expect "the right one recorded" 201 '.subscription.IsReadOnly == 0'
req PUT /admin/flags "${ADM}" '{"BetaAllFree":1}'; expect "the free beta is on again" 200 '.betaAllFree == true'
req PUT "${S}/settings" "${ADM}" "${SET/2026-01-01/2027-09-01}"; PROOF=""; expect "and the settings as they were" 200 '.settings.subscription_starts_on == "2027-09-01" and .settings.subscription_iban == ""'
check "every change is in our audit, with who" "$(Q "SELECT COUNT(DISTINCT Action) FROM AdminActions WHERE Action LIKE 'subscription.%' AND Result=1 AND ActorUserID > 0")" "5"
# ===========================================================================================================================
section R37 "Na kraju"
# A role the board takes away ends at once, whatever the token's age (task 38: the phone's token lives 30 days, but no club
# and no club role is in it -- every proc reads the role through ClubAccessGet).
req GET "/clubs/${C}" "${TREN}"; expect "Toni, still signed in on his phone since R5, opens the club as its coach" 200 '.my.IsCoach == 1'
TONI_ROLES=$(Q "SELECT ClubRoleID FROM ClubRoles WHERE ClubID=${C} AND UserID=$(uidOf tren) AND Active=1")
W=0; for R in ${TONI_ROLES}; do req DELETE "/clubs/roles/${R}" "${PRES}"; [ "$STATUS" = 200 ] || W=1; done
[ -n "${TONI_ROLES}" ] && [ "$W" = 0 ] && ok "the president takes his coach's role away (Uloge › Ukloni)" || no "the role taken away"
req GET "/clubs/${C}" "${TREN}"; expectCode "AT ONCE the same token gets nothing of the club (117001), with no renewal and no sign-out" 403 117001
req GET /user/profile/me "${TREN}"; expect "... and his account stays signed in (the role went, not the person)" 200
check "no procedure error was logged (Log4Procedures empty)" "$(Q "SELECT COUNT(*) FROM Log4Procedures")" "0"
check "no mail was really sent (the code profile only logs them)" "$(Q "SELECT COUNT(*) FROM MailLog WHERE Sent=1")" "0"
check "no request body in the API log: not one password, chat text or typed note of this run" "$(newlog | grep -cE "${PW}|${SECRET}|Provjera prijave|Socijalni slučaj|Molimo na dvije rate|Majka pristala|Privola je predana nakon|Ostala sam do 19 sati")" "0"
API="http://localhost:${API_PORT}" DB_PORT="${SCRATCH_PORT}" bash bin/CheckMemberResponses.sh > "${RUNDIR}/member-responses.txt" 2>&1 \
    && ok "the contact-details check (every member-facing GET as nine demo personas) passes on this fresh database" \
    || { BODY="$(tail -5 "${RUNDIR}/member-responses.txt")"; no "the contact-details check"; }
DB_PORT="${SCRATCH_PORT}" bash bin/CheckDataRights.sh --db > "${RUNDIR}/data-rights.txt" 2>&1 \
    && ok "every table of the fresh database is a row of docs/DATA-rights.md" || { BODY="$(tail -3 "${RUNDIR}/data-rights.txt")"; no "the table list"; }

DONE=1
# ===========================================================================================================================
ELAPSED=$(( $(date +%s) - START_TS ))
echo
echo "== ${PASS} passed, ${FAIL} failed (${ELAPSED} s)"
if [ "${RECORD:-0}" = "1" ] && [ -f "${DOC}" ]; then
    node - "${DOC}" "${RESULTS}" "${PASS}" "${FAIL}" "${ELAPSED}" "$(cat "${HERE}/../APPVERSION.txt")" "$(cat mysql/currentDBversion.txt)" <<'NODE'
const fs = require('fs');
const [doc, results, pass, fail, secs, version, dbv] = process.argv.slice(2);
const lines = fs.readFileSync(results, 'utf8').split('\n').filter(Boolean);
const now = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Zagreb' }).slice(0, 16);
let out = `Last run: **${now}** (Zagreb), version ${version}, DB version ${dbv}, a fresh naTerenu_code with the demo seed, `
  + `${secs} s: **${pass} passed, ${fail} failed**.\n\n| Step | Result | What was checked |\n|---|---|---|\n`;
for (const l of lines) {
  if (l.startsWith('## ')) { const [s, t] = l.slice(3).split('|'); out += `| **${s}** | | **${t}** |\n`; continue; }
  const [step, res, what] = l.split('|');
  out += `| ${step} | ${res === 'ok' ? 'ok' : '**FAIL**'} | ${(what || '').replace(/\|/g, '/')} |\n`;
}
const text = fs.readFileSync(doc, 'utf8');
const a = '<!-- REHEARSAL-RESULTS:START -->', b = '<!-- REHEARSAL-RESULTS:END -->';
const i = text.indexOf(a), k = text.indexOf(b);
if (i < 0 || k < 0) { console.error('the markers are not in ' + doc); process.exit(1); }
fs.writeFileSync(doc, text.slice(0, i + a.length) + '\n' + out + text.slice(k));
console.log('recorded in ' + doc);
NODE
fi
[ "${FAIL}" = "0" ]
