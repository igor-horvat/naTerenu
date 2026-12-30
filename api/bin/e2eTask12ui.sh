#!/bin/bash
# ---------------------------------------------------------------------------
# Task 12 IN THE BROWSER (headless Chrome; docs/PLAN.md §4.3): fee plans and charges on the console and in the app's
# web build, against the local API.
#   the console  Članarine -> Planovi: the plans, "this version issues no invoice", a new plan through the form -- a
#                KOTIZACIJA shows "Za kotizaciju je potreban račun ..." and the two opinions; Obračun: the treasurer
#                drafts the period, the draft shows the sibling discount, IZDAJTE; a second draft: "nothing new";
#                Terećenja: the references, STORNIRAJTE asks for a reason (the OK button is off without one);
#                the member card: the balance, an opening balance by hand; the secretary's Članovi says "duguje" and
#                her menu has no Članarine
#   the app      "Klub" mode: THE COACH'S ROSTER HAS THE FEES ICON (owes long / fine) AND NO AMOUNT; a member's page:
#                the coach one word, the secretary "Duguje", the treasurer the card with the balance;
#                "Moje": the mother's Početna shows the open fees, ☰ -> Članarine the member with what is open and
#                the card with the data to pay (the club's IBAN, model and reference); A HELPER SEES NOTHING
#
#   bash bin/e2eTask12ui.sh     # needs: the API (5190), the app's web build's preview (4975: npm run build:web &&
#                               # npm run preview:web) and the clubs' console's preview of a CODE build (4976: npm run
#                               # build:klub:code && npm run preview:klub; task 75)
#
# * The CODE PROFILE ONLY. It WRITES to the local database: accounts e2e12u-<run>-*@example.com and one club.
# * Prints PASS / FAIL per check and exits 1 if any failed. Screenshots: /tmp/nt12/shots/.
# ---------------------------------------------------------------------------
source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}
if [ "${ON_SERVER}" = "1" ] || [ "${DEPLOY_ENV}" != "code" ]; then
    echo "ERROR: the end-to-end run is for the local (code) profile only." >&2
    exit 1
