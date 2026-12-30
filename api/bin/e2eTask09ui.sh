#!/bin/bash
# ---------------------------------------------------------------------------
# Task 09 IN HEADLESS CHROME: the console's "Članovi -> Uvoz" (app/src/naTerenuSrv/src/screens/club/MembersImportScreen.tsx).
# A president signs in, opens Članovi -> "Uvoz iz Excela", uploads the sample file (docs/samples/clanovi-primjer.xlsx),
# sees the guessed columns, runs the check (19 new, 2 duplicates, 3 wrong, 2 warnings), makes the missing group from
# the check, applies, and finds the import in the log; the same file again shows nothing to import, with every
# column's mapping remembered.
#
#   bash bin/e2eTask09ui.sh      # needs: the API on 5190, and the clubs' console's CODE build on 4976
#                                # (cd ../app/src/naTerenuSrv && npm run build:klub:code && npm run preview:klub; task 75)
#
# * The CODE PROFILE ONLY, MAIL_SEND=0. It WRITES to the local database: accounts e2e9u-<run>-*@example.com and a club
#   "E9u <run>" with 20 members. Screenshots: /tmp/nt09-e2e/shots.
# ---------------------------------------------------------------------------
source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}
if [ "${ON_SERVER}" = "1" ] || [ "${DEPLOY_ENV}" != "code" ]; then
    echo "ERROR: the end-to-end run is for the local (code) profile only." >&2
    exit 1
