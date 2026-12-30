#!/bin/bash
# ---------------------------------------------------------------------------
# The task 25 UI RUN (docs/PLAN.md §2.3, §2.5, §4.16): HOME, THE CHILD'S PAGE, DANAS, OBVEZE AND PREGLED in headless Chrome, on a
# THROW-AWAY active club (Luka in U11 with his mother and his grandmother as pratnja; his weekly training; an opening debt; his
# mother's own exam 350 days ago = running out; Ivo's exam 400 days ago = expired; a coach with no criminal-record check):
#   * THE APP'S WEB BUILD, the mother: Početna = Luka's training (with the RSVP buttons), the open fee, the warning; Luka picked ->
#     "Stranica djeteta" -> the child's page (schedule, attendance, fee, medical, consents);
#   * the grandmother: Početna = the training only (no fee, no warning); the child's page says what a helper sees;
#   * the president in "Klub" mode: Danas' Obveze kluba tile (task 50; the cards until then) -> ☰ › Obveze (the expired certificate, the criminal-record line);
#   * THE CONSOLE: the secretary's Pregled (no criminal-record kind) and Uprava › Obveze (none either); the treasurer's own menu item
#     Obveze (the money's kinds); the president dismisses a members'-data line with a note through the confirmation.
#
#   PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh --app --klub -- bash bin/e2eTask25ui.sh   # the code builds on 4976 (klub) / 4975
#
# The CODE PROFILE ONLY. Accounts e2e25u-<run>-*@example.com, the club "E25U <run>". PNGs in /tmp/nt25/shots.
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
Q(){ MYSQL_PWD="${PASSWORD}" mysql --default-character-set=utf8mb4 -h "${HOSTNAME}" -u "${USER}" "${DATABASE}" "$@"; }
API=http://localhost:5190/api/v1
PAGE="${HOMEDIR}../app/bin/webPage.mjs"
RUN=$(date +%s)
FAILS=0; PASSES=0
ok(){ PASSES=$((PASSES+1)); echo "PASS  $1"; }
no(){ FAILS=$((FAILS+1)); echo "FAIL  $1  -- got: ${STATUS} $(echo "$BODY" | jq -c 'del(.body)' 2>/dev/null || echo "${BODY:0:700}")"; }
req(){ local m=$1 p=$2 t=$3 b=$4; local out
  if [ -n "$b" ]; then out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H 'Content-Type: application/json' ${t:+-H "Authorization: Bearer $t"} --data "$b")
  else out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" ${t:+-H "Authorization: Bearer $t"}); fi
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"dev-$RUN-$3\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"${4:-E2E}\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
account(){ signup "$(E $1)" "$PW" "$2" "$3"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1"; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
day(){ node -e 'const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+Number(process.argv[1]));console.log(d.toISOString().slice(0,10))' -- "$1"; }
uidOf(){ Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
PW='Proba2026x'
E(){ echo "e2e25u-$RUN-$1@example.com"; }
APP="${APP:-http://localhost:4975}"
KLUB="${KLUB:-http://localhost:4976}"   # the clubs' console (task 75: klub, the board's screens; admin on 4973 is ours)
SHOTS=/tmp/nt25/shots; mkdir -p "$SHOTS"
YEAR=$(date +%Y)

page(){ STATUS=web; BODY=$(node "$PAGE" "$2" 2>&1)
  local errs='([.errors[] | select(test("\\[ApiClient\\] HTTP 40[1346]|Failed to load resource") | not)] | length == 0)'
  if [ "$(echo "$BODY" | jq -r "(.ok == true) and $errs and ($3)" 2>/dev/null)" = "true" ]; then ok "$1"; else no "$1"; fi; }
T(){ echo "[data-testid=$1]"; }
w(){ echo "{\"wait\":\"$(T $1)\",\"timeout\":${2:-15000}}"; }
c(){ echo "{\"click\":\"$(T $1)\"}"; }
f(){ echo "{\"fill\":\"$(T $1)\",\"value\":\"$2\"}"; }
tx(){ echo "{\"text\":\"$(T $1)\",\"as\":\"$2\"}"; }
has(){ echo "{\"eval\":\"!!document.querySelector('$(T $1)')\",\"as\":\"$2\"}"; }
pause(){ echo "{\"eval\":\"new Promise(r => setTimeout(r, ${1:-600}))\",\"as\":\"_\"}"; }
go(){ echo "{\"goto\":\"$1\"}"; }
shot(){ echo "{\"shot\":\"$SHOTS/$1.png\",\"width\":${2:-390},\"height\":${3:-844}}"; }
ws(){ echo "{\"wait\":\"$1\",\"timeout\":${2:-15000}}"; }
cs(){ echo "{\"click\":\"$1\"}"; }
srvIn(){ echo "{\"size\":[1280,900]},$(go "$KLUB/login"),$(ws '#login-email' 30000),{\"fill\":\"#login-email\",\"value\":\"$1\"},{\"fill\":\"#login-password\",\"value\":\"$PW\"},$(cs 'button[type=submit]'),$(ws '.sidebar, [data-testid=club-switcher], nav' 30000),$(pause 600)"; }
appIn(){ echo "$(go "$APP$1"),$(w login-email 60000),$(f login-email "$2"),$(f login-password "$PW"),$(c login-submit)"; }

echo "== run $RUN"
echo "== 0. the club (through the API): U11 with a coach, Luka (his mother; his grandmother as pratnja), Ivo, a training, a debt, the exams"
account adm Admin E2E; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra Predsjednica; PRES=$TOKEN; account taj Tanja Tajnica; TAJ=$TOKEN; account blag Blaž Blagajnik; BLAG=$TOKEN
account trener Toni Trener; TRENER=$TOKEN; account mama Ana Horvatić; MAMA=$TOKEN; account baka Marija Horvatić; BAKA=$TOKEN
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E25U $RUN\",\"ShortName\":\"E25U $RUN\",\"Address\":\"Športska 25\",\"PostalCode\":\"10000\",\"City\":\"Zagreb\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"P\",\"Oib\":\"$(oib)\"}"; A=$(j .ClubID)
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"
req POST "/clubs/$A/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$A/seasons" "$TAJ" "{\"Name\":\"$YEAR\",\"StartDate\":\"$((YEAR-1))-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"
req POST "/clubs/$A/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; G11=$(j .GroupID)
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E trener)\",\"Role\":\"coach\",\"GroupIDs\":[$G11]}"
mem(){ req POST "/clubs/$A/members" "$TAJ" "{\"Name\":\"$1\",\"Surname\":\"$2\",\"BirthDate\":\"$((YEAR-10))-05-05\",\"JoinedDate\":\"$((YEAR-1))-01-10\",\"GroupIDs\":[$G11]}"; j .MemberID; }
LUKA=$(mem Luka Horvatić); IVO=$(mem Ivo Istekao)
Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$A;
      INSERT INTO ClubBankAccounts (ClubID, Iban, BankName, HolderName, IsDefault) VALUES ($A, 'HR1210010051863000160', 'E2E banka', 'NK E25U', 1);"
req POST "/members/$LUKA/invites" "$TAJ" "{\"Email\":\"$(E mama)\",\"Relation\":\"mother\"}"; sleep 2
req GET /members/invites/received "$MAMA"; INV=$(j '.received[0].InviteID')
req POST "/members/invites/$INV/decide" "$MAMA" '{"Accept":1,"Relation":"mother"}'
PL=$(Q -N -e "SELECT PersonID FROM ClubMembers WHERE MemberID=$LUKA")
Q -e "INSERT INTO Guardians (ChildPersonID, AdultUserID, Relation, Level) VALUES ($PL, $(uidOf baka), 'grandmother', 'helper');"
req POST "/clubs/$A/events" "$TRENER" "{\"Kind\":\"training\",\"Title\":\"\",\"GroupIDs\":[$G11],\"PlaceText\":\"Igralište\",\"StartLocal\":\"$(day 1) 17:00\",\"EndLocal\":\"$(day 1) 18:30\",\"RepeatDays\":127,\"RepeatUntil\":\"$(day 30)\",\"RsvpOn\":1,\"RsvpDeadlineHours\":2,\"RsvpReasonNeeded\":0}"; EV=$(j '.event.EventID // .EventID // empty')
req POST "/fees/members/$LUKA/opening" "$BLAG" "{\"Kind\":\"debt\",\"AmountCents\":3500,\"OnDate\":\"$(day -45)\"}"
req POST "/members/$LUKA/medical" "$MAMA" "{\"ExamDate\":\"$(day -350)\",\"GuardianConsent\":1}"; LS=$(j .status.Status)
req POST "/members/$IVO/medical" "$TAJ" "{\"ExamDate\":\"$(day -400)\",\"GuardianConsent\":1}"; IS=$(j .status.Status)
req POST "/clubs/$A/obligations/refresh" "$PRES"; OPENED=$(j .result.Opened)
[ -n "$EV" ] && [ "$PL" -gt 0 ] 2>/dev/null && [ "$LS" = expiring ] && [ "$IS" = expired ] && [ "${OPENED:-0}" -ge 6 ] 2>/dev/null \
  && ok "the club: Luka claimed by his mother, the grandmother as pratnja, the training, the debt, Luka's exam RUNNING OUT, Ivo's EXPIRED, $OPENED obligations" \
  || { STATUS=""; BODY="EV=$EV PL=$PL LS=$LS IS=$IS OPENED=$OPENED"; no "the club's setup"; }

echo "== 1. THE APP, the mother: Početna, Luka's page"
# Task 48: the warnings are Početna's Treba vas tile -- with one warning it is that warning's (home-medical-<m>), with more it
# opens a page of rows that carry those testIDs; so the tile is opened when it holds several.
page "the mother's Početna: Luka's training with the RSVP buttons, the open fee, the warning that his certificate runs out" \
  "[$(appIn / "$(E mama)"),$(w home-people 40000),$(w home-events 30000),$(w home-fees-$LUKA 20000),$(tx home-events ev),$(tx home-fees-$LUKA fee),$(has "event-$EV-$(day 1)-$LUKA-rsvp-yes" rsvp),$(shot app-home-mother 390 1400),{\"wait\":\"[data-testid=home-warnings], [data-testid=home-medical-$LUKA]\",\"timeout\":20000},{\"eval\":\"(document.querySelector('[data-testid=home-warnings]')?.click(), true)\",\"as\":\"_\"},$(w home-medical-$LUKA 20000),$(tx home-medical-$LUKA med)]" \
  '(.ev | test("Trening")) and (.fee | test("35,00")) and (.med | test("istječe|ističe"; "i")) and (.rsvp == true)'
page "Luka picked -> 'Stranica djeteta' -> the child's page: schedule, attendance, the fee and the card, the medical date, the consents" \
  "[$(appIn / "$(E mama)"),$(w person-chip-$PL 40000),$(c person-chip-$PL),$(w home-child-page 10000),$(c home-child-page),$(w child-page 20000),$(w child-overview-$LUKA-open 30000),$(c child-overview-$LUKA-open),$(w child-overview-$LUKA 30000),$(tx child-overview-$LUKA ov),$(has child-overview-$LUKA-fees fees),$(has child-overview-$LUKA-medical med),$(has child-overview-$LUKA-consents cons),$(has child-overview-helper helper),$(shot app-child-page 390 1600)]" \
  '(.ov | test("Trening")) and (.ov | test("Dolasci")) and (.ov | test("35,00")) and (.fees == true) and (.med == true) and (.cons == true) and (.helper == false)'

echo "== 2. THE APP, the grandmother (pratnja)"
page "the grandmother's Početna: the training only -- no fee, no warning" \
  "[$(appIn / "$(E baka)"),$(w home-people 40000),$(w home-events 30000),$(pause 1500),$(has home-fees fees),$(has home-medical med),$(has home-polls polls),$(tx home-events ev)]" \
  '(.ev | test("Trening")) and (.fees == false) and (.med == false) and (.polls == false)'
page "her page of Luka: the schedule and the attendance, and what a helper sees -- no fee, medical or consents" \
  "[$(appIn /djeca/$PL "$(E baka)"),$(w child-page 40000),$(w child-overview-$LUKA-open 30000),$(c child-overview-$LUKA-open),$(w child-overview-$LUKA 30000),$(w child-overview-helper 10000),$(has child-overview-$LUKA-fees fees),$(has child-overview-$LUKA-medical med),$(has child-overview-$LUKA-consents cons),$(tx child-overview-$LUKA ov)]" \
  '(.ov | test("Trening")) and (.fees == false) and (.med == false) and (.cons == false)'

echo "== 3. THE APP, the president in 'Klub' mode: Danas' Obveze kluba tile (task 50) -> Obveze"
page "Danas: the board's tiles (Dužnici, Obveze kluba; a sixth a row under Više) -> ☰ › Obveze: the expired certificate, the criminal-record line" \
  "[$(appIn /klub "$(E pres)"),$(w tab-today 40000),$(w klub-today-obligations-open 30000),$(tx tab-today cards),$(c klub-today-obligations-open),$(w klub-obligations-screen 20000),$(w klub-obligations-kind-medical_expired 20000),$(tx klub-obligations-kind-medical_expired exp),$(has klub-obligations-kind-background_check bg),$(tx klub-obligations-counts counts),$(shot app-klub-obligations 390 1600)]" \
  '(.cards | test("Obveze kluba")) and (.cards | test("Dužni")) and (.exp | test("Ivo Istekao")) and (.bg == true) and (.counts | test("Otvoreno"))'

echo "== 4. THE CONSOLE"
page "the secretary's Pregled: today, what waits, the obligations' counts -- no criminal-record kind" \
  "[$(srvIn "$(E taj)"),$(go "$KLUB/club/overview"),$(w overview-screen 30000),$(w overview-obligations 20000),$(tx overview-obligations ob),$(has overview-obligation-background_check bg),$(has overview-waiting wait),$(tx overview-debtors deb),$(shot srv-overview 1280 1100)]" \
  '(.ob | test("Liječnička svjedodžba je istekla")) and (.bg == false) and (.wait == true)'
page "her Uprava › Obveze: the expired certificate; no criminal-record line" \
  "[$(srvIn "$(E taj)"),$(go "$KLUB/club/board/obligations"),$(w obligations-screen 30000),$(w obligations-kind-medical_expired 20000),$(has uprava-nav-obligations nav),$(has obligations-kind-background_check bg),$(tx obligations-kind-medical_expired exp)]" \
  '(.nav == true) and (.bg == false) and (.exp | test("Ivo Istekao"))'
page "the treasurer: Obveze as her own menu item (no Uprava) -- the statement, the annual report" \
  "[$(srvIn "$(E blag)"),$(ws 'a[href=\"/club/board/obligations\"]' 20000),$(cs 'a[href=\"/club/board/obligations\"]'),$(w obligations-screen 30000),$(w obligations-kind-statement_old 20000),$(has uprava-nav nav),$(has obligations-kind-medical_expired med)]" \
  '(.nav == false) and (.med == false)'
DATA=$(Q -N -e "SELECT ObligationID FROM Obligations WHERE ClubID=$A AND Kind='member_data' AND Status='open' ORDER BY ObligationID LIMIT 1")
page "the president dismisses a members'-data line with a note (the confirmation asks why)" \
  "[$(srvIn "$(E pres)"),$(go "$KLUB/club/board/obligations"),$(w obligations-screen 30000),$(w obligation-dismiss-$DATA 20000),$(c obligation-dismiss-$DATA),$(w obligation-note-$DATA 10000),$(f obligation-note-$DATA 'OIB je na papirnatoj pristupnici.'),$(c obligation-dismiss-$DATA-ok),$(pause 1500),$(has obligation-$DATA still),$(shot srv-obligations 1280 1400)]" \
  '(.still == false)'
check "dismissed with her note" "$(Q -N -e "SELECT CONCAT(Status, '|', Note) FROM Obligations WHERE ObligationID=${DATA:-0}")" "dismissed|OIB je na papirnatoj pristupnici."

echo ""
echo "== e2e task 25 (ui): $PASSES passed, $FAILS failed (run $RUN; shots in $SHOTS)"
[ "$FAILS" -eq 0 ] || exit 1
