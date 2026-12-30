#!/bin/bash
# ---------------------------------------------------------------------------
# The UI RUN of task 20 (docs/PLAN.md §4.11, §5.8): MEDICAL CERTIFICATES AND THE SENSITIVE-DATA LOG in headless Chrome, over the
# clubs' console's code build (4976, npm run build:klub:code) and the app's web build (4975), on a throw-away club:
#   * the console's Uprava › Liječničke svjedodžbe as the secretary: the counts, Luka valid, Ema missing; Ema's row opens her
#     panel and an exam recorded there turns her valid; the sub-navigation offers the secretary no "Evidencija uvida";
#   * the PRESIDENT's Evidencija uvida: the secretary's looks and her record, from the console;
#   * the COACH's roster in the app: the green 🩺 by both players (and that look logged once, from the app);
#   * the MOTHER's membership page: the date, "Upiši datum pregleda" -> "unio roditelj", "Tko je gledao" names the coach;
#   * the GRANDMOTHER (pratnja) sees no medical block at all.
#
#   PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh --app --klub -- bash bin/e2eTask20ui.sh
#
# * The CODE PROFILE ONLY. Accounts e2e20u-<run>-*@example.com, the club "E20U <run>". Screenshots in /tmp/nt20/shots.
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
# the same day as people type it in the app: dd.mm.yyyy
hrday(){ node -e 'const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+Number(process.argv[1]));console.log(`${String(d.getDate()).padStart(2,"0")}.${String(d.getMonth()+1).padStart(2,"0")}.${d.getFullYear()}`)' -- "$1"; }
uidOf(){ Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
PW='Proba2026x'
E(){ echo "e2e20u-$RUN-$1@example.com"; }
APP="${APP:-http://localhost:4975}"
KLUB="${KLUB:-http://localhost:4976}"   # the clubs' console (task 75: klub, the board's screens; admin on 4973 is ours)
SHOTS=/tmp/nt20/shots; mkdir -p "$SHOTS"
YEAR=$(date +%Y); TODAY=$(date +%Y-%m-%d)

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

# the secretary invites an existing account to a member; they confirm (task 10's claim, through the API)
claim(){ req POST "/members/$3/invites" "$TAJ" "{\"Email\":\"$(E $1)\",\"Relation\":\"$2\"}"; local t; t=$(eval echo "\$TOK_$1"); sleep 2
  req GET /members/invites/received "$t"; local id; id=$(j '.received[0].InviteID')
  req POST "/members/invites/$id/decide" "$t" "{\"Accept\":1,\"Relation\":\"$2\"}"; }
for u in "$APP" "$KLUB"; do curl -s -o /dev/null "$u/" || { echo "ERROR: nothing answers at $u" >&2; exit 1; }; done

echo "== run $RUN  (today $TODAY)"
echo "== 0. an active club: U11 (Luka: his mother, his grandmother as pratnja; Ema: nobody); a coach; the secretary records Luka's exam"
account adm Admin Nas; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra Predsjednica; PRES=$TOKEN; account taj Tanja Tajnica; TAJ=$TOKEN; account trener Toni Trener; TRENER=$TOKEN
account mama Marta Horvatić; MAMA=$TOKEN; TOK_mama=$TOKEN; account baka Marija Horvatić; BAKA=$TOKEN
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E20U $RUN\",\"ShortName\":\"E20U $RUN\",\"Address\":\"Športska 20\",\"PostalCode\":\"42000\",\"City\":\"Varaždin\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"; C=$(j .ClubID)
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"
req POST "/clubs/$C/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$C/seasons" "$TAJ" "{\"Name\":\"$YEAR\",\"StartDate\":\"$((YEAR-1))-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; G11=$(j .GroupID)
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E trener)\",\"Role\":\"coach\",\"GroupIDs\":[$G11]}"
mem(){ req POST "/clubs/$C/members" "$TAJ" "{\"Name\":\"$1\",\"Surname\":\"$2\",\"BirthDate\":\"$3\",\"JoinedDate\":\"$((YEAR-1))-01-10\",\"GroupIDs\":[$4]}"; j .MemberID; }
LUKA=$(mem Luka Horvatić "$((YEAR-10))-05-05" $G11); EMA=$(mem Ema Kovačić "$((YEAR-10))-06-06" $G11)
Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$C"
claim mama mother $LUKA
PL=$(Q -N -e "SELECT PersonID FROM ClubMembers WHERE MemberID=$LUKA")
Q -e "INSERT INTO Guardians (ChildPersonID, AdultUserID, Relation, Level) VALUES ($PL, $(uidOf baka), 'grandmother', 'helper');"
req POST "/members/$LUKA/medical" "$TAJ" "{\"ExamDate\":\"$(day -30)\",\"GuardianConsent\":1}"
[ "$STATUS" = 201 ] && [ -n "$LUKA" ] && [ -n "$EMA" ] && [ -n "$PL" ] && ok "the club, two players, the mother's claim, Luka's exam recorded" || no "setup"
req PUT /clubs/active "$TRENER" "{\"ClubID\":$C}"
LOGMAX=$(Q -N -e "SELECT IFNULL(MAX(LogID), 0) FROM SensitiveAccessLog")

