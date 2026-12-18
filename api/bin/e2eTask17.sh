#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 17 (docs/PLAN.md §4.8; tasks/17-*): ATTENDANCE, through the API, on a THROW-AWAY club
# (repeatable):
#   * the coach opens today's U11 training: the roster with the RSVP ("Ne dolazim: Prehlada" suggested as excused);
#     TWO TAPS: "Svi prisutni", then Luka absent; the change log has the one change;
#   * AN IDEMPOTENT RESEND: the same taps again change nothing ('same'); an older tap from an "offline" phone is 'stale';
#     a whole offline batch sent twice logs nothing the second time;
#   * a GUEST from U13 (the picker; refused without the guest flag), the coaches present (a parent is no coach);
#   * WHO: the U13 coach, the treasurer and a parent read no sheet (403); a team manager reads it and writes only when the
#     club switches it on; THE 7-DAY RULE: 8 days back the coach is refused (117725), the secretary corrects (logged,
#     AfterDays 8); 7 days back the coach still may; tomorrow nobody (117723); a cancelled training nobody (117722);
#   * THE NUMBERS: per player with excused and a guest (Luka 2 of 3 = 67 %), per group, per kind, the coaches; who may read
#     them (the U13 coach and the treasurer 403); a player's numbers: the mother (Luka 67 %, no "who marked"), not for
#     another child (403), the grandmother (a helper) for Ema, the coaches of the player's group, nothing in setup;
#   * the EXCEL per group and period (a real .xlsx, audited); "this and the following" carries the sheets along; an event
#     with a sheet is not deleted (117730); the export lists what a coach marked; no body in the log; no proc failed.
#
#   PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh -- bash bin/e2eTask17.sh   # starts the API from dist/ and stops it
#   bash bin/e2eTask17.sh                      # the API already running locally on 5190
#
# * The CODE PROFILE ONLY, MAIL_SEND=0. It WRITES to the local database: accounts e2e17-<run>-*@example.com (one made our
#   admin by SQL), the club "E17 <run>". Files in /tmp/nt17-e2e. Prints PASS / FAIL per check and exits 1 if any failed.
# ---------------------------------------------------------------------------
source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}
if [ "${ON_SERVER}" = "1" ] || [ "${DEPLOY_ENV}" != "code" ]; then
    echo "ERROR: the end-to-end run is for the local (code) profile only." >&2
    exit 1
