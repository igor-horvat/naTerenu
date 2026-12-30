#!/bin/bash
# ---------------------------------------------------------------------------
# The BROWSER RUN of task 22 (docs/PLAN.md §4.14; tasks/22-*): THE TREASURY in headless Chrome, on a THROW-AWAY club.
#   * the console's Blagajna as the treasurer: the cash box's balance, "Novi unos" -> a cash bill with its PHOTO (the file put
#     into the form) -> the entry's page with ISPLATNICA I-1/<year>, its PDF button and the attachment; the entries list with the
#     running balance; Računi, zaključavanje i izvoz (the check of last month); the fiscal notice for a club outside the plain case;
#   * the app's "Klub" › Blagajna (the web build) as the treasurer: the balance, a quick cash expense -> ISPLATNICA I-2/<year>;
#   * the secretary has no Blagajna in the console's menu.
#
#   PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh --app --klub -- bash bin/e2eTask22ui.sh
#
# Needs the clubs' console's CODE build on 4976 (npm run build:klub:code) and the app's web build on 4975 (npm run build:web). Writes to the
# local database (accounts e2e22u-<run>-*@example.com, the club "E22U <run>"). Screenshots in /tmp/nt22/shots.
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
PW='Proba2026x'
E(){ echo "e2e22u-$RUN-$1@example.com"; }
APP="${APP:-http://localhost:4975}"
KLUB="${KLUB:-http://localhost:4976}"   # the clubs' console (task 75: klub, the board's screens; admin on 4973 is ours)
SHOTS=/tmp/nt22/shots; mkdir -p "$SHOTS"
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
# a React-controlled <select>: the value through the native setter, then 'change'
sel(){ echo "{\"eval\":\"(() => { const el = document.querySelector('$(T $1)'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, '$2'); el.dispatchEvent(new Event('change', { bubbles: true })); return el.value; })()\",\"as\":\"sel_$1\"}"; }
srvIn(){ echo "{\"size\":[1280,900]},$(go "$KLUB/login"),$(ws '#login-email' 30000),{\"fill\":\"#login-email\",\"value\":\"$1\"},{\"fill\":\"#login-password\",\"value\":\"$PW\"},$(cs 'button[type=submit]'),$(ws '.sidebar, [data-testid=club-switcher], nav' 30000),$(pause 600)"; }
appIn(){ echo "$(go "$APP$1"),$(w login-email 60000),$(f login-email "$2"),$(f login-password "$PW"),$(c login-submit)"; }
for u in "$APP" "$KLUB"; do curl -s -o /dev/null "$u/" || { echo "ERROR: nothing answers at $u" >&2; exit 1; }; done

echo "== run $RUN  (today $TODAY)"
echo "== 0. an active club with its account; the treasurer and the secretary"
account adm Admin; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra; PRES=$TOKEN; account blag Blanka Blagić; BLAG=$TOKEN; account taj Tanja; TAJ=$TOKEN
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E22U $RUN\",\"ShortName\":\"E22U $RUN\",\"Address\":\"Športska 22\",\"PostalCode\":\"31400\",\"City\":\"Đakovo\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"; C=$(j .ClubID)
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"
req POST /user/reauth "$PRES" "{\"Password\":\"$PW\"}"; PROOF=$(j .ReauthProof)
req POST "/clubs/$C/bank-accounts" "$PRES" "{\"Iban\":\"$(iban "1001005$(printf '%010d' $((RUN % 10000000000)))")\",\"BankName\":\"E2E banka\",\"HolderName\":\"NK E22U\",\"IsDefault\":1}"; PROOF=""
Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$C"
req GET "/clubs/$C/treasury" "$BLAG"; CASH=$(j '.accounts[0].AccountID')
req PUT "/clubs/$C/treasury/accounts/$CASH" "$BLAG" "{\"OpeningCents\":20000,\"OpeningDate\":\"$YEAR-01-01\"}"
[ -n "$C" ] && [ "$STATUS" = 200 ] && ok "the club #$C, the cash box opens with 200,00" || no "setup"
printf '\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00 racun e2e22u %s \xff\xd9' "$RUN" > /tmp/nt22/racun-ui.jpg

