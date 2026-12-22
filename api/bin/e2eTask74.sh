#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 74 (docs/PLAN.md §4.21; tasks/done/74-*): CLUB TOURNAMENTS on the demo's TK Primjer -- the
# president Tea Tenisić (predsjednik.tk@), Boris Lobić (igrac.tk@), the coach (trener.tk@), Mia's mother (mama.servic@) and the four
# adults without an account (demoLadder.sql: Ivan Forić 1st and Marko Bekić 2nd on the ladder "Seniori - singl", Petar Gemić, Nika
# Ritić). THE TASK'S CHECK, through the API:
#   * the feature 'tournaments' is on (built, task 0); the president makes a tournament on the next Saturday and Sunday with "Muški
#     singl" (a knockout, 10,00 EUR); BORIS ENTERS HIMSELF (the fee an event_fee charge on his account), the board enters five more:
#     A SINGLES EVENT WITH 6 ENTRIES; TWO SEEDS FROM THE LADDER (Ivan 1, Marko 2);
#   * no draw while the entries are open (118142); closed, THE DRAW GIVES THE SEEDS THE BYES (8 lines, 2 byes, the seeds in the
#     semi-finals already); Boris is told ('tournament_draw');
#   * THE FIRST ROUND ON TEREN 1 AND TEREN 2 ON SATURDAY AT 9: both courts held (a CourtBlocks row per match), a member's booking
#     then refused (118060); Boris's own booking on Teren 2 offered and cancelled with the board's yes; Boris told ('tournament_match');
#   * CONFIRMED RESULTS FILL THE SEMI-FINALS: Boris enters his (pending), the board confirms; the coach's from the court side is
#     confirmed at once; no redraw any more (118142);
#   * THE DRAW'S PDF OPENS (its text read back: the names and "Polufinale"), the order of play's too; the mother sees the draw.
#
#   bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/e2eTask74.sh
#
# * ON A THROWAWAY DATABASE ONLY (it enters, draws and holds courts on the demo): it refuses to run without withScratchDb.sh's
#   SCRATCH_SEED (this run's demo logins). MAIL_SEND=0 PUSH_SEND=0 JOBS=0 there. Prints PASS / FAIL per check, exits 1 on any.
# ---------------------------------------------------------------------------
source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}
if [ "${ON_SERVER}" = "1" ] || [ "${DEPLOY_ENV}" != "code" ]; then
    echo "ERROR: the end-to-end run is for the local (code) profile only." >&2
    exit 1
fi
if [ -z "${SCRATCH_SEED}" ] || [ ! -f "${SCRATCH_SEED}" ]; then
    echo "ERROR: run it on a throwaway database: bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/e2eTask74.sh" >&2
    exit 1
fi
resolveDbCreds || exit 1
for t in curl jq node; do command -v $t >/dev/null 2>&1 || { echo "ERROR: $t not found" >&2; exit 1; }; done
Q(){ MYSQL_PWD="${PASSWORD}" mysql --default-character-set=utf8mb4 -h "${HOSTNAME}" -u "${USER}" "${DATABASE}" -N -B -e "$1"; }
API=http://localhost:5190/api/v1
RUN=$(date +%s)
WORK=/tmp/nt74-e2e; rm -rf "$WORK"; mkdir -p "$WORK"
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
devOf(){ printf '%s' "e2e74-$RUN-$1-0000000000000000000000000000" | cut -c1-36; }
pwOf(){ awk -v e="$1" '$1==e {print $2}' "${SCRATCH_SEED}" | head -1; }
login(){ local e="$1@naterenu.test"
  req POST /login "" "{\"Email\":\"$e\",\"Password\":\"$(pwOf "$e")\",\"DeviceId\":\"$(devOf "$1")\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"
  TOKEN=$(j '.Token // empty'); [ -n "${TOKEN}" ] || { echo "ERROR: $e could not sign in (${STATUS})" >&2; exit 1; }; }
plus(){ node -e 'const d=new Date(process.argv[1]+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+Number(process.argv[2]));console.log(d.toISOString().slice(0,10))' -- "$1" "$2"; }
TODAY=$(node -e 'console.log(new Date().toLocaleDateString("sv-SE",{timeZone:"Europe/Zagreb"}))')
# the next Saturday at least two days away (the entries close the day before); the demo's own tournament is 9 or more days away
SAT=$(node -e 'const t=new Date(process.argv[1]+"T12:00:00Z");let a=(6-t.getUTCDay()+7)%7;if(a<2)a+=7;t.setUTCDate(t.getUTCDate()+a);console.log(t.toISOString().slice(0,10))' -- "$TODAY")
SUN=$(plus "$SAT" 1); FRI=$(plus "$SAT" -1)

