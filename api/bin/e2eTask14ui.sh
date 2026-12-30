#!/bin/bash
# ---------------------------------------------------------------------------
# Task 14 IN THE BROWSER (headless Chrome; docs/PLAN.md §4.5): bank statements and cash in the console and in the app's
# web build, against the local API.
#   the console  Izvadci i uplate (the treasurer): the camt.053 file PICKED IN THE PAGE and imported -- the answer says
#                one line paid with no click; the statement's lines: ACCEPT the suggestion (one click), mark the grant
#                NOT A FEE (a type), the balance check; Uplate lists them; the member card: CASH with its confirmation
#   the app      the mother: Članarine -> Luka: the charge paid, the payments with the cash confirmation's PDF button;
#                the treasurer in "Klub" mode: the member's page -> "Naplati gotovinu" -> the confirmation's number
#
#   bash bin/withLocalServers.sh --app --klub -- bash bin/e2eTask14ui.sh
#        (needs the builds: the app's `npm run build:web`, the clubs' console's `npm run build:klub:code`)
#
# * The CODE PROFILE ONLY. It WRITES to the local database: accounts e2e14u-<run>-*@example.com and one club.
# * Prints PASS / FAIL per check and exits 1 if any failed. Screenshots: /tmp/nt14/shots/.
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
iban(){ node -e 'const b=process.argv[1];let r=0;for(const c of b+"172700")r=(r*10+Number(c))%97;console.log("HR"+String(98-r).padStart(2,"0")+b)' "$1"; }
PW='Proba2026x'
E(){ echo "e2e14u-$RUN-$1@example.com"; }
APP="${APP:-http://localhost:4975}"
KLUB="${KLUB:-http://localhost:4976}"   # the clubs' console (task 75: klub, the board's screens; admin on 4973 is ours)
SHOTS=/tmp/nt14/shots; mkdir -p "$SHOTS"
YEAR=$(date +%Y); P=$(date +%Y%m); TODAY=$(date +%Y-%m-%d)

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
for u in "$APP" "$KLUB"; do curl -s -o /dev/null "$u/" || { echo "ERROR: nothing answers at $u" >&2; exit 1; }; done

