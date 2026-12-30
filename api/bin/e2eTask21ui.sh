#!/bin/bash
# ---------------------------------------------------------------------------
# Task 21 IN HEADLESS CHROME (docs/PLAN.md §4.12, §4.13; tasks/21-*): the screens of the coach register and of the
# criminal-record certificates, on a throw-away club --
#   * the console's Uprava › Treneri as THE SECRETARY: a level 1 coach alone on U11 is warned; his panel, "pedagoške
#     kompetencije" ticked and saved -> the warning goes;
#   * the console's Uprava › Posebna uvjerenja as the secretary: "Nije pronađeno" and why (the switch is off);
#   * the same as THE PRESIDENT: the coach is missing a check; his panel, the dates, "uredno", Upiši -> THE PASSWORD PROMPT
#     (the step-up) -> valid; Evidencija uvida names him;
#   * the app as THE COACH: ☰ › Moj profil trenera (his warnings, a proposal sent) and ☰ › Posebno uvjerenje (his check and
#     who looked at it, by name).
#
#   PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh --app --klub -- bash bin/e2eTask21ui.sh
#
# Needs the clubs' console's code build on 4976 (npm run build:klub:code) and the app's web build on 4975 (withLocalServers starts both), the API on 5190.
# * The CODE PROFILE ONLY. Accounts e2e21u-<run>-*@example.com, the club "E21U <run>". Screenshots in /tmp/nt21/shots.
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
uidOf(){ Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
PW='Proba2026x'
E(){ echo "e2e21u-$RUN-$1@example.com"; }
APP="${APP:-http://localhost:4975}"
KLUB="${KLUB:-http://localhost:4976}"   # the clubs' console (task 75: klub, the board's screens; admin on 4973 is ours)
SHOTS=/tmp/nt21/shots; mkdir -p "$SHOTS"
YEAR=$(date +%Y)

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
for u in "$APP" "$KLUB"; do curl -s -o /dev/null "$u/" || { echo "ERROR: nothing answers at $u" >&2; exit 1; }; done

echo "== run $RUN"
echo "== 0. an active club: U11 (a minor); Toni its only coach, level 1, no pedagogical competences, no mentor"
account adm Admin Nas; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra Predsjednica; PRES=$TOKEN; account taj Tanja Tajnica; TAJ=$TOKEN; account trener Toni Trener; TRENER=$TOKEN
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E21U $RUN\",\"ShortName\":\"E21U $RUN\",\"Address\":\"Športska 21\",\"PostalCode\":\"42000\",\"City\":\"Varaždin\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"; C=$(j .ClubID)
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"
req POST "/clubs/$C/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$C/seasons" "$TAJ" "{\"Name\":\"$YEAR\",\"StartDate\":\"$((YEAR-1))-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; G11=$(j .GroupID)
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E trener)\",\"Role\":\"coach\",\"GroupIDs\":[$G11]}"
req POST "/clubs/$C/members" "$TAJ" "{\"Name\":\"Luka\",\"Surname\":\"Horvatić\",\"BirthDate\":\"$((YEAR-10))-05-05\",\"JoinedDate\":\"$((YEAR-1))-01-10\",\"GroupIDs\":[$G11]}"
Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$C"
TONI=$(uidOf trener)
req PUT "/clubs/$C/coaches/$TONI" "$PRES" '{"Level":1,"InRegister":1,"RegisterNumber":"RSK-77","Pedagogical":0}'
[ "$STATUS" = 200 ] && [ -n "$G11" ] && ok "the club, U11 with Luka, Toni's profile (level 1)" || no "setup"
req PUT /clubs/active "$TRENER" "{\"ClubID\":$C}"

echo "== 1. THE CONSOLE, the secretary: Uprava › Treneri -- the warning; the panel; pedagogical competences -> it goes"
STEPS="$(srvIn "$(E taj)"),$(go "$KLUB/club/board/coaches"),$(w coaches-screen 30000),$(w "coaches-warning-level1Alone-$TONI-$G11" 30000),$(has "coaches-warning-noCheck-$TONI-$G11" nocheck),$(tx coaches-count-warnings before),$(c "coaches-row-$TONI"),$(w coach-form 20000),$(c coach-form-Pedagogical),$(c coach-form-save),$(pause 1500),$(w coach-panel 10000),$(tx coaches-count-warnings after),$(has "coaches-warning-level1Alone-$TONI-$G11" l1after),$(shot srv-coaches 1280 1300)"
page "the level-1 warning and 'no check' on U11; ticked and saved, the level-1 warning goes (the count drops)" "[$STEPS]" \
  "(.nocheck == true) and ((.before | tonumber) > (.after | tonumber)) and (.l1after == false)"
check "the profile now says pedagogical competences" "$(Q -N -e "SELECT Pedagogical FROM CoachProfiles WHERE ClubID=$C AND UserID=$TONI")" "1"

echo "== 2. THE CONSOLE, the secretary: Uprava › Posebna uvjerenja -- 'Nije pronađeno' (the switch is off)"
STEPS="$(srvIn "$(E taj)"),$(go "$KLUB/club/board/background"),$(w background-error 30000),$(tx background-error err),$(has background-secretary-hint hint),$(has background-table table)"
page "the secretary is told it is not found, and why; no list" "[$STEPS]" "(.err | test(\"Nije pronađeno\")) and (.hint == true) and (.table == false)"