echo "== 1. THE CONSOLE: Uprava › Liječničke svjedodžbe as the secretary; an exam recorded for Ema in her panel"
STEPS="$(srvIn "$(E taj)"),$(go "$KLUB/club/board"),$(w medical-screen 30000),$(w "medical-row-$LUKA-valid" 30000),$(has "medical-row-$EMA-missing" ema),$(tx medical-count-total total),$(has uprava-nav-log navlog),$(c "medical-row-$EMA"),$(w member-medical-form 20000),$(f member-medical-exam "$(day -2)"),$(c member-medical-save),$(w member-medical-status-valid 20000),$(shot srv-medical 1280 1100)"
page "the list: Luka valid, Ema missing, 2 members; no 'Evidencija uvida' for the secretary; Ema's exam recorded in her panel -> valid" "[$STEPS]" \
  "(.ema == true) and (.total == \"2\") and (.navlog == false)"
check "Ema's exam is the secretary's, confirmed by her" "$(Q -N -e "SELECT CONCAT(EnteredBy, ':', ConfirmedByName) FROM MedicalChecks WHERE MemberID=$EMA")" "staff:Tanja Tajnica"
check "her looks are logged from the console (the list, Ema's panel, the record)" "$(Q -N -e "SELECT GROUP_CONCAT(DISTINCT CONCAT(ByRole, ':', App) ORDER BY 1) FROM SensitiveAccessLog WHERE ClubID=$C AND LogID > $LOGMAX AND ByUserID=$(uidOf taj) AND Action IN ('list','view','create')")" "secretary:srv"

echo "== 2. THE PRESIDENT's Evidencija uvida"
STEPS="$(srvIn "$(E pres)"),$(go "$KLUB/club/board/sensitive-log"),$(w sensitive-log-rows 30000),$(tx sensitive-log-rows rows),$(tx sensitive-log-people people),$(shot srv-sensitive-log 1280 1000)"
page "the rows: Tanja Tajnica, 'Upis pregleda', from the console; the people table" "[$STEPS]" \
  "(.rows | test(\"Tanja Tajnica\")) and (.rows | test(\"Upis pregleda\")) and (.rows | test(\"konzola\")) and (.people | test(\"Tanja Tajnica\"))"

echo "== 3. THE COACH's roster in the app: the green 🩺"
STEPS="$(appIn "/klub/grupe/$G11" "$(E trener)"),$(w roster-screen 40000),$(w "roster-icons-$LUKA-medical-ok" 30000),$(has "roster-icons-$EMA-medical-ok" ema),$(shot app-roster-medical)"
page "Luka's and Ema's medical icons are green" "[$STEPS]" "(.ema == true)"
check "the roster's look: ONE row, the coach, from the app" "$(Q -N -e "SELECT CONCAT(COUNT(*), ':', MAX(App), ':', MAX(Subjects)) FROM SensitiveAccessLog WHERE ClubID=$C AND ByUserID=$(uidOf trener) AND Context='roster'")" "1:naterenu:2"

echo "== 4. THE MOTHER's membership page: the date, her own entry -> 'unio roditelj', who looked"
# Task 59: the certificate is the membership's row -> its page; Upiši datum pregleda one question per screen (the date typed in its
# row, Dalje, "vrijedi do" as worked out, Dalje, the consent on, Spremi); "Tko je gledao" a row -> its page.
STEPS="$(appIn "/klubovi/clanstvo/$LUKA" "$(E mama)"),$(w membership-row-medical 40000),$(c membership-row-medical),$(w membership-medical 20000),$(w membership-medical-status-valid 20000),$(tx membership-medical-line line),$(c membership-medical-add),$(w membership-medical-form 10000),$(c membership-medical-exam-type),$(w membership-medical-exam 10000),$(f membership-medical-exam "$(hrday -1)"),$(c membership-medical-next-exam),$(w membership-medical-next-fit 10000),$(c membership-medical-next-fit),$(w membership-medical-save 10000),$(c membership-medical-save),$(w membership-medical-unconfirmed 20000),$(c membership-medical-log-open),$(w membership-medical-log 20000),$(tx membership-medical-log log),$(shot app-membership-medical 390 1400)"
page "valid until a year after the exam; her entry shows 'unio roditelj'; 'Tko je gledao' names the coach and the secretary" "[$STEPS]" \
  "(.line | test(\"Vrijedi do\")) and (.log | test(\"Toni Trener\")) and (.log | test(\"Tanja Tajnica\")) and (.log | test(\"popis grupe U11\"))"
check "her entry is a guardian's, not confirmed, and NOT in the log" "$(Q -N -e "SELECT CONCAT(EnteredBy, ':', IFNULL(ConfirmedAt, 'none')) FROM MedicalChecks WHERE MemberID=$LUKA ORDER BY MedicalCheckID DESC LIMIT 1") $(Q -N -e "SELECT COUNT(*) FROM SensitiveAccessLog WHERE ClubID=$C AND ByUserID=$(uidOf mama)")" "guardian:none 0"

echo "== 5. THE GRANDMOTHER (pratnja): no medical block on Luka's page"
STEPS="$(appIn "/klubovi/clanstvo/$LUKA" "$(E baka)"),$(w membership-record 40000),$(w membership-row-attendance 20000),$(pause 1500),$(has membership-row-medical med)"
page "the helper sees the membership and attendance, no medical data" "[$STEPS]" "(.med == false)"

echo
echo "== $PASSES passed, $FAILS failed"
[ "$FAILS" -eq 0 ] || exit 1
