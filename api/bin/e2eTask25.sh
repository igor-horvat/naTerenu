#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 25 (docs/PLAN.md §2.3, §4.16; tasks/25-*): HOME, THE CHILD'S PAGE, DANAS AND THE OBLIGATIONS LIST
# through the API:
#   * ON THE DEMO CLUB (read only; the demo personas' tokens are MINTED here with the code profile's JWT_SECRET, as
#     bin/CheckMemberResponses.sh does -- the demo passwords are stored nowhere): THE MOTHER'S HOME shows Luka's training, an open
#     fee ("Plati") and his certificate RUNNING OUT; THE GRANDMOTHER'S (pratnja) the training only -- no fee, no warning, no poll;
#     the father (the named payer) the fee; the child's page for the mother (every part, the other adults) and for the grandmother
#     (the schedule and attendance only; Ema is not hers: 117301); DANAS per role (the coach his groups; the secretary the count of
#     debtors and no criminal-record kind; the treasurer the money; the president everything, counts only);
#   * ON A THROW-AWAY ACTIVE CLUB (repeatable): the obligations from the data (an expired and a missing certificate, a coach not
#     in the register with no criminal-record check, members with no OIB, a bank account with no statement) and the calendar;
#     THE PRESIDENT'S OBVEZE lists the expired certificate (and the look is LOGGED: medical + background rows); THE SECRETARY SEES
#     NO CRIMINAL-RECORD LINE (and cannot decide one: 117992); the treasurer the money's kinds; a coach 117991; AFTER CHANGING THE
#     CLUB'S ADDRESS the two register duties (Registar udruga: +60 days on a working day; RNO: the 7th working day); decisions
#     (done; a sensitive line refuses a note: 117993, takes a reason and is logged; a dismissal needs a why: 117995; twice:
#     117994; taken back), audited; "Osvježite" twice = nothing new; an exam recorded resolves its line; the daily step as our
#     admin; a club in setup: nothing; the exports.
#
#   PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh -- bash bin/e2eTask25.sh   # starts the API from dist/ and stops it
#   bash bin/e2eTask25.sh                      # the API already running locally on 5190 (needs dist/ and the demo data)
#
# * The CODE PROFILE ONLY, MAIL_SEND=0. It WRITES to the local database: accounts e2e25-<run>-*@example.com (one made our admin by
#   SQL), the clubs "E25 <run>" (active) and "E25B <run>" (setup), and today's run of the daily step `obligations` (every active
#   club: idempotent). On the demo it only reads (Home, the child's page, Danas: no logged look). Prints PASS / FAIL per check,
#   exits 1 on any.
# ---------------------------------------------------------------------------
source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}
if [ "${ON_SERVER}" = "1" ] || [ "${DEPLOY_ENV}" != "code" ]; then
    echo "ERROR: the end-to-end run is for the local (code) profile only." >&2
    exit 1
