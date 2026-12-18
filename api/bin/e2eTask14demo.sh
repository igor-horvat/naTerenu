#!/bin/bash
# ---------------------------------------------------------------------------
# TASK 14 ON THE DEMO DATA (tasks/14-*, "With the local API and the demo run of task 12"): the HAND-MADE SAMPLES
# (docs/samples/izvadak-primjer.xml and .csv, bin/makeStatementSample.js) imported into "NK Primjer" through the API, as
# its treasurer would: the camt.053 first -- THE SHARE OF LINES MATCHED WITHOUT A CLICK is printed --, the same file
# again (nothing changes), Ivana Marić's suggestion accepted (Dino), then the bank's CSV (its columns confirmed once):
# her line with no reference is SUGGESTED BY THE HINT; one match undone; a cash payment and its confirmation PDF.
#
#   bash bin/withLocalServers.sh -- bash bin/e2eTask14demo.sh
#
# * The CODE PROFILE ONLY. It WRITES TO THE DEMO CLUB, ONCE: the statements, the payments, an undone match and a cash
#   payment stay (that is the demo of task 14). A run on a database that already has the samples only says so.
# * It signs in as a throw-away account e2e14demo-<run>@example.com given the treasurer's role in NK Primjer for the run
#   (the role is ended at the end): the demo logins are stored nowhere.
# ---------------------------------------------------------------------------
source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}
if [ "${ON_SERVER}" = "1" ] || [ "${DEPLOY_ENV}" != "code" ]; then echo "ERROR: the code profile only." >&2; exit 1; fi
resolveDbCreds || exit 1
Q(){ MYSQL_PWD="${PASSWORD}" mysql --default-character-set=utf8mb4 -h "${HOSTNAME}" -u "${USER}" "${DATABASE}" "$@"; }
LOG="${HOMEDIR}logs/$(date +%Y%m)/$(date +%Y-%m-%d).log"
API=http://localhost:5190/api/v1
RUN=$(date +%s); PW='Proba2026x'; EMAIL="e2e14demo-$RUN@example.com"
FAILS=0; PASSES=0
ok(){ PASSES=$((PASSES+1)); echo "PASS  $1"; }
no(){ FAILS=$((FAILS+1)); echo "FAIL  $1  -- got: ${STATUS} ${BODY:0:400}"; }
req(){ local m=$1 p=$2 b=$3; local out
  if [ -n "$b" ]; then out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H 'Content-Type: application/json' -H "Authorization: Bearer $T" --data "$b")
  else out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H "Authorization: Bearer $T"); fi
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
upload(){ local f=$1; shift; local out; out=$(curl -s -w '\n%{http_code}' -X POST "$API/clubs/$C/statements" -H "Authorization: Bearer $T" -F "file=@$f" "$@")
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
expect(){ if [ "$STATUS" = "$2" ] && { [ -z "$3" ] || [ "$(echo "$BODY" | jq -r "$3" 2>/dev/null)" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
C=$(Q -N -e "SELECT ClubID FROM Clubs WHERE Slug='nk-primjer'")
[ -n "$C" ] || { echo "ERROR: no demo club (bin/seedDemo.sh)"; exit 1; }
XML=docs/samples/izvadak-primjer.xml; CSV=docs/samples/izvadak-primjer.csv
SHA=$(shasum -a 256 < "$XML" | cut -d' ' -f1)
if [ "$(Q -N -e "SELECT COUNT(*) FROM BankStatements WHERE ClubID=$C AND FileSha256='$SHA'")" != "0" ]; then
    echo "The demo club already has the sample statement:"
    Q -e "SELECT StatementID, Format, FileName, LinesNew, ImportedAt FROM BankStatements WHERE ClubID=$C ORDER BY StatementID"
    exit 0
fi

# a throw-away treasurer for the run
curl -s -X POST "$API/user/signup" -H 'Content-Type: application/json' --data "{\"Email\":\"$EMAIL\",\"Password\":\"$PW\",\"Name\":\"Demo\",\"Surname\":\"Blagajnik\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}" >/dev/null
UUID=$(grep "kind=verify_email links:" "$LOG" | tail -1 | grep -oE "/verifyemail/[0-9a-fA-F-]{36}" | tail -1 | sed 's#/verifyemail/##')
curl -s -X POST "$API/user/verifyemail" -H 'Content-Type: application/json' --data "{\"Uuid\":\"$UUID\"}" >/dev/null
U=$(Q -N -e "SELECT UserID FROM Users WHERE Email='$EMAIL'")
Q -e "INSERT INTO ClubRoles (ClubID, UserID, Role, FromDate) VALUES ($C, $U, 'treasurer', CURDATE())"
T=$(curl -s -X POST "$API/login" -H 'Content-Type: application/json' --data "{\"Email\":\"$EMAIL\",\"Password\":\"$PW\",\"DeviceId\":\"$(printf %s "e2e14demo-$RUN-0000000000000000000000" | cut -c1-36)\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}" | jq -r '.Token // empty')
[ -n "$T" ] && ok "a treasurer of NK Primjer for the run" || { no "sign in"; exit 1; }
cleanup(){ Q -e "UPDATE ClubRoles SET Active=0, ToDate=CURDATE() WHERE ClubID=$C AND UserID=$U"; }
trap cleanup EXIT
lineN(){ Q -N -e "SELECT TransactionID FROM BankTransactions WHERE StatementID=$1 ORDER BY BookingDate, TransactionID LIMIT 1 OFFSET $2"; }

echo "== the camt.053 sample (statement 45, 2.-6.11.2026.)"
upload "$XML"
expect "imported: 13 lines, the pending one skipped, the balances add up" 201 '.LinesNew == 13 and .LinesSkipped == 1 and .BalanceOk == 1'
S1=$(j .StatementID); IN=$((13 - $(j .Outgoing)))
echo "   matched with no click: $(j .Matched) of ${IN} incoming lines ($(( 100 * $(j .Matched) / IN ))%); suggested $(j .Suggested), unmatched $(j .Unmatched), outgoing $(j .Outgoing)"
check "the three exact lines are paid with no click (Luka's training, Nika's membership, Petar's training)" \
  "$(Q -N -e "SELECT GROUP_CONCAT(CONCAT(c.Reference, ':', c.Status) ORDER BY c.ChargeID) FROM Charges c WHERE c.ClubID=$C AND c.Reference IN ('5-202611-27','8-202611-49','12-202611-14') AND c.Live=1")" \
  "5-202611-27:paid,8-202611-49:paid,12-202611-14:paid"
req GET "/statements/$S1"
echo "$BODY" | jq -r '.lines[] | "   \(.BookingDate) \(.AmountCents/100 | tostring | .[0:8]) \(.Direction) \(.Status)\(if .MatchKind != "" then "/" + .MatchKind else "" end) \(.Why // "") \(.SuggestName // .PaidName // "") \(.SuggestSurname // .PaidSurname // "")"'
upload "$XML"; expect "THE SAME FILE AGAIN: nothing changes" 201 ".Known == 1 and .StatementID == $S1"
IVANA=$(Q -N -e "SELECT TransactionID FROM BankTransactions WHERE StatementID=$S1 AND PartyName='IVANA MARIĆ'")
req POST "/bank-lines/$IVANA/accept"; expect "Ivana Marić's suggestion accepted: paid for Dino Marić" 201 '.Status == "matched"'

echo "== the bank's CSV (9.-12.11.2026.): its columns confirmed once"
upload "$CSV" -F "BankAccountID=$(Q -N -e "SELECT BankAccountID FROM ClubBankAccounts WHERE ClubID=$C AND IsDefault=1")"
expect "the columns guessed (asked once)" 201 '.NeedsMapping == 1 and .HeaderRow == 4'
upload "$CSV" -F "BankAccountID=$(Q -N -e "SELECT BankAccountID FROM ClubBankAccounts WHERE ClubID=$C AND IsDefault=1")" -F "Mapping=$(j '.mapping | tojson')" -F "HeaderRow=4"
expect "imported" 201 '.LinesNew == 8'
S2=$(j .StatementID); IN2=$((8 - $(j .Outgoing)))
echo "   matched with no click: $(j .Matched) of ${IN2} incoming lines; suggested $(j .Suggested), unmatched $(j .Unmatched)"
check "IVANA MARIĆ'S LINE WITHOUT A REFERENCE IS SUGGESTED BY THE HINT (Dino)" \
  "$(Q -N -e "SELECT CONCAT(t.Status, '/', JSON_UNQUOTE(JSON_EXTRACT(t.Suggestion, '$.Why')), '/', m.Name) FROM BankTransactions t JOIN ClubMembers m ON m.MemberID=t.SuggestMemberID WHERE t.StatementID=$S2 AND t.PartyName='IVANA MARIĆ'")" "suggested/hintIban/Dino"

echo "== undo a match; cash and its confirmation"
P=$(Q -N -e "SELECT PaymentID FROM BankTransactions WHERE StatementID=$S1 AND RefFound='12-202611-14'")
req POST "/payments/$P/undo" '{"Reason":"Demo: poništeno uparivanje (provjera)"}'; expect "Petar's exact match undone" 201 '.Status == "undone"'
check "his charge is open again" "$(Q -N -e "SELECT Status FROM Charges WHERE ClubID=$C AND Reference='12-202611-14' AND Live=1")" "open"
M=$(Q -N -e "SELECT MemberID FROM ClubMembers WHERE ClubID=$C AND MemberNo=12")
req POST "/fees/members/$M/cash" '{"AmountCents":1500,"PayerName":"Marija Jurić","Note":"Demo"}'
expect "cash 15,00 for Petar: the next confirmation number" 201 '.ConfirmationNo >= 2'
PC=$(j .PaymentID); NO="$(j .ConfirmationNo)/$(j .ConfirmationYear)"
curl -s -o /tmp/nt14-demo-potvrda.pdf -w '%{http_code}' "$API/payments/$PC/confirmation" -H "Authorization: Bearer $T" > /tmp/nt14-demo.status
check "its confirmation PDF opens (/tmp/nt14-demo-potvrda.pdf)" "$(cat /tmp/nt14-demo.status) $(head -c 4 /tmp/nt14-demo-potvrda.pdf)" "200 %PDF"
echo "   confirmation $NO"
echo
echo "e2eTask14demo: ${PASSES} passed, ${FAILS} failed"
[ "$FAILS" -eq 0 ]
