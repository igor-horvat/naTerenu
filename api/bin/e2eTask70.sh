#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 70 (docs/PLAN.md §4.18; tasks/done/70-*): COURTS AND THE BOOKING CALENDAR on the demo's
# TK Primjer (mysql/defaultData/demoCourts.sql: Teren 1-3, Zima / Ljeto, U10's series on Teren 2 on weekdays 16-18, Mia's
# booking tomorrow 17-18 on Teren 1, Boris's the day after tomorrow 19-20):
#   * an ADULT MEMBER (Boris, igrac.tk@, his own record) books Teren 1 TOMORROW 18-19;
#   * THE SAME HOUR is refused to the next person (Mia's mother, mama.servic@, for Mia: 118058), and a longer one over it too;
#   * U10's TRAINING SERIES on Teren 2 takes its hours by itself: the day's sheet shows it (no title for a member) and a booking
#     in it is refused (118059);
#   * THE COACH'S (trener.tk@) NEW EVENT over the bookings is saved and its answer names them (bookingClashes);
#   * NK PRIMJER HAS NO TERENI anywhere: no feature in GET /clubs for its president or a mother, the routes refuse (118036).
#
#   bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/e2eTask70.sh
#
# * ON A THROWAWAY DATABASE ONLY (it books on the demo): it refuses to run without withScratchDb.sh's SCRATCH_SEED (this run's
#   demo logins; the passwords of naTerenu_code are stored nowhere). withScratchDb.sh exports MAIL_SEND=0 PUSH_SEND=0 JOBS=0.
#   Prints PASS / FAIL per check, exits 1 on any.
# ---------------------------------------------------------------------------
source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}
if [ "${ON_SERVER}" = "1" ] || [ "${DEPLOY_ENV}" != "code" ]; then
    echo "ERROR: the end-to-end run is for the local (code) profile only." >&2
    exit 1
fi
if [ -z "${SCRATCH_SEED}" ] || [ ! -f "${SCRATCH_SEED}" ]; then
    echo "ERROR: run it on a throwaway database: bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/e2eTask70.sh" >&2
    exit 1
