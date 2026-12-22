#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 72 (docs/PLAN.md §4.19; tasks/done/72-*): PRIVATE LESSONS WITH A COACH on the demo's TK Primjer
# (task 70's courts; demoLessons.sql: Toni Reketić gives lessons, his "Privatni sat 60 min" with a pack of 5 for 110 EUR, billed
# after the lesson; Toni has NO criminal-record check in the demo):
#   * the PRESIDENT (predsjednik.tk@) marks Toni "Daje privatne sate"; Toni may not mark himself (117002);
#   * TONI (trener.tk@) opens TUESDAYS 17-18 ON TEREN 3 for four weeks; Teren 3 is then not free for anyone else (a booking for Boris:
#     118083; the day sheet shows the hour taken, the board sees Toni's name);
#   * THE MOTHER (mama.servic@) asks for Toni's free times for Mia (born 2017): refused with the neutral 118094 while Toni has no
#     check (his own page says "missing"); the president records his clear check (with the step-up); now she books Tuesday 17:00 for
#     Mia BUYING THE PACK OF 5 -- one charge "Paket 5 × Privatni sat 60 min" (training, 110 EUR), 4 lessons left; Toni is alerted;
#   * the lesson is in the mother's Raspored; Toni marks it ODRŽAN once it started (moved back by SQL: the throwaway database only)
#     -- refused before it starts (118099) --; the pack still shows 4; the coach hours count it, and the CSV names Toni.
#
#   bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/e2eTask72.sh
#
# * ON A THROWAWAY DATABASE ONLY (it books, records a check, moves a lesson on the demo): it refuses to run without
#   withScratchDb.sh's SCRATCH_SEED (this run's demo logins). MAIL_SEND=0 PUSH_SEND=0 JOBS=0 there.
#   Prints PASS / FAIL per check, exits 1 on any.
# ---------------------------------------------------------------------------
source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}
if [ "${ON_SERVER}" = "1" ] || [ "${DEPLOY_ENV}" != "code" ]; then
    echo "ERROR: the end-to-end run is for the local (code) profile only." >&2
    exit 1
fi
if [ -z "${SCRATCH_SEED}" ] || [ ! -f "${SCRATCH_SEED}" ]; then
    echo "ERROR: run it on a throwaway database: bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/e2eTask72.sh" >&2
    exit 1
