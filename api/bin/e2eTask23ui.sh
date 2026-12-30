#!/bin/bash
# ---------------------------------------------------------------------------
# The BROWSER RUN of task 23 (docs/PLAN.md §4.14 step 6; tasks/23-*): THE BOOKS in the console, in headless Chrome, on a THROW-AWAY club.
#   * Blagajna › Knjige as the treasurer: the third tab, the period, "Nacrt", THE CHECKS (the header without the RNO number and the
#     activity code; never blocking), the cash book's closing balance and both books' PDF / Excel buttons (a download, audited);
#   * the same club switched to DOUBLE-ENTRY bookkeeping: the sentence why and the entries' export instead of the books;
#   * our admin's Sustav: "Knjige: potvrda knjigovođe" with both books as drafts.
#
#   PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh --srv --klub -- bash bin/e2eTask23ui.sh
#
# Needs both console builds: ours on 4973 (npm run build:code: our admin's Sustav) and klub's on 4976 (npm run build:klub:code: the board's). Writes to the local database (accounts e2e23u-<run>-*@example.com, the
# club "E23U <run>"). Screenshots in /tmp/nt23/shots.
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
E(){ echo "e2e23u-$RUN-$1@example.com"; }
APP="${APP:-http://localhost:4975}"
SRV="${SRV:-http://localhost:4973}"    # our console (admin): our admin's screens
KLUB="${KLUB:-http://localhost:4976}"   # the clubs' console (task 75): the board's screens
SHOTS=/tmp/nt23/shots; mkdir -p "$SHOTS"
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
adminIn(){ echo "{\"size\":[1280,900]},$(go "$SRV/login"),$(ws '#login-email' 30000),{\"fill\":\"#login-email\",\"value\":\"$1\"},{\"fill\":\"#login-password\",\"value\":\"$PW\"},$(cs 'button[type=submit]'),$(ws '.sidebar, [data-testid=club-switcher], nav' 30000),$(pause 600)"; }
appIn(){ echo "$(go "$APP$1"),$(w login-email 60000),$(f login-email "$2"),$(f login-password "$PW"),$(c login-submit)"; }
for u in "$SRV" "$KLUB"; do curl -s -o /dev/null "$u/" || { echo "ERROR: nothing answers at $u" >&2; exit 1; }; done
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }

echo "== run $RUN  (today $TODAY)"
echo "== 0. an active single-entry club: the cash box with entries, the treasurer, the secretary, our admin"
account adm Admin; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra; PRES=$TOKEN; account blag Blanka Blagić; BLAG=$TOKEN; account taj Tanja; TAJ=$TOKEN
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E23U $RUN\",\"ShortName\":\"E23U $RUN\",\"Address\":\"Športska 23\",\"PostalCode\":\"48350\",\"City\":\"Đurđevac\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"; C=$(j .ClubID)
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"
Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$C"
req GET "/clubs/$C/treasury" "$BLAG"; CASH=$(j '.accounts[0].AccountID')
req PUT "/clubs/$C/treasury/accounts/$CASH" "$BLAG" "{\"OpeningCents\":20000,\"OpeningDate\":\"$YEAR-01-01\"}"
req POST "/clubs/$C/treasury/entries" "$BLAG" "{\"AccountID\":$CASH,\"EntryDate\":\"$YEAR-01-02\",\"Kind\":\"in\",\"AmountCents\":5000,\"Type\":\"bar\",\"Description\":\"Šank: utakmica\"}"
req POST "/clubs/$C/treasury/entries" "$BLAG" "{\"AccountID\":$CASH,\"EntryDate\":\"$YEAR-01-03\",\"Kind\":\"out\",\"AmountCents\":1990,\"Type\":\"equipment\",\"Description\":\"Čunjevi\"}"
[ -n "$C" ] && [ "$STATUS" = 201 ] && ok "the club #$C: the cash box opens with 200,00, one receipt, one payment" || no "setup"

echo "== 1. Blagajna › Knjige as the treasurer"
page "the Knjige tab; the period of $YEAR; NACRT; the checks (the header) never block; the cash book closes at 230,10; PDF and Excel" \
  "[$(srvIn "$(E blag)"),$(spa /club/treasury),$(w treasury-nav-books 30000),$(c treasury-nav-books),$(w treasury-books-cash 30000),$(pause 600),$(has treasury-books-draft draft),$(has treasury-books-check-header header),$(tx treasury-books-cash-closing closing),$(has treasury-books-cash-pdf pdf),$(has treasury-books-receipts-xlsx xlsx),$(body b),$(shot srv-books 1280 1100)]" \
  ".draft == true and .header == true and .closing == \"230,10 €\" and .pdf == true and .xlsx == true and (.b | test(\"Provjere prije ispisa\")) and (.b | test(\"Rbr\\\\. · Datum\"))"
page "the cash book's PDF downloads from the page (audited by the API)" \
  "[$(srvIn "$(E blag)"),$(spa /club/treasury/books),$(w treasury-books-cash-pdf 30000),$(c treasury-books-cash-pdf),$(pause 2500),$(body b)]" \
  "(.b | test(\"Knjiga-blagajne\"))"
check "the download is audited (treasury.books)" "$(Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Action='treasury.books' AND ActorUserID=(SELECT UserID FROM Users WHERE Email='$(E blag)')")" "1"
page "the secretary has no Blagajna in the menu" \
  "[$(srvIn "$(E taj)"),$(pause 800),{\"eval\":\"!!document.querySelector('a[href=\\\"/club/treasury\\\"]')\",\"as\":\"menu\"}]" \
  ".menu == false"

echo "== 2. the same club with DOUBLE-ENTRY bookkeeping: the export, not the books"
Q -e "UPDATE Clubs SET Bookkeeping='double' WHERE ClubID=$C"
page "Knjige says why and offers the entries' export (CSV, Excel, ZIP)" \
  "[$(srvIn "$(E blag)"),$(spa /club/treasury/books),$(w treasury-books-double 30000),$(has treasury-books-export-zip zip),$(has treasury-books-cash cash),$(body b),$(shot srv-books-double 1280 900)]" \
  ".zip == true and .cash == false and (.b | test(\"dvojno knjigovodstvo\"))"

echo "== 3. our admin's Sustav: the accountant's confirmation of the books"
page "Sustav: both books with their columns, as drafts, and the button to record the confirmation" \
  "[$(adminIn "$(E adm)"),$(spa /system),$(w system-books 30000),$(has system-books-cash-toggle t1),$(has system-books-receipts-toggle t2),$(body b),$(shot srv-system-books 1280 1100)]" \
  ".t1 == true and .t2 == true and (.b | test(\"KNJIGA BLAGAJNE\")) and (.b | test(\"Knjigovođa je potvrdio stupce\"))"

echo ""
echo "== $PASSES passed, $FAILS failed  (club E23U $RUN = #$C; screenshots in $SHOTS)"
[ "$FAILS" -eq 0 ]
