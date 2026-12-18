#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 20 (docs/PLAN.md §4.11, §5.8; tasks/20-*): MEDICAL CERTIFICATES AND THE SENSITIVE-DATA LOG,
# through the API, on a THROW-AWAY club (repeatable):
#   * THE INTERVAL from the member's section (12 months; a 24-month section; the club's shorter one, 6), "fit until" worked
#     out and SHORTENED (never longer: 117874), the exam not in the future (117873), A NEW MEMBER's "potrebna do" (joined + 1
#     month), the consent tick of a minor;
#   * THE SECRETARY RECORDS A CHECK AND THE COACH'S ROSTER SHOWS THE ICON -- both looks are in the log with the right ROLE
#     and the right APP (the console's session for the secretary, the app's for the coach);
#   * THE TREASURER AND THE GRANDMOTHER GET NOTHING (CanSee 0 / 117871 / 117872), nor a team manager or the other group's coach;
#   * THE MOTHER enters a date: "unio roditelj" until the secretary confirms it; she cannot touch the club's entry (117876);
#     NOTHING of hers is logged (her own child); she reads "who looked at mine" -- never another child's name;
#   * the RSVP list / the attendance sheet's icons (one row per list opened), the list and its EXCEL (logged 'export',
#     audited), the president's log (117878 for the secretary), our admin's COUNTS ONLY;
#   * THE DAILY STEP `medical`: a d30 reminder to a new member's mother (not to the helper), the weekly digest to the
#     secretary and the coaches, once (a second run sends nothing), nothing for a club in setup; the mails;
#   * the person's own export carries the dates and "who looked"; our admin's copy carries none;
#   * A PROC BROKEN ON PURPOSE makes bin/CheckSensitiveProcs.sh fail, and it passes again once restored;
#   * no body in the API log; no proc failed.
#
#   PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh -- bash bin/e2eTask20.sh   # starts the API from dist/ and stops it
#   bash bin/e2eTask20.sh                      # the API already running locally on 5190
#
# * The CODE PROFILE ONLY, MAIL_SEND=0. It WRITES to the local database: accounts e2e20-<run>-*@example.com (one made our
#   admin by SQL), the clubs "E20 <run>" (active) and "E20B <run>" (setup). Files in /tmp/nt20-e2e. Prints PASS / FAIL per
#   check and exits 1 if any failed. It forces the daily step `medical` for TODAY (every active club, as the timer would).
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
LOGLINES=$(wc -l < "${LOG}")
Q(){ MYSQL_PWD="${PASSWORD}" mysql --default-character-set=utf8mb4 -h "${HOSTNAME}" -u "${USER}" "${DATABASE}" "$@"; }
API=http://localhost:5190/api/v1
RUN=$(date +%s)
OUTDIR=/tmp/nt20-e2e; mkdir -p "$OUTDIR"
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
devOf(){ printf '%s' "e2e20-$RUN-$1-0000000000000000000000000000" | cut -c1-36; }
# login <email> <password> <device> [app]: the session's app is what the sensitive-data log records
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"$(devOf $3)\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"${4:-naterenu}\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"${4:-Test}\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
# account <key> <name> <surname> [app]
account(){ signup "$(E $1)" "$PW" "$2" "$3"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1" "${4:-naterenu}"; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
uidOf(){ Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
day(){ node -e 'const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+Number(process.argv[1]));console.log(d.toISOString().slice(0,10))' -- "$1"; }
# YYYY-MM-DD + n months - 1 day, MySQL's way (the last day of a shorter month)
fit(){ node -e 'const [y,m,d]=process.argv[1].split("-").map(Number);const n=Number(process.argv[2]);const t=y*12+(m-1)+n;const ny=Math.floor(t/12),nm=t-ny*12;const last=new Date(Date.UTC(ny,nm+1,0)).getUTCDate();const x=new Date(Date.UTC(ny,nm,Math.min(d,last))-86400000);console.log(x.toISOString().slice(0,10))' -- "$1" "$2"; }
PW='Proba2026x'
E(){ echo "e2e20-$RUN-$1@example.com"; }
YEAR=$(date +%Y); TODAY=$(day 0)
logCount(){ Q -N -e "SELECT COUNT(*) FROM SensitiveAccessLog WHERE ClubID=$A"; }
lastLog(){ Q -N -e "SELECT CONCAT(IFNULL(ByUserID,'-'), ':', ByRole, ':', Action, ':', Context, ':', Subjects, ':', App) FROM SensitiveAccessLog WHERE ClubID=$A ORDER BY LogID DESC LIMIT 1"; }

echo "== run $RUN  (today $TODAY)"
Q -e "DELETE FROM Log4Procedures" 2>/dev/null

echo "== 0. an active club: U11 (Nogomet, 12 months: Luka, Ema, Novi -- joined 10 days ago) and U13 (Futsal, 24 months: Marko); the board, two coaches, a team manager; parents"
req GET /check ""; expect "GET /check" 200
account adm Admin Naš; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm srv; ADM=$TOKEN
account pres Petra Predsjednica srv; PRES=$TOKEN; account taj Tanja Tajnica srv; TAJ=$TOKEN; account blag Bojan Blagajnik srv; BLAG=$TOKEN
account trener Toni Trener; TRENER=$TOKEN; account trener13 Iva Trenerica; TRENER13=$TOKEN; account vod Vedran Voditelj; VOD=$TOKEN
account mama Marta Horvatić; MAMA=$TOKEN; account baka Marija Horvatić; BAKA=$TOKEN; account nmama Nina Novak; NMAMA=$TOKEN
[ -n "$ADM" ] && [ -n "$TAJ" ] && [ -n "$TRENER" ] && [ -n "$MAMA" ] && [ -n "$BAKA" ] && [ -n "$NMAMA" ] && ok "eleven verified accounts (the board in the console's session, the rest in the app's)" || no "accounts"
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E20 $RUN\",\"ShortName\":\"E20 $RUN\",\"Address\":\"Športska 20\",\"PostalCode\":\"42000\",\"City\":\"Varaždin\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"P\",\"Oib\":\"$(oib)\"}"; A=$(j .ClubID)
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"; expect "the secretary" 201
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"; expect "the treasurer" 201
req POST "/clubs/$A/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC12=$(j .SectionID)
req POST "/clubs/$A/sections" "$PRES" '{"Sport":"Futsal","MedicalMonths":24}'; SEC24=$(j .SectionID)
req POST "/clubs/$A/seasons" "$TAJ" "{\"Name\":\"$YEAR\",\"StartDate\":\"$((YEAR-1))-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"
req POST "/clubs/$A/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC12}"; G11=$(j .GroupID)
req POST "/clubs/$A/groups" "$TAJ" "{\"Name\":\"U13\",\"SectionID\":$SEC24}"; G13=$(j .GroupID)
req POST "/clubs/$A/places" "$PRES" '{"Name":"Teren E20","Kind":"field"}'; FIELD=$(j .PlaceID)
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E trener)\",\"Role\":\"coach\",\"GroupIDs\":[$G11]}"; expect "a coach of U11" 201
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E trener13)\",\"Role\":\"coach\",\"GroupIDs\":[$G13]}"; expect "a coach of U13" 201
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E vod)\",\"Role\":\"team_manager\",\"GroupIDs\":[$G11]}"; expect "a team manager of U11" 201
mem(){ req POST "/clubs/$A/members" "$TAJ" "{\"Name\":\"$1\",\"Surname\":\"$2\",\"BirthDate\":\"$3\",\"JoinedDate\":\"$4\",\"GroupIDs\":[$5]}"; j .MemberID; }
LUKA=$(mem Luka Horvatić "$((YEAR-10))-05-05" "$((YEAR-1))-01-10" $G11); EMA=$(mem Ema Kovačić "$((YEAR-10))-06-06" "$((YEAR-1))-01-10" $G11)
NOVI=$(mem Novi Novak "$((YEAR-9))-01-01" "$(day -10)" $G11); MARKO=$(mem Marko Marić "$((YEAR-12))-02-02" "$((YEAR-1))-01-10" $G13)
child(){ req POST /persons/children "$1" "{\"Name\":\"$2\",\"Surname\":\"$3\",\"BirthDate\":\"$4\",\"Relation\":\"mother\"}"; j .PersonID; }
PL=$(child "$MAMA" Luka Horvatić "$((YEAR-10))-05-05"); PN=$(child "$NMAMA" Novi Novak "$((YEAR-9))-01-01")
Q -e "UPDATE ClubMembers SET PersonID=$PL WHERE MemberID=$LUKA; UPDATE ClubMembers SET PersonID=$PN WHERE MemberID=$NOVI;
      INSERT INTO Guardians (ChildPersonID, AdultUserID, Relation, Level) VALUES ($PL, $(uidOf baka), 'grandmother', 'helper');
      INSERT INTO Guardians (ChildPersonID, AdultUserID, Relation, Level) VALUES ($PN, $(uidOf baka), 'grandmother', 'helper');
      UPDATE Clubs SET Status='active' WHERE ClubID=$A;
      UPDATE MemberGroups SET FromDate='$((YEAR-1))-01-10' WHERE MemberID IN ($LUKA, $EMA, $MARKO);"
