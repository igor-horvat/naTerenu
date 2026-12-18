#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 22 (docs/PLAN.md §4.14 steps 1-5 and 7, §5.12; tasks/22-*): THE TREASURY (Blagajna),
# through the API, on a THROW-AWAY club (repeatable), plus one look at the DEMO club's books.
#   * the demo's (NK Primjer's) matched statement lines and cash payments HAVE THEIR ENTRIES (task 14's records, backfilled);
#   * who: the treasurer and the president; the secretary, a coach, a stranger are refused (403);
#   * the cash box's opening; A CASH BILL WITH A PHOTO gets ISPLATNICA 1 and its PDF ("ISPLATNICA", "I-1/<year>", "NACRT",
#     č ć đ š ž); the partner's OIB stored encrypted; an income gets uplatnica 1; an expense the box cannot pay is WARNED;
#   * A STORNO KEEPS BOTH ROWS (the next isplatnica, the amount negative); not twice;
#   * a statement: the exact reference pays -> the bank entry with the plan's type; the outgoing line -> a SUGGESTED expense
#     the treasurer types; a grant "not a fee" -> an income; undoing the payment stornos its entry; transfers in neither total;
#   * CLOSING LAST MONTH: then an edit of its entry is REFUSED (117927), a storno is not;
#   * the accountant's export: CSV, Excel, and THE ZIP OPENS WITH THE ATTACHMENTS; every write audited.
#
#   bash bin/withLocalServers.sh -- bash bin/e2eTask22.sh     # starts the API from dist/ and stops it after
#   bash bin/e2eTask22.sh                                      # the API already running locally on 5190
#
# * The CODE PROFILE ONLY, with MAIL_SEND=0 (mail is only logged). It WRITES to the local database: accounts
#   e2e22-<run>-*@example.com (one made our admin by SQL) and the club "E22 <run>". The files of the last run stay in /tmp/nt22-e2e/.
# * Prints PASS / FAIL per check and exits 1 if any failed.
# ---------------------------------------------------------------------------
source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}
if [ "${ON_SERVER}" = "1" ] || [ "${DEPLOY_ENV}" != "code" ]; then
    echo "ERROR: the end-to-end run is for the local (code) profile only." >&2
    exit 1