echo "== run $RUN  (today $TODAY, the tournament $SAT - $SUN)"
Q "DELETE FROM Log4Procedures" 2>/dev/null
req GET /check ""; expect "GET /check" 200
TK=$(Q "SELECT ClubID FROM Clubs WHERE Slug='tk-primjer'")
[ -n "$TK" ] || { echo "ERROR: the demo's TK Primjer is missing" >&2; exit 1; }
LADDER=$(Q "SELECT LadderID FROM Ladders WHERE ClubID=${TK} AND Name='Seniori - singl'")
[ -n "$LADDER" ] || { echo "ERROR: the demo's ladder is missing (demoLadder.sql)" >&2; exit 1; }
SECTION=$(Q "SELECT SectionID FROM Sections WHERE ClubID=${TK} AND Sport='Tenis'")
T1=$(Q "SELECT PlaceID FROM Places WHERE ClubID=${TK} AND Name='Teren 1'"); T2=$(Q "SELECT PlaceID FROM Places WHERE ClubID=${TK} AND Name='Teren 2'")
PRESU=$(Q "SELECT UserID FROM Users WHERE Email='predsjednik.tk@naterenu.test'")
BORISU=$(Q "SELECT UserID FROM Users WHERE Email='igrac.tk@naterenu.test'")
mem(){ Q "SELECT MemberID FROM ClubMembers WHERE ClubID=${TK} AND MemberNo=$1"; }
TEAM=$(mem 1); BORISM=$(mem 2); IVANM=$(mem 6); MARKOM=$(mem 7); PETARM=$(mem 8); NIKAM=$(mem 9)
# the club's booking rules: 14 days ahead, 20 open bookings (so Boris's booking on the Saturday is allowed whatever today is)
Q "CALL ClubCourtRulesSave(${PRESU}, ${TK}, 60, 60, 120, 14, 20, 24, 0)" >/dev/null
login predsjednik.tk; PRES=$TOKEN; login igrac.tk; BORIS=$TOKEN; login trener.tk; COACH=$TOKEN; login mama.servic; MAMA=$TOKEN

echo "== 1. A tournament, a singles event"
req GET /clubs "${PRES}"; expect "TK Primjer has Turniri switched on (tournaments: built, task 0)" 200 "[.features[] | select(.ClubID == ${TK} and .Feature == \"tournaments\")][0].IsOn == 1"
req GET "/clubs/${TK}/tournaments" "${PRES}"; expect "srv's Turniri: the board's, with the racket section and the ladder to seed from" 200 "(.my.CanEdit == 1) and ([.sections[] | select(.SectionID == ${SECTION})] | length == 1) and ([.ladders[] | select(.LadderID == ${LADDER})] | length == 1)"
req GET "/clubs/${TK}/tournaments" "${COACH}"; expect "the coach reads them (Klub › Turniri) as a referee, not to edit" 200 '.my.CanEdit == 0 and .my.Referee == 1'
req GET "/clubs/${TK}/tournaments" "${MAMA}"; expectCode "a parent is not the club's staff (117002)" 403 117002
req POST "/clubs/${TK}/tournaments" "${PRES}" "{\"SectionID\":${SECTION},\"Name\":\"Božićni turnir ${RUN}\",\"StartDate\":\"${SAT}\",\"EndDate\":\"${SUN}\",\"MatchMinutes\":90,\"Note\":\"\",\"Status\":\"published\"}"
expect "the president makes a tournament on ${SAT} - ${SUN}, published" 200 ".TournamentID > 0 and .Created == 1"
TOUR=$(j .TournamentID)
req POST "/tournaments/${TOUR}/events" "${PRES}" "{\"Name\":\"Muški singl\",\"Kind\":\"singles\",\"JoinScope\":\"all\",\"MaxEntries\":16,\"EntryDeadline\":\"${FRI}\",\"FeeCents\":1000,\"Format\":\"knockout\"}"
expect "its event Muški singl: a knockout, up to 16, entries until ${FRI}, kotizacija 10,00 EUR" 200 ".TournamentEventID > 0"
EV=$(j .TournamentEventID)