[ "$LUKA" -gt 0 ] 2>/dev/null && [ "$MARKO" -gt 0 ] 2>/dev/null && [ "$NOVI" -gt 0 ] 2>/dev/null && ok "Luka (his mother; his grandmother a helper), Ema, Novi (new; his mother, the same grandmother) in U11; Marko in U13" || no "members"

echo "== 1. THE INTERVAL, \"FIT UNTIL\", A NEW MEMBER'S GRACE MONTH"
EX=$(day -20)
req POST "/members/$LUKA/medical" "$TAJ" "{\"ExamDate\":\"$EX\",\"GuardianConsent\":1}"
expect "the secretary records Luka's exam: fit until = exam + 12 months - 1 day, valid, confirmed by her" 201 \
  ".result.Created == 1 and .status.Status == \"valid\" and .status.Icon == \"ok\" and .status.FitUntil == \"$(fit $EX 12)\" and .checks[0].EnteredBy == \"staff\" and .checks[0].ConfirmedByName == \"Tanja Tajnica\" and .checks[0].GuardianConsent == 1 and .status.Unconfirmed == 0 and .my.View == \"staff\""
LUKACHECK=$(j '.result.MedicalCheckID')
check "the log: the secretary's 'create', role secretary, from the console (srv)" "$(lastLog)" "$(uidOf taj):secretary:create:check:1:srv"
req POST "/members/$MARKO/medical" "$TAJ" "{\"ExamDate\":\"$EX\",\"GuardianConsent\":1}"
expect "Marko in the 24-month section: fit until = exam + 24 months - 1 day" 201 ".status.FitUntil == \"$(fit $EX 24)\" and .status.Months == 24"
req PUT "/clubs/$A/sections/$SEC24" "$PRES" '{"Sport":"Futsal","MedicalMonths":6}'; expect "the club sets a SHORTER interval for Futsal (its federation's): 6 months" 200
req POST "/members/$MARKO/medical" "$TAJ" "{\"ExamDate\":\"$(day -2)\",\"GuardianConsent\":1}"
expect "the next exam is worked out with 6 months; the latest exam is the current one" 201 ".status.FitUntil == \"$(fit $(day -2) 6)\" and .status.Months == 6 and (.checks | length) == 2 and .checks[0].ExamDate == \"$(day -2)\""
req POST "/members/$EMA/medical" "$TAJ" "{\"ExamDate\":\"$EX\",\"FitUntil\":\"$(day 100)\",\"GuardianConsent\":0}"
expect "Ema's shortened (\"fit until\" 100 days on), the consent form NOT handed in (a minor: the warning)" 201 ".status.FitUntil == \"$(day 100)\" and .checks[0].Shortened == 1 and .status.ConsentMissing == 1"
req POST "/members/$EMA/medical" "$TAJ" "{\"ExamDate\":\"$EX\",\"FitUntil\":\"$(fit $(day -19) 12)\"}"; expectCode "a \"fit until\" LONGER than worked out is refused (117874)" 406 117874
req POST "/members/$EMA/medical" "$TAJ" "{\"ExamDate\":\"$(day 1)\"}"; expectCode "an exam in the future is refused (117873)" 406 117873
req POST "/members/$EMA/medical" "$TAJ" '{"ExamDate":"20.10.2026."}'; expectCode "a day as the DTO wants it (42161)" 406 42161
req POST "/members/$EMA/medical" "$TAJ" "{\"ExamDate\":\"$EX\",\"Diagnosis\":\"astma\"}"; expectCode "no field for a diagnosis: a body that carries one is refused (4041)" 406 4041
req GET "/members/$NOVI/medical" "$TAJ"
expect "Novi, joined 10 days ago, has none yet: 'missing' in his grace month -- potrebna do = joined + 1 month" 200 ".status.Status == \"missing\" and .status.Icon == \"warn\" and .status.DueBy == \"$(node -e 'const [y,m,d]=process.argv[1].split("-").map(Number);const t=y*12+m;const ny=Math.floor(t/12),nm=t-ny*12;const last=new Date(Date.UTC(ny,nm+1,0)).getUTCDate();console.log(new Date(Date.UTC(ny,nm,Math.min(d,last))).toISOString().slice(0,10))' -- "$(day -10)")\" and (.checks | length) == 0"
check "and that look is a 'view' row of the secretary's" "$(lastLog)" "$(uidOf taj):secretary:view:member:1:srv"

