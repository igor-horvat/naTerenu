#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 12 (docs/PLAN.md §4.3, §4.4 step 1; tasks/12-*): FEE PLANS AND CHARGES, through the
# API. The treasurer makes a monthly plan for U11 (and a camp, whose form must warn about the invoice), a SIBLING
# DISCOUNT and an EXEMPTION; drafts the period IN A CLUB IN SETUP -- the draft shows the right amounts, who is new and
# who is exempt; corrects a line; a member who leaves drops out; ISSUES it (nothing is sent); each charge has its HR01
# reference, the same one the TypeScript twin computes; A SECOND RUN FOR THE SAME PERIOD ADDS NOTHING; THE COACH'S
# ROSTER HAS AN ICON AND NO AMOUNT, the secretary only "owes / doesn't", the treasurer the card with the balance;
# CANCELLING A CHARGE ASKS FOR A REASON AND IS IN THE AUDIT, as is a write-off; a charge with a payment is not edited;
# opening balances by hand and from a small CSV; the daily job drafts (and, where the club says so, issues) the next
# period for an active club only; a guardian sees the card in "Članarine", A HELPER NOTHING UNLESS NAMED THE PAYER.
#
#   bash bin/e2eTask12.sh        # the API running locally on 5190 (npm run start:dev, or node dist/main)
#
# * The CODE PROFILE ONLY, and only with MAIL_SEND=0.
# * It WRITES to the local database: accounts e2e12-<run>-*@example.com (one made our admin by SQL) and the club
#   "E12 <run>" with its members. Use a scratch or demo database.
# * The files of the last run are kept in /tmp/nt12-e2e/ (the openings' template and CSV).
# * Prints PASS / FAIL per check and exits 1 if any failed.
# ---------------------------------------------------------------------------
source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}
if [ "${ON_SERVER}" = "1" ] || [ "${DEPLOY_ENV}" != "code" ]; then
    echo "ERROR: the end-to-end run is for the local (code) profile only." >&2
    exit 1