echo "== 2. Six entries"
req GET /tournaments/mine "${BORIS}"; expect "Boris's ☰ › Turniri lists it" 200 "[.tournaments[] | select(.TournamentID == ${TOUR})] | length == 1"
req GET "/tournament-events/${EV}" "${BORIS}"; expect "the event's page offers Prijavi se (himself among whom he may enter)" 200 "(.my.CanEnter == 1) and ([.eligible[] | select(.MemberID == ${BORISM})] | length == 1)"
req POST "/tournament-events/${EV}/entries" "${BORIS}" "{\"MemberID\":${BORISM}}"; expect "Boris enters himself: entered, the fee on his account" 200 '.Status == "entered" and .ChargeID > 0'
CHARGE=$(j .ChargeID)
check "the charge: 10,00 EUR, income type event_fee, Kotizacija: <turnir> – Muški singl" "$(Q "SELECT CONCAT(AmountCents,'|',IncomeType,'|',Status,'|',PlanName) FROM Charges WHERE ChargeID=${CHARGE:-0}")" "1000|event_fee|open|Kotizacija: Božićni turnir ${RUN} – Muški singl"
req POST "/tournament-events/${EV}/entries" "${BORIS}" "{\"MemberID\":${BORISM}}"; expectCode "not twice (118136)" 406 118136
req POST "/tournament-events/${EV}/entries" "${BORIS}" "{\"MemberID\":${IVANM}}"; expectCode "not somebody else (118134)" 403 118134
for m in $TEAM $IVANM $MARKOM $PETARM $NIKAM; do
  req POST "/tournament-events/${EV}/entries" "${PRES}" "{\"MemberID\":${m}}"; [ "$STATUS" = 200 ] || [ "$STATUS" = 201 ] || no "the board enters member #${m}"
done
check "A SINGLES EVENT WITH 6 ENTRIES (the board entered Tea, Ivan, Marko, Petar, Nika)" "$(Q "SELECT COUNT(*) FROM TournamentEntries WHERE TournamentEventID=${EV} AND Status='entered'")" "6"
req PUT "/tournament-events/${EV}/seeds" "${PRES}" "{\"LadderID\":${LADDER},\"Count\":2}"; expect "TWO SEEDS from the ladder Seniori - singl" 200 '(.seeds | length) == 2'
check "the seeds: Ivan Forić 1, Marko Bekić 2 (the ladder's order)" "$(Q "SELECT GROUP_CONCAT(CONCAT(Seed,':',Name) ORDER BY Seed) FROM TournamentEntries WHERE TournamentEventID=${EV} AND Seed IS NOT NULL")" "1:Ivan Forić,2:Marko Bekić"

echo "== 3. The draw"
req POST "/tournament-events/${EV}/draw" "${PRES}"; expectCode "no draw while the entries are open (118142)" 406 118142
req POST "/tournament-events/${EV}/status" "${PRES}" '{"Status":"closed"}'; expect "the president closes the entries" 200 '.Status == "closed"'
req POST "/tournament-events/${EV}/draw" "${PRES}"; expect "THE DRAW: 8 lines, 7 matches, version 1" 200 '.Version == 1 and .Matches == 7'
SEED=$(Q "SELECT RandomSeed FROM TournamentDraws WHERE TournamentEventID=${EV} AND Status='current'")
check "the draw keeps its random part (seed ${SEED})" "$(Q "SELECT COUNT(*) FROM TournamentDraws WHERE TournamentEventID=${EV} AND RandomSeed IS NOT NULL AND JSON_LENGTH(Entries) = 6")" "1"
req GET "/tournament-events/${EV}" "${BORIS}"
expect "THE SEEDS HAVE THE BYES: two byes in the first round, to Ivan and Marko" 200 '([.matches[] | select(.Round == 1 and .Status == "bye")] | length) == 2 and ([.matches[] | select(.Round == 1 and .Status == "bye") | (if .Entry1ID then .Name1 else .Name2 end)] | sort == ["Ivan Forić", "Marko Bekić"])'
expect "the semi-finals hold the seeds already, waiting for the first round's winners" 200 '[.matches[] | select(.Round == 2 and .Status == "waiting")] | length == 2'
expect "the rounds: 3 (Četvrtfinale, Polufinale, Finale)" 200 '.rounds == 3'
check "Boris is told the draw is out (tournament_draw)" "$(Q "SELECT COUNT(*) FROM Notifications WHERE Type='tournament_draw' AND RefID=${EV} AND UserID=${BORISU}")" "1"
req POST "/tournament-events/${EV}/draw" "${PRES}"; expect "drawn again before the first result: version 2 (the first kept as replaced)" 200 '.Version == 2'
check "the replaced draw is kept" "$(Q "SELECT COUNT(*) FROM TournamentDraws WHERE TournamentEventID=${EV} AND Status='replaced'")" "1"

