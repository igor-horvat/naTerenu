#!/bin/bash
# ---------------------------------------------------------------------------
# Task 07 IN THE BROWSER (headless Chrome; docs/PLAN.md §3.1): the club request in the app's web
# build, and our admin's and the board's onboarding screens in the console.
#   the app      /prijava-kluba signed out -> sign-in -> the form; a wrong OIB; the lookup fills
#                the fields from the register; "Pošalji" -> "Čeka odobrenje"; the ☰ row
#   the site     "Prijavite klub" links to that route
#   the console  our admin: "RNO registar" (the last load), "Zahtjevi klubova" (the list, the
#                request with the register beside the typed data, approve only with the DPA),
#                the club page's checklist; the president: "Pokretanje kluba" (the checklist),
#                the sports / places / safeguarding panels in Postavke kluba, and GO ACTIVE
#
#   bash bin/e2eTask07ui.sh     # needs: the API (5190), the app's web build's preview (4975:
#                               # npm run build:web && npm run preview:web), BOTH console builds'
#                               # previews of a CODE build -- ours (4973: npm run build:code && npm
#                               # run preview) for our admin, klub's (4976: npm run build:klub:code &&
#                               # npm run preview:klub; task 75) for the president -- and the site's
#                               # (4974: npm run build:code && npm run preview)
#
# * The CODE PROFILE ONLY. It WRITES to the local database: accounts e2e7u-<run>-*@example.com,
#   one club, one register row per run (it loads docs/samples/rno-sample.csv plus that row).
# * Prints PASS / FAIL per check and exits 1 if any failed. Screenshots: /tmp/nt07/shots/.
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
Q=Q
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
expect(){ if [ "$STATUS" = "$2" ] && { [ -z "$3" ] || [ "$(echo "$BODY" | jq -r "$3" 2>/dev/null)" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"dev-$RUN-$3\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"E2E\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
account(){ signup "$(E $1)" "$PW" "$2"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1"; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
PW='Proba2026x'
E(){ echo "e2e7u-$RUN-$1@example.com"; }
APP="${APP:-http://localhost:4975}"
SHOTS=/tmp/nt07/shots; mkdir -p "$SHOTS"

page(){ STATUS=web; BODY=$(node "$PAGE" "$2" 2>&1)
  local errs='(.errors | length == 0)'
  [ "${REFUSED:-0}" = 1 ] && errs='([.errors[] | select(test("\\[ApiClient\\] HTTP 40[136]|Failed to load resource") | not)] | length == 0)'
  if [ "$(echo "$BODY" | jq -r "(.ok == true) and $errs and ($3)" 2>/dev/null)" = "true" ]; then ok "$1"; else no "$1"; fi; }
T(){ echo "[data-testid=$1]"; }
w(){ echo "{\"wait\":\"$(T $1)\",\"timeout\":${2:-15000}}"; }
c(){ echo "{\"click\":\"$(T $1)\"}"; }
f(){ echo "{\"fill\":\"$(T $1)\",\"value\":\"$2\"}"; }
tx(){ echo "{\"text\":\"$(T $1)\",\"as\":\"$2\"}"; }
has(){ echo "{\"eval\":\"!!document.querySelector('$(T $1)')\",\"as\":\"$2\"}"; }
val(){ echo "{\"eval\":\"document.querySelector('$(T $1)')?.value ?? null\",\"as\":\"$2\"}"; }
pause(){ echo "{\"eval\":\"new Promise(r => setTimeout(r, ${1:-600}))\",\"as\":\"_\"}"; }
go(){ echo "{\"goto\":\"$APP$1\"}"; }
path(){ echo "{\"eval\":\"location.pathname\",\"as\":\"$1\"}"; }
# until PATH AS : wait (up to 15 s) until the address bar says PATH.
until_(){ echo "{\"eval\":\"new Promise(r => { const t = Date.now(); const i = setInterval(() => { if (location.pathname === '$1' || Date.now() - t > 15000) { clearInterval(i); r(location.pathname); } }, 100); })\",\"as\":\"$2\"}"; }
back(){ echo "{\"eval\":\"history.back()\",\"as\":\"_\"},$(pause 500)"; }
# signInAt PATH EMAIL : a cold load of PATH signed out -> the sign-in form -> signed in.
signInAt(){ echo "$(go "$1"),$(w login-email 60000),$(f login-email "$2"),$(f login-password "$PW"),$(c login-submit)"; }
SRV="${SRV:-http://localhost:4973}"    # our console (admin): our admin's screens
KLUB="${KLUB:-http://localhost:4976}"   # the clubs' console (task 75): the board's screens
SITE="${SITE:-http://localhost:4974}"
shot(){ echo "{\"shot\":\"$SHOTS/$1.png\",\"width\":${2:-390},\"height\":${3:-844}}"; }
gos(){ echo "{\"goto\":\"$KLUB$1\"}"; }
ws(){ echo "{\"wait\":\"$1\",\"timeout\":${2:-15000}}"; }
cs(){ echo "{\"click\":\"$1\"}"; }
# srvIn EMAIL : the clubs' console's sign-in page (klub, 4976) -> signed in (the shell is there); adminIn EMAIL : ours (4973)
srvIn(){ echo "{\"size\":[1280,900]},$(gos /login),$(ws '#login-email' 30000),{\"fill\":\"#login-email\",\"value\":\"$1\"},{\"fill\":\"#login-password\",\"value\":\"$PW\"},$(cs 'button[type=submit]'),$(ws '.sidebar, [data-testid=club-switcher], nav' 30000),$(pause 600)"; }
adminIn(){ echo "{\"size\":[1280,900]},{\"goto\":\"$SRV/login\"},$(ws '#login-email' 30000),{\"fill\":\"#login-email\",\"value\":\"$1\"},{\"fill\":\"#login-password\",\"value\":\"$PW\"},$(cs 'button[type=submit]'),$(ws '.sidebar, [data-testid=club-switcher], nav' 30000),$(pause 600)"; }
# spa PATH : go to a console route without a reload (a reload would sign out: the token is in memory)
spa(){ echo "{\"eval\":\"(history.pushState({}, '', '$1'), window.dispatchEvent(new PopStateEvent('popstate')), true)\",\"as\":\"_\"}"; }
for u in "$APP" "$SRV" "$KLUB" "$SITE"; do curl -s -o /dev/null "$u/" || { echo "ERROR: nothing answers at $u" >&2; exit 1; }; done

echo "== run $RUN"
$Q -e "DELETE FROM Log4Procedures" 2>/dev/null

echo "== 0. accounts, and a register row for this run"
account adm Admin; $Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra; PRES=$TOKEN
[ -n "$ADM" ] && [ -n "$PRES" ] && ok "our admin and a future president" || no "accounts"
OIB1=$(oib)
{ cat "${HOMEDIR}docs/samples/rno-sample.csv"; echo "8$RUN;$OIB1;Odbojkaški klub E7U $RUN;Dvoranska 3;21000;Split;Udruga"; } > /tmp/nt07/rno.csv
STATUS=$(curl -s -o /tmp/nt07/dry.json -w '%{http_code}' -X POST "$API/clubs/admin/rno/dry-run" -H "Authorization: Bearer $ADM" -F "file=@/tmp/nt07/rno.csv;type=text/csv"); BODY=$(cat /tmp/nt07/dry.json)
req POST /clubs/admin/rno/apply "$ADM" "{\"Token\":\"$(j .Token)\"}"; expect "the register is loaded (the sample and this run's club)" 201 '.RowsTotal == 17'

echo "== 1. the app's web build: the club request"
REFUSED=1 page "/prijava-kluba signed out: sign-in first, then the request screen at its address" \
  "[$(signInAt /prijava-kluba "$(E pres)"),$(w club-request-screen 30000),$(until_ /prijava-kluba p),$(has cr-oib oib),$(has cr-form form),$(tx club-request-screen body)]" \
  '(.p == "/prijava-kluba") and (.oib == true) and (.form == false) and (.body | test("PRIJAVA KLUBA")) and (.body | test("Još niste poslali"))'
STEPS="$(signInAt /prijava-kluba "$(E pres)"),$(w club-request-screen 30000),$(f cr-oib "${OIB1:0:10}$(( (${OIB1:10:1} + 1) % 10 ))"),$(c cr-find),$(w cr-error),$(tx cr-error bad),$(has cr-form f0)"
# Task 60: one question per screen -- the data (each field a row -> its page; Točno), the four tax questions (the live note under
# Knjigovodstvo's), the year (said as required: Dalje is off with its reason), the role (none preselected; a tap goes on), the note.
STEPS="$STEPS,$(f cr-oib "$OIB1"),$(c cr-find),$(w cr-form),$(tx cr-found found),$(tx cr-row-legalName name),$(tx cr-row-city city),$(tx cr-row-rnoNumber rno)"
STEPS="$STEPS,$(c cr-row-shortName),$(w cr-shortName),$(f cr-shortName "OK E7U $RUN"),$(c cr-field-done-shortName),$(pause 400),$(tx cr-row-shortName short),$(c cr-next-data),$(w cr-step-legalForm),$(c cr-next-legalForm),$(w cr-step-vat),$(c cr-next-vat),$(w cr-step-profit),$(c cr-next-profit),$(w cr-switches),$(tx cr-switches sw)"
STEPS="$STEPS,$(c cr-books-double),$(pause 200),$(tx cr-switches sw2),$(c cr-books-single),$(c cr-next-books),$(w cr-step-founded),$(tx cr-step-founded noYear),$(f cr-founded 2001),$(c cr-next-founded),$(w cr-step-sports),$(w cr-sport-tenis),$(c cr-sport-tenis),$(w cr-sports-line),$(tx cr-sports-line sportsLine),$(c cr-next-sports),$(w cr-step-role),{\"eval\":\"document.querySelector('[data-testid=cr-role-president]').getAttribute('aria-selected')\",\"as\":\"rolePre\"},$(c cr-role-president),$(w cr-step-note),$(shot app-club-request),$(c cr-send),$(w cr-sent 20000),$(tx cr-sent sent),$(tx club-request-screen body),$(has cr-form f1)"
REFUSED=1 page "a wrong OIB is caught; the lookup fills the name, the town and the RNO number; one question per screen, no role preselected; the request is sent and waits" "[$STEPS]" \
  "(.bad | test(\"OIB nije ispravan\")) and (.f0 == false) and (.found | test(\"pronađen\")) and (.name | test(\"Odbojkaški klub E7U $RUN\")) and (.city | test(\"Split\")) and (.rno | test(\"8$RUN\")) and (.short | test(\"OK E7U $RUN\")) and (.sw | test(\"bez ograničenja\")) and (.sw2 | test(\"ne nude\")) and (.noYear | test(\"Upišite godinu osnivanja\")) and (.sportsLine | test(\"Tenis: tereni i rezervacije\")) and (.rolePre == \"false\") and (.sent | test(\"poslan\")) and (.body | test(\"Čeka odobrenje\")) and (.f1 == false)"
req GET /club-requests "$PRES"; expect "the request is in the API: open" 200 "(.requests | length) == 1 and .requests[0].Status == \"open\" and .requests[0].ShortName == \"OK E7U $RUN\""; RQ=$(j '.requests[0].RequestID')
REFUSED=1 page "the same OIB again: a request already waits (117022)" \
  "[$(signInAt /prijava-kluba "$(E pres)"),$(w club-request-screen 30000),$(f cr-oib "$OIB1"),$(c cr-find),$(w cr-error),$(tx cr-error e)]" '.e | test("već čeka")'
page "☰ has the row, and it opens the screen" \
  "[$(signInAt /izbornik "$(E pres)"),$(w menu-screen 30000),$(tx menu-clubRequest row),$(c menu-clubRequest),$(w club-request-screen),$(until_ /prijava-kluba p),$(w cr-request-$RQ),$(c cr-request-$RQ),$(w cr-status-$RQ),$(tx cr-status-$RQ st)]" \
  '(.row | test("Prijava kluba")) and (.p == "/prijava-kluba") and (.st | test("Čeka odobrenje"))'

echo "== 2. the site"
page "'Prijavite klub' links to the request in the app's web build" \
  "[{\"goto\":\"$SITE/\"},$(w club-request 20000),{\"eval\":\"document.querySelector('[data-testid=club-request]').getAttribute('href')\",\"as\":\"href\"}]" '.href | endswith("/prijava-kluba")'

echo "== 3. the console: our admin"
page "RNO registar: the date of the last load, how many rows, a search by OIB" \
  "[$(adminIn "$(E adm)"),$(spa /admin/rno),$(ws '[data-testid=rno-screen]'),$(tx rno-last last),$(tx rno-listed listed),{\"fill\":\"[data-testid=rno-q]\",\"value\":\"$OIB1\"},$(c rno-search),$(ws '[data-testid=rno-rows]'),$(tx rno-rows rows),$(shot srv-rno 1280 900)]" \
  "(.last | test(\"[0-9]{4}\")) and ((.listed | gsub(\"[^0-9]\"; \"\") | tonumber) >= 17) and (.rows | test(\"Odbojkaški klub E7U $RUN\"))"
STEPS="$(adminIn "$(E adm)"),$(spa /admin/club-requests),$(ws '[data-testid=requests-table]'),$(tx requests-table list),$(c request-$RQ),$(ws '[data-testid=club-request]'),$(tx request-compare cmp),$(tx request-dpa dpa),$(has request-not-in-register nir)"
STEPS="$STEPS,{\"eval\":\"document.querySelector('[data-testid=club-request] .action > button').disabled\",\"as\":\"approveOff\"},{\"eval\":\"location.pathname\",\"as\":\"p\"},$(shot srv-club-request 1280 1100)"
page "Zahtjevi klubova: the list, the request with the register beside the typed data; approve is off without the DPA" "[$STEPS]" \
  "(.list | test(\"OK E7U $RUN\")) and (.list | test(\"u registru\")) and (.cmp | test(\"Odbojkaški klub E7U $RUN\")) and (.cmp | test(\"Dvoranska 3\")) and (.dpa == \"Ne\") and (.nir == false) and (.approveOff == true) and (.p == \"/admin/club-requests/$RQ\")"
req GET "/clubs/admin/requests/$RQ" "$ADM"; C=$(j .request.ClubID)
req POST "/clubs/admin/$C/contracts" "$ADM" "{\"Kind\":\"dpa\",\"Status\":\"signed\",\"SignedOn\":\"$(date +%Y-%m-%d)\",\"SignedByName\":\"Petra E2E\"}"; K=$(j .ContractID)
printf '%%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%%%EOF\n' > /tmp/nt07/dpa.pdf
curl -s -o /dev/null -X POST "$API/clubs/admin/contracts/$K/file" -H "Authorization: Bearer $ADM" -F "file=@/tmp/nt07/dpa.pdf;type=application/pdf"
STEPS="$(adminIn "$(E adm)"),$(spa /admin/club-requests/$RQ),$(ws '[data-testid=club-request]'),$(ws '[data-testid=request-dpa]'),$(tx request-dpa dpa),$(cs '[data-testid=club-request] .action > button'),$(ws '.action__askrow > button'),{\"text\":\".action__asktitle\",\"as\":\"ask\"},$(ws 'input[type=password]'),{\"fill\":\"input[type=password]\",\"value\":\"$PW\"},$(cs '.action__askrow > button'),$(ws '[data-testid=request-approved]' 20000),$(tx request-approved done),$(pause 800),$(tx request-status st)"
page "with the signed DPA's PDF on record our admin approves (her password again, task 32); the asker becomes the president" "[$STEPS]" \
  '(.dpa | startswith("Da")) and (.ask | test("odobriti zahtjev")) and (.done | test("klub je u pripremi")) and (.done | test("predsjednik")) and (.st == "Odobren")'
req GET /clubs "$PRES"; expect "the club is setup and the asker has the role" 200 "(.clubs | length) == 1 and .clubs[0].ClubID == $C and .clubs[0].Status == \"setup\" and .clubs[0].Roles == \"president\""
page "the club's page shows the same checklist to our admin" \
  "[$(adminIn "$(E adm)"),$(spa /admin/clubs/$C),$(ws '[data-testid=checklist]'),{\"eval\":\"document.querySelector('[data-testid=checklist-dpa]').dataset.state\",\"as\":\"dpa\"},{\"eval\":\"document.querySelector('[data-testid=checklist-clubData]').dataset.state\",\"as\":\"data\"},{\"eval\":\"document.querySelector('[data-testid=checklist-members]').dataset.state\",\"as\":\"members\"},$(tx checklist-members mt)]" \
  '(.dpa == "done") and (.data == "todo") and (.members == "todo") and ((.mt | test("Dolazi sa zadatkom")) | not)'

echo "== 4. the console: the president"
STEPS="$(srvIn "$(E pres)"),$(spa /club/onboarding),$(ws '[data-testid=checklist]'),$(tx checklist-clubData data),$(tx checklist-board board),{\"eval\":\"document.querySelector('[data-testid=club-onboarding] .action > button').disabled\",\"as\":\"goOff\"},$(tx club-onboarding body),$(shot srv-onboarding 1280 1100)"
page "Pokretanje kluba: what is missing, and 'Aktiviraj klub' is off" "[$STEPS]" \
  '(.data | test("žiro račun")) and (.data | test("sport")) and (.data | test("e-pošta kluba")) and (.board | test("osoba za zaštitu djece")) and (.goOff == true) and (.body | test("roditeljima se ništa ne šalje"))'
STEPS="$(srvIn "$(E pres)"),$(spa /club/settings),$(ws '[data-testid=club-settings]'),$(c section-add),$(ws '[data-testid=section-form]'),{\"fill\":\"#sec-sport-id\",\"value\":\"odbojka\"},{\"fill\":\"#sec-months\",\"value\":\"24\"},$(c section-save),$(ws '[data-testid=section-row-odbojka]'),$(tx sections-table sec)"
STEPS="$STEPS,$(c place-add),$(ws '[data-testid=place-form]'),{\"fill\":\"#pl-name\",\"value\":\"Gradska dvorana\"},{\"eval\":\"(() => { const s = document.querySelector('#pl-kind'); const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; set.call(s, 'hall'); s.dispatchEvent(new Event('change', { bubbles: true })); return s.value; })()\",\"as\":\"kind\"},$(c place-save),$(ws '[data-testid=places-table]'),$(tx places-table pl)"
STEPS="$STEPS,{\"eval\":\"(() => { const s = document.querySelector('[data-testid=safeguarding-pick]'); const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; set.call(s, s.options[s.options.length - 1].value); s.dispatchEvent(new Event('change', { bubbles: true })); return s.options[s.options.length - 1].text; })()\",\"as\":\"who\"},$(c safeguarding-save),$(ws 'input[type=password]'),{\"fill\":\"input[type=password]\",\"value\":\"$PW\"},$(c safeguarding-save-ok),$(pause 1200),$(has fiscal-notice fiscal),$(shot srv-club-settings 1280 2400)"
page "Postavke kluba: a sport with its medical interval, a place, the safeguarding contact (the password, task 32)" "[$STEPS]" \
  '(.sec | test("Odbojka")) and (.sec | test("24 mj")) and (.pl | test("Gradska dvorana")) and (.pl | test("Dvorana")) and (.who | test("Petra")) and (.fiscal == false)'
req GET "/clubs/$C" "$PRES"; expect "they are stored (Tenis from the request with its 12 months, Odbojka with the 24 typed)" 200 "(.sections | length) == 2 and ([.sections[] | select(.SportCode == \"tenis\")][0].MedicalMonths == 12) and ([.sections[] | select(.SportCode == \"odbojka\")][0].MedicalMonths == 24) and (.places | length) == 1 and .places[0].Kind == \"hall\" and .club.SafeguardingUserID == $($Q -N -e "SELECT UserID FROM Users WHERE Email='$(E pres)'")"
req PUT "/clubs/$C" "$PRES" "{\"ContactEmail\":\"ok$RUN@example.com\"}"
req POST "/clubs/$C/bank-accounts" "$PRES" "{\"Iban\":\"HR1210010051863000160\",\"IsDefault\":1,\"Password\":\"$PW\"}"; expect "the contact and the IBAN (by the API: the step-up form is task 03's)" 201 '.BankAccountID > 0'
# Since task 08 the structure and the members are ● lines that are checked: a season, a group and a member (by the API).
req GET "/clubs/$C" "$PRES"; SEC=$(j '.sections[0].SectionID')
req POST "/clubs/$C/seasons" "$PRES" '{"Name":"2026/27","StartDate":"2026-08-01","EndDate":"2027-07-31"}'
req POST "/clubs/$C/groups" "$PRES" "{\"Name\":\"Kadetkinje\",\"SectionID\":$SEC}"
req POST "/clubs/$C/members" "$PRES" '{"Name":"Prva","Surname":"Clanica"}'; expect "a season, a group and the first member (task 08's lines)" 201 '.MemberNo == 1'
STEPS="$(srvIn "$(E pres)"),$(spa /club/onboarding),$(ws '[data-testid=checklist]'),{\"eval\":\"[...document.querySelectorAll('[data-testid=checklist] tr')].filter(r => r.dataset.state === 'todo').map(r => r.dataset.testid).join(',')\",\"as\":\"todo\"},{\"eval\":\"document.querySelector('[data-testid=club-onboarding] .action > button').disabled\",\"as\":\"goOff\"}"
STEPS="$STEPS,$(cs '[data-testid=club-onboarding] .action > button'),$(ws '.action__askrow > button'),$(cs '.action__askrow > button'),{\"wait\":\"[data-testid=checklist-active][data-state=done]\",\"timeout\":20000},$(tx club-onboarding body),$(shot srv-onboarding-active 1280 1100)"
page "every ● line that can be checked is green (fees, the sign-up form and the preview are not ● lines: tasks 10-12 built them): the president goes active" "[$STEPS]" '(.todo == "checklist-fees,checklist-signupForm,checklist-preview,checklist-active") and (.goOff == false) and (.body | test("Klub je aktivan"))'
req GET "/clubs/$C/checklist" "$PRES"; expect "the club is active" 200 '.Status == "active"'

echo "== 5. no proc errors"
N=$($Q -N -e "SELECT COUNT(*) FROM Log4Procedures"); [ "$N" = "0" ] && ok "Log4Procedures is empty" || { STATUS=""; BODY=$($Q -N -e "SELECT Log FROM Log4Procedures LIMIT 5"); no "proc errors ($N)"; }

echo
echo "== $PASSES passed, $FAILS failed   (screenshots: $SHOTS)"
[ "$FAILS" = "0" ]
