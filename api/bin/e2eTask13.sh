#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 13 (docs/PLAN.md §4.4, §5.5; tasks/13-*): HUB-3A SLIPS, through the API. A club IN
# SETUP issues a run: NO SLIP IS MADE, NOTHING IS SENT; the board sees a SAMPLE instead -- and without a default account
# the sample says what is missing (117624). The president adds the account; the club goes active; "Pošaljite neposlane"
# queues the slips and the worker MAILS ONE MAIL PER PAYER AND CHILD WITH THE PDF ATTACHED AND THE LINK /u/<token>: the
# mail log keeps the PDF's name and strips the token; an alert slip_new for each payer. "Plati" for the mother: the
# amount, the due day, the copy values, the barcode; the PDF's barcode DECODED BY APPLE'S VISION FROM THE RASTERISED PAGE
# (bin/decodeSlipPdf.swift) equals every field; a helper who is not the payer gets nothing, a stranger nothing. The link
# with no account: the same slip; its PDF decoded too; unknown = 404. Then THE TOKEN'S LIFE: cancelled -> "cancelled";
# issued again -> the old link "replaced", a new mail and link; a changed amount -> replaced again; written off; paid.
# A run issued in the active club mails at once, two charges of one child in ONE mail with a two-page PDF. No default
# account -> no slip, the reason says so. The treasurer's batch PDF for printing (decoded page by page) and the audit;
# the secretary gets no batch. The export lists the slips sent to a payer.
#
#   bash bin/withLocalServers.sh -- bash bin/e2eTask13.sh     # starts the API from dist/ and stops it after
#   bash bin/e2eTask13.sh                                      # the API already running locally on 5190
#
# * The CODE PROFILE ONLY, with MAIL_SEND=0 (mail is only logged; the links are read from the API's log).
# * It WRITES to the local database: accounts e2e13-<run>-*@example.com (one made our admin by SQL) and the club
#   "E13 <run>". Use a scratch or demo database.
# * macOS only for the decoding (swift: PDFKit + Vision). The PDFs of the last run are kept in /tmp/nt13-e2e/.
# * Prints PASS / FAIL per check and exits 1 if any failed.
# ---------------------------------------------------------------------------
source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}
if [ "${ON_SERVER}" = "1" ] || [ "${DEPLOY_ENV}" != "code" ]; then
    echo "ERROR: the end-to-end run is for the local (code) profile only." >&2
    exit 1