echo "== 2. THE COACH'S ROSTER SHOWS THE ICON -- and that look is logged with his role and his app"
N0=$(logCount)
req GET "/medical/groups/$G11" "$TRENER"
expect "the U11 coach: Luka ok, Ema warn-free valid (shortened), Novi warn (potrebna do)" 200 \
  ".my.CanSee == 1 and .my.Role == \"coach\" and ([.members[] | select(.MemberID == $LUKA) | .Icon] == [\"ok\"]) and ([.members[] | select(.MemberID == $NOVI) | \"\(.Status):\(.Icon)\"] == [\"missing:warn\"]) and (.members | length) == 3"
check "the roster's icons are ONE log row (a list opened): coach, 3 members, the app's session" "$(( $(logCount) - N0 )) $(lastLog)" "1 $(uidOf trener):coach:list:roster:3:naterenu"
check "with U11 as the group" "$(Q -N -e "SELECT GroupID FROM SensitiveAccessLog WHERE ClubID=$A ORDER BY LogID DESC LIMIT 1")" "$G11"
check "its subjects are the three on the roster" "$(Q -N -e "SELECT GROUP_CONCAT(MemberID ORDER BY MemberID) FROM SensitiveAccessSubjects WHERE LogID=(SELECT MAX(LogID) FROM SensitiveAccessLog WHERE ClubID=$A)")" "$(echo -e "$LUKA\n$EMA\n$NOVI" | sort -n | paste -sd, -)"
req GET "/members/$LUKA/medical" "$TRENER"; expect "the coach opens Luka's page: the dates (a 'view' row)" 200 ".my.View == \"staff\" and .my.Role == \"coach\" and .status.Status == \"valid\""
check "logged as the coach's view" "$(lastLog)" "$(uidOf trener):coach:view:member:1:naterenu"
check "the answer carries no contact, no OIB, no amount" "$(echo "$BODY" | jq -r '[.. | objects | keys[]] | map(select(test("Oib|Email|Phone|Cents|Address"))) | length')" "0"

