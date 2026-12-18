#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 14 (docs/PLAN.md §4.5, §5.5, §5.12; tasks/14-*): BANK STATEMENTS, MATCHING AND CASH,
# through the API, on a THROW-AWAY club (repeatable). An active club with an account, Luka (a mother and a father) and
# Nika, two plans, this month's charges. A camt.053 statement built from the club's own references: TWO EXACT LINES ARE
# PAID WITH NO CLICK (the parents' card says paid at once), a wrong digit, an overpayment, a second payment of the same
# slip and a member's name are SUGGESTED, a grant is unmatched, a bank fee is kept as outgoing, a pending line is
# skipped, the balances add up. THE SAME FILE AGAIN adds nothing. Accepting the father's suggestion TEACHES HIS IBAN: the
# bank's CSV export next (its columns asked once, then remembered) suggests his line with no reference BY THE HINT. Not a
# fee, ignore (a reason), reopen. UNDO a match: the charge is open again, the line only suggested from then on. CASH: the
# confirmation numbered with no gaps, its PDF, mailed to both parents; a parent opens it in the app; a stranger cannot.
# The secretary and a coach see none of it. A file with an external entity is refused. Every step is audited.
#
#   bash bin/withLocalServers.sh -- bash bin/e2eTask14.sh     # starts the API from dist/ and stops it after
#   bash bin/e2eTask14.sh                                      # the API already running locally on 5190
#
# * The CODE PROFILE ONLY, with MAIL_SEND=0 (mail is only logged).
# * It WRITES to the local database: accounts e2e14-<run>-*@example.com (one made our admin by SQL) and the club
#   "E14 <run>". Use a scratch or demo database. The files of the last run are kept in /tmp/nt14-e2e/.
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
[ -f dist/modules/core/statements/statementRules.js ] || { echo "ERROR: no dist/ -- npm run build first" >&2; exit 1; }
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
# an upload: upload <path> <token> <file> [extra -F args...]
upload(){ local p=$1 t=$2 f=$3; shift 3; local out
  out=$(curl -s -w '\n%{http_code}' -X POST "$API$p" -H "Authorization: Bearer $t" -F "file=@$f" "$@")
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
file(){ local p=$1 out=$2 t=$3; STATUS=$(curl -s -o "$out" -D "$TMP/h.txt" -w '%{http_code}' "$API$p" ${t:+-H "Authorization: Bearer $t"}); BODY=$(head -c 300 "$out" | tr -d '\0'); }
expect(){ if [ "$STATUS" = "$2" ] && { [ -z "$3" ] || [ "$(echo "$BODY" | jq -r "$3" 2>/dev/null)" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
expectCode(){ if [ "$STATUS" = "$2" ] && echo "$BODY" | grep -q "$3"; then ok "$1"; else no "$1 (want $2 $3)"; fi; }
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
devOf(){ printf '%s' "e2e14-$RUN-$1-0000000000000000000000000000" | cut -c1-36; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"$(devOf $3)\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"${4:-Test}\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
account(){ signup "$(E $1)" "$PW" "$2" "${3:-E2E}"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1"; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
uidOf(){ Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
iban(){ node -e 'const b=process.argv[1];let r=0;for(const c of b+"172700")r=(r*10+Number(c))%97;console.log("HR"+String(98-r).padStart(2,"0")+b)' "$1"; }
refOf(){ Q -N -e "SELECT Reference FROM Charges WHERE ChargeID=$1"; }
chargeState(){ Q -N -e "SELECT CONCAT(PaidCents, '/', Status) FROM Charges WHERE ChargeID=$1"; }
lineOf(){ Q -N -e "SELECT TransactionID FROM BankTransactions WHERE StatementID=$1 ORDER BY TransactionID LIMIT 1 OFFSET $2"; }
lineState(){ Q -N -e "SELECT CONCAT(Status, '/', MatchKind) FROM BankTransactions WHERE TransactionID=$1"; }
audits(){ Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Action='$1' AND ActorUserID=$(uidOf blag) AND DateLC > NOW() - INTERVAL 10 MINUTE"; }
PW='Proba2026x'
E(){ echo "e2e14-$RUN-$1@example.com"; }
OUTDIR=/tmp/nt14-e2e; mkdir -p "$OUTDIR"; rm -f "$OUTDIR"/*
YEAR=$(date +%Y); P=$(date +%Y%m); TODAY=$(date +%Y-%m-%d)
PNEXT=$(node -e 'const d=new Date();d.setDate(1);d.setMonth(d.getMonth()+1);console.log(String(d.getFullYear())+String(d.getMonth()+1).padStart(2,"0"))')
CLUBIBAN=$(iban "1001005$(printf '%010d' $((RUN % 10000000000)))")
MAMAIBAN=$(iban "2484008110$(printf '%07d' $((RUN % 10000000)))")
TATAIBAN=$(iban "2360000110$(printf '%07d' $(((RUN + 1) % 10000000)))")

echo "== run $RUN  (period $P, the club's account $CLUBIBAN)"
Q -e "DELETE FROM Log4Procedures" 2>/dev/null

echo "== 0. accounts, an ACTIVE club with an account, Luka (mother, father) and Nika, two plans, this month's charges"
req GET /check ""; expect "GET /check" 200
account adm Admin; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra; PRES=$TOKEN; account taj Tanja; TAJ=$TOKEN; account blag Blanka Blagić; BLAG=$TOKEN; account trener Toni; TRENER=$TOKEN
account mama Marta Horvatić; MAMA=$TOKEN; account tata Tomo Horvatić; TATA=$TOKEN; account stranac Stipe; STR=$TOKEN
[ -n "$ADM" ] && [ -n "$PRES" ] && [ -n "$BLAG" ] && [ -n "$MAMA" ] && [ -n "$TATA" ] && [ -n "$STR" ] && [ -n "$TRENER" ] && ok "nine verified accounts" || no "accounts"
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E14 $RUN\",\"ShortName\":\"E14 $RUN\",\"Address\":\"Športska 14\",\"PostalCode\":\"42000\",\"City\":\"Varaždin\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"
C=$(j .ClubID); [ -n "$C" ] && [ "$C" != null ] && ok "our admin makes the club" || no "club"
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"; expect "the secretary" 201
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"; expect "the treasurer" 201
req POST "/clubs/$C/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$C/seasons" "$TAJ" "{\"Name\":\"$YEAR\",\"StartDate\":\"$YEAR-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"; SEASON=$(j .SeasonID)
[ -z "$SEASON" ] || [ "$SEASON" = null ] && SEASON=$(Q -N -e "SELECT SeasonID FROM Seasons WHERE ClubID=$C")
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; G11=$(j .GroupID)
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E trener)\",\"Role\":\"coach\",\"GroupIDs\":[$G11]}"; expect "a coach of U11" 201
req POST "/clubs/$C/members" "$TAJ" "{\"Name\":\"Luka\",\"Surname\":\"Horvatić\",\"BirthDate\":\"$((YEAR-10))-05-05\",\"JoinedDate\":\"$YEAR-01-10\",\"GroupIDs\":[$G11],\"Contacts\":[{\"Name\":\"Marta Horvatić\",\"Relation\":\"mother\",\"Email\":\"$(E mama)\",\"IsPayer\":1}]}"; LUKA=$(j .MemberID)
req POST "/clubs/$C/members" "$TAJ" "{\"Name\":\"Nika\",\"Surname\":\"Babić\",\"BirthDate\":\"$((YEAR-10))-03-03\",\"JoinedDate\":\"$YEAR-01-10\",\"GroupIDs\":[$G11]}"; NIKA=$(j .MemberID)
req POST /persons/children "$MAMA" "{\"Name\":\"Luka\",\"Surname\":\"Horvatić\",\"BirthDate\":\"$((YEAR-10))-05-05\",\"Relation\":\"mother\"}"; PERSON=$(j .PersonID)
Q -e "UPDATE ClubMembers SET PersonID=$PERSON WHERE MemberID=$LUKA; INSERT INTO Guardians (ChildPersonID, AdultUserID, Relation, Level) VALUES ($PERSON, $(uidOf tata), 'father', 'full');"
[ "$LUKA" -gt 0 ] 2>/dev/null && [ "$NIKA" -gt 0 ] 2>/dev/null && [ -n "$PERSON" ] && ok "Luka (claimed: mother and father) and Nika in U11" || no "members"
req POST /user/reauth "$PRES" "{\"Password\":\"$PW\"}"; PROOF=$(j .ReauthProof)
req POST "/clubs/$C/bank-accounts" "$PRES" "{\"Iban\":\"$CLUBIBAN\",\"BankName\":\"E2E banka\",\"HolderName\":\"NK E14\",\"IsDefault\":1}"; PROOF=""
expect "the club's account (the president, step-up)" 201
Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$C"
ACC=$(Q -N -e "SELECT BankAccountID FROM ClubBankAccounts WHERE ClubID=$C")
req POST "/clubs/$C/fees/plans" "$BLAG" "{\"SeasonID\":$SEASON,\"Name\":\"Trenarina U11\",\"IncomeType\":\"training\",\"AmountCents\":3600,\"Rhythm\":\"monthly\",\"Months\":[],\"DueDay\":15,\"GroupIDs\":[$G11]}"; PL1=$(j .FeePlanID)
req POST "/clubs/$C/fees/plans" "$BLAG" "{\"SeasonID\":$SEASON,\"Name\":\"Članarina\",\"IncomeType\":\"membership\",\"AmountCents\":2000,\"Rhythm\":\"monthly\",\"Months\":[],\"DueDay\":20,\"GroupIDs\":[$G11]}"; PL2=$(j .FeePlanID)
req POST "/clubs/$C/fees/runs" "$BLAG" "{\"Period\":\"$P\"}"; RUNID=$(j .RunID)
req POST "/fees/runs/$RUNID/issue" "$BLAG"; expect "this month's run issued: four charges" 201 '.Issued == 4'
ch(){ Q -N -e "SELECT ChargeID FROM Charges WHERE MemberID=$1 AND PlanNo=$2 AND Period='$P' AND Live=1"; }
L1=$(ch $LUKA 1); L2=$(ch $LUKA 2); N1=$(ch $NIKA 1); N2=$(ch $NIKA 2)
RL1=$(refOf $L1); RL2=$(refOf $L2); RN1=$(refOf $N1); RN2=$(refOf $N2)
WRONG="${RL2%?}$(( (${RL2: -1} + 1) % 10 ))"
echo "   references: Luka $RL1 (36,00) $RL2 (20,00), Nika $RN1 (36,00) $RN2 (20,00); a wrong digit: $WRONG"

echo "== 1. THE camt.053 STATEMENT: exact = paid with no click; the rest suggested / unmatched / outgoing; the balances add up"
ntry(){ # day cents CRDT|DBIT name iban ref text [status]
  local partyX=""; [ -n "$4" ] && if [ "$3" = "CRDT" ]; then partyX="<RltdPties><Dbtr><Nm>$4</Nm></Dbtr>${5:+<DbtrAcct><Id><IBAN>$5</IBAN></Id></DbtrAcct>}</RltdPties>"; else partyX="<RltdPties><Cdtr><Nm>$4</Nm></Cdtr></RltdPties>"; fi
  local refX=""; [ -n "$6" ] && refX="<Strd><CdtrRefInf><Tp><CdOrPrtry><Cd>SCOR</Cd></CdOrPrtry></Tp><Ref>$6</Ref></CdtrRefInf></Strd>"
  NREF=$((NREF+1))
  printf '<Ntry><Amt Ccy="EUR">%s</Amt><CdtDbtInd>%s</CdtDbtInd><Sts>%s</Sts><BookgDt><Dt>%s</Dt></BookgDt><AcctSvcrRef>E14%s%04d</AcctSvcrRef><NtryDtls><TxDtls>%s<RmtInf><Ustrd>%s</Ustrd>%s</RmtInf></TxDtls></NtryDtls></Ntry>\n' \
    "$2" "$3" "${8:-BOOK}" "$1" "$RUN" "$NREF" "$partyX" "$7" "$refX"; }
NREF=0
{
  echo '<?xml version="1.0" encoding="UTF-8"?>'
  echo '<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02"><BkToCstmrStmt><GrpHdr><MsgId>E14</MsgId></GrpHdr><Stmt><Id>E14-1</Id><ElctrncSeqNb>101</ElctrncSeqNb>'
  echo "<FrToDt><FrDtTm>${TODAY}T00:00:00</FrDtTm><ToDtTm>${TODAY}T23:59:59</ToDtTm></FrToDt><Acct><Id><IBAN>$CLUBIBAN</IBAN></Id><Ccy>EUR</Ccy></Acct>"
  echo "<Bal><Tp><CdOrPrtry><Cd>OPBD</Cd></CdOrPrtry></Tp><Amt Ccy=\"EUR\">100.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>$TODAY</Dt></Dt></Bal>"
  echo "<Bal><Tp><CdOrPrtry><Cd>CLBD</Cd></CdOrPrtry></Tp><Amt Ccy=\"EUR\">766.70</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>$TODAY</Dt></Dt></Bal>"
  ntry "$TODAY" 36.00 CRDT "MARTA HORVATIĆ" "$MAMAIBAN" "HR01 $RL1" "Trenarina Luka"          # 0 exact (structured)
  ntry "$TODAY" 20.00 CRDT "BABIĆ SANJA" "" "" "Clanarina HR01 $RN2 Nika"                    # 1 exact (typed)
  ntry "$TODAY" 20.00 CRDT "TOMO HORVATIĆ" "$TATAIBAN" "HR01 $WRONG" "Clanarina Luka"       # 2 wrong digit
  ntry "$TODAY" 50.00 CRDT "BABIĆ SANJA" "" "HR01 $RN1" "Trenarina Nika"                    # 3 overpaid (36,00 owed)
  ntry "$TODAY" 36.00 CRDT "MARTA HORVATIĆ" "$MAMAIBAN" "HR01 $RL1" "Trenarina Luka"          # 4 twice
  ntry "$TODAY" 10.00 CRDT "NETKO" "" "" "za Nika Babić oprema"                              # 5 a member's name
  ntry "$TODAY" 500.00 CRDT "GRAD VARAŽDIN" "" "" "Potpora 2026"                             # 6 a grant
  ntry "$TODAY" 5.30 DBIT "BANKA" "" "" "Naknada"                                             # 7 outgoing
  ntry "$TODAY" 99.00 CRDT "NEPROKNJIŽENO" "" "" "pending" PDNG                              # 8 pending: skipped
  echo '</Stmt></BkToCstmrStmt></Document>'
} > "$OUTDIR/izvadak-1.xml"
MAIL0=$(Q -N -e "SELECT COUNT(*) FROM MailLog WHERE Kind='payment_confirmation'"); MAILID0=$(Q -N -e "SELECT IFNULL(MAX(MailLogID), 0) FROM MailLog")
upload "/clubs/$C/statements" "$BLAG" "$OUTDIR/izvadak-1.xml"
expect "IMPORTED: 8 new lines, 2 matched with no click, 4 suggested, 1 unmatched, 1 outgoing; the pending one skipped; the balances add up" 201 \
  '.Known == 0 and .LinesNew == 8 and .Matched == 2 and .Suggested == 4 and .Unmatched == 1 and .Outgoing == 1 and .LinesSkipped == 1 and .BalanceOk == 1 and .MatchedCents == 5600'
S1=$(j .StatementID)
check "Luka's training and Nika's membership are PAID; the others untouched" "$(chargeState $L1) $(chargeState $N2) $(chargeState $L2) $(chargeState $N1)" "3600/paid 2000/paid 0/open 0/open"
check "the exact lines: matched by the exact reference, decided by nobody (no click)" "$(lineState $(lineOf $S1 0)) $(Q -N -e "SELECT IFNULL(DecidedByUserID, 'nobody') FROM BankTransactions WHERE TransactionID=$(lineOf $S1 0)")" "matched/exact nobody"
req GET "/statements/$S1" "$BLAG"
expect "the statement: why each was suggested (wrong digit, amount, paid already, a name), what accepting would pay; the grant unmatched" 200 \
  "[.lines[] | select(.Direction == \"in\") | .Why // \"-\"] == [\"-\",\"-\",\"wrongDigit\",\"amountDiffers\",\"chargePaid\",\"nameInText\",\"-\"] and (.lines[3].allocations | length) == 1 and .lines[3].SuggestCreditCents == 1400 and .statement.BalanceOk == 1 and (.statement | has(\"FileS3Key\") | not)"
req GET "/fees/mine/$LUKA" "$MAMA"
expect "THE MOTHER SEES IT PAID AT ONCE: the charge paid, a payment line on the card" 200 \
  "([.charges[] | select(.ChargeID == $L1) | .Status] == [\"paid\"]) and ([.ledger[] | select(.EntryKind == \"payment\")] | length) == 1 and (.payments | length) == 1"
req GET "/clubs/$C/statements" "$BLAG"
expect "Izvadci i uplate: the statement with its counts and the balance check" 200 ".statements[0].StatementID == $S1 and .statements[0].Matched == 2 and .statements[0].BalanceOk == 1 and .totals.Suggested == 4 and any(.fields.NotFeeTypes[]; . == \"grant\")"

echo "== 2. THE SAME FILE AGAIN adds nothing"
upload "/clubs/$C/statements" "$BLAG" "$OUTDIR/izvadak-1.xml"
expect "the same file: Known, nothing new" 201 ".Known == 1 and .StatementID == $S1 and .LinesNew == 0"
check "still eight lines, still two payments" "$(Q -N -e "SELECT CONCAT((SELECT COUNT(*) FROM BankTransactions WHERE ClubID=$C), '/', (SELECT COUNT(*) FROM Payments WHERE ClubID=$C))")" "8/2"

echo "== 3. ACCEPT the father's suggestion: paid; his IBAN is learned -> the CSV's line without a reference is suggested BY THE HINT"
req POST "/bank-lines/$(lineOf $S1 2)/accept" "$BLAG"
expect "accepted: matched, a payment for Luka" 201 ".Status == \"matched\" and .PaidMemberID == $LUKA"
check "Luka's membership paid" "$(chargeState $L2)" "2000/paid"
printf 'Izvod prometa (e2e)\nRačun:;%s\n\nDatum knjiženja;Platitelj;IBAN platitelja;Opis plaćanja;Model;Poziv na broj;Uplata;Isplata\n%s;TOMO HORVATIĆ;%s;uplata za opremu;;;15,00;\n%s;HEP;HR0000000000000000000;struja;;;;12,50\nUkupno;;;;;;15,00;12,50\n' \
  "$CLUBIBAN" "$(date +%d.%m.%Y.)" "$TATAIBAN" "$(date +%d.%m.%Y.)" > "$OUTDIR/izvadak-2.csv"
upload "/clubs/$C/statements" "$BLAG" "$OUTDIR/izvadak-2.csv" -F "BankAccountID=$ACC"
expect "THE CSV'S COLUMNS ARE ASKED ONCE: the header found under the bank's lines, the guess offered, nothing imported" 201 \
  '.NeedsMapping == 1 and .HeaderRow == 3 and .mapping.date == 0 and .mapping.credit == 6 and .mapping.debit == 7 and .mapping.partyIban == 2 and .remembered == 0'
MAPPING=$(j '.mapping | tojson')
upload "/clubs/$C/statements" "$BLAG" "$OUTDIR/izvadak-2.csv" -F "BankAccountID=$ACC" -F "Mapping=$MAPPING" -F "HeaderRow=3"
expect "with the mapping: imported, the father's line SUGGESTED, the bill outgoing" 201 '.Known == 0 and .LinesNew == 2 and .Suggested == 1 and .Outgoing == 1'
S2=$(j .StatementID)
check "the hint: the father's IBAN -> Luka" "$(lineState $(lineOf $S2 0)) $(Q -N -e "SELECT CONCAT(SuggestMemberID, '/', JSON_UNQUOTE(JSON_EXTRACT(Suggestion, '$.Why'))) FROM BankTransactions WHERE TransactionID=$(lineOf $S2 0)")" "suggested/hint $LUKA/hintIban"
check "the mapping is remembered for this bank's header" "$(Q -N -e "SELECT COUNT(*) FROM CsvMappings WHERE ClubID=$C")" "1"
sed 's/uplata za opremu/uplata za loptu/' "$OUTDIR/izvadak-2.csv" > "$OUTDIR/izvadak-3.csv"
upload "/clubs/$C/statements" "$BLAG" "$OUTDIR/izvadak-3.csv" -F "BankAccountID=$ACC"
expect "the next CSV of that bank needs no mapping (one new line; the bill is the same line: known)" 201 '.NeedsMapping == null and .LinesNew == 1 and .LinesKnown == 1'

echo "== 4. NOT A FEE, IGNORE, REOPEN"
GRANT=$(lineOf $S1 6)
req POST "/bank-lines/$GRANT/not-fee" "$BLAG" '{"Type":"lottery"}'; expectCode "an unknown income type is refused (42121)" 406 42121
req POST "/bank-lines/$GRANT/not-fee" "$BLAG" '{"Type":"grant","Note":"Grad, ugovor 12/2026"}'; expect "the grant is not a fee: the type kept for the treasury (task 22)" 201 '.Status == "not_fee" and .NotFeeType == "grant"'
req POST "/bank-lines/$GRANT/ignore" "$BLAG" '{"Reason":"x"}'; expectCode "ignore needs a reason (42124)" 406 42124
req POST "/bank-lines/$GRANT/ignore" "$BLAG" '{"Reason":"Vraćeno"}'; expectCode "a decided line takes no other decision (117636)" 406 117636
req POST "/bank-lines/$GRANT/reopen" "$BLAG"; expect "reopened: unmatched again" 201 '.Status == "unmatched"'
req POST "/bank-lines/$(lineOf $S1 7)/accept" "$BLAG"; expectCode "an outgoing line is not paired with a member (117636)" 406 117636

echo "== 5. UNDO A MATCH: the payment reversed, the charge open again, the line only suggested from now on"
P0=$(Q -N -e "SELECT PaymentID FROM BankTransactions WHERE TransactionID=$(lineOf $S1 0)")
req POST "/payments/$P0/undo" "$BLAG" '{"Reason":"ab"}'; expectCode "undo needs a reason (42124)" 406 42124
req POST "/payments/$P0/undo" "$BLAG" '{"Reason":"Pogrešno povezano"}'; expect "undone" 201 '.Status == "undone"'
check "Luka's training is open again; the line unmatched and never paid automatically again" "$(chargeState $L1) $(lineState $(lineOf $S1 0)) $(Q -N -e "SELECT AutoOff FROM BankTransactions WHERE TransactionID=$(lineOf $S1 0)")" "0/open unmatched/ 1"
req GET "/fees/mine/$LUKA" "$TATA"; expect "the father's card: open again, the payment struck out (undone)" 200 "([.charges[] | select(.ChargeID == $L1) | .Status] == [\"open\"]) and ([.payments[] | select(.Status == \"undone\")] | length) == 1"
req POST "/payments/$P0/undo" "$BLAG" '{"Reason":"Opet"}'; expectCode "undone twice is refused (117639)" 406 117639
req POST "/statements/$S1/rematch" "$BLAG"; expect "MATCHED AGAIN: the undone exact line only SUGGESTED; the second payment of that slip now pays the reopened charge" 201 '.Matched == 1'
check "the undone line: suggested (manual only); the twice-paid line: matched exactly" "$(lineState $(lineOf $S1 0)) $(Q -N -e "SELECT JSON_UNQUOTE(JSON_EXTRACT(Suggestion, '$.Why')) FROM BankTransactions WHERE TransactionID=$(lineOf $S1 0)") $(lineState $(lineOf $S1 4)) $(chargeState $L1)" "suggested/member manualOnly matched/exact 3600/paid"

echo "== 6. CASH: the confirmation numbered with no gaps, its PDF, mailed to both parents; a parent opens it, a stranger cannot"
N0=$(Q -N -e "SELECT IFNULL(MAX(LastNo), 0) FROM CashCounters WHERE ClubID=$C AND Year=$YEAR AND Kind='confirmation'")
req POST "/fees/members/$LUKA/charges" "$BLAG" "{\"FeePlanID\":$PL1,\"Period\":\"$PNEXT\"}"; L3=$(j .ChargeID); expect "next month's training for Luka, by hand" 201 '.ChargeID > 0'
req POST "/fees/members/$LUKA/cash" "$BLAG" "{\"AmountCents\":3600,\"Allocations\":[{\"ChargeID\":$L3,\"AmountCents\":3600}],\"PayerName\":\"Marta Horvatić\"}"
expect "cash 36,00 for Luka's training: confirmation $((N0+1))/$YEAR, mailed to two payers" 201 ".ConfirmationNo == $((N0+1)) and .ConfirmationYear == $YEAR and .AllocatedCents == 3600 and .Mailed == 2"
PC=$(j .PaymentID)
check "Luka's training paid in cash" "$(chargeState $L3)" "3600/paid"
check "the confirmation mails: two, with the PDF attached (its name logged)" "$(( $(Q -N -e "SELECT COUNT(*) FROM MailLog WHERE Kind='payment_confirmation'") - MAIL0 )) $(Q -N -e "SELECT COUNT(*) FROM MailLog WHERE Kind='payment_confirmation' AND MailLogID > $MAILID0 AND Attachment LIKE 'Potvrda-o-uplati-$((N0+1))-$YEAR.pdf'")" "2 2"
req POST "/fees/members/$NIKA/cash" "$BLAG" '{"AmountCents":500,"PayerName":"Sanja"}'
expect "the next cash payment: the next number, no gap (Nika has no payer: nobody to mail)" 201 ".ConfirmationNo == $((N0+2)) and .Mailed == 0"
file "/payments/$PC/confirmation" "$OUTDIR/potvrda.pdf" "$BLAG"
expect "THE CONFIRMATION'S PDF (the treasurer)" 200
check "a PDF, named by its number" "$(head -c 4 "$OUTDIR/potvrda.pdf") $(grep -i '^content-disposition' "$TMP/h.txt" | grep -c "Potvrda-o-uplati-$((N0+1))-$YEAR.pdf")" "%PDF 1"
file "/fees/mine/payments/$PC/confirmation" "$OUTDIR/potvrda-mama.pdf" "$MAMA"; expect "the mother opens it in the app" 200
file "/fees/mine/payments/$PC/confirmation" "$OUTDIR/x.pdf" "$STR"; expectCode "a stranger cannot (403 117642)" 403 117642
file "/payments/$(Q -N -e "SELECT PaymentID FROM BankTransactions WHERE TransactionID=$(lineOf $S1 2)")/confirmation" "$OUTDIR/x.pdf" "$BLAG"; expectCode "a bank payment has no cash confirmation (117653)" 406 117653
req POST "/fees/members/$LUKA/cash" "$BLAG" "{\"AmountCents\":100,\"PaidOn\":\"$((YEAR+1))-01-01\"}"; expectCode "a day in the future is refused (117640)" 406 117640
req GET "/clubs/$C/payments?Method=cash" "$PRES"; expect "the president sees the payments: two in cash" 200 '(.payments | length) == 2 and .totals.CashCents == 4100'

echo "== 7. WHO: the secretary and a coach see none of it; a stranger nothing"
req GET "/clubs/$C/statements" "$TAJ"; expectCode "the secretary: no statements (403 117002)" 403 117002
req POST "/fees/members/$LUKA/cash" "$TAJ" '{"AmountCents":100}'; expectCode "the secretary records no cash (403 117002)" 403 117002
req POST "/fees/members/$LUKA/cash" "$TRENER" '{"AmountCents":100}'; expectCode "a coach records no cash (question 13: 403 117002)" 403 117002
req GET "/statements/$S1" "$STR"; expectCode "a stranger: no such statement (403 117631)" 403 117631
req POST "/bank-lines/$(lineOf $S1 3)/accept" "$TRENER"; expectCode "a coach accepts nothing (403)" 403 1170

echo "== 8. REFUSED FILES: an external entity, a DTD, another account, not a statement"
printf '<?xml version="1.0"?>\n<!DOCTYPE Document [ <!ENTITY xxe SYSTEM "file:///etc/passwd"> ]>\n<Document><BkToCstmrStmt><Stmt><Acct><Id><IBAN>%s</IBAN></Id></Acct><Ntry><AddtlNtryInf>&xxe;</AddtlNtryInf></Ntry></Stmt></BkToCstmrStmt></Document>\n' "$CLUBIBAN" > "$OUTDIR/xxe.xml"
upload "/clubs/$C/statements" "$BLAG" "$OUTDIR/xxe.xml"; expectCode "AN EXTERNAL ENTITY: refused, nothing read (117644)" 406 117644
sed "s/$CLUBIBAN/HR1210010051863000160/" "$OUTDIR/izvadak-1.xml" > "$OUTDIR/drugi.xml"
upload "/clubs/$C/statements" "$BLAG" "$OUTDIR/drugi.xml"; expectCode "another account's statement (117633)" 406 117633
printf 'nije izvadak' > "$OUTDIR/nista.txt"
upload "/clubs/$C/statements" "$BLAG" "$OUTDIR/nista.txt" -F "BankAccountID=$ACC"; expect "a text with no columns: asked for the mapping, nothing imported" 201 '.NeedsMapping == 1 and .HeaderRow == -1'
check "no statement row for any refused file" "$(Q -N -e "SELECT COUNT(*) FROM BankStatements WHERE ClubID=$C")" "3"

echo "== 9. AUDITED, AND THE FILE KEPT"
check "audited: imports, accept, not a fee, undo, rematch, cash" "$(audits statements.import) $(audits statements.line-accept) $(audits statements.line-not-fee) $(audits statements.payment-undo) $(audits statements.rematch) $(audits statements.cash)" "7 2 1 2 1 3"
file "/statements/$S1/file" "$OUTDIR/kopija.xml" "$BLAG"; expect "the statement's file, as the bank gave it (a download)" 200
check "the same bytes" "$(shasum -a 256 < "$OUTDIR/kopija.xml" | cut -d' ' -f1)" "$(shasum -a 256 < "$OUTDIR/izvadak-1.xml" | cut -d' ' -f1)"
check "no request body in the API log (the payer's IBAN is never logged)" "$(grep -c "$MAMAIBAN" "$LOG")" "0"
check "no proc logged an error" "$(Q -N -e "SELECT COUNT(*) FROM Log4Procedures")" "0"

echo
echo "e2eTask14: ${PASSES} passed, ${FAILS} failed"
[ "$FAILS" -eq 0 ]
