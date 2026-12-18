#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 16 (docs/PLAN.md §4.7, §5.11; tasks/16-*): THE CALENDAR AND RSVP, through the API, on
# THROW-AWAY clubs (repeatable):
#   * a coach makes a WEEKLY SERIES for U11 (Mon-Fri at 17:00, eight weeks); a coach of U13 cannot touch it (403);
#   * the mother answers "Dolazim" for Luka, the GRANDMOTHER (a helper, pratnja) "Ne dolazim" for Ema; neither may answer
#     for the other's child (403); "Ne dolazim" without a reason is refused; the coach sees both answers with who gave them;
#   * the clash warning: U13 on the same field at an overlapping time is saved WITH a warning;
#   * CANCELLING ONE TRAINING: an alert to each adult of U11 (Luka's mother, Ema's mother and grandmother) and nobody
#     else; a PUSH RECORD for the one with the app (a push token; PUSH_SEND=0: logged, not sent) and A MAIL to each one
#     without; nothing to U13's parents, nothing to the coach who cancelled; an answer for it is refused;
#   * "this and the following" moves the rest of the series to 18:00 (a new event; the cancelled day stays cancelled);
#   * the parent's "Raspored" shows TWO CLUBS (Luka in club A, his sister Iva in club B);
#   * a club in setup tells nobody; a member who left drops out of the future lists and stays on the past ones;
#   * THE RSVP REMINDERS: the hourly step as of 48 hours before an occurrence queues one per adult who has not answered
#     (push for the app, e-mail without), once; the queue's worker sends the mail and the push record, and withdraws one
#     whose member answered in the meantime; the export lists the answers an adult gave.
#
#   PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh -- bash bin/e2eTask16.sh   # starts the API from dist/ and stops it
#   bash bin/e2eTask16.sh                      # the API already running locally on 5190 (started with PUSH_SEND=0)
#
# * The CODE PROFILE ONLY, MAIL_SEND=0 (mail is only logged) and PUSH_SEND=0 (a made-up push token: nothing to Expo).
# * It WRITES to the local database: accounts e2e16-<run>-*@example.com (one made our admin by SQL), the clubs
#   "E16 <run> A" / "B". Prints PASS / FAIL per check and exits 1 if any failed.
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
RUN=$(date +%s)
FAILS=0; PASSES=0
ok(){ PASSES=$((PASSES+1)); echo "PASS  $1"; }
no(){ FAILS=$((FAILS+1)); echo "FAIL  $1  -- got: ${STATUS} ${BODY:0:600}"; }
req(){ local m=$1 p=$2 t=$3 b=$4; local out
  if [ -n "$b" ]; then out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H 'Content-Type: application/json' ${t:+-H "Authorization: Bearer $t"} ${PROOF:+-H "X-Reauth-Proof: $PROOF"} --data "$b")
  else out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" ${t:+-H "Authorization: Bearer $t"} ${PROOF:+-H "X-Reauth-Proof: $PROOF"}); fi
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
expect(){ if [ "$STATUS" = "$2" ] && { [ -z "$3" ] || [ "$(echo "$BODY" | jq -r "$3" 2>/dev/null)" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
expectCode(){ if [ "$STATUS" = "$2" ] && echo "$BODY" | grep -q "$3"; then ok "$1"; else no "$1 (want $2 $3)"; fi; }
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
devOf(){ printf '%s' "e2e16-$RUN-$1-0000000000000000000000000000" | cut -c1-36; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"$(devOf $3)\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"${4:-Test}\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
account(){ signup "$(E $1)" "$PW" "$2" "${3:-E2E}"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1"; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
uidOf(){ Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
day(){ node -e 'const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+Number(process.argv[1]));console.log(d.toISOString().slice(0,10))' -- "$1"; }
# Zagreb's wall clock -> UTC 'YYYY-MM-DD HH:MM:SS' (MySQL's CONVERT_TZ)
utcOf(){ Q -N -e "SELECT CONVERT_TZ('$1', 'Europe/Zagreb', 'UTC')"; }
notifiedFor(){ Q -N -e "SELECT IFNULL(GROUP_CONCAT(UserID ORDER BY UserID), '-') FROM Notifications WHERE Type='$2' AND RefID=$1 AND NotificationID > $3"; }
mailedTo(){ Q -N -e "SELECT IFNULL(GROUP_CONCAT(ToMail ORDER BY ToMail), '-') FROM MailLog WHERE Kind='$1' AND MailLogID > $2"; }
PW='Proba2026x'
E(){ echo "e2e16-$RUN-$1@example.com"; }
YEAR=$(date +%Y); TODAY=$(date +%Y-%m-%d)
D1=$(day 1); D60=$(day 60)

echo "== run $RUN  (today $TODAY)"
Q -e "DELETE FROM Log4Procedures" 2>/dev/null

echo "== 0. accounts, two ACTIVE clubs (A: U11 and U13; B: U9), a field, the coaches, the children and their adults"
req GET /check ""; expect "GET /check" 200
account adm Admin; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra Predsjednica; PRES=$TOKEN; account taj Tanja Tajnica; TAJ=$TOKEN; account trener Toni Trener; TRENER=$TOKEN; account trener13 Iva Trenerica; TRENER13=$TOKEN
account mama Marta Horvatić; MAMA=$TOKEN; account tata Tom Horvatić; TATA=$TOKEN; account emama Petra Kovačić; EMAMA=$TOKEN; account baka Marija Kovačić; BAKA=$TOKEN
account mmama Sanja Marić; MMAMA=$TOKEN; account presb Bruno Predsjednik; PRESB=$TOKEN
Q -e "UPDATE Users SET LangID=1 WHERE Email='$(E tata)'"
[ -n "$ADM" ] && [ -n "$TRENER" ] && [ -n "$TRENER13" ] && [ -n "$MAMA" ] && [ -n "$BAKA" ] && [ -n "$EMAMA" ] && [ -n "$PRESB" ] && ok "twelve verified accounts (Luka's father reads English)" || no "accounts"
mkclub(){ req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E16 $RUN $1\",\"ShortName\":\"E16 $RUN $1\",\"Address\":\"Športska 16\",\"PostalCode\":\"42000\",\"City\":\"Varaždin\",\"PresidentEmail\":\"$(E $2)\",\"PresidentName\":\"P\",\"Oib\":\"$(oib)\"}"; j .ClubID; }
A=$(mkclub A pres); B=$(mkclub B presb)
[ "$A" -gt 0 ] 2>/dev/null && [ "$B" -gt 0 ] 2>/dev/null && ok "our admin makes clubs A and B" || no "clubs $A $B"
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"; expect "A's secretary" 201
req POST "/clubs/$A/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$A/seasons" "$TAJ" "{\"Name\":\"$YEAR\",\"StartDate\":\"$((YEAR-1))-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"
req POST "/clubs/$A/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; G11=$(j .GroupID)
req POST "/clubs/$A/groups" "$TAJ" "{\"Name\":\"U13\",\"SectionID\":$SEC}"; G13=$(j .GroupID)
req POST "/clubs/$A/places" "$PRES" '{"Name":"Glavni teren E16","Kind":"field"}'; FIELD=$(j .PlaceID)
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E trener)\",\"Role\":\"coach\",\"GroupIDs\":[$G11]}"; expect "a coach of U11" 201
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E trener13)\",\"Role\":\"coach\",\"GroupIDs\":[$G13]}"; expect "a coach of U13" 201
mem(){ req POST "/clubs/$1/members" "$2" "{\"Name\":\"$3\",\"Surname\":\"$4\",\"BirthDate\":\"$5\",\"JoinedDate\":\"$((YEAR-1))-01-10\",\"GroupIDs\":[$6]}"; j .MemberID; }
LUKA=$(mem $A "$TAJ" Luka Horvatić "$((YEAR-10))-05-05" $G11); EMA=$(mem $A "$TAJ" Ema Kovačić "$((YEAR-10))-06-06" $G11); MARKO=$(mem $A "$TAJ" Marko Marić "$((YEAR-12))-02-02" $G13)
child(){ req POST /persons/children "$1" "{\"Name\":\"$2\",\"Surname\":\"$3\",\"BirthDate\":\"$4\",\"Relation\":\"mother\"}"; j .PersonID; }
PL=$(child "$MAMA" Luka Horvatić "$((YEAR-10))-05-05"); PE=$(child "$EMAMA" Ema Kovačić "$((YEAR-10))-06-06"); PM=$(child "$MMAMA" Marko Marić "$((YEAR-12))-02-02")
PI=$(child "$MAMA" Iva Horvatić "$((YEAR-8))-01-01")
Q -e "UPDATE ClubMembers SET PersonID=$PL WHERE MemberID=$LUKA; UPDATE ClubMembers SET PersonID=$PE WHERE MemberID=$EMA; UPDATE ClubMembers SET PersonID=$PM WHERE MemberID=$MARKO;
      INSERT INTO Guardians (ChildPersonID, AdultUserID, Relation, Level) VALUES ($PL, $(uidOf tata), 'father', 'full'), ($PE, $(uidOf baka), 'grandmother', 'helper');
      UPDATE Clubs SET Status='active' WHERE ClubID IN ($A, $B);
      UPDATE MemberGroups SET FromDate='$((YEAR-1))-01-10' WHERE MemberID IN ($LUKA, $EMA, $MARKO);"   # in their groups since they joined (the past lists)
# club B: a section, a season, U9 with Iva (Luka's sister); its president's event
req POST "/clubs/$B/sections" "$PRESB" '{"Sport":"Nogomet","MedicalMonths":12}'; SECB=$(j .SectionID)
req POST "/clubs/$B/seasons" "$PRESB" "{\"Name\":\"$YEAR\",\"StartDate\":\"$((YEAR-1))-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"
req POST "/clubs/$B/groups" "$PRESB" "{\"Name\":\"U9\",\"SectionID\":$SECB}"; G9=$(j .GroupID)
IVA=$(mem $B "$PRESB" Iva Horvatić "$((YEAR-8))-01-01" $G9); Q -e "UPDATE ClubMembers SET PersonID=$PI WHERE MemberID=$IVA"
[ "$LUKA" -gt 0 ] 2>/dev/null && [ "$EMA" -gt 0 ] 2>/dev/null && [ "$IVA" -gt 0 ] 2>/dev/null && [ -n "$FIELD" ] && ok "A: Luka (mother + father) and Ema (mother + grandmother as a HELPER) in U11, Marko in U13; B: Iva (Luka's mother) in U9" || no "members"
# the mother has the app (a made-up push token: PUSH_SEND=0 records it, nothing goes to Expo); nobody else has
Q -e "INSERT INTO UserDeviceTokens (UserID, PushToken, Platform, DeviceID) VALUES ($(uidOf mama), 'ExponentPushToken[e2e16-$RUN]', 'ios', 'e2e16-$RUN')"

echo "== 1. A WEEKLY SERIES for U11 (the coach): Mon-Fri 17:00-18:30 on the field, eight weeks, RSVP until 2 h before, a reason for 'no'"
SERIES="{\"Kind\":\"training\",\"Title\":\"\",\"GroupIDs\":[$G11],\"PlaceID\":$FIELD,\"StartLocal\":\"$D1 17:00\",\"EndLocal\":\"$D1 18:30\",\"MeetMinutes\":15,\"RepeatDays\":31,\"RepeatUntil\":\"$(day 56)\",\"RsvpOn\":1,\"RsvpDeadlineHours\":2,\"RsvpReasonNeeded\":1,\"Note\":\"Kopačke\"}"
req POST "/clubs/$A/events" "$TRENER13" "$SERIES"; expectCode "a coach of U13 may not make U11's event (403 117701)" 403 117701
req POST "/clubs/$A/events" "$TRENER" "$(echo "$SERIES" | jq -c '.RepeatUntil = null')"; expectCode "a series needs its end day (42131 / 117706)" 406 "4213\|117706"
req POST "/clubs/$A/events" "$TRENER" "$(echo "$SERIES" | jq -c ".EndLocal = \"$D1 16:00\"")"; expectCode "the end before the start (117705)" 406 117705
req POST "/clubs/$A/events" "$TRENER" "$SERIES"; expect "the coach makes it: the title is the kind and the group" 201 '.EventID > 0 and (.clashes | length) == 0'
EV=$(j .EventID)
req GET "/clubs/$A/events?From=$D1&To=$(day 14)&Mine=1" "$TRENER"
expect "Danas / the list: weekdays only, 17:00 on the wall clock, the counts for the coach" 200 \
  "(.events | length) >= 9 and ([.events[] | select(.EventID == $EV) | .StartLocal[11:16]] | unique) == [\"17:00\"] and ([.events[].Title] | unique) == [\"Trening U11\"] and .events[0].CanWrite == 1 and .events[0].Listed == 2 and .my.CanWriteAny == 1"
# the occurrences two and three days or more ahead (the deadline is far) and the next ones
OCC=$(echo "$BODY" | jq -r "[.events[] | select(.EventID == $EV) | .OccurDate] | map(select(. >= \"$(day 2)\")) | .[0:5] | join(\" \")")
read D2 D3 D4 D5 D6 <<< "$OCC"
[ -n "$D5" ] && ok "the occurrences ahead: $OCC" || no "occurrences ($OCC)"
req GET "/clubs/$A/events?From=$D1&To=$(day 14)" "$(echo)"; expect "the list needs an account (401)" 401
req GET "/clubs/$A/events?From=$D1&To=$(day 140)" "$TRENER"; expectCode "a window of at most 100 days (42132)" 406 42132

echo "== 2. RSVP: the mother for Luka, the GRANDMOTHER (helper) for Ema; who may answer for whom"
req PUT "/events/$EV/replies" "$MAMA" "{\"Date\":\"$D2\",\"MemberID\":$LUKA,\"Answer\":\"yes\"}"; expect "the mother: Luka is coming (as a guardian)" 200 ".Answer == \"yes\" and .ByLevel == \"full\" and .ByName == \"Marta Horvatić\""
req PUT "/events/$EV/replies" "$BAKA" "{\"Date\":\"$D2\",\"MemberID\":$EMA,\"Answer\":\"no\"}"; expectCode "'Ne dolazim' needs a reason here (117713)" 406 117713
req PUT "/events/$EV/replies" "$BAKA" "{\"Date\":\"$D2\",\"MemberID\":$EMA,\"Answer\":\"no\",\"Reason\":\"Prehlada\"}"; expect "the grandmother (pratnja): Ema is not coming, a cold" 200 ".Answer == \"no\" and .ByLevel == \"helper\" and .Reason == \"Prehlada\""
req PUT "/events/$EV/replies" "$BAKA" "{\"Date\":\"$D2\",\"MemberID\":$LUKA,\"Answer\":\"no\",\"Reason\":\"x1\"}"; expectCode "the grandmother may not answer for Luka (403 117712)" 403 117712
req PUT "/events/$EV/replies" "$MAMA" "{\"Date\":\"$D2\",\"MemberID\":$EMA,\"Answer\":\"yes\"}"; expectCode "Luka's mother may not answer for Ema (403 117712)" 403 117712
req PUT "/events/$EV/replies" "$MMAMA" "{\"Date\":\"$D2\",\"MemberID\":$MARKO,\"Answer\":\"yes\"}"; expectCode "Marko is not on U11's list (403 117712)" 403 117712
req PUT "/events/$EV/replies" "$MAMA" "{\"Date\":\"$(day 70)\",\"MemberID\":$LUKA,\"Answer\":\"yes\"}"; expectCode "no such day of the series (117707)" 406 117707
req PUT "/events/$EV/replies" "$TRENER13" "{\"Date\":\"$D2\",\"MemberID\":$LUKA,\"Answer\":\"yes\"}"; expectCode "the coach of U13 may not answer for a U11 player (403 117712)" 403 117712

echo "== 3. THE COACH SEES BOTH (who answered what, who gave it); the other coach sees the event, not the list"
req GET "/events/$EV?Date=$D2" "$TRENER"
expect "the RSVP list: Luka yes (his mother), Ema no (her grandmother, 'Prehlada'), nobody pending" 200 \
  "(.replies | map({(.Name): \"\(.Answer)/\(.ByLevel)/\(.ByName)\"}) | add) == {\"Luka\": \"yes/full/Marta Horvatić\", \"Ema\": \"no/helper/Marija Kovačić\"} and .counts.Yes == 1 and .counts.No == 1 and .counts.Pending == 0 and .my.CanWrite == 1 and .my.CanAnswerStaff == 1 and ([.replies[] | select(.Name == \"Ema\") | .Reason] == [\"Prehlada\"])"
req GET "/events/$EV?Date=$D2" "$TRENER13"; expect "the coach of U13 reads the event but not its list" 200 '.event.Title == "Trening U11" and .replies == null and .my.CanSeeReplies == 0 and .my.CanWrite == 0'
req GET "/events/$EV?Date=$D2" "$MMAMA"; expectCode "a parent of U13 does not see U11's event (403 117702)" 403 117702
req GET "/events/$EV?Date=$D2" "$BAKA"; expect "the grandmother sees Ema's answer and may change it" 200 '(.mine | length) == 1 and .mine[0].Answer == "no" and .mine[0].Level == "helper" and .mine[0].CanAnswer == 1 and .replies == null'
req PUT "/events/$EV/replies" "$TRENER" "{\"Date\":\"$D3\",\"MemberID\":$EMA,\"Answer\":\"yes\",\"Reason\":\"Mama javila telefonom\"}"; expect "the coach answers for someone who phoned (staff)" 200 '.ByLevel == "staff"'

echo "== 4. THE CLASH WARNING: U13 on the same field at 17:30 on D2 -- saved, with the warning"
req POST "/clubs/$A/events" "$TRENER13" "{\"Kind\":\"training\",\"GroupIDs\":[$G13],\"PlaceID\":$FIELD,\"StartLocal\":\"$D2 17:30\",\"EndLocal\":\"$D2 19:00\",\"RsvpOn\":1}"
expect "saved (201) and warned: overlaps Trening U11 on D2" 201 ".EventID > 0 and ([.clashes[] | select(.OtherEventID == $EV and .OtherOccurDate == \"$D2\")] | length) == 1"
EV13=$(j .EventID)
req POST "/clubs/$A/events" "$TRENER13" "{\"Kind\":\"training\",\"GroupIDs\":[$G13],\"PlaceID\":$FIELD,\"StartLocal\":\"$D2 18:30\",\"EndLocal\":\"$D2 20:00\"}"
expect "touching ends (18:30) are no clash with U11 (17:00-18:30)" 201 "([.clashes[] | select(.OtherEventID == $EV)] | length) == 0 and ([.clashes[] | select(.OtherEventID == $EV13)] | length) == 1"
EV13B=$(j .EventID)
req DELETE "/events/$EV13B" "$TRENER13"; expect "an event nobody answered can be deleted (made by mistake)" 200 ".EventID == $EV13B"
req DELETE "/events/$EV" "$TRENER"; expectCode "an event with answers cannot (117714: cancel it)" 406 117714

echo "== 5. CANCEL ONE TRAINING with one tap: the right people only -- a push record for the app, a mail for the rest"
NOTIF0=$(Q -N -e "SELECT IFNULL(MAX(NotificationID), 0) FROM Notifications"); MAIL0=$(Q -N -e "SELECT IFNULL(MAX(MailLogID), 0) FROM MailLog"); LOGL0=$(wc -l < "$LOG")
req POST "/events/$EV/cancel" "$TRENER13" "{\"Scope\":\"one\",\"Date\":\"$D2\",\"Reason\":\"Teren pod vodom\"}"; expectCode "the coach of U13 may not cancel it (403 117701)" 403 117701
req POST "/events/$EV/cancel" "$TRENER" "{\"Scope\":\"one\",\"Date\":\"$D2\",\"Reason\":\"x\"}"; expectCode "a reason of 2 characters at least (42135)" 406 42135
req POST "/events/$EV/cancel" "$TRENER" "{\"Scope\":\"one\",\"Date\":\"$D2\",\"Reason\":\"Teren pod vodom\"}"
expect "cancelled: 4 adults told (Luka's mother and father, Ema's mother and grandmother), 3 mailed (all but the one with the app)" 201 '.Told == 4 and .Mailed == 3 and .Scope == "one"'
WANT=$(Q -N -e "SELECT GROUP_CONCAT(UserID ORDER BY UserID) FROM Users WHERE Email IN ('$(E mama)', '$(E tata)', '$(E emama)', '$(E baka)')")
check "the alerts went to U11's adults ONLY (not U13's parent, not the other coach, not the one who cancelled)" "$(notifiedFor $EV event_cancelled $NOTIF0)" "$WANT"
check "the alert's sentence, in each adult's language" "$(Q -N -e "SELECT GROUP_CONCAT(DISTINCT LEFT(Message, 9) ORDER BY Message) FROM Notifications WHERE Type='event_cancelled' AND RefID=$EV AND NotificationID > $NOTIF0")" "Cancelled,Otkazano:"
check "the MAILS: to the three without the app, none to the mother (she has the app)" "$(mailedTo event_notice $MAIL0)" "$(printf '%s\n' "$(E baka)" "$(E emama)" "$(E tata)" | sort | paste -sd, -)"
check "the mail says when, where, why, and opens Raspored (hr: 2, en: 1)" "$(Q -N -e "SELECT CONCAT(SUM(BodyText LIKE '%Razlog: Teren pod vodom%' AND BodyText LIKE '%Kada: %' AND BodyText LIKE '%Otvorite raspored%'), '+', SUM(BodyText LIKE '%Why: Teren pod vodom%' AND BodyText LIKE '%When: %' AND BodyText LIKE '%Open the schedule%')) FROM MailLog WHERE Kind='event_notice' AND MailLogID > $MAIL0")" "2+1"
sleep 1
tail -n +"$((LOGL0+1))" "$LOG" | grep -q "push NOT SENT (PUSH_SEND=0) type=event_cancelled users=$(uidOf mama) devices=1" && ok "THE PUSH RECORD: one push for the mother's device (PUSH_SEND=0: logged, not sent to Expo)" || { STATUS=""; BODY="no 'push NOT SENT' line for the mother"; no "push record"; }
tail -n +"$((LOGL0+1))" "$LOG" | grep -q "ExponentPushToken\[e2e16-$RUN\]" && { STATUS=""; BODY="the token is in the log"; no "the push token itself is not logged"; } || ok "the push token itself is not in the log"
req GET "/events/$EV?Date=$D2" "$MAMA"; expect "the parent sees it cancelled with the reason, and cannot answer" 200 '.occurrence.Cancelled == 1 and .occurrence.CancelReason == "Teren pod vodom" and .mine[0].CanAnswer == 0'
req PUT "/events/$EV/replies" "$MAMA" "{\"Date\":\"$D2\",\"MemberID\":$LUKA,\"Answer\":\"no\",\"Reason\":\"ok\"}"; expectCode "no answer for a cancelled training (117708)" 406 117708
req POST "/events/$EV/cancel" "$TRENER" "{\"Scope\":\"one\",\"Date\":\"$D2\",\"Reason\":\"Teren pod vodom\"}"; expectCode "cancelled already (117716)" 406 117716

echo "== 6. 'THIS AND THE FOLLOWING': from D4 on at 18:00 -- a new event; D2 stays cancelled, D3 stays at 17:00 with its answer"
req PUT "/events/$EV" "$TRENER" "$(echo "$SERIES" | jq -c ".Scope = \"following\" | .Date = \"$D4\" | .StartLocal = \"$D4 18:00\" | .EndLocal = \"$D4 19:30\" | .Title = \"Trening U11\"")"
expect "a new series from D4 (the alerts: 'Promjena od …')" 200 ".EventID > $EV and .Scope == \"following\" and .Told == 4"
EV2=$(j .EventID)
req GET "/clubs/$A/events?From=$D2&To=$D5&GroupID=$G11" "$TAJ"
expect "the secretary's list: D2 cancelled 17:00, D3 17:00 (the old series), D4 and D5 18:00 (the new one)" 200 \
  "([.events[] | \"\(.OccurDate) \(.StartLocal[11:16]) \(.Cancelled) \(.EventID == $EV2)\"] | map(select(test(\"^($D2|$D3|$D4|$D5) \"))) | sort) == [\"$D2 17:00 1 false\", \"$D3 17:00 0 false\", \"$D4 18:00 0 true\", \"$D5 18:00 0 true\"]"
req GET "/events/$EV?Date=$D3" "$TRENER"; expect "D3's answer stays on the old series" 200 '([.replies[] | select(.Name == "Ema") | .Answer] == ["yes"])'
req PUT "/events/$EV2" "$TRENER" "$(echo "$SERIES" | jq -c ".Scope = \"one\" | .Date = \"$D5\" | .StartLocal = \"$D5 19:00\" | .EndLocal = \"$D5 20:00\" | .PlaceID = null | .PlaceText = \"Dvorana OŠ\"")"
expect "one occurrence moved to 19:00 in the hall (the group told: 'Promjena: …')" 200 '.Scope == "one" and .Told == 4'
req GET "/events/$EV2?Date=$D5" "$MAMA"; expect "the parent sees it moved and re-placed" 200 '.occurrence.StartLocal[11:16] == "19:00" and .occurrence.Place == "Dvorana OŠ" and .occurrence.Changed == 1'
req PUT "/events/$EV2" "$TRENER" "$(echo "$SERIES" | jq -c ".Scope = \"one\" | .Date = \"$D5\" | .StartLocal = \"$(day 30) 17:00\" | .EndLocal = \"$(day 30) 18:00\"")"; expectCode "an occurrence moves at most 7 days (117715)" 406 117715