echo "== 3. THE TREASURER AND THE GRANDMOTHER GET NOTHING -- nor the team manager or the other group's coach -- and leave no row"
N0=$(logCount)
req GET "/medical/groups/$G11" "$BLAG"; expect "the treasurer's roster: CanSee 0, no members" 200 '.my.CanSee == 0 and (.members | length) == 0'
req GET "/members/$LUKA/medical" "$BLAG"; expectCode "the treasurer on Luka's page: 403 117871" 403 117871
req GET "/clubs/$A/medical" "$BLAG"; expectCode "the treasurer's list: 403 117871" 403 117871
req GET "/medical/groups/$G11" "$VOD"; expect "the team manager's roster: CanSee 0" 200 '.my.CanSee == 0 and (.members | length) == 0'
req GET "/members/$LUKA/medical" "$VOD"; expectCode "the team manager on Luka's page: 403 117871" 403 117871
req GET "/medical/groups/$G11" "$TRENER13"; expect "the U13 coach on U11's roster: CanSee 0" 200 '.my.CanSee == 0'
req GET "/members/$LUKA/medical" "$TRENER13"; expectCode "the U13 coach on Luka's page: 403 117871" 403 117871
req GET "/members/$LUKA/medical" "$BAKA"; expectCode "the GRANDMOTHER (pratnja) on Luka's page: 403 117872" 403 117872
req GET "/members/$LUKA/sensitive-log" "$BAKA"; expectCode "nor who looked (117872)" 403 117872
req GET "/medical/groups/$G11" "$BAKA"; expectCode "nor the roster (no role in the club: 117881)" 403 117881
req GET "/medical/mine" "$BAKA"; expect "her own people: none (a helper's child is not hers to see)" 200 '(.members | length) == 0'
req POST "/members/$LUKA/medical" "$BAKA" "{\"ExamDate\":\"$(day -1)\"}"; expectCode "nor may she enter one (117872)" 403 117872
check "none of that left a row in the log" "$(( $(logCount) - N0 ))" "0"