echo "== 4. The first round on Teren 1 and Teren 2, Saturday at 9"
req GET "/tournament-events/${EV}" "${PRES}"
M1=$(j '[.matches[] | select(.Round == 1 and .Status == "ready")][0].MatchID'); M2=$(j '[.matches[] | select(.Round == 1 and .Status == "ready")][1].MatchID')
[ -n "$M1" ] && [ "$M1" != null ] && [ -n "$M2" ] && [ "$M2" != null ] && ok "two first-round matches to play (#${M1}, #${M2})" || no "two first-round matches"
req PUT "/tournament-matches/${M1}/schedule" "${COACH}" "{\"PlaceID\":${T1},\"StartLocal\":\"${SAT} 09:00\"}"; expectCode "the coach does not set the order of play (117002)" 403 117002
req PUT "/tournament-matches/${M1}/schedule" "${PRES}" "{\"PlaceID\":${T1},\"StartLocal\":\"${SAT} 09:00\"}"; expect "match #${M1} on Teren 1, ${SAT} 09:00" 200 ".Scheduled == 1 and .PlaceID == ${T1} and .BlockID > 0"
# Boris has booked Teren 2 at 9 that Saturday: offered, then cancelled with the board's yes
req POST "/clubs/${TK}/bookings" "${BORIS}" "{\"PlaceID\":${T2},\"StartLocal\":\"${SAT} 09:00\",\"EndLocal\":\"${SAT} 10:00\",\"ForMemberID\":${BORISM},\"Players\":[]}"
expect "Boris had booked Teren 2 on ${SAT} 09:00" 201 '.BookingID > 0'
BOOKING=$(j .BookingID)
req PUT "/tournament-matches/${M2}/schedule" "${PRES}" "{\"PlaceID\":${T2},\"StartLocal\":\"${SAT} 09:00\"}"; expect "Teren 2 at 9: not set, his booking offered for cancelling" 200 ".Scheduled == 0 and ([.bookingClashes[].BookingID] == [${BOOKING:-0}])"
req PUT "/tournament-matches/${M2}/schedule" "${PRES}" "{\"PlaceID\":${T2},\"StartLocal\":\"${SAT} 09:00\",\"CancelBookings\":1}"; expect "the board says yes: the booking cancelled, match #${M2} on Teren 2 at 9" 200 ".Scheduled == 1 and .PlaceID == ${T2} and .cancelled == [${BOOKING:-0}]"
check "Boris's booking is cancelled with the board's reason" "$(Q "SELECT CONCAT(Status,'|',CancelReason) FROM Bookings WHERE BookingID=${BOOKING:-0}")" "cancelled|Teren je potreban za meč turnira kluba."
check "BOTH COURTS ARE HELD: a block per match, 09:00-10:30 (the tournament's 90 minutes)" \
  "$(Q "SELECT GROUP_CONCAT(CONCAT(p.Name,' ',DATE_FORMAT(b.StartLocal,'%H:%i'),'-',DATE_FORMAT(b.EndLocal,'%H:%i')) ORDER BY p.Name) FROM CourtBlocks b JOIN Places p ON p.PlaceID=b.PlaceID WHERE b.TournamentMatchID IN (${M1},${M2})")" \
  "Teren 1 09:00-10:30,Teren 2 09:00-10:30"
req POST "/clubs/${TK}/bookings" "${BORIS}" "{\"PlaceID\":${T1},\"StartLocal\":\"${SAT} 10:00\",\"EndLocal\":\"${SAT} 11:00\",\"ForMemberID\":${BORISM},\"Players\":[]}"; expectCode "a member's booking over the match is refused (118060)" 406 118060
check "Boris is told when his match is (tournament_match)" "$(Q "SELECT COUNT(*) FROM Notifications WHERE Type='tournament_match' AND RefID IN (${M1},${M2}) AND UserID=${BORISU}")" "1"
req GET "/tournaments/${TOUR}" "${BORIS}"; expect "the order of play: Teren 1 and Teren 2 at 09:00" 200 "[.schedule[] | select(.StartLocal == \"${SAT} 09:00\") | .Court] | sort == [\"Teren 1\", \"Teren 2\"]"
req GET /tournaments/mine "${BORIS}"; expect "Boris's next match is on his list" 200 "[.matches[] | select(.StartLocal == \"${SAT} 09:00\")] | length == 1"