echo "== 7. THE PARENT'S 'RASPORED': all my people in all clubs"
req POST "/clubs/$B/events" "$PRESB" "{\"Kind\":\"training\",\"GroupIDs\":[$G9],\"PlaceText\":\"Školsko igralište\",\"StartLocal\":\"$D3 16:00\",\"EndLocal\":\"$D3 17:00\",\"RsvpOn\":1}"; expect "club B's president makes a U9 training" 201 '.EventID > 0'
EVB=$(j .EventID)
req GET "/events/mine?From=$D1&To=$(day 14)" "$MAMA"
expect "the mother's Raspored shows TWO CLUBS: Luka in A, Iva in B" 200 \
  "([.events[].ClubName] | unique) == [\"E16 $RUN A\", \"E16 $RUN B\"] and ([.events[].MemberName] | unique) == [\"Iva\", \"Luka\"] and ([.events[] | select(.MemberName == \"Iva\") | .Place] == [\"Školsko igralište\"])"
check "Luka's answers as the mother sees them: yes on D2 (cancelled), none on D4" "$(echo "$BODY" | jq -r "[.events[] | select(.MemberName == \"Luka\" and (.OccurDate == \"$D2\" or .OccurDate == \"$D4\")) | \"\(.OccurDate):\(.Answer // \"-\"):\(.Cancelled):\(.CanAnswer)\"] | join(\" \")")" "$D2:yes:1:0 $D4:-:0:1"
req GET "/events/mine?From=$D1&To=$(day 14)" "$BAKA"; expect "the grandmother's Raspored: Ema only (a helper reads the schedule)" 200 '([.events[].MemberName] | unique) == ["Ema"] and ([.events[].Level] | unique) == ["helper"]'
req GET "/events/mine?From=$D1&To=$(day 14)" "$TRENER"; expect "the coach has no people of their own: an empty Raspored" 200 '(.events | length) == 0'

echo "== 8. NOTHING IN SETUP; a member who LEFT drops out of the future lists and stays on the past"
Q -e "UPDATE Clubs SET Status='setup' WHERE ClubID=$A"
NOTIF1=$(Q -N -e "SELECT IFNULL(MAX(NotificationID), 0) FROM Notifications")
req POST "/events/$EV2/cancel" "$TRENER" "{\"Scope\":\"one\",\"Date\":\"$D6\",\"Reason\":\"Kiša\"}"; expect "in setup the coach may cancel, and nobody is told" 201 '.Told == 0 and .Mailed == 0'
check "no alert in setup" "$(notifiedFor $EV2 event_cancelled $NOTIF1)" "-"
req GET "/events/mine?From=$D1&To=$(day 14)" "$MAMA"; expect "in setup club A's events are not shown to parents" 200 '([.events[].ClubName] | unique) == ["E16 '"$RUN"' B"]'
Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$A"
req POST "/events/$EV2/restore" "$TRENER" "{\"Scope\":\"one\",\"Date\":\"$D6\"}"; expect "the cancellation taken back: the group hears 'Ipak se održava'" 201 '.Told == 4'
req POST "/clubs/$A/events" "$TRENER" "{\"Kind\":\"match\",\"GroupIDs\":[$G11],\"PlaceText\":\"Gradski stadion\",\"StartLocal\":\"$(day -3) 10:00\",\"EndLocal\":\"$(day -3) 11:30\",\"Opponent\":\"NK Zrinski\"}"
expect "a match three days ago (for the history), its title with the opponent" 201 '.EventID > 0'
EVPAST=$(j .EventID)
req PUT "/members/$EMA/left" "$TAJ" "{\"LeftDate\":\"$TODAY\",\"Reason\":\"Preselila se\"}"; expect "the secretary: Ema left today" 200
req GET "/events/$EV2?Date=$D5" "$TRENER"; expect "Ema is gone from the future list" 200 '([.replies[].Name] == ["Luka"])'
req GET "/events/$EVPAST?Date=$(day -3)" "$TRENER"; expect "and still on the past match's list (history stays)" 200 '([.replies[].Name] | sort) == ["Ema", "Luka"] and .event.Title == "Utakmica U11 – NK Zrinski"'
req GET "/events/mine?From=$D1&To=$(day 14)" "$BAKA"; expect "the grandmother's Raspored is empty now" 200 '(.events | length) == 0'

echo "== 9. THE RSVP REMINDERS: the hourly step as of 48 h before D6 (U11 at 18:00), the queue's worker"
START6=$(utcOf "$D6 18:00:00"); AT48=$(Q -N -e "SELECT '$START6' - INTERVAL 48 HOUR")
req GET /admin/jobs "$ADM"; expect "the hourly step is registered with the jobs worker" 200 '[.minuteJobs[].name] | index("rsvp-reminders") != null'
FEED=$(Q -N -e "CALL EventRsvpRemindersFeed('$AT48')" | grep '^summary')
check "as of 48 h before D6 (cancelled in setup, restored since): one each for Luka's mother (push) and father (e-mail)" "$(Q -N -e "SELECT GROUP_CONCAT(CONCAT(Step, ':', Channel, ':', UserID) ORDER BY UserID) FROM EventRsvpReminders WHERE EventID=$EV2 AND OccurDate='$D6'")" "48h:push:$(uidOf mama),48h:email:$(uidOf tata)"
Q -N -e "CALL EventRsvpRemindersFeed('$AT48')" > /dev/null
check "the same hour again adds nothing (once per step)" "$(Q -N -e "SELECT COUNT(*) FROM EventRsvpReminders WHERE EventID=$EV2 AND OccurDate='$D6'")" "2"
check "the father's text is English, the mother's Croatian" "$(Q -N -e "SELECT GROUP_CONCAT(LEFT(q.Message, 13) ORDER BY q.UserID) FROM ReminderQueue q JOIN EventRsvpReminders r ON q.Kind='rsvp' AND q.RefID=r.ReminderID WHERE r.EventID=$EV2 AND r.OccurDate='$D6'")" "Dolazi li Luk,Is Luka comin"
# the time has come (moved to now) -> the worker: the mail to the father, the push record for the mother
Q -e "UPDATE ReminderQueue q JOIN EventRsvpReminders r ON q.Kind='rsvp' AND q.RefID=r.ReminderID SET q.FireAt = UTC_TIMESTAMP() - INTERVAL 1 MINUTE WHERE r.EventID=$EV2 AND r.OccurDate='$D6'"
MAIL1=$(Q -N -e "SELECT IFNULL(MAX(MailLogID), 0) FROM MailLog"); LOGL1=$(wc -l < "$LOG")
req POST /admin/jobs/run "$ADM" '{"Step":"reminders"}'; expect "the queue's worker runs" 201
check "the father got the reminder BY MAIL (no app)" "$(mailedTo rsvp_reminder $MAIL1)" "$(E tata)"
sleep 1
tail -n +"$((LOGL1+1))" "$LOG" | grep -q "push NOT SENT (PUSH_SEND=0) type=rsvp_reminder users=$(uidOf mama)" && ok "the mother's reminder is a push record" || { STATUS=""; BODY="no push line"; no "rsvp push record"; }
check "both sent; each an alert 'rsvp_reminder' pointing at the event" "$(Q -N -e "SELECT CONCAT(SUM(q.Status = 2), '/', (SELECT COUNT(*) FROM Notifications n WHERE n.Type='rsvp_reminder' AND n.RefID=$EV2)) FROM ReminderQueue q JOIN EventRsvpReminders r ON q.Kind='rsvp' AND q.RefID=r.ReminderID WHERE r.EventID=$EV2 AND r.OccurDate='$D6'")" "2/2"
# the deadline's reminder of D5 (19:00 moved): answered in the meantime -> withdrawn at fire time
START5=$(utcOf "$D5 19:00:00"); ATD=$(Q -N -e "SELECT '$START5' - INTERVAL 3 HOUR")
Q -N -e "CALL EventRsvpRemindersFeed('$ATD')" > /dev/null
check "the deadline's reminder of D5 queued for Luka's two adults (deadline 2 h: its last hour)" "$(Q -N -e "SELECT GROUP_CONCAT(Step ORDER BY UserID) FROM EventRsvpReminders WHERE EventID=$EV2 AND OccurDate='$D5'")" "deadline,deadline"
req PUT "/events/$EV2/replies" "$TATA" "{\"Date\":\"$D5\",\"MemberID\":$LUKA,\"Answer\":\"yes\"}"; expect "the father answers (in English, as a guardian)" 200 '.ByLevel == "full"'
Q -e "UPDATE ReminderQueue q JOIN EventRsvpReminders r ON q.Kind='rsvp' AND q.RefID=r.ReminderID SET q.FireAt = UTC_TIMESTAMP() - INTERVAL 1 MINUTE WHERE r.EventID=$EV2 AND r.OccurDate='$D5'"
req POST /admin/jobs/run "$ADM" '{"Step":"reminders"}'
check "both withdrawn at fire time: Luka has an answer now" "$(Q -N -e "SELECT GROUP_CONCAT(q.Status) FROM ReminderQueue q JOIN EventRsvpReminders r ON q.Kind='rsvp' AND q.RefID=r.ReminderID WHERE r.EventID=$EV2 AND r.OccurDate='$D5'")" "4,4"

echo "== 10. THE EXPORT lists the answers an adult gave; the API log carries no body"
check "the mother's export: her answer for Luka" "$(Q -N -e "CALL UserDataExportGet($(uidOf mama), 0)" | grep -c "^eventRepliesByYou")" "1"
check "the grandmother's export: her answer for Ema" "$(Q -N -e "CALL UserDataExportGet($(uidOf baka), 0)" | grep -c "^eventRepliesByYou")" "1"
grep -q "Prehlada" "$LOG" && { STATUS=""; BODY="a reason is in the API log"; no "no request body in the log"; } || ok "no request body (a reason) in the API log"
check "no proc failed" "$(Q -N -e "SELECT COUNT(*) FROM Log4Procedures WHERE Log LIKE 'Event%' OR Log LIKE 'ClubEvent%'")" "0"

echo
echo "== e2e task 16: $PASSES passed, $FAILS failed"
[ "$FAILS" = 0 ] || exit 1
