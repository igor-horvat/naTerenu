#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 73 (docs/PLAN.md §4.20; tasks/done/73-*): THE LADDER AND CHALLENGES on the demo's TK Primjer
# (demoLadder.sql: "Seniori - singl", six players -- 1 Ivan Forić, 2 Marko Bekić, 3 Tea Tenisić (predsjednik.tk@), 4 Petar Gemić,
# 5 Boris Lobić (igrac.tk@), 6 Nika Ritić; the task's rules: 3 places up, 7 days to answer, 14 to play):
#   * the feature 'ladder' is on (built, task 0); Boris sees the ladder of six with his place, 5th, on top; the mother of Mia
#     (mama.servic@) sees it too (a full guardian of a member), the grandmother would not;
#   * BORIS (5th) CHALLENGES TEA (3rd) -- the 2nd is in range too, the 1st not (118113); Tea gets 'ladder_challenged';
#   * TEA ACCEPTS (Prihvaćam) with two times; Boris picks one; REZERVIRAJ TEREN: Boris books a court with Tea as his player (task
#     70's booking, the members' list closed: the opponent all the same) and links it to the challenge;
#   * Boris enters 6:4 6:3; Tea is asked to confirm ('ladder_result') and confirms: BORIS 3rd, TEA 4th, PETAR 5th, every move logged
#     (LadderMoves: who, from where, why); the board's list of moves shows them; NO CONVERSATION WAS MADE.
#
#   bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/e2eTask73.sh
#
# * ON A THROWAWAY DATABASE ONLY (it challenges, books and moves players on the demo): it refuses to run without withScratchDb.sh's
#   SCRATCH_SEED (this run's demo logins). MAIL_SEND=0 PUSH_SEND=0 JOBS=0 there. Prints PASS / FAIL per check, exits 1 on any.
# ---------------------------------------------------------------------------
source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}
if [ "${ON_SERVER}" = "1" ] || [ "${DEPLOY_ENV}" != "code" ]; then
    echo "ERROR: the end-to-end run is for the local (code) profile only." >&2
    exit 1
fi
if [ -z "${SCRATCH_SEED}" ] || [ ! -f "${SCRATCH_SEED}" ]; then
    echo "ERROR: run it on a throwaway database: bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/e2eTask73.sh" >&2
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
devOf(){ printf '%s' "e2e73-$RUN-$1-0000000000000000000000000000" | cut -c1-36; }
pwOf(){ awk -v e="$1" '$1==e {print $2}' "${SCRATCH_SEED}" | head -1; }
login(){ local e="$1@naterenu.test"
  req POST /login "" "{\"Email\":\"$e\",\"Password\":\"$(pwOf "$e")\",\"DeviceId\":\"$(devOf "$1")\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"
  TOKEN=$(j '.Token // empty'); [ -n "${TOKEN}" ] || { echo "ERROR: $e could not sign in (${STATUS})" >&2; exit 1; }; }
# Zagreb's day N days from today; the first Tuesday at least 3 days on
day(){ node -e 'const d=new Date(Date.now()+Number(process.argv[1])*86400000);console.log(d.toLocaleDateString("sv-SE",{timeZone:"Europe/Zagreb"}))' -- "$1"; }
plus(){ node -e 'const d=new Date(process.argv[1]+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+Number(process.argv[2]));console.log(d.toISOString().slice(0,10))' -- "$1" "$2"; }
TODAY=$(day 0)

echo "== run $RUN  (today $TODAY)"
Q "DELETE FROM Log4Procedures" 2>/dev/null
req GET /check ""; expect "GET /check" 200
TK=$(Q "SELECT ClubID FROM Clubs WHERE Slug='tk-primjer'")
[ -n "$TK" ] || { echo "ERROR: the demo's TK Primjer is missing" >&2; exit 1; }
LADDER=$(Q "SELECT LadderID FROM Ladders WHERE ClubID=${TK} AND Name='Seniori - singl'")
[ -n "$LADDER" ] || { echo "ERROR: the demo's ladder is missing (demoLadder.sql)" >&2; exit 1; }
T1=$(Q "SELECT PlaceID FROM Places WHERE ClubID=${TK} AND Name='Teren 1'")
PRESU=$(Q "SELECT UserID FROM Users WHERE Email='predsjednik.tk@naterenu.test'")
BORISU=$(Q "SELECT UserID FROM Users WHERE Email='igrac.tk@naterenu.test'")
TEAM=$(Q "SELECT MemberID FROM ClubMembers WHERE ClubID=${TK} AND MemberNo=1")
BORISM=$(Q "SELECT MemberID FROM ClubMembers WHERE ClubID=${TK} AND MemberNo=2")
pid(){ Q "SELECT p.LadderPlayerID FROM LadderPlayers p WHERE p.LadderID=${LADDER} AND p.Name='$1'"; }
order(){ Q "SELECT GROUP_CONCAT(Name ORDER BY Position SEPARATOR ', ') FROM LadderPlayers WHERE LadderID=${LADDER} AND Position IS NOT NULL"; }
IVAN=$(pid 'Ivan Forić'); MARKO=$(pid 'Marko Bekić'); TEA=$(pid 'Tea Tenisić'); PETAR=$(pid 'Petar Gemić'); BORIS_P=$(pid 'Boris Lobić')
CONV0=$(Q "SELECT COUNT(*) FROM Conversations"); CONVM0=$(Q "SELECT COUNT(*) FROM ConversationMembers")
login igrac.tk; BORIS=$TOKEN; login predsjednik.tk; PRES=$TOKEN; login mama.servic; MAMA=$TOKEN