echo "== 4. THE MOTHER ENTERS A DATE: \"unio roditelj\" until the secretary confirms it -- and nothing of hers is logged"
N0=$(logCount)
req GET "/members/$LUKA/medical" "$MAMA"; expect "the mother reads Luka's dates (the parent's view)" 200 ".my.View == \"parent\" and .my.Role == \"guardian\" and .status.FitUntil == \"$(fit $EX 12)\" and .my.CanWrite == 1"
req POST "/members/$LUKA/medical" "$MAMA" "{\"ExamDate\":\"$(day -3)\",\"GuardianConsent\":1}"
expect "she enters a new exam: entered by a guardian, NOT confirmed" 201 ".checks[0].EnteredBy == \"guardian\" and .checks[0].ConfirmedAt == null and .status.Unconfirmed == 1 and .checks[0].Mine == 1"
MAMACHECK=$(j '.result.MedicalCheckID')
req PUT "/members/$LUKA/medical/$MAMACHECK" "$MAMA" "{\"ExamDate\":\"$(day -4)\",\"GuardianConsent\":1}"; expect "she corrects her own entry (still unconfirmed)" 200 ".checks[0].ExamDate == \"$(day -4)\" and .status.Unconfirmed == 1"
req PUT "/members/$LUKA/medical/$LUKACHECK" "$MAMA" "{\"ExamDate\":\"$(day -5)\"}"; expectCode "but not the club's entry (117876)" 406 117876
req DELETE "/medical/checks/$LUKACHECK" "$MAMA"; expectCode "nor delete it (117876)" 406 117876
req POST "/medical/checks/$MAMACHECK/confirm" "$MAMA"; expectCode "nor confirm her own (only the club confirms: 117876)" 406 117876
check "NO log row for anything the mother did (her own child)" "$(( $(logCount) - N0 ))" "0"
req GET "/medical/groups/$G11" "$TRENER"; expect "the coach's roster shows Luka's entry as 'unio roditelj'" 200 "[.members[] | select(.MemberID == $LUKA) | .Unconfirmed] == [1]"
req GET "/clubs/$A/medical?Status=unconfirmed" "$TAJ"; expect "the secretary's list filtered 'unio roditelj': Luka" 200 "([.members[].MemberID] == [$LUKA]) and .counts.Unconfirmed == 1"
req POST "/medical/checks/$MAMACHECK/confirm" "$TAJ"; expect "the secretary confirms it from the paper" 201 ".status.Unconfirmed == 0 and .checks[0].ConfirmedByName == \"Tanja Tajnica\""
check "logged as her 'change'" "$(lastLog)" "$(uidOf taj):secretary:change:check:1:srv"
req POST "/medical/checks/$MAMACHECK/confirm" "$TAJ"; expectCode "confirming it twice: nothing to confirm (117877)" 406 117877
req PUT "/members/$LUKA/medical/$MAMACHECK" "$MAMA" "{\"ExamDate\":\"$(day -6)\"}"; expectCode "a confirmed entry is the club's now: the mother cannot change it (117876)" 406 117876
req GET /medical/mine "$MAMA"; expect "her Početna: Luka's status, valid" 200 "[.members[] | select(.MemberID == $LUKA) | .Status] == [\"valid\"]"

echo "== 5. \"WHO LOOKED AT MINE\": the mother sees each look at Luka's data -- who, as what, from where -- and no other child's name"
req GET "/members/$LUKA/sensitive-log" "$MAMA"
expect "the secretary's create / view / change and the coach's roster and view are there, with their roles" 200 \
  "([.rows[] | \"\(.ByRole):\(.Action):\(.Context)\"] | index(\"coach:list:roster\") != null) and ([.rows[] | \"\(.ByRole):\(.Action)\"] | index(\"secretary:create\") != null) and ([.rows[] | \"\(.ByRole):\(.Action)\"] | index(\"secretary:change\") != null) and ([.rows[] | .ByName] | index(\"Toni Trener\") != null)"
check "a roster's row names the group, not who else was on it" "$(echo "$BODY" | jq -r '[.rows[] | select(.Context == "roster") | .GroupName] | unique | join(",")') $(echo "$BODY" | grep -c 'Kovačić\|Novak')" "U11 0"
check "and says from which app" "$(echo "$BODY" | jq -r '[.rows[].App] | unique | join(",")')" "naterenu,srv"
req GET "/members/$EMA/sensitive-log" "$MAMA"; expectCode "Ema's is not hers (117501)" 403 117501

