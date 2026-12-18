#!/bin/bash
# ---------------------------------------------------------------------------------------------------------------------------
# THE REHEARSAL (task 27; ../docs/REHEARSAL.md is the written script it follows, R0-R25): PLAN §3 and §4 walked from start to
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
    if [ "$STATUS" = 406 ] && echo "$BODY" | grep -q 4690; then PROOF="${ADM_PROOF}"; req POST /admin/jobs/run "${ADM}" "$b"; PROOF=""; fi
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
REQ="{\"Oib\":\"${CLUB_OIB}\",\"LegalName\":\"${CLUB_NAME}\",\"ShortName\":\"NK Proba\",\"Address\":\"Ulica Sportova 1\",\"PostalCode\":\"10290\",\"City\":\"Zaprešić\",\"RnoNumber\":\"900100\",\"LegalForm\":\"udruga\",\"InVat\":0,\"ProfitTaxPayer\":0,\"Bookkeeping\":\"single\",\"FoundedYear\":1998,\"RoleClaimed\":\"president\"}"
req POST /club-requests "${PRES}" "${REQ}"; expect "she asks for the club as its president, with the tax profile" 201 '.Status == "open" and .InRegistry == 1'; REQID=$(j .RequestID)
req GET /club-requests "${PRES}"; expect "and sees her request waiting" 200 '.requests[0].Status == "open"'
req GET "/clubs/admin/requests/${REQID}" "${ADM}"; expect "our admin sees what was typed beside the register's row" 200 '.request.ClubStatus == "requested" and .registry.RnoNumber == "900100"'
C=$(j .request.ClubID)
PROOF="${ADM_PROOF}"; req POST "/clubs/admin/requests/${REQID}/approve" "${ADM}"; PROOF=""; expectCode "approval without the signed DPA is refused (117024)" 406 117024
req POST "/clubs/admin/${C}/contracts" "${ADM}" "{\"Kind\":\"dpa\",\"Status\":\"signed\",\"SignedOn\":\"${TODAY}\",\"SignedByName\":\"Petra Proba\"}"; K=$(j .ContractID)
printf '%%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%%%EOF\n' > "${TMP}/dpa.pdf"
upload "/clubs/admin/contracts/${K}/file" "${ADM}" "${TMP}/dpa.pdf;type=application/pdf"; expect "the signed DPA's PDF is on the contract record" 201 '.Stored == 1'
req POST "/clubs/admin/requests/${REQID}/approve" "${ADM}"; expectCode "with the DPA, the approval still needs our admin's password again (the step-up, 46901)" 406 46901
PROOF="${ADM_PROOF}"; req POST "/clubs/admin/requests/${REQID}/approve" "${ADM}"; PROOF=""; expect "approved: the club is in SETUP, Petra is its president" 201 '.Status == "setup" and .Role == "president"'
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
req POST "/clubs/${C}/sections" "${PRES}" '{"Sport":"Nogomet","MedicalMonths":12}'; expect "the sport with its medical class: 12 months" 201 '.SectionID > 0'; SEC=$(j .SectionID)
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
PLAN="{\"SeasonID\":${SEASON},\"Name\":\"Trenarina\",\"IncomeType\":\"training\",\"AmountCents\":3500,\"Rhythm\":\"monthly\",\"Months\":[],\"DueDay\":15,\"GroupIDs\":[${G9},${G11}]}"
req POST "/clubs/${C}/fees/plans" "${TAJ}" "${PLAN}"; expectCode "the secretary does not make fee plans (117002)" 403 117002
req POST "/clubs/${C}/fees/plans" "${BLAG}" "${PLAN}"; expect "the treasurer: Trenarina U9/U11, 35,00 monthly, due on the 15th, income type training" 201 '.FeePlanID > 0'; PL=$(j .FeePlanID)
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
section R24 "Na kraju"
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
check "no request body in the API log: not one password, chat text or typed note of this run" "$(newlog | grep -cE "${PW}|${SECRET}|Provjera prijave|Socijalni slučaj")" "0"
API="http://localhost:${API_PORT}" DB_PORT="${SCRATCH_PORT}" bash bin/CheckMemberResponses.sh > "${RUNDIR}/member-responses.txt" 2>&1 \
    && ok "the contact-details check (every member-facing GET as six demo personas) passes on this fresh database" \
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