echo "== run $RUN  (period $P)"
echo "== 0. an active club with its account, Luka (the mother is his guardian), two charges issued"
account adm Admin; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra; PRES=$TOKEN; account blag Blanka; BLAG=$TOKEN; account taj Tanja; TAJ=$TOKEN; account mama Marta Horvatić; MAMA=$TOKEN
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E14U $RUN\",\"ShortName\":\"E14U $RUN\",\"Address\":\"Športska 14\",\"PostalCode\":\"42000\",\"City\":\"Varaždin\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"; C=$(j .ClubID)
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"
req POST "/clubs/$C/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$C/seasons" "$TAJ" "{\"Name\":\"$YEAR\",\"StartDate\":\"$YEAR-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"
SEASON=$(Q -N -e "SELECT SeasonID FROM Seasons WHERE ClubID=$C")
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; G11=$(j .GroupID)
req POST "/clubs/$C/members" "$TAJ" "{\"Name\":\"Luka\",\"Surname\":\"Horvatić\",\"BirthDate\":\"$((YEAR-10))-05-05\",\"JoinedDate\":\"$YEAR-01-10\",\"GroupIDs\":[$G11],\"Contacts\":[{\"Name\":\"Marta Horvatić\",\"Relation\":\"mother\",\"IsPayer\":1}]}"; LUKA=$(j .MemberID)
req POST /persons/children "$MAMA" "{\"Name\":\"Luka\",\"Surname\":\"Horvatić\",\"BirthDate\":\"$((YEAR-10))-05-05\",\"Relation\":\"mother\"}"; PERSON=$(j .PersonID)
Q -e "UPDATE ClubMembers SET PersonID=$PERSON WHERE MemberID=$LUKA; UPDATE Clubs SET Status='active' WHERE ClubID=$C;"
CLUBIBAN=$(iban "1001005$(printf '%010d' $((RUN % 10000000000)))")
req POST /user/reauth "$PRES" "{\"Password\":\"$PW\"}"; PROOF=$(j .ReauthProof)
req POST "/clubs/$C/bank-accounts" "$PRES" "{\"Iban\":\"$CLUBIBAN\",\"BankName\":\"E2E\",\"HolderName\":\"NK E14U\",\"IsDefault\":1}"; PROOF=""
req POST "/clubs/$C/fees/plans" "$BLAG" "{\"SeasonID\":$SEASON,\"Name\":\"Trenarina U11\",\"IncomeType\":\"training\",\"AmountCents\":3600,\"Rhythm\":\"monthly\",\"Months\":[],\"DueDay\":15,\"GroupIDs\":[$G11]}"
req POST "/clubs/$C/fees/plans" "$BLAG" "{\"SeasonID\":$SEASON,\"Name\":\"Članarina\",\"IncomeType\":\"membership\",\"AmountCents\":2000,\"Rhythm\":\"monthly\",\"Months\":[],\"DueDay\":20,\"GroupIDs\":[$G11]}"
req POST "/clubs/$C/fees/runs" "$BLAG" "{\"Period\":\"$P\"}"; RUNID=$(j .RunID)
req POST "/fees/runs/$RUNID/issue" "$BLAG"; expect "two charges issued for Luka" 201 '.Issued == 2'
L1=$(Q -N -e "SELECT ChargeID FROM Charges WHERE MemberID=$LUKA AND PlanNo=1 AND Live=1"); L2=$(Q -N -e "SELECT ChargeID FROM Charges WHERE MemberID=$LUKA AND PlanNo=2 AND Live=1")
RL1=$(Q -N -e "SELECT Reference FROM Charges WHERE ChargeID=$L1"); RL2=$(Q -N -e "SELECT Reference FROM Charges WHERE ChargeID=$L2")
WRONG="${RL2%?}$(( (${RL2: -1} + 1) % 10 ))"
XML="$SHOTS/izvadak-$RUN.xml"
cat > "$XML" <<XMLEOF
<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02"><BkToCstmrStmt><GrpHdr><MsgId>E14U</MsgId></GrpHdr><Stmt><Id>E14U</Id><ElctrncSeqNb>7</ElctrncSeqNb>
<FrToDt><FrDtTm>${TODAY}T00:00:00</FrDtTm><ToDtTm>${TODAY}T23:59:59</ToDtTm></FrToDt><Acct><Id><IBAN>$CLUBIBAN</IBAN></Id><Ccy>EUR</Ccy></Acct>
<Bal><Tp><CdOrPrtry><Cd>OPBD</Cd></CdOrPrtry></Tp><Amt Ccy="EUR">10.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>$TODAY</Dt></Dt></Bal>
<Bal><Tp><CdOrPrtry><Cd>CLBD</Cd></CdOrPrtry></Tp><Amt Ccy="EUR">366.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>$TODAY</Dt></Dt></Bal>
<Ntry><Amt Ccy="EUR">36.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>$TODAY</Dt></BookgDt><AcctSvcrRef>U$RUN-1</AcctSvcrRef><NtryDtls><TxDtls><RltdPties><Dbtr><Nm>MARTA HORVATIĆ</Nm></Dbtr></RltdPties><RmtInf><Ustrd>Trenarina Luka</Ustrd><Strd><CdtrRefInf><Ref>HR01 $RL1</Ref></CdtrRefInf></Strd></RmtInf></TxDtls></NtryDtls></Ntry>
<Ntry><Amt Ccy="EUR">20.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>$TODAY</Dt></BookgDt><AcctSvcrRef>U$RUN-2</AcctSvcrRef><NtryDtls><TxDtls><RltdPties><Dbtr><Nm>TOMO HORVATIĆ</Nm></Dbtr></RltdPties><RmtInf><Ustrd>Clanarina Luka</Ustrd><Strd><CdtrRefInf><Ref>HR01 $WRONG</Ref></CdtrRefInf></Strd></RmtInf></TxDtls></NtryDtls></Ntry>
<Ntry><Amt Ccy="EUR">300.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>$TODAY</Dt></BookgDt><AcctSvcrRef>U$RUN-3</AcctSvcrRef><NtryDtls><TxDtls><RltdPties><Dbtr><Nm>GRAD VARAŽDIN</Nm></Dbtr></RltdPties><RmtInf><Ustrd>Potpora 2026</Ustrd></RmtInf></TxDtls></NtryDtls></Ntry>
</Stmt></BkToCstmrStmt></Document>
XMLEOF

echo "== 1. THE CONSOLE: Izvadci i uplate -- the file picked in the page, imported; the lines; accept; not a fee"
STEPS="$(srvIn "$(E blag)"),$(spa /club/statements),$(w statements-screen 20000),$(w statements-import-file 20000),{\"upload\":\"$(T statements-import-file)\",\"files\":[\"$XML\"]},$(pause 400),$(c statements-import-send),$(w statements-import-result 30000),$(tx statements-import-result result),$(w statements-table 20000),$(shot srv-statements 1280 1200)"
page "the camt.053 picked in the page and imported: three lines, ONE PAID WITH NO CLICK, one suggestion, one unmatched; the balance check holds" "[$STEPS]" \
  "(.result | test(\"Uvezeno 3 novih\")) and (.result | test(\"Upareno bez klika: 1\")) and (.result | test(\"prijedloga: 1\")) and (.result | test(\"nesparenih: 1\"))"