echo "== 5. Results fill the semi-finals"
req GET "/tournament-events/${EV}" "${BORIS}"
BM=$(j '[.matches[] | select(.Round == 1 and .Status == "ready" and .MySides > 0)][0].MatchID'); SIDE=$(j "[.matches[] | select(.MatchID == ${BM:-0})][0].MySides")
OM=$M1; [ "$BM" = "$M1" ] && OM=$M2
[ "$SIDE" = 1 ] && SETS='[[6,4],[6,3]]' || SETS='[[4,6],[3,6]]'
req POST "/tournament-matches/${BM}/result" "${BORIS}" '{"Kind":"sets","Sets":[[6,4],[6,6]]}'; expectCode "6:6 is not a set (118119)" 406 118119
req POST "/tournament-matches/${BM}/result" "${BORIS}" "{\"Kind\":\"sets\",\"Sets\":${SETS}}"; expect "Boris enters his 6:4 6:3: waiting for the other side (48 hours)" 200 ".Status == \"pending\" and .WinnerSide == ${SIDE:-0}"
req POST "/tournament-matches/${BM}/confirm" "${BORIS}"; expectCode "not the side that entered it (118120)" 406 118120
req POST "/tournament-entries/$(Q "SELECT EntryID FROM TournamentEntries WHERE TournamentEventID=${EV} AND MemberID=${BORISM}")/withdraw" "${BORIS}" '{"Reason":""}'; expectCode "no withdrawal after the draw (118140)" 406 118140
req POST "/tournament-matches/${BM}/confirm" "${PRES}"; expect "the president confirms it" 200 '.Status == "confirmed"'
req POST "/tournament-matches/${OM}/result" "${COACH}" '{"Kind":"sets","Sets":[[7,5],[6,7],[10,8]]}'; expect "the coach from the court side: 7:5 6:7 10:8, confirmed at once" 200 '.Status == "confirmed" and .WinnerSide == 1'
req GET "/tournament-events/${EV}" "${MAMA}"
expect "THE SEMI-FINALS ARE FULL: four names, both ready (the mother sees the draw too)" 200 '[.matches[] | select(.Round == 2 and .Status == "ready" and .Name1 != "" and .Name2 != "")] | length == 2'
expect "Boris is in a semi-final against a seed" 200 '[.matches[] | select(.Round == 2) | .Name1, .Name2] | (index("Boris Lobić") != null and index("Ivan Forić") != null and index("Marko Bekić") != null)'
req POST "/tournament-events/${EV}/draw" "${PRES}"; expectCode "no redraw after the first result (118142)" 406 118142

echo "== 6. The PDFs"
code=$(curl -s -o "$WORK/draw.pdf" -w '%{http_code}' "$API/tournament-events/${EV}/draw/pdf" -H "Authorization: Bearer ${BORIS}")
TXT=$(node bin/pdfText.js "$WORK/draw.pdf" 2>/dev/null | tr '\n' ' ')
[ "$code" = 200 ] && [ "$(head -c 5 "$WORK/draw.pdf")" = "%PDF-" ] && ok "THE DRAW'S PDF OPENS (Boris, a member)" || { STATUS=$code; BODY=""; no "the draw's PDF"; }
echo "$TXT" | grep -q "Ivan Forić" && echo "$TXT" | grep -q "Boris Lobić" && echo "$TXT" | grep -q "Polufinale" && ok "its text: the names and Polufinale" || { STATUS=""; BODY="${TXT:0:300}"; no "the draw's PDF text"; }
code=$(curl -s -o "$WORK/order.pdf" -w '%{http_code}' "$API/tournaments/${TOUR}/order-of-play/pdf?Day=${SAT}" -H "Authorization: Bearer ${PRES}")
TXT=$(node bin/pdfText.js "$WORK/order.pdf" 2>/dev/null | tr '\n' ' ')
[ "$code" = 200 ] && echo "$TXT" | grep -q "Teren 1" && echo "$TXT" | grep -q "Teren 2" && ok "the order of play's PDF for ${SAT}: Teren 1, Teren 2" || { STATUS=$code; BODY="${TXT:0:300}"; no "the order of play's PDF"; }
code=$(curl -s -o /dev/null -w '%{http_code}' "$API/tournament-events/${EV}/draw/pdf" -H "Authorization: Bearer $(login dino.maric; echo "$TOKEN")")
check "not for somebody outside the club (403)" "$code" "403"

check "no procedure error was logged (Log4Procedures empty)" "$(Q "SELECT COUNT(*) FROM Log4Procedures")" "0"
echo
echo "== ${PASSES} passed, ${FAILS} failed"
[ "${FAILS}" = 0 ] || exit 1