fi
resolveDbCreds || exit 1
for t in curl jq node; do command -v $t >/dev/null 2>&1 || { echo "ERROR: $t not found" >&2; exit 1; }; done
LOG="${HOMEDIR}logs/$(date +%Y%m)/$(date +%Y-%m-%d).log"
[ -f "${LOG}" ] || { echo "ERROR: no API log at ${LOG} -- is the API running here?" >&2; exit 1; }
SAMPLE="${HOMEDIR}docs/samples/clanovi-primjer.xlsx"
[ -f "$SAMPLE" ] || { echo "ERROR: no sample file: node bin/makeImportSample.js" >&2; exit 1; }
Q(){ MYSQL_PWD="${PASSWORD}" mysql --default-character-set=utf8mb4 -h "${HOSTNAME}" -u "${USER}" "${DATABASE}" "$@"; }
API=http://localhost:5190/api/v1
PAGE="${HOMEDIR}../app/bin/webPage.mjs"
KLUB="${KLUB:-http://localhost:4976}"   # the clubs' console (task 75: klub, the board's screens; admin on 4973 is ours)
curl -s -o /dev/null "$KLUB/" || { echo "ERROR: nothing answers at $KLUB (the clubs' console's code build: npm run build:klub:code)" >&2; exit 1; }
RUN=$(date +%s)
FAILS=0; PASSES=0
ok(){ PASSES=$((PASSES+1)); echo "PASS  $1"; }
no(){ FAILS=$((FAILS+1)); echo "FAIL  $1  -- got: ${STATUS} ${BODY:0:900}"; }
req(){ local m=$1 p=$2 t=$3 b=$4; local out
  if [ -n "$b" ]; then out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H 'Content-Type: application/json' ${t:+-H "Authorization: Bearer $t"} --data "$b")
  else out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" ${t:+-H "Authorization: Bearer $t"}); fi
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"dev-$RUN-$3\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"E2E\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
account(){ signup "$(E $1)" "$PW" "$2"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1"; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
PW='Proba2026x'
E(){ echo "e2e9u-$RUN-$1@example.com"; }
SHOTS=/tmp/nt09-e2e/shots; mkdir -p "$SHOTS"
T(){ echo "[data-testid=$1]"; }
page(){ STATUS=web; BODY=$(node "$PAGE" "$2" 2>&1)
  if [ "$(echo "$BODY" | jq -r "(.ok == true) and ([.errors[] | select(test(\"\\\\[ApiClient\\\\] HTTP 40[136]|Failed to load resource\") | not)] | length == 0) and ($3)" 2>/dev/null)" = "true" ]; then ok "$1"; else no "$1"; fi; }
c(){ echo "{\"click\":\"$(T $1)\"}"; }
tx(){ echo "{\"text\":\"$(T $1)\",\"as\":\"$2\"}"; }
ws(){ echo "{\"wait\":\"$1\",\"timeout\":${2:-15000}}"; }
pause(){ echo "{\"eval\":\"new Promise(r => setTimeout(r, ${1:-600}))\",\"as\":\"_\"}"; }
shot(){ echo "{\"shot\":\"$SHOTS/$1.png\",\"width\":${2:-1280},\"height\":${3:-1400}}"; }
srvIn(){ echo "{\"size\":[1280,900]},{\"goto\":\"$KLUB/login\"},$(ws '#login-email' 30000),{\"fill\":\"#login-email\",\"value\":\"$1\"},{\"fill\":\"#login-password\",\"value\":\"$PW\"},{\"click\":\"button[type=submit]\"},$(ws '.sidebar, [data-testid=club-switcher], nav' 30000),$(pause 600)"; }
spa(){ echo "{\"eval\":\"(history.pushState({}, '', '$1'), window.dispatchEvent(new PopStateEvent('popstate')), true)\",\"as\":\"_\"}"; }
# pick : the sample file into the screen's file input, as a person choosing it would
B64=$(base64 < "$SAMPLE" | tr -d '\n')
pick(){ echo "{\"eval\":\"(() => { const b = atob('$B64'); const a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); const f = new File([a], 'clanovi-primjer.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }); const d = new DataTransfer(); d.items.add(f); const el = document.querySelector('$(T import-file)'); el.files = d.files; el.dispatchEvent(new Event('change', { bubbles: true })); return true; })()\",\"as\":\"_\"}"; }
maps(){ echo "{\"eval\":\"[...document.querySelectorAll('[data-testid^=import-map-]')].map(s => s.value).join(',')\",\"as\":\"$1\"}"; }

echo "== run $RUN"
echo "== 0. a club with its president, a season and the groups U9 / U11 / U13"
account adm Admin; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra; PRES=$TOKEN
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E9u $RUN\",\"ShortName\":\"E9u $RUN\",\"City\":\"Zagreb\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"; C=$(j .ClubID)
req POST "/clubs/$C/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$C/seasons" "$PRES" '{"Name":"2026/27","StartDate":"2026-08-01","EndDate":"2027-07-31"}'
for g in U9 U11 U13; do req POST "/clubs/$C/groups" "$PRES" "{\"Name\":\"$g\",\"SectionID\":$SEC}"; done
[ -n "$C" ] && [ "$C" != null ] && [ "$STATUS" = 201 ] && ok "the club is ready" || no "setup"

echo "== 1. Članovi -> Uvoz: upload, the guessed columns, the check, the missing group, apply"
STEPS="$(srvIn "$(E pres)"),$(spa /club/members),$(ws "$(T members-screen)"),$(ws "$(T members-import)"),$(c members-import),$(ws "$(T import-screen)"),{\"eval\":\"location.pathname\",\"as\":\"path\"},$(tx import-screen first)"
STEPS="$STEPS,$(pick),$(ws "$(T import-columns)" 20000),$(maps maps),$(tx import-columns cols),$(c import-check),$(ws "$(T import-dry)" 20000)"
STEPS="$STEPS,$(tx import-new n1),$(tx import-duplicate d1),$(tx import-wrong w1),$(tx import-warnings x1),$(tx import-row-20 r20),$(tx import-row-18 r18),$(tx import-missing-groups mg),$(shot uvoz-provjera)"
STEPS="$STEPS,$(c import-make-group-U15),$(pause 2500),$(tx import-new n2),$(tx import-wrong w2),{\"eval\":\"!!document.querySelector('$(T import-missing-groups)')\",\"as\":\"mg2\"}"
STEPS="$STEPS,$(c import-apply),$(ws "$(T import-apply-ok)"),{\"text\":\".action__asktitle\",\"as\":\"ask\"},$(c import-apply-ok),$(ws "$(T import-note)" 20000),$(tx import-note note),$(ws "$(T import-log)"),$(tx import-log log),$(shot uvoz-zapisnik 1280 900)"
page "the president goes from Članovi to the import, and the columns of the sample are guessed" "[$STEPS]" \
  '.path == "/club/members/import" and .maps == ",SurnameName,Oib,BirthDate,Sex,Address,Group,JoinedDate,ContactName,ContactEmail,ContactPhone,Note" and (.cols | test("Prezime i ime")) and (.cols | test("Anić Marko"))'
B1="$BODY"; chk(){ if [ "$(echo "$B1" | jq -r "$2" 2>/dev/null)" = "true" ]; then ok "$1"; else BODY="$B1"; no "$1"; fi; }
chk "the screen says that nothing is sent" '(.first | test("nikome ništa ne šalje"))'
chk "the check shows the sample's counts: 19 new, 2 duplicates, 3 wrong, 2 with a warning" '.n1 == "19" and .d1 == "2" and .w1 == "3" and .x1 == "2"'
chk "a wrong row says why in Croatian, a duplicate which row it repeats" '(.r20 | test("OIB nije ispravan")) and (.r18 | test("Ista osoba kao u retku 3"))'
chk "the missing group U15 is offered; made from the check, its row becomes new" '(.mg | test("U15")) and .n2 == "20" and .w2 == "2" and .mg2 == false'
chk "apply asks first, then says what was done; the log lists the import" '(.ask | test("Primijeniti uvoz")) and (.note | test("novih članova 20")) and (.log | test("clanovi-primjer.xlsx")) and (.log | test("Petra"))'
[ "$(Q -N -e "SELECT COUNT(*) FROM ClubMembers WHERE ClubID=$C")" = 20 ] && ok "the club has its 20 members" || no "members in the database"

echo "== 2. the same file again: every column remembered, nothing to import"
STEPS="$(srvIn "$(E pres)"),$(spa /club/members/import),$(ws "$(T import-screen)"),$(pick),$(ws "$(T import-columns)" 20000),{\"eval\":\"document.querySelectorAll('$(T import-columns) .badge').length\",\"as\":\"badges\"},$(c import-check),$(ws "$(T import-dry)" 20000)"
STEPS="$STEPS,$(tx import-new n),$(tx import-changed ch),$(tx import-duplicate d),$(tx import-dry body),{\"eval\":\"document.querySelector('$(T import-apply)').disabled\",\"as\":\"off\"},$(tx import-log log)"
page "the second import: 0 new, 0 changed, 22 duplicates, apply is off" "[$STEPS]" '.n == "0" and .ch == "0" and .d == "22" and .off == true and (.body | test("nema se što uvesti"))'
B1="$BODY"
chk "all twelve columns carry the remembered mapping" '.badges >= 12'
[ "$(Q -N -e "SELECT COUNT(*) FROM ClubMembers WHERE ClubID=$C")" = 20 ] && ok "still 20 members" || no "members after the second import"

echo
echo "== $PASSES passed, $FAILS failed (screenshots: $SHOTS)"
[ "$FAILS" = 0 ]
