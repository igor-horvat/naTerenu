#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 23 (docs/PLAN.md §4.14 step 6, §3.1 step 2, §5.9; tasks/23-*): THE BOOKS -- knjiga blagajne and knjiga
# primitaka i izdataka -- through the API, on a THROW-AWAY club (repeatable), and on the DEMO club's entries.
#   * who: the treasurer and the president; the secretary (117002) and a stranger (117001) are refused; the period within one year (117952);
#   * the throw-away club: 44 cash entries with č ć đ š ž, a deposit to the bank, a storno pair -> the preview's sums equal the entries'
#     and Blagajna's own closing balance; THE CHECKS (the header, months not closed, no statement) are listed and block nothing;
#   * both books as PDF: the header, "NACRT" on every page, č ć đ š ž, page 2's "Donos" = page 1's "Prijenos", the totals; as Excel:
#     THE EXCEL'S TOTALS EQUAL THE PDF'S; the deposit is in the cash book and in neither total of the receipts book; audited;
#   * OUR ADMIN records the accountant's confirmation (behind the step-up): the cash book loses "NACRT", the receipts book keeps it; put back;
#   * A DOUBLE-ENTRY CLUB gets 117951 for the books and its entries' export instead;
#   * THE DEMO (NK Primjer, 2026): both books open, carry the balance from page 1 to page 2, print the header and say "Nacrt"; the
#     Excel's totals equal the PDF's. (An e2e account is made NK Primjer's treasurer BY SQL for the run and taken off at the end.)
#
#   PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh -- bash bin/e2eTask23.sh     # starts the API from dist/ and stops it after
#   bash bin/e2eTask23.sh                                                          # the API already running locally on 5190
#
# * The CODE PROFILE ONLY. It WRITES to the local database: accounts e2e23-<run>-*@example.com (one made our admin by SQL), the clubs
#   "E23 <run>" and "E23D <run>", the books' AppConfig rows (put back as they were). The files of the last run stay in /tmp/nt23-e2e/.
# * Prints PASS / FAIL per check and exits 1 if any failed.
# ---------------------------------------------------------------------------
source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}
if [ "${ON_SERVER}" = "1" ] || [ "${DEPLOY_ENV}" != "code" ]; then
    echo "ERROR: the end-to-end run is for the local (code) profile only." >&2
    exit 1
