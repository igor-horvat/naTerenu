#!/bin/bash
# ---------------------------------------------------------------------------
# Task 13 IN THE BROWSER (headless Chrome; docs/PLAN.md §4.4): the slips on the site, in the app's web build and in the
# console, against the local API.
#   the site     /u/<token> COLD-LOADS SIGNED OUT (a new browser profile): the amount, the due day, the barcode drawn
#                from the API's path, the copy values, the PDF link, noindex and a title that names nobody; an unknown
#                token is "not found"; AFTER THE CHARGE IS CANCELLED the same link says so
#   the app      "Moje" -> Članarine -> the open charge -> PLATI: the amount, the barcode, the copy buttons, Share
#   the console  Članarine -> Uplatnice (the treasurer): what went out, "Što će platitelji dobiti" (the sample with its
#                barcode and the mail), the batch button
#
#   bash bin/withLocalServers.sh --site --app --klub -- bash bin/e2eTask13ui.sh
#        (needs the builds: the site's `npm run build:code`, the app's `npm run build:web`, the clubs' console's `npm run build:klub:code`)
#
# * The CODE PROFILE ONLY. It WRITES to the local database: accounts e2e13u-<run>-*@example.com and one club.
# * Prints PASS / FAIL per check and exits 1 if any failed. Screenshots: /tmp/nt13/shots/.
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
expect(){ if [ "$STATUS" = "$2" ] && { [ -z "$3" ] || [ "$(echo "$BODY" | jq -r "$3" 2>/dev/null)" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"dev-$RUN-$3\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"${4:-E2E}\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
account(){ signup "$(E $1)" "$PW" "$2" "$3"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1"; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
uidOf(){ Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
tokenOf(){ local h; h=$(Q -N -e "SELECT TokenHash FROM Slips WHERE SlipID=$1"); [ -z "$h" ] || [ "$h" = "NULL" ] && return
  grep "kind=slip links:" "$LOG" | tail -400 | grep -oE "/u/[0-9a-fA-F-]{36}" | sed 's#/u/##' | sort -u | while read -r t; do
    [ "$(printf %s "$t" | shasum -a 256 | cut -d' ' -f1)" = "$h" ] && echo "$t"; done; }
PW='Proba2026x'
E(){ echo "e2e13u-$RUN-$1@example.com"; }
WEB="${WEB:-http://localhost:4974}"
APP="${APP:-http://localhost:4975}"
KLUB="${KLUB:-http://localhost:4976}"   # the clubs' console (task 75: klub, the board's screens; admin on 4973 is ours)
SHOTS=/tmp/nt13/shots; mkdir -p "$SHOTS"
YEAR=$(date +%Y); P=$(date +%Y%m)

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
spa(){ echo "{\"eval\":\"(history.pushState({}, '', '$1'), window.dispatchEvent(new PopStateEvent('popstate')), true)\",\"as\":\"_\"}"; }
srvIn(){ echo "{\"size\":[1280,900]},$(go "$KLUB/login"),$(ws '#login-email' 30000),{\"fill\":\"#login-email\",\"value\":\"$1\"},{\"fill\":\"#login-password\",\"value\":\"$PW\"},$(cs 'button[type=submit]'),$(ws '.sidebar, [data-testid=club-switcher], nav' 30000),$(pause 600)"; }
appIn(){ echo "$(go "$APP$1"),$(w login-email 60000),$(f login-email "$2"),$(f login-password "$PW"),$(c login-submit)"; }
ATTR(){ echo "{\"eval\":\"document.querySelector('$1')?.getAttribute('$2') ?? null\",\"as\":\"$3\"}"; }
for u in "$WEB" "$APP" "$KLUB"; do curl -s -o /dev/null "$u/" || { echo "ERROR: nothing answers at $u" >&2; exit 1; }; done

echo "== run $RUN  (period $P)"
echo "== 0. an active club with its account, Luka (the mother is his guardian), a run issued -> the mother's slip mailed"
account adm Admin; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra; PRES=$TOKEN; account blag Blanka; BLAG=$TOKEN; account taj Tanja; TAJ=$TOKEN; account mama Marta Horvatić; MAMA=$TOKEN
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E13U $RUN\",\"ShortName\":\"E13U $RUN\",\"Address\":\"Športska 13\",\"PostalCode\":\"42000\",\"City\":\"Varaždin\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"; C=$(j .ClubID)
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"
req POST "/clubs/$C/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$C/seasons" "$TAJ" "{\"Name\":\"$YEAR\",\"StartDate\":\"$YEAR-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"
SEASON=$(Q -N -e "SELECT SeasonID FROM Seasons WHERE ClubID=$C")
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; G11=$(j .GroupID)
req POST "/clubs/$C/members" "$TAJ" "{\"Name\":\"Luka\",\"Surname\":\"Horvatić\",\"BirthDate\":\"$((YEAR-10))-05-05\",\"JoinedDate\":\"$YEAR-01-10\",\"Address\":\"Ilica 13\",\"PostalCode\":\"10000\",\"City\":\"Zagreb\",\"GroupIDs\":[$G11],\"Contacts\":[{\"Name\":\"Marta Horvatić\",\"Relation\":\"mother\",\"IsPayer\":1}]}"; LUKA=$(j .MemberID)
req POST /persons/children "$MAMA" "{\"Name\":\"Luka\",\"Surname\":\"Horvatić\",\"BirthDate\":\"$((YEAR-10))-05-05\",\"Relation\":\"mother\"}"; PERSON=$(j .PersonID)
Q -e "UPDATE ClubMembers SET PersonID=$PERSON WHERE MemberID=$LUKA; UPDATE Clubs SET Status='active' WHERE ClubID=$C;"
req POST /user/reauth "$PRES" "{\"Password\":\"$PW\"}"; PROOF=$(j .ReauthProof)
req POST "/clubs/$C/bank-accounts" "$PRES" "{\"Iban\":\"HR1210010051863000160\",\"BankName\":\"PBZ\",\"HolderName\":\"Nogometni klub E13U\",\"IsDefault\":1}"; PROOF=""
req POST "/clubs/$C/fees/plans" "$BLAG" "{\"SeasonID\":$SEASON,\"Name\":\"Trenarina U11\",\"IncomeType\":\"training\",\"AmountCents\":3600,\"Rhythm\":\"monthly\",\"Months\":[],\"DueDay\":15,\"GroupIDs\":[$G11]}"
req POST "/clubs/$C/fees/runs" "$BLAG" "{\"Period\":\"$P\"}"; RUNID=$(j .RunID)
req POST "/fees/runs/$RUNID/issue" "$BLAG"; expect "the run is issued in the active club: one slip for the mother" 201 '.Issued == 1 and .Slips == 1'
CH=$(Q -N -e "SELECT ChargeID FROM Charges WHERE MemberID=$LUKA AND Live=1 LIMIT 1")
SLIP=$(Q -N -e "SELECT SlipID FROM Slips WHERE ChargeID=$CH LIMIT 1")
for _ in $(seq 1 40); do [ "$(Q -N -e "SELECT MailState FROM Slips WHERE SlipID=$SLIP")" = "sent" ] && break; sleep 0.5; done
TOK=$(tokenOf "$SLIP"); [ -n "$TOK" ] && ok "the mother's mail went; its link is in the API's log" || no "the link"
REFX=$(Q -N -e "SELECT Reference FROM Charges WHERE ChargeID=$CH")

echo "== 1. THE SITE: /u/<token> cold-loads signed out"
STEPS="$(go "$WEB/u/$TOK"),$(w slip-page 30000),$(tx slip-amount amount),$(tx slip-due due),$(tx slip-what what),$(tx slip-club club),$(tx slip-copy-iban-value iban),$(tx slip-copy-reference-value ref),$(tx slip-copy-description-value desc),$(ATTR '[data-testid=slip-barcode] path' d path),$(ATTR '[data-testid=slip-pdf]' href pdf),$(has slip-copy-amount copyBtn)"
STEPS="$STEPS,{\"eval\":\"document.querySelector('meta[name=robots]')?.content ?? ''\",\"as\":\"robots\"},{\"eval\":\"document.title\",\"as\":\"docTitle\"},$(shot site-slip 390 1400)"
page "the slip by link, in a fresh browser: 36,00 €, the due day, the club, 'Luka H.', the IBAN, HR01 + reference, the description, THE BARCODE, the PDF link, noindex, a title that names nobody" "[$STEPS]" \
  "(.amount | test(\"36,00\")) and (.due | test(\"15\")) and (.what | test(\"Luka H.\")) and (.club == \"E13U $RUN\") and (.iban == \"HR12 1001 0051 8630 0016 0\") and (.ref == \"HR01 $REFX\") and (.desc | test(\"Trenarina U11\")) and (.path | startswith(\"M\")) and (.pdf | test(\"/public/slips/.+/pdf\")) and .copyBtn and (.robots | test(\"noindex\")) and (.docTitle | test(\"Uplatnica\")) and (.docTitle | test(\"Luka|Horvat|E13U\") | not)"
page "an unknown link is 'not found'" "[$(go "$WEB/u/11111111-2222-4333-8444-555555555555"),$(w slip-not-found 30000)]" "true"
req POST "/fees/charges/$CH/cancel" "$BLAG" '{"Reason":"Pogrešan iznos"}'; expect "the treasurer cancels the charge" 201
STEPS="$(go "$WEB/u/$TOK"),$(w slip-state-cancelled 30000),{\"eval\":\"document.body.textContent\",\"as\":\"body\"},$(has slip-barcode bc),$(shot site-slip-cancelled 390 844)"
page "AFTER THE CHARGE IS CANCELLED the link says so -- no barcode, nothing about the member" "[$STEPS]" "(.body | test(\"otkazana\")) and (.bc == false) and (.body | test(\"Luka\") | not)"
req POST "/fees/members/$LUKA/charges" "$BLAG" "{\"FeePlanID\":$(Q -N -e "SELECT FeePlanID FROM FeePlans WHERE ClubID=$C LIMIT 1"),\"Period\":\"$P\",\"AmountCents\":3000}"; CH2=$(j .ChargeID)
expect "issued again (30,00)" 201
page "and once it is issued again, the old link says 'Zamijenjeno'" "[$(go "$WEB/u/$TOK"),$(w slip-state-replaced 30000),{\"text\":\"h1\",\"as\":\"h\"}]" "(.h == \"Zamijenjeno\")"

echo "== 2. THE APP'S WEB BUILD: Članarine -> PLATI"
STEPS="$(appIn "/clanarine/$LUKA" "$(E mama)"),$(w fees-member-screen 30000),$(w fees-plati-$CH2 30000),$(c fees-plati-$CH2),$(w slip-screen 20000),$(w slip-barcode 20000),$(tx slip-amount amount),$(tx slip-amount due),$(tx slip-copy-reference-value ref),$(tx slip-copy-iban-value iban),$(has slip-copy-amount copyBtn),$(has slip-share-pdf pdf),$(has slip-share-png png)"
STEPS="$STEPS,{\"eval\":\"location.pathname\",\"as\":\"path\"},{\"eval\":\"!!document.querySelector('[data-testid=slip-barcode] path')\",\"as\":\"svg\"},$(shot app-plati 390 1500)"
page "the mother: Članarine -> 'Plati' -> the slip: 30,00 €, the due day, the reference, the IBAN, the barcode, Copy and Share; the address /clanarine/<member>/uplatnica/<charge>" "[$STEPS]" \
  "(.amount | test(\"30,00\")) and (.due | test(\"15\")) and (.ref == \"HR01 $REFX\") and (.iban | test(\"HR12 1001\")) and .copyBtn and .pdf and .png and .svg and (.path == \"/clanarine/$LUKA/uplatnica/$CH2\")"

echo "== 3. THE CONSOLE: Članarine -> Uplatnice (the treasurer)"
STEPS="$(srvIn "$(E blag)"),$(spa /club/fees/slips),$(w fees-slips-screen 20000),$(w fees-slips-table 20000),$(tx fees-slips-sent sent),$(has fees-slips-batch batch),$(c fees-slips-sample),$(w fees-slips-sample-barcode 20000),$(tx fees-slips-sample-recipient rcp),$(tx fees-slips-sample-description sdesc),$(has fees-slips-sample-mail mail),$(shot srv-slips 1280 1600)"
page "Uplatnice: the slips that went out, the batch button, the sample with its barcode, the recipient as at the bank and the mail" "[$STEPS]" \
  "(.sent | test(\"[0-9]\")) and .batch and (.rcp == \"Nogometni klub E13U\") and (.sdesc | test(\"Luka H.\")) and .mail"

echo
echo "== $PASSES passed, $FAILS failed  (screenshots in $SHOTS)"
[ "$FAILS" = "0" ]