echo "== 6. THE RSVP LIST AND THE ATTENDANCE SHEET: the same icons, one row per list opened"
req POST "/clubs/$A/events" "$TRENER" "{\"Kind\":\"training\",\"GroupIDs\":[$G11],\"PlaceID\":$FIELD,\"StartLocal\":\"$TODAY 17:00\",\"EndLocal\":\"$TODAY 18:30\",\"RsvpOn\":1}"; EV=$(j .EventID)
N0=$(logCount)
req GET "/medical/events/$EV?Date=$TODAY" "$TRENER"; expect "today's training: the three U11 players with their icons" 200 "(.members | length) == 3 and .my.CanSee == 1"
check "one 'occurrence' row with the event and the day" "$(( $(logCount) - N0 )) $(Q -N -e "SELECT CONCAT(Action, ':', Context, ':', EventID, ':', OccurDate, ':', Subjects) FROM SensitiveAccessLog WHERE ClubID=$A ORDER BY LogID DESC LIMIT 1")" "1 list:occurrence:$EV:$TODAY:3"
req PUT "/events/$EV/attendance" "$TRENER" "{\"Date\":\"$TODAY\",\"Marks\":[{\"MemberID\":$MARKO,\"Status\":\"present\",\"Guest\":1}]}"; expect "Marko (U13) comes as a guest" 200 '.results[0].Result == "new"'
req GET "/medical/events/$EV?Date=$TODAY" "$TRENER"; expect "the U11 coach's sheet: Marko is not his group's -- no icon for him" 200 "([.members[].MemberID] | index($MARKO)) == null"
req GET "/medical/events/$EV?Date=$TODAY" "$TAJ"; expect "the secretary's: Marko's icon too" 200 "([.members[].MemberID] | index($MARKO)) != null"
req GET "/medical/events/$EV?Date=$TODAY" "$BLAG"; expect "the treasurer's: CanSee 0" 200 '.my.CanSee == 0'
req GET "/medical/events/$EV?Date=$(day 1)" "$TRENER"; expectCode "a day the event does not happen (117707)" 406 117707

echo "== 7. THE LIST, ITS EXCEL, THE PRESIDENT'S LOG, OUR ADMIN'S COUNTS"
req GET "/clubs/$A/medical" "$TAJ"
expect "the secretary's list: four members -- valid, Novi missing (in grace), the counts" 200 ".counts.Total == 4 and .counts.Missing == 1 and .counts.InGrace == 1 and .counts.ConsentMissing == 1 and (.members | length) == 4 and (.groups | map(.Name) | sort) == [\"U11\", \"U13\"]"
check "logged as 'list' with 4 subjects" "$(lastLog)" "$(uidOf taj):secretary:list:list:4:srv"
req GET "/clubs/$A/medical?GroupID=$G13" "$TRENER"; expectCode "the U11 coach asks for U13 (117881)" 403 117881
req GET "/clubs/$A/medical" "$TRENER"; expect "the U11 coach's list: his group only" 200 "(.members | length) == 3 and (.groups | map(.Name)) == [\"U11\"]"
curl -s -o "$OUTDIR/medical.xlsx" -D "$OUTDIR/medical.h" "$API/clubs/$A/medical/export?GroupID=$G11" -H "Authorization: Bearer $PRES"
check "the president's Excel of U11: a real .xlsx, X-Rows 3" "$(unzip -p "$OUTDIR/medical.xlsx" xl/worksheets/sheet1.xml 2>/dev/null | grep -c 'sheetData') $(grep -i '^x-rows' "$OUTDIR/medical.h" | tr -d '\r' | awk '{print $2}')" "1 3"
check "logged as the president's 'export' and audited (medical.export)" "$(lastLog) $(Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Action='medical.export' AND TargetType='club' AND TargetID=$A AND Result=1")" "$(uidOf pres):president:export:export:3:srv 1"
check "the file carries dates only: no address, no OIB column" "$(unzip -p "$OUTDIR/medical.xlsx" xl/sharedStrings.xml 2>/dev/null | grep -c 'Adresa\|OIB')" "0"
req GET "/clubs/$A/sensitive-log?From=$(day -1)&To=$TODAY" "$PRES"
expect "the president reads the club's log: the secretary's and the coach's rows, the people" 200 \
  "(.rows | length) >= 10 and ([.people[] | select(.ByRole == \"coach\") | .ByName] | index(\"Toni Trener\") != null) and ([.rows[] | select(.Context == \"roster\") | .Names | length] | max) == 3"