fi
resolveDbCreds || exit 1
for t in curl jq node unzip; do command -v $t >/dev/null 2>&1 || { echo "ERROR: $t not found" >&2; exit 1; }; done
[ -f dist/modules/core/treasury/treasuryRules.js ] || { echo "ERROR: no dist/ (or an old one) -- npm run build first" >&2; exit 1; }
TMP="$(mktemp -d)"; trap 'rm -rf "${TMP}"' EXIT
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
upload(){ local p=$1 t=$2 f=$3; shift 3; local out
  out=$(curl -s -w '\n%{http_code}' -X POST "$API$p" -H "Authorization: Bearer $t" -F "file=@$f" "$@")
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
file(){ local p=$1 out=$2 t=$3; STATUS=$(curl -s -o "$out" -D "$TMP/h.txt" -w '%{http_code}' "$API$p" ${t:+-H "Authorization: Bearer $t"}); BODY=$(head -c 300 "$out" | tr -d '\0'); }
expect(){ if [ "$STATUS" = "$2" ] && { [ -z "$3" ] || [ "$(echo "$BODY" | jq -r "$3" 2>/dev/null)" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
expectCode(){ if [ "$STATUS" = "$2" ] && echo "$BODY" | grep -q "$3"; then ok "$1"; else no "$1 (want $2 $3)"; fi; }
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
devOf(){ printf '%s' "e2e22-$RUN-$1-0000000000000000000000000000" | cut -c1-36; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"$(devOf $3)\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"${4:-Test}\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
account(){ signup "$(E $1)" "$PW" "$2" "${3:-E2E}"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1"; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
uidOf(){ Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
iban(){ node -e 'const b=process.argv[1];let r=0;for(const c of b+"172700")r=(r*10+Number(c))%97;console.log("HR"+String(98-r).padStart(2,"0")+b)' "$1"; }
audits(){ Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Action='$1' AND ActorUserID=$(uidOf blag) AND DateLC > NOW() - INTERVAL 15 MINUTE"; }
PW='Proba2026x'
E(){ echo "e2e22-$RUN-$1@example.com"; }
OUTDIR=/tmp/nt22-e2e; mkdir -p "$OUTDIR"; rm -rf "$OUTDIR"/*
# the days: Zagreb's today, LAST MONTH (the one that gets closed) and its days
eval "$(node -e '
const t = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zagreb", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const [y, m] = t.split("-").map(Number); const ly = m === 1 ? y - 1 : y; const lm = m === 1 ? 12 : m - 1;
const L = `${ly}-${String(lm).padStart(2, "0")}`;
console.log(`TODAY=${t} YEAR=${y} P=${y}${String(m).padStart(2, "0")} LASTM=${ly}${String(lm).padStart(2, "0")} LY=${ly} LM1=${L}-01 LM10=${L}-10 LM12=${L}-12 LM15=${L}-15 LM20=${L}-20`);
')"
CLUBIBAN=$(iban "1001005$(printf '%010d' $((RUN % 10000000000)))")
PARTNER_OIB=$(oib)

echo "== run $RUN  (today $TODAY, last month $LASTM, the club's account $CLUBIBAN)"
Q -e "DELETE FROM Log4Procedures" 2>/dev/null

echo "== 0. THE DEMO'S BOOKS: NK Primjer's matched lines and cash payments have their entries (task 14's records, backfilled once)"
DEMO=$(Q -N -e "SELECT ClubID FROM Clubs WHERE Slug='nk-primjer'")
if [ -n "$DEMO" ]; then
  check "every matched line of the demo has its entry" "$(Q -N -e "SELECT COUNT(*) FROM BankTransactions WHERE ClubID=$DEMO AND Status='matched' AND TreasuryEntryID IS NULL")" "0"
  check "every active payment of the demo has its entries, and they add up to the payment" \
    "$(Q -N -e "SELECT COUNT(*) FROM Payments p WHERE p.ClubID=$DEMO AND p.Status='active' AND p.AmountCents <> IFNULL((SELECT SUM(e.AmountCents) FROM TreasuryEntries e WHERE e.PaymentID=p.PaymentID), 0)")" "0"
  check "the demo's cash payments are on the cash box with an uplatnica each" \
    "$(Q -N -e "SELECT COUNT(*) FROM Payments p WHERE p.ClubID=$DEMO AND p.Status='active' AND p.Method='cash' AND NOT EXISTS (SELECT 1 FROM TreasuryEntries e INNER JOIN TreasuryAccounts a ON a.AccountID=e.AccountID AND a.Kind='cash' WHERE e.PaymentID=p.PaymentID AND e.CashDocKind='uplatnica')")" "0"
  check "the demo's outgoing lines are suggested (or typed) expenses" "$(Q -N -e "SELECT COUNT(*) FROM BankTransactions WHERE ClubID=$DEMO AND Status='outgoing' AND TreasuryEntryID IS NULL")" "0"
  echo "   NK Primjer: $(Q -N -e "SELECT CONCAT(COUNT(*), ' entries, ', SUM(Source='payment'), ' from payments, ', SUM(Status='suggested'), ' suggested, ', SUM(CashDocKind IS NOT NULL), ' cash documents') FROM TreasuryEntries WHERE ClubID=$DEMO")"
else
  echo "   (no demo club here)"
fi

echo "== 1. an ACTIVE club with an account, a member and this month's charge; who may open Blagajna"
req GET /check ""; expect "GET /check" 200
account adm Admin; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra; PRES=$TOKEN; account taj Tanja; TAJ=$TOKEN; account blag Blanka Blagić; BLAG=$TOKEN; account trener Toni; TRENER=$TOKEN; account stranac Stipe; STR=$TOKEN
[ -n "$ADM" ] && [ -n "$PRES" ] && [ -n "$TAJ" ] && [ -n "$BLAG" ] && [ -n "$TRENER" ] && [ -n "$STR" ] && ok "six verified accounts" || no "accounts"
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub Đakovo E22 $RUN\",\"ShortName\":\"E22 $RUN\",\"Address\":\"Športska 22\",\"PostalCode\":\"31400\",\"City\":\"Đakovo\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"
C=$(j .ClubID); [ -n "$C" ] && [ "$C" != null ] && ok "our admin makes the club" || no "club"
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"; expect "the secretary" 201
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"; expect "the treasurer" 201
req POST "/clubs/$C/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$C/seasons" "$TAJ" "{\"Name\":\"$YEAR\",\"StartDate\":\"$LY-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"; SEASON=$(j .SeasonID)
[ -z "$SEASON" ] || [ "$SEASON" = null ] && SEASON=$(Q -N -e "SELECT SeasonID FROM Seasons WHERE ClubID=$C")
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; G11=$(j .GroupID)
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E trener)\",\"Role\":\"coach\",\"GroupIDs\":[$G11]}"; expect "a coach of U11" 201
req POST "/clubs/$C/members" "$TAJ" "{\"Name\":\"Luka\",\"Surname\":\"Horvatić\",\"BirthDate\":\"$((YEAR-10))-05-05\",\"JoinedDate\":\"$LY-01-10\",\"GroupIDs\":[$G11]}"; LUKA=$(j .MemberID)
req POST /user/reauth "$PRES" "{\"Password\":\"$PW\"}"; PROOF=$(j .ReauthProof)
req POST "/clubs/$C/bank-accounts" "$PRES" "{\"Iban\":\"$CLUBIBAN\",\"BankName\":\"E2E banka\",\"HolderName\":\"NK E22\",\"IsDefault\":1,\"OpeningBalance\":100000,\"OpeningDate\":\"$LM1\"}"; PROOF=""
expect "the club's account with its opening balance (the president, step-up)" 201
Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$C"
req POST "/clubs/$C/fees/plans" "$BLAG" "{\"SeasonID\":$SEASON,\"Name\":\"Trenarina U11\",\"IncomeType\":\"training\",\"AmountCents\":3600,\"Rhythm\":\"monthly\",\"Months\":[],\"DueDay\":15,\"GroupIDs\":[$G11]}"
req POST "/clubs/$C/fees/runs" "$BLAG" "{\"Period\":\"$P\"}"; RUNID=$(j .RunID)
req POST "/fees/runs/$RUNID/issue" "$BLAG"; expect "this month's charge issued" 201 '.Issued == 1'
L1=$(Q -N -e "SELECT ChargeID FROM Charges WHERE MemberID=$LUKA AND Live=1 LIMIT 1"); RL1=$(Q -N -e "SELECT Reference FROM Charges WHERE ChargeID=$L1")
req GET "/clubs/$C/treasury" "$BLAG"
expect "THE TREASURER opens Blagajna: the cash box and the bank account, 11 income and 7 expense types, the bank's opening from the account" 200 \
  '(.accounts | length) == 2 and .accounts[0].Kind == "cash" and .accounts[1].Kind == "bank" and .accounts[1].OpeningCents == 100000 and ([.types[] | select(.Direction == "in")] | length) == 11 and ([.types[] | select(.Direction == "out")] | length) == 7 and .club.CanWrite == 1'
CASH=$(j '.accounts[0].AccountID'); BANK=$(j '.accounts[1].AccountID')
req GET "/clubs/$C/treasury" "$PRES"; expect "the president too" 200
req GET "/clubs/$C/treasury" "$TAJ"; expectCode "the secretary: 403 117002" 403 117002
req GET "/clubs/$C/treasury/entries" "$TRENER"; expectCode "a coach: 403 117002" 403 117002
req GET "/clubs/$C/treasury" "$STR"; expectCode "a stranger: 403 117001" 403 117001

echo "== 2. THE CASH BOX: its opening; A CASH BILL WITH A PHOTO = ISPLATNICA 1 and its PDF; an income = uplatnica 1; the warning below zero"
req PUT "/clubs/$C/treasury/accounts/$CASH" "$BLAG" "{\"OpeningCents\":15000,\"OpeningDate\":\"$LM1\"}"; expect "the cash box opens with 150,00 on the 1st of last month" 200 '.OpeningCents == 15000'
req POST "/clubs/$C/treasury/entries" "$BLAG" "{\"AccountID\":$BANK,\"EntryDate\":\"$LM10\",\"Kind\":\"out\",\"AmountCents\":100,\"Type\":\"equipment\"}"
expectCode "a BANK entry is never typed by hand (117923)" 406 117923
req POST "/clubs/$C/treasury/entries" "$TAJ" "{\"AccountID\":$CASH,\"EntryDate\":\"$LM10\",\"Kind\":\"out\",\"AmountCents\":100,\"Type\":\"equipment\"}"
expectCode "the secretary types nothing (117002)" 403 117002
req POST "/clubs/$C/treasury/entries" "$BLAG" "{\"AccountID\":$CASH,\"EntryDate\":\"$LM10\",\"Kind\":\"out\",\"AmountCents\":4590,\"Type\":\"equipment\",\"Description\":\"Lopte i čunjevi (šest komada, žute)\",\"PartnerName\":\"Šport Đurđević d.o.o.\",\"PartnerOib\":\"$PARTNER_OIB\",\"DocumentNo\":\"R-2026-118\"}"
expect "A CASH BILL: ISPLATNICA 1 of the year, booked, no warning" 201 ".entry.CashDoc == \"I-1/$LY\" and .entry.CashDocKind == \"isplatnica\" and .entry.Status == \"booked\" and .cash.NegativeDays == 0"
BILL=$(j .entry.EntryID)
check "the partner's OIB is stored ENCRYPTED (never in the clear) with its keyed hash" "$(Q -N -e "SELECT CONCAT(PartnerOibEnc LIKE 'v%:%', '/', PartnerOibEnc NOT LIKE '%$PARTNER_OIB%', '/', LENGTH(PartnerOibHash)) FROM TreasuryEntries WHERE EntryID=$BILL")" "1/1/64"
printf '\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00 racun lopte e2e22 %s \xff\xd9' "$RUN" > "$OUTDIR/racun-lopte.jpg"
upload "/treasury/entries/$BILL/files" "$BLAG" "$OUTDIR/racun-lopte.jpg"
expect "THE BILL'S PHOTO attached (sniffed as a JPEG)" 201 '.file.MimeType == "image/jpeg" and .file.FileID > 0'
FILEID=$(j .file.FileID)
printf 'not a picture at all, only text' > "$OUTDIR/x.txt"; upload "/treasury/entries/$BILL/files" "$BLAG" "$OUTDIR/x.txt"; expectCode "a text file is refused (117938)" 406 117938
check "stored privately under treasury/<club>/" "$(Q -N -e "SELECT S3Key LIKE 'treasury/$C/%.jpg' FROM TreasuryFiles WHERE FileID=$FILEID")" "1"
file "/treasury/files/$FILEID" "$OUTDIR/photo-back.jpg" "$BLAG"; check "the photo opens again, the same bytes" "$STATUS/$(cmp -s "$OUTDIR/photo-back.jpg" "$OUTDIR/racun-lopte.jpg" && echo same)" "200/same"
file "/treasury/files/$FILEID" "$OUTDIR/x.jpg" "$TAJ"; check "the secretary cannot open it (403)" "$STATUS" "403"
req GET "/treasury/entries/$BILL" "$BLAG"
expect "the entry: the OIB opened for the treasurer, the type's name, the file" 200 ".entry.PartnerOib == \"$PARTNER_OIB\" and .entry.TypeNameHr == \"Oprema\" and (.files | length) == 1 and .entry.CanStorno == 1"
file "/treasury/entries/$BILL/document" "$OUTDIR/isplatnica-1.pdf" "$BLAG"
TEXT=$(node bin/pdfText.js "$OUTDIR/isplatnica-1.pdf")
check "ITS PDF: BLAGAJNIČKA ISPLATNICA br. I-1/$LY, 45,90 €, the partner, NACRT, č ć đ š ž printed" \
  "$STATUS/$(echo "$TEXT" | grep -c "BLAGAJNIČKA ISPLATNICA")/$(echo "$TEXT" | grep -c "br. I-1/$LY")/$(echo "$TEXT" | grep -c "45,90 €")/$(echo "$TEXT" | grep -c "Šport Đurđević d.o.o.")/$(echo "$TEXT" | grep -c "NACRT")/$(echo "$TEXT" | grep -c "čunjevi (šest komada, žute)")" \
  "200/1/1/1/1/2/1"
grep -q 'filename="Isplatnica-I-1-' "$TMP/h.txt" && ok "the PDF's name: Isplatnica-I-1-$LY.pdf" || no "the PDF's name"
req POST "/clubs/$C/treasury/entries" "$BLAG" "{\"AccountID\":$CASH,\"EntryDate\":\"$LM12\",\"Kind\":\"in\",\"AmountCents\":12000,\"Type\":\"bar\",\"Description\":\"Šank na turniru\"}"
expect "an income in cash: UPLATNICA 1" 201 ".entry.CashDoc == \"U-1/$LY\""
req POST "/clubs/$C/treasury/entries" "$BLAG" "{\"AccountID\":$CASH,\"EntryDate\":\"$LM15\",\"Kind\":\"out\",\"AmountCents\":30000,\"Type\":\"rent\",\"Description\":\"Dvorana\"}"
expect "AN EXPENSE THE BOX CANNOT PAY: saved (isplatnica 2), and WARNED: below zero from that day" 201 ".entry.CashDoc == \"I-2/$LY\" and .cash.NegativeDays > 0 and .cash.FirstNegativeDay == \"$LM15\""
RENT=$(j .entry.EntryID)
req GET "/clubs/$C/treasury" "$BLAG"; expect "Blagajna shows the cash box's days below zero" 200 ".accounts[0].NegativeDays > 0 and .accounts[0].FirstNegativeDay == \"$LM15\""

echo "== 3. A STORNO KEEPS BOTH ROWS"
req POST "/treasury/entries/$RENT/storno" "$BLAG" '{"Reason":"x"}'; expectCode "a reason of 3 characters at least (42180)" 406 42180
req POST "/treasury/entries/$RENT/storno" "$BLAG" '{"Reason":"Dvorana plaćena s računa, ne iz blagajne"}'
expect "STORNO: the same kind, -300,00, dated today, ISPLATNICA 3" 201 ".storno.AmountCents == -30000 and .storno.Kind == \"out\" and .storno.EntryDate == \"$TODAY\" and .storno.CashDocNo == 3 and .entry.StornoByEntryID == .storno.EntryID"
STORNO=$(j .storno.EntryID)
check "both rows stay" "$(Q -N -e "SELECT COUNT(*) FROM TreasuryEntries WHERE EntryID IN ($RENT, $STORNO)")" "2"
req POST "/treasury/entries/$RENT/storno" "$BLAG" '{"Reason":"još jednom"}'; expectCode "not twice (117929)" 406 117929
req GET "/clubs/$C/treasury" "$BLAG"; expect "after the storno (dated today) the box holds money again; the past day stays warned" 200 ".accounts[0].BalanceCents > 0 and .accounts[0].FirstNegativeDay == \"$LM15\""
file "/treasury/entries/$STORNO/document" "$OUTDIR/storno.pdf" "$BLAG"
TEXT=$(node bin/pdfText.js "$OUTDIR/storno.pdf")
check "the storno's PDF says STORNO and names the document it cancels" "$STATUS/$(echo "$TEXT" | grep -c "STORNO")/$(echo "$TEXT" | grep -c "I-2/$LY")" "200/1/1"

echo "== 4. A STATEMENT: the exact reference pays -> the bank entry with the plan's type; outgoing = a suggestion; a grant; undo; a transfer"
ntry(){ NREF=$((NREF+1)); printf '<Ntry><Amt Ccy="EUR">%s</Amt><CdtDbtInd>%s</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>%s</Dt></BookgDt><AcctSvcrRef>E22%s%04d</AcctSvcrRef><NtryDtls><TxDtls><RltdPties><%s><Nm>%s</Nm></%s></RltdPties><RmtInf><Ustrd>%s</Ustrd>%s</RmtInf></TxDtls></NtryDtls></Ntry>\n' \
  "$2" "$3" "$1" "$RUN" "$NREF" "$([ "$3" = CRDT ] && echo Dbtr || echo Cdtr)" "$4" "$([ "$3" = CRDT ] && echo Dbtr || echo Cdtr)" "$5" "${6:+<Strd><CdtrRefInf><Tp><CdOrPrtry><Cd>SCOR</Cd></CdOrPrtry></Tp><Ref>$6</Ref></CdtrRefInf></Strd>}"; }
NREF=0
{
  echo '<?xml version="1.0" encoding="UTF-8"?>'
  echo '<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02"><BkToCstmrStmt><GrpHdr><MsgId>E22</MsgId></GrpHdr><Stmt><Id>E22-1</Id><ElctrncSeqNb>201</ElctrncSeqNb>'
  echo "<Acct><Id><IBAN>$CLUBIBAN</IBAN></Id><Ccy>EUR</Ccy></Acct>"
  ntry "$TODAY" 36.00 CRDT "MARTA HORVATIĆ" "Trenarina Luka" "HR01 $RL1"
  ntry "$TODAY" 500.00 CRDT "GRAD ĐAKOVO" "Potpora 2026"
  ntry "$TODAY" 120.00 DBIT "ŠPORTSKI CENTAR" "Najam dvorane"
  ntry "$TODAY" 50.00 CRDT "NK E22" "Polog gotovine"
  echo '</Stmt></BkToCstmrStmt></Document>'
} > "$OUTDIR/izvadak.xml"
upload "/clubs/$C/statements" "$BLAG" "$OUTDIR/izvadak.xml"; expect "the statement imported: 1 paid with no click, 1 outgoing" 201 '.Matched == 1 and .Outgoing == 1'
ST=$(j .StatementID)
lineOf(){ Q -N -e "SELECT TransactionID FROM BankTransactions WHERE StatementID=$ST ORDER BY TransactionID LIMIT 1 OFFSET $1"; }
T0=$(lineOf 0); T1=$(lineOf 1); T2=$(lineOf 2); T3=$(lineOf 3)
check "THE MATCHED LINE HAS ITS ENTRY: the bank account, 'training' (the plan's), 36,00, the member" \
  "$(Q -N -e "SELECT CONCAT(e.AccountID=$BANK, '/', e.Type, '/', e.AmountCents, '/', e.MemberID=$LUKA, '/', e.Source) FROM BankTransactions t JOIN TreasuryEntries e ON e.EntryID=t.TreasuryEntryID WHERE t.TransactionID=$T0")" "1/training/3600/1/payment"
SUG=$(Q -N -e "SELECT TreasuryEntryID FROM BankTransactions WHERE TransactionID=$T2")
req GET "/clubs/$C/treasury/entries?Status=suggested" "$BLAG"; expect "THE OUTGOING LINE is a SUGGESTED expense (no type yet)" 200 "(.entries | length) == 1 and .entries[0].EntryID == $SUG and .entries[0].Type == \"\" and .entries[0].AmountCents == 12000"
req PUT "/clubs/$C/treasury/entries/$SUG" "$BLAG" '{"Type":"rent","PartnerName":"Športski centar d.o.o.","DocumentNo":"77/2026"}'
expect "the treasurer types it: booked as rent" 200 '.entry.Status == "booked" and .entry.Type == "rent"'
req PUT "/clubs/$C/treasury/entries/$SUG" "$BLAG" '{"Type":"bar"}'; expectCode "an income type on an expense is refused (117924)" 406 117924
req POST "/bank-lines/$T1/not-fee" "$BLAG" '{"Type":"grant","Note":"Grad Đakovo, potpora 2026"}'; expect "the grant: not a fee" 201
check "-> an income entry 'grant' on the bank account" "$(Q -N -e "SELECT CONCAT(e.Kind, '/', e.Type, '/', e.AmountCents) FROM BankTransactions t JOIN TreasuryEntries e ON e.EntryID=t.TreasuryEntryID WHERE t.TransactionID=$T1")" "in/grant/50000"
req POST "/clubs/$C/treasury/entries" "$BLAG" "{\"AccountID\":$CASH,\"ToAccountID\":$BANK,\"EntryDate\":\"$TODAY\",\"Kind\":\"transfer\",\"AmountCents\":5000,\"Description\":\"Polog utrška\"}"
expect "A DEPOSIT typed in Blagajna: a transfer cash -> bank with its isplatnica" 201 ".entry.Kind == \"transfer\" and .entry.CashDocKind == \"isplatnica\""
DEP=$(j .entry.EntryID)
req POST "/bank-lines/$T3/not-fee" "$BLAG" '{"Type":"transfer"}'; expect "its bank line: a transfer" 201
check "the line is LINKED to the typed deposit, not typed twice" "$(Q -N -e "SELECT CONCAT(t.TreasuryEntryID=$DEP, '/', (SELECT COUNT(*) FROM TreasuryEntries e WHERE e.TransactionID=$T3)) FROM BankTransactions t WHERE t.TransactionID=$T3")" "1/1"
req GET "/clubs/$C/treasury/entries?AccountID=$BANK&From=$TODAY&To=$TODAY" "$BLAG"
expect "TRANSFERS IN NEITHER TOTAL: the bank's receipts today 536,00, expenditures 120,00, the transfer apart" 200 '.totals.InCents == 53600 and .totals.OutCents == 12000 and .totals.TransferCents == 5000'
req GET "/clubs/$C/treasury/entries?AccountID=$BANK" "$BLAG"
expect "the bank account's running balance: 1000,00 + 36 + 500 - 120 + 50 = 1466,00" 200 '.totals.ClosingCents == 146600 and (.entries | last | .BalanceCents) == 146600'
PAY=$(Q -N -e "SELECT PaymentID FROM BankTransactions WHERE TransactionID=$T0")
req POST "/payments/$PAY/undo" "$BLAG" '{"Reason":"Krivo upareno"}'; expect "UNDO the match" 201
check "-> ITS ENTRY STORNO'D (both rows), the line free" "$(Q -N -e "SELECT CONCAT(COUNT(*), '/', SUM(AmountCents), '/', (SELECT IFNULL(TreasuryEntryID, 0) FROM BankTransactions WHERE TransactionID=$T0)) FROM TreasuryEntries WHERE PaymentID=$PAY")" "2/0/0"
PENTRY=$(Q -N -e "SELECT MIN(EntryID) FROM TreasuryEntries WHERE PaymentID=$PAY")
req POST "/treasury/entries/$PENTRY/storno" "$BLAG" '{"Reason":"ne ovdje"}'; expectCode "a payment's entry is not storno'd in Blagajna (117930)" 406 117930

echo "== 5. CLOSING LAST MONTH ($LASTM): an edit of its entry is refused, a storno is not"
req POST "/clubs/$C/treasury/close" "$BLAG" "{\"Month\":\"$P\",\"Apply\":1}"; expectCode "this month has not ended (117933)" 406 117933
req POST "/clubs/$C/treasury/close" "$BLAG" "{\"Month\":\"$LASTM\",\"Apply\":0}"
expect "the check: both accounts, nothing blocks; the cash box WARNED (below zero in the month), the bank's statement reaches past the month" 201 '(.accounts | length) == 2 and .result.Blocked == 0 and .result.Applied == 0 and .accounts[0].NegativeDays == 1 and ([.accounts[] | select(.Kind == "bank")][0].StatementMissing == 0)'
req POST "/clubs/$C/treasury/close" "$TAJ" "{\"Month\":\"$LASTM\",\"Apply\":1}"; expectCode "the secretary does not close (117002)" 403 117002
req POST "/clubs/$C/treasury/close" "$BLAG" "{\"Month\":\"$LASTM\",\"Apply\":1}"; expect "CLOSED: one month of each account" 201 '.result.Applied == 1 and .result.Closed == 2'
req POST "/clubs/$C/treasury/close" "$BLAG" "{\"Month\":\"$LASTM\",\"Apply\":1}"; expectCode "not twice (117935)" 406 117935
req PUT "/clubs/$C/treasury/entries/$BILL" "$BLAG" '{"Description":"Lopte (ispravak)"}'; expectCode "CLOSING $LASTM REFUSES AN EDIT (117927)" 406 117927
req POST "/clubs/$C/treasury/entries" "$BLAG" "{\"AccountID\":$CASH,\"EntryDate\":\"$LM20\",\"Kind\":\"in\",\"AmountCents\":100,\"Type\":\"bar\"}"; expectCode "and a new entry dated in it (117927)" 406 117927
req DELETE "/treasury/files/$FILEID" "$BLAG"; expectCode "and taking its photo off (117940)" 406 117940
req PUT "/clubs/$C/treasury/accounts/$CASH" "$BLAG" "{\"OpeningCents\":1,\"OpeningDate\":\"$LM1\"}"; expectCode "and the opening balance (117936)" 406 117936
req GET "/treasury/entries/$BILL" "$BLAG"; expect "the entry says it is locked" 200 '.entry.Locked == 1'
req POST "/treasury/entries/$BILL/storno" "$BLAG" '{"Reason":"Ispravak nakon zaključenja"}'
expect "...but a storno goes, dated today (an open month)" 201 ".storno.EntryDate == \"$TODAY\" and .storno.AmountCents == -4590"

echo "== 6. FOR THE ACCOUNTANT: CSV, Excel, THE ZIP WITH THE ATTACHMENTS"
file "/clubs/$C/treasury/export?Format=csv&From=$LM1&To=$TODAY" "$OUTDIR/blagajna.csv" "$BLAG"
check "the CSV: every entry, the BOM, ';', the header, the partner's OIB, a storno negative" \
  "$STATUS/$(head -c 3 "$OUTDIR/blagajna.csv" | od -An -tx1 | tr -d ' ')/$(head -1 "$OUTDIR/blagajna.csv" | tail -c +4 | grep -c '^Datum;Račun;')/$(grep -c "$PARTNER_OIB" "$OUTDIR/blagajna.csv")/$(grep -c ';-300,00;' "$OUTDIR/blagajna.csv")" \
  "200/efbbbf/1/2/1"
check "X-Rows = the entries of the period" "$(grep -i '^x-rows:' "$TMP/h.txt" | tr -d '\r' | awk '{print $2}')" "$(Q -N -e "SELECT COUNT(*) FROM TreasuryEntries WHERE ClubID=$C AND EntryDate BETWEEN '$LM1' AND '$TODAY'")"
file "/clubs/$C/treasury/export?Format=xlsx&From=$LM1&To=$TODAY" "$OUTDIR/blagajna.xlsx" "$BLAG"
check "the Excel opens (a real .xlsx)" "$STATUS/$(unzip -l "$OUTDIR/blagajna.xlsx" 2>/dev/null | grep -c 'xl/worksheets/sheet1.xml')" "200/1"
file "/clubs/$C/treasury/export?Format=zip&From=$LM1&To=$TODAY" "$OUTDIR/blagajna.zip" "$BLAG"
LIST=$(unzip -l "$OUTDIR/blagajna.zip" 2>&1)
check "THE ZIP OPENS: unosi.csv, unosi.xlsx, PROCITAJ-ME.txt and the bill's photo under prilozi/" \
  "$STATUS/$(echo "$LIST" | grep -c 'unosi.csv')/$(echo "$LIST" | grep -c 'unosi.xlsx')/$(echo "$LIST" | grep -c 'PROCITAJ-ME.txt')/$(echo "$LIST" | grep -c "prilozi/${LM10}_${BILL}_1_")" "200/1/1/1/1"
mkdir -p "$OUTDIR/zip" && unzip -o -q "$OUTDIR/blagajna.zip" -d "$OUTDIR/zip"
check "the photo in the ZIP is the photo uploaded" "$(cmp -s "$OUTDIR/zip/prilozi/"${LM10}_${BILL}_1_*.jpg "$OUTDIR/racun-lopte.jpg" && echo same)" "same"
file "/clubs/$C/treasury/export?Format=zip&From=$LM1&To=$TODAY" "$OUTDIR/x.zip" "$TAJ"; check "the secretary gets no export (403)" "$STATUS" "403"
file "/clubs/$C/treasury/export?Format=csv&From=2020-01-01&To=$TODAY" "$OUTDIR/x.csv" "$BLAG"; check "a period over three years is refused (406)" "$STATUS" "406"

echo "== 7. AUDITED; nothing in the procs' error log"
check "audited: entry-add, entry-edit, storno, file-add, month-close, opening, export" \
  "$(for a in treasury.entry-add treasury.entry-edit treasury.storno treasury.file-add treasury.month-close treasury.opening treasury.export; do [ "$(audits $a)" -gt 0 ] && printf 1 || printf "0($a)"; done)" "1111111"
check "no refusal of the secretary went unaudited" "$(Q -N -e "SELECT COUNT(*) > 0 FROM AdminActions WHERE Action='treasury.entry-add' AND ActorUserID=$(uidOf taj) AND Result=0")" "1"
check "Log4Procedures stayed empty" "$(Q -N -e "SELECT COUNT(*) FROM Log4Procedures")" "0"

echo ""
echo "== $PASSES passed, $FAILS failed  (club E22 $RUN = #$C; files in $OUTDIR)"
[ "$FAILS" -eq 0 ]