echo "== 1. THE CONSOLE: Blagajna as the treasurer -- a cash bill with its photo -> isplatnica 1, its page, the list's running balance"
page "Blagajna: the cash box's 200,00; Novi unos (expense, equipment, 45,90, the photo) -> the entry's page says I-1/$YEAR, the PDF button, the attachment" \
  "[$(srvIn "$(E blag)"),$(spa /club/treasury),$(w treasury-balance-cash 30000),$(tx treasury-balance-cash bal),$(cs '.header__tools button[title=\"Novi unos\"]'),$(w treasury-new),$(c treasury-new-kind-out),$(f treasury-new-amount '45,90'),$(sel treasury-new-type equipment),$(f treasury-new-description 'Lopte i čunjevi'),$(f treasury-new-partner 'Šport d.o.o.'),$(f treasury-new-doc 'R-7'),{\"upload\":\"$(T treasury-new-file)\",\"files\":[\"/tmp/nt22/racun-ui.jpg\"]},$(c treasury-new-save),$(w treasury-entry-cashdoc 20000),$(pause 800),$(tx treasury-entry-cashdoc doc),$(has treasury-entry-pdf pdf),$(w treasury-entry-files 10000),$(body b),$(shot srv-entry 1280 900)]" \
  ".bal == \"200,00 €\" and .doc == \"I-1/$YEAR\" and .pdf == true and (.b | test(\"Lopte i čunjevi\")) and (.b | test(\"racun-ui\"))"
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
check "the photo is stored with the entry" "$(Q -N -e "SELECT COUNT(*) FROM TreasuryFiles f JOIN TreasuryEntries e ON e.EntryID=f.EntryID WHERE e.ClubID=$C AND e.CashDocNo=1 AND e.CashDocKind='isplatnica'")" "1"
page "the entries of the cash box with the running balance: 154,10 after the bill" \
  "[$(srvIn "$(E blag)"),$(spa /club/treasury),$(w treasury-table 30000),$(tx treasury-closing closing),$(body b),$(shot srv-list 1280 900)]" \
  ".closing == \"154,10 €\" and (.b | test(\"I-1/$YEAR\"))"
page "Računi, zaključavanje i izvoz: the openings, the check of last month, the export buttons" \
  "[$(srvIn "$(E blag)"),$(spa /club/treasury/accounts),$(w treasury-accounts-table 30000),$(c treasury-close-check),$(w treasury-close-result 15000),$(has treasury-export-zip zip),$(body b),$(shot srv-accounts 1280 900)]" \
  ".zip == true and (.b | test(\"Zaključite\"))"
page "the secretary has no Blagajna in the menu" \
  "[$(srvIn "$(E taj)"),$(pause 800),{\"eval\":\"!!document.querySelector('a[href=\\\"/club/treasury\\\"]')\",\"as\":\"menu\"}]" \
  ".menu == false"
Q -e "UPDATE Clubs SET InVat=1 WHERE ClubID=$C"
page "a club IN VAT: the fiscal notice on Blagajna and on Članarine" \
  "[$(srvIn "$(E blag)"),$(spa /club/treasury),$(w fiscal-notice 30000),$(spa /club/fees),$(w fiscal-notice 30000),$(has fiscal-notice fees)]" \
  ".fees == true"
Q -e "UPDATE Clubs SET InVat=0 WHERE ClubID=$C"

echo "== 2. THE APP (web build), \"Klub\" › Blagajna as the treasurer: the balance and a quick cash expense -> isplatnica 2"
page "Klub › Blagajna: the balance 154,10, a quick expense (18,00, other) -> I-2/$YEAR" \
  "[$(appIn /klub/blagajna "$(E blag)"),$(w klub-treasury-balance 60000),$(pause 600),$(tx klub-treasury-balance bal),$(f klub-treasury-amount '18,00'),$(c klub-treasury-type-other),$(c klub-treasury-description-row),$(w klub-treasury-description 10000),$(f klub-treasury-description 'Pranje dresova'),$(c klub-treasury-description-done),$(pause 400),$(c klub-treasury-save),$(w klub-treasury-done 20000),$(tx klub-treasury-done done),$(shot app-treasury)]" \
  "(.bal | test(\"154,10\")) and (.done | test(\"I-2/$YEAR\"))"
check "the app's entry is on the cash box: isplatnica 2, 'other'" "$(Q -N -e "SELECT CONCAT(CashDocNo, '/', Type, '/', AmountCents) FROM TreasuryEntries WHERE ClubID=$C AND CashDocKind='isplatnica' ORDER BY EntryID DESC LIMIT 1")" "2/other/1800"

echo ""
echo "== $PASSES passed, $FAILS failed  (club E22U $RUN = #$C; screenshots in $SHOTS)"
[ "$FAILS" -eq 0 ]