fi
resolveDbCreds || exit 1
for t in curl jq node; do command -v $t >/dev/null 2>&1 || { echo "ERROR: $t not found" >&2; exit 1; }; done
Q(){ MYSQL_PWD="${PASSWORD}" mysql --default-character-set=utf8mb4 -h "${HOSTNAME}" -u "${USER}" "${DATABASE}" -N -B -e "$1"; }
API=http://localhost:5190/api/v1
RUN=$(date +%s)
FAILS=0; PASSES=0; PROOF=""
ok(){ PASSES=$((PASSES+1)); echo "PASS  $1"; }
no(){ FAILS=$((FAILS+1)); echo "FAIL  $1  -- got: ${STATUS} ${BODY:0:700}"; }
req(){ local m=$1 p=$2 t=$3 b=$4; local out
  if [ -n "$b" ]; then out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H 'Content-Type: application/json' ${t:+-H "Authorization: Bearer $t"} ${PROOF:+-H "X-Reauth-Proof: $PROOF"} --data "$b")
  else out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" ${t:+-H "Authorization: Bearer $t"} ${PROOF:+-H "X-Reauth-Proof: $PROOF"}); fi
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
expect(){ local want=$2; [ "$want" = 200 ] && [ "$STATUS" = 201 ] && want=201; [ "$want" = 201 ] && [ "$STATUS" = 200 ] && want=200
  if [ "$STATUS" = "$want" ] && { [ -z "$3" ] || [ "$(echo "$BODY" | jq -r "$3" 2>/dev/null)" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
expectCode(){ if [ "$STATUS" = "$2" ] && echo "$BODY" | grep -q "$3"; then ok "$1"; else no "$1 (want $2 $3)"; fi; }
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
devOf(){ printf '%s' "e2e72-$RUN-$1-0000000000000000000000000000" | cut -c1-36; }
pwOf(){ awk -v e="$1" '$1==e {print $2}' "${SCRATCH_SEED}" | head -1; }
login(){ local e="$1@naterenu.test"
  req POST /login "" "{\"Email\":\"$e\",\"Password\":\"$(pwOf "$e")\",\"DeviceId\":\"$(devOf "$1")\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"
  TOKEN=$(j '.Token // empty'); [ -n "${TOKEN}" ] || { echo "ERROR: $e could not sign in (${STATUS})" >&2; exit 1; }; }
# Zagreb's day N days from today; the first Tuesday at least 3 days on
day(){ node -e 'const d=new Date(Date.now()+Number(process.argv[1])*86400000);console.log(d.toLocaleDateString("sv-SE",{timeZone:"Europe/Zagreb"}))' -- "$1"; }
plus(){ node -e 'const d=new Date(process.argv[1]+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+Number(process.argv[2]));console.log(d.toISOString().slice(0,10))' -- "$1" "$2"; }
TODAY=$(day 0); TUE=$(day 3); while [ "$(node -e 'console.log(new Date(process.argv[1]+"T12:00:00Z").getUTCDay())' -- "$TUE")" != 2 ]; do TUE=$(plus "$TUE" 1); done
UNTIL=$(plus "$TUE" 21); TO=$(plus "$TUE" 30)

echo "== run $RUN  (today $TODAY, the first Tuesday $TUE, the last $UNTIL)"
Q "DELETE FROM Log4Procedures" 2>/dev/null
req GET /check ""; expect "GET /check" 200
TK=$(Q "SELECT ClubID FROM Clubs WHERE Slug='tk-primjer'")
[ -n "$TK" ] || { echo "ERROR: the demo's TK Primjer is missing" >&2; exit 1; }
T3=$(Q "SELECT PlaceID FROM Places WHERE ClubID=${TK} AND Name='Teren 3'")
TONI=$(Q "SELECT UserID FROM Users WHERE Email='trener.tk@naterenu.test'")
MIA=$(Q "SELECT MemberID FROM ClubMembers WHERE ClubID=${TK} AND MemberNo=3")
BORISM=$(Q "SELECT MemberID FROM ClubMembers WHERE ClubID=${TK} AND MemberNo=2")
login igrac.tk; BORIS=$TOKEN; login mama.servic; MAMA=$TOKEN; login trener.tk; COACH=$TOKEN; login predsjednik.tk; PRES=$TOKEN

echo "== 1. Who gives lessons"
req GET /clubs "${PRES}"; expect "TK Primjer has Privatni sati switched on (lessons: built, task 0)" 200 "[.features[] | select(.ClubID == ${TK} and .Feature == \"lessons\")][0].IsOn == 1"
req PUT "/clubs/${TK}/lesson-coaches" "${COACH}" "{\"CoachUserID\":${TONI},\"Gives\":1}"; expectCode "Toni may not mark himself (117002: the president or the secretary)" 403 117002
req PUT "/clubs/${TK}/lesson-coaches" "${PRES}" "{\"CoachUserID\":${TONI},\"Gives\":1}"; expect "the president marks Toni: Daje privatne sate" 200 '.GivesLessons == 1'
req GET "/clubs/${TK}/lessons/me?From=${TODAY}&To=$(plus "$TODAY" 30)" "${COACH}"
expect "Toni's own page: he gives lessons, but no lesson with a minor yet -- no criminal-record check on file (missing)" 200 '.me.GivesLessons == 1 and .me.MinorsOk == 0 and .me.MinorsWhy == "missing"'
TYPE=$(echo "$BODY" | jq -r '[.types[] | select(.Name == "Privatni sat 60 min")][0].TypeID')
OFFER=$(echo "$BODY" | jq -r "[.offers[] | select(.TypeID == ${TYPE} and .Lessons == 5)][0].OfferID")
[ -n "$TYPE" ] && [ "$TYPE" != null ] && [ -n "$OFFER" ] && [ "$OFFER" != null ] && ok "his type Privatni sat 60 min (25 EUR) with a pack of 5 (110 EUR, 10 weeks)" || no "the demo's type and pack"

echo "== 2. Tuesdays 17-18 on Teren 3: the slot holds the court"
req POST "/clubs/${TK}/lessons/slots" "${COACH}" "{\"CoachUserID\":${TONI},\"PlaceID\":${T3},\"StartLocal\":\"${TUE} 17:00\",\"EndLocal\":\"${TUE} 18:00\",\"RepeatUntil\":\"${UNTIL}\"}"
expect "Otvori termine: Toni opens Tuesdays 17-18 on Teren 3, four weeks" 201 '.Created == 4'
req POST "/clubs/${TK}/lessons/slots" "${COACH}" "{\"CoachUserID\":${TONI},\"PlaceID\":${T3},\"StartLocal\":\"${TUE} 17:30\",\"EndLocal\":\"${TUE} 18:30\"}"
expectCode "a second slot over it is refused (118088: the court is taken)" 406 118088
# (the president books for Boris: a member may book only 7 days ahead, and the Tuesday may be further)
req POST "/clubs/${TK}/bookings" "${PRES}" "{\"PlaceID\":${T3},\"StartLocal\":\"${TUE} 17:00\",\"EndLocal\":\"${TUE} 18:00\",\"ForMemberID\":${BORISM}}"
expectCode "Teren 3 on Tuesday 17-18 is not free -- not even for the board, booking for Boris (118083: a private lesson's time)" 406 118083
req GET "/clubs/${TK}/courts/day?Date=${TUE}" "${BORIS}"; expect "Boris's day sheet: the hour is taken, with no name" 200 "([.busy[] | select(.Kind == \"lesson\" and .PlaceID == ${T3})][0].Title == \"\")"
req GET "/clubs/${TK}/courts/day?Date=${TUE}" "${PRES}"; expect "the president's: Toni's lesson time" 200 "([.busy[] | select(.Kind == \"lesson\" and .PlaceID == ${T3})][0].Title | test(\"Toni\"))"
SLOT=$(Q "SELECT SlotID FROM LessonSlots WHERE ClubID=${TK} AND CoachUserID=${TONI} AND PlaceID=${T3} AND StartLocal='${TUE} 17:00:00' AND Status='open'")

echo "== 3. The mother books for Mia from a pack of 5"
req GET /lessons/options "${MAMA}"; expect "Privatni sati: the mother sees Toni, his type and the pack of 5, and Mia to book for" 200 "([.coaches[] | select(.CoachUserID == ${TONI})] | length == 1) and ([.offers[] | select(.OfferID == ${OFFER})] | length == 1) and ([.members[] | select(.MemberID == ${MIA})][0].Minor == 1)"
req GET "/clubs/${TK}/lessons/free?CoachUserID=${TONI}&TypeID=${TYPE}&ForMemberID=${MIA}&From=${TODAY}&To=${TO}" "${MAMA}"
expectCode "for Mia (a minor) Toni's free times are refused while he has no check -- in neutral words (118094)" 406 118094
echo "$BODY" | grep -qiE "uvjerenj|zabran" && no "the refusal names no reason" || ok "the refusal names no reason"
req POST /user/reauth "${PRES}" "{\"Password\":\"$(pwOf predsjednik.tk@naterenu.test)\"}"; PPROOF=$(j '.ReauthProof // .Proof // empty')
PROOF="${PPROOF}"; req POST "/clubs/${TK}/background/checks" "${PRES}" "{\"UserID\":${TONI},\"ConsentOn\":\"$(day -20)\",\"RequestedOn\":\"$(day -19)\",\"IssuedOn\":\"$(day -10)\",\"Clear\":1}"; PROOF=""
expect "the president records Toni's clear criminal-record check (with the step-up)" 201
req GET "/clubs/${TK}/lessons/me?From=${TODAY}&To=$(plus "$TODAY" 30)" "${COACH}"; expect "Toni's page: lessons with minors are open now" 200 '.me.MinorsOk == 1 and .me.MinorsWhy == ""'
req GET "/clubs/${TK}/lessons/free?CoachUserID=${TONI}&TypeID=${TYPE}&ForMemberID=${MIA}&From=${TODAY}&To=${TO}" "${MAMA}"
expect "Kada?: Tuesday 17:00 on Teren 3 among the free times" 200 "[.slots[] | select(.SlotID == ${SLOT})][0].PlaceName == \"Teren 3\""
req POST /lessons "${MAMA}" "{\"SlotID\":${SLOT},\"TypeID\":${TYPE},\"ForMemberID\":${MIA},\"OfferID\":${OFFER}}"
expect "Rezerviraj: Tuesday 17:00 for Mia, buying the pack of 5 -- 4 left" 201 '.LessonID > 0 and .PackLeft == 4 and .BillCents == 0 and .PackChargeID > 0'
LESSON=$(j .LessonID); PACK=$(j .PackID); PCH=$(j .PackChargeID)
check "the pack's one charge: training, 110,00 EUR, open, with its HR01 reference" "$(Q "SELECT CONCAT(IncomeType,'|',PlanName,'|',AmountCents,'|',Status,'|',Reference IS NOT NULL) FROM Charges WHERE ChargeID=${PCH}")" "training|Paket 5 × Privatni sat 60 min|11000|open|1"
check "Toni is alerted (lesson_booked)" "$(Q "SELECT COUNT(*) FROM Notifications WHERE Type='lesson_booked' AND RefID=${LESSON} AND UserID=${TONI}")" "1"
req POST "/clubs/${TK}/bookings" "${PRES}" "{\"PlaceID\":${T3},\"StartLocal\":\"${TUE} 16:00\",\"EndLocal\":\"${TUE} 18:00\",\"ForMemberID\":${BORISM}}"
expectCode "Teren 3 on Tuesday is still not free for anyone else, two hours over it either (118083)" 406 118083
req GET "/lessons/mine?From=${TODAY}&To=${TO}" "${MAMA}"; expect "the lesson is in the mother's Raspored, from the pack (4 left)" 200 "[.lessons[] | select(.LessonID == ${LESSON})][0].PackLeft == 4"
req GET "/lessons/mine?From=${TODAY}&To=${TO}" "${COACH}"; expect "... and in Toni's, as the coach" 200 "[.lessons[] | select(.LessonID == ${LESSON})][0].Role == \"coach\""

echo "== 4. Održan"
req POST "/lessons/${LESSON}/mark" "${COACH}" "{\"MemberID\":${MIA},\"Outcome\":\"held\"}"; expectCode "Održan is refused before the lesson starts (118099)" 406 118099
# the day comes: the lesson (and its slot) two hours back, by SQL -- the throwaway database only
AT=$(Q "SELECT DATE_FORMAT(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb') - INTERVAL 2 HOUR, '%Y-%m-%d %H:00:00')")
Q "UPDATE Lessons SET StartLocal='${AT}', EndLocal='${AT}' + INTERVAL Minutes MINUTE, StartUtc=CONVERT_TZ('${AT}','Europe/Zagreb','UTC'), EndUtc=CONVERT_TZ('${AT}','Europe/Zagreb','UTC') + INTERVAL Minutes MINUTE WHERE LessonID=${LESSON}"
Q "UPDATE LessonSlots s JOIN Lessons l ON l.SlotID = s.SlotID SET s.StartLocal=l.StartLocal, s.EndLocal=l.EndLocal, s.StartUtc=l.StartUtc, s.EndUtc=l.EndUtc WHERE l.LessonID=${LESSON}"
req GET "/lessons/${LESSON}" "${COACH}"; expect "Toni's lesson page: Mia, from the pack, his to mark" 200 ".my.CanMark == 1 and ([.players[] | select(.MemberID == ${MIA})][0].PackLeft == 4)"
req GET "/lessons/${LESSON}/medical" "${COACH}"; expect "the players' medical icons for the lesson's coach (logged)" 200 '.my.CanSee == 1'
check "... the look is in the sensitive-data log (context lesson)" "$(Q "SELECT COUNT(*) > 0 FROM SensitiveAccessLog WHERE ClubID=${TK} AND Context='lesson' AND ByUserID=${TONI}")" "1"
req POST "/lessons/${LESSON}/mark" "${COACH}" "{\"MemberID\":${MIA},\"Outcome\":\"held\"}"; expect "✓ Održan in one tap: nothing more to pay (the pack paid)" 201 '.Outcome == "held" and .BillCents == 0'
req GET /lessons/options "${MAMA}"; expect "the pack shows 4" 200 "[.packs[] | select(.PackID == ${PACK})][0].Left == 4"
req GET "/lessons/${LESSON}" "${MAMA}"; expect "the mother's lesson page: Održan, 4 left in the pack" 200 "([.players[] | select(.MemberID == ${MIA})][0].Outcome == \"held\") and ([.players[] | select(.MemberID == ${MIA})][0].PackLeft == 4)"
MONTH=$(Q "SELECT DATE_FORMAT(StartLocal, '%Y%m') FROM Lessons WHERE LessonID=${LESSON}")
req GET "/clubs/${TK}/lessons/hours?Month=${MONTH}" "${COACH}"; expect "Sati trenera: Toni's month counts the lesson held" 200 "[.hours[] | select(.CoachUserID == ${TONI})][0].Held >= 1"
CSV=$(curl -s "$API/clubs/${TK}/lessons/hours.csv?Month=${MONTH}" -H "Authorization: Bearer ${PRES}")
echo "$CSV" | grep -q "Toni Reketić;" && ok "the CSV for the board names Toni with his hours" || { STATUS=""; BODY="${CSV:0:300}"; no "the CSV"; }
req GET "/clubs/${TK}/lessons/hours?Month=${MONTH}" "${BORIS}"; expectCode "a member gets no coach hours (117002)" 403 117002

check "no procedure error was logged (Log4Procedures empty)" "$(Q "SELECT COUNT(*) FROM Log4Procedures")" "0"
echo
echo "== ${PASSES} passed, ${FAILS} failed"
[ "${FAILS}" = 0 ] || exit 1