fi
resolveDbCreds || exit 1
for t in curl jq node; do command -v $t >/dev/null 2>&1 || { echo "ERROR: $t not found" >&2; exit 1; }; done
[ -f dist/modules/core/obligations/obligationRules.js ] || { echo "ERROR: no dist/ (npm run build)" >&2; exit 1; }
LOG="${HOMEDIR}logs/$(date +%Y%m)/$(date +%Y-%m-%d).log"
[ -f "${LOG}" ] || { echo "ERROR: no API log at ${LOG} -- is the API running here?" >&2; exit 1; }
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
expect(){ if [ "$STATUS" = "$2" ] && { [ -z "$3" ] || [ "$(echo "$BODY" | jq -r "$3" 2>/dev/null)" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
expectCode(){ if [ "$STATUS" = "$2" ] && echo "$BODY" | grep -q "$3"; then ok "$1"; else no "$1 (want $2 $3)"; fi; }
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
devOf(){ printf '%s' "e2e25-$RUN-$1-0000000000000000000000000000" | cut -c1-36; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"$(devOf $3)\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"${4:-Test}\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
account(){ signup "$(E $1)" "$PW" "$2" "${3:-E2E}"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1"; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
uidOf(){ Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
PW='Proba2026x'
E(){ echo "e2e25-$RUN-$1@example.com"; }
YEAR=$(date +%Y); TODAY=$(TZ=Europe/Zagreb date +%Y-%m-%d)
day(){ node -e 'const d=new Date(process.argv[1]+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+Number(process.argv[2]));console.log(d.toISOString().slice(0,10))' -- "$TODAY" "$1"; }
rules(){ node -e "const r=require('./dist/modules/core/obligations/obligationRules.js'); console.log(r.$1)"; }
# mint DEMO_EMAIL -> a 15-minute token of that demo account (the code profile's JWT_SECRET; nothing stored)
mint(){ node -e '
const fs=require("fs"),path=require("path"),crypto=require("crypto");
for(const l of fs.readFileSync(".env","utf8").split("\n")){const m=/^\s*([A-Z0-9_]+)=(.*)$/.exec(l);if(m&&process.env[m[1]]===undefined)process.env[m[1]]=m[2].trim().replace(/^["\x27]|["\x27]$/g,"");}
const mysql=require(path.resolve("node_modules/mysql2/promise")),jwt=require(path.resolve("node_modules/jsonwebtoken"));
(async()=>{const c=await mysql.createConnection({host:process.env.DB_HOST,port:Number(process.env.DB_PORT||3306),user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME});
const [r]=await c.query("SELECT UserID, Role, PassUuid, Perm FROM Users WHERE Email = ?",[process.argv[1]]);await c.end();
if(!r[0]){console.log("");return;}
console.log(jwt.sign({userID:r[0].UserID,role:r[0].Role,passUuid:r[0].PassUuid,perm:r[0].Perm,jti:crypto.randomUUID(),deviceID:"e2e25-"+process.argv[1].split("@")[0]},process.env.JWT_SECRET,{algorithm:"HS384",expiresIn:"15m"}));})();
' "$1"; }

echo "== run $RUN  (today $TODAY)"
Q -e "DELETE FROM Log4Procedures" 2>/dev/null
req GET /check ""; expect "GET /check" 200

echo "== 1. THE DEMO (minted tokens, read only): Home for the mother, the grandmother, the father"
DC=$(Q -N -e "SELECT ClubID FROM Clubs WHERE Slug='nk-primjer'")
LUKAM=$(Q -N -e "SELECT MemberID FROM ClubMembers WHERE ClubID=${DC:-0} AND MemberNo=5")
LUKA=$(Q -N -e "SELECT PersonID FROM ClubMembers WHERE MemberID=${LUKAM:-0}")
EMA=$(Q -N -e "SELECT PersonID FROM ClubMembers WHERE ClubID=${DC:-0} AND MemberNo=6")
MAMA=$(mint mama.horvat@naterenu.test); BAKA=$(mint baka.horvat@naterenu.test); TATA=$(mint tata.horvat@naterenu.test)
DTAJ=$(mint tajnik@naterenu.test); DPRES=$(mint predsjednik@naterenu.test); DBLAG=$(mint blagajnik@naterenu.test); DTR1=$(mint trener1@naterenu.test)
[ -n "$DC" ] && [ -n "$LUKA" ] && [ -n "$MAMA" ] && [ -n "$BAKA" ] && [ -n "$DTAJ" ] && ok "the demo club, Luka, the personas' tokens" || no "the demo data (bin/seedDemo.sh)"
req GET /home/mine "$MAMA"
expect "THE MOTHER'S HOME: Luka (full) -- his TRAINING, an OPEN FEE, his certificate RUNNING OUT (her own unconfirmed entry)" 200 \
  "([.people[] | select(.PersonID == $LUKA) | .Level] == [\"full\"]) and ([.events[] | select(.PersonIDs | index($LUKA)) | select(.Kind == \"training\")] | length > 0) and ([.fees[] | select(.MemberID == $LUKAM) | select(.OpenCount > 0 and .OpenCents > 0)] | length == 1) and ([.warnings[] | select(.Kind == \"medical\" and .MemberID == $LUKAM) | \"\(.Status):\(.Unconfirmed)\"] == [\"expiring:1\"]) and (.counts.warnings >= 1)"
check "the RSVP buttons: Luka's next training can be answered by her" "$(echo "$BODY" | jq -r "[.events[] | select(.MemberID == $LUKAM and .Kind == \"training\") | .CanAnswer] | max")" "1"
check "unread announcements: important ones first" "$(echo "$BODY" | jq -r '[.announcements[].IsImportant] as $a | ($a == ($a | sort | reverse))')" "true"
req GET /home/mine "$BAKA"
expect "THE GRANDMOTHER'S (pratnja): the training only -- no fee, no warning, no poll" 200 \
  "([.people[] | select(.PersonID == $LUKA) | .Level] == [\"helper\"]) and ([.events[] | select(.PersonIDs | index($LUKA)) | select(.Kind == \"training\")] | length > 0) and (.fees == []) and (.warnings == []) and (.polls == [])"
check "nothing of Luka's medical data in her answer" "$(echo "$BODY" | grep -c 'FitUntil\|expiring\|Unconfirmed')" "0"
req GET /home/mine "$TATA"
expect "the father (full, the NAMED PAYER): the fee and the warning too" 200 "([.fees[] | select(.MemberID == $LUKAM)] | length == 1) and ([.warnings[] | select(.MemberID == $LUKAM)] | length >= 1)"
req GET /home/mine ""; expect "no token: 401" 401

echo "== 2. THE CHILD'S PAGE"
req GET "/persons/$LUKA/overview" "$MAMA"
expect "the mother: per club the schedule, the attendance, the fees, the medical dates, the consents; the other adults (names, no contact)" 200 \
  "(.level == \"full\") and ([.clubs[] | select(.MemberID == $LUKAM) | (.events | length > 0) and (.attendance != null) and (.fees.OpenCount > 0) and (.medical.Status == \"expiring\") and (.consents != null)] == [true]) and ([.adults[].Relation] | index(\"grandmother\") != null) and ([.adults[] | keys[]] | unique == [\"Level\",\"Name\",\"Relation\",\"Surname\"])"
req GET "/persons/$LUKA/overview" "$BAKA"
expect "the grandmother: the schedule and the attendance only (fees, medical, consents, adults: null)" 200 \
  "(.level == \"helper\") and ([.clubs[] | select(.MemberID == $LUKAM) | (.events | length > 0) and (.attendance != null) and (.fees == null) and (.medical == null) and (.consents == null)] == [true]) and (.adults == null)"
req GET "/persons/$EMA/overview" "$BAKA"; expectCode "Ema is not hers: 403 117301" 403 117301
req GET "/persons/$LUKA/overview" "$DTR1"; expectCode "nor the coach's (a person not his): 403 117301" 403 117301

echo "== 3. DANAS per role on the demo (counts only)"
req GET "/clubs/$DC/today" "$DTR1"; expect "the coach: his groups with their size, nothing of the board" 200 '(.groups | length > 0) and (.debtors == null) and (.obligations == null) and (.money == null) and (.signups == null)'
req GET "/clubs/$DC/today" "$DTAJ"
expect "the secretary: sign-ups / requests / proposals, THE COUNT of debtors (no amount), the obligations without a criminal-record kind" 200 \
  '(.signups.Open >= 0) and (.debtors.Count > 0) and (.debtors.OverdueCents == null) and (.money == null) and ([.obligations[] | select(.Sensitive == "background")] == []) and ([.obligations[].Kind] | index("medical_expired") != null)'
req GET "/clubs/$DC/today" "$DBLAG"
expect "the treasurer: debtors with the amount, the money, the last run; only the money's kinds" 200 \
  '(.debtors.OverdueCents != null) and (.money.Accounts >= 1) and (.lastRun.RunID > 0) and (.signups == null) and ([.obligations[].Kind] - ["statement_old","annual_report","rno_change","aed_first_aid"] == [])'
req GET "/clubs/$DC/today?Events=1" "$DPRES"
expect "the president (Pregled): everything, the day's events, the expired certificates and the criminal-record checks AS COUNTS (no name)" 200 \
  '(.events != null) and (.debtors.OverdueCents != null) and ([.obligations[] | select(.Kind == "medical_expired") | .Open] == [2]) and ([.obligations[].Kind] | index("background_check") != null) and ([.obligations[] | keys[]] | unique | map(select(test("Name|MemberID|PersonID|UserID"))) == [])'
req GET "/clubs/$DC/today" "$MAMA"; expectCode "a parent: no role there (403 117001)" 403 117001
req GET "/clubs/$DC/today?Events=2" "$DPRES"; expectCode "the query is checked (42199)" 406 42199

echo "== 4. A THROW-AWAY ACTIVE CLUB: the board, U11 with a coach, members, a bank account with no statement"
account adm Admin; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra Predsjednica; PRES=$TOKEN; account taj Tanja Tajnica; TAJ=$TOKEN; account blag Blaž Blagajnik; BLAG=$TOKEN
account trener Toni Trener; TRENER=$TOKEN; account pres2 Novi Predsjednik; PRES2=$TOKEN
[ -n "$ADM" ] && [ -n "$TRENER" ] && [ -n "$PRES2" ] && ok "six verified accounts" || no "accounts"
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E25 $RUN\",\"ShortName\":\"E25 $RUN\",\"Address\":\"Športska 25\",\"PostalCode\":\"10000\",\"City\":\"Zagreb\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"P\",\"Oib\":\"$(oib)\"}"; A=$(j .ClubID)
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"; expect "the secretary" 201
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"; expect "the treasurer" 201
req POST "/clubs/$A/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$A/seasons" "$TAJ" "{\"Name\":\"$YEAR\",\"StartDate\":\"$((YEAR-1))-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"
req POST "/clubs/$A/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; G11=$(j .GroupID)
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E trener)\",\"Role\":\"coach\",\"GroupIDs\":[$G11]}"; expect "a coach of U11" 201
mem(){ req POST "/clubs/$A/members" "$TAJ" "{\"Name\":\"$1\",\"Surname\":\"$2\",\"BirthDate\":\"$((YEAR-10))-05-05\",\"JoinedDate\":\"$((YEAR-1))-01-10\",\"GroupIDs\":[$G11]}"; j .MemberID; }
ISTEK=$(mem Ivo Istekao); NEMA=$(mem Nina Nemapregleda); VRIJEDI=$(mem Vid Vrijedi)
[ "$VRIJEDI" -gt 0 ] 2>/dev/null && ok "three players in U11 (no OIB typed: the members list misses it)" || no "members"
Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$A;
      INSERT INTO ClubBankAccounts (ClubID, Iban, BankName, HolderName, IsDefault) VALUES ($A, 'HR1210010051863000160', 'E2E banka', 'NK E25', 1);"
req POST "/members/$ISTEK/medical" "$TAJ" "{\"ExamDate\":\"$(day -400)\",\"GuardianConsent\":1}"; expect "Ivo's exam 400 days ago: EXPIRED" 201 '.status.Status == "expired"'
FITI=$(j .status.FitUntil)
req POST "/members/$VRIJEDI/medical" "$TAJ" "{\"ExamDate\":\"$(day -10)\",\"GuardianConsent\":1}"; expect "Vid's exam 10 days ago: valid" 201 '.status.Status == "valid"'

echo "== 5. OBVEZE: 'Osvježite', the president's list, the log"
LOG0=$(Q -N -e "SELECT IFNULL(MAX(LogID),0) FROM SensitiveAccessLog")
req POST "/clubs/$A/obligations/refresh" "$PRES"; expect "the president refreshes: the fill raised the club's obligations" 201 '(.result.Active == 1) and (.result.Opened >= 8)'
req POST "/clubs/$A/obligations/refresh" "$PRES"; expect "AGAIN: nothing new, nothing resolved (idempotent)" 201 '(.result.Opened == 0) and (.result.Resolved == 0)'
req GET "/clubs/$A/obligations" "$PRES"
expect "THE PRESIDENT'S OBVEZE: Ivo's EXPIRED certificate (due = its fit-until), Nina's missing one, the coach not in the register and WITH NO CRIMINAL-RECORD CHECK, three members without an OIB, the statement, the annual report, the AED" 200 \
  "([.obligations[] | select(.Kind == \"medical_expired\") | \"\(.MemberID):\(.DueDate):\(.Overdue)\"] == [\"$ISTEK:$FITI:1\"]) and ([.obligations[] | select(.Kind == \"medical_missing\") | .MemberID] == [$NEMA]) and ([.obligations[] | select(.Kind == \"coach_register\") | .UserID] == [$(uidOf trener)]) and ([.obligations[] | select(.Kind == \"background_check\") | \"\(.UserID):\(.Detail)\"] == [\"$(uidOf trener):missing\"]) and ([.obligations[] | select(.Kind == \"member_data\")] | length == 3) and ([.obligations[] | select(.Kind == \"statement_old\") | .Detail] == [\"none\"]) and ([.obligations[] | select(.Kind == \"aed_first_aid\") | .DueDate] == [\"2028-03-26\"]) and (.my.IsPresident == 1) and ([.kinds[].Code] | length == 14)"
check "the annual report of $YEAR: raised 120 days before its day ($(rules "annualReportDue($YEAR)"))" "$(echo "$BODY" | jq -r "[.obligations[] | select(.Kind == \"annual_report\") | \"\(.Detail):\(.DueDate)\"] | join(\",\")")" \
  "$(node -e "const r=require('./dist/modules/core/obligations/obligationRules.js'); const out=[]; for (const y of [$YEAR-1,$YEAR]) if (r.yearlyRaised('$TODAY', r.annualReportDue(y), 120, '$TODAY')) out.push(y+':'+r.annualReportDue(y)); console.log(out.join(','))")"
OEXP=$(j '.obligations[] | select(.Kind == "medical_expired") | .ObligationID'); OMISS=$(j '.obligations[] | select(.Kind == "medical_missing") | .ObligationID')
OBG=$(j '.obligations[] | select(.Kind == "background_check") | .ObligationID'); ODATA=$(j '[.obligations[] | select(.Kind == "member_data") | .ObligationID][0]')
OSTMT=$(j '.obligations[] | select(.Kind == "statement_old") | .ObligationID')
check "THE LOOK IS LOGGED: one medical row (2 members) and one background row (1 person), context 'obligations', by the president" \
  "$(Q -N -e "SELECT GROUP_CONCAT(CONCAT(ByRole, ':', Kind, ':', Action, ':', Subjects) ORDER BY LogID) FROM SensitiveAccessLog WHERE LogID > $LOG0 AND ClubID=$A AND Context='obligations'")" \
  "president:medical:list:2,president:background:list:1"
check "the background row's subject is the coach's PERSON" "$(Q -N -e "SELECT s.PersonID = (SELECT PersonID FROM Persons WHERE UserID=$(uidOf trener)) FROM SensitiveAccessSubjects s JOIN SensitiveAccessLog l ON l.LogID=s.LogID WHERE l.LogID > $LOG0 AND l.ClubID=$A AND l.Kind='background'")" "1"
check "the refresh itself logged nothing (it returns no line)" "$(Q -N -e "SELECT COUNT(*) FROM SensitiveAccessLog WHERE LogID > $LOG0 AND ClubID=$A")" "2"

echo "== 6. WHO SEES WHAT: the secretary no criminal-record line; the treasurer the money's; a coach nothing"
req GET "/clubs/$A/obligations" "$TAJ"
expect "THE SECRETARY: the certificates, the register, the members' data -- NO criminal-record line, no money line" 200 \
  '([.obligations[] | select(.Sensitive == "background")] == []) and ([.kinds[] | select(.Sensitive == "background")] == []) and ([.obligations[].Kind] | index("medical_expired") != null) and ([.obligations[].Kind] | index("statement_old") == null) and ([.obligations[].Kind] | index("annual_report") == null)'
check "her look: one medical row, no background row" "$(Q -N -e "SELECT GROUP_CONCAT(CONCAT(ByRole, ':', Kind) ORDER BY LogID) FROM SensitiveAccessLog WHERE LogID > $LOG0 AND ClubID=$A AND ByUserID=$(uidOf taj)")" "secretary:medical"
Q -e "UPDATE Clubs SET SecretarySeesBackground=1 WHERE ClubID=$A"
req GET "/clubs/$A/obligations?Status=all" "$TAJ"; expect "...also with the club's switch on (the list names who has no check: the president's only)" 200 '[.obligations[] | select(.Sensitive == "background")] == []'
Q -e "UPDATE Clubs SET SecretarySeesBackground=0 WHERE ClubID=$A"
req GET "/clubs/$A/obligations" "$BLAG"
expect "THE TREASURER: the statement, the annual report, the AED -- no member, no certificate" 200 '([.obligations[].Kind] | unique) - ["statement_old","annual_report","rno_change","aed_first_aid"] == [] and ([.obligations[].Kind] | index("statement_old") != null)'
check "the treasurer's look logged nothing" "$(Q -N -e "SELECT COUNT(*) FROM SensitiveAccessLog WHERE LogID > $LOG0 AND ClubID=$A AND ByUserID=$(uidOf blag)")" "0"
req GET "/clubs/$A/obligations" "$TRENER"; expectCode "a coach: not the board (403 117991)" 403 117991
req POST "/clubs/$A/obligations/refresh" "$TRENER"; expectCode "nor may he refresh (403 117991)" 403 117991
req GET "/clubs/$A/obligations" "$MAMA"; expectCode "a parent from another club: no role (403 117001)" 403 117001
req GET "/clubs/$A/obligations?Status=nope" "$PRES"; expectCode "the filter is checked (42198)" 406 42198
req GET "/clubs/$A/today" "$TAJ"; expect "the secretary's Danas: the same kinds, counts only" 200 '([.obligations[] | select(.Sensitive == "background")] == []) and (.debtors.OverdueCents == null)'

echo "== 7. THE CLUB'S ADDRESS CHANGES: the two register duties"
req PUT "/clubs/$A" "$PRES" '{"Address":"Športska 25","City":"Zagreb"}'; expect "the same address again" 200
check "no change noted" "$(Q -N -e "SELECT COUNT(*) FROM ClubRegisterChanges WHERE ClubID=$A")" "0"
req PUT "/clubs/$A" "$PRES" '{"Address":"Nova ulica 7"}'; expect "the president changes the club's address" 200
check "the change noted for the registers (address, old -> new, today, by her)" "$(Q -N -e "SELECT CONCAT(Field, '|', OldValue, '|', NewValue, '|', ChangedOn, '|', ByUserID = $(uidOf pres)) FROM ClubRegisterChanges WHERE ClubID=$A")" "address|Športska 25, 10000 Zagreb|Nova ulica 7, 10000 Zagreb|$TODAY|1"
req POST "/clubs/$A/obligations/refresh" "$PRES"; expect "refreshed: two new" 201 '.result.Opened == 2'
REGDUE=$(rules "registryChangeDue('$TODAY')"); RNODUE=$(rules "rnoChangeDue('$TODAY')")
req GET "/clubs/$A/obligations" "$PRES"
expect "THE PRESIDENT'S OBVEZE: Registar udruga by $REGDUE (60 days, a working day) and the RNO by $RNODUE (the 7th working day), 'address'" 200 \
  "([.obligations[] | select(.Kind == \"registry_change\") | \"\(.Detail):\(.DueDate)\"] == [\"address:$REGDUE\"]) and ([.obligations[] | select(.Kind == \"rno_change\") | \"\(.Detail):\(.DueDate)\"] == [\"address:$RNODUE\"]) and ([.kinds[] | select(.Code == \"registry_change\") | .RegulationUrl | test(\"^https://\")] == [true])"
OREG=$(j '.obligations[] | select(.Kind == "registry_change") | .ObligationID'); ORNO=$(j '.obligations[] | select(.Kind == "rno_change") | .ObligationID')
# giving the president's role is behind the step-up on the route (task 03): here through its one writer, ClubRoleAdd, as the route does
Q -e "CALL ClubRoleAdd($A, $(uidOf pres2), 'president', '', $(uidOf pres), @r, @n)"
check "a new president: noted for the registers" "$(Q -N -e "SELECT GROUP_CONCAT(Field ORDER BY ChangeID) FROM ClubRegisterChanges WHERE ClubID=$A")" "address,president"
req POST "/clubs/$A/obligations/refresh" "$PRES"; expect "the same day's change: the same two lines" 201 '.result.Opened == 0'
req GET "/clubs/$A/obligations" "$PRES"; expect "...now naming the address and the president" 200 '[.obligations[] | select(.Kind == "registry_change" or .Kind == "rno_change") | .Detail] == ["address,president","address,president"]'
req GET "/clubs/$A/obligations" "$BLAG"; expect "the treasurer sees the RNO duty, not the Registar udruga" 200 '([.obligations[].Kind] | index("rno_change") != null) and ([.obligations[].Kind] | index("registry_change") == null)'

echo "== 8. DECIDING: done, dismissed with a why, a sensitive line takes a reason and no note, taken back -- audited"
LOG1=$(Q -N -e "SELECT IFNULL(MAX(LogID),0) FROM SensitiveAccessLog")
req PUT "/obligations/$OREG" "$TAJ" '{"Status":"done","Note":"Predano 13. 11. na šalteru."}'; expect "the secretary: the Registar udruga duty DONE (a note)" 200 '(.obligation.Status == "done") and (.obligation.DecidedByName | test("Tanja"))'
req PUT "/obligations/$OREG" "$TAJ" '{"Status":"done"}'; expectCode "again: not open any more (117994)" 406 117994
req PUT "/obligations/$OEXP" "$TAJ" '{"Status":"dismissed","Reason":"on_paper","Note":"Svjedodžba u ormaru"}'; expectCode "A MEDICAL LINE TAKES NO NOTE (117993)" 406 117993
req PUT "/obligations/$OEXP" "$TAJ" '{"Status":"done"}'; expectCode "...and needs a reason (117993)" 406 117993
req PUT "/obligations/$OEXP" "$TAJ" '{"Status":"dismissed","Reason":"on_paper"}'; expect "dismissed with a reason from the list" 200 '(.obligation.Status == "dismissed") and (.obligation.Reason == "on_paper") and (.obligation.Note == "")'
check "THAT CHANGE IS LOGGED (medical, change, obligations; Ivo the subject)" "$(Q -N -e "SELECT CONCAT(l.ByRole, ':', l.Kind, ':', l.Action, ':', l.Context, ':', s.MemberID) FROM SensitiveAccessLog l JOIN SensitiveAccessSubjects s ON s.LogID=l.LogID WHERE l.LogID > $LOG1 AND l.ClubID=$A")" "secretary:medical:change:obligations:$ISTEK"
req PUT "/obligations/$OBG" "$TAJ" '{"Status":"done","Reason":"on_paper"}'; expectCode "the secretary cannot touch a criminal-record line (403 117992)" 403 117992
req PUT "/obligations/$OEXP" "$BLAG" '{"Status":"open"}'; expectCode "nor the treasurer a medical one (403 117992)" 403 117992
req PUT "/obligations/$ODATA" "$TAJ" '{"Status":"dismissed"}'; expectCode "a dismissal needs a reason or a note (117995)" 406 117995
req PUT "/obligations/$ODATA" "$TAJ" '{"Status":"dismissed","Note":"OIB je na papirnatoj pristupnici."}'; expect "dismissed with a note" 200 '.obligation.Status == "dismissed"'
req PUT "/obligations/$ODATA" "$TAJ" '{"Status":"done","Reason":"because"}'; expectCode "a reason not on the list (42197)" 406 42197
req PUT "/obligations/$OEXP" "$TAJ" '{"Status":"open"}'; expect "taken back: open again, the decision cleared" 200 '(.obligation.Status == "open") and (.obligation.Reason == "") and (.obligation.DecidedByName == "")'
req PUT "/obligations/$OBG" "$PRES" '{"Status":"done","Reason":"on_paper"}'; expect "the president marks the criminal-record line (a reason, no note)" 200 '.obligation.Status == "done"'
req PUT "/obligations/999999999" "$PRES" '{"Status":"done"}'; expectCode "no such line (403 117992)" 403 117992
check "audited: obligation.decide (the refusals too)" "$(Q -N -e "SELECT CONCAT(SUM(Result=1) >= 5, ':', SUM(Result=0) >= 5) FROM AdminActions WHERE Action='obligation.decide' AND TargetType='obligation' AND TargetID IN ($OREG,$OEXP,$OBG,$ODATA)")" "1:1"
check "no note or reason text in an audit summary" "$(Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Action='obligation.decide' AND TargetID IN ($OREG,$ODATA) AND (Summary LIKE '%šalteru%' OR Summary LIKE '%pristupnici%')")" "0"
req GET "/clubs/$A/obligations?Status=closed" "$PRES"; expect "the closed ones (done, dismissed) with who decided" 200 "([.obligations[] | select(.ObligationID == $OREG) | .Status] == [\"done\"]) and ([.obligations[] | select(.ObligationID == $ODATA) | .Note] == [\"OIB je na papirnatoj pristupnici.\"])"

echo "== 9. THE DATA MOVES: an exam resolves its line; 'Osvježite' keeps every decision; the daily step"
req POST "/members/$NEMA/medical" "$TAJ" "{\"ExamDate\":\"$(day -1)\",\"GuardianConsent\":1}"; expect "Nina's exam recorded" 201 '.status.Status == "valid"'
req POST "/clubs/$A/obligations/refresh" "$PRES"; expect "refreshed: her line RESOLVED by the data" 201 '(.result.Resolved == 1) and (.result.Opened == 0)'
check "resolved (not deleted), and the decided lines kept their decisions" "$(Q -N -e "SELECT CONCAT((SELECT Status FROM Obligations WHERE ObligationID=$OMISS), ':', (SELECT Status FROM Obligations WHERE ObligationID=$OREG), ':', (SELECT Status FROM Obligations WHERE ObligationID=$ODATA))")" "resolved:done:dismissed"
N0=$(Q -N -e "SELECT COUNT(*) FROM Obligations WHERE ClubID=$A")
Q -e "DELETE FROM JobRuns WHERE JobKey='obligations' AND RunDate='$TODAY'" 2>/dev/null
req POST /admin/jobs/run "$ADM" '{"Step":"obligations"}'; expect "THE DAILY STEP runs for today (our admin)" 201 '.Status == "done"'
Q -e "DELETE FROM JobRuns WHERE JobKey='obligations' AND RunDate='$TODAY'" 2>/dev/null
req POST /admin/jobs/run "$ADM" '{"Step":"obligations"}'; expect "and again" 201 '.Status == "done"'
check "the daily step added nothing to this club (idempotent with 'Osvježite')" "$(Q -N -e "SELECT COUNT(*) FROM Obligations WHERE ClubID=$A")" "$N0"
check "it sent nothing (no alert, no mail of the club's)" "$(Q -N -e "SELECT COUNT(*) FROM Notifications WHERE Message LIKE '%E25 $RUN%' AND Type LIKE '%obligation%'")" "0"
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Klub E25B $RUN\",\"ShortName\":\"E25B $RUN\",\"Address\":\"Ulica 1\",\"PostalCode\":\"42000\",\"City\":\"Varaždin\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"P\",\"Oib\":\"$(oib)\"}"; B=$(j .ClubID)
req PUT "/clubs/$B" "$PRES" '{"Address":"Druga 2"}'; expect "a club in SETUP changes its address" 200
req POST "/clubs/$B/obligations/refresh" "$PRES"; expect "its refresh: not active, nothing" 201 '(.result.Active == 0) and (.result.Opened == 0)'
check "no obligation and no register change in setup" "$(Q -N -e "SELECT CONCAT((SELECT COUNT(*) FROM Obligations WHERE ClubID=$B), ':', (SELECT COUNT(*) FROM ClubRegisterChanges WHERE ClubID=$B))")" "0:0"

echo "== 10. THE EXPORTS"
req GET /user/export/me "$TRENER"
expect "the coach's own copy: the lines about him (the register, his missing check)" 200 '([.data.obligationsAboutYou[]?.Kind] | index("coach_register") != null) and ([.data.obligationsAboutYou[]?.Kind] | index("background_check") != null)'
req GET /user/export/me "$TAJ"; expect "the secretary's: the lines she decided" 200 "[.data.obligationsDecidedByYou[]? | select(.ObligationID == $OREG)] | length == 1"
req GET /user/export/me "$PRES"; expect "the president's: the register change she made" 200 '[.data.clubRegisterChangesByYou[]? | select(.Field == "address")] | length >= 1'

LEFT=$(Q -N -e "SELECT COUNT(*) FROM Log4Procedures WHERE Log LIKE 'Obligation%' OR Log LIKE 'ClubObligation%'")
check "no proc error logged" "$LEFT" "0"
echo ""
echo "e2eTask25: $PASSES passed, $FAILS failed (run $RUN; club E25 $RUN = $A)"
[ "$FAILS" -eq 0 ] || exit 1