fi
resolveDbCreds || exit 1
for t in curl jq node; do command -v $t >/dev/null 2>&1 || { echo "ERROR: $t not found" >&2; exit 1; }; done
[ -f dist/modules/core/fees/feeReference.js ] || { echo "ERROR: no dist/ -- npm run build first" >&2; exit 1; }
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
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"dev-$RUN-$3\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"E2E\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
account(){ signup "$(E $1)" "$PW" "$2"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1"; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
uidOf(){ $Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
ref(){ node -e 'const f=require("./dist/modules/core/fees/feeReference.js");console.log(f.feeReference(Number(process.argv[1]),process.argv[2],Number(process.argv[3])))' "$1" "$2" "$3"; }
day(){ node -e 'const d=new Date();d.setHours(12);d.setDate(d.getDate()+Number(process.argv[1]));console.log(d.toISOString().slice(0,10))' -- "$1"; }
PW='Proba2026x'
E(){ echo "e2e12u-$RUN-$1@example.com"; }
APP="${APP:-http://localhost:4975}"
KLUB="${KLUB:-http://localhost:4976}"   # the clubs' console (task 75: klub, the board's screens; admin on 4973 is ours)
SHOTS=/tmp/nt12/shots; mkdir -p "$SHOTS"
YEAR=$(date +%Y); P=$(date +%Y%m); PL="${P:4:2}/${P:0:4}"

page(){ STATUS=web; BODY=$(node "$PAGE" "$2" 2>&1)
  local errs='(.errors | length == 0)'
  [ "${REFUSED:-0}" = 1 ] && errs='([.errors[] | select(test("\\[ApiClient\\] HTTP 40[1346]|Failed to load resource") | not)] | length == 0)'
  if [ "$(echo "$BODY" | jq -r "(.ok == true) and $errs and ($3)" 2>/dev/null)" = "true" ]; then ok "$1"; else no "$1"; fi; }
T(){ echo "[data-testid=$1]"; }
w(){ echo "{\"wait\":\"$(T $1)\",\"timeout\":${2:-15000}}"; }
c(){ echo "{\"click\":\"$(T $1)\"}"; }
f(){ echo "{\"fill\":\"$(T $1)\",\"value\":\"$2\"}"; }
# sel TESTID VALUE : picks an <option> of a React-controlled <select>
sel(){ echo "{\"eval\":\"(() => { const el = document.querySelector('$(T $1)'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, '$2'); el.dispatchEvent(new Event('change', { bubbles: true })); return el.value; })()\",\"as\":\"_\"}"; }
tx(){ echo "{\"text\":\"$(T $1)\",\"as\":\"$2\"}"; }
has(){ echo "{\"eval\":\"!!document.querySelector('$(T $1)')\",\"as\":\"$2\"}"; }
dis(){ echo "{\"eval\":\"document.querySelector('$(T $1)')?.disabled ?? null\",\"as\":\"$2\"}"; }
pause(){ echo "{\"eval\":\"new Promise(r => setTimeout(r, ${1:-600}))\",\"as\":\"_\"}"; }
go(){ echo "{\"goto\":\"$APP$1\"}"; }
signInAt(){ echo "$(go "$1"),$(w login-email 60000),$(f login-email "$2"),$(f login-password "$PW"),$(c login-submit)"; }
shot(){ echo "{\"shot\":\"$SHOTS/$1.png\",\"width\":${2:-390},\"height\":${3:-844}}"; }
gos(){ echo "{\"goto\":\"$KLUB$1\"}"; }
ws(){ echo "{\"wait\":\"$1\",\"timeout\":${2:-15000}}"; }
cs(){ echo "{\"click\":\"$1\"}"; }
srvIn(){ echo "{\"size\":[1280,900]},$(gos /login),$(ws '#login-email' 30000),{\"fill\":\"#login-email\",\"value\":\"$1\"},{\"fill\":\"#login-password\",\"value\":\"$PW\"},$(cs 'button[type=submit]'),$(ws '.sidebar, [data-testid=club-switcher], nav' 30000),$(pause 600)"; }
spa(){ echo "{\"eval\":\"(history.pushState({}, '', '$1'), window.dispatchEvent(new PopStateEvent('popstate')), true)\",\"as\":\"_\"}"; }
BODYTXT='{"eval":"document.body.textContent","as":"body"}'
for u in "$APP" "$KLUB"; do curl -s -o /dev/null "$u/" || { echo "ERROR: nothing answers at $u" >&2; exit 1; }; done

echo "== run $RUN  (period $P)"
$Q -e "DELETE FROM Log4Procedures" 2>/dev/null

echo "== 0. an ACTIVE club with its board, a coach, a group, members, a plan and a sibling discount (through the API)"
account adm Admin; $Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra; PRES=$TOKEN; account taj Tanja; TAJ=$TOKEN; account blag Blanka; BLAG=$TOKEN; account tren Teo; TREN=$TOKEN
account mama Marta; MAMA=$TOKEN; account baka Bara; BAKA=$TOKEN
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E12U $RUN Osijek\",\"ShortName\":\"E12U $RUN\",\"Address\":\"Igrališna 12\",\"PostalCode\":\"31000\",\"City\":\"Osijek\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"
C=$(j .ClubID)
$Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$C"
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"
req POST "/clubs/$C/bank-accounts" "$PRES" "{\"Iban\":\"HR2923600001102345678\",\"BankName\":\"Demo banka\",\"IsDefault\":1,\"Password\":\"$PW\"}"
req POST "/clubs/$C/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$C/seasons" "$TAJ" "{\"Name\":\"$YEAR\",\"StartDate\":\"$YEAR-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"
SEASON=$($Q -N -e "SELECT SeasonID FROM Seasons WHERE ClubID=$C")
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; G11=$(j .GroupID)
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E tren)\",\"Role\":\"coach\",\"GroupIDs\":[$G11]}"
member(){ req POST "/clubs/$C/members" "$TAJ" "{\"Name\":\"$1\",\"Surname\":\"$2\",\"BirthDate\":\"$3\",\"JoinedDate\":\"$YEAR-01-10\",\"GroupIDs\":[$G11]}"; j .MemberID; }
LUKA=$(member Luka Horvatić "$((YEAR-10))-05-05"); EMA=$(member Ema Horvatić "$((YEAR-10))-07-07"); PETAR=$(member Petar Jurić "$((YEAR-10))-09-09")
NO(){ $Q -N -e "SELECT MemberNo FROM ClubMembers WHERE MemberID=$1"; }
req POST /persons/children "$MAMA" "{\"Name\":\"Luka\",\"Surname\":\"Horvatić\",\"BirthDate\":\"$((YEAR-10))-05-05\",\"Relation\":\"mother\"}"; PERSON=$(j .PersonID)
$Q -e "UPDATE ClubMembers SET PersonID=$PERSON WHERE MemberID=$LUKA; INSERT INTO Guardians (ChildPersonID, AdultUserID, Relation, Level) VALUES ($PERSON, $(uidOf baka), 'grandmother', 'helper');"
req POST "/clubs/$C/fees/plans" "$BLAG" "{\"SeasonID\":$SEASON,\"Name\":\"Trenarina U11\",\"IncomeType\":\"training\",\"AmountCents\":3500,\"Rhythm\":\"monthly\",\"Months\":[],\"DueDay\":15,\"GroupIDs\":[$G11]}"; PL1=$(j .FeePlanID)
req POST "/fees/members/$EMA/rules" "$BLAG" "{\"Kind\":\"discount\",\"FeePlanID\":$PL1,\"Percent\":20,\"Reason\":\"sibling\"}"
[ -n "$C" ] && [ "$LUKA" -gt 0 ] 2>/dev/null && [ "$PL1" -gt 0 ] 2>/dev/null && ok "the club, three members of U11, the plan and Ema's sibling discount" || no "setup"

echo "== 1. THE CONSOLE (the treasurer): Planovi"
STEPS="$(srvIn "$(E blag)"),$(spa /club/fees),$(ws '[data-testid=fees-plans-table]'),$(tx fees-plans-table plans),$(tx fees-no-invoice noinv),$(cs '.header__tools button[title=\"Novi plan\"]'),$(ws '[data-testid=fees-plan-form]')"
STEPS="$STEPS,$(tx fees-plan-income-help help0),$(sel fees-plan-income event_fee),$(ws '[data-testid=fees-plan-invoice-warning]'),$(tx fees-plan-invoice-warning warn),$(tx fees-plan-income-help help1),$(has fees-plan-opinion-1 op)"
STEPS="$STEPS,$(sel fees-plan-income training),$(ws '[data-testid=fees-plan-accountant]'),$(has fees-plan-invoice-warning warn2),$(sel fees-plan-income event_fee)"
STEPS="$STEPS,$(f fees-plan-name 'Kotizacija turnir'),$(f fees-plan-amount '15,00'),$(sel fees-plan-rhythm one_off),$(ws '[data-testid=fees-plan-oneoff]'),$(f fees-plan-oneoff "$((YEAR+1))-05-20"),$(c fees-plan-group-$G11),$(shot srv-fee-plan 1280 1500),$(c fees-plan-save),$(ws '[data-testid=fees-plan-row-2]'),$(tx fees-plan-row-2 row2)"
page "Planovi: the plan with its number, 'no invoice is issued'; a KOTIZACIJA warns about the invoice and links the opinions; a training fee names the accountant; a plan saved through the form gets number 2" "[$STEPS]" \
  "(.plans | test(\"Trenarina U11\")) and (.plans | test(\"35,00\")) and (.noinv | test(\"ne izdaje račune\")) and (.help0 | test(\"jednako za sve članove\")) and (.warn == \"Za kotizaciju je potreban račun za svakog platitelja: izdajte ga izvan aplikacije.\") and (.help1 | test(\"pojedinačan račun\")) and (.op == true) and (.warn2 == false) and (.row2 | test(\"Kotizacija turnir\")) and (.row2 | test(\"15,00\")) and (.row2 | test(\"Kotizacija\"))"
req GET "/clubs/$C/fees/plans" "$BLAG"; expect "it is saved: plan number 2, a one-off kotizacija of 15,00 for U11" 200 '([.plans[] | select(.PlanNo == 2)][0] | .IncomeType == "event_fee" and .AmountCents == 1500 and .Rhythm == "one_off" and .Groups == "U11")'

echo "== 2. Obračun: draft -> the amounts -> IZDAJTE; again: nothing new"
STEPS="$(srvIn "$(E blag)"),$(spa /club/fees/runs),$(ws '[data-testid=fees-run-period]'),$(pause 500),$(c fees-run-draft),$(ws '[data-testid=fees-run-table]' 20000),$(tx fees-run-draft-note dnote),$(tx fees-run-to-issue n),$(tx fees-run-total total)"
STEPS="$STEPS,$(tx fees-line-amount-$EMA-1 ema),$(tx fees-line-$EMA-1 emarow),$(tx fees-line-amount-$LUKA-1 luka),$(shot srv-fee-run 1280 1100),$(c fees-run-issue),$(ws '[data-testid=fees-run-issue-ok]'),$(c fees-run-issue-ok),$(ws '[data-testid=fees-run-issued-note]' 20000),$(tx fees-run-table issued)"
STEPS="$STEPS,$(spa /club/fees/runs),$(ws '[data-testid=fees-runs-table]'),$(pause 400),$(c fees-run-draft),$(ws '[data-testid=fees-runs-note]' 20000),$(tx fees-runs-note again),$(tx fees-runs-table runs)"
page "the draft: three lines, 98,00 in all, Ema 28,00 with 'brat ili sestra', 'nitko ga ne duguje'; ISSUED: the lines show their references; a second draft says there is nothing new" "[$STEPS]" \
  "(.dnote | test(\"nitko ga ne duguje\")) and (.n == \"3\") and (.total | test(\"98,00\")) and (.ema | test(\"28,00\")) and (.emarow | test(\"brat ili sestra\")) and (.luka | test(\"35,00\")) and (.issued | test(\"HR01 $(ref "$(NO $LUKA)" "$P" 1)\")) and (.again | test(\"nema ničega novog\")) and (.runs | test(\"izdan\")) and (.runs | test(\"98,00\"))"
check "three charges exist, issued by the treasurer; no second run" "$($Q -N -e "SELECT CONCAT((SELECT COUNT(*) FROM Charges WHERE ClubID=$C AND IssuedByUserID=$(uidOf blag)), '/', (SELECT COUNT(*) FROM ChargeRuns WHERE ClubID=$C))")" "3/1"
CPETAR=$($Q -N -e "SELECT ChargeID FROM Charges WHERE MemberID=$PETAR"); CLUKA=$($Q -N -e "SELECT ChargeID FROM Charges WHERE MemberID=$LUKA")

echo "== 3. Terećenja: STORNIRAJTE asks for a reason; the member card and an opening balance"
STEPS="$(srvIn "$(E blag)"),$(spa /club/fees/charges),$(ws '[data-testid=fees-charges-table]'),$(tx fees-charges-table list),$(tx fees-charges-open open),$(c fees-charge-cancel-$CPETAR),$(ws '[data-testid=fees-charge-cancel-'$CPETAR'-ok]'),$(dis fees-charge-cancel-$CPETAR-ok off0)"
STEPS="$STEPS,$(f fees-charge-cancel-reason-$CPETAR 'Pogrešan iznos'),$(pause 200),$(dis fees-charge-cancel-$CPETAR-ok off1),$(c fees-charge-cancel-$CPETAR-ok),$(pause 1500),$(tx fees-charge-status-$CPETAR st),$(tx fees-charge-row-$CPETAR row),$(has fees-charge-cancel-$CPETAR still),$(shot srv-fee-charges 1280 900)"
page "Terećenja: the references and what is open; cancelling is OFF until a reason is typed; cancelled, with the reason in the row" "[$STEPS]" \
  "(.list | test(\"HR01 $(ref "$(NO $EMA)" "$P" 1)\")) and (.open | test(\"98,00\")) and (.off0 == true) and (.off1 == false) and (.st == \"stornirano\") and (.row | test(\"Pogrešan iznos\")) and (.still == false)"
check "the cancellation is in the audit with its reason" "$($Q -N -e "SELECT JSON_UNQUOTE(JSON_EXTRACT(Details, '\$.reason')) FROM AdminActions WHERE Action='fees.charge-cancel' AND TargetID=$CPETAR AND Result=1")" "Pogrešan iznos"
STEPS="$(srvIn "$(E blag)"),$(spa /club/fees/members),$(ws '[data-testid=fees-cards-table]'),$(tx fees-card-balance-$LUKA lb),$(c fees-card-open-$LUKA),$(ws '[data-testid=fees-card-ledger]'),$(tx fees-card-balance b0),$(tx fees-card-state s0)"
STEPS="$STEPS,$(f fees-card-opening-amount '20,00'),$(f fees-card-opening-date "$(day -40)"),$(c fees-card-opening-save),$(ws '[data-testid=fees-card-note]' 20000),$(pause 800),$(tx fees-card-balance b1),$(tx fees-card-state s1),$(tx fees-card-ledger ledger),$(has fees-card-has-opening has),$(shot srv-fee-card 1280 1400)"
page "Kartice članova -> Luka's card: 35,00; an opening debt of 20,00 from forty days ago -> 55,00 and 'duguje dugo'; the card lists both lines with the balance" "[$STEPS]" \
  "(.lb | test(\"35,00\")) and (.b0 | test(\"35,00\")) and (.s0 == \"u redu\") and (.b1 | test(\"55,00\")) and (.s1 == \"duguje dugo\") and (.ledger | test(\"Početno stanje\")) and (.ledger | test(\"Trenarina U11 $PL\")) and (.has == true)"

echo "== 4. the secretary in the console: 'duguje', and no Članarine"
STEPS="$(srvIn "$(E taj)"),$(spa /club/members),$(ws '[data-testid=members-owes-'$LUKA']' 20000),$(tx members-owes-$LUKA owes),$(has members-owes-$EMA ema),{\"eval\":\"document.querySelector('.sidebar')?.textContent ?? document.body.textContent\",\"as\":\"menu\"},$(spa /club/members/$LUKA),$(ws '[data-testid=member-fees-owes]' 20000),$(tx member-fees-panel panel),$(has member-fees-balance bal),$(spa /club/fees),$(pause 1200),$(has fees-plans-screen fees)"
REFUSED=1 page "Članovi: Luka 'duguje', Ema not; her menu has no Članarine; the member's page says 'duguje' and no amount; /club/fees is not hers" "[$STEPS]" \
  '(.owes == "duguje") and (.ema == false) and ((.menu | test("Članarine")) | not) and (.panel | test("duguje")) and ((.panel | test("€")) | not) and (.bal == false) and (.fees == false)'

echo "== 5. THE APP, 'Klub' mode: the coach's roster has the icon and no amount"
STEPS="{\"size\":[1280,900]},$(signInAt /klub/grupe/$G11 "$(E tren)"),$(w roster-screen 30000),$(w roster-row-$LUKA 20000),$(has roster-icons-$LUKA-fees-bad luka),$(has roster-icons-$EMA-fees-ok ema),$(has roster-icons-$LUKA-rsvp-later rsvp),$(tx roster-screen body),$(shot app-roster)"
STEPS="$STEPS,$(c roster-row-$LUKA),$(w member-screen),$(w member-fees-open 20000),$(c member-fees-open),$(w member-fees 20000),$(tx member-fees fees),$(has member-fees-balance bal)"
page "the coach's roster: Luka's fees icon is 'owes long', Ema's fine, rsvp still grey -- AND NO AMOUNT ANYWHERE; the member's page says one word" "[$STEPS]" \
  '(.luka == true) and (.ema == true) and (.rsvp == true) and ((.body | test("€")) | not) and (.fees | test("duguje dugo")) and ((.fees | test("€")) | not) and (.bal == false)'
page "the secretary on the member's page: 'Duguje', no amount" \
  "[{\"size\":[1280,900]},$(signInAt /klub/clanovi/$LUKA "$(E taj)"),$(w member-screen 30000),$(w member-fees-open 20000),$(c member-fees-open),$(w member-fees-owes 20000),$(tx member-fees fees),$(has member-fees-balance bal)]" '(.fees | test("Duguje")) and ((.fees | test("€")) | not) and (.bal == false)'
page "the treasurer on the member's page: THE CARD -- the balance 55,00, what is overdue, both lines" \
  "[{\"size\":[1280,900]},$(signInAt /klub/clanovi/$LUKA "$(E blag)"),$(w member-screen 30000),$(w member-fees-open 20000),$(c member-fees-open),$(w member-fees-balance 20000),$(tx member-fees-balance bal),$(tx member-fees-overdue od),$(tx member-fees fees),$(shot app-member-card)]" \
  '(.bal | test("55,00")) and (.od | test("20,00")) and (.fees | test("Početno stanje")) and (.fees | test("Trenarina U11"))'

echo "== 6. THE APP, 'Moje': the mother sees the fees; a helper nothing"
STEPS="$(signInAt / "$(E mama)"),$(w home-people 30000),$(w home-fees-$LUKA 20000),$(tx home-fees-$LUKA card),$(c home-fees-$LUKA),$(w fees-member-screen),$(w fees-balance 20000),$(tx fees-balance bal),$(tx fees-state st),$(tx fees-charge-$CLUKA amt),$(shot app-fees-card 390 1500),$(c fees-plati-$CLUKA),$(w slip-copy-reference-value 20000),$(tx slip-copy-reference-value ref),$(tx slip-copy-iban-value iban)"
STEPS="$STEPS,$(go /clanarine),$(w fees-screen 30000),$(w fees-member-$LUKA 20000),$(tx fees-member-$LUKA open),$(tx fees-member-$LUKA due)"
page "Početna: Luka's 'Za platiti' tile (task 48; it was the 'Otvorene članarine' card); his card: 55,00 to pay, 'duguje dugo', the charge with THE CLUB'S IBAN, MODEL AND REFERENCE; ☰ -> Članarine lists him with what is open and overdue" "[$STEPS]" \
  "(.card | test(\"Za platiti\")) and (.card | test(\"55,00\")) and (.card | test(\"dospjelo 20,00\")) and (.bal | test(\"55,00\")) and (.st | test(\"duguje dugo\")) and (.ref == \"HR01 $(ref "$(NO $LUKA)" "$P" 1)\") and (.iban == \"HR29 2360 0001 1023 4567 8\") and (.amt | test(\"35,00\")) and (.open | test(\"55,00\")) and (.due | test(\"dospjelo 20,00\"))"
REFUSED=1 page "THE GRANDMOTHER (a helper): Članarine is empty, Početna has no fees card, and the child's card is refused" \
  "[$(signInAt /clanarine "$(E baka)"),$(w fees-screen 30000),$(w fees-empty 20000),$(has fees-member-$LUKA row),$(go /),$(w home-people 30000),$(pause 1500),$(has home-fees fees),$(go /clanarine/$LUKA),$(w fees-error 30000),$(tx fees-error err),$(has fees-balance bal)]" \
  '(.row == false) and (.fees == false) and (.err | test("roditelj|skrbnik"; "i")) and (.bal == false)'
check "no procedure logged an SQL error" "$($Q -N -e "SELECT COUNT(*) FROM Log4Procedures")" "0"

echo
echo "== $PASSES passed, $FAILS failed  (club $C, run $RUN; screenshots in $SHOTS)"
[ "$FAILS" -eq 0 ]