echo "== 3. THE CONSOLE, the president: Toni is missing a check; the dates, 'uredno', Upiši -> the password -> valid"
STEPS="$(srvIn "$(E pres)"),$(go "$KLUB/club/board/background"),$(w background-table 30000),$(w "background-row-$TONI-missing" 20000),$(c "background-row-$TONI"),$(w background-check-form 20000),$(f background-consent "$(day -12)"),$(f background-requested "$(day -11)"),$(f background-issued "$(day -3)"),$(w background-clear 5000),$(c background-clear),$(c background-check-save),$(ws 'input[type=password]' 10000),{\"fill\":\"input[type=password]\",\"value\":\"$PW\"},$(c background-check-save-ok),$(w background-person-status-valid 20000),$(shot srv-background 1280 1300)"
page "the check recorded behind the step-up: Toni is valid" "[$STEPS]" "true"
check "one check, dates and 'clear' only, entered by the president" "$(Q -N -e "SELECT CONCAT(COUNT(*), ':', MAX(Clear), ':', MAX(EnteredRole), ':', MAX(IssuedOn)) FROM BackgroundChecks WHERE ClubID=$C AND UserID=$TONI")" "1:1:president:$(day -3)"
STEPS="$(srvIn "$(E pres)"),$(go "$KLUB/club/board/sensitive-log"),$(w sensitive-log-rows 30000),$(tx sensitive-log-rows rows)"
page "Evidencija uvida: the president's look and the check, with Toni's name" "[$STEPS]" "(.rows | test(\"Toni Trener\")) and (.rows | test(\"posebn\"))"

echo "== 4. THE APP, the coach: ☰ › Moj profil trenera (his warnings, a proposal) and ☰ › Posebno uvjerenje (who looked)"
# Task 53: the warnings are a row -> their page (opened here when there is one, then Esc back); the hours a Stepper on their own
# page under Što mijenjate? (+ until it says 22, from "Nije upisano"), Gotovo, then Pošalji prijedlog.
STEPS="$(appIn "/klub/profil-trenera" "$(E trener)"),$(w coach-profile-screen 60000),$(w coach-profile-card 30000),$(tx coach-profile-card card),{\"eval\":\"(() => { const r = document.querySelector('[data-testid=coach-profile-warnings]'); if (r) r.click(); return !!r; })()\",\"as\":\"warnRow\"},$(pause 400),$(has coach-profile-warning-level1Alone l1),{\"eval\":\"(() => { if (document.querySelector('[data-testid=coach-profile-warnings-page]')) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); return true; })()\",\"as\":\"_\"},$(pause 400),$(c coach-profile-propose),$(w coach-profile-form 10000),$(c coach-profile-row-TrainingHours),$(w coach-profile-TrainingHours-plus 10000),{\"eval\":\"(async () => { const v = () => document.querySelector('[data-testid=coach-profile-TrainingHours-value]').textContent.trim(); for (let i = 0; i < 40 && v() !== '22'; i += 1) { document.querySelector('[data-testid=coach-profile-TrainingHours-plus]').click(); await new Promise(r => setTimeout(r, 60)); } return v(); })()\",\"as\":\"hours\"},$(c coach-profile-field-done),$(pause 300),$(c coach-profile-send),$(w coach-profile-note 20000),$(tx coach-profile-note note),$(shot app-coach-profile 390 1400)"
page "his profile (level 1, pedagogical: yes), no level-1 warning any more; his proposal is sent" "[$STEPS]" "(.card | test(\"RSK-77\")) and (.l1 == false) and (.note | test(\"poslan\"))"
check "the proposal waits for the board" "$(Q -N -e "SELECT CONCAT(Status, ':', JSON_EXTRACT(Changes, '\$.TrainingHours')) FROM CoachProposals WHERE ClubID=$C AND UserID=$TONI ORDER BY ProposalID DESC LIMIT 1")" "open:22"
# Task 63: Što je klub upisao and Tko je gledao are rows -> their pages (background-mine-checks, -looks); the items keep their testIDs.
STEPS="$(appIn "/posebno-uvjerenje" "$(E trener)"),$(w background-mine-screen 60000),$(w background-mine-checks 30000),$(c background-mine-checks),$(ws '[data-testid^=background-mine-check-]' 30000),$(tx background-mine-checks-page checks),{\"eval\":\"(document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })), true)\",\"as\":\"_\"},$(pause 400),$(c background-mine-looks),$(w background-mine-looks-page 20000),{\"text\":\"[data-testid=background-mine-screen]\",\"as\":\"all\"},$(shot app-background-mine 390 1400)"
page "his own check (issued, clear) and WHO LOOKED: the president, by name" "[$STEPS]" "(.checks | test(\"uredno\")) and (.all | test(\"Petra Predsjednica\")) and (.all | test(\"Tko je gledao\"))"
check "his own look is not logged" "$(Q -N -e "SELECT COUNT(*) FROM SensitiveAccessLog WHERE ClubID=$C AND ByUserID=$TONI")" "0"

echo
echo "== $PASSES passed, $FAILS failed"
[ "$FAILS" -eq 0 ] || exit 1