fi
resolveDbCreds || exit 1
for t in curl jq node openssl; do command -v $t >/dev/null 2>&1 || { echo "ERROR: $t not found" >&2; exit 1; }; done
[ -f dist/modules/core/fees/feeReference.js ] || { echo "ERROR: no dist/ -- npm run build first (the run compares the references with the TypeScript twin)" >&2; exit 1; }
TMP="$(mktemp -d)"; trap 'rm -rf "${TMP}"' EXIT
LOG="${HOMEDIR}logs/$(date +%Y%m)/$(date +%Y-%m-%d).log"
[ -f "${LOG}" ] || { echo "ERROR: no API log at ${LOG} -- is the API running here?" >&2; exit 1; }
Q(){ MYSQL_PWD="${PASSWORD}" mysql --default-character-set=utf8mb4 -h "${HOSTNAME}" -u "${USER}" "${DATABASE}" "$@"; }
Q=Q
API=http://localhost:5190/api/v1
RUN=$(date +%s)
FAILS=0; PASSES=0
ok(){ PASSES=$((PASSES+1)); echo "PASS  $1"; }
no(){ FAILS=$((FAILS+1)); echo "FAIL  $1  -- got: ${STATUS} ${BODY:0:500}"; }
req(){ local m=$1 p=$2 t=$3 b=$4; local out
  if [ -n "$b" ]; then out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H 'Content-Type: application/json' ${t:+-H "Authorization: Bearer $t"} --data "$b")
  else out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" ${t:+-H "Authorization: Bearer $t"}); fi
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
expect(){ if [ "$STATUS" = "$2" ] && { [ -z "$3" ] || [ "$(echo "$BODY" | jq -r "$3" 2>/dev/null)" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
expectCode(){ if [ "$STATUS" = "$2" ] && echo "$BODY" | grep -q "$3"; then ok "$1"; else no "$1 (want $2 $3)"; fi; }
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
devOf(){ printf '%s' "e2e12-$RUN-$1-0000000000000000000000000000" | cut -c1-36; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"$(devOf $3)\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"${4:-Test}\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
account(){ signup "$(E $1)" "$PW" "$2" "E2E"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1"; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
uidOf(){ $Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
ref(){ node -e 'const f=require("./dist/modules/core/fees/feeReference.js");console.log(f.feeReference(Number(process.argv[1]),process.argv[2],Number(process.argv[3])))' "$1" "$2" "$3"; }
day(){ node -e 'const d=new Date();d.setHours(12);d.setDate(d.getDate()+Number(process.argv[1]));console.log(d.toISOString().slice(0,10))' -- "$1"; }
PW='Proba2026x'
E(){ echo "e2e12-$RUN-$1@example.com"; }
OUTDIR=/tmp/nt12-e2e; mkdir -p "$OUTDIR"
YEAR=$(date +%Y); P=$(date +%Y%m)                                   # the period: this month
PNEXT=$(node -e 'const d=new Date();d.setDate(1);d.setMonth(d.getMonth()+1);console.log(String(d.getFullYear())+String(d.getMonth()+1).padStart(2,"0"))')
DUE="${P:0:4}-${P:4:2}-15"
# keys that would carry money: no coach's or secretary's answer may have one
MONEY='[.. | objects | keys[]] | map(select(test("Cents|Amount|Balance|Paid|Debit|Credit"))) | length'

echo "== run $RUN  (period $P)"
$Q -e "DELETE FROM Log4Procedures" 2>/dev/null

echo "== 0. the API, the accounts, a club IN SETUP with its board, two coaches, a season, two groups and members"
req GET /check ""; expect "GET /check" 200
account adm Admin; $Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra; PRES=$TOKEN; account taj Tanja; TAJ=$TOKEN; account blag Blanka; BLAG=$TOKEN
account tren Teo; TREN=$TOKEN; account tren9 Tena; TREN9=$TOKEN
account mama Marta; MAMA=$TOKEN; account baka Bara; BAKA=$TOKEN; account stranac Stipe; STR=$TOKEN
[ -n "$ADM" ] && [ -n "$PRES" ] && [ -n "$TAJ" ] && [ -n "$BLAG" ] && [ -n "$TREN" ] && [ -n "$TREN9" ] && [ -n "$MAMA" ] && [ -n "$BAKA" ] && [ -n "$STR" ] && ok "nine verified accounts" || no "accounts"
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E12 $RUN Varaždin\",\"ShortName\":\"E12 $RUN\",\"Address\":\"Športska 12\",\"PostalCode\":\"42000\",\"City\":\"Varaždin\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"
C=$(j .ClubID); [ -n "$C" ] && [ "$C" != null ] && ok "our admin makes the club (setup) with its president" || no "club"
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"; expect "the secretary" 201 '.Result == "added"'
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"; expect "the treasurer" 201 '.Result == "added"'
req POST "/clubs/$C/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$C/seasons" "$TAJ" "{\"Name\":\"$YEAR\",\"StartDate\":\"$YEAR-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"; SEASON=$(j .SeasonID)
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; G11=$(j .GroupID)
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U9\",\"SectionID\":$SEC}"; G9=$(j .GroupID); expect "a season and two groups" 201 '.GroupID > 0'
[ -z "$SEASON" ] || [ "$SEASON" = null ] && SEASON=$($Q -N -e "SELECT SeasonID FROM Seasons WHERE ClubID=$C")
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E tren)\",\"Role\":\"coach\",\"GroupIDs\":[$G11]}"; expect "a coach of U11" 201 '.Result == "added"'
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E tren9)\",\"Role\":\"coach\",\"GroupIDs\":[$G9]}"; expect "a coach of U9" 201 '.Result == "added"'
member(){ req POST "/clubs/$C/members" "$TAJ" "{\"Name\":\"$1\",\"Surname\":\"$2\",\"BirthDate\":\"$3\",\"JoinedDate\":\"$YEAR-01-10\",\"Category\":\"${5:-active}\"${4:+,\"GroupIDs\":[$4]}}"; j .MemberID; }
LUKA=$(member Luka Horvatić "$((YEAR-10))-05-05" $G11); EMA=$(member Ema Horvatić "$((YEAR-10))-07-07" $G11)
NIKA=$(member Nika Babić "$((YEAR-10))-03-03" $G11); JAN=$(member Jan Odlazić "$((YEAR-10))-02-02" $G11); PETAR=$(member Petar Jurić "$((YEAR-10))-09-09" $G11)
TIN=$(member Tin Malić "$((YEAR-8))-04-04" $G9); SARA=$(member Sara Podupirić "1980-01-01" "" supporting)
[ "$LUKA" -gt 0 ] 2>/dev/null && [ "$SARA" -gt 0 ] 2>/dev/null && ok "seven members: five in U11, one in U9, one supporting member in no group" || no "members"
NO(){ $Q -N -e "SELECT MemberNo FROM ClubMembers WHERE MemberID=$1"; }
# the parents' side: the mother adds her child before any club; the record is claimed (as task 10 does it); a grandmother helps
req POST /persons/children "$MAMA" "{\"Name\":\"Luka\",\"Surname\":\"Horvatić\",\"BirthDate\":\"$((YEAR-10))-05-05\",\"Relation\":\"mother\"}"; PERSON=$(j .PersonID)
$Q -e "UPDATE ClubMembers SET PersonID=$PERSON WHERE MemberID=$LUKA; INSERT INTO Guardians (ChildPersonID, AdultUserID, Relation, Level) VALUES ($PERSON, $(uidOf baka), 'grandmother', 'helper');"
GBAKA=$($Q -N -e "SELECT GuardianID FROM Guardians WHERE ChildPersonID=$PERSON AND AdultUserID=$(uidOf baka)")
[ -n "$PERSON" ] && [ -n "$GBAKA" ] && ok "Luka is claimed: his mother is the guardian, his grandmother a helper" || no "the claim"

echo "== 1. FEE PLANS (the treasurer and the president)"
PLAN="{\"SeasonID\":$SEASON,\"Name\":\"Trenarina U11\",\"IncomeType\":\"training\",\"AmountCents\":3500,\"Rhythm\":\"monthly\",\"Months\":[],\"DueDay\":15,\"GroupIDs\":[$G11]}"
req GET "/clubs/$C/checklist" "$PRES"; expect "the checklist's fees line is built and still open" 200 '([.lines[] | select(.Key == "fees")][0] | .Task == 0 and .Done == 0 and .Required == 0)'
req POST "/clubs/$C/fees/plans" "$TAJ" "$PLAN"; expectCode "the secretary does not make a plan (403, 117002)" 403 117002
req POST "/clubs/$C/fees/plans" "$TREN" "$PLAN"; expectCode "nor a coach (403, 117002)" 403 117002
req GET "/clubs/$C/fees/plans" "$STR"; expectCode "nor somebody with no role there (403, 117001)" 403 117001
req POST "/clubs/$C/fees/plans" "$BLAG" "{\"SeasonID\":$SEASON,\"Name\":\"X\",\"IncomeType\":\"training\",\"AmountCents\":0,\"Rhythm\":\"monthly\"}"; expectCode "an amount of zero (42111)" 406 42111
req POST "/clubs/$C/fees/plans" "$BLAG" "{\"SeasonID\":$SEASON,\"Name\":\"X\",\"IncomeType\":\"training\",\"AmountCents\":3500,\"Rhythm\":\"term\"}"; expectCode "a term plan with no months (117602)" 406 117602
req POST "/clubs/$C/fees/plans" "$BLAG" "{\"SeasonID\":$SEASON,\"Name\":\"X\",\"IncomeType\":\"camp\",\"AmountCents\":3500,\"Rhythm\":\"one_off\"}"; expectCode "a one-off with no date (117602)" 406 117602
OTHERGROUP=$($Q -N -e "SELECT GroupID FROM ClubGroups WHERE ClubID<>$C LIMIT 1")
if [ -n "$OTHERGROUP" ]; then req POST "/clubs/$C/fees/plans" "$BLAG" "{\"SeasonID\":$SEASON,\"Name\":\"X\",\"IncomeType\":\"training\",\"AmountCents\":3500,\"Rhythm\":\"monthly\",\"DueDay\":15,\"GroupIDs\":[$OTHERGROUP]}"; expectCode "a group of another club is refused, never trusted (117603)" 406 117603; fi
req POST "/clubs/$C/fees/plans" "$BLAG" "$PLAN"; expect "THE TREASURER MAKES A MONTHLY PLAN FOR U11: plan number 1" 201 '.PlanNo == 1 and .FeePlanID > 0'
PL1=$(j .FeePlanID)
req POST "/clubs/$C/fees/plans" "$PRES" "{\"SeasonID\":$SEASON,\"Name\":\"Ljetni kamp\",\"IncomeType\":\"camp\",\"AmountCents\":12000,\"Rhythm\":\"one_off\",\"OneOffDate\":\"$((YEAR+1))-07-10\",\"GroupIDs\":[$G11,$G9]}"; expect "the president makes a camp (a one-off): plan number 2" 201 '.PlanNo == 2'
PL2=$(j .FeePlanID)
req POST "/clubs/$C/fees/plans" "$BLAG" "{\"SeasonID\":$SEASON,\"Name\":\"Članarina podupirućih\",\"IncomeType\":\"membership\",\"AmountCents\":2000,\"Rhythm\":\"season\",\"DueDay\":20,\"Categories\":[\"supporting\"]}"; expect "a yearly membership by category: plan number 3" 201 '.PlanNo == 3'
PL3=$(j .FeePlanID)
req GET "/clubs/$C/fees/plans" "$BLAG"; expect "the plans read back with their groups and how many members each reaches" 200 "([.plans[] | select(.PlanNo == 1)][0] | .Name == \"Trenarina U11\" and .IncomeType == \"training\" and .AmountCents == 3500 and .Groups == \"U11\" and .Members == 5 and .DueDay == 15) and ([.plans[] | select(.PlanNo == 2)][0].Members == 6) and ([.plans[] | select(.PlanNo == 3)][0].Members == 1)"
expect "WHAT THE FORM MUST SAY: five income types, the invoice warning for a camp and a kotizacija, the two opinions, NO INVOICE IS ISSUED" 200 '.notes.IncomeTypes == ["membership","training","camp","event_fee","other"] and .notes.InvoiceWarningTypes == ["camp","event_fee"] and .notes.AccountantQuestionTypes == ["training"] and (.notes.Opinions | length) == 2 and .notes.NoInvoice == 1 and .notes.Model == "HR01" and .club.ChargeRunDay == 1 and .club.AutoIssueCharges == 0'
req PUT "/clubs/$C/fees/plans/$PL1" "$BLAG" "{\"Name\":\"Trenarina U11\",\"IncomeType\":\"training\",\"AmountCents\":3500,\"Rhythm\":\"monthly\",\"Months\":[],\"DueDay\":15,\"GroupIDs\":[$G11],\"Note\":\"Do 15. u mjesecu\"}"; expect "a change keeps the plan's number" 200 '.PlanNo == 1'
req PUT "/clubs/$C/fees/plans/999999" "$BLAG" "$PLAN"; expectCode "a plan that is not this club's (403, 117601)" 403 117601
req GET "/clubs/$C/checklist" "$PRES"; expect "the checklist's fees line is green" 200 '([.lines[] | select(.Key == "fees")][0].Done == 1)'

echo "== 2. PER MEMBER: a sibling discount, an exemption"
req POST "/fees/members/$EMA/rules" "$TAJ" "{\"Kind\":\"discount\",\"FeePlanID\":$PL1,\"Percent\":20,\"Reason\":\"sibling\"}"; expectCode "the secretary sets no discount (403, 117002)" 403 117002
req POST "/fees/members/$EMA/rules" "$BLAG" "{\"Kind\":\"discount\",\"FeePlanID\":$PL1,\"Reason\":\"sibling\"}"; expectCode "a discount with nothing off (117615)" 406 117615
req POST "/fees/members/$EMA/rules" "$BLAG" "{\"Kind\":\"discount\",\"FeePlanID\":$PL1,\"Percent\":20,\"Reason\":\"other\"}"; expectCode "'other' needs its text (117615)" 406 117615
req POST "/fees/members/$EMA/rules" "$BLAG" "{\"Kind\":\"discount\",\"FeePlanID\":$PL1,\"Percent\":20,\"Reason\":\"sibling\",\"ReasonText\":\"Brat Luka\"}"; expect "A SIBLING DISCOUNT of 20 % for Ema" 201 '.RuleID > 0'
req POST "/fees/members/$NIKA/rules" "$BLAG" "{\"Kind\":\"exempt\",\"Reason\":\"social\",\"FromDate\":\"$(day -40)\",\"ToDate\":\"$(day 70)\"}"; expect "AN EXEMPTION from - to for Nika" 201 '.RuleID > 0'
RNIKA=$(j .RuleID)
req POST "/fees/members/$NIKA/rules" "$BLAG" "{\"Kind\":\"exempt\",\"Reason\":\"social\",\"FromDate\":\"$(day 10)\",\"ToDate\":\"$(day -10)\"}"; expectCode "the dates the wrong way round (117615)" 406 117615
req POST "/fees/members/999999/rules" "$BLAG" "{\"Kind\":\"exempt\",\"Reason\":\"social\"}"; expectCode "a member that is not this club's (403, 117501)" 403 117501
req GET "/clubs/$C/fees/rules" "$BLAG"; expect "the club's rules: two, with the member and the plan" 200 '(.rules | length) == 2 and ([.rules[].Kind] | sort) == ["discount","exempt"] and ([.rules[] | select(.Kind == "discount")][0] | .Percent == 20 and .PlanName == "Trenarina U11" and .Name == "Ema")'

echo "== 3. THE CHARGE RUN, IN SETUP: the draft shows the right amounts"
NOTIF0=$($Q -N -e "SELECT COUNT(*) FROM Notifications"); MAIL0=$($Q -N -e "SELECT COUNT(*) FROM MailLog"); QUEUE0=$($Q -N -e "SELECT COUNT(*) FROM ReminderQueue")
req POST "/clubs/$C/fees/runs" "$TAJ" "{\"Period\":\"$P\"}"; expectCode "the secretary drafts no run (403, 117002)" 403 117002
req POST "/clubs/$C/fees/runs" "$BLAG" "{\"Period\":\"2026-11\"}"; expectCode "a period that is not YYYYMM (42112)" 406 42112
req POST "/clubs/$C/fees/runs" "$BLAG" "{\"Period\":\"$P\"}"; expect "THE TREASURER DRAFTS THE PERIOD in a club in setup: six lines" 201 '.RunID > 0 and .Lines == 6'
RUNID=$(j .RunID)
req GET "/fees/runs/$RUNID" "$BLAG"
expect "the draft: Luka 35,00; Ema 28,00 after the sibling discount of 7,00; Nika exempt (0); due on the 15th; everybody new" 200 "
  .run.Status == \"draft\" and .run.Period == \"$P\" and .run.ClubStatus == \"setup\"
  and ([.lines[] | select(.MemberID == $LUKA)][0] | .BaseCents == 3500 and .DiscountCents == 0 and .AmountCents == 3500 and .Exempt == 0 and .IsNew == 1 and (.DueDate | startswith(\"$DUE\")) and .PlanNo == 1 and .Groups == \"U11\")
  and ([.lines[] | select(.MemberID == $EMA)][0] | .BaseCents == 3500 and .DiscountCents == 700 and .AmountCents == 2800 and .Rules[0].Reason == \"sibling\" and .Rules[0].Percent == 20)
  and ([.lines[] | select(.MemberID == $NIKA)][0] | .AmountCents == 0 and .Exempt == 1 and .Rules[0].Kind == \"exempt\")
  and ([.lines[] | select(.MemberID == $SARA)][0] | .AmountCents == 2000 and .PlanNo == 3)
  and ([.lines[] | select(.MemberID == $TIN)] | length) == 0"
expect "the totals: five to issue, 153,00 in all, one exemption, 7,00 of discounts" 200 '.totals.Lines == 6 and .totals.ToIssue == 5 and .totals.TotalCents == 15300 and .totals.Exempt == 1 and .totals.DiscountCents == 700 and .totals.New == 5'
req GET "/clubs/$C/fees/charges" "$BLAG"; expect "NOBODY OWES A DRAFT: no charge exists" 200 '(.charges | length) == 0'
LPETAR=$($Q -N -e "SELECT LineID FROM ChargeRunLines WHERE RunID=$RUNID AND MemberID=$PETAR"); LSARA=$($Q -N -e "SELECT LineID FROM ChargeRunLines WHERE RunID=$RUNID AND MemberID=$SARA")
req PUT "/fees/run-lines/$LPETAR" "$TAJ" '{"AmountCents":3000}'; expectCode "the secretary corrects no line (403, 117002)" 403 117002
req PUT "/fees/run-lines/$LPETAR" "$BLAG" '{"AmountCents":3000}'; expect "the treasurer corrects Petar's line to 30,00" 200 '.LineID > 0'
req PUT "/fees/run-lines/$LSARA" "$BLAG" '{"Skip":1}'; expect "and leaves Sara's line out" 200
req PUT "/clubs/$C/fees/plans/$PL1" "$BLAG" "{\"Name\":\"Trenarina U11\",\"IncomeType\":\"training\",\"AmountCents\":3600,\"Rhythm\":\"monthly\",\"Months\":[],\"DueDay\":15,\"GroupIDs\":[$G11]}"
req PUT "/members/$JAN/left" "$TAJ" "{\"LeftDate\":\"$(day 0)\",\"Reason\":\"Seli se\"}"; expect "Jan leaves the club" 200
req GET "/fees/runs/$RUNID" "$BLAG"; expect "A MEMBER WHO LEFT IS OUT OF THE DRAFT AT ONCE" 200 "([.lines[] | select(.MemberID == $JAN)] | length) == 0 and (.lines | length) == 5"
req POST "/clubs/$C/fees/runs" "$BLAG" "{\"Period\":\"$P\"}"; expect "REFRESH: the same draft; the plan's new amount shows; the corrected lines stay" 201 ".RunID == $RUNID"
req GET "/fees/runs/$RUNID" "$BLAG"; expect "Luka 36,00, Ema 28,80 (20 % of 36,00), Petar still 30,00 (corrected), Sara still left out" 200 "
  ([.lines[] | select(.MemberID == $LUKA)][0].AmountCents == 3600) and ([.lines[] | select(.MemberID == $EMA)][0] | .AmountCents == 2880 and .DiscountCents == 720)
  and ([.lines[] | select(.MemberID == $PETAR)][0] | .AmountCents == 3000 and .Edited == 1) and ([.lines[] | select(.MemberID == $SARA)][0] | .Skip == 1 and .Edited == 1)
  and .totals.ToIssue == 3 and .totals.TotalCents == 9480 and .totals.Skipped == 1"
req PUT "/fees/run-lines/$LSARA" "$BLAG" '{"Reset":1}'; req GET "/fees/runs/$RUNID" "$BLAG"; expect "'forget the correction' works the line out again" 200 "([.lines[] | select(.MemberID == $SARA)][0] | .Skip == 0 and .Edited == 0 and .AmountCents == 2000)"

echo "== 4. ISSUE: only now is anything owed; nothing is sent; a second run adds nothing"
req POST "/fees/runs/$RUNID/issue" "$TAJ"; expectCode "the secretary issues nothing (403, 117002)" 403 117002
req POST "/fees/runs/$RUNID/issue" "$BLAG"; expect "THE TREASURER ISSUES THE RUN IN A CLUB IN SETUP: four charges, 114,80" 201 ".Issued == 4 and .TotalCents == 11480 and .Period == \"$P\""
req GET "/clubs/$C/fees/charges?Period=$P" "$BLAG"
expect "the charges: one per member and plan, open, with the amounts of the draft; the exempt member has none" 200 "
  (.charges | length) == 4 and ([.charges[].Status] | unique) == [\"open\"]
  and ([.charges[] | select(.MemberID == $LUKA)][0] | .AmountCents == 3600 and .PlanNo == 1 and .PlanName == \"Trenarina U11\" and .IncomeType == \"training\" and .Model == \"HR01\" and .PaidCents == 0)
  and ([.charges[] | select(.MemberID == $EMA)][0] | .AmountCents == 2880 and .DiscountCents == 720)
  and ([.charges[] | select(.MemberID == $PETAR)][0].AmountCents == 3000) and ([.charges[] | select(.MemberID == $SARA)][0] | .AmountCents == 2000 and .IncomeType == \"membership\")
  and ([.charges[] | select(.MemberID == $NIKA or .MemberID == $JAN)] | length) == 0
  and .totals.Charges == 4 and .totals.AmountCents == 11480 and .totals.OpenCents == 11480"
REFLUKA=$(ref "$(NO $LUKA)" "$P" 1); REFSARA=$(ref "$(NO $SARA)" "$P" 3)
expect "THE REFERENCE: HR01 <member>-<period>-<plan><K>, the same the TypeScript twin computes ($REFLUKA)" 200 "([.charges[] | select(.MemberID == $LUKA)][0].Reference == \"$REFLUKA\") and ([.charges[] | select(.MemberID == $SARA)][0].Reference == \"$REFSARA\")"
check "and the references are different for every charge" "$($Q -N -e "SELECT COUNT(DISTINCT Reference) FROM Charges WHERE ClubID=$C")" "4"
req GET "/clubs/$C/fees/charges?Search=HR01%20$REFLUKA" "$BLAG"; expect "a charge is found by its reference as typed" 200 "(.charges | length) == 1 and .charges[0].MemberID == $LUKA"
req POST "/clubs/$C/fees/runs" "$BLAG" "{\"Period\":\"$P\"}"; expect "A SECOND RUN FOR THE SAME PERIOD ADDS NOTHING: no draft, no line" 201 '.RunID == 0 and .Lines == 0'
check "and no charge more" "$($Q -N -e "SELECT COUNT(*) FROM Charges WHERE ClubID=$C")" "4"
req POST "/fees/runs/$RUNID/issue" "$BLAG"; expectCode "an issued run is not issued again (117607)" 406 117607
req DELETE "/fees/runs/$RUNID" "$BLAG"; expectCode "nor thrown away (117607)" 406 117607
req GET "/clubs/$C/fees/runs" "$BLAG"; expect "the runs: one, issued, by the treasurer, with what was issued" 200 "(.runs | length) == 1 and (.runs[0] | .Status == \"issued\" and .Lines == 4 and .TotalCents == 11480 and .IssuedByName == \"Blanka E2E\" and .Auto == 0) and .next.Period == \"$P\""
check "NOTHING WAS SENT: no alert, no mail, nothing queued" "$($Q -N -e "SELECT CONCAT((SELECT COUNT(*) FROM Notifications) - $NOTIF0, '/', (SELECT COUNT(*) FROM MailLog) - $MAIL0, '/', (SELECT COUNT(*) FROM ReminderQueue) - $QUEUE0)")" "0/0/0"
check "issuing is in the audit" "$($Q -N -e "SELECT CONCAT(Result, '|', TargetType, '|', JSON_EXTRACT(Details, '\$.issued')) FROM AdminActions WHERE Action='fees.run-issue' AND TargetID=$RUNID AND ActorUserID=$(uidOf blag) ORDER BY AdminActionID LIMIT 1")" "1|charge_run|4"
check "and so is the refused attempt (Result 0)" "$($Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Action='fees.run-issue' AND TargetID=$RUNID AND Result=0")" "2"
# a member who joins after the issue: the next run for the period charges only them
NOVI=$(member Novi Došljak "$((YEAR-10))-11-11" $G11)
req POST "/clubs/$C/fees/runs" "$BLAG" "{\"Period\":\"$P\"}"; RUN2=$(j .RunID); req GET "/fees/runs/$RUN2" "$BLAG"
expect "a member who joined since: the next run for the period holds only them (and the exemption)" 200 "([.lines[] | select(.Exempt == 0)] | length) == 1 and ([.lines[] | select(.Exempt == 0)][0].MemberID == $NOVI) and .totals.ToIssue == 1"
req DELETE "/fees/runs/$RUN2" "$BLAG"; expect "a draft can be thrown away" 200

echo "== 5. WHO SEES WHAT: the coach an icon, the secretary 'owes / doesn't', the treasurer the card"
req PUT "/fees/charges/$($Q -N -e "SELECT ChargeID FROM Charges WHERE MemberID=$EMA") " "$BLAG" "{\"DueDate\":\"$(day -3)\"}"
CEMA=$($Q -N -e "SELECT ChargeID FROM Charges WHERE MemberID=$EMA"); CLUKA=$($Q -N -e "SELECT ChargeID FROM Charges WHERE MemberID=$LUKA"); CPETAR=$($Q -N -e "SELECT ChargeID FROM Charges WHERE MemberID=$PETAR"); CSARA=$($Q -N -e "SELECT ChargeID FROM Charges WHERE MemberID=$SARA")
req PUT "/fees/charges/$CEMA" "$BLAG" "{\"DueDate\":\"$(day -3)\"}"; expect "the treasurer moves an unpaid charge's due date (Ema's: three days ago)" 200 ".ChargeID == $CEMA"
req POST "/fees/members/$LUKA/opening" "$BLAG" "{\"Kind\":\"debt\",\"AmountCents\":3500,\"OnDate\":\"$(day -45)\"}"; expect "an opening balance by hand: Luka owed 35,00 forty-five days ago" 201 '.Kind == "opening" and .ChargeID > 0'
req GET "/clubs/$C/members?GroupID=$G11" "$TREN"
expect "THE COACH'S ROSTER: one icon per player -- Luka 'owes long', Ema 'owes', Petar and Nika fine" 200 "
  ([.members[] | select(.MemberID == $LUKA)][0].FeeState == \"bad\") and ([.members[] | select(.MemberID == $EMA)][0].FeeState == \"warn\")
  and ([.members[] | select(.MemberID == $PETAR)][0].FeeState == \"ok\") and ([.members[] | select(.MemberID == $NIKA)][0].FeeState == \"ok\")"
expect "AND NO AMOUNT: no key of the coach's roster carries money, nor 'Owes'" 200 "($MONEY) == 0 and ([.members[] | has(\"Owes\")] | any | not)"
req GET "/fees/members/$LUKA" "$TREN"; expect "the coach asks about one player: the icon, nothing else" 200 "($MONEY) == 0 and .View == \"icon\" and .state == {\"FeeState\":\"bad\"} and (has(\"ledger\") | not) and (has(\"charges\") | not)"
req GET "/fees/members/$LUKA" "$TREN9"; expectCode "the coach of ANOTHER group gets nothing about him (403, 117501)" 403 117501
req GET "/fees/members/$TIN" "$TREN9"; expect "his own player: fine" 200 '.state.FeeState == "ok"'
req GET "/clubs/$C/fees/charges" "$TREN"; expectCode "the charges list is not a coach's (403, 117002)" 403 117002
req GET "/fees/runs/$RUNID" "$TREN"; expectCode "nor a run (403, 117002)" 403 117002
req GET "/clubs/$C/members" "$TAJ"; expect "THE SECRETARY'S LIST: 'Owes' 1 for Luka and Ema, 0 for Petar -- and no amount" 200 "
  ([.members[] | select(.MemberID == $LUKA)][0].Owes == 1) and ([.members[] | select(.MemberID == $EMA)][0].Owes == 1) and ([.members[] | select(.MemberID == $PETAR)][0].Owes == 0)
  and ($MONEY) == 0 and ([.members[] | has(\"FeeState\")] | any | not)"
req GET "/fees/members/$LUKA" "$TAJ"; expect "the secretary asks about one member: owes, nothing else" 200 "($MONEY) == 0 and .View == \"owes\" and .state == {\"Owes\":1} and (has(\"ledger\") | not)"
req GET "/clubs/$C/fees/charges" "$TAJ"; expectCode "the amounts are not the secretary's (403, 117002)" 403 117002
req GET "/clubs/$C/members" "$BLAG"; expect "the treasurer's list: the state and the balance" 200 "([.members[] | select(.MemberID == $LUKA)][0] | .FeeState == \"bad\" and .BalanceCents == 7100)"
req GET "/fees/members/$LUKA" "$BLAG"
expect "THE MEMBER CARD (the treasurer): the opening debt and the charge in date order, the running balance 35,00 -> 71,00" 200 "
  .View == \"card\" and .state.BalanceCents == 7100 and .state.OverdueCents == 3500 and .state.FeeState == \"bad\"
  and ([.ledger[].EntryKind]) == [\"opening\",\"charge\"] and ([.ledger[].DebitCents]) == [3500,3600] and ([.ledger[].BalanceCents]) == [3500,7100]
  and (.charges | length) == 2 and (.plans | length) == 3 and .member.Groups == \"U11\""
req GET "/fees/members/$LUKA" "$PRES"; expect "the president sees the same card" 200 '.View == "card" and .state.BalanceCents == 7100'
req GET "/fees/members/$LUKA" "$STR"; expectCode "somebody with no role there: not found (403, 117501)" 403 117501

echo "== 6. CHARGES: cancel and write-off need a reason and are audited; a charge with a payment is never edited"
req POST "/fees/charges/$CPETAR/cancel" "$BLAG" '{}'; expectCode "CANCELLING ASKS FOR A REASON (42115)" 406 42115
req POST "/fees/charges/$CPETAR/cancel" "$BLAG" '{"Reason":"  a "}'; expectCode "a reason of one letter is none (42115)" 406 42115
req POST "/fees/charges/$CPETAR/cancel" "$TAJ" '{"Reason":"Pogrešan iznos"}'; expectCode "the secretary cancels nothing (403, 117002)" 403 117002
req POST "/fees/charges/$CPETAR/cancel" "$BLAG" '{"Reason":"Pogrešan iznos: trenira pola mjeseca"}'; expect "the treasurer cancels Petar's charge with a reason" 201 '.Status == "cancelled"'
check "THE CANCELLATION IS IN THE AUDIT, with the reason" "$($Q -N -e "SELECT CONCAT(Result, '|', TargetType, '|', JSON_UNQUOTE(JSON_EXTRACT(Details, '\$.reason'))) FROM AdminActions WHERE Action='fees.charge-cancel' AND TargetID=$CPETAR AND ActorUserID=$(uidOf blag) AND Result=1")" "1|charge|Pogrešan iznos: trenira pola mjeseca"
check "and so is the secretary's refused attempt" "$($Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Action='fees.charge-cancel' AND TargetID=$CPETAR AND ActorUserID=$(uidOf taj) AND Result=0")" "1"
check "the row keeps who, when and why" "$($Q -N -e "SELECT CONCAT(Status, '|', Reason, '|', StatusByName, '|', StatusAt IS NOT NULL) FROM Charges WHERE ChargeID=$CPETAR")" "cancelled|Pogrešan iznos: trenira pola mjeseca|Blanka E2E|1"
req POST "/fees/charges/$CPETAR/cancel" "$BLAG" '{"Reason":"Još jednom"}'; expectCode "a cancelled charge is not cancelled again (117613)" 406 117613
req PUT "/fees/charges/$CPETAR" "$BLAG" '{"AmountCents":1000}'; expectCode "nor edited (117613)" 406 117613
req POST "/fees/members/$PETAR/charges" "$BLAG" "{\"FeePlanID\":$PL1,\"Period\":\"$P\",\"AmountCents\":1800}"; expect "ISSUED AGAIN by hand at 18,00: the same reference as before" 201 ".AmountCents == 1800 and .Reference == \"$(ref "$(NO $PETAR)" "$P" 1)\""
CPETAR2=$(j .ChargeID)
req POST "/fees/members/$PETAR/charges" "$BLAG" "{\"FeePlanID\":$PL1,\"Period\":\"$P\"}"; expectCode "ONE CHARGE PER MEMBER, PLAN AND PERIOD: a second one is refused (117610)" 406 117610
req POST "/fees/members/$JAN/charges" "$BLAG" "{\"FeePlanID\":$PL1,\"Period\":\"$P\"}"; expectCode "A MEMBER WHO LEFT GETS NO NEW CHARGE (117614)" 406 117614
req POST "/fees/members/$NIKA/charges" "$BLAG" "{\"FeePlanID\":$PL1,\"Period\":\"$P\"}"; expectCode "an exempt member's computed amount is zero: nothing to issue (117618)" 406 117618
req PUT "/fees/charges/$CPETAR2" "$BLAG" '{"AmountCents":1900}'; expect "an unpaid charge may be changed: 18,00 -> 19,00" 200 '.OldAmountCents == 1800 and .AmountCents == 1900'
check "the change is in the audit with both amounts" "$($Q -N -e "SELECT CONCAT(JSON_EXTRACT(Details, '\$.oldAmountCents'), '>', JSON_EXTRACT(Details, '\$.amountCents')) FROM AdminActions WHERE Action='fees.charge-edit' AND TargetID=$CPETAR2 AND Result=1")" "1800>1900"
# a payment lands on Sara's charge (task 14 will do this through a statement; here by SQL)
$Q -e "UPDATE Charges SET PaidCents=500, Status='partly' WHERE ChargeID=$CSARA"
req PUT "/fees/charges/$CSARA" "$BLAG" '{"AmountCents":1500}'; expectCode "AN ISSUED CHARGE WITH A PAYMENT IS NEVER EDITED (117611)" 406 117611
check "its amount is untouched" "$($Q -N -e "SELECT AmountCents FROM Charges WHERE ChargeID=$CSARA")" "2000"
req POST "/fees/charges/$CSARA/cancel" "$BLAG" '{"Reason":"Pogrešno terećenje"}'; expectCode "nor cancelled while the payment is on it (117621)" 406 117621
req POST "/fees/charges/$CSARA/write-off" "$BLAG" '{"Reason":""}'; expectCode "a write-off asks for a reason too (42115)" 406 42115
req POST "/fees/charges/$CSARA/write-off" "$BLAG" '{"Reason":"Odluka uprave: ostatak se otpisuje"}'; expect "the unpaid rest is written off, with a reason" 201 '.Status == "written_off" and .PaidCents == 500'
check "the write-off is in the audit" "$($Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Action='fees.charge-write-off' AND TargetID=$CSARA AND Result=1")" "1"
req GET "/fees/members/$SARA" "$BLAG"; expect "her card: a written-off charge counts only what was paid" 200 '.ledger[0].DebitCents == 500 and .ledger[0].Status == "written_off" and .state.FeeState == "ok"'
req GET "/fees/members/$PETAR" "$BLAG"; expect "Petar's card: the cancelled charge stays as a line of 0, the new one counts" 200 '([.ledger[] | select(.Status == "cancelled")][0].DebitCents == 0) and .state.BalanceCents == 1900 and (.charges | length) == 2'
req GET "/clubs/$C/fees/charges?Status=cancelled" "$BLAG"; expect "the filter: cancelled" 200 "(.charges | length) == 1 and .charges[0].ChargeID == $CPETAR and (.charges[0].Reason | startswith(\"Pogrešan\"))"
req GET "/clubs/$C/fees/charges?Status=overdue" "$BLAG"; expect "the filter: overdue (Luka's opening debt, Ema's charge)" 200 "([.charges[].MemberID] | sort) == ([$LUKA,$EMA] | sort) and ([.charges[].Overdue] | unique) == [1]"

echo "== 7. OPENING BALANCES: one per member, by hand and from a small file"
req POST "/fees/members/$LUKA/opening" "$BLAG" '{"Kind":"debt","AmountCents":1000}'; expectCode "one opening balance per member (117617)" 406 117617
req POST "/fees/members/$EMA/opening" "$TAJ" '{"Kind":"credit","AmountCents":1500}'; expectCode "not the secretary's (403, 117002)" 403 117002
req POST "/fees/members/$EMA/opening" "$BLAG" "{\"Kind\":\"credit\",\"AmountCents\":1500,\"OnDate\":\"$(day 5)\"}"; expectCode "not for a day in the future (117618)" 406 117618
req POST "/fees/members/$EMA/opening" "$BLAG" "{\"Kind\":\"credit\",\"AmountCents\":1500,\"OnDate\":\"$(day -20)\"}"; expect "AN OPENING CREDIT for Ema: 15,00" 201 '.Kind == "opening_credit"'
req GET "/fees/members/$EMA" "$BLAG"; expect "her card: the credit first, then the charge; the balance 28,80 - 15,00 = 13,80" 200 '([.ledger[].EntryKind]) == ["opening_credit","charge"] and .ledger[0].CreditCents == 1500 and ([.ledger[].BalanceCents]) == [-1500,1380] and .state.BalanceCents == 1380'
check "an opening debt's reference has plan number 0; a credit has none" "$($Q -N -e "SELECT GROUP_CONCAT(Reference ORDER BY ChargeID SEPARATOR '|') FROM Charges WHERE ClubID=$C AND Kind IN ('opening','opening_credit')")" "$(ref "$(NO $LUKA)" "$(day -45 | cut -c1-4,6-7)" 0)|"
check "the opening balances are in the audit" "$($Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Action='fees.opening' AND Result=1 AND ActorUserID=$(uidOf blag)")" "2"
curl -s -o "$OUTDIR/predlozak.xlsx" -w '%{http_code} %{content_type}' "$API/clubs/$C/fees/openings/template" -H "Authorization: Bearer $BLAG" > "$TMP/tpl"
check "the template is an Excel file" "$(cat "$TMP/tpl")" "200 application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
check "and a real one (a zip)" "$(head -c 2 "$OUTDIR/predlozak.xlsx")" "PK"
printf 'Članski broj;Ime i prezime;Iznos (EUR)\n%s;Petar Jurić;12,50\n%s;Tin Malić;-8,00\n%s;Luka Horvatić;10\n%s;Jan Odlazić;5\n9999;Nitko;5\n%s;Nika Babić;0\n' "$(NO $PETAR)" "$(NO $TIN)" "$(NO $LUKA)" "$(NO $JAN)" "$(NO $NIKA)" > "$OUTDIR/pocetna-stanja.csv"
up(){ local out; out=$(curl -s -w '\n%{http_code}' -X POST "$API/clubs/$C/fees/openings/import" -H "Authorization: Bearer $1" -F "file=@$2" ${3:+-F "Apply=$3"} ${4:+-F "OnDate=$4"}); STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
up "$TAJ" "$OUTDIR/pocetna-stanja.csv"; expectCode "the file is not the secretary's (403, 117002)" 403 117002
up "$BLAG" "$OUTDIR/pocetna-stanja.csv"
expect "THE CHECK of the small file: two rows fine (a debt and a credit), four not, each with its reason; nothing written" 201 '.Applied == 0 and .counts == {"Rows":6,"Ok":2,"Wrong":4,"DebtCents":1250,"CreditCents":800} and ([.rows[].Reason]) == ["","","hasOpening","left","noMember","zero"] and .rows[0].Name == "Petar Jurić" and .Added == 0'
check "nothing was written by the check" "$($Q -N -e "SELECT COUNT(*) FROM Charges WHERE ClubID=$C AND Kind IN ('opening','opening_credit')")" "2"
printf 'Ime;Prezime\nLuka;Horvatić\n' > "$TMP/bad.csv"; up "$BLAG" "$TMP/bad.csv"; expectCode "a file without the two columns (117623)" 406 117623
up "$BLAG" "$OUTDIR/pocetna-stanja.csv" 1 "$(day -10)"; expect "APPLY: the two rows are written" 201 '.Applied == 1 and .Added == 2 and .Skipped == 0'
check "Petar's opening debt and Tin's opening credit, dated as asked" "$($Q -N -e "SELECT GROUP_CONCAT(CONCAT(Kind, ':', AmountCents, ':', EntryDate) ORDER BY ChargeID SEPARATOR '|') FROM Charges WHERE ClubID=$C AND MemberID IN ($PETAR,$TIN) AND Kind IN ('opening','opening_credit')")" "opening:1250:$(day -10)|opening_credit:800:$(day -10)"
up "$BLAG" "$OUTDIR/pocetna-stanja.csv" 1; expect "THE SAME FILE AGAIN ADDS NOTHING: every row now has an opening balance or was wrong" 201 '.Added == 0 and .counts.Ok == 0'
check "the import is in the audit" "$($Q -N -e "SELECT JSON_EXTRACT(Details, '\$.added') FROM AdminActions WHERE Action='fees.openings-import' AND TargetID=$C AND Result=1 ORDER BY AdminActionID LIMIT 1")" "2"

echo "== 8. THE DAILY JOB: an active club only, once per period; 'issue automatically'"
D1="${PNEXT:0:4}-${PNEXT:4:2}-01"
req POST /admin/jobs/run "$ADM" "{\"Step\":\"charge-run\",\"AsOf\":\"$D1\"}"; expect "the job runs as of the 1st of next month" 201 '.Status == "done"'
check "A CLUB IN SETUP IS SKIPPED by the job (PLAN §5.11)" "$($Q -N -e "SELECT COUNT(*) FROM ChargeRuns WHERE ClubID=$C AND Period='$PNEXT'")" "0"
$Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$C"
req PUT "/members/$PETAR/left" "$TAJ" "{\"LeftDate\":\"$(day 0)\",\"Reason\":\"Prestao trenirati\"}"; expect "Petar, who was charged this period, leaves the club" 200
req POST /admin/jobs/run "$ADM" "{\"Step\":\"charge-run\",\"AsOf\":\"$D1\"}"; expect "the club is active: the job runs again" 201 '.Status == "done"'
check "ON THE CLUB'S DAY THE JOB DRAFTS THE NEXT PERIOD: a draft, in nobody's name, nothing owed yet" "$($Q -N -e "SELECT CONCAT(Status, '|', DraftedByUserID IS NULL, '|', (SELECT COUNT(*) FROM Charges WHERE ClubID=$C AND Period='$PNEXT')) FROM ChargeRuns WHERE ClubID=$C AND Period='$PNEXT'")" "draft|1|0"
RUNJOB=$($Q -N -e "SELECT RunID FROM ChargeRuns WHERE ClubID=$C AND Period='$PNEXT'")
req GET "/fees/runs/$RUNJOB" "$BLAG"; expect "the treasurer opens the job's draft: Luka and Ema again, WHO IS NEW (the new member), WHO LEFT (Petar)" 200 "
  .run.ByJob == 1 and ([.lines[] | select(.Exempt == 0) | .MemberID] | sort) == ([$LUKA,$EMA,$NOVI] | sort)
  and ([.lines[] | select(.MemberID == $LUKA)][0].IsNew == 0) and ([.lines[] | select(.MemberID == $NOVI)][0].IsNew == 1)
  and ([.gone[].MemberID]) == [$PETAR] and .gone[0].Why == \"left\" and .gone[0].LastPeriod == \"$P\" "
req POST /admin/jobs/run "$ADM" "{\"Step\":\"charge-run\",\"AsOf\":\"$D1\"}"
check "the job again: still one run for the period (idempotent)" "$($Q -N -e "SELECT COUNT(*) FROM ChargeRuns WHERE ClubID=$C AND Period='$PNEXT'")" "1"
req DELETE "/fees/runs/$RUNJOB" "$BLAG"
req PUT "/clubs/$C" "$PRES" '{"AutoIssueCharges":1}'; expect "the president switches 'issue automatically' on" 200
req POST /admin/jobs/run "$ADM" "{\"Step\":\"charge-run\",\"AsOf\":\"$D1\"}"
check "WITH 'ISSUE AUTOMATICALLY' the job drafts AND issues: three charges, in nobody's name" "$($Q -N -e "SELECT CONCAT(r.Status, '|', r.Auto, '|', r.Lines, '|', r.IssuedByUserID IS NULL, '|', (SELECT COUNT(*) FROM Charges c WHERE c.RunID=r.RunID AND c.IssuedByUserID IS NULL)) FROM ChargeRuns r WHERE r.ClubID=$C AND r.Period='$PNEXT'")" "issued|1|3|1|3"
check "the members who left and the exempt member got none" "$($Q -N -e "SELECT COUNT(*) FROM Charges WHERE ClubID=$C AND Period='$PNEXT' AND MemberID IN ($JAN,$PETAR,$NIKA)")" "0"
req POST /admin/jobs/run "$ADM" "{\"Step\":\"charge-run\",\"AsOf\":\"${PNEXT:0:4}-${PNEXT:4:2}-09\"}"
check "a later day of the same month: nothing more" "$($Q -N -e "SELECT COUNT(*) FROM Charges WHERE ClubID=$C AND Period='$PNEXT'")" "3"
check "and the job sent nothing" "$($Q -N -e "SELECT CONCAT((SELECT COUNT(*) FROM Notifications) - $NOTIF0, '/', (SELECT COUNT(*) FROM MailLog) - $MAIL0)")" "0/0"
req GET /admin/jobs "$ADM"; expect "the console's jobs page lists the step" 200 '[.steps[].name] | index("charge-run") != null'

echo "== 9. 'ČLANARINE' IN THE APP: a guardian sees the card; a helper nothing unless named the payer"
req GET /fees/mine "$MAMA"; expect "THE MOTHER: Luka, with what is open and the balance" 200 "(.members | length) == 1 and (.members[0] | .MemberID == $LUKA and .Level == \"full\" and .BalanceCents == 10700 and .OverdueCents == 3500 and .FeeState == \"bad\" and .OpenCount == 3 and .ClubName == \"E12 $RUN\")"
req GET "/fees/mine/$LUKA" "$MAMA"
expect "his card: three charges with model and reference, the ledger with the running balance" 200 "
  (.charges | length) == 3 and ([.charges[].Model] | unique) == [\"HR01\"] and ([.charges[] | select(.Period == \"$P\" and .Kind == \"fee\")][0].Reference == \"$REFLUKA\")
  and ([.ledger[].BalanceCents] | last) == 10700 and .state.BalanceCents == 10700 and .member.Level == \"full\""
expect "the club's own notes do not reach a parent (no reason, no 'by whom')" 200 '([.. | objects | keys[]] | map(select(test("Reason|ByName|ByUserID"))) | length) == 0'
req GET /fees/mine "$BAKA"; expect "THE GRANDMOTHER (a helper): nothing" 200 '(.members | length) == 0'
req GET "/fees/mine/$LUKA" "$BAKA"; expectCode "and the card is refused: only a guardian or the named payer (403, 117302)" 403 117302
req GET "/fees/mine/$LUKA" "$STR"; expectCode "a stranger: not found (403, 117501)" 403 117501
req GET "/fees/mine/$EMA" "$MAMA"; expectCode "a record nobody claimed is nobody's (403, 117501)" 403 117501
req PUT "/members/mine/$LUKA/payer" "$MAMA" "{\"GuardianID\":$GBAKA}"; expect "the mother names the grandmother the payer" 200
req GET /fees/mine "$BAKA"; expect "NAMED THE PAYER, the helper sees his fees" 200 "(.members | length) == 1 and .members[0].MemberID == $LUKA and .members[0].Level == \"helper\""
req GET "/fees/mine/$LUKA" "$BAKA"; expect "and his card" 200 '(.charges | length) == 3 and .member.Level == "helper"'
req PUT "/members/mine/$LUKA/payer" "$MAMA" '{"GuardianID":0}'
req GET "/fees/mine/$LUKA" "$BAKA"; expectCode "not the payer any more: refused again (403, 117302)" 403 117302
req GET "/clubs/$C/fees/charges" "$MAMA"; expectCode "a parent has no club role: the club's side is closed (403, 117001)" 403 117001
$Q -e "UPDATE Clubs SET Status='setup' WHERE ClubID=$C"
req GET /fees/mine "$MAMA"; expect "a club in setup shows nothing to parents" 200 '(.members | length) == 0'
req GET "/fees/mine/$LUKA" "$MAMA"; expectCode "nor one card (403, 117501)" 403 117501
$Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$C"

echo "== 10. the status guard, the export"
$Q -e "UPDATE Clubs SET Status='paused' WHERE ClubID=$C"
req POST "/clubs/$C/fees/runs" "$BLAG" "{\"Period\":\"$P\"}"; expectCode "a paused club: no run (117004)" 406 117004
req POST "/fees/charges/$CLUKA/cancel" "$BLAG" '{"Reason":"Proba"}'; expectCode "nor a cancellation (117004)" 406 117004
req GET "/fees/members/$LUKA" "$BLAG"; expect "reading still works" 200 '.View == "card"'
$Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$C"
check "no procedure logged an SQL error" "$($Q -N -e "SELECT COUNT(*) FROM Log4Procedures")" "0"

echo
echo "== $PASSES passed, $FAILS failed  (club $C, run $RUN; files in $OUTDIR)"
[ "$FAILS" -eq 0 ]