echo "== 1. A ladder of six"
req GET /clubs "${PRES}"; expect "TK Primjer has Rang-lista switched on (ladder: built, task 0)" 200 "[.features[] | select(.ClubID == ${TK} and .Feature == \"ladder\")][0].IsOn == 1"
check "the ladder of six, in the demo's order" "$(order)" "Ivan Forić, Marko Bekić, Tea Tenisić, Petar Gemić, Boris Lobić, Nika Ritić"
req GET /ladders/mine "${BORIS}"; expect "Boris's ☰ › Rang-lista: the ladder, and his place 5th" 200 "([.ladders[] | select(.LadderID == ${LADDER})] | length) == 1 and ([.mine[] | select(.LadderID == ${LADDER})][0].Position == 5)"
req GET "/ladders/${LADDER}" "${BORIS}"; expect "the ladder's page: six names and places, Boris's marked as his" 200 "(.players | length) == 6 and ([.players[] | select(.Mine == 1)][0].Name == \"Boris Lobić\")"
echo "$BODY" | grep -qiE '@|\+385|"Phone"|"Email"|"Oib"' && { STATUS=""; BODY="${BODY:0:300}"; no "the ladder's page names no contact"; } || ok "the ladder's page carries names, places and results only (no e-mail, phone or OIB)"
req GET "/ladders/${LADDER}" "${MAMA}"; expect "Mia's mother sees it too (a full guardian of a member)" 200 "(.players | length) == 6"

echo "== 2. The 5th challenges the 3rd"
req POST /ladder/challenges "${BORIS}" "{\"ChallengerID\":${BORIS_P},\"ChallengedID\":${IVAN}}"; expectCode "the 1st is out of range for the 5th (three places up: 118113)" 406 118113
req POST /ladder/challenges "${PRES}" "{\"ChallengerID\":${BORIS_P},\"ChallengedID\":${TEA}}"; expectCode "only the player's own adult challenges (118106)" 403 118106
req POST /ladder/challenges "${BORIS}" "{\"ChallengerID\":${BORIS_P},\"ChallengedID\":${TEA}}"; expect "Boris (5th) challenges Tea (3rd): Odgovor do in 7 days" 200 ".ChallengeID > 0 and .AnswerBy == \"$(plus "$TODAY" 7)\""
CH=$(j .ChallengeID)
check "Tea is told (ladder_challenged, pushed with PUSH_SEND=0)" "$(Q "SELECT COUNT(*) FROM Notifications WHERE Type='ladder_challenged' AND RefID=${CH} AND UserID=${PRESU}")" "1"
req GET "/ladder/challenges/${CH}" "${PRES}"; expect "Tea's page of the challenge: hers to answer" 200 '.my.CanAnswer == 1 and .challenge.Status == "open"'
req GET "/ladder/challenges/${CH}" "${MAMA}"; expectCode "nobody else's page (118116)" 403 118116

echo "== 3. Tea accepts, a court booked from the challenge"
req POST "/ladder/challenges/${CH}/answer" "${PRES}" '{"Accept":1,"Times":[]}'; expectCode "Prihvaćam needs at least one time (42227)" 406 42227
T1D=$(plus "$TODAY" 2); T2D=$(plus "$TODAY" 3)
req POST "/ladder/challenges/${CH}/answer" "${PRES}" "{\"Accept\":1,\"Times\":[\"${T1D} 18:00\",\"${T2D} 19:00\"]}"
expect "Tea: Prihvaćam with two times (Odigrati do in 14 days)" 200 ".Status == \"accepted\" and .PlayBy == \"$(plus "$TODAY" 14)\""
check "Boris is told (ladder_answered)" "$(Q "SELECT COUNT(*) FROM Notifications WHERE Type='ladder_answered' AND RefID=${CH} AND UserID=${BORISU}")" "1"
req POST "/ladder/challenges/${CH}/pick" "${BORIS}" '{"Pick":1}'; expect "Boris picks the first time" 200 ".PickedTime == 1"
req GET "/ladder/challenges/${CH}" "${BORIS}"; expect "his page offers Rezerviraj teren" 200 '.my.CanBook == 1'
# Rezerviraj teren: the app opens task 70's booking with Tea as the player; the members' list closed, the opponent all the same
SEELIST=$(Q "SELECT MembersSeeList FROM Clubs WHERE ClubID=${TK}"); Q "UPDATE Clubs SET MembersSeeList = 0 WHERE ClubID=${TK}"
BOOKING=""
for d in 2 3 4 5 6 7 8; do for h in 18 19 20 17 16; do
  [ -n "$BOOKING" ] && break
  D=$(plus "$TODAY" "$d")
  req POST "/clubs/${TK}/bookings" "${BORIS}" "{\"PlaceID\":${T1},\"StartLocal\":\"${D} ${h}:00\",\"EndLocal\":\"${D} $((h+1)):00\",\"ForMemberID\":${BORISM},\"Players\":[{\"MemberID\":${TEAM}}]}"
  [ "$STATUS" = 201 ] && BOOKING=$(j .BookingID)