fi
resolveDbCreds || exit 1
for t in curl jq node; do command -v $t >/dev/null 2>&1 || { echo "ERROR: $t not found" >&2; exit 1; }; done
Q(){ MYSQL_PWD="${PASSWORD}" mysql --default-character-set=utf8mb4 -h "${HOSTNAME}" -u "${USER}" "${DATABASE}" -N -B -e "$1"; }
API=http://localhost:5190/api/v1
RUN=$(date +%s)
FAILS=0; PASSES=0
ok(){ PASSES=$((PASSES+1)); echo "PASS  $1"; }
no(){ FAILS=$((FAILS+1)); echo "FAIL  $1  -- got: ${STATUS} ${BODY:0:700}"; }
req(){ local m=$1 p=$2 t=$3 b=$4; local out
  if [ -n "$b" ]; then out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H 'Content-Type: application/json' ${t:+-H "Authorization: Bearer $t"} --data "$b")
  else out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" ${t:+-H "Authorization: Bearer $t"}); fi
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
expect(){ local want=$2; [ "$want" = 200 ] && [ "$STATUS" = 201 ] && want=201; [ "$want" = 201 ] && [ "$STATUS" = 200 ] && want=200
  if [ "$STATUS" = "$want" ] && { [ -z "$3" ] || [ "$(echo "$BODY" | jq -r "$3" 2>/dev/null)" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
expectCode(){ if [ "$STATUS" = "$2" ] && echo "$BODY" | grep -q "$3"; then ok "$1"; else no "$1 (want $2 $3)"; fi; }
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
devOf(){ printf '%s' "e2e70-$RUN-$1-0000000000000000000000000000" | cut -c1-36; }
pwOf(){ awk -v e="$1" '$1==e {print $2}' "${SCRATCH_SEED}" | head -1; }
login(){ local e="$1@naterenu.test"
  req POST /login "" "{\"Email\":\"$e\",\"Password\":\"$(pwOf "$e")\",\"DeviceId\":\"$(devOf "$1")\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"
  TOKEN=$(j '.Token // empty'); [ -n "${TOKEN}" ] || { echo "ERROR: $e could not sign in (${STATUS})" >&2; exit 1; }; }
# Zagreb's day N days from today; the first weekday (Mon-Fri) from day 1 on
day(){ node -e 'const d=new Date(Date.now()+Number(process.argv[1])*86400000);console.log(d.toLocaleDateString("sv-SE",{timeZone:"Europe/Zagreb"}))' -- "$1"; }
weekday(){ node -e 'for(let n=1;n<8;n++){const s=new Date(Date.now()+n*86400000).toLocaleDateString("sv-SE",{timeZone:"Europe/Zagreb"});const w=new Date(s+"T12:00:00Z").getUTCDay();if(w>=1&&w<=5){console.log(s);break;}}'; }
TODAY=$(day 0); D1=$(day 1); WD=$(weekday)

echo "== run $RUN  (today $TODAY, tomorrow $D1, the next weekday $WD)"
Q "DELETE FROM Log4Procedures" 2>/dev/null
req GET /check ""; expect "GET /check" 200
TK=$(Q "SELECT ClubID FROM Clubs WHERE Slug='tk-primjer'"); NK=$(Q "SELECT ClubID FROM Clubs WHERE Slug='nk-primjer'")
[ -n "$TK" ] && [ -n "$NK" ] || { echo "ERROR: the demo's TK Primjer / NK Primjer are missing" >&2; exit 1; }
login igrac.tk; BORIS=$TOKEN; login mama.servic; SERVIC=$TOKEN; login trener.tk; COACH=$TOKEN; login predsjednik.tk; PRESTK=$TOKEN
login predsjednik; PRESNK=$TOKEN; login mama.horvat; HORVAT=$TOKEN

echo "== 1. TK Primjer: the demo's courts and the day's sheet"
req GET /clubs "${BORIS}"; expect "Boris's clubs carry TK Primjer's booking switched on (the app's Rezerviraj teren)" 200 "[.features[] | select(.ClubID == ${TK} and .Feature == \"booking\")][0].IsOn == 1"
req GET "/clubs/${TK}/courts/day?Date=${D1}" "${BORIS}"; expect "tomorrow's sheet: three courts with their hours, Boris may book for himself" 200 '(.courts | length) == 3 and ([.courts[] | select(.OpensAt != null)] | length) == 3 and ([.mine[] | select(.Level == "own")] | length) == 1'
C1=$(j '[.courts[] | select(.Name == "Teren 1")][0].PlaceID'); C2=$(j '[.courts[] | select(.Name == "Teren 2")][0].PlaceID'); BM=$(j '[.mine[] | select(.Level == "own")][0].MemberID')
expect "Mia's booking tomorrow 17-18 is on Teren 1, shown as taken with no name to another member" 200 "([.busy[] | select(.PlaceID == ${C1} and .Kind == \"booking\" and .StartLocal == \"${D1} 17:00\")][0].Title == \"\") and (tostring | test(\"Mia|Servi\") | not)"
check "nothing on Teren 1 tomorrow 18-19 yet" "$(j "[.busy[] | select(.PlaceID == ${C1} and .StartLocal < \"${D1} 19:00\" and .EndLocal > \"${D1} 18:00\")] | length")" "0"

echo "== 2. An adult member books Teren 1 tomorrow 18-19; the same hour is refused to the next person"
req POST "/clubs/${TK}/bookings" "${BORIS}" "{\"PlaceID\":${C1},\"StartLocal\":\"${D1} 18:00\",\"EndLocal\":\"${D1} 19:00\",\"ForMemberID\":${BM},\"Players\":[{\"Name\":\"Ana Gost\"}]}"
expect "Boris books Teren 1 tomorrow 18-19 (his own record, a guest by name)" 201 '.BookingID > 0'; BK=$(j .BookingID)
req GET "/bookings/${BK}" "${BORIS}"; expect "his booking's page: booked, by a member, the guest's name" 200 ".booking.Status == \"booked\" and .booking.Source == \"member\" and .booking.StartLocal == \"${D1} 18:00\" and ([.players[].Name] | index(\"Ana Gost\") != null)"
req GET "/clubs/${TK}/courts/day?Date=${D1}" "${SERVIC}"; MIA=$(j '[.mine[] | select(.Level == "full")][0].MemberID')
[ -n "$MIA" ] && [ "$MIA" != "null" ] && ok "Mia's mother may book for Mia (a guardian)" || no "Mia's mother's members"
req POST "/clubs/${TK}/bookings" "${SERVIC}" "{\"PlaceID\":${C1},\"StartLocal\":\"${D1} 18:00\",\"EndLocal\":\"${D1} 19:00\",\"ForMemberID\":${MIA}}"; expectCode "the same hour is refused to Mia's mother (118058)" 406 118058
req POST "/clubs/${TK}/bookings" "${SERVIC}" "{\"PlaceID\":${C1},\"StartLocal\":\"${D1} 18:00\",\"EndLocal\":\"${D1} 20:00\",\"ForMemberID\":${MIA}}"; expectCode "... and so is a longer one over it (18-20)" 406 118058
req POST "/clubs/${TK}/bookings" "${SERVIC}" "{\"PlaceID\":${C1},\"StartLocal\":\"${D1} 18:30\",\"EndLocal\":\"${D1} 19:30\",\"ForMemberID\":${MIA}}"; expectCode "a start off the club's 60-minute grid is refused (118053)" 406 118053
check "one booking holds Teren 1 tomorrow at 18:00" "$(Q "SELECT COUNT(*) FROM Bookings WHERE PlaceID=${C1} AND Status='booked' AND StartLocal < '${D1} 19:00' AND EndLocal > '${D1} 18:00'")" "1"

echo "== 3. U10's training series on Teren 2 takes its hours (the next weekday, ${WD})"
req GET "/clubs/${TK}/courts/day?Date=${WD}" "${SERVIC}"; expect "the sheet shows the training on Teren 2 16:00-18:00, with no title for a member" 200 "[.busy[] | select(.PlaceID == ${C2} and .Kind == \"event\" and .StartLocal == \"${WD} 16:00\" and .EndLocal == \"${WD} 18:00\")][0].Title == \"\""
req GET "/clubs/${TK}/courts/day?Date=${WD}" "${COACH}"; expect "the coach sees it named" 200 "[.busy[] | select(.PlaceID == ${C2} and .Kind == \"event\" and .StartLocal == \"${WD} 16:00\")][0].Title | length > 0"
req POST "/clubs/${TK}/bookings" "${SERVIC}" "{\"PlaceID\":${C2},\"StartLocal\":\"${WD} 17:00\",\"EndLocal\":\"${WD} 18:00\",\"ForMemberID\":${MIA}}"; expectCode "a booking inside the series is refused (118059)" 406 118059

echo "== 4. The coach's new event over the bookings shows them in the clash warning"
req GET "/clubs/${TK}/groups" "${COACH}"; G=$(j '.groups[0].GroupID')
req POST "/clubs/${TK}/events" "${COACH}" "{\"Kind\":\"training\",\"Title\":\"Dodatni trening\",\"GroupIDs\":[${G}],\"PlaceID\":${C1},\"StartLocal\":\"${D1} 17:00\",\"EndLocal\":\"${D1} 19:00\",\"RsvpOn\":0}"
expect "the coach's training on Teren 1 tomorrow 17-19 is saved; bookingClashes names Mia's and Boris's bookings" 201 "(.EventID > 0) and ([.bookingClashes[].StartLocal] | sort) == [\"${D1} 17:00\",\"${D1} 18:00\"] and ([.bookingClashes[] | select(.BookingID == ${BK})] | length) == 1"
check "the bookings stay until the board cancels them" "$(Q "SELECT Status FROM Bookings WHERE BookingID=${BK}")" "booked"

echo "== 5. NK Primjer has no Tereni anywhere"
req GET /clubs "${PRESNK}"; expect "its president's clubs: no court or booking feature for NK Primjer" 200 "[.features[] | select(.ClubID == ${NK} and (.Feature == \"courts\" or .Feature == \"booking\"))] | length == 0"
req GET "/clubs/${NK}/courts" "${PRESNK}"; expectCode "Tereni refused (118036: no racket sport)" 406 118036
req GET "/clubs/${NK}/bookings?From=${TODAY}&To=${D1}" "${PRESNK}"; expectCode "Rezervacije refused (118036)" 406 118036
req GET /clubs "${HORVAT}"; expect "a mother's clubs: no booking feature for NK Primjer" 200 "[.features[]? | select(.ClubID == ${NK})] | length == 0"
req GET "/clubs/${NK}/courts/day?Date=${D1}" "${HORVAT}"; check "the day's sheet refused to her (406 or 403)" "$( [ "$STATUS" = 406 ] || [ "$STATUS" = 403 ] && echo refused || echo "$STATUS")" "refused"
req GET /bookings/options "${HORVAT}"; expect "Rezerviraj teren offers her no club" 200 '(.clubs | length) == 0'

echo "== 6. Nothing went wrong in a proc"
check "no procedure error was logged (Log4Procedures empty)" "$(Q "SELECT COUNT(*) FROM Log4Procedures")" "0"

echo
echo "== ${PASSES} passed, ${FAILS} failed"
[ "${FAILS}" = "0" ]