req GET "/clubs/$A/sensitive-log?From=$(day -1)&To=$TODAY&MemberID=$NOVI" "$PRES"; expect "filtered by Novi: only the rows that covered him" 200 "(.rows | length) >= 1 and ([.rows[] | .Names | map(.MemberID) | index($NOVI)] | all(. != null))"
req GET "/clubs/$A/sensitive-log?From=$(day -1)&To=$TODAY" "$TAJ"; expectCode "the secretary does not read the log (117878)" 403 117878
req GET "/clubs/$A/sensitive-log?From=$((YEAR-2))-01-01&To=$TODAY" "$PRES"; expectCode "a window of over a year (117883)" 406 117883
req GET "/medical/admin/clubs/$A" "$ADM"; expect "our admin: counts per month, kind and action -- no name" 200 ".totals.Rows >= 10 and ([.. | objects | keys[]] | map(select(test(\"Name|Member|Exam|Fit\"))) | length) == 0"
req GET "/members/$LUKA/medical" "$ADM"; expectCode "our admin opens no member's medical data (117501)" 403 117501
req GET "/medical/admin/clubs/$A" "$PRES"; expectCode "the counts route is our admin's (115203)" 406 115203

echo "== 8. THE DAILY STEP \`medical\`: the reminder to Novi's mother (d30: he needs one in about 20 days), the digest; once; nothing in setup"
NOTIF0=$(Q -N -e "SELECT IFNULL(MAX(NotificationID),0) FROM Notifications"); MAIL0=$(Q -N -e "SELECT IFNULL(MAX(MailLogID),0) FROM MailLog")
Q -e "DELETE FROM JobRuns WHERE JobKey='medical' AND RunDate='$TODAY'" 2>/dev/null
req POST /admin/jobs/run "$ADM" '{"Step":"medical"}'; expect "the step runs for today" 201 '.Status == "done" and .Claimed == 1'
check "Novi's MOTHER got the d30 reminder (the grandmother, a helper, did not)" "$(Q -N -e "SELECT IFNULL(GROUP_CONCAT(CONCAT(UserID, ':', Kind) ORDER BY UserID), '-') FROM MedicalReminders WHERE ClubID=$A AND MemberID=$NOVI")" "$(uidOf nmama):d30"
check "as an alert in her language: 'potrebna do'" "$(Q -N -e "SELECT Message LIKE 'Liječnička svjedodžba – Novi Novak (E20 $RUN): potrebna do %' FROM Notifications WHERE NotificationID > $NOTIF0 AND UserID=$(uidOf nmama) AND Type='medical_reminder'")" "1"
check "and a mail (kind medical_reminder)" "$(Q -N -e "SELECT COUNT(*) FROM MailLog WHERE MailLogID > $MAIL0 AND Kind='medical_reminder' AND ToMail='$(E nmama)'")" "1"
check "the weekly digest to the secretary (the club) and to the U11 coach (his groups) -- counts only" "$(Q -N -e "SELECT GROUP_CONCAT(UserID ORDER BY UserID) FROM MedicalReminders WHERE ClubID=$A AND Kind='digest'")" "$(echo -e "$(uidOf taj)\n$(uidOf trener)" | sort -n | paste -sd, -)"
check "its text: counts, no name" "$(Q -N -e "SELECT Message FROM Notifications WHERE NotificationID > $NOTIF0 AND UserID=$(uidOf taj) AND Type='medical_digest'")" "Liječničke svjedodžbe – E20 $RUN: nema je 1."
check "its mail names nobody" "$(Q -N -e "SELECT COUNT(*) FROM MailLog WHERE MailLogID > $MAIL0 AND Kind='medical_digest' AND ToMail='$(E taj)' AND BodyText NOT LIKE '%Novi%' AND BodyText NOT LIKE '%Luka%'")" "1"
Q -e "DELETE FROM JobRuns WHERE JobKey='medical' AND RunDate='$TODAY'" 2>/dev/null
req POST /admin/jobs/run "$ADM" '{"Step":"medical"}'
check "run again: nothing new (once per step)" "$(Q -N -e "SELECT COUNT(*) FROM MedicalReminders WHERE ClubID=$A")" "3"
# a club in SETUP with a member whose certificate runs out in 5 days: nothing, by SQL for that club alone
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Klub E20B $RUN\",\"ShortName\":\"E20B $RUN\",\"Address\":\"Ulica 1\",\"PostalCode\":\"42000\",\"City\":\"Varaždin\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"P\",\"Oib\":\"$(oib)\"}"; B=$(j .ClubID)
Q -e "INSERT INTO ClubMembers (ClubID, MemberNo, Name, Surname, JoinedDate, PersonID) VALUES ($B, 1, 'Setup', 'Dijete', '$((YEAR-1))-01-01', $PL);
      INSERT INTO MedicalChecks (ClubID, MemberID, ExamDate, FitUntil, IntervalMonths, EnteredBy, EnteredRole) VALUES ($B, LAST_INSERT_ID(), '$(day -360)', '$(day 5)', 12, 'staff', 'secretary');"