S=$(Q -N -e "SELECT StatementID FROM BankStatements WHERE ClubID=$C ORDER BY StatementID DESC LIMIT 1")
LSUG=$(Q -N -e "SELECT TransactionID FROM BankTransactions WHERE StatementID=$S AND Status='suggested'"); LUN=$(Q -N -e "SELECT TransactionID FROM BankTransactions WHERE StatementID=$S AND Status='unmatched'")
STEPS="$(srvIn "$(E blag)"),$(spa /club/statements/$S),$(w statement-lines 20000),$(tx statement-why-$LSUG why),$(has statement-status-$LSUG-suggested sug),$(c statement-accept-$LSUG),$(w statement-status-$LSUG-matched 20000)"
STEPS="$STEPS,$(c statement-notfee-$LUN),$(w statement-notfee-type-$LUN 10000),{\"eval\":\"(() => { const s = document.querySelector('[data-testid=statement-notfee-type-$LUN]'); const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; set.call(s, 'grant'); s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()\",\"as\":\"_\"},$(pause 300),$(c statement-notfee-$LUN-ok),$(w statement-status-$LUN-not_fee 20000),$(has statement-balance-bad bad),$(shot srv-statement 1280 1300)"
page "the statement: the wrong digit's suggestion (why) ACCEPTED in one click; the grant marked NOT A FEE; no balance warning" "[$STEPS]" "(.why | test(\"ontrolna znamenka\")) and .sug and (.bad == false)"
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
check "in the database: both of Luka's charges paid; the grant kept as not_fee/grant" "$(Q -N -e "SELECT CONCAT((SELECT Status FROM Charges WHERE ChargeID=$L1), '/', (SELECT Status FROM Charges WHERE ChargeID=$L2), ' ', (SELECT CONCAT(Status, '/', NotFeeType) FROM BankTransactions WHERE TransactionID=$LUN))")" "paid/paid not_fee/grant"
STEPS="$(srvIn "$(E blag)"),$(spa /club/fees/members/$LUKA),$(w fees-card-cash 20000),$(f fees-card-cash-amount '5,00'),$(f fees-card-cash-payer 'Marta Horvatić'),$(c fees-card-cash-send),$(w fees-card-cash-done 20000),$(tx fees-card-cash-done done),$(w fees-card-payments 10000),{\"eval\":\"document.querySelectorAll('[data-testid^=fees-card-payment-]').length\",\"as\":\"rows\"},$(has fees-card-cash-pdf pdf),$(shot srv-card 1280 1800)"
page "the member card: CASH 5,00 -> confirmation no. 1, mailed to the mother; the card lists three payments; the PDF button" "[$STEPS]" "(.done | test(\"potvrda br. 1/$YEAR\")) and (.done | test(\"platiteljima: 1\")) and (.rows == 3) and .pdf"
STEPS="$(srvIn "$(E blag)"),$(spa /club/statements/payments),$(w payments-table 20000),{\"eval\":\"document.querySelectorAll('[data-testid^=payments-row-]').length\",\"as\":\"rows\"},$(tx payments-cash-total cash)"
page "Uplate: three payments, 5,00 in cash" "[$STEPS]" "(.rows == 3) and (.cash | test(\"5,00\"))"

echo "== 2. THE APP: the mother sees it paid, with the payments; the treasurer takes cash in Klub mode"
STEPS="$(appIn "/clanarine/$LUKA" "$(E mama)"),$(w fees-member-screen 30000),$(w fees-earlier-open 30000),$(c fees-earlier-open),$(w fees-earlier-$L1 20000),$(tx fees-earlier-$L1 l1),$(go "$APP/clanarine/$LUKA"),$(w fees-payments-open 30000),$(c fees-payments-open),$(w fees-payments 20000),$(has fees-payment-pdf-$(Q -N -e "SELECT PaymentID FROM Payments WHERE MemberID=$LUKA AND Method='cash'") pdf),{\"eval\":\"document.querySelectorAll('[data-testid^=fees-payment-]').length\",\"as\":\"n\"},$(shot app-fees 390 1500)"
page "the mother: Luka's training PAID, three payments, the cash confirmation's PDF button" "[$STEPS]" "(.l1 | test(\"laćeno\")) and .pdf and (.n >= 3)"
STEPS="$(appIn "/klub/clanovi/$LUKA" "$(E blag)"),$(w member-fees-open 30000),$(c member-fees-open),$(w member-fees 30000),$(w member-fees-cash 20000),$(c member-fees-cash),$(w klub-cash-screen 20000),$(w klub-cash-amount-row 20000),$(c klub-cash-amount-row),$(w klub-cash-amount 10000),$(f klub-cash-amount '2,00'),$(c klub-cash-amount-done),$(c klub-cash-payer-row),$(w klub-cash-payer 10000),$(f klub-cash-payer 'Tomo Horvatić'),$(c klub-cash-payer-done),$(pause 400),$(c klub-cash-send),$(w klub-cash-done 20000),$(tx klub-cash-done done),$(has klub-cash-share share),{\"eval\":\"location.pathname\",\"as\":\"path\"},$(shot app-klub-cash 390 1100)"
page "the treasurer in Klub mode: the member's page -> 'Naplati gotovinu' -> 2,00 -> confirmation no. 2 (/klub/clanovi/<id>/gotovina)" "[$STEPS]" "(.done | test(\"br. 2/$YEAR\")) and .share and (.path == \"/klub/clanovi/$LUKA/gotovina\")"

echo
echo "== $PASSES passed, $FAILS failed  (screenshots in $SHOTS)"
[ "$FAILS" = "0" ]