fi
resolveDbCreds || exit 1
for t in curl jq node unzip; do command -v $t >/dev/null 2>&1 || { echo "ERROR: $t not found" >&2; exit 1; }; done
LOG="${HOMEDIR}logs/$(date +%Y%m)/$(date +%Y-%m-%d).log"
[ -f "${LOG}" ] || { echo "ERROR: no API log at ${LOG} -- is the API running here?" >&2; exit 1; }
Q(){ MYSQL_PWD="${PASSWORD}" mysql --default-character-set=utf8mb4 -h "${HOSTNAME}" -u "${USER}" "${DATABASE}" "$@"; }
API=http://localhost:5190/api/v1
RUN=$(date +%s)
OUTDIR=/tmp/nt17-e2e; mkdir -p "$OUTDIR"
FAILS=0; PASSES=0
ok(){ PASSES=$((PASSES+1)); echo "PASS  $1"; }
no(){ FAILS=$((FAILS+1)); echo "FAIL  $1  -- got: ${STATUS} ${BODY:0:700}"; }
req(){ local m=$1 p=$2 t=$3 b=$4; local out
  if [ -n "$b" ]; then out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H 'Content-Type: application/json' ${t:+-H "Authorization: Bearer $t"} --data "$b")
  else out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" ${t:+-H "Authorization: Bearer $t"}); fi
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
expect(){ if [ "$STATUS" = "$2" ] && { [ -z "$3" ] || [ "$(echo "$BODY" | jq -r "$3" 2>/dev/null)" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
expectCode(){ if [ "$STATUS" = "$2" ] && echo "$BODY" | grep -q "$3"; then ok "$1"; else no "$1 (want $2 $3)"; fi; }
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
devOf(){ printf '%s' "e2e17-$RUN-$1-0000000000000000000000000000" | cut -c1-36; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"$(devOf $3)\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"${4:-Test}\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
account(){ signup "$(E $1)" "$PW" "$2" "${3:-E2E}"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1"; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
uidOf(){ Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
day(){ node -e 'const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+Number(process.argv[1]));console.log(d.toISOString().slice(0,10))' -- "$1"; }
# a tap's instant: now plus / minus seconds, ISO with Z (as the app sends it)
tap(){ node -e 'console.log(new Date(Date.now()+Number(process.argv[1])*1000).toISOString())' -- "${1:-0}"; }
PW='Proba2026x'
E(){ echo "e2e17-$RUN-$1@example.com"; }
YEAR=$(date +%Y); TODAY=$(date +%Y-%m-%d)
statusOf(){ Q -N -e "SELECT IFNULL(GROUP_CONCAT(CONCAT(Status, IF(Reason <> '', CONCAT(':', Reason), '')) ORDER BY AttendanceID), '-') FROM Attendance WHERE EventID=$1 AND OccurDate='$2' AND MemberID=$3"; }
changesOf(){ Q -N -e "SELECT COUNT(*) FROM AttendanceChanges ch JOIN Attendance a ON a.AttendanceID=ch.AttendanceID WHERE a.EventID=$1 AND a.OccurDate='$2'"; }

echo "== run $RUN  (today $TODAY)"
Q -e "DELETE FROM Log4Procedures" 2>/dev/null

echo "== 0. an active club: U11 (Luka, Ema, Petar) and U13 (Marko); a coach of each, a team manager of U11, the secretary, the treasurer; parents"
req GET /check ""; expect "GET /check" 200
account adm Admin; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra Predsjednica; PRES=$TOKEN; account taj Tanja Tajnica; TAJ=$TOKEN; account blag Bojan Blagajnik; BLAG=$TOKEN
account trener Toni Trener; TRENER=$TOKEN; account trener13 Iva Trenerica; TRENER13=$TOKEN; account vod Vedran Voditelj; VOD=$TOKEN
account mama Marta Horvatić; MAMA=$TOKEN; account emama Petra Kovačić; EMAMA=$TOKEN; account baka Marija Kovačić; BAKA=$TOKEN
[ -n "$ADM" ] && [ -n "$TRENER" ] && [ -n "$VOD" ] && [ -n "$MAMA" ] && [ -n "$BAKA" ] && ok "eleven verified accounts" || no "accounts"
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E17 $RUN\",\"ShortName\":\"E17 $RUN\",\"Address\":\"Športska 17\",\"PostalCode\":\"42000\",\"City\":\"Varaždin\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"P\",\"Oib\":\"$(oib)\"}"; A=$(j .ClubID)
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"; expect "the secretary" 201
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"; expect "the treasurer" 201
req POST "/clubs/$A/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$A/seasons" "$TAJ" "{\"Name\":\"$YEAR\",\"StartDate\":\"$((YEAR-1))-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"
req POST "/clubs/$A/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; G11=$(j .GroupID)
req POST "/clubs/$A/groups" "$TAJ" "{\"Name\":\"U13\",\"SectionID\":$SEC}"; G13=$(j .GroupID)
req POST "/clubs/$A/places" "$PRES" '{"Name":"Glavni teren E17","Kind":"field"}'; FIELD=$(j .PlaceID)
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E trener)\",\"Role\":\"coach\",\"GroupIDs\":[$G11]}"; expect "a coach of U11" 201
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E trener13)\",\"Role\":\"coach\",\"GroupIDs\":[$G13]}"; expect "a coach of U13" 201
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E vod)\",\"Role\":\"team_manager\",\"GroupIDs\":[$G11]}"; expect "a team manager of U11" 201
mem(){ req POST "/clubs/$A/members" "$TAJ" "{\"Name\":\"$1\",\"Surname\":\"$2\",\"BirthDate\":\"$3\",\"JoinedDate\":\"$((YEAR-1))-01-10\",\"GroupIDs\":[$4]}"; j .MemberID; }
LUKA=$(mem Luka Horvatić "$((YEAR-10))-05-05" $G11); EMA=$(mem Ema Kovačić "$((YEAR-10))-06-06" $G11); PETAR=$(mem Petar Perić "$((YEAR-10))-07-07" $G11)
MARKO=$(mem Marko Marić "$((YEAR-12))-02-02" $G13)
child(){ req POST /persons/children "$1" "{\"Name\":\"$2\",\"Surname\":\"$3\",\"BirthDate\":\"$4\",\"Relation\":\"mother\"}"; j .PersonID; }
PL=$(child "$MAMA" Luka Horvatić "$((YEAR-10))-05-05"); PE=$(child "$EMAMA" Ema Kovačić "$((YEAR-10))-06-06")
Q -e "UPDATE ClubMembers SET PersonID=$PL WHERE MemberID=$LUKA; UPDATE ClubMembers SET PersonID=$PE WHERE MemberID=$EMA;
      INSERT INTO Guardians (ChildPersonID, AdultUserID, Relation, Level) VALUES ($PE, $(uidOf baka), 'grandmother', 'helper');
      UPDATE Clubs SET Status='active' WHERE ClubID=$A;
      UPDATE MemberGroups SET FromDate='$((YEAR-1))-01-10' WHERE MemberID IN ($LUKA, $EMA, $PETAR, $MARKO);"
[ "$LUKA" -gt 0 ] 2>/dev/null && [ "$MARKO" -gt 0 ] 2>/dev/null && ok "Luka (his mother), Ema (her mother, her grandmother a helper), Petar (nobody) in U11; Marko in U13" || no "members"
# a daily U11 training at 17:00, from 10 days ago to 5 days ahead; Ema's grandmother said "Ne dolazim: Prehlada" for today
SERIES="{\"Kind\":\"training\",\"GroupIDs\":[$G11],\"PlaceID\":$FIELD,\"StartLocal\":\"$(day -10) 17:00\",\"EndLocal\":\"$(day -10) 18:30\",\"RepeatDays\":127,\"RepeatUntil\":\"$(day 5)\",\"RsvpOn\":1}"
req POST "/clubs/$A/events" "$TRENER" "$SERIES"; expect "the coach's daily U11 series (10 days back, 5 ahead)" 201 '.EventID > 0'
EV=$(j .EventID)
Q -e "INSERT INTO EventReplies (EventID, OccurDate, MemberID, Answer, Reason, ByLevel, ByUserID, ByName) VALUES ($EV, '$TODAY', $EMA, 'no', 'Prehlada', 'helper', $(uidOf baka), 'Marija Kovačić');
      INSERT INTO EventExceptions (EventID, OccurDate, Cancelled, CancelReason) VALUES ($EV, '$(day -3)', 1, 'Kiša');"

echo "== 1. THE SHEET: the coach opens today's training -- the roster with the RSVP, Ema's 'Ne dolazim' suggested as excused"
req GET "/events/$EV/attendance?Date=$TODAY" "$TRENER"
expect "the roster: Luka, Ema, Petar on the list; Ema 'excused' suggested from her RSVP; the coach may write" 200 \
  "(.players | map(.Name) | sort) == [\"Ema\", \"Luka\", \"Petar\"] and ([.players[] | select(.Name == \"Ema\") | \"\(.Rsvp):\(.RsvpReason):\(.Suggest)\"] == [\"no:Prehlada:excused\"]) and .my.CanWrite == 1 and .my.Taken == 0 and .counts.Listed == 3 and ([.players[] | has(\"Medical\")] | unique) == [false]"
check "the sheet carries no OIB, no contact, no amount" "$(echo "$BODY" | jq -r '[.. | objects | keys[]] | map(select(test("Oib|Email|Phone|Cents|Address"))) | length')" "0"
req GET "/events/$EV/attendance?Date=$TODAY" "$TRENER13"; expectCode "the U13 coach reads no U11 sheet (403 117721)" 403 117721
req GET "/events/$EV/attendance?Date=$TODAY" "$BLAG"; expectCode "nor the treasurer (403 117721)" 403 117721
req GET "/events/$EV/attendance?Date=$TODAY" "$MAMA"; expectCode "nor a parent (403 117721)" 403 117721

echo "== 2. TWO TAPS: 'Svi prisutni', then Luka absent"
T0=$(tap -60); T1=$(tap -50)
req PUT "/events/$EV/attendance" "$TRENER" "{\"Date\":\"$TODAY\",\"AllPresentAt\":\"$T0\",\"Marks\":[]}"
expect "tap 1 -- Svi prisutni: three rows (Ema excused from her RSVP) and the coach himself present" 200 '.saved.AllPresentNew == 3 and .sheet.counts.Present == 2 and .sheet.counts.Excused == 1 and .sheet.counts.CoachesPresent == 1'
req PUT "/events/$EV/attendance" "$TRENER" "{\"Date\":\"$TODAY\",\"Marks\":[{\"MemberID\":$LUKA,\"Status\":\"absent\",\"TappedAt\":\"$T1\"}]}"
expect "tap 2 -- Luka absent: a change" 200 '.results[0].Result == "changed" and .sheet.counts.Absent == 1 and (.sheet.changes | length) == 1 and .sheet.changes[0].OldStatus == "present" and .sheet.changes[0].NewStatus == "absent" and .sheet.changes[0].ByName == "Toni Trener"'
check "in the database: Luka absent, Ema excused (Prehlada, from RSVP), Petar present; one change" "$(statusOf $EV $TODAY $LUKA) $(statusOf $EV $TODAY $EMA) $(statusOf $EV $TODAY $PETAR) $(changesOf $EV $TODAY)" "absent excused:Prehlada present 1"
check "Ema's excused is marked as coming from her RSVP" "$(Q -N -e "SELECT FromRsvp FROM Attendance WHERE EventID=$EV AND OccurDate='$TODAY' AND MemberID=$EMA")" "1"

echo "== 3. AN IDEMPOTENT RESEND: the same taps again; an older tap; a whole offline batch twice"
req PUT "/events/$EV/attendance" "$TRENER" "{\"Date\":\"$TODAY\",\"AllPresentAt\":\"$T0\",\"Marks\":[{\"MemberID\":$LUKA,\"Status\":\"absent\",\"TappedAt\":\"$T1\"}]}"
expect "sent again (the answer was lost): nothing new, Luka 'same'" 200 '.saved.AllPresentNew == 0 and .results[0].Result == "same" and .saved.Changed == 0'
req PUT "/events/$EV/attendance" "$TRENER" "{\"Date\":\"$TODAY\",\"Marks\":[{\"MemberID\":$LUKA,\"Status\":\"present\",\"TappedAt\":\"$(tap -55)\"}]}"
expect "a tap older than the saved one (an offline phone's) is stale: Luka stays absent" 200 '.results[0].Result == "stale"'
check "still one change, Luka absent" "$(statusOf $EV $TODAY $LUKA) $(changesOf $EV $TODAY)" "absent 1"
BATCH="{\"Date\":\"$TODAY\",\"Marks\":[{\"MemberID\":$PETAR,\"Status\":\"late\",\"TappedAt\":\"$(tap -40)\"},{\"MemberID\":$PETAR,\"Status\":\"present\",\"TappedAt\":\"$(tap -30)\"},{\"MemberID\":$EMA,\"Status\":\"excused\",\"Reason\":\"Prehlada, temperatura\",\"TappedAt\":\"$(tap -20)\"}]}"
req PUT "/events/$EV/attendance" "$TRENER" "$BATCH"; expect "an offline batch of three taps: three changes" 200 '([.results[].Result] == ["changed", "changed", "changed"])'
req PUT "/events/$EV/attendance" "$TRENER" "$BATCH"; expect "the same batch again: 'stale', 'same', 'same' -- nothing logged" 200 '([.results[].Result] == ["stale", "same", "same"]) and .saved.Changed == 0'
check "four changes in all; Petar present, Ema excused with the new reason" "$(changesOf $EV $TODAY) $(statusOf $EV $TODAY $PETAR) $(statusOf $EV $TODAY $EMA)" "4 present excused:Prehlada, temperatura"
req PUT "/events/$EV/attendance" "$TRENER" "{\"Date\":\"$TODAY\",\"Marks\":[{\"MemberID\":$PETAR,\"Status\":\"gone\"}]}"; expectCode "a bad status (42136)" 406 42136
req PUT "/events/$EV/attendance" "$TRENER" "{\"Date\":\"$TODAY\",\"Marks\":[{\"MemberID\":$PETAR,\"Status\":\"late\",\"TappedAt\":\"$TODAY 17:00\"}]}"; expectCode "a tap's time must be an instant with Z (42136)" 406 42136

echo "== 4. A GUEST from U13; the coaches present"
req GET "/events/$EV/attendance/guests?Date=$TODAY&Q=Mar" "$TRENER"; expect "the picker finds Marko (U13), with his group only" 200 "([.guests[] | select(.MemberID == $MARKO) | .GroupName] == [\"U13\"]) and ([.guests[] | keys[]] | unique) == [\"GroupName\", \"MemberID\", \"MemberNo\", \"Name\", \"Surname\"]"
req GET "/events/$EV/attendance/guests?Date=$TODAY&Q=M" "$TRENER"; expectCode "at least 2 characters (42138)" 406 42138
req PUT "/events/$EV/attendance" "$TRENER" "{\"Date\":\"$TODAY\",\"Marks\":[{\"MemberID\":$MARKO,\"Status\":\"present\"}]}"; expect "Marko without the guest flag is refused (117726)" 200 '.results[0].Result == "refused" and .results[0].Code == 117726'
req PUT "/events/$EV/attendance" "$TRENER" "{\"Date\":\"$TODAY\",\"Marks\":[{\"MemberID\":$MARKO,\"Status\":\"present\",\"Guest\":1}]}"; expect "Marko as a guest: on the sheet" 200 ".results[0].Result == \"new\" and ([.sheet.players[] | select(.MemberID == $MARKO) | \"\(.Guest):\(.OnList):\(.GroupName)\"] == [\"1:0:U13\"]) and .sheet.counts.Guests == 1"
req PUT "/events/$EV/attendance" "$TRENER" "{\"Date\":\"$TODAY\",\"Marks\":[{\"CoachUserID\":$(uidOf trener13),\"Status\":\"present\"},{\"CoachUserID\":$(uidOf mama),\"Status\":\"present\"},{\"CoachUserID\":$(uidOf trener13),\"Status\":\"excused\"}]}"
expect "the U13 coach ticked present; a parent is no coach (117731); a coach is not 'excused' (117727)" 200 '([.results[] | "\(.Result):\(.Code)"] == ["new:0", "refused:117731", "refused:117727"]) and .sheet.counts.CoachesPresent == 2'

echo "== 5. WHO WRITES: the team manager (the club's switch); THE 7-DAY RULE; tomorrow; a cancelled training"
D1=$(day -1); D3=$(day -3); D7=$(day -7); D8=$(day -8); TOM=$(day 1)
req GET "/events/$EV/attendance?Date=$D1" "$VOD"; expect "the team manager reads the sheet, may not write (117724: the club's switch is off)" 200 '.my.CanWrite == 0 and .my.WriteCode == 117724'
req PUT "/events/$EV/attendance" "$VOD" "{\"Date\":\"$D1\",\"AllPresentAt\":\"$(tap)\",\"Marks\":[]}"; expectCode "so the save is refused (117724)" 406 117724
Q -e "UPDATE Clubs SET ManagersTakeAttendance=1 WHERE ClubID=$A"
req PUT "/events/$EV/attendance" "$VOD" "{\"Date\":\"$D1\",\"AllPresentAt\":\"$(tap)\",\"Marks\":[]}"; expect "switched on: the team manager takes yesterday's sheet" 200 '.saved.AllPresentNew == 3'
req PUT "/events/$EV/attendance" "$TRENER" "{\"Date\":\"$D8\",\"AllPresentAt\":\"$(tap)\",\"Marks\":[]}"; expectCode "8 days back the coach is refused (117725)" 406 117725
req GET "/events/$EV/attendance?Date=$D8" "$TRENER"; expect "and reads it as such (WriteCode 117725, Until = its day + 7)" 200 ".my.CanWrite == 0 and .my.WriteCode == 117725 and .my.Until == \"$D1\""
req PUT "/events/$EV/attendance" "$TAJ" "{\"Date\":\"$D8\",\"AllPresentAt\":\"$(tap -5)\",\"Marks\":[]}"; expect "the secretary takes it (the first save is no change)" 200 '.saved.AllPresentNew == 3 and (.sheet.changes | length) == 0'
req PUT "/events/$EV/attendance" "$TAJ" "{\"Date\":\"$D8\",\"Marks\":[{\"MemberID\":$LUKA,\"Status\":\"excused\",\"Reason\":\"Bolest, javila mama\",\"TappedAt\":\"$(tap)\"}]}"
expect "and corrects Luka: logged, 8 days after" 200 '.results[0].Result == "changed" and .sheet.changes[0].AfterDays == 8 and .sheet.changes[0].ByName == "Tanja Tajnica" and .sheet.changes[0].NewReason == "Bolest, javila mama"'
req PUT "/events/$EV/attendance" "$TRENER" "{\"Date\":\"$D7\",\"AllPresentAt\":\"$(tap)\",\"Marks\":[]}"; expect "7 days back the coach still may" 200 '.saved.AllPresentNew == 3'
req PUT "/events/$EV/attendance" "$TAJ" "{\"Date\":\"$TOM\",\"AllPresentAt\":\"$(tap)\",\"Marks\":[]}"; expectCode "tomorrow nobody, not even the secretary (117723)" 406 117723
req PUT "/events/$EV/attendance" "$TRENER" "{\"Date\":\"$D3\",\"AllPresentAt\":\"$(tap)\",\"Marks\":[]}"; expectCode "a cancelled training has no sheet (117722)" 406 117722
req GET "/events/$EV/attendance?Date=$(day 9)" "$TRENER"; expectCode "not a day of the series (117707)" 406 117707

echo "== 6. THE NUMBERS (staff): per player with excused and a guest, per group, per kind, the coaches; who may read them"
req GET "/clubs/$A/attendance?From=$(day -30)&To=$TODAY" "$TRENER"
STATS="$BODY"
expect "Luka: present 2 (7 and 1 days back), excused 1 (corrected), absent 1 (today) -> 2 of 3 = 67 %" 200 \
  "([.players[] | select(.MemberID == $LUKA) | \"\(.Present)/\(.Late)/\(.Excused)/\(.Absent)/\(.Guest)/\(.Percent)\"] == [\"2/0/1/1/0/67\"])"
check "Ema: excused today, present three times -> 100 %; Marko: a guest once, no percent" "$(echo "$STATS" | jq -r "[.players[] | select(.MemberID == $EMA or .MemberID == $MARKO) | \"\(.Name):\(.Present)/\(.Excused)/\(.Guest)/\(.Percent)\"] | sort | join(\" \")")" "Ema:3/1/0/100 Marko:0/0/1/null"
check "per group (U11: 4 sessions, 9 of 10 came = 90 %), per kind, the totals" "$(echo "$STATS" | jq -r "[.groups[] | select(.GroupID == $G11) | \"\(.Sheets)/\(.Percent)/\(.Guest)\"][0] + \" \" + ([.kinds[].Kind] | join(\",\")) + \" \" + (.totals.Sheets | tostring)")" "4/90/1 training 4"
check "the coaches present: Toni (2 sessions, 3 h), Iva (1), Vedran (1: the team manager took his sheet)" "$(echo "$STATS" | jq -r '[.coaches[] | "\(.CoachName):\(.Sessions):\(.Minutes)"] | sort | join(" ")')" "Iva Trenerica:1:90 Toni Trener:2:180 Vedran Voditelj:1:90"
check "the sheets of the period, newest first, with their changes" "$(echo "$STATS" | jq -r "[.sheets[] | \"\(.OccurDate):\(.Changes)\"] | join(\" \")")" "$TODAY:4 $D1:0 $D7:0 $D8:1"
req GET "/clubs/$A/attendance?From=$(day -30)&To=$TODAY&GroupID=$G11" "$TRENER13"; expectCode "the U13 coach may not read U11's numbers (403 117728)" 403 117728
req GET "/clubs/$A/attendance?From=$(day -30)&To=$TODAY" "$TRENER13"; expect "the U13 coach reads his own groups only: Marko's U13 has no sheet" 200 '([.groups[].Name] == ["U13"]) and (.players | length) == 0'
req GET "/clubs/$A/attendance?From=$(day -30)&To=$TODAY" "$BLAG"; expectCode "the treasurer reads no attendance (403 117728)" 403 117728
req GET "/clubs/$A/attendance?From=$(day -30)&To=$TODAY" "$MAMA"; expectCode "a parent has no club role (403 117001)" 403 117001
req GET "/clubs/$A/attendance?From=$(day -400)&To=$TODAY" "$TAJ"; expectCode "at most a year (42137)" 406 42137

echo "== 7. A PLAYER'S NUMBERS: the mother (own child only), the grandmother (a helper), the coaches of the player's group"
req GET "/members/$LUKA/attendance" "$MAMA"
expect "the mother sees Luka: the season 2 of 3 = 67 %, the rows, and NOT who marked them" 200 \
  ".member.View == \"parent\" and ([.totals[] | select(.Scope == \"season\") | .Percent] == [67]) and (.recent | length) == 4 and ([.recent[] | has(\"ByName\")] | unique) == [false]"
req GET "/members/$EMA/attendance" "$MAMA"; expectCode "and gets 'not found' for another child (403 117501)" 403 117501
req GET "/members/$EMA/attendance" "$BAKA"; expect "the grandmother (pratnja) sees Ema's attendance" 200 '.member.View == "parent" and ([.totals[] | select(.Scope == "season") | .Percent] == [100])'
req GET "/members/$LUKA/attendance" "$BAKA"; expectCode "but not Luka's (403 117501)" 403 117501
req GET "/members/$LUKA/attendance" "$TRENER"; expect "Luka's coach sees him as staff, with who marked" 200 '.member.View == "staff" and ([.recent[] | select(.OccurDate == "'"$D8"'") | .ByName] == ["Tanja Tajnica"])'
req GET "/members/$LUKA/attendance" "$TRENER13"; expectCode "the U13 coach does not (403 117501)" 403 117501
req GET "/members/$LUKA/attendance" "$BLAG"; expectCode "nor the treasurer (403 117501)" 403 117501
Q -e "UPDATE Clubs SET Status='setup' WHERE ClubID=$A"
req GET "/members/$LUKA/attendance" "$MAMA"; expectCode "in setup the parents see nothing (403 117501)" 403 117501
req GET "/members/$LUKA/attendance" "$TRENER"; expect "the staff still do" 200 '.member.View == "staff"'
Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$A"

echo "== 8. THE EXCEL per group and period (audited); a coach not of that group is refused"
AUD0=$(Q -N -e "SELECT IFNULL(MAX(AdminActionID), 0) FROM AdminActions")
FILE="$OUTDIR/evidencija-$RUN.xlsx"
CODE=$(curl -s -o "$FILE" -D "$OUTDIR/headers-$RUN.txt" -w '%{http_code}' "$API/clubs/$A/attendance/export?GroupID=$G11&From=$(day -30)&To=$TODAY" -H "Authorization: Bearer $TAJ")
check "the secretary's export: 200, an .xlsx attachment, 4 players and 4 sessions" "$CODE $(grep -ci 'spreadsheetml' "$OUTDIR/headers-$RUN.txt") $(grep -i '^x-rows' "$OUTDIR/headers-$RUN.txt" | tr -d '\r' | awk '{print $2}') $(grep -i '^x-sheets' "$OUTDIR/headers-$RUN.txt" | tr -d '\r' | awk '{print $2}')" "200 1 4 4"
unzip -tq "$FILE" >/dev/null 2>&1 && ok "the file is a valid Excel package (it opens)" || { STATUS=""; BODY="not a zip"; no "xlsx"; }
SHEETXML=$(unzip -p "$FILE" xl/worksheets/sheet1.xml 2>/dev/null; unzip -p "$FILE" xl/sharedStrings.xml 2>/dev/null)
echo "$SHEETXML" | grep -q "Horvatić" && echo "$SHEETXML" | grep -q "evidencija dolazaka, U11" && echo "$SHEETXML" | grep -q "$(echo "$TODAY" | awk -F- '{print $3"."$2"."}') Trening" && ok "it lists the players by the dates (Horvatić, the sessions' headings)" || { STATUS=""; BODY="${SHEETXML:0:300}"; no "the grid in the file"; }
check "audited as attendance.export (the club, the group, the counts)" "$(Q -N -e "SELECT CONCAT(Action, ':', Result) FROM AdminActions WHERE AdminActionID > $AUD0 AND Action='attendance.export' ORDER BY AdminActionID DESC LIMIT 1")" "attendance.export:1"
req GET "/clubs/$A/attendance/export?GroupID=$G11&From=$(day -30)&To=$TODAY" "$TRENER13"; expectCode "the U13 coach may not export U11 (403 117728)" 403 117728
req GET "/clubs/$A/attendance/export?From=$(day -30)&To=$TODAY" "$TAJ"; expectCode "an export needs a group (42137)" 406 42137

echo "== 9. 'THIS AND THE FOLLOWING' carries the sheets along; an event with a sheet is not deleted"
req PUT "/events/$EV" "$TRENER" "$(echo "$SERIES" | jq -c ".Scope = \"following\" | .Date = \"$D1\" | .StartLocal = \"$D1 17:30\" | .EndLocal = \"$D1 19:00\"")"
expect "the series split from yesterday (17:00 -> 17:30)" 200 ".EventID > $EV and .Scope == \"following\""
EV2=$(j .EventID)
check "yesterday's and today's sheets moved to the new event, the older stayed" "$(Q -N -e "SELECT CONCAT(SUM(EventID=$EV2 AND OccurDate >= '$D1'), '/', SUM(EventID=$EV AND OccurDate < '$D1'), '/', SUM(EventID=$EV AND OccurDate >= '$D1')) FROM Attendance WHERE EventID IN ($EV, $EV2) AND Kind='member'")" "7/6/0"
req GET "/events/$EV2/attendance?Date=$TODAY" "$TRENER"; expect "today's sheet on the new event, with its change log" 200 '.counts.Marked == 4 and (.changes | length) == 4'
req GET "/clubs/$A/attendance?From=$(day -30)&To=$TODAY" "$TRENER"; expect "the numbers are the same after the split" 200 "([.players[] | select(.MemberID == $LUKA) | .Percent] == [67])"
req POST "/clubs/$A/events" "$TRENER" "{\"Kind\":\"training\",\"GroupIDs\":[$G11],\"PlaceText\":\"Dvorana\",\"StartLocal\":\"$TODAY 08:00\",\"EndLocal\":\"$TODAY 09:00\",\"RsvpOn\":0}"; EVX=$(j .EventID)
req PUT "/events/$EVX/attendance" "$TRENER" "{\"Date\":\"$TODAY\",\"AllPresentAt\":\"$(tap)\",\"Marks\":[]}"; expect "a morning session with a sheet (nobody answered RSVP)" 200 '.saved.AllPresentNew == 3'
req DELETE "/events/$EVX" "$TRENER"; expectCode "it cannot be deleted: a sheet is never deleted (117730)" 406 117730

echo "== 10. THE DATA EXPORT names what a coach marked; nothing in the log; no proc failed"
check "the coach's export: the marks he made, the sessions he was ticked on" "$(Q -N -e "CALL UserDataExportGet($(uidOf trener), 0)" | grep -c '^attendanceMarkedByYou') $(Q -N -e "CALL UserDataExportGet($(uidOf trener), 0)" | grep -c '^attendanceAsCoach')" "$(Q -N -e "SELECT COUNT(*) FROM Attendance WHERE ByUserID=$(uidOf trener)") $(Q -N -e "SELECT COUNT(*) FROM Attendance WHERE CoachUserID=$(uidOf trener)")"
check "the mother's export: Luka's attendance (her child's)" "$(Q -N -e "CALL UserDataExportGet($(uidOf mama), 0)" | grep -c '^attendanceOfYou')" "$(Q -N -e "SELECT COUNT(*) FROM Attendance WHERE MemberID=$LUKA")"
grep -q "Prehlada, temperatura" "$LOG" && { STATUS=""; BODY="a reason is in the API log"; no "no request body in the log"; } || ok "no request body (a typed reason) in the API log"
check "no proc failed" "$(Q -N -e "SELECT COUNT(*) FROM Log4Procedures WHERE Log LIKE 'Attendance%' OR Log LIKE 'Event%' OR Log LIKE 'ClubAttendance%' OR Log LIKE 'MemberAttendance%'")" "0"

echo
echo "== e2e task 17: $PASSES passed, $FAILS failed"
[ "$FAILS" = 0 ] || exit 1
