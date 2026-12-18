#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 07 (docs/PLAN.md §3.1, §5.3; tasks/07-*): CLUB ONBOARDING, through
# the API. Our admin loads the sample RNO register (dry run, then apply); a new user looks a club
# up by OIB (a wrong check digit is refused; the lookup is limited per account), sends a request
# and sees "waiting"; our admin sees the register beside the typed data and approves only with a
# signed DPA and its PDF; the club is `setup` and the asker has the role; a second request for
# the same OIB is refused ("ask your president"); a secretary's request invites the president; a
# refusal carries its reason and frees the OIB; the tax profile's switches; the president fills
# the club data (a sport with its medical interval, a place, the IBAN, the safeguarding contact)
# and GOES ACTIVE ONLY AFTER THE ● LINES ARE GREEN, audited.
#
#   bash bin/e2eTask07.sh        # the API running locally on 5190 (npm run start:dev)
#
# * The CODE PROFILE ONLY, and only with MAIL_SEND=0 (it reads mailed links from the API's log).
# * It WRITES to the local database: accounts e2e7-<run>-*@example.com (one made our admin by
#   SQL), three clubs "E7 <run> ...", and it LOADS THE RNO REGISTER from docs/samples/rno-sample.csv
#   plus one row per run (rows of earlier runs are marked gone). Use a scratch or demo database.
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
TMP="$(mktemp -d)"; trap 'rm -rf "${TMP}"' EXIT
# The API's log of today (winston: logs/<YYYYMM>/<YYYY-MM-DD>.log).
LOG="${HOMEDIR}logs/$(date +%Y%m)/$(date +%Y-%m-%d).log"
[ -f "${LOG}" ] || { echo "ERROR: no API log at ${LOG} -- is the API running here?" >&2; exit 1; }
Q(){ MYSQL_PWD="${PASSWORD}" mysql --default-character-set=utf8mb4 -h "${HOSTNAME}" -u "${USER}" "${DATABASE}" "$@"; }
Q=Q
API=http://localhost:5190/api/v1
RUN=$(date +%s)
FAILS=0; PASSES=0
ok(){ PASSES=$((PASSES+1)); echo "PASS  $1"; }
no(){ FAILS=$((FAILS+1)); echo "FAIL  $1  -- got: ${STATUS} ${BODY:0:300}"; }
# req METHOD PATH TOKEN [JSON]      PROOF set = the step-up proof goes along as X-Reauth-Proof.
req(){ local m=$1 p=$2 t=$3 b=$4; local out
  if [ -n "$b" ]; then out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H 'Content-Type: application/json' ${t:+-H "Authorization: Bearer $t"} ${PROOF:+-H "X-Reauth-Proof: $PROOF"} --data "$b")
  else out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" ${t:+-H "Authorization: Bearer $t"} ${PROOF:+-H "X-Reauth-Proof: $PROOF"}); fi
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
expect(){ # expect NAME STATUS [jq-filter-that-must-be-true]
  if [ "$STATUS" = "$2" ] && { [ -z "$3" ] || [ "$(echo "$BODY" | jq -r "$3" 2>/dev/null)" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
expectCode(){ # expectCode NAME STATUS CODE
  if [ "$STATUS" = "$2" ] && echo "$BODY" | grep -q "$3"; then ok "$1"; else no "$1 (want $2 $3)"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
lastLink(){ # lastLink KIND PATHWORD -> the token of the newest mailed link of that kind in the log
  grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"dev-$RUN-$3\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"${4:-Test}\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"${5:-hr}\"}"; }
# account TAG NAME -> signs up, verifies (the link from the log), logs in: TOKEN
account(){ signup "$(E $1)" "$PW" "$2" "E2E"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1"; }
# inviteSignup TOKEN NAME -> the no-session sign-up of an invitation
# The invitation routes are rate-limited per address (10 writes, 30 reads a minute; 117111): a second run within a
# minute waits once and tries again.
inviteSignup(){ local b="{\"Name\":\"$2\",\"Surname\":\"E2E\",\"Password\":\"$PW\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"
  req POST "/invites/$1/signup" "" "$b"
  if [ "$STATUS" = 429 ]; then echo "      (invitation sign-ups are throttled: waiting 61 s)"; sleep 61; req POST "/invites/$1/signup" "" "$b"; fi; }
inviteRead(){ req GET "/invites/$1" ""
  if [ "$STATUS" = 429 ]; then echo "      (invitation reads are throttled: waiting 61 s)"; sleep 61; req GET "/invites/$1" ""; fi; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
uidOf(){ $Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
PW='Proba2026x'; PW2='Nova2026yz'
E(){ echo "e2e7-$RUN-$1@example.com"; }
IBAN="HR1210010051863000160"
PDF(){ printf '%%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%%%EOF\n' > "$TMP/dpa.pdf"; }
# dpa CLUBID -> a signed DPA record with its PDF on that club
dpa(){ req POST "/clubs/admin/$1/contracts" "$ADM" "{\"Kind\":\"dpa\",\"Status\":\"signed\",\"SignedOn\":\"$(date +%Y-%m-%d)\",\"SignedByName\":\"E2E\"}"; local k; k=$(j .ContractID)
  PDF; STATUS=$(curl -s -o "$TMP/up.json" -w '%{http_code}' -X POST "$API/clubs/admin/contracts/$k/file" -H "Authorization: Bearer $ADM" -F "file=@$TMP/dpa.pdf;type=application/pdf"); BODY=$(cat "$TMP/up.json"); }
# upload PATH FILE TOKEN -> multipart `file`
upload(){ STATUS=$(curl -s -o "$TMP/up.json" -w '%{http_code}' -X POST "$API$1" ${3:+-H "Authorization: Bearer $3"} -F "file=@$2;type=text/csv"); BODY=$(cat "$TMP/up.json"); }
SAMPLE="${HOMEDIR}docs/samples/rno-sample.csv"
[ -f "$SAMPLE" ] || { echo "ERROR: no $SAMPLE" >&2; exit 1; }

echo "== run $RUN"
$Q -e "DELETE FROM Log4Procedures" 2>/dev/null

echo "== 0. the API, and the accounts"
req GET /check ""; expect "GET /check" 200
account adm Admin; $Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
[ -n "$ADM" ] && ok "our admin (Users.Role 0, set by SQL) signs in" || no "admin"
account pres Petra; PRES=$TOKEN; account taj Tanja; TAJ=$TOKEN; account drugi Davor; DRUGI=$TOKEN; account znat Zdenka; ZNAT=$TOKEN
[ -n "$PRES" ] && [ -n "$TAJ" ] && [ -n "$DRUGI" ] && [ -n "$ZNAT" ] && ok "four verified accounts (a president, a secretary, somebody else, a curious one)" || no "accounts"

echo "== 1. our admin loads the RNO register: a dry run, then apply"
OIB1=$(oib); OIB2=$(oib); OIB3=$(oib); BAD="${OIB1:0:10}$(( (${OIB1:10:1} + 1) % 10 ))"
{ cat "$SAMPLE"; echo "9$RUN;$OIB1;Nogometni klub E7 $RUN;Probna ulica 7;10000;Zagreb;Udruga"; echo "1;$BAD;Krivi kontrolni broj;;;;Udruga"; } > "$TMP/rno.csv"
upload /clubs/admin/rno/dry-run "$TMP/rno.csv" "$PRES"; [ "$STATUS" = 403 ] && ok "only our admin uploads the register (403)" || no "a user uploaded the register"
req GET /clubs/admin/rno "$ADM"; LISTED0=$(j .status.Listed)
upload /clubs/admin/rno/dry-run "$TMP/rno.csv" "$ADM"
expect "the dry run counts the file: 17 good rows, 1 refused (a wrong check digit), at least one new" 201 '.RowsTotal == 17 and .RowsBad == 1 and .Bad.oib == 1 and .RowsNew >= 1 and (.RowsNew + .RowsChanged + .RowsSame) == 17 and (.Token | length) == 36'
RTOKEN=$(j .Token); NEWROWS=$(j .RowsNew)
expect "and shows a sample of what would change" 201 '[.sample[] | select(.Kind == "new")] | length >= 1'
req GET "/clubs/admin/rno?q=$OIB1" "$ADM"; expect "the dry run changed nothing in our copy" 200 "(.rows | length) == 0 and .status.Listed == $LISTED0"
printf 'Naziv;Mjesto\nKlub;Zagreb\n' > "$TMP/bad.csv"; upload /clubs/admin/rno/dry-run "$TMP/bad.csv" "$ADM"; expectCode "a file without an OIB column is refused (117030)" 406 117030
req POST /clubs/admin/rno/apply "$ADM" '{"Token":"x"}'; expectCode "apply needs the dry run's token (42049)" 406 42049
req POST /clubs/admin/rno/apply "$ADM" "{\"Token\":\"$RTOKEN\"}"; expect "apply: the new rows are in" 201 ".RowsNew == $NEWROWS and .RowsTotal == 17 and (.AppliedAt | length) > 0"
req POST /clubs/admin/rno/apply "$ADM" "{\"Token\":\"$RTOKEN\"}"; expectCode "a load is applied once (117031)" 406 117031
req GET "/clubs/admin/rno?q=$OIB1" "$ADM"; expect "the register shows the date of the last load, and the row is found by OIB" 200 '(.status.LastAppliedAt | length) > 0 and .status.Listed >= 17 and (.rows | length) == 1 and .rows[0].Status == "listed" and .rows[0].LegalFormKey == "udruga" and (.loads | length) >= 1'
upload /clubs/admin/rno/dry-run "$TMP/rno.csv" "$ADM"; expect "the same file again: nothing new, nothing changed" 201 '.RowsNew == 0 and .RowsChanged == 0 and .RowsSame == 17 and .RowsGone == 0'
sed -e "s/Nogometni klub E7 $RUN/NK E7 $RUN preimenovan/" -e '2d' "$TMP/rno.csv" > "$TMP/rno2.csv"; echo "2;$OIB3;Novi klub E7 $RUN;;;Split;Udruga" >> "$TMP/rno2.csv"
upload /clubs/admin/rno/dry-run "$TMP/rno2.csv" "$ADM"; expect "a changed file: 1 new, 1 changed, 1 gone (not applied)" 201 '.RowsNew == 1 and .RowsChanged == 1 and .RowsGone == 1 and ([.sample[] | select(.Kind == "changed")][0].OldName | test("Nogometni klub E7"))'
req GET "/admin/actions?targetType=rno&limit=20" "$ADM"; expect "the loads are in the audit (rno.dry-run, rno.apply, the refused ones too)" 200 '([.rows[] | select(.Action == "rno.apply" and .Result == 1)] | length) >= 1 and ([.rows[] | select(.Action == "rno.apply" and .Result == 0)] | length) >= 1 and ([.rows[] | select(.Action == "rno.dry-run")] | length) >= 3'

echo "== 2. the lookup by OIB"
req GET "/club-requests/lookup/$OIB1" ""; [ "$STATUS" = 401 ] && ok "the lookup needs an account (401)" || no "lookup without a session"
req GET "/club-requests/lookup/$BAD" "$PRES"; expectCode "a wrong OIB checksum is refused (42034)" 406 42034
req GET "/club-requests/lookup/$OIB1" "$PRES"; expect "found: the name, the RNO number, the address and the legal form fill the form" 200 ".Found == 1 and .Name == \"Nogometni klub E7 $RUN\" and .RnoNumber == \"9$RUN\" and .Address == \"Probna ulica 7\" and .City == \"Zagreb\" and .LegalFormKey == \"udruga\""
req GET "/club-requests/lookup/$OIB2" "$PRES"; expect "not found: the fields are typed by hand" 200 '.Found == 0 and .Name == "" and .LegalFormKey == null'
for i in 1 2 3 4 5 6 7 8 9 10; do req GET "/club-requests/lookup/$OIB2" "$ZNAT"; done; [ "$STATUS" = 200 ] && ok "ten lookups a minute from one account" || no "the tenth lookup"
req GET "/club-requests/lookup/$OIB2" "$ZNAT"; expectCode "the eleventh is refused (429, 117032)" 429 117032
req GET "/club-requests/lookup/$OIB2" "$DRUGI"; expect "another account is not affected" 200 '.Found == 0'

echo "== 3. the request, and its status"
R1="{\"Oib\":\"$OIB1\",\"LegalName\":\"Nogometni klub E7 $RUN\",\"ShortName\":\"E7 $RUN NK\",\"Address\":\"Probna ulica 7\",\"PostalCode\":\"10000\",\"City\":\"Zagreb\",\"RnoNumber\":\"9$RUN\",\"LegalForm\":\"udruga\",\"InVat\":0,\"ProfitTaxPayer\":0,\"Bookkeeping\":\"single\",\"FoundedYear\":1998"
req POST /club-requests "" "$R1,\"RoleClaimed\":\"president\"}"; [ "$STATUS" = 401 ] && ok "a request needs an account (401)" || no "request without a session"
req POST /club-requests "$PRES" "$R1,\"RoleClaimed\":\"coach\"}"; expectCode "the asker holds a board role (42042)" 406 42042
req POST /club-requests "$PRES" "$(echo "$R1" | sed "s/$OIB1/$BAD/"),\"RoleClaimed\":\"president\"}"; expectCode "a wrong check digit is refused here too (42034)" 406 42034
req POST /club-requests "$PRES" "$(echo "$R1" | sed 's/,"FoundedYear":1998//'),\"RoleClaimed\":\"president\"}"; expectCode "the tax profile is asked whole: the founding year (42018)" 406 42018
req POST /club-requests "$PRES" "$R1,\"RoleClaimed\":\"president\"}"; expect "the request is sent" 201 '.RequestID > 0 and .Status == "open" and .InRegistry == 1'; Q1=$(j .RequestID)
req GET /club-requests "$PRES"; expect "the asker sees it: waiting" 200 "(.requests | length) == 1 and .requests[0].RequestID == $Q1 and .requests[0].Status == \"open\" and .requests[0].ClubID == null"
req GET /clubs "$PRES"; expect "and has no club yet" 200 '(.clubs | length) == 0'
req GET /club-requests "$DRUGI"; expect "nobody else sees it" 200 '(.requests | length) == 0'
req POST /club-requests "$DRUGI" "$R1,\"RoleClaimed\":\"treasurer\",\"PresidentEmail\":\"x@example.com\"}"; expectCode "a second request while one waits is refused (117022)" 406 117022
req GET "/club-requests/lookup/$OIB1" "$DRUGI"; expectCode "and so is the lookup (117022)" 406 117022

echo "== 4. our admin: the register beside the typed data; approval needs the signed DPA"
req GET /clubs/admin/requests "$PRES"; [ "$STATUS" = 403 ] && ok "only our admin lists the requests (403)" || no "a user listed requests"
req GET "/clubs/admin/requests?status=open" "$ADM"; expect "the request is in the list: in the register, no DPA yet" 200 "[.rows[] | select(.RequestID == $Q1 and .InRegistry == 1 and .HasDpa == 0 and .RoleClaimed == \"president\" and .AskerEmail == \"$(E pres)\")] | length == 1"
req GET "/clubs/admin/requests/$Q1" "$ADM"; expect "the request: what was typed, and the register's row beside it" 200 ".request.LegalName == \"Nogometni klub E7 $RUN\" and .request.ClubStatus == \"requested\" and .registry.Name == \"Nogometni klub E7 $RUN\" and .registry.RnoNumber == \"9$RUN\" and .registry.Status == \"listed\" and (.contracts | length) == 0"
C1=$(j .request.ClubID)
req POST "/clubs/admin/requests/$Q1/approve" "$PRES"; [ "$STATUS" = 403 ] && ok "the asker cannot approve it (403)" || no "the asker approved"
req POST "/clubs/admin/requests/$Q1/approve" "$ADM"; expectCode "our admin's approval needs the password again (46901; task 32)" 406 46901
req POST "/clubs/admin/requests/$Q1/approve" "$ADM" "{\"Password\":\"$PW\"}"; expectCode "approval without the DPA is refused (117024)" 406 117024
req PUT "/clubs/admin/$C1/status" "$ADM" "{\"Status\":\"setup\",\"Password\":\"$PW\"}"; expectCode "and the status switch is no way round it (117008)" 406 117008
req POST "/clubs/admin/$C1/contracts" "$ADM" "{\"Kind\":\"dpa\",\"Status\":\"signed\",\"SignedOn\":\"$(date +%Y-%m-%d)\",\"SignedByName\":\"Petra E2E\"}"; K1=$(j .ContractID)
req POST "/clubs/admin/requests/$Q1/approve" "$ADM" "{\"Password\":\"$PW\"}"; expectCode "a signed record without its PDF is not enough (117024)" 406 117024
PDF; STATUS=$(curl -s -o "$TMP/up.json" -w '%{http_code}' -X POST "$API/clubs/admin/contracts/$K1/file" -H "Authorization: Bearer $ADM" -F "file=@$TMP/dpa.pdf;type=application/pdf"); BODY=$(cat "$TMP/up.json"); expect "the signed DPA's PDF is on the contract record" 201 '.Stored == 1'
req POST "/clubs/admin/requests/$Q1/approve" "$ADM" "{\"Password\":\"$PW\"}"; expect "approved: the club is setup, the asker is its president" 201 ".ClubID == $C1 and .Status == \"setup\" and .Role == \"president\" and .President == \"asker\""
req POST "/clubs/admin/requests/$Q1/approve" "$ADM" "{\"Password\":\"$PW\"}"; expectCode "a request is decided once (117023)" 406 117023
req GET /clubs "$PRES"; expect "the asker has the club and the role" 200 "(.clubs | length) == 1 and .clubs[0].ClubID == $C1 and .clubs[0].Status == \"setup\" and .clubs[0].Roles == \"president\""
req GET /club-requests "$PRES"; expect "and sees the request as approved" 200 ".requests[0].Status == \"approved\" and .requests[0].ClubID == $C1 and .requests[0].ClubStatus == \"setup\""
req GET /notifications "$PRES"; expect "with an alert" 200 '[.. | objects | select(.Type? == "club_request_approved")] | length == 1'
grep -q "kind=club_request_approved" "$LOG" && ok "and a mail (logged only)" || { STATUS=""; BODY=""; no "no approval mail in the log"; }
req POST /club-requests "$DRUGI" "$R1,\"RoleClaimed\":\"treasurer\",\"PresidentEmail\":\"x@example.com\"}"; expectCode "a second request for the same OIB is refused: ask your president (117021)" 406 117021
req GET "/club-requests/lookup/$OIB1" "$DRUGI"; expectCode "and the lookup says the same (117021)" 406 117021
req GET "/admin/actions?targetType=club-request&targetID=$Q1&limit=20" "$ADM"
expect "the approval is in the audit, with its refusals" 200 '([.rows[] | select(.Action == "club-request.approve" and .Result == 1)] | length) == 1 and ([.rows[] | select(.Action == "club-request.approve" and .Result == 0)] | length) == 4 and ([.rows[] | select(.Action == "club-request.view")] | length) == 1'

echo "== 5. a secretary asks (not in the register): the president is invited; a refusal has a reason"
R2="{\"Oib\":\"$OIB2\",\"LegalName\":\"Kosarkaski klub E7 $RUN d.o.o.\",\"ShortName\":\"E7 $RUN NK\",\"City\":\"Split\",\"LegalForm\":\"doo\",\"InVat\":1,\"ProfitTaxPayer\":1,\"Bookkeeping\":\"double\",\"FoundedYear\":2015,\"RoleClaimed\":\"secretary\""
req POST /club-requests "$TAJ" "$R2}"; expectCode "a secretary names the president's e-mail (42043)" 406 42043
req POST /club-requests "$TAJ" "$R2,\"PresidentEmail\":\"$(E novipres)\",\"PresidentName\":\"Nada\"}"; expect "the request of a club that is not in the register (typed by hand)" 201 '.Status == "open" and .InRegistry == 0'; Q2=$(j .RequestID)
req GET "/clubs/admin/requests/$Q2" "$ADM"; expect "our admin sees no register row beside it, and the same short name got its own address" 200 ".registry == null and .request.InRegistry == 0 and .request.PresidentEmail == \"$(E novipres)\" and (.request.Slug | test(\"-2\$\"))"; C2=$(j .request.ClubID)
dpa "$C2"; req POST "/clubs/admin/requests/$Q2/approve" "$ADM" "{\"Password\":\"$PW\"}"; expect "approved: the asker is the secretary, the president is invited by e-mail" 201 '.Status == "setup" and .Role == "secretary" and .President.Result == "invited"'
req GET /clubs "$TAJ"; expect "the secretary has the role" 200 "(.clubs | length) == 1 and .clubs[0].Roles == \"secretary\""
[ -n "$(lastLink club_role_invite invite)" ] && ok "the president's invitation link is in the log only" || { STATUS=""; BODY=""; no "no president link"; }
req POST /club-requests "$DRUGI" "{\"Oib\":\"$OIB3\",\"LegalName\":\"Klub za odbiti $RUN\",\"LegalForm\":\"udruga\",\"InVat\":0,\"ProfitTaxPayer\":0,\"Bookkeeping\":\"single\",\"FoundedYear\":2020,\"RoleClaimed\":\"president\"}"; Q3=$(j .RequestID)
req POST "/clubs/admin/requests/$Q3/refuse" "$ADM" '{"Reason":" "}'; expectCode "a refusal needs a reason (42044)" 406 42044
req POST "/clubs/admin/requests/$Q3/refuse" "$ADM" '{"Reason":"Niste upisani kao osoba ovlastena za zastupanje."}'; expect "refused with a reason" 201 '.Status == "refused"'
req GET /club-requests "$DRUGI"; expect "the asker reads the reason" 200 '.requests[0].Status == "refused" and (.requests[0].RefuseReason | test("ovlastena"))'
req GET "/club-requests/lookup/$OIB3" "$DRUGI"; expect "and the same OIB may ask again" 200 '.Found == 0'
N=$($Q -N -e "SELECT COUNT(*) FROM Clubs WHERE Oib='$OIB3'"); [ "$N" = "0" ] && ok "the refused club's row is gone" || { STATUS=""; BODY="$N"; no "refused club still there"; }

echo "== 6. the tax profile and what it switches"
req GET "/clubs/$C1" "$PRES"; expect "the plain case: books offered, no notice" 200 '.tax.PlainCase == 1 and .tax.OffersBooks == 1 and .tax.FiscalNotice == 0 and .club.FoundedYear == 1998'
req PUT "/clubs/$C1" "$PRES" '{"Bookkeeping":"double"}'; req GET "/clubs/$C1" "$PRES"; expect "double-entry bookkeeping: no books offered" 200 '.tax.PlainCase == 1 and .tax.OffersBooks == 0 and .tax.FiscalNotice == 0'
req PUT "/clubs/$C1" "$PRES" '{"Bookkeeping":"single","InVat":1}'; req GET "/clubs/$C1" "$PRES"; expect "in VAT: every money screen carries the notice" 200 '.tax.PlainCase == 0 and .tax.OffersBooks == 1 and .tax.FiscalNotice == 1'
req PUT "/clubs/$C1" "$PRES" '{"InVat":0}'
req GET "/clubs/$C2" "$TAJ"; expect "a d.o.o. in VAT with double-entry books: the notice, no books" 200 '.tax.PlainCase == 0 and .tax.OffersBooks == 0 and .tax.FiscalNotice == 1'

echo "== 7. the checklist, the club data, and go active"
req GET "/clubs/$C1/checklist" "$DRUGI"; expectCode "the checklist is the board's (403, 117001)" 403 117001
req GET "/clubs/$C1/checklist" "$PRES"
expect "the checklist: the request, the tax profile and the DPA are green; club data and the board are not" 200 '.Status == "setup" and .CanGoActive == 0 and .MayGoActive == 1 and .Blocking == 4 and (.lines | length) == 11 and ([.lines[] | select(.State == "done") | .Key] == ["request","taxProfile","dpa"]) and ([.lines[] | select(.Key == "clubData")][0].Missing == "bankAccount,section,contactEmail") and ([.lines[] | select(.Key == "board")][0].Missing == "safeguarding")'
expect "every line is built now (task 12 built fees: optional, to do until a plan exists), none blocks for a task; structure and members (task 08) are to do" 200 '([.lines[] | select(.State == "later")] | length == 0) and ([.lines[] | select(.Key == "fees")][0] | .Task == 0 and .Required == 0 and .Done == 0) and ([.lines[] | select(.Key == "preview")][0].State == "todo") and ([.lines[] | select(.Key == "structure")][0].Missing == "season,group") and ([.lines[] | select(.Key == "members")][0].State == "todo")'
req POST "/clubs/$C1/go-active" "$PRES"; expectCode "go active is refused while a ● line is not green (117025)" 406 117025
req PUT "/clubs/admin/$C1/status" "$ADM" "{\"Status\":\"active\",\"Password\":\"$PW\"}"; expectCode "for our admin too (117025)" 406 117025
req POST "/clubs/$C1/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":36}'; expectCode "a medical interval is at most 24 months (42046)" 406 42046
req POST "/clubs/$C1/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; expect "a sport with its medical interval (12 months)" 201 '.SectionID > 0'; S1=$(j .SectionID)
req POST "/clubs/$C1/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":24}'; expectCode "the same sport twice is refused (117028)" 406 117028
req PUT "/clubs/$C1/sections/$S1" "$PRES" '{"Sport":"Nogomet","MedicalMonths":6}'; expect "a shorter interval" 200 ".SectionID == $S1"
req PUT "/clubs/$C2/sections/$S1" "$TAJ" '{"Sport":"Kosarka","MedicalMonths":12}'; expectCode "another club's section id is refused (117019)" 406 117019
req POST "/clubs/$C1/places" "$PRES" '{"Name":"Glavno igraliste","Address":"Probna ulica 7","Kind":"field"}'; expect "a place: a field" 201 '.PlaceID > 0'
req POST "/clubs/$C1/places" "$PRES" '{"Name":"Dvorana","Kind":"pool"}'; expectCode "an unknown kind is refused (42047)" 406 42047
req POST "/clubs/$C1/places" "$PRES" '{"Name":"Skolska dvorana","Kind":"hall"}'; expect "and a hall" 201 '.PlaceID > 0'
req PUT "/clubs/$C1" "$PRES" "{\"LegalName\":\"NOGOMETNI KLUB E7 $RUN\",\"RegistryNumber\":\"21001234\",\"ActivityCode\":\"9312\",\"ContactEmail\":\"klub$RUN@example.com\"}"; expect "the name as at the bank, the Registar udruga number, the activity code, the contact" 200 ".ClubID == $C1"
req POST "/clubs/$C1/bank-accounts" "$PRES" "{\"Iban\":\"$IBAN\",\"IsDefault\":1,\"Password\":\"$PW\"}"; expect "the IBAN (behind the step-up)" 201 '.BankAccountID > 0'
req PUT "/clubs/$C1/safeguarding" "$PRES" "{\"UserID\":$(uidOf drugi),\"Password\":\"$PW\"}"; expectCode "the safeguarding contact must hold a role in the club (117027)" 406 117027
req PUT "/clubs/$C2/safeguarding" "$TAJ" "{\"UserID\":$(uidOf taj),\"Password\":\"$PW\"}"; expectCode "and only the president names them (403, 117002)" 403 117002
req GET "/clubs/$C1/checklist" "$PRES"; expect "three lines left: the board (the safeguarding contact), the structure and the members" 200 '.Blocking == 3 and .CanGoActive == 0 and ([.lines[] | select(.Key == "clubData")][0].State == "done")'
req PUT "/clubs/$C1/safeguarding" "$PRES" "{\"UserID\":$(uidOf pres)}"; expectCode "naming the safeguarding contact needs the password (46901; task 32)" 406 46901
req PUT "/clubs/$C1/safeguarding" "$PRES" "{\"UserID\":$(uidOf pres),\"Password\":\"$PW\"}"; expect "the safeguarding contact is named" 200 ".SafeguardingUserID == $(uidOf pres) and (.SafeguardingName | test(\"Petra\"))"
req GET "/clubs/$C1" "$PRES"; expect "the club's data reads back: sections, places, the numbers, the contact" 200 '(.sections | length) == 1 and .sections[0].MedicalMonths == 6 and (.places | length) == 2 and .club.RegistryNumber == "21001234" and .club.ActivityCode == "9312" and (.club.LegalName | test("^NOGOMETNI")) and (.club.SafeguardingName | test("Petra"))'
req GET "/clubs/$C1/checklist" "$PRES"; expect "the board is green; the structure and the members are left (task 08)" 200 '.Blocking == 2 and .CanGoActive == 0 and ([.lines[] | select(.Key == "board")][0].State == "done")'
SEC1=$(echo "$BODY" >/dev/null; req GET "/clubs/$C1" "$PRES"; j '.sections[0].SectionID')
req POST "/clubs/$C1/seasons" "$PRES" '{"Name":"2026/27","StartDate":"2026-08-01","EndDate":"2027-07-31"}'; expect "the first season (current by itself)" 201 '.SeasonID > 0 and .IsCurrent == 1'
req POST "/clubs/$C1/groups" "$PRES" "{\"Name\":\"U11\",\"SectionID\":$SEC1,\"BornFrom\":\"2015-01-01\",\"BornTo\":\"2016-12-31\",\"TakesNewMembers\":1}"; expect "a group in it" 201 '.GroupID > 0'
req GET "/clubs/$C1/checklist" "$PRES"; expect "the structure is green; the members line is left" 200 '.Blocking == 1 and ([.lines[] | select(.Key == "structure")][0].State == "done")'
req POST "/clubs/$C1/members" "$PRES" '{"Name":"Prvi","Surname":"Clan"}'; expect "the first member" 201 '.MemberNo == 1'
req GET "/clubs/$C1/checklist" "$PRES"; expect "every ● line that can be checked is green" 200 '.Blocking == 0 and .CanGoActive == 1'
req GET "/clubs/admin/$C1/checklist" "$ADM"; expect "our admin sees the same checklist" 200 '.Blocking == 0 and .CanGoActive == 1 and .MayGoActive == 1 and (.lines | length) == 11'
N=$($Q -N -e "SELECT COUNT(*) FROM MailLog WHERE Kind NOT IN ('verify_email','club_request_approved','club_request_refused','club_role_invite','club_role_added') AND DateLC >= FROM_UNIXTIME($RUN)" 2>/dev/null || echo 0)
[ "${N:-0}" = "0" ] && ok "nothing was sent to anybody but the board while in setup" || { STATUS=""; BODY="$N"; no "mail in setup"; }
req POST "/clubs/$C1/go-active" "$PRES"; expect "the president goes active" 201 '.Status == "active" and .OldStatus == "setup"'
req POST "/clubs/$C1/go-active" "$PRES"; expectCode "only from setup (117026)" 406 117026
req GET "/clubs/$C1/checklist" "$PRES"; expect "the last line is green" 200 '.Status == "active" and ([.lines[] | select(.Key == "active")][0].State == "done")'
req GET "/admin/actions?targetType=club&targetID=$C1&limit=50" "$ADM"
expect "go active is in the audit: done once, refused twice by the president and once for our admin" 200 '([.rows[] | select(.Action == "club.go-active" and .Result == 1)] | length) == 1 and ([.rows[] | select(.Action == "club.go-active" and .Result == 0)] | length) == 2 and ([.rows[] | select(.Action == "club.status" and .Result == 0)] | length) == 2'
req POST "/clubs/$C2/go-active" "$TAJ"; expectCode "a secretary does not go active (403, 117002)" 403 117002

echo "== 8. no proc errors"
N=$($Q -N -e "SELECT COUNT(*) FROM Log4Procedures"); [ "$N" = "0" ] && ok "Log4Procedures is empty" || { STATUS=""; BODY=$($Q -N -e "SELECT Log FROM Log4Procedures LIMIT 5"); no "proc errors ($N)"; }

echo
echo "== $PASSES passed, $FAILS failed"
[ "$FAILS" = "0" ]
