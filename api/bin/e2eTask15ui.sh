#!/bin/bash
# ---------------------------------------------------------------------------
# Task 15 IN THE BROWSER (headless Chrome; docs/PLAN.md §4.6): reminders and debtors in the console and in the app's web
# build, against the local API.
#   the console  Dužnici i opomene (the treasurer): the debtors with the last reminder, a PAUSE set in the page (a day and
#                a reason), the Excel button; Danas (what would go out today and why not); Poslano; Koraci i tekstovi: the
#                club's own text saved, "what payers will get" shows it; after the statement is marked old: THE STOP and
#                the way to Izvadci i uplate
#   the app      the treasurer in "Klub" mode: ☰ › Dužnici (/klub/duznici): the debtors, the stop, a row opens the member;
#                the mother: Obavijesti shows the reminder in her language
#
#   JOBS=0 bash bin/withLocalServers.sh --app --klub -- bash bin/e2eTask15ui.sh
#        (needs the builds: the app's `npm run build:web`, the clubs' console's `npm run build:klub:code`)
#
# * The CODE PROFILE ONLY. It WRITES to the local database: accounts e2e15u-<run>-*@example.com and one club; it runs the
#   daily step `dunning` for TODAY (as the timer would).
# * Prints PASS / FAIL per check and exits 1 if any failed. Screenshots: /tmp/nt15/shots/.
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
  if [ -n "$b" ]; then out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H 'Content-Type: application/json' ${t:+-H "Authorization: Bearer $t"} ${PROOF:+-H "X-Reauth-Proof: $PROOF"} --data "$b")
  else out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" ${t:+-H "Authorization: Bearer $t"}); fi
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"dev-$RUN-$3\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"${4:-E2E}\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
account(){ signup "$(E $1)" "$PW" "$2" "$3"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1"; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
iban(){ node -e 'const b=process.argv[1];let r=0;for(const c of b+"172700")r=(r*10+Number(c))%97;console.log("HR"+String(98-r).padStart(2,"0")+b)' "$1"; }
day(){ node -e 'const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+Number(process.argv[1]));console.log(d.toISOString().slice(0,10))' -- "$1"; }
PW='Proba2026x'
E(){ echo "e2e15u-$RUN-$1@example.com"; }
APP="${APP:-http://localhost:4975}"
KLUB="${KLUB:-http://localhost:4976}"   # the clubs' console (task 75: klub, the board's screens; admin on 4973 is ours)
SHOTS=/tmp/nt15/shots; mkdir -p "$SHOTS"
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
body(){ echo "{\"eval\":\"document.body.innerText\",\"as\":\"$1\"}"; }
pause(){ echo "{\"eval\":\"new Promise(r => setTimeout(r, ${1:-600}))\",\"as\":\"_\"}"; }
go(){ echo "{\"goto\":\"$1\"}"; }
shot(){ echo "{\"shot\":\"$SHOTS/$1.png\",\"width\":${2:-390},\"height\":${3:-844}}"; }
ws(){ echo "{\"wait\":\"$1\",\"timeout\":${2:-15000}}"; }
cs(){ echo "{\"click\":\"$1\"}"; }
spa(){ echo "{\"eval\":\"(history.pushState({}, '', '$1'), window.dispatchEvent(new PopStateEvent('popstate')), true)\",\"as\":\"_\"}"; }
srvIn(){ echo "{\"size\":[1280,900]},$(go "$KLUB/login"),$(ws '#login-email' 30000),{\"fill\":\"#login-email\",\"value\":\"$1\"},{\"fill\":\"#login-password\",\"value\":\"$PW\"},$(cs 'button[type=submit]'),$(ws '.sidebar, [data-testid=club-switcher], nav' 30000),$(pause 600)"; }
appIn(){ echo "$(go "$APP$1"),$(w login-email 60000),$(f login-email "$2"),$(f login-password "$PW"),$(c login-submit)"; }
for u in "$APP" "$KLUB"; do curl -s -o /dev/null "$u/" || { echo "ERROR: nothing answers at $u" >&2; exit 1; }; done

echo "== run $RUN  (today $TODAY)"
echo "== 0. an active club with its account and a statement imported now; Luka (the mother) owes 8 days, Nika (nobody) 25 days"
account adm Admin; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra; PRES=$TOKEN; account blag Blanka; BLAG=$TOKEN; account taj Tanja; TAJ=$TOKEN; account mama Marta Horvatić; MAMA=$TOKEN
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E15U $RUN\",\"ShortName\":\"E15U $RUN\",\"Address\":\"Športska 15\",\"PostalCode\":\"42000\",\"City\":\"Varaždin\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"; C=$(j .ClubID)
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"
req POST "/clubs/$C/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$C/seasons" "$TAJ" "{\"Name\":\"$YEAR\",\"StartDate\":\"$((YEAR-1))-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"
SEASON=$(Q -N -e "SELECT SeasonID FROM Seasons WHERE ClubID=$C")
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; G11=$(j .GroupID)
req POST "/clubs/$C/members" "$TAJ" "{\"Name\":\"Luka\",\"Surname\":\"Horvatić\",\"BirthDate\":\"$((YEAR-10))-05-05\",\"JoinedDate\":\"$((YEAR-1))-01-10\",\"GroupIDs\":[$G11]}"; LUKA=$(j .MemberID)
req POST "/clubs/$C/members" "$TAJ" "{\"Name\":\"Nika\",\"Surname\":\"Babić\",\"BirthDate\":\"$((YEAR-10))-03-03\",\"JoinedDate\":\"$((YEAR-1))-01-10\",\"GroupIDs\":[$G11]}"; NIKA=$(j .MemberID)
req POST /persons/children "$MAMA" "{\"Name\":\"Luka\",\"Surname\":\"Horvatić\",\"BirthDate\":\"$((YEAR-10))-05-05\",\"Relation\":\"mother\"}"; PERSON=$(j .PersonID)
Q -e "UPDATE ClubMembers SET PersonID=$PERSON WHERE MemberID=$LUKA; UPDATE Clubs SET Status='active' WHERE ClubID=$C;"
CLUBIBAN=$(iban "1001005$(printf '%010d' $((RUN % 10000000000)))")
req POST /user/reauth "$PRES" "{\"Password\":\"$PW\"}"; PROOF=$(j .ReauthProof)
req POST "/clubs/$C/bank-accounts" "$PRES" "{\"Iban\":\"$CLUBIBAN\",\"BankName\":\"E2E\",\"HolderName\":\"NK E15U\",\"IsDefault\":1}"; PROOF=""
ACC=$(Q -N -e "SELECT BankAccountID FROM ClubBankAccounts WHERE ClubID=$C")
req POST "/clubs/$C/fees/plans" "$BLAG" "{\"SeasonID\":$SEASON,\"Name\":\"Trenarina U11\",\"IncomeType\":\"training\",\"AmountCents\":3600,\"Rhythm\":\"monthly\",\"Months\":[],\"DueDay\":15,\"GroupIDs\":[$G11]}"; PLAN=$(j .FeePlanID)
D8=$(day -8); D25=$(day -25)
req POST "/fees/members/$LUKA/charges" "$BLAG" "{\"FeePlanID\":$PLAN,\"Period\":\"${D8:0:4}${D8:5:2}\",\"DueDate\":\"$D8\"}"
req POST "/fees/members/$NIKA/charges" "$BLAG" "{\"FeePlanID\":$PLAN,\"Period\":\"${D25:0:4}${D25:5:2}\",\"DueDate\":\"$D25\"}"
Q -e "INSERT INTO BankStatements (ClubID, BankAccountID, Format, FileName, FileSha256, Iban) VALUES ($C, $ACC, 'camt053', 'e2e.xml', SHA2('e2e15u-$RUN', 256), '$CLUBIBAN')"
req POST /admin/jobs/run "$ADM" "{\"Step\":\"dunning\",\"AsOf\":\"$TODAY\"}"
for _ in $(seq 1 30); do [ "$(Q -N -e "SELECT COUNT(*) FROM DunningSent WHERE ClubID=$C AND State IN ('queued','sending')")" = "0" ] && break; req POST /admin/jobs/run "$ADM" '{"Step":"dunning-messages"}'; sleep 0.5; done
[ "$(Q -N -e "SELECT CONCAT(StepKey, '/', State) FROM DunningSent WHERE MemberID=$LUKA")" = "after/sent" ] && ok "the job ran today: Luka's mother got the 'after' reminder (mail + alert)" || no "job: $(Q -N -e "SELECT GROUP_CONCAT(CONCAT(StepKey, '/', State)) FROM DunningSent WHERE ClubID=$C")"

echo "== 1. THE CONSOLE (the treasurer)"
STEPS="$(srvIn "$(E blag)"),$(spa /club/debtors),$(w debtors-screen 20000),$(w debtors-table 20000),$(tx debtors-last-$LUKA last),$(tx debtors-overdue-$NIKA owed),$(has debtors-long-$NIKA long),$(has debtors-export xls),$(shot srv-debtors 1280 900)"
page "Dužnici: Luka's last reminder today (Podsjetnik), Nika 36,00 overdue and 'owes long' (25 days > 21), the Excel button" "[$STEPS]" \
  "(.last | test(\"Podsjetnik\")) and (.owed | test(\"36,00\")) and .long and .xls"
STEPS="$(srvIn "$(E blag)"),$(spa /club/debtors),$(w debtors-pause-btn-$NIKA 20000),$(c debtors-pause-btn-$NIKA),$(w debtors-pause-btn-$NIKA-reason 10000),$(f debtors-pause-btn-$NIKA-reason 'Dogovor s upravom'),$(c debtors-pause-btn-$NIKA-ok),$(w debtors-pause-btn-$NIKA-end 20000),$(tx debtors-pause-$NIKA pause),$(shot srv-debtors-paused 1280 900)"
page "a PAUSE set in the page (30 days, a reason): the row says until when and why" "[$STEPS]" "(.pause | test(\"pauza do\")) and (.pause | test(\"Dogovor s upravom\"))"
STEPS="$(srvIn "$(E blag)"),$(spa /club/debtors/today),$(w dunning-today-table 20000),$(tx dunning-today-status-$(Q -N -e "SELECT ChargeID FROM Charges WHERE MemberID=$LUKA") luka),$(tx dunning-today-status-$(Q -N -e "SELECT ChargeID FROM Charges WHERE MemberID=$NIKA") nika),$(shot srv-today 1280 900)"
page "Danas: Luka 'Već poslano', Nika 'Pauzirano'" "[$STEPS]" "(.luka | test(\"Već poslano\")) and (.nika | test(\"Pauzirano\"))"
STEPS="$(srvIn "$(E blag)"),$(spa /club/debtors/sent),$(w dunning-sent-table 20000),$(tx dunning-sent-row-$LUKA row)"
page "Poslano: Luka's message to Marta Horvatić, mailed" "[$STEPS]" "(.row | test(\"Marta Horvatić\")) and (.row | test(\"Poslano e-poštom\"))"
STEPS="$(srvIn "$(E blag)"),$(spa /club/debtors/settings),$(w dunning-settings-screen 20000),$(w dunning-step-after-texthr 20000),$(f dunning-step-after-texthr 'Dragi roditelji, za {{member}} je otvoreno {{amount}}.'),$(c dunning-settings-save),$(pause 1500),$(w dunning-sample-alert 20000),$(tx dunning-sample-alert alert),$(has dunning-sample-mail mail),$(shot srv-dunning-settings 1280 2400)"
page "Koraci i tekstovi: the club's own text for 'Podsjetnik' saved; 'what payers will get' shows it" "[$STEPS]" "(.alert | test(\"Dragi roditelji, za Luka H. je otvoreno 55,00\")) and .mail"
Q -e "UPDATE BankStatements SET ImportedAt = ImportedAt - INTERVAL 30 DAY WHERE ClubID=$C"
STEPS="$(srvIn "$(E blag)"),$(spa /club/debtors),$(w dunning-stop-statementOld 20000),$(tx dunning-stop-statementOld stop),$(has dunning-stop-import link),$(shot srv-debtors-stop 1280 700)"
page "the statement marked OLD: the console says no reminders go, why, and links to Izvadci i uplate" "[$STEPS]" "(.stop | test(\"Podsjetnici danas ne idu\")) and (.stop | test(\"30 dana\")) and .link"

echo "== 2. THE APP"
STEPS="$(appIn "/klub/duznici" "$(E blag)"),$(w klub-debtors-screen 40000),$(w klub-debtor-$LUKA 20000),$(has klub-debtors-stop-statementOld stop),$(tx klub-debtor-last-$LUKA last),$(shot app-klub-debtors 390 900),$(c klub-debtor-$LUKA),$(w member-fees-open 20000),{\"eval\":\"location.pathname\",\"as\":\"path\"}"
page "the treasurer in Klub mode: ☰ › Dužnici -- the stop, Luka's last reminder; a row opens the member's page" "[$STEPS]" "(.last | test(\"podsjetnik\")) and .stop and (.path == \"/klub/clanovi/$LUKA\")"
STEPS="$(appIn "/obavijesti" "$(E mama)"),$(pause 4000),$(body text),$(shot app-alerts 390 900)"
page "the mother: Obavijesti shows the reminder (Croatian, the club's step text)" "[$STEPS]" "(.text | test(\"Podsjetnik iz kluba E15U $RUN\"))"

echo
echo "== $PASSES passed, $FAILS failed  (club E15U $RUN = #$C; screenshots in $SHOTS)"
[ "$FAILS" = "0" ]