Q -e "CALL MedicalRemindersRun('$TODAY', $B)" > /dev/null
check "a club in SETUP sends nothing (status $(Q -N -e "SELECT Status FROM Clubs WHERE ClubID=$B"))" "$(Q -N -e "SELECT COUNT(*) FROM MedicalReminders WHERE ClubID=$B")" "0"
Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$B"; Q -e "CALL MedicalRemindersRun('$TODAY', $B)" > /dev/null
check "the same club once ACTIVE: the d7 reminder to the child's mother" "$(Q -N -e "SELECT GROUP_CONCAT(CONCAT(UserID, ':', Kind)) FROM MedicalReminders WHERE ClubID=$B AND MemberID > 0")" "$(uidOf mama):d7"

echo "== 9. DELETE, THE EXPORT OF AN ACCOUNT, NOTHING IN THE LOG FILES"
req POST "/members/$EMA/medical" "$TAJ" "{\"ExamDate\":\"$(day -1)\",\"GuardianConsent\":1}"; WRONG=$(j '.result.MedicalCheckID')
req DELETE "/medical/checks/$WRONG" "$TAJ"; expect "an exam recorded by mistake goes" 200 "([.checks[].MedicalCheckID] | index($WRONG)) == null"
check "logged as the secretary's 'delete'" "$(lastLog)" "$(uidOf taj):secretary:delete:check:1:srv"
req GET /user/export/me "$MAMA"
expect "the mother's own export: Luka's exams with dates and who looked at his data" 200 \
  "([.data.medicalChecksOfYours[]? | select(.Member == \"Luka\") | .ExamDate] | length) == 2 and ([.data.sensitiveAccessToYours[]? | .ByRole] | index(\"coach\") != null)"
req GET /user/export/me "$TAJ"
expect "the secretary's: the exams she entered (no member, no date) and the looks she made (no names)" 200 \
  "(.data.medicalChecksEnteredByYou | length) >= 4 and ([.data.medicalChecksEnteredByYou[] | keys[]] | map(select(test(\"Exam|Fit|Member\"))) | length) == 0 and (.data.sensitiveAccessByYou | length) >= 5"
req POST /user/reauth "$ADM" "{\"Password\":\"$PW\"}"; PROOF=$(j '.ReauthProof // empty')
OUT=$(curl -s "$API/user/admin/$(uidOf mama)/export" -H "Authorization: Bearer $ADM" -H "X-Reauth-Proof: $PROOF"); BODY=$OUT; STATUS=200
check "our admin's copy of the mother's account: no health data, the note instead" "$(echo "$OUT" | jq -r '[(.data.medicalChecksOfYours // [] | length), (.data.sensitiveAccessToYours // [] | length), (.data.sensitiveDataWithheld | length)] | join(",")')" "0,0,1"
NEW=$(tail -n +$((LOGLINES+1)) "${LOG}")
check "no exam date from a request body and no body in the API log" "$(echo "$NEW" | grep -c "\"ExamDate\"\|GuardianConsent\|\"Diagnosis\"")" "0"

echo "== 10. A PROC BROKEN ON PURPOSE: bin/CheckSensitiveProcs.sh fails, then passes once restored"
F=mysql/proc/Medical/MedicalGroupStatus.sql
cp "$F" "$OUTDIR/MedicalGroupStatus.sql.bak"
trap 'cp "$OUTDIR/MedicalGroupStatus.sql.bak" "$F"' EXIT
sed -i '' '/CALL `SensitiveAccessLogAdd`/d' "$F"
OUT=$(bash bin/CheckSensitiveProcs.sh 2>&1); RC=$?
check "the log call removed from MedicalGroupStatus: the check FAILS and names it" "$RC $(echo "$OUT" | grep -c 'MedicalGroupStatus: FAIL')" "1 1"
cp "$OUTDIR/MedicalGroupStatus.sql.bak" "$F"; trap - EXIT
OUT=$(bash bin/CheckSensitiveProcs.sh 2>&1); RC=$?
check "restored: the check passes" "$RC $(echo "$OUT" | grep -c 'CheckSensitiveProcs: OK')" "0 1"
check "the file is exactly as it was" "$(cmp -s "$F" "$OUTDIR/MedicalGroupStatus.sql.bak" && echo same)" "same"

check "no proc failed (Log4Procedures)" "$(Q -N -e "SELECT COUNT(*) FROM Log4Procedures")" "0"
echo
echo "== $PASSES passed, $FAILS failed"
[ "$FAILS" -eq 0 ] || exit 1