fi
resolveDbCreds || exit 1
for t in curl jq node; do command -v $t >/dev/null 2>&1 || { echo "ERROR: $t not found" >&2; exit 1; }; done
[ -f dist/modules/core/books/booksRules.js ] || { echo "ERROR: no dist/ (or an old one) -- npm run build first" >&2; exit 1; }
LOG="${HOMEDIR}logs/$(date +%Y%m)/$(date +%Y-%m-%d).log"
[ -f "${LOG}" ] || { echo "ERROR: no API log at ${LOG} -- is the API running here?" >&2; exit 1; }
Q(){ MYSQL_PWD="${PASSWORD}" mysql --default-character-set=utf8mb4 -h "${HOSTNAME}" -u "${USER}" "${DATABASE}" "$@"; }
API=http://localhost:5190/api/v1
RUN=$(date +%s)
FAILS=0; PASSES=0
ok(){ PASSES=$((PASSES+1)); echo "PASS  $1"; }
no(){ FAILS=$((FAILS+1)); echo "FAIL  $1  -- got: ${STATUS} ${BODY:0:500}"; }
req(){ local m=$1 p=$2 t=$3 b=$4; local out
  if [ -n "$b" ]; then out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H 'Content-Type: application/json' ${t:+-H "Authorization: Bearer $t"} ${PROOF:+-H "X-Reauth-Proof: $PROOF"} --data "$b")
  else out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" ${t:+-H "Authorization: Bearer $t"} ${PROOF:+-H "X-Reauth-Proof: $PROOF"}); fi
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
file(){ local p=$1 out=$2 t=$3; STATUS=$(curl -s -o "$out" -D "$OUTDIR/h.txt" -w '%{http_code}' "$API$p" ${t:+-H "Authorization: Bearer $t"}); BODY=$(head -c 300 "$out" | tr -d '\0'); }
hdr(){ grep -i "^$1:" "$OUTDIR/h.txt" | tail -1 | cut -d' ' -f2- | tr -d '\r'; }
expect(){ if [ "$STATUS" = "$2" ] && { [ -z "$3" ] || [ "$(echo "$BODY" | jq -r "$3" 2>/dev/null)" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
expectCode(){ if [ "$STATUS" = "$2" ] && echo "$BODY" | grep -q "$3"; then ok "$1"; else no "$1 (want $2 $3)"; fi; }
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
devOf(){ printf '%s' "e2e23-$RUN-$1-0000000000000000000000000000" | cut -c1-36; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"$(devOf $3)\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"${4:-Test}\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
account(){ signup "$(E $1)" "$PW" "$2" "${3:-E2E}"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1"; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
uidOf(){ Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
iban(){ node -e 'const b=process.argv[1];let r=0;for(const c of b+"172700")r=(r*10+Number(c))%97;console.log("HR"+String(98-r).padStart(2,"0")+b)' "$1"; }
eur(){ node -e 'const c=Number(process.argv[1]);const a=Math.abs(c);console.log((c<0?"-":"")+String(Math.floor(a/100)).replace(/\B(?=(\d{3})+(?!\d))/g,".")+","+String(a%100).padStart(2,"0"))' -- "$1"; }
pdftext(){ node bin/pdfText.js "$1"; }
# the lines after a label in the PDF's text (the carried amounts of a "Prijenos" / "Donos" line)
after(){ node -e 'const l=require("fs").readFileSync(0,"utf8").split("\n");const k=l.indexOf(process.argv[1]);console.log(k<0?"":l.slice(k+1,k+1+Number(process.argv[2])).join(" "))' -- "$2" "$3" < "$1"; }
# the Excel's row that carries a label: the numbers in it, in euros (sheet n)
xrow(){ node -e '
const { readSheet } = require("read-excel-file/node");
readSheet(require("fs").readFileSync(process.argv[1]), Number(process.argv[3] || 1)).then((rows) => {
  const r = rows.find((x) => x.includes(process.argv[2]));
  console.log(r ? r.filter((c) => typeof c === "number").map((c) => Math.round(c * 100)).join(" ") : "");
});' -- "$1" "$2" "$3"; }
PW='Proba2026x'
E(){ echo "e2e23-$RUN-$1@example.com"; }
OUTDIR=/tmp/nt23-e2e; mkdir -p "$OUTDIR"; rm -rf "$OUTDIR"/*
eval "$(node -e '
const t = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zagreb", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
console.log(`TODAY=${t} YEAR=${t.slice(0, 4)}`);
')"
# the books' confirmations as they are: put back at the end, whatever happens
ORIG_CASH=$(Q -N -e "SELECT IFNULL((SELECT ConfigValue FROM AppConfig WHERE ConfigKey='books_confirmed_cash'), '<none>')")
ORIG_RECEIPTS=$(Q -N -e "SELECT IFNULL((SELECT ConfigValue FROM AppConfig WHERE ConfigKey='books_confirmed_receipts'), '<none>')")
DEMO=$(Q -N -e "SELECT ClubID FROM Clubs WHERE Slug='nk-primjer'")
restore(){
  for k in cash receipts; do
    v=$([ $k = cash ] && echo "$ORIG_CASH" || echo "$ORIG_RECEIPTS")
    if [ "$v" = "<none>" ]; then Q -e "DELETE FROM AppConfig WHERE ConfigKey='books_confirmed_$k'"; else Q -e "UPDATE AppConfig SET ConfigValue='$v' WHERE ConfigKey='books_confirmed_$k'"; fi
  done
  [ -n "$DEMO" ] && Q -e "DELETE FROM ClubRoles WHERE ClubID=$DEMO AND UserID IN (SELECT UserID FROM Users WHERE Email LIKE 'e2e23-$RUN-%')"
}
trap restore EXIT
CLUBIBAN=$(iban "1001005$(printf '%010d' $((RUN % 10000000000)))")

echo "== run $RUN  (today $TODAY; the books of $YEAR)"
Q -e "DELETE FROM Log4Procedures" 2>/dev/null

echo "== 1. an ACTIVE single-entry club with a cash box and a bank account; who may open the books"
req GET /check ""; expect "GET /check" 200
account adm Admin; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra; PRES=$TOKEN; account taj Tanja; TAJ=$TOKEN; account blag Blanka Blagić; BLAG=$TOKEN; account stranac Stipe; STR=$TOKEN
[ -n "$ADM" ] && [ -n "$PRES" ] && [ -n "$TAJ" ] && [ -n "$BLAG" ] && [ -n "$STR" ] && ok "five verified accounts" || no "accounts"
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub Đurđevac E23 $RUN\",\"ShortName\":\"E23 $RUN\",\"Address\":\"Športska 23\",\"PostalCode\":\"48350\",\"City\":\"Đurđevac\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"
C=$(j .ClubID); [ -n "$C" ] && [ "$C" != null ] && ok "our admin makes the club" || no "club"
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"; expect "the secretary" 201
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"; expect "the treasurer" 201
req POST /user/reauth "$PRES" "{\"Password\":\"$PW\"}"; PROOF=$(j .ReauthProof)
req POST "/clubs/$C/bank-accounts" "$PRES" "{\"Iban\":\"$CLUBIBAN\",\"BankName\":\"E2E banka\",\"HolderName\":\"NK E23\",\"IsDefault\":1,\"OpeningBalance\":50000,\"OpeningDate\":\"$YEAR-01-01\"}"; PROOF=""
expect "the bank account with its opening (the president, step-up)" 201
Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$C"
req GET "/clubs/$C/treasury" "$BLAG"; expect "the treasurer opens Blagajna: the books are offered (single-entry)" 200 '.club.OffersBooks == 1'
CASH=$(j '.accounts[] | select(.Kind == "cash") | .AccountID'); BANK=$(j '.accounts[] | select(.Kind == "bank") | .AccountID')
req PUT "/clubs/$C/treasury/accounts/$CASH" "$BLAG" "{\"OpeningCents\":20000,\"OpeningDate\":\"$YEAR-01-01\"}"; expect "the cash box opens with 200,00 on 1 January" 200

echo "== 2. 44 cash entries (č ć đ š ž), a deposit to the bank, a storno pair"
DAYS=$(node -e 'const t=process.argv[1];const y=t.slice(0,4);const s=new Date(`${y}-01-01T00:00:00Z`);const e=new Date(`${t}T00:00:00Z`);const n=Math.round((e-s)/864e5)+1;const out=[];for(let k=0;k<44;k++){const d=new Date(s.getTime()+Math.floor(k*n/44)*864e5);out.push(d.toISOString().slice(0,10))}console.log(out.join(" "))' -- "$TODAY")
k=0; INC=0; OUTC=0; BAD=0
for d in $DAYS; do
  k=$((k+1))
  if [ $((k % 3)) -ne 0 ]; then
    amt=$((1500 + k * 7)); INC=$((INC + amt))
    req POST "/clubs/$C/treasury/entries" "$BLAG" "{\"AccountID\":$CASH,\"EntryDate\":\"$d\",\"Kind\":\"in\",\"AmountCents\":$amt,\"Type\":\"bar\",\"Description\":\"Utržak šanka — utakmica $k (Đurđevac)\"}"
  else
    amt=$((900 + k)); OUTC=$((OUTC + amt))
    req POST "/clubs/$C/treasury/entries" "$BLAG" "{\"AccountID\":$CASH,\"EntryDate\":\"$d\",\"Kind\":\"out\",\"AmountCents\":$amt,\"Type\":\"equipment\",\"Description\":\"Čunjevi, đonovi i šiltovi $k\",\"PartnerName\":\"Šport Žuti d.o.o.\",\"DocumentNo\":\"R-$k\"}"
  fi
  [ "$STATUS" = 201 ] || BAD=$((BAD+1))
done
check "44 cash entries saved, each with its uplatnica / isplatnica" "$BAD" "0"
LASTDAY=$(echo $DAYS | awk '{print $NF}')
req POST "/clubs/$C/treasury/entries" "$BLAG" "{\"AccountID\":$CASH,\"ToAccountID\":$BANK,\"EntryDate\":\"$LASTDAY\",\"Kind\":\"transfer\",\"AmountCents\":5000,\"Description\":\"Polog utrška na račun\"}"
expect "a deposit of 50,00 from the cash box to the bank (a transfer)" 201
req POST "/clubs/$C/treasury/entries" "$BLAG" "{\"AccountID\":$CASH,\"EntryDate\":\"$LASTDAY\",\"Kind\":\"out\",\"AmountCents\":7777,\"Type\":\"other\",\"Description\":\"Krivo upisano\"}"
WRONG=$(j .entry.EntryID)
req POST "/treasury/entries/$WRONG/storno" "$BLAG" '{"Reason":"Pogrešan iznos"}'; expect "the wrong one reversed (a storno: both rows stay)" 201

echo "== 3. THE PREVIEW: the sums equal the entries', the checks are a list"
req GET "/clubs/$C/treasury/books?From=$YEAR-01-01&To=$YEAR-12-31" "$TAJ"; expectCode "the secretary: 403 117002" 403 117002
req GET "/clubs/$C/treasury/books?From=$YEAR-01-01&To=$YEAR-12-31" "$STR"; expectCode "a stranger: 403 117001" 403 117001
req GET "/clubs/$C/treasury/books?From=$((YEAR-1))-12-01&To=$YEAR-01-31" "$BLAG"; expectCode "a period across two years: 406 117952" 406 117952
req GET "/clubs/$C/treasury/books/ledger?Format=pdf&From=$YEAR-01-01&To=$YEAR-12-31" "$BLAG"; expectCode "a book that is not one: 42184" 406 42184
req GET "/clubs/$C/treasury/books/cash?Format=doc&From=$YEAR-01-01&To=$YEAR-12-31" "$BLAG"; expectCode "a format that is not one: 42185" 406 42185
req GET "/clubs/$C/treasury/books?From=$YEAR-01-01&To=$YEAR-12-31" "$PRES"; expect "the president reads the books" 200
req GET "/clubs/$C/treasury/books?From=$YEAR-01-01&To=$YEAR-12-31" "$BLAG"; PREV="$BODY"
expect "THE CASH BOOK: 47 rows (44, the deposit, the storno pair), carried in 200,00, receipts and payments = the entries' sums (the storno nets out), closing = opening + in - out" 200 \
  ".cash.Rows == 47 and .cash.CarryInCents == 20000 and .cash.InCents == $INC and .cash.OutCents == $((OUTC + 5000)) and .cash.ClosingCents == $((20000 + INC - OUTC - 5000))"
expect "THE RECEIPTS BOOK: the deposit left out (in neither total, counted under them), the storno pair nets to zero" 200 \
  ".receipts.Rows == 46 and .receipts.InCents == $INC and .receipts.OutCents == $OUTC and .receipts.ResultCents == $((INC - OUTC)) and .receipts.TransfersCount == 1 and .receipts.TransfersCents == 5000"
CLOSE=$(j .cash.ClosingCents)
req GET "/clubs/$C/treasury/entries?AccountID=$CASH&From=$YEAR-01-01&To=$YEAR-12-31" "$BLAG"
check "the cash book closes where Blagajna's running balance does" "$(j .totals.ClosingCents)" "$CLOSE"
BODY="$PREV"
expect "THE CHECKS (never blocking): the header lacks the RNO number and the activity code; no statement for the bank account; nothing untyped" 200 \
  '([.checks[] | select(.Code == "header")][0].Items[0].Fields | index("rno") != null and index("activity") != null) and ([.checks[] | select(.Code == "statement_missing")] | length) == 1 and ([.checks[] | select(.Code == "untyped")] | length) == 0'
if [ "${TODAY:5:2}" != "01" ]; then
  expect "the ended months of the year not closed are listed" 200 '([.checks[] | select(.Code == "month_open")] | length) == 1'
fi
expect "both books are \"Nacrt\" until our admin records the accountant's confirmation" 200 '[.books[].Confirmed] == [0, 0] and (.books[0].Columns | length) >= 6'
req PUT "/clubs/$C" "$PRES" '{"RnoNumber":"0023456","ActivityCode":"93.12"}'; expect "the president writes the RNO number and the activity code" 200
req GET "/clubs/$C/treasury/books?From=$YEAR-01-01&To=$YEAR-12-31" "$BLAG"; expect "the header's check goes" 200 '([.checks[] | select(.Code == "header")] | length) == 0'

echo "== 4. BOTH BOOKS AS PDF AND EXCEL"
file "/clubs/$C/treasury/books/cash?Format=pdf&From=$YEAR-01-01&To=$YEAR-12-31" "$OUTDIR/blagajna.pdf" "$BLAG"
check "knjiga blagajne: a PDF, X-Draft 1, X-Rows 47" "$STATUS $(head -c 5 "$OUTDIR/blagajna.pdf") $(hdr X-Draft) $(hdr X-Rows)" "200 %PDF- 1 47"
pdftext "$OUTDIR/blagajna.pdf" > "$OUTDIR/blagajna.txt"
PAGES=$(grep -oE 'Stranica 1 od [0-9]+' "$OUTDIR/blagajna.txt" | head -1 | awk '{print $4}')
[ "${PAGES:-0}" -ge 2 ] && ok "it runs onto $PAGES pages" || no "pages: $PAGES"
check "\"NACRT\" on every page" "$(grep -c '^NACRT$' "$OUTDIR/blagajna.txt")" "$PAGES"
for s in 'KNJIGA BLAGAJNE' "Nogometni klub Đurđevac E23 $RUN" 'RNO broj: 0023456' 'Šifra djelatnosti: 93.12' 'Čunjevi, đonovi i šiltovi' 'Šport Žuti d.o.o.' 'Utržak šanka' 'Polog gotovine na žiro-račun' 'STORNO'; do
  grep -qF "$s" "$OUTDIR/blagajna.txt" && ok "the PDF prints: $s" || no "the PDF lacks: $s"
done
P1=$(after "$OUTDIR/blagajna.txt" 'Prijenos na sljedeću stranicu' 3); D2=$(after "$OUTDIR/blagajna.txt" 'Donos s prethodne stranice' 3)
[ -n "$P1" ] && [ "$P1" = "$D2" ] && ok "THE BALANCE CARRIED FROM PAGE 1 TO PAGE 2: \"Prijenos\" $P1 = \"Donos\" $D2" || { STATUS=""; BODY="$P1 / $D2"; no "the carried balance"; }
check "the PDF's closing balance is the preview's" "$(after "$OUTDIR/blagajna.txt" 'Završno stanje blagajne' 1)" "$(eur $CLOSE)"
check "the PDF's totals are the preview's" "$(after "$OUTDIR/blagajna.txt" 'Ukupno u razdoblju' 2)" "$(eur $INC) $(eur $((OUTC + 5000)))"
file "/clubs/$C/treasury/books/cash?Format=xlsx&From=$YEAR-01-01&To=$YEAR-12-31" "$OUTDIR/blagajna.xlsx" "$BLAG"
check "knjiga blagajne as Excel" "$STATUS $(head -c 2 "$OUTDIR/blagajna.xlsx")" "200 PK"
check "THE EXCEL'S TOTALS EQUAL THE PDF'S (receipts, payments)" "$(xrow "$OUTDIR/blagajna.xlsx" 'Ukupno u razdoblju')" "$INC $((OUTC + 5000))"
check "the Excel's closing balance equals the PDF's" "$(xrow "$OUTDIR/blagajna.xlsx" 'Završno stanje blagajne')" "$CLOSE"
file "/clubs/$C/treasury/books/receipts?Format=pdf&From=$YEAR-01-01&To=$YEAR-12-31" "$OUTDIR/primici.pdf" "$BLAG"
check "knjiga primitaka i izdataka: a PDF" "$STATUS $(head -c 5 "$OUTDIR/primici.pdf") $(hdr X-Rows)" "200 %PDF- 46"
pdftext "$OUTDIR/primici.pdf" > "$OUTDIR/primici.txt"
for s in 'KNJIGA PRIMITAKA I IZDATAKA' 'Rekapitulacija po vrstama' 'Prijenosi između blagajne i žiro-računa u razdoblju nisu u ovoj knjizi: 1, ukupno 50,00 EUR.' "Višak primitaka: $(eur $((INC - OUTC))) EUR"; do
  grep -qF "$s" "$OUTDIR/primici.txt" && ok "the PDF prints: $s" || no "the PDF lacks: $s"
done
grep -q 'Polog' "$OUTDIR/primici.txt" && no "the deposit is a row of the receipts book" || ok "THE DEPOSIT IS NOT A ROW of the receipts book"
check "the receipts PDF's totals" "$(after "$OUTDIR/primici.txt" 'Ukupno u razdoblju' 2)" "$(eur $INC) $(eur $OUTC)"
P1=$(after "$OUTDIR/primici.txt" 'Prijenos na sljedeću stranicu' 2); D2=$(after "$OUTDIR/primici.txt" 'Donos s prethodne stranice' 2)
[ -n "$P1" ] && [ "$P1" = "$D2" ] && ok "the receipts book carries its sums from page 1 to page 2 ($P1)" || { STATUS=""; BODY="$P1 / $D2"; no "the carried sums"; }
file "/clubs/$C/treasury/books/receipts?Format=xlsx&From=$YEAR-01-01&To=$YEAR-12-31" "$OUTDIR/primici.xlsx" "$BLAG"
check "THE EXCEL'S TOTALS EQUAL THE PDF'S (the receipts book)" "$(xrow "$OUTDIR/primici.xlsx" 'Ukupno u razdoblju')" "$INC $OUTC"
check "the recapitulation sheet: receipts and expenditures by type" "$(xrow "$OUTDIR/primici.xlsx" 'Ukupno primici' 2 | awk '{print $NF}') $(xrow "$OUTDIR/primici.xlsx" 'Ukupno izdaci' 2 | awk '{print $NF}')" "$INC $OUTC"
check "every file audited (treasury.books)" "$(Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Action='treasury.books' AND ActorUserID=$(uidOf blag) AND DateLC > NOW() - INTERVAL 15 MINUTE")" "4"

echo "== 5. OUR ADMIN records the accountant's confirmation"
req GET /admin/books "$ADM"; expect "our admin sees both definitions with their versions" 200 '(.books | length) == 2 and .books[0].Book == "cash" and (.books[0].Version | length) > 0'
req GET /admin/books "$BLAG"; [ "$STATUS" != 200 ] && ok "the treasurer may not ($STATUS)" || no "the treasurer read /admin/books"
req PUT /admin/books/cash "$ADM" '{"Confirmed":1}'; expectCode "confirming wants the password (46901)" 406 46901
req POST /user/reauth "$ADM" "{\"Password\":\"$PW\"}"; PROOF=$(j .ReauthProof)
req PUT /admin/books/cash "$ADM" '{"Confirmed":1}'; PROOF=""
expect "with the step-up: the cash book's columns confirmed (the definition's version stored)" 200 '.ConfigKey == "books_confirmed_cash" and (.After | length) > 0'
file "/clubs/$C/treasury/books/cash?Format=pdf&From=$YEAR-01-01&To=$YEAR-12-31" "$OUTDIR/blagajna-potvrdjena.pdf" "$BLAG"
check "the cash book no longer says NACRT (X-Draft 0, nothing in the text)" "$(hdr X-Draft) $(pdftext "$OUTDIR/blagajna-potvrdjena.pdf" | grep -c NACRT)" "0 0"
file "/clubs/$C/treasury/books/receipts?Format=pdf&From=$YEAR-01-01&To=$YEAR-12-31" "$OUTDIR/primici-2.pdf" "$BLAG"
check "the receipts book still does" "$(hdr X-Draft)" "1"
req PUT /admin/books/cash "$ADM" '{"Confirmed":0}'; expect "back to \"Nacrt\" (no password for that)" 200 '.After == ""'
check "audited (books.confirm)" "$(Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Action='books.confirm' AND ActorUserID=$(uidOf adm)")" "3"

echo "== 6. A DOUBLE-ENTRY CLUB: the export, not the books"
req PUT "/clubs/$C" "$PRES" '{"Bookkeeping":"double"}'; expect "the president switches the club to double-entry bookkeeping" 200
req GET "/clubs/$C/treasury" "$BLAG"; expect "Blagajna says the books are not offered" 200 '.club.OffersBooks == 0'
req GET "/clubs/$C/treasury/books?From=$YEAR-01-01&To=$YEAR-12-31" "$BLAG"; expectCode "the preview: 406 117951 (single-entry books)" 406 117951
req GET "/clubs/$C/treasury/books/cash?Format=pdf&From=$YEAR-01-01&To=$YEAR-12-31" "$BLAG"; expectCode "the file: 406 117951" 406 117951
file "/clubs/$C/treasury/export?Format=csv&From=$YEAR-01-01&To=$YEAR-12-31" "$OUTDIR/izvoz.csv" "$BLAG"
check "the entries' export instead (CSV)" "$STATUS $(hdr X-Rows)" "200 47"

echo "== 7. THE DEMO's books (NK Primjer, 2026)"
if [ -n "$DEMO" ]; then
  account demo Dora Demić
  Q -e "INSERT INTO ClubRoles (ClubID, UserID, Role, Active, FromDate) VALUES ($DEMO, $(uidOf demo), 'treasurer', 1, CURDATE())"
  DT=$TOKEN
  req GET "/clubs/$DEMO/treasury/books?From=2026-01-01&To=2026-12-31" "$DT"; DPREV="$BODY"
  expect "the demo's books: the cash book from the opening of 1.10.2026 (250,00), the header filled" 200 '.cash.CarryInCents == 25000 and .cash.Rows >= 30 and .club.RnoNumber != "" and .club.ActivityCode != ""'
  DCLOSE=$(j .cash.ClosingCents); DIN=$(j .receipts.InCents); DOUT=$(j .receipts.OutCents)
  req GET "/clubs/$DEMO/treasury/entries?AccountID=$(Q -N -e "SELECT AccountID FROM TreasuryAccounts WHERE ClubID=$DEMO AND Kind='cash'")&From=2026-01-01&To=2026-12-31" "$DT"
  check "the demo's cash book closes where its Blagajna does" "$(j .totals.ClosingCents)" "$DCLOSE"
  file "/clubs/$DEMO/treasury/books/cash?Format=pdf&From=2026-01-01&To=2026-12-31" "$OUTDIR/demo-blagajna.pdf" "$DT"
  pdftext "$OUTDIR/demo-blagajna.pdf" > "$OUTDIR/demo-blagajna.txt"
  DP=$(grep -oE 'Stranica 1 od [0-9]+' "$OUTDIR/demo-blagajna.txt" | head -1 | awk '{print $4}')
  [ "${DP:-0}" -ge 2 ] && ok "the demo's knjiga blagajne opens and runs onto $DP pages" || no "demo pages: $DP"
  P1=$(after "$OUTDIR/demo-blagajna.txt" 'Prijenos na sljedeću stranicu' 3); D2=$(after "$OUTDIR/demo-blagajna.txt" 'Donos s prethodne stranice' 3)
  [ -n "$P1" ] && [ "$P1" = "$D2" ] && ok "the demo's balance carried from page 1 to page 2 ($P1)" || { STATUS=""; BODY="$P1 / $D2"; no "the demo's carried balance"; }
  check "the demo's cash book says NACRT on every page" "$(grep -c '^NACRT$' "$OUTDIR/demo-blagajna.txt")" "$DP"
  for s in 'Nogometni klub Primjer' 'Šifra djelatnosti: 93.12' 'Šank: utakmica U13 protiv NK Uzorak' 'Ljekarna Đurđevac' 'Čunjevi' 'STORNO'; do
    grep -qF "$s" "$OUTDIR/demo-blagajna.txt" && ok "the demo's PDF prints: $s" || no "the demo's PDF lacks: $s"
  done
  check "the demo's closing balance in the PDF" "$(after "$OUTDIR/demo-blagajna.txt" 'Završno stanje blagajne' 1)" "$(eur $DCLOSE)"
  file "/clubs/$DEMO/treasury/books/receipts?Format=pdf&From=2026-01-01&To=2026-12-31" "$OUTDIR/demo-primici.pdf" "$DT"
  pdftext "$OUTDIR/demo-primici.pdf" > "$OUTDIR/demo-primici.txt"
  DK=$(grep -oE 'Stranica 1 od [0-9]+' "$OUTDIR/demo-primici.txt" | head -1 | awk '{print $4}')
  [ "${DK:-0}" -ge 2 ] && ok "the demo's knjiga primitaka i izdataka opens ($DK pages)" || no "demo receipts pages: $DK"
  check "its totals in the PDF are the preview's" "$(after "$OUTDIR/demo-primici.txt" 'Ukupno u razdoblju' 2)" "$(eur $DIN) $(eur $DOUT)"
  grep -q '^NACRT$' "$OUTDIR/demo-primici.txt" && ok "it says NACRT" || no "the demo's receipts book lacks NACRT"
  file "/clubs/$DEMO/treasury/books/cash?Format=xlsx&From=2026-01-01&To=2026-12-31" "$OUTDIR/demo-blagajna.xlsx" "$DT"
  check "the demo's Excel: its closing balance equals the PDF's" "$(xrow "$OUTDIR/demo-blagajna.xlsx" 'Završno stanje blagajne')" "$DCLOSE"
  file "/clubs/$DEMO/treasury/books/receipts?Format=xlsx&From=2026-01-01&To=2026-12-31" "$OUTDIR/demo-primici.xlsx" "$DT"
  check "the demo's Excel: the receipts book's totals equal the PDF's" "$(xrow "$OUTDIR/demo-primici.xlsx" 'Ukupno u razdoblju')" "$DIN $DOUT"
  BODY="$DPREV"; echo "   checks of the demo: $(j '[.checks[] | "\(.Code) \(.Count)"] | join(", ")')"
else
  echo "   (no demo club here)"
fi

echo "== the procs' own log"
check "no proc failed (Log4Procedures)" "$(Q -N -e "SELECT COUNT(*) FROM Log4Procedures")" "0"

echo
echo "e2e task 23: $PASSES passed, $FAILS failed  (files in $OUTDIR)"
[ $FAILS -eq 0 ] || exit 1
