#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 21 (docs/PLAN.md §4.12, §4.13, §5.8; tasks/21-*): THE COACH REGISTER AND CRIMINAL-RECORD
# CERTIFICATES, through the API, on a THROW-AWAY club (repeatable):
#   * THE COACH REGISTER: the president writes a coach's profile; A LEVEL 1 COACH ALONE ON U11 RAISES THE WARNING (and
#     pedagogical competences / a second coach take it away), "not in the register", a licence running out, no check; THE
#     WARNINGS BLOCK NOTHING; the group's page shows them to the board only; the coach sees his own profile and PROPOSES a
#     change, the secretary accepts it; the treasurer gets nothing;
#   * CRIMINAL-RECORD CHECKS: THE SECRETARY GETS "NOT FOUND" (117891) UNTIL THE SWITCH IS ON (and turning it on needs the
#     step-up), the treasurer / a coach / our admin get nothing; THE PRESIDENT RECORDS A CHECK AFTER THE STEP-UP (46901
#     without it) -- dates and "clear" only, the next check worked out --; the refusals (117896-117899); every look and
#     change a row in the sensitive-data log with the role and the app, the person as the subject;
#   * the president adds a VOLUNTEER (a mother, as a driver): she needs a check too;
#   * A BAN: "ne smije raditi s djecom" -- the coach leaves U11 and U13 (not the seniors) AND THEIR CONVERSATIONS IN THE SAME
#     CALL, the three dates open (+3 / +8 / +30), nobody can put him back (117895); a step marked; the coach sees WHO LOOKED
#     at his record; the daily step's reminders carry counts only (and a step's day), once; the ban lifted (audited): the
#     chats follow the roles again, the groups by hand;
#   * OUR ADMIN SEES NONE OF IT (117001; counts only); the exports; no body in the API log; no proc failed.
#
#   PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh -- bash bin/e2eTask21.sh   # starts the API from dist/ and stops it
#   bash bin/e2eTask21.sh                      # the API already running locally on 5190
#
# * The CODE PROFILE ONLY, MAIL_SEND=0. It WRITES to the local database: accounts e2e21-<run>-*@example.com (one made our
#   admin by SQL), the club "E21 <run>" (active). Prints PASS / FAIL per check and exits 1 if any failed.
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
LOGLINES=$(wc -l < "${LOG}")
Q(){ MYSQL_PWD="${PASSWORD}" mysql --default-character-set=utf8mb4 -h "${HOSTNAME}" -u "${USER}" "${DATABASE}" "$@"; }
API=http://localhost:5190/api/v1
RUN=$(date +%s)
FAILS=0; PASSES=0
ok(){ PASSES=$((PASSES+1)); echo "PASS  $1"; }
no(){ FAILS=$((FAILS+1)); echo "FAIL  $1  -- got: ${STATUS} ${BODY:0:700}"; }
req(){ local m=$1 p=$2 t=$3 b=$4; local out
  if [ -n "$b" ]; then out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H 'Content-Type: application/json' ${t:+-H "Authorization: Bearer $t"} --data "$b")
  else out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" ${t:+-H "Authorization: Bearer $t"}); fi
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
# reqP <method> <path> <token> <proof> [body]: with the step-up proof in X-Reauth-Proof
reqP(){ local m=$1 p=$2 t=$3 pr=$4 b=$5; local out
  if [ -n "$b" ]; then out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H 'Content-Type: application/json' -H "Authorization: Bearer $t" -H "X-Reauth-Proof: $pr" --data "$b")
  else out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H "Authorization: Bearer $t" -H "X-Reauth-Proof: $pr"); fi
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
expect(){ if [ "$STATUS" = "$2" ] && { [ -z "$3" ] || [ "$(echo "$BODY" | jq -r "$3" 2>/dev/null)" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
expectCode(){ if [ "$STATUS" = "$2" ] && echo "$BODY" | grep -q "$3"; then ok "$1"; else no "$1 (want $2 $3)"; fi; }
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
devOf(){ printf '%s' "e2e21-$RUN-$1-0000000000000000000000000000" | cut -c1-36; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"$(devOf $3)\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"${4:-naterenu}\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"${4:-Test}\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
account(){ signup "$(E $1)" "$PW" "$2" "$3"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1" "${4:-naterenu}"; }
proof(){ req POST /user/reauth "$1" "{\"Password\":\"$PW\"}"; j '.ReauthProof // empty'; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
uidOf(){ Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
day(){ node -e 'const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+Number(process.argv[1]));console.log(d.toISOString().slice(0,10))' -- "$1"; }
plusMonths(){ node -e 'const [y,m,d]=process.argv[1].split("-").map(Number);const n=Number(process.argv[2]);const t=y*12+(m-1)+n;const ny=Math.floor(t/12),nm=t-ny*12;const last=new Date(Date.UTC(ny,nm+1,0)).getUTCDate();console.log(new Date(Date.UTC(ny,nm,Math.min(d,last))).toISOString().slice(0,10))' -- "$1" "$2"; }
PW='Proba2026x'
E(){ echo "e2e21-$RUN-$1@example.com"; }
YEAR=$(date +%Y); TODAY=$(day 0)
logCount(){ Q -N -e "SELECT COUNT(*) FROM SensitiveAccessLog WHERE ClubID=$A AND Kind='background'"; }
lastLog(){ Q -N -e "SELECT CONCAT(IFNULL(ByUserID,'-'), ':', ByRole, ':', Kind, ':', Action, ':', Context, ':', Subjects, ':', App) FROM SensitiveAccessLog WHERE ClubID=$A ORDER BY LogID DESC LIMIT 1"; }
inMinorChats(){ Q -N -e "SELECT COUNT(*) FROM ConversationMembers cm JOIN Conversations c ON c.ConversationID=cm.ConversationID WHERE c.ClubID=$A AND c.HasMinors=1 AND cm.UserID=$1 AND cm.LeftAt IS NULL"; }
coachGroups(){ Q -N -e "SELECT IFNULL(GROUP_CONCAT(g.Name ORDER BY g.Name), '') FROM GroupCoaches gc JOIN ClubRoles r ON r.ClubRoleID=gc.ClubRoleID JOIN ClubGroups g ON g.GroupID=gc.GroupID WHERE r.ClubID=$A AND r.UserID=$1"; }

echo "== run $RUN  (today $TODAY)"
Q -e "DELETE FROM Log4Procedures" 2>/dev/null

echo "== 0. an active club: U11 and U13 (minors), Seniori (adults); the board, two coaches, a team manager, a mother"
req GET /check ""; expect "GET /check" 200
account adm Admin Naš; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm srv; ADM=$TOKEN
account pres Petra Predsjednica srv; PRES=$TOKEN; account taj Tanja Tajnica srv; TAJ=$TOKEN; account blag Bojan Blagajnik srv; BLAG=$TOKEN
account trener Toni Trener; TRENER=$TOKEN; account trener13 Iva Trenerica; TRENER13=$TOKEN; account vod Vedran Voditelj; VOD=$TOKEN
account mama Marta Vozačić; MAMA=$TOKEN
[ -n "$ADM" ] && [ -n "$PRES" ] && [ -n "$TAJ" ] && [ -n "$TRENER" ] && [ -n "$MAMA" ] && ok "nine verified accounts (the board in the console's session, the rest in the app's)" || no "accounts"
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E21 $RUN\",\"ShortName\":\"E21 $RUN\",\"Address\":\"Športska 21\",\"PostalCode\":\"42000\",\"City\":\"Varaždin\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"P\",\"Oib\":\"$(oib)\"}"; A=$(j .ClubID)
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"; expect "the secretary" 201
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"; expect "the treasurer" 201
req POST "/clubs/$A/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$A/seasons" "$TAJ" "{\"Name\":\"$YEAR\",\"StartDate\":\"$((YEAR-1))-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"
req POST "/clubs/$A/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; G11=$(j .GroupID)
req POST "/clubs/$A/groups" "$TAJ" "{\"Name\":\"U13\",\"SectionID\":$SEC}"; G13=$(j .GroupID)
req POST "/clubs/$A/groups" "$TAJ" "{\"Name\":\"Seniori\",\"SectionID\":$SEC}"; GSEN=$(j .GroupID)
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E trener)\",\"Role\":\"coach\",\"GroupIDs\":[$G11,$GSEN]}"; expect "Toni: the coach of U11 and of the seniors" 201
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E trener13)\",\"Role\":\"coach\",\"GroupIDs\":[$G13]}"; expect "Iva: the coach of U13" 201
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E vod)\",\"Role\":\"team_manager\",\"GroupIDs\":[$G11]}"; expect "Vedran: U11's team manager" 201
mem(){ req POST "/clubs/$A/members" "$TAJ" "{\"Name\":\"$1\",\"Surname\":\"$2\",\"BirthDate\":\"$3\",\"JoinedDate\":\"$((YEAR-1))-01-10\",\"GroupIDs\":[$4]}"; j .MemberID; }
LUKA=$(mem Luka Vozačić "$((YEAR-10))-05-05" $G11); EMA=$(mem Ema Kovačić "$((YEAR-10))-06-06" $G11)
MARKO=$(mem Marko Marić "$((YEAR-12))-02-02" $G13); SENIOR=$(mem Ivo Senior "1990-02-02" $GSEN)
PL=$(req POST /persons/children "$MAMA" "{\"Name\":\"Luka\",\"Surname\":\"Vozačić\",\"BirthDate\":\"$((YEAR-10))-05-05\",\"Relation\":\"mother\"}"; j .PersonID)
Q -e "UPDATE ClubMembers SET PersonID=$PL WHERE MemberID=$LUKA; UPDATE Clubs SET Status='active' WHERE ClubID=$A;"
Q -N -e "CALL ChatRosterSync($A)" > /dev/null
TONI=$(uidOf trener); IVA=$(uidOf trener13); VED=$(uidOf vod); MARTA=$(uidOf mama); PETRA=$(uidOf pres); TANJA=$(uidOf taj)
TONIROLE=$(Q -N -e "SELECT ClubRoleID FROM ClubRoles WHERE ClubID=$A AND UserID=$TONI AND Role='coach'")
[ "$LUKA" -gt 0 ] 2>/dev/null && [ "$SENIOR" -gt 0 ] 2>/dev/null && [ -n "$TONIROLE" ] && ok "Luka (Marta's son) and Ema in U11, Marko in U13, an adult in the seniors; the club active" || no "members"
check "Toni is in U11's conversations (a group with minors) before anything happens" "$( [ "$(inMinorChats $TONI)" -ge 1 ] && echo yes)" "yes"

echo "== 1. THE COACH REGISTER: the president writes Toni's profile -- level 1, in the register, no pedagogical competences, no mentor"
req PUT "/clubs/$A/coaches/$TONI" "$PRES" '{"Level":1,"InRegister":1,"RegisterNumber":"RSK-2026-0042","Pedagogical":0,"HasContract":1,"ContractFrom":"2025-09-01","BirthDate":"1995-04-04"}'
expect "the profile is saved: level 1, in the register, a contract" 200 ".profile.Level == 1 and .profile.InRegister == 1 and .profile.RegisterNumber == \"RSK-2026-0042\" and .profile.HasContract == 1 and .my.CanWrite == 1"
req GET "/clubs/$A/coaches" "$TAJ"
expect "A LEVEL 1 COACH ALONE ON U11 RAISES THE WARNING (the team manager is not a second coach)" 200 \
  "([.warnings[] | select(.Kind == \"level1Alone\" and .UserID == $TONI and .GroupID == $G11)] | length) == 1"
check "and not on the seniors (no under-16s there)" "$(j "[.warnings[] | select(.Kind == \"level1Alone\" and .GroupID == $GSEN)] | length")" "0"
check "no criminal-record check: Toni (U11), Vedran (U11's team manager), Iva (U13) -- not the seniors" "$(j "[.warnings[] | select(.Kind == \"noCheck\") | \"\(.UserID):\(.GroupID)\"] | sort | join(\",\")")" "$(echo -e "$TONI:$G11\n$VED:$G11\n$IVA:$G13" | sort | paste -sd, -)"
check "Iva has no profile: \"not in the register\" -- not entered (Unknown)" "$(j "[.warnings[] | select(.Kind == \"notInRegister\" and .UserID == $IVA) | .Unknown] | join(\",\")")" "1"
check "the groups: U11 and U13 with minors and under-16s, the seniors none" "$(j "[.groups[] | \"\(.Name):\(.Minors)\(.Under16)\"] | join(\",\")")" "Seniori:00,U11:11,U13:11"
req PUT "/clubs/$A/coaches/$IVA" "$TAJ" "{\"Level\":3,\"InRegister\":1,\"LicenceNumber\":\"HNS-B-77\",\"LicenceValidUntil\":\"$(day 30)\",\"Pedagogical\":1}"
expect "the secretary writes Iva's: level 3, a licence that runs out in 30 days" 200 ".profile.LicenceDaysLeft == 30"
req GET "/clubs/$A/coaches" "$PRES"
check "the licence warning (within 60 days); her register warning gone" "$(j "[.warnings[] | select(.UserID == $IVA) | .Kind] | sort | join(\",\")")" "licence,noCheck"
req PUT "/clubs/$A/coaches/$TONI" "$PRES" '{"MentorName":"Iva Trenerica","MentorLevel":2}'; expectCode "a mentor below level 3 is refused (117911)" 406 117911
req PUT "/clubs/$A/coaches/$TONI" "$PRES" '{"Level":6}'; expectCode "a level outside 1-5 is refused by the DTO (42167)" 406 42167
req PUT "/clubs/$A/coaches/$TONI" "$PRES" '{"Pedagogical":1}'; expect "with pedagogical competences ..." 200
req GET "/clubs/$A/coaches" "$PRES"; check "... the level-1 warning goes" "$(j "[.warnings[] | select(.Kind == \"level1Alone\")] | length")" "0"
req PUT "/clubs/$A/coaches/$TONI" "$PRES" '{"Pedagogical":0}'; expect "and back (the warning returns)" 200 "([.warnings[] | select(.Kind == \"level1Alone\")] | length) == 1"
req PUT "/clubs/roles/$TONIROLE/groups" "$TAJ" "{\"GroupIDs\":[$G11,$G13,$GSEN]}"
expect "THE WARNINGS BLOCK NOTHING: Toni is assigned to U13 too, warnings and all" 200 ".GroupIDs == \"$(echo -e "$G11\n$G13\n$GSEN" | sort -n | paste -sd, -)\""
req GET "/coaches/groups/$G11/warnings" "$TAJ"; expect "the group's page: the secretary sees U11's warnings" 200 ".my.CanSee == 1 and (.warnings | length) >= 3"
req GET "/coaches/groups/$G11/warnings" "$TRENER"; expect "the coach does not (CanSee 0, no rows)" 200 ".my.CanSee == 0 and (.warnings | length) == 0"
req GET "/clubs/$A/coaches" "$BLAG"; expectCode "the treasurer: the register is the board's (117909, a 403)" 403 117909
req GET "/clubs/$A/coach-profile" "$TRENER"
expect "Toni sees HIS OWN profile and his own warnings only" 200 ".profile.Level == 1 and .my.Self == 1 and .my.CanPropose == 1 and ([.warnings[].Kind] | index(\"level1Alone\") != null) and ([.warnings[] | select(.GroupID == null)] | length) == 0"
req GET "/clubs/$A/coaches/$IVA" "$TRENER"; expectCode "not another coach's (117904)" 403 117904
req POST "/clubs/$A/coach-profile/proposals" "$TRENER" '{"MentorName":"Iva Trenerica","MentorLevel":3,"TrainingHours":24,"TrainingFrom":"2025-01-01"}'
expect "Toni PROPOSES a mentor of level 3 and his training hours" 201 ".proposal.Status == \"open\""
PROP=$(j .proposal.ProposalID)
check "the president and the secretary get the alert coach_proposal" "$(Q -N -e "SELECT GROUP_CONCAT(UserID ORDER BY UserID) FROM Notifications WHERE Type='coach_proposal' AND RefID=$A")" "$(echo -e "$PETRA\n$TANJA" | sort -n | paste -sd, -)"
req POST "/clubs/$A/coach-profile/proposals" "$BLAG" '{"Level":5}'; expectCode "the treasurer proposes nothing (117906)" 403 117906
req POST "/coach-proposals/$PROP/decide" "$TAJ" '{"Accept":1}'
expect "the secretary ACCEPTS: the fields are written; with a mentor of level 3 the level-1 warning goes" 201 \
  ".result.Status == \"accepted\" and .profile.MentorLevel == 3 and .profile.TrainingHours == 24 and ([.warnings[] | select(.Kind == \"level1Alone\")] | length) == 0"
req POST "/coach-proposals/$PROP/decide" "$TAJ" '{"Accept":0}'; expectCode "decided once (117908)" 406 117908
check "Toni gets the answer (coach_proposal_decided)" "$(Q -N -e "SELECT COUNT(*) FROM Notifications WHERE Type='coach_proposal_decided' AND UserID=$TONI AND RefID=$A")" "1"
check "the profile writes are audited (coach.profile, coach.proposal)" "$(Q -N -e "SELECT COUNT(DISTINCT Action) FROM AdminActions WHERE Action IN ('coach.profile','coach.proposal') AND Result=1 AND DateLC >= NOW() - INTERVAL 1 HOUR AND JSON_EXTRACT(Details, '\$.clubID') = $A")" "2"
check "the coach register leaves no row in the sensitive-data log (it holds no criminal-record data)" "$(logCount)" "0"

echo "== 2. WHO SEES CRIMINAL-RECORD DATA: the president; THE SECRETARY GETS 'NOT FOUND' UNTIL THE SWITCH IS ON"
req GET "/clubs/$A/background" "$TAJ"; expectCode "the secretary: \"not found\" (117891, a 403)" 403 117891
req GET "/clubs/$A/background" "$BLAG"; expectCode "the treasurer: \"not found\"" 403 117891
req GET "/clubs/$A/background" "$TRENER"; expectCode "a coach: \"not found\" (his own record is /background/mine)" 403 117891
req GET "/clubs/$A/background" "$ADM"; expectCode "OUR ADMIN: no club, nothing (117001)" 403 117001
check "none of the refusals left a log row" "$(logCount)" "0"
req GET "/clubs/$A/background" "$PRES"
expect "the president: Toni, Vedran and Iva need a check (coaches / team manager of groups with minors), all missing" 200 \
  ".my.Role == \"president\" and .my.CanBan == 1 and .counts.Total == 3 and .counts.Missing == 3 and ([.people[] | select(.Why != \"former\") | .UserID] | sort | join(\",\")) == \"$(echo -e "$TONI\n$IVA\n$VED" | sort -n | paste -sd, -)\""
check "THAT LOOK IS IN THE LOG: the president's list from the console, its three people the subjects" "$(lastLog)" "$PETRA:president:background:list:list:3:srv"
check "the subjects are the PERSONS (no member record)" "$(Q -N -e "SELECT CONCAT(COUNT(*), ':', SUM(MemberID IS NULL)) FROM SensitiveAccessSubjects WHERE LogID=(SELECT MAX(LogID) FROM SensitiveAccessLog WHERE ClubID=$A)")" "3:3"
check "the answer carries no contact and no OIB" "$(echo "$BODY" | jq -r '[.. | objects | keys[]] | map(select(test("Oib|Email|Phone|Address"))) | length')" "0"

echo "== 3. THE PRESIDENT RECORDS A CHECK -- AFTER THE STEP-UP; only dates and \"clear\""
N0=$(logCount)
req POST "/clubs/$A/background/checks" "$PRES" "{\"UserID\":$TONI,\"ConsentOn\":\"$(day -20)\",\"RequestedOn\":\"$(day -19)\",\"IssuedOn\":\"$(day -10)\",\"Clear\":1}"
expectCode "without the step-up: refused (46901)" 406 46901
check "... and nothing written, nothing logged" "$(Q -N -e "SELECT COUNT(*) FROM BackgroundChecks WHERE ClubID=$A"):$(logCount)" "0:$N0"
PROOF=$(proof "$PRES")
reqP POST "/clubs/$A/background/checks" "$PRES" "$PROOF" "{\"UserID\":$TONI,\"ConsentOn\":\"$(day -20)\",\"RequestedOn\":\"$(day -19)\",\"IssuedOn\":\"$(day -10)\",\"Clear\":1}"
expect "with the step-up: recorded -- the next check = issued + 12 months, the status valid" 201 \
  ".result.Created == 1 and .checks[0].NextCheckOn == \"$(plusMonths $(day -10) 12)\" and .checks[0].Clear == 1 and .status.Status == \"valid\" and .checks[0].EnteredRole == \"president\""
TONICHECK=$(j .result.BackgroundCheckID)
check "logged: the president's 'create' of a check, Toni the subject, from the console" "$(lastLog)" "$PETRA:president:background:create:check:1:srv"
check "the check is ONLY DATES AND CLEAR (no other column holds anything)" "$(Q -N -e "SELECT CONCAT_WS('|', ConsentOn, RequestedOn, IssuedOn, Clear, NextCheckOn, PersonName) FROM BackgroundChecks WHERE BackgroundCheckID=$TONICHECK")" "$(day -20)|$(day -19)|$(day -10)|1|$(plusMonths $(day -10) 12)|Toni Trener"
reqP POST "/clubs/$A/background/checks" "$PRES" "$PROOF" "{\"UserID\":$VED,\"IssuedOn\":\"$(day -3)\"}"; expectCode "issued but not \"clear\": refused -- a ban instead (117897)" 406 117897
reqP POST "/clubs/$A/background/checks" "$PRES" "$PROOF" "{\"UserID\":$VED,\"RequestedOn\":\"$(day -3)\"}"; expectCode "requested without the person's consent (117899)" 406 117899
reqP POST "/clubs/$A/background/checks" "$PRES" "$PROOF" "{\"UserID\":$VED,\"ConsentOn\":\"$(day 2)\"}"; expectCode "a day in the future (117896)" 406 117896
reqP POST "/clubs/$A/background/checks" "$PRES" "$PROOF" "{\"UserID\":$VED,\"ConsentOn\":\"$(day -3)\",\"RequestedOn\":\"$(day -2)\",\"IssuedOn\":\"$(day -1)\",\"Clear\":1,\"NextCheckOn\":\"$(plusMonths $(day 1) 12)\"}"
expectCode "a next check LATER than the club's interval (117898; shorter is fine)" 406 117898
reqP POST "/clubs/$A/background/checks" "$PRES" "$PROOF" "{\"UserID\":$VED,\"ConsentOn\":\"$(day -3)\",\"Notes\":\"x\"}"; expectCode "no field for anything but dates (4041)" 406 4041
reqP POST "/clubs/$A/background/checks" "$PRES" "$PROOF" "{\"UserID\":$VED,\"ConsentOn\":\"$(day -3)\",\"RequestedOn\":\"$(day -2)\"}"
expect "Vedran's check is requested (consent + request): pending" 201 ".status.Status == \"pending\""
req GET "/clubs/$A/coaches" "$TAJ"
check "the coach register: Toni's 'no check' warning gone (yes / no only), Vedran's and Iva's stay" "$(j "[.warnings[] | select(.Kind == \"noCheck\") | .UserID] | unique | sort | join(\",\")")" "$(echo -e "$IVA\n$VED" | sort -n | paste -sd, -)"
check "the board's coach register reads no criminal-record data: no new log row" "$(lastLog | cut -d: -f4)" "create"

echo "== 4. THE SWITCH: the secretary sees them only once the president turns it on (behind the step-up)"
req PUT "/clubs/$A" "$PRES" '{"SecretarySeesBackground":1}'; expectCode "turning it on without the step-up: refused (46901)" 406 46901
req PUT "/clubs/$A" "$PRES" "{\"SecretarySeesBackground\":1,\"BackgroundMonths\":24,\"Password\":\"$PW\"}"; expect "with the password: on (and the interval 24 months)" 200
req PUT "/clubs/$A" "$PRES" '{"BackgroundMonths":12}'; expect "the interval alone needs no step-up" 200
req GET "/clubs/$A/background" "$TAJ"; expect "NOW the secretary sees the list" 200 ".my.Role == \"secretary\" and .my.CanBan == 0 and .counts.Total == 3"
check "... and her look is logged as the secretary's" "$(lastLog)" "$TANJA:secretary:background:list:list:3:srv"
TPROOF=$(proof "$TAJ")
reqP POST "/clubs/$A/background/checks" "$TAJ" "$TPROOF" "{\"UserID\":$IVA,\"ConsentOn\":\"$(day -40)\",\"RequestedOn\":\"$(day -39)\",\"IssuedOn\":\"$(day -30)\",\"Clear\":1}"
expect "the secretary records Iva's check (her own step-up)" 201 ".result.Created == 1 and .checks[0].EnteredRole == \"secretary\""
reqP POST "/clubs/$A/background/bans" "$TAJ" "$TPROOF" "{\"UserID\":$TONI,\"Kind\":\"pending\"}"; expectCode "but a ban is the president's alone (117892)" 403 117892

echo "== 5. A VOLUNTEER: the president adds Marta (Luka's mother) as a driver -- she needs a check too"
req GET "/clubs/$A/background/options?Search=Voza" "$PRES"
expect "the options: Marta, tied as a guardian -- a name, never a contact" 200 "([.people[] | select(.UserID == $MARTA and .Guardian == 1)] | length) == 1 and ([.. | objects | keys[]] | map(select(test(\"Email|Phone\"))) | length) == 0"
req GET "/clubs/$A/background/options" "$TAJ"; expectCode "the options are the president's (117892)" 403 117892
req POST "/clubs/$A/background/people" "$PRES" "{\"UserID\":$MARTA,\"Kind\":\"driver\"}"; expect "added to the list" 201 ".added.Kind == \"driver\""
req POST "/clubs/$A/background/people" "$PRES" "{\"UserID\":$MARTA,\"Kind\":\"driver\"}"; expectCode "once (117910)" 406 117910
req POST "/clubs/$A/background/people" "$PRES" "{\"UserID\":$(uidOf adm),\"Kind\":\"volunteer\"}"; expectCode "an account the club does not know (117893)" 403 117893
req GET "/clubs/$A/background" "$PRES"; expect "Marta is on the list: added, a driver, missing" 200 "([.people[] | select(.UserID == $MARTA) | \"\(.Why):\(.AddedKind):\(.Status)\"] | join(\",\")) == \"added:driver:missing\" and .counts.Total == 4"

echo "== 6. A BAN: \"NE SMIJE RADITI S DJECOM\" -- Toni out of U11 and U13 and their chats IN THE SAME CALL; the three dates"
check "before: Toni coaches U11, U13 and the seniors" "$(coachGroups $TONI)" "Seniori,U11,U13"
PROOF=$(proof "$PRES")
reqP POST "/clubs/$A/background/bans" "$PRES" "$PROOF" "{\"UserID\":$TONI,\"Kind\":\"conviction\",\"FromDate\":\"$TODAY\"}"
expect "the president records a conviction: the groups left are U11 and U13" 201 \
  ".ban.Kind == \"conviction\" and .ban.Created == 1 and ([.removed[].Name] | sort | join(\",\")) == \"U11,U13\" and .status.BanKind == \"conviction\""
BAN=$(j .ban.BanID)
check "THE THREE DATES: removed by +3 (done today), the contract ended by +8 (open: he coaches), the office left by +30 (n/a: no office)" \
  "$(j '[.ban.RemovedBy, .ban.RemovedOn, .ban.ContractBy, .ban.ContractStep, .ban.OfficeBy, .ban.OfficeStep] | join(",")')" "$(day 3),$TODAY,$(day 8),open,$(day 30),na"
check "AT ONCE: Toni coaches only the seniors now (no group with minors)" "$(coachGroups $TONI)" "Seniori"
check "AT ONCE: in no conversation with minors" "$(inMinorChats $TONI)" "0"
check "kept out (an open ChatExclusions row)" "$(Q -N -e "SELECT COUNT(*) FROM ChatExclusions WHERE ClubID=$A AND UserID=$TONI AND LiftedAt IS NULL")" "1"
check "logged: the president's 'create' of a ban" "$(lastLog)" "$PETRA:president:background:create:ban:1:srv"
check "the ban holds no offence: the row's text columns are names only" "$(Q -N -e "SELECT CONCAT_WS('|', PersonName, CreatedByName, LiftedByName) FROM ChildWorkBans WHERE BanID=$BAN")" "Toni Trener|Petra Predsjednica|"
req PUT "/clubs/roles/$TONIROLE/groups" "$TAJ" "{\"GroupIDs\":[$G11,$GSEN]}"; expectCode "NOBODY PUTS HIM BACK: the secretary assigns him to U11 -- refused (117895)" 406 117895
req PUT "/clubs/$A/groups/$G13/coaches" "$TAJ" "{\"Coaches\":[{\"ClubRoleID\":$TONIROLE,\"Kind\":\"main\"}]}"; expectCode "... nor from the group's side (117895)" 406 117895
req PUT "/clubs/roles/$TONIROLE/groups" "$TAJ" "{\"GroupIDs\":[$GSEN]}"; expect "the seniors alone are fine" 200
Q -N -e "CALL ChatRosterSync($A)" > /dev/null
check "the roster rule run again changes nothing: still out" "$(coachGroups $TONI):$(inMinorChats $TONI)" "Seniori:0"
reqP POST "/clubs/$A/background/bans" "$PRES" "$PROOF" "{\"UserID\":$TONI,\"Kind\":\"pending\"}"; expectCode "a second ban of the same person (117900)" 406 117900
reqP PUT "/background/bans/$BAN/step" "$PRES" "$PROOF" "{\"Step\":\"contract\",\"State\":\"done\",\"DoneOn\":\"$TODAY\"}"
expect "the contract's step marked done today" 200 "([.bans[] | select(.BanID == $BAN) | \"\(.ContractStep):\(.ContractDoneOn)\"] | join(\",\")) == \"done:$TODAY\""
check "logged as a 'change' of the ban" "$(lastLog)" "$PETRA:president:background:change:ban:1:srv"
reqP PUT "/background/bans/$BAN/step" "$PRES" "$PROOF" "{\"Step\":\"contract\",\"State\":\"open\"}"; expect "and open again (for the reminder below)" 200
check "the ban is audited, no date or kind in the summary" "$(Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Action='background.ban' AND Result=1 AND TargetID=$A AND Summary NOT LIKE '%conviction%'")" "1"

echo "== 7. TONI SEES HIS OWN RECORD AND WHO LOOKED AT IT"
req GET /background/mine "$TRENER"
expect "his check, his ban (kind, od, the steps), and the looks: the president's and the secretary's, by name and role" 200 \
  "(.checks | length) == 1 and .bans[0].Kind == \"conviction\" and .bans[0].FromDate == \"$TODAY\" and ([.looks[].ByRole] | index(\"president\") != null) and ([.looks[].ByRole] | index(\"secretary\") != null) and ([.looks[] | select(.ByName == \"Petra Predsjednica\")] | length) >= 3"
check "never another person's data" "$(echo "$BODY" | jq -r '[.. | strings] | map(select(test("Vedran|Iva |Marta"))) | length')" "0"
check "his own look is not logged" "$(Q -N -e "SELECT COUNT(*) FROM SensitiveAccessLog WHERE ByUserID=$TONI")" "0"
req GET "/clubs/$A/sensitive-log?From=$(day -1)&To=$TODAY&Kind=background" "$PRES"
expect "the president's log: the background rows with the persons' names" 200 "(.rows | length) >= 8 and ([.rows[].Names[]?.Name] | index(\"Toni\") != null) and ([.rows[] | select(.Kind != \"background\")] | length) == 0"

echo "== 8. THE DAILY STEP: counts only to the president, the coach register's count to the secretary, a step's day; once"
Q -N -e "CALL BackgroundRemindersRun('$TODAY', $A)" > /dev/null
check "the president's weekly digest and the secretary's coach-register count" "$(Q -N -e "SELECT GROUP_CONCAT(CONCAT(UserID, ':', Kind) ORDER BY Kind) FROM BackgroundReminders WHERE ClubID=$A")" "$PETRA:digest,$TANJA:coaches"
MSG=$(Q -N -e "SELECT Message FROM Notifications WHERE Type='background_reminder' AND UserID=$PETRA AND RefID=$A ORDER BY NotificationID DESC LIMIT 1")
check "the digest is counts only: missing (Marta), requested (Vedran), an open step -- no name" "$MSG" "Posebna uvjerenja – E21 $RUN: nedostaje 1, zatraženo 1, otvoreni koraci 1."
check "no name in any of them" "$(Q -N -e "SELECT COUNT(*) FROM Notifications WHERE Type IN ('background_reminder','coach_warnings') AND RefID=$A AND (Message LIKE '%Toni%' OR Message LIKE '%Vedran%' OR Message LIKE '%Marta%')")" "0"
Q -N -e "CALL BackgroundRemindersRun('$TODAY', $A)" > /dev/null
check "a second run the same day sends nothing" "$(Q -N -e "SELECT COUNT(*) FROM BackgroundReminders WHERE ClubID=$A")" "2"
Q -N -e "CALL BackgroundRemindersRun('$(day 6)', $A)" > /dev/null
check "two days before the contract's step: the president is reminded of the day" "$(Q -N -e "SELECT CONCAT(Kind, ':', ForDate) FROM BackgroundReminders WHERE ClubID=$A AND RefID=$BAN")" "step_before:$(day 8)"

echo "== 9. THE BAN LIFTED (audited): the chats follow the roles again; the groups by hand"
reqP POST "/background/bans/$BAN/lift" "$PRES" "$PROOF" '{"Reason":"he was cleared"}'; expectCode "a reason from the list only, never a text (42168)" 406 42168
reqP POST "/background/bans/$BAN/lift" "$PRES" "$PROOF" '{"Reason":"case_closed"}'; expect "lifted" 201 ".result.LiftedAt != null and .bans[0].Active == 0"
check "kept out no more (the exclusion closed)" "$(Q -N -e "SELECT COUNT(*) FROM ChatExclusions WHERE ClubID=$A AND UserID=$TONI AND LiftedAt IS NULL")" "0"
check "his groups are NOT given back by themselves" "$(coachGroups $TONI)" "Seniori"
req PUT "/clubs/roles/$TONIROLE/groups" "$TAJ" "{\"GroupIDs\":[$G11,$GSEN]}"; expect "the secretary may assign him to U11 again" 200
check "and with it he is in U11's conversations again" "$( [ "$(inMinorChats $TONI)" -ge 1 ] && echo yes)" "yes"
check "the lift is audited" "$(Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Action='background.ban-lift' AND Result=1 AND TargetID=$BAN")" "1"

echo "== 10. OUR ADMIN SEES NONE OF IT; the exports"
req GET "/clubs/$A/background/people/$TONI" "$ADM"; expectCode "our admin: Toni's record -- 117001" 403 117001
req GET "/medical/admin/clubs/$A" "$ADM"
expect "our admin's view: counts per month, kind and action -- no name, no person" 200 "([.months[] | select(.Kind == \"background\")] | length) >= 3 and ([.. | objects | keys[]] | map(select(test(\"Name|Person|User\"))) | length) == 0"
req GET /user/export/me "$TRENER"
expect "Toni's own export: his check, his ban, who looked at his record, his coach profile" 200 \
  "(.data.backgroundChecksOfYours | length) == 1 and (.data.childWorkBansOfYours | length) == 1 and (.data.sensitiveAccessToYourRecord | length) >= 3 and (.data.coachProfilesOfYours | length) == 1"
req GET /user/export/me "$PRES"
expect "the president's: the checks she entered (no person, no date)" 200 \
  "(.data.backgroundChecksEnteredByYou | length) >= 2 and ([.data.backgroundChecksEnteredByYou[] | keys[]] | map(select(test(\"On$|Person\"))) | length) == 0"
APROOF=$(proof "$ADM")
OUT=$(curl -s "$API/user/admin/$TONI/export" -H "Authorization: Bearer $ADM" -H "X-Reauth-Proof: $APROOF")
check "our admin's copy of Toni's account: no criminal-record data, the note instead" "$(echo "$OUT" | jq -r '[(.data.backgroundChecksOfYours // [] | length), (.data.childWorkBansOfYours // [] | length), (.data.sensitiveDataWithheld | length)] | join(",")')" "0,0,1"
NEW=$(tail -n +$((LOGLINES+1)) "${LOG}")
check "no date from a request body and no body in the API log" "$(echo "$NEW" | grep -c "\"ConsentOn\"\|\"IssuedOn\"\|\"FromDate\"\|\"Password\"")" "0"
check "no proc failed (Log4Procedures)" "$(Q -N -e "SELECT COUNT(*) FROM Log4Procedures")" "0"
echo
echo "== $PASSES passed, $FAILS failed"
[ "$FAILS" -eq 0 ] || exit 1