fi
resolveDbCreds || exit 1
for t in curl jq node swift; do command -v $t >/dev/null 2>&1 || { echo "ERROR: $t not found" >&2; exit 1; }; done
[ -f dist/modules/core/slips/hub3.js ] || { echo "ERROR: no dist/ -- npm run build first" >&2; exit 1; }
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
# a file: STATUS, the file in $2, BODY = its first bytes (or the JSON error)
file(){ local p=$1 out=$2 t=$3; STATUS=$(curl -s -o "$out" -D "$TMP/h.txt" -w '%{http_code}' "$API$p" ${t:+-H "Authorization: Bearer $t"}); BODY=$(head -c 300 "$out" | tr -d '\0'); }
expect(){ if [ "$STATUS" = "$2" ] && { [ -z "$3" ] || [ "$(echo "$BODY" | jq -r "$3" 2>/dev/null)" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
expectCode(){ if [ "$STATUS" = "$2" ] && echo "$BODY" | grep -q "$3"; then ok "$1"; else no "$1 (want $2 $3)"; fi; }
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
devOf(){ printf '%s' "e2e13-$RUN-$1-0000000000000000000000000000" | cut -c1-36; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"$(devOf $3)\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"${4:-Test}\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
account(){ signup "$(E $1)" "$PW" "$2" "${3:-E2E}"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1"; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
uidOf(){ Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
cut25(){ node -e 'const h=require("./dist/modules/core/slips/hub3.js");console.log(h.hub3Text(process.argv[1],Number(process.argv[2])))' "$1" "${2:-25}"; }
# A slip's link token: the API's log (code profile) prints the links of every slip mail; the one whose SHA-256 is the
# slip's TokenHash is its own -- which also shows that the table holds the hash and nothing else.
tokensOf(){ local h; h=$(Q -N -e "SELECT TokenHash FROM Slips WHERE SlipID=$1"); [ -z "$h" ] || [ "$h" = "NULL" ] && return
  grep "kind=slip links:" "$LOG" | tail -400 | grep -oE "/u/[0-9a-fA-F-]{36}" | sed 's#/u/##' | sort -u | while read -r t; do
    [ "$(printf %s "$t" | shasum -a 256 | cut -d' ' -f1)" = "$h" ] && echo "$t"; done; }
# How many links the mail that carried this token had.
linksInMailOf(){ grep "kind=slip links:" "$LOG" | grep "$1" | tail -1 | grep -oE "/u/[0-9a-fA-F-]{36}" | wc -l | tr -d ' '; }
slipOf(){ Q -N -e "SELECT SlipID FROM Slips WHERE ChargeID=$1 AND PayerUserID=$2 AND ReplacedAt IS NULL ORDER BY SlipID DESC LIMIT 1"; }
waitMail(){ # SlipID: wait until its mail went (or failed)
  for _ in $(seq 1 60); do local s; s=$(Q -N -e "SELECT MailState FROM Slips WHERE SlipID=$1"); [ "$s" = "sent" ] || [ "$s" = "failed" ] || [ "$s" = "noEmail" ] && return 0; sleep 0.5; done; return 1; }
decode(){ swift bin/decodeSlipPdf.swift "$1" "${2:-300}" 2>/dev/null; }
PW='Proba2026x'
E(){ echo "e2e13-$RUN-$1@example.com"; }
OUTDIR=/tmp/nt13-e2e; mkdir -p "$OUTDIR"; rm -f "$OUTDIR"/*.pdf "$OUTDIR"/*.png
YEAR=$(date +%Y); P=$(date +%Y%m)
PNEXT=$(node -e 'const d=new Date();d.setDate(1);d.setMonth(d.getMonth()+1);console.log(String(d.getFullYear())+String(d.getMonth()+1).padStart(2,"0"))')
PNEXT2=$(node -e 'const d=new Date();d.setDate(1);d.setMonth(d.getMonth()+2);console.log(String(d.getFullYear())+String(d.getMonth()+1).padStart(2,"0"))')
SLASH="${P:4:2}/${P:0:4}"
IBAN="HR1210010051863000160"
HOLDER="Nogometni klub E13 $RUN Varaždin"

echo "== run $RUN  (period $P)"
Q -e "DELETE FROM Log4Procedures" 2>/dev/null

echo "== 0. accounts, a club IN SETUP, a group, Luka (two guardians and a grandmother who helps) and Nika (nobody claimed her)"
req GET /check ""; expect "GET /check" 200
account adm Admin; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra; PRES=$TOKEN; account taj Tanja; TAJ=$TOKEN; account blag Blanka; BLAG=$TOKEN
account mama Marta Horvatić; MAMA=$TOKEN; account tata Tomo Horvatić; TATA=$TOKEN; account baka Bara Horvatić; BAKA=$TOKEN; account stranac Stipe; STR=$TOKEN
[ -n "$ADM" ] && [ -n "$PRES" ] && [ -n "$BLAG" ] && [ -n "$MAMA" ] && [ -n "$TATA" ] && [ -n "$BAKA" ] && [ -n "$STR" ] && ok "eight verified accounts" || no "accounts"
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E13 $RUN\",\"ShortName\":\"E13 $RUN\",\"Address\":\"Športska 13\",\"PostalCode\":\"42000\",\"City\":\"Varaždin\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"
C=$(j .ClubID); [ -n "$C" ] && [ "$C" != null ] && ok "our admin makes the club (setup)" || no "club"
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"; expect "the secretary" 201
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"; expect "the treasurer" 201
req POST "/clubs/$C/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$C/seasons" "$TAJ" "{\"Name\":\"$YEAR\",\"StartDate\":\"$YEAR-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"; SEASON=$(j .SeasonID)
[ -z "$SEASON" ] || [ "$SEASON" = null ] && SEASON=$(Q -N -e "SELECT SeasonID FROM Seasons WHERE ClubID=$C")
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; G11=$(j .GroupID); expect "a season and a group" 201 '.GroupID > 0'
req POST "/clubs/$C/members" "$TAJ" "{\"Name\":\"Luka\",\"Surname\":\"Horvatić\",\"BirthDate\":\"$((YEAR-10))-05-05\",\"JoinedDate\":\"$YEAR-01-10\",\"Address\":\"Ilica 13\",\"PostalCode\":\"10000\",\"City\":\"Zagreb\",\"GroupIDs\":[$G11],\"Contacts\":[{\"Name\":\"Marta Horvatić\",\"Relation\":\"mother\",\"Email\":\"$(E mama)\",\"IsPayer\":1}]}"; LUKA=$(j .MemberID)
req POST "/clubs/$C/members" "$TAJ" "{\"Name\":\"Nika\",\"Surname\":\"Babić\",\"BirthDate\":\"$((YEAR-10))-03-03\",\"JoinedDate\":\"$YEAR-01-10\",\"GroupIDs\":[$G11]}"; NIKA=$(j .MemberID)
[ "$LUKA" -gt 0 ] 2>/dev/null && [ "$NIKA" -gt 0 ] 2>/dev/null && ok "two members in U11" || no "members"
req POST /persons/children "$MAMA" "{\"Name\":\"Luka\",\"Surname\":\"Horvatić\",\"BirthDate\":\"$((YEAR-10))-05-05\",\"Relation\":\"mother\"}"; PERSON=$(j .PersonID)
Q -e "UPDATE ClubMembers SET PersonID=$PERSON WHERE MemberID=$LUKA;
      INSERT INTO Guardians (ChildPersonID, AdultUserID, Relation, Level) VALUES ($PERSON, $(uidOf tata), 'father', 'full'), ($PERSON, $(uidOf baka), 'grandmother', 'helper');"
GBAKA=$(Q -N -e "SELECT GuardianID FROM Guardians WHERE ChildPersonID=$PERSON AND AdultUserID=$(uidOf baka)")
[ -n "$PERSON" ] && [ -n "$GBAKA" ] && ok "Luka is claimed: the mother and the father are guardians, the grandmother helps" || no "the claim"
MAMAID=$(uidOf mama); TATAID=$(uidOf tata); BAKAID=$(uidOf baka)

echo "== 1. IN SETUP: a run is issued, NO SLIP IS MADE, NOTHING IS SENT; the board sees the sample, which says what is missing"
req POST "/clubs/$C/fees/plans" "$BLAG" "{\"SeasonID\":$SEASON,\"Name\":\"Trenarina U11\",\"IncomeType\":\"training\",\"AmountCents\":3600,\"Rhythm\":\"monthly\",\"Months\":[],\"DueDay\":15,\"GroupIDs\":[$G11]}"; PL1=$(j .FeePlanID)
req POST "/clubs/$C/fees/plans" "$BLAG" "{\"SeasonID\":$SEASON,\"Name\":\"Godišnja članarina\",\"IncomeType\":\"membership\",\"AmountCents\":2000,\"Rhythm\":\"season\",\"Months\":[$((10#${PNEXT:4:2}))],\"DueDay\":20,\"GroupIDs\":[$G11]}"; PL2=$(j .FeePlanID)
[ -n "$PL1" ] && [ -n "$PL2" ] && ok "two plans: monthly training 36,00 and a season's membership 20,00 (from next month)" || no "plans"
MAIL0=$(Q -N -e "SELECT COUNT(*) FROM MailLog WHERE Kind='slip'"); NOTIF0=$(Q -N -e "SELECT COUNT(*) FROM Notifications WHERE Type='slip_new'")
req POST "/clubs/$C/fees/runs" "$BLAG" "{\"Period\":\"$P\"}"; RUNID=$(j .RunID)
req POST "/fees/runs/$RUNID/issue" "$BLAG"; expect "THE RUN IS ISSUED IN SETUP: two charges, NO SLIP, the reason is 'setup'" 201 '.Issued == 2 and .Slips == 0 and .SlipsHeld == "setup"'
check "no slip row, no mail, no alert" "$(Q -N -e "SELECT CONCAT((SELECT COUNT(*) FROM Slips WHERE ClubID=$C), '/', (SELECT COUNT(*) FROM MailLog WHERE Kind='slip') - $MAIL0, '/', (SELECT COUNT(*) FROM Notifications WHERE Type='slip_new') - $NOTIF0)")" "0/0/0"
CH1=$(Q -N -e "SELECT ChargeID FROM Charges WHERE MemberID=$LUKA AND Period='$P' AND PlanNo=1 AND Live=1"); REF1=$(Q -N -e "SELECT Reference FROM Charges WHERE ChargeID=$CH1")
req GET "/fees/mine/charges/$CH1/slip" "$MAMA"; expectCode "a parent sees nothing of a club in setup (117501)" 403 117501
req GET "/clubs/$C/fees/slips/sample" "$PRES"; expect "THE SAMPLE (president): no default account yet -- it says so (HasAccount 0), no barcode" 200 '.sample.HasAccount == 0 and .sample.CanSend == 0 and .slip.State == "noAccount" and .barcode == null and (.mail.Html | test("Otvorite uplatnicu"))'
file "/clubs/$C/fees/slips/sample/pdf" "$OUTDIR/primjer-bez-racuna.pdf" "$BLAG"; expectCode "the sample PDF needs the account (117624)" 406 117624
req GET "/clubs/$C/fees/slips" "$BLAG"; expect "Uplatnice: the club cannot send (setup), no account, two charges not sent" 200 '.summary.CanSend == 0 and .summary.SendCode == 117009 and .summary.HasAccount == 0 and .summary.Unsent == 2 and (.slips | length) == 0'
req POST "/clubs/$C/fees/slips/send" "$BLAG"; expectCode "'Pošaljite neposlane' in setup is refused (117009)" 406 117009
req GET "/clubs/$C/fees/slips" "$TAJ"; expectCode "the secretary has no Uplatnice (403, 117002)" 403 117002

echo "== 2. THE ACCOUNT (the president, step-up); the sample now has the barcode"
req POST /user/reauth "$PRES" "{\"Password\":\"$PW\"}"; PROOF=$(j .ReauthProof)
req POST "/clubs/$C/bank-accounts" "$PRES" "{\"Iban\":\"$IBAN\",\"BankName\":\"PBZ\",\"HolderName\":\"$HOLDER\",\"IsDefault\":1}"; PROOF=""
expect "the president adds the club's account, its holder's name exactly as the bank has it" 201
req GET "/clubs/$C/fees/slips/sample" "$TAJ"; expect "the secretary sees the sample too: the club's IBAN, a made-up member (Luka H.), member number 0" 200 ".sample.HasAccount == 1 and .slip.State == \"open\" and .slip.Sample == 1 and .slip.MemberNo == 0 and .copy.Iban == \"$IBAN\" and (.copy.Reference | startswith(\"0-$P-1\")) and .barcode.Cols > 100"
file "/clubs/$C/fees/slips/sample/pdf" "$OUTDIR/primjer.pdf" "$PRES"; expect "the sample PDF" 200
DEC=$(decode "$OUTDIR/primjer.pdf"); F=$(echo "$DEC" | head -1)
check "the sample's barcode, decoded by Vision from the rendered page: the club's recipient (25), IBAN, HR01 0-..., OTHR" \
  "$(echo "$F" | jq -r '[.fields[6], .fields[9], .fields[10], (.fields[11] | startswith("0-")), .fields[12]] | join("|")')" "$(cut25 "$HOLDER")|$IBAN|HR01|true|OTHR"

echo "== 3. ACTIVE: 'Pošaljite neposlane' -> one mail per payer and child, the PDF attached, the link; the alert"
Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$C"
req GET "/clubs/$C/fees/slips" "$BLAG"; expect "active with an account: two charges not sent" 200 '.summary.CanSend == 1 and .summary.HasAccount == 1 and .summary.Unsent == 2'
req POST "/clubs/$C/fees/slips/send" "$BLAG"; expect "'POŠALJITE NEPOSLANE': two slips for Luka's charge (mother and father); Nika has no payer" 201 '.Made == 2 and .Requeued == 0'
S_MAMA=$(slipOf $CH1 $MAMAID); S_TATA=$(slipOf $CH1 $TATAID)
waitMail "$S_MAMA" && waitMail "$S_TATA"
check "THE WORKER SENT BOTH: sent, a token's hash stored, the mail's request id" "$(Q -N -e "SELECT CONCAT(MailState, '|', LENGTH(TokenHash), '|', LENGTH(MailRequestID)) FROM Slips WHERE SlipID IN ($S_MAMA, $S_TATA) ORDER BY SlipID" | sort -u)" "sent|64|36"
check "nothing for the grandmother (a helper, not named the payer), nothing for Nika" "$(Q -N -e "SELECT COUNT(*) FROM Slips WHERE ClubID=$C AND (PayerUserID=$BAKAID OR MemberID=$NIKA)")" "0"
ML=$(Q -N -e "SELECT CONCAT(m.Subject, '|', m.Attachment, '|', m.Sent) FROM MailLog m INNER JOIN Slips s ON s.MailRequestID = m.RequestID WHERE s.SlipID=$S_MAMA")
check "THE MAIL IN THE LOG: the subject names the club, the child and the period; THE PDF ATTACHED; logged as not sent (code profile)" "$ML" "Uplatnica: E13 $RUN · Luka H. · $SLASH|Uplatnica-Luka-H-${P:4:2}-${P:0:4}.pdf|2"
MB=$(Q -N -e "SELECT m.BodyText FROM MailLog m INNER JOIN Slips s ON s.MailRequestID = m.RequestID WHERE s.SlipID=$S_MAMA")
echo "$MB" | grep -q '/u/\[link removed from the log\]' && ok "the mail log keeps the link with its TOKEN STRIPPED" || { BODY="$MB"; no "the link in the mail log"; }
T_MAMA=$(tokensOf "$S_MAMA"); T_TATA=$(tokensOf "$S_TATA")
[ -n "$T_MAMA" ] && [ -n "$T_TATA" ] && [ "$T_MAMA" != "$T_TATA" ] && ok "THE LINKS (/u/<token>) are in the API's log (code profile only), one per payer" || no "the links ($T_MAMA / $T_TATA)"
echo "$MB" | grep -q "$T_MAMA" && no "the token must not be in the mail log" || ok "and the token is nowhere in the mail log's body"
check "the token's hash is what the table holds (only the hash)" "$(Q -N -e "SELECT TokenHash = SHA2('$T_MAMA', 256) FROM Slips WHERE SlipID=$S_MAMA")" "1"
check "no token in the table at all (a dump holds no working link)" "$(Q -N -e "SELECT COUNT(*) FROM Slips WHERE TokenHash LIKE '%$T_MAMA%'")" "0"
check "AN ALERT slip_new for each payer: 'E13 $RUN: Luka H., 36,00 €'" "$(Q -N -e "SELECT CONCAT(COUNT(*), '|', MIN(Message), '|', MIN(RefID)) FROM Notifications WHERE Type='slip_new' AND UserID IN ($MAMAID, $TATAID) AND RefID=$LUKA")" "2|E13 $RUN: Luka H., 36,00 €|$LUKA"
grep "kind=slip" "$LOG" | grep -q "@example.com" && no "the API log must not name the recipient" || ok "the API's log does not name a slip mail's recipient"
req POST "/clubs/$C/fees/slips/send" "$BLAG"; expect "again: nothing new to send" 201 '.Made == 0 and .Requeued == 0'
req GET "/clubs/$C/fees/slips" "$BLAG"; expect "Uplatnice: two sent, nothing waiting, the payer's name (not an address or an e-mail)" 200 ".summary.Sent == 2 and .summary.Unsent == 1 and ([.slips[] | select(.ChargeID == $CH1)] | length) == 2 and ([.slips[].PayerName] | sort) == [\"Marta Horvatić\",\"Tomo Horvatić\"] and ([.slips[] | keys[]] | map(select(test(\"Email|Address|Street\"))) | length) == 0"
check "'Pošaljite neposlane' is in the audit" "$(Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Action='fees.slips-send' AND TargetID=$C AND Result=1")" "2"

echo "== 4. 'PLATI' (the app): the mother's slip; the PDF's barcode decoded from the rendered page equals every field"
req GET "/fees/mine/charges/$CH1/slip" "$MAMA"
expect "the slip: open, 36,00, due on the 15th, the payer is the mother, the copy values, the barcode" 200 "
  .slip.State == \"open\" and .slip.OpenCents == 3600 and .slip.DueDate == \"${P:0:4}-${P:4:2}-15\" and .slip.PayerName == \"Marta Horvatić\" and .slip.Member == \"Luka H.\"
  and .copy.Iban == \"$IBAN\" and .copy.ModelReference == \"HR01 $REF1\" and .copy.Amount == \"36,00\" and .copy.Description == \"Trenarina U11 $SLASH Luka H.\"
  and .barcode.Cols > 100 and .barcode.Rows > 3 and (.barcode.Path | startswith(\"M\"))"
PAYLOAD=$(j .barcode.Payload)
file "/fees/mine/charges/$CH1/slip/pdf?Lang=hr" "$OUTDIR/plati-mama.pdf" "$MAMA"; expect "the PDF" 200
grep -qi 'filename="Uplatnica-Luka-H' "$TMP/h.txt" && ok "a download named Uplatnica-Luka-H-..." || no "the file's name"
DEC=$(decode "$OUTDIR/plati-mama.pdf"); F=$(echo "$DEC" | head -1)
EXPECT=$(jq -nc --arg a "$(printf '%015d' 3600)" --arg h "$(cut25 "$HOLDER")" --arg r "$REF1" --arg d "Trenarina U11 $SLASH Luka H." --arg i "$IBAN" \
  '["HRVHUB30","EUR",$a,"Marta Horvatić","Ilica 13","10000 Zagreb",$h,"Športska 13","42000 Varaždin",$i,"HR01",$r,"OTHR",$d]')
check "VISION DECODES THE PDF: all 14 HUB3 fields (header, EUR, amount, payer + address, recipient as at the bank + address, IBAN, HR01, reference, OTHR, description)" "$(echo "$F" | jq -c .fields)" "$EXPECT"
check "and the barcode's text is the one the API says it drew" "$(echo "$F" | jq -r .payload)" "$PAYLOAD"
for k in 3 6 13; do LEN=$(echo "$F" | jq -r ".fields[$k] | length"); [ "$LEN" -le 30 ] || no "field $k too long ($LEN)"; done
file "/fees/mine/charges/$CH1/slip/pdf?Lang=en" "$OUTDIR/plati-mama-en.pdf" "$MAMA"; expect "the PDF in English (the letter; the HUB-3A form stays Croatian)" 200
file "/fees/mine/charges/$CH1/slip/png" "$OUTDIR/plati-mama.png" "$MAMA"; expect "the barcode as a PNG (Share)" 200
check "a real PNG" "$(head -c 8 "$OUTDIR/plati-mama.png" | xxd -p)" "89504e470d0a1a0a"
req GET "/fees/mine/charges/$CH1/slip" "$BAKA"; expectCode "THE GRANDMOTHER (a helper, not the payer) gets no slip (403, 117302)" 403 117302
req GET "/fees/mine/charges/$CH1/slip" "$STR"; expectCode "a stranger gets nothing (403, 117501)" 403 117501
req GET "/fees/mine/charges/$CH1/slip" "$BLAG"; expectCode "nor the treasurer through the parents' route (403, 117501)" 403 117501
req PUT "/members/mine/$LUKA/payer" "$MAMA" "{\"GuardianID\":$GBAKA}"; expect "the mother names the grandmother the payer" 200
req GET "/fees/mine/charges/$CH1/slip" "$BAKA"; expect "now the grandmother has 'Plati' -- with HER name and NO ADDRESS (she never sees the child's)" 200 '.slip.State == "open" and .slip.PayerName == "Bara Horvatić"'
file "/fees/mine/charges/$CH1/slip/pdf" "$OUTDIR/plati-baka.pdf" "$BAKA"; F=$(decode "$OUTDIR/plati-baka.pdf" | head -1)
check "her slip's barcode: her name, an empty address" "$(echo "$F" | jq -r '[.fields[3], .fields[4], .fields[5]] | join("|")')" "Bara Horvatić||"
req PUT "/members/mine/$LUKA/payer" "$MAMA" '{"GuardianID":0}'; expect "back to every guardian" 200

echo "== 5. THE LINK, WITH NO ACCOUNT (/u/<token>): the same slip; its PDF decoded; an unknown token is a 404"
req GET "/public/slips/$T_MAMA" ""; expect "the link: open, the club, 'Luka H.', 36,00, the copy values, the barcode -- no member number, no surname" 200 "
  .slip.State == \"open\" and .slip.ClubName == \"E13 $RUN\" and .slip.Member == \"Luka H.\" and .slip.OpenCents == 3600 and .copy.ModelReference == \"HR01 $REF1\"
  and .barcode.Cols > 100 and (.slip | has(\"MemberNo\") | not) and (.slip | has(\"MemberSurname\") | not) and (.barcode | has(\"Payload\") | not) and .Lang == \"hr\""
grep -qi 'x-robots-tag: noindex' <(curl -s -D - -o /dev/null "$API/public/slips/$T_MAMA") && ok "noindex on the link's answer" || no "noindex"
check "the first read is stamped (the treasurer sees 'otvoreno')" "$(Q -N -e "SELECT LinkOpenedAt IS NOT NULL FROM Slips WHERE SlipID=$S_MAMA")" "1"
file "/public/slips/$T_MAMA/pdf" "$OUTDIR/link-mama.pdf" ""; expect "the link's PDF, with no account" 200
F=$(decode "$OUTDIR/link-mama.pdf" | head -1)
check "Vision decodes the link's PDF: the same 14 fields" "$(echo "$F" | jq -c .fields)" "$EXPECT"
file "/public/slips/$T_MAMA/png" "$OUTDIR/link-mama.png" ""; expect "and its PNG" 200
req GET "/public/slips/11111111-2222-4333-8444-555555555555" ""; expectCode "an unknown token: 404 (117625)" 404 117625
req GET "/public/slips/nije-token" ""; expectCode "not a token at all: the same 404" 404 117625
grep -q "public/slips/$T_MAMA" "$LOG" && no "the token must be masked in the access log" || ok "the access log masks the link's token (public/slips/***)"

echo "== 6. THE TOKEN'S LIFE: cancelled -> 'cancelled'; issued again -> the old link 'replaced' and a new one; a changed amount; written off; paid"
req POST "/fees/charges/$CH1/cancel" "$BLAG" '{"Reason":"Pogrešan iznos"}'; expect "the treasurer cancels Luka's charge" 201
req GET "/public/slips/$T_MAMA" ""; expect "THE LINK SAYS 'cancelled' -- and nothing about the member" 200 '.slip.State == "cancelled" and (.slip | keys) == ["ClubName","State"] and .copy == null and .barcode == null'
req GET "/public/slips/$T_MAMA/pdf" ""; expectCode "its PDF is gone (117626)" 406 117626
req GET "/fees/mine/charges/$CH1/slip" "$MAMA"; expect "'Plati' on the cancelled charge: its state, nothing to pay" 200 '.slip.State == "cancelled" and .barcode == null'
req POST "/fees/members/$LUKA/charges" "$BLAG" "{\"FeePlanID\":$PL1,\"Period\":\"$P\",\"AmountCents\":3000}"; expect "ISSUED AGAIN by hand (30,00): two new slips at once" 201 '.Slips == 2 and .SlipsHeld == ""'
CH1B=$(j .ChargeID)
req GET "/public/slips/$T_MAMA" ""; expect "THE OLD LINK SAYS 'replaced' (Zamijenjeno)" 200 '.slip.State == "replaced"'
check "the old slips point at the new ones" "$(Q -N -e "SELECT COUNT(*) FROM Slips o INNER JOIN Slips n ON n.SlipID = o.ReplacedBySlipID WHERE o.ChargeID=$CH1 AND n.ChargeID=$CH1B AND o.ReplacedAt IS NOT NULL")" "2"
S2=$(slipOf $CH1B $MAMAID); waitMail "$S2"; T2=$(tokensOf "$S2")
[ -n "$T2" ] && [ "$T2" != "$T_MAMA" ] && ok "a new mail with a new link" || no "the new link"
req GET "/public/slips/$T2" ""; expect "the new link: open, 30,00, the same reference" 200 ".slip.State == \"open\" and .slip.OpenCents == 3000 and .copy.ModelReference == \"HR01 $REF1\""
req PUT "/fees/charges/$CH1B" "$BLAG" '{"AmountCents":3200}'; expect "the treasurer changes the amount to 32,00" 200
req GET "/public/slips/$T2" ""; expect "A CHANGED AMOUNT REPLACES THE SLIP: the mailed link says 'replaced'" 200 '.slip.State == "replaced"'
S3=$(slipOf $CH1B $MAMAID); waitMail "$S3"; T3=$(tokensOf "$S3")
req GET "/public/slips/$T3" ""; expect "and the new mail's link asks for 32,00" 200 '.slip.State == "open" and .slip.OpenCents == 3200 and .copy.Amount == "32,00"'
req PUT "/fees/charges/$CH1B" "$BLAG" "{\"DueDate\":\"${P:0:4}-${P:4:2}-25\"}"; expect "a new due date only" 200
req GET "/public/slips/$T3" ""; expect "the same link shows it at once; nothing is sent again" 200 ".slip.State == \"open\" and .slip.DueDate == \"${P:0:4}-${P:4:2}-25\""
check "no new slip for a due date" "$(Q -N -e "SELECT COUNT(*) FROM Slips WHERE ChargeID=$CH1B")" "4"
Q -e "UPDATE Charges SET PaidCents=1200, Status='partly' WHERE ChargeID=$CH1B"
req GET "/public/slips/$T3" ""; expect "partly paid (task 14 will do this; set by SQL here): the slip asks for the rest, 20,00" 200 '.slip.State == "open" and .slip.OpenCents == 2000 and .copy.Amount == "20,00"'
Q -e "UPDATE Charges SET PaidCents=AmountCents, Status='paid' WHERE ChargeID=$CH1B"
req GET "/public/slips/$T3" ""; expect "PAID: the link says so" 200 '.slip.State == "paid" and .barcode == null'
req GET "/fees/mine/charges/$CH1B/slip/pdf" "$MAMA"; expectCode "and 'Plati' has no PDF for it (117626)" 406 117626
Q -e "UPDATE Charges SET PaidCents=0, Status='open' WHERE ChargeID=$CH1B"
req POST "/fees/charges/$CH1B/write-off" "$BLAG" '{"Reason":"Socijalni slučaj"}'; expect "written off" 201
req GET "/public/slips/$T3" ""; expect "WRITTEN OFF: the link says so" 200 '.slip.State == "written_off"'

echo "== 7. A RUN ISSUED IN THE ACTIVE CLUB: mailed at once; two charges of one child = ONE mail with a two-page PDF"
MAILN=$(Q -N -e "SELECT COUNT(*) FROM MailLog WHERE Kind='slip'")
req POST "/clubs/$C/fees/runs" "$BLAG" "{\"Period\":\"$PNEXT\"}"; RUN2=$(j .RunID)
req POST "/fees/runs/$RUN2/issue" "$BLAG"; expect "next month's run: four charges (training + membership for each), four slips queued for Luka's two payers" 201 '.Issued == 4 and .Slips == 4 and .SlipsHeld == ""'
CHN=$(Q -N -e "SELECT ChargeID FROM Charges WHERE MemberID=$LUKA AND RunID=$RUN2 ORDER BY DueDate, ChargeID LIMIT 1")
SN=$(slipOf $CHN $MAMAID); waitMail "$SN"; sleep 1
S2N=$(slipOf $CHN $TATAID); waitMail "$S2N"; sleep 1
check "ONE MAIL PER PAYER AND CHILD: two mails (mother, father) for the four slips" "$(( $(Q -N -e "SELECT COUNT(*) FROM MailLog WHERE Kind='slip'") - MAILN ))/$(Q -N -e "SELECT COUNT(DISTINCT MailRequestID) FROM Slips s INNER JOIN Charges ch ON ch.ChargeID=s.ChargeID WHERE ch.RunID=$RUN2")" "2/2"
check "the mother's mail: 'Uplatnice-...' (two pages), two links" "$(Q -N -e "SELECT m.Attachment FROM MailLog m INNER JOIN Slips s ON s.MailRequestID = m.RequestID WHERE s.SlipID=$SN")|$(linksInMailOf "$(tokensOf "$SN")")" "Uplatnice-Luka-H-${PNEXT:4:2}-${PNEXT:0:4}.pdf|2"
check "and ONE alert for that mail, with the sum (56,00)" "$(Q -N -e "SELECT Message FROM Notifications WHERE Type='slip_new' AND UserID=$MAMAID ORDER BY NotificationID DESC LIMIT 1")" "E13 $RUN: Luka H., 56,00 €"
check "the mail's request id links both slips to one MailLog row" "$(Q -N -e "SELECT COUNT(*) FROM Slips s INNER JOIN Charges ch ON ch.ChargeID=s.ChargeID WHERE ch.RunID=$RUN2 AND s.PayerUserID=$MAMAID AND s.MailRequestID=(SELECT MailRequestID FROM Slips WHERE SlipID=$SN)")" "2"

echo "== 8. NO DEFAULT ACCOUNT -> no slip, and it says why"
Q -e "UPDATE ClubBankAccounts SET Active=0 WHERE ClubID=$C"
req GET "/fees/mine/charges/$CHN/slip" "$MAMA"; expect "'Plati' with no account: the state says it (noAccount), no barcode" 200 '.slip.State == "noAccount" and .barcode == null'
req GET "/fees/mine/charges/$CHN/slip/pdf" "$MAMA"; expectCode "its PDF: 117624" 406 117624
req GET "/clubs/$C/fees/slips" "$BLAG"; expect "Uplatnice says the account is missing" 200 '.summary.HasAccount == 0'
req POST "/fees/members/$NIKA/charges" "$BLAG" "{\"FeePlanID\":$PL1,\"Period\":\"$PNEXT2\"}"; expect "a charge issued with no account: owed, but NO SLIP -- the reason is 'noAccount'" 201 '.Slips == 0 and .SlipsHeld == "noAccount"'
req GET "/clubs/$C/fees/slips/batch?Period=$PNEXT" "$BLAG"; expectCode "no batch either (117624)" 406 117624
req POST "/clubs/$C/fees/slips/send" "$BLAG"; expectCode "nor 'Pošaljite neposlane' (117624)" 406 117624
Q -e "UPDATE ClubBankAccounts SET Active=1 WHERE ClubID=$C"

echo "== 9. THE BATCH PDF FOR PRINTING (the treasurer): one slip per open charge, by surname; decoded page by page; audited"
file "/clubs/$C/fees/slips/batch?Period=$PNEXT" "$OUTDIR/batch.pdf" "$BLAG"; expect "the batch for next month" 200
DEC=$(decode "$OUTDIR/batch.pdf")
check "four slips (Nika's and Luka's training and membership), each decoded by Vision" "$(echo "$DEC" | wc -l | tr -d ' ')" "4"
check "the payer printed is the club's payer contact, WITHOUT AN ADDRESS (the treasurer does not see one); Nika's: blank" \
  "$(echo "$DEC" | jq -r '[.fields[3], .fields[4], .fields[5]] | join("|")' | grep -c '^Marta Horvatić||$')/$(echo "$DEC" | jq -r '[.fields[3], .fields[4], .fields[5]] | join("|")' | grep -c '^||$')" "2/2"
check "every reference on it is one of the club's charges, with a valid check digit" "$(echo "$DEC" | jq -r '.fields[11]' | while read -r r; do node -e 'const f=require("./dist/modules/core/fees/feeReference.js");process.stdout.write(f.isValidHr01(process.argv[1])?"1":"0")' "$r"; Q -N -e "SELECT COUNT(*) FROM Charges WHERE ClubID=$C AND Reference='$r' AND Live=1" ; done | tr -d '\n')" "11111111"
file "/clubs/$C/fees/slips/batch?ChargeID=$CHN" "$OUTDIR/batch-one.pdf" "$PRES"; expect "one charge's slip for paper (the president)" 200
req GET "/clubs/$C/fees/slips/batch?Period=$PNEXT" "$TAJ"; expectCode "the secretary prints no slips (403, 117002)" 403 117002
req GET "/clubs/$C/fees/slips/batch?Period=203001" "$BLAG"; expectCode "nothing open in that period (117626)" 406 117626
check "every batch is in the audit, the refusals too" "$(Q -N -e "SELECT CONCAT(SUM(Result=1), '/', SUM(Result=0)) FROM AdminActions WHERE Action='fees.slips-batch' AND TargetID=$C")" "2/3"

echo "== 10. THE EXPORT lists the slips sent to a payer; the club's own records stay"
check "the mother's export: her slips (no token)" "$(Q -N -e "CALL UserDataExportGet($MAMAID, 0)" 2>/dev/null | grep -c '^slipsSentToYou')" "$(Q -N -e "SELECT COUNT(*) FROM Slips WHERE PayerUserID=$MAMAID")"
check "no proc logged an error" "$(Q -N -e "SELECT COUNT(*) FROM Log4Procedures")" "0"

echo
echo "== $PASSES passed, $FAILS failed  (files in $OUTDIR)"
[ "$FAILS" = "0" ]