done; done
[ -n "$BOOKING" ] && [ "$BOOKING" != null ] && ok "Boris books Teren 1 with Tea as his player (the members' list closed: his opponent all the same)" || no "the booking from the challenge"
req POST "/ladder/challenges/${CH}/booking" "${BORIS}" "{\"BookingID\":${BOOKING:-0}}"; expect "the court is the challenge's" 200 ".BookingID == ${BOOKING:-0}"
req GET "/ladder/challenges/${CH}" "${PRES}"; expect "Tea's page shows the court booked" 200 ".booking.BookingID == ${BOOKING:-0} and .booking.CourtName == \"Teren 1\""

echo "== 4. The result 6:4 6:3, confirmed"
req POST "/ladder/challenges/${CH}/result" "${BORIS}" '{"Kind":"sets","Sets":[[6,4],[6,6]]}'; expectCode "6:6 is not a set (118119)" 406 118119
req POST "/ladder/challenges/${CH}/result" "${BORIS}" '{"Kind":"sets","Sets":[[6,4],[6,3]]}'; expect "Boris enters 6:4 6:3: waiting 48 hours for Tea" 200 '.Status == "pending" and .ScoreText == "6:4 6:3" and .WinnerSide == 1 and .Moved == 0'
check "Tea is asked to confirm (ladder_result)" "$(Q "SELECT COUNT(*) FROM Notifications WHERE Type='ladder_result' AND RefID=${CH} AND UserID=${PRESU}")" "1"
req POST "/ladder/challenges/${CH}/confirm" "${BORIS}"; expectCode "the side that entered it does not confirm it (118120)" 406 118120
req GET "/ladder/challenges/${CH}" "${PRES}"; expect "Tea's page: Potvrđujem or Ne slažem se" 200 '.my.CanConfirm == 1 and .my.CanDispute == 1 and .result.ScoreText == "6:4 6:3"'
req POST "/ladder/challenges/${CH}/confirm" "${PRES}"; expect "Tea confirms: the ladder moves" 200 '.Status == "confirmed" and .Moved == 1'
check "THE 5th IS 3rd, THE 3rd AND 4th DOWN ONE" "$(order)" "Ivan Forić, Marko Bekić, Boris Lobić, Tea Tenisić, Petar Gemić, Nika Ritić"
check "every move logged: Boris 5 -> 3 (the challenge), Tea 3 -> 4, Petar 4 -> 5" \
  "$(Q "SELECT GROUP_CONCAT(CONCAT(p.Name,':',m.FromPos,'>',m.ToPos,':',m.Reason) ORDER BY m.MoveID SEPARATOR ', ') FROM LadderMoves m JOIN LadderPlayers p ON p.LadderPlayerID=m.LadderPlayerID WHERE m.ChallengeID=${CH}")" \
  "Boris Lobić:5>3:challenge, Tea Tenisić:3>4:challenge, Petar Gemić:4>5:challenge"
req GET "/ladders/${LADDER}/moves" "${PRES}"; expect "the board's list of moves shows them (Rang-liste › Pomaci)" 200 "[.moves[] | select(.ChallengeID == ${CH})] | length == 3"
req GET "/ladders/${LADDER}/moves" "${BORIS}"; expectCode "a member does not get the board's list (118109)" 403 118109
req GET "/ladders/${LADDER}" "${BORIS}"; expect "Boris's page: 3rd, the result among the last" 200 "([.players[] | select(.Mine == 1)][0].Position == 3) and ([.results[] | select(.ChallengeID == ${CH})][0].ScoreText == \"6:4 6:3\")"
req GET "/ladder-players/${TEA}" "${BORIS}"; expect "Tea's results as a player: lost 6:4 6:3 to Boris" 200 "[.results[] | select(.OpponentName == \"Boris Lobić\")][0].Won == 0"
check "Boris is told it is confirmed (ladder_result)" "$(Q "SELECT COUNT(*) FROM Notifications WHERE Type='ladder_result' AND RefID=${CH} AND UserID=${BORISU}")" "1"
check "NO CONVERSATION WAS MADE by the challenge (PLAN §4.9 rule 1)" "$(Q "SELECT COUNT(*) FROM Conversations")|$(Q "SELECT COUNT(*) FROM ConversationMembers")" "${CONV0}|${CONVM0}"
Q "UPDATE Clubs SET MembersSeeList = ${SEELIST} WHERE ClubID=${TK}"

check "no procedure error was logged (Log4Procedures empty)" "$(Q "SELECT COUNT(*) FROM Log4Procedures")" "0"
echo
echo "== ${PASSES} passed, ${FAILS} failed"
[ "${FAILS}" = 0 ] || exit 1
