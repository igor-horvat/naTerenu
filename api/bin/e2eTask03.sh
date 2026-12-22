#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 03 (docs/PLAN.md §2.1, §2.5, §11; tasks/03-*): what the console
# does, through the API. Our admin creates a club (the OIB's check digit) with the president's
# invitation; the president signs up from the link and sees only their clubs; the status switch
# is in the audit; a bank account (the IBAN) only after the password step-up; the secretary
# invites a coach for a group and cannot give a board role; a treasurer gives no role; CHANGING
# THE PRESIDENT -- giving the role, taking one away -- only after the step-up, for the club's
# president and for our admin alike.
#
#   bash bin/e2eTask03.sh        # the API running locally on 5190 (npm run start:dev)
#
# * The CODE PROFILE ONLY, and only with MAIL_SEND=0: it reads the mailed links from the API's
#   log and the database (as bin/e2eTask02.sh, whose helpers these are).
# * It WRITES to the local database: accounts e2e3-<run>-*@example.com (one made our admin by
#   SQL), one club "E3 <run>" with a season, a section and two groups. Run it on a scratch or
#   demo database.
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
E(){ echo "e2e3-$RUN-$1@example.com"; }

# Since task 07 a club goes active only when the onboarding checklist's ● lines are green (117025; ClubChecklistState);
# since task 08 that includes a current season with a group, and a member.
# ready CLUB fills what this run has not made yet, by SQL, and unready CLUB takes its own rows away again after the switch.
ready(){ $Q -e "UPDATE Clubs SET FoundedYear = IFNULL(FoundedYear, 2000), Address = IF(Address = '', 'Probna 1', Address), City = IF(City = '', 'Zagreb', City),
          ContactEmail = IF(ContactEmail = '', 'klub@example.com', ContactEmail),
          SafeguardingUserID = IFNULL(SafeguardingUserID, (SELECT UserID FROM ClubRoles WHERE ClubID = $1 AND Active = 1 ORDER BY ClubRoleID LIMIT 1)) WHERE ClubID = $1;
       INSERT INTO ClubBankAccounts (ClubID, Iban, BankName) SELECT $1, 'HR0000000000000000000', 'e2e-ready' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM ClubBankAccounts WHERE ClubID = $1 AND Active = 1);
       INSERT INTO Sections (ClubID, SportID, Sport) SELECT $1, (SELECT SportID FROM Sports WHERE Code = 'ostalo'), 'e2e-ready' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM Sections WHERE ClubID = $1 AND Active = 1);
       INSERT INTO ClubContracts (ClubID, Kind, Status, SignedOn, Notes, FileS3Key) SELECT $1, 'dpa', 'signed', CURDATE(), 'e2e-ready', 'contracts/0/e2e-ready.pdf' FROM DUAL
          WHERE NOT EXISTS (SELECT 1 FROM ClubContracts WHERE ClubID = $1 AND Kind = 'dpa' AND Status = 'signed' AND FileS3Key IS NOT NULL);
       INSERT INTO Seasons (ClubID, Name, StartDate, EndDate, IsCurrent) SELECT $1, 'e2e-ready', '2026-08-01', '2027-07-31', 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM Seasons WHERE ClubID = $1 AND IsCurrent = 1);
       INSERT INTO ClubGroups (ClubID, SeasonID, SectionID, Name) SELECT $1, (SELECT SeasonID FROM Seasons WHERE ClubID = $1 AND IsCurrent = 1 LIMIT 1), (SELECT SectionID FROM Sections WHERE ClubID = $1 AND Active = 1 LIMIT 1), 'e2e-ready' FROM DUAL
          WHERE NOT EXISTS (SELECT 1 FROM ClubGroups g INNER JOIN Seasons s ON s.SeasonID = g.SeasonID WHERE g.ClubID = $1 AND g.Active = 1 AND s.IsCurrent = 1);
       INSERT INTO ClubMembers (ClubID, MemberNo, Name, Surname) SELECT $1, 999999, 'e2e-ready', '' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM ClubMembers WHERE ClubID = $1 AND LeftDate IS NULL);"; }
unready(){ $Q -e "DELETE FROM ClubMembers WHERE ClubID = $1 AND Name = 'e2e-ready'; DELETE FROM ClubGroups WHERE ClubID = $1 AND Name = 'e2e-ready'; DELETE FROM Seasons WHERE ClubID = $1 AND Name = 'e2e-ready';
       DELETE FROM ClubBankAccounts WHERE ClubID = $1 AND BankName = 'e2e-ready'; DELETE FROM Sections WHERE ClubID = $1 AND Sport = 'e2e-ready';
       DELETE FROM ClubContracts WHERE ClubID = $1 AND Notes = 'e2e-ready';"; }

echo "== run $RUN"
$Q -e "DELETE FROM Log4Procedures" 2>/dev/null

echo "== 0. the API, and the accounts"
req GET /check ""; expect "GET /check" 200
account adm Admin; $Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
[ -n "$ADM" ] && ok "our admin (Users.Role 0, set by SQL) signs in" || no "admin"
account taj Tanja; TAJ=$TOKEN; account blag Blanka; BLAG=$TOKEN; account tren Tomo; TREN=$TOKEN; account novi Nikola; NOVI=$TOKEN
[ -n "$TAJ" ] && [ -n "$BLAG" ] && [ -n "$TREN" ] && [ -n "$NOVI" ] && ok "four verified accounts (the future secretary, treasurer, coach, second president)" || no "accounts"

echo "== 1. our admin: a club with its president's invitation"
OIB=$(oib); BAD="${OIB:0:10}$(( (${OIB:10:1} + 1) % 10 ))"
NEW="{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E3 $RUN\",\"ShortName\":\"E3 $RUN\",\"City\":\"Zagreb\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\""
req POST /clubs/admin "$ADM" "$NEW,\"Oib\":\"$BAD\"}"; expectCode "a wrong OIB check digit is refused (42034)" 406 42034
req POST /clubs/admin "$TAJ" "$NEW,\"Oib\":\"$OIB\"}"; [ "$STATUS" = 403 ] && ok "only our admin creates a club (403)" || no "a user created a club"
req POST /clubs/admin "$ADM" "{\"LegalName\":\"Nogometni klub E3 $RUN\",\"ShortName\":\"E3 $RUN\",\"PresidentEmail\":\"$(E pres)\",\"Oib\":\"$OIB\"}"; expectCode "our admin creates a club only after the step-up, its password again (46901; task 32)" 406 46901
req POST /clubs/admin "$ADM" "$NEW,\"Oib\":\"$OIB\"}"; expect "our admin creates the club; the president (a new e-mail) is invited; the club starts in setup" 201 '.ClubID > 0 and .Status == "setup" and .President.Result == "invited"'
C=$(j .ClubID)
req POST /clubs/admin "$ADM" "$NEW,\"Oib\":\"$OIB\"}"; expectCode "a second club with that OIB is refused (117013)" 406 117013
PR_TOKEN=$(lastLink club_role_invite invite); [ -n "$PR_TOKEN" ] && ok "the president's link is in the log only" || no "no president link"
inviteSignup "$PR_TOKEN" Petra; expect "the president sets a password on the link -> the role is attached" 201 '.Kind == "club_role" and .Attached == 1'
login "$(E pres)" "$PW" pres; PRES=$TOKEN
req GET /clubs "$PRES"; expect "the president signs in and sees ONLY their club" 200 "(.clubs | length) == 1 and .clubs[0].ClubID == $C and .clubs[0].Roles == \"president\""
req GET "/clubs/1" "$PRES"; expectCode "another club (the demo's) is 'not found' for them (403, 117001)" 403 117001
req GET /clubs/admin/list "$PRES"; [ "$STATUS" = 403 ] && ok "the president cannot list every club (403)" || no "president listed clubs"
req GET "/clubs/admin/list?q=E3%20$RUN" "$ADM"; expect "our admin finds the club by name" 200 "(.rows | length) == 1 and .rows[0].ClubID == $C and .rows[0].HasDpa == 0"

echo "== 2. the status switch, audited; the contract record and the plan"
req PUT "/clubs/admin/$C/status" "$ADM" '{"Status":"paused"}'; expectCode "every status switch needs the step-up (46901; task 32)" 406 46901
req PUT "/clubs/admin/$C/status" "$ADM" "{\"Status\":\"requested\",\"Password\":\"$PW\"}"; expectCode "a step that is not allowed is refused (117008)" 406 117008
req POST "/clubs/admin/$C/contracts" "$ADM" '{"Kind":"dpa","Status":"signed"}'; expectCode "a signed contract needs its date (117006)" 406 117006
req POST "/clubs/admin/$C/contracts" "$ADM" "{\"Kind\":\"dpa\",\"Status\":\"signed\",\"SignedOn\":\"$(date +%Y-%m-%d)\",\"SignedByName\":\"Petra E2E\",\"PlanTerms\":\"besplatno do kraja sezone\"}"
expect "our admin records the signed data processing agreement" 201 '.ContractID > 0'; K=$(j .ContractID)
printf '%%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%%%EOF\n' > "$TMP/dpa.pdf"
STATUS=$(curl -s -o "$TMP/up.json" -w '%{http_code}' -X POST "$API/clubs/admin/contracts/$K/file" -H "Authorization: Bearer $ADM" -F "file=@$TMP/dpa.pdf;type=application/pdf"); BODY=$(cat "$TMP/up.json")
expect "the signed PDF is stored (private)" 201 '.Stored == 1'
STATUS=$(curl -s -o "$TMP/down.pdf" -w '%{http_code}' "$API/clubs/admin/contracts/$K/file" -H "Authorization: Bearer $ADM"); BODY=$(head -c 8 "$TMP/down.pdf")
[ "$STATUS" = 200 ] && [ "$BODY" = "%PDF-1.4" ] && ok "and read back by our admin only" || no "PDF read"
STATUS=$(curl -s -o /dev/null -w '%{http_code}' "$API/clubs/admin/contracts/$K/file" -H "Authorization: Bearer $PRES"); BODY=""; [ "$STATUS" = 403 ] && ok "the president cannot open it (403)" || no "president opened the PDF"
req PUT "/clubs/admin/$C/plan" "$ADM" '{"PlanID":2}'; expectCode "the plan needs the step-up too (46901; task 32)" 406 46901
req PUT "/clubs/admin/$C/plan" "$ADM" "{\"PlanID\":2,\"Password\":\"$PW\"}"; expect "our admin sets the plan (Uprava)" 200 '.PlanID == 2'
req PUT "/clubs/admin/$C/status" "$ADM" "{\"Status\":\"active\",\"Password\":\"$PW\"}"; expectCode "setup -> active waits for the onboarding checklist (117025; task 07)" 406 117025
ready $C; req PUT "/clubs/admin/$C/status" "$ADM" "{\"Status\":\"active\",\"Password\":\"$PW\"}"; unready $C; expect "setup -> active" 200 '.Status == "active" and .OldStatus == "setup"'
req GET "/clubs/admin/$C" "$ADM"; expect "the club's page: active, the DPA on record, one president, never a member" 200 '.club.Status == "active" and (.contracts | length) == 1 and .contracts[0].HasFile == 1 and (.roles | length) == 1 and (has("members") | not)'
req GET "/admin/actions?targetType=club&targetID=$C&limit=50" "$ADM"
expect "the status switch is in the audit (club.status, setup -> active)" 200 '[.rows[] | select(.Action == "club.status" and .Result == 1 and (.Summary | test("setup -> active")))] | length == 1'
expect "and the refused steps too (Result 0: 117008, 117025 and the missing password)" 200 '[.rows[] | select(.Action == "club.status" and .Result == 0)] | length == 3'

echo "== 3. the IBAN only after the password step-up"
IBAN="HR1210010051863000160"
req POST "/clubs/$C/bank-accounts" "$PRES" "{\"Iban\":\"$IBAN\",\"BankName\":\"HNB\",\"IsDefault\":1}"; expectCode "a bank account without the step-up is refused (46901)" 406 46901
req POST "/clubs/$C/bank-accounts" "$PRES" "{\"Iban\":\"$IBAN\",\"Password\":\"Kriva2026x\"}"; expectCode "a wrong password is refused (115658)" 406 115658
req GET "/clubs/$C" "$PRES"; expect "nothing was stored" 200 '(.bankAccounts | length) == 0'
req POST /user/reauth "$PRES" "{\"Password\":\"$PW\"}"; expect "the president confirms the password -> a proof for five minutes" 201 '.ReauthProof != null and .ExpiresInSeconds > 0'; PRES_PROOF=$(j .ReauthProof)
PROOF=$PRES_PROOF; req POST "/clubs/$C/bank-accounts" "$PRES" "{\"Iban\":\"$IBAN\",\"BankName\":\"HNB\",\"HolderName\":\"Nogometni klub E3 $RUN\",\"OpeningBalance\":125000,\"IsDefault\":1}"; PROOF=""
expect "with the proof the IBAN is stored" 201 '.BankAccountID > 0'; BA=$(j .BankAccountID)
req PUT "/clubs/$C/bank-accounts/$BA" "$PRES" "{\"Iban\":\"HR4323600001101234565\"}"; expectCode "changing it needs the step-up again (46901)" 406 46901
PROOF=$PRES_PROOF; req PUT "/clubs/$C/bank-accounts/$BA" "$TAJ" "{\"Iban\":\"HR4323600001101234565\"}"; PROOF=""; expectCode "the president's proof is no use to another account (46902)" 406 46902
req GET "/clubs/$C" "$PRES"; expect "the president reads the account back" 200 "(.bankAccounts | length) == 1 and .bankAccounts[0].Iban == \"$IBAN\" and .bankAccounts[0].IsDefault == 1"

echo "== 4. roles: who may give which"
$Q -e "INSERT INTO Seasons (ClubID, Name, StartDate, EndDate, IsCurrent) VALUES ($C, '2026/27', '2026-08-01', '2027-07-31', 1);
       INSERT INTO Sections (ClubID, SportID, Sport) VALUES ($C, (SELECT SportID FROM Sports WHERE Code = 'nogomet'), 'Nogomet');
       INSERT INTO ClubGroups (ClubID, SeasonID, SectionID, Name) SELECT $C, (SELECT SeasonID FROM Seasons WHERE ClubID=$C), (SELECT SectionID FROM Sections WHERE ClubID=$C), n FROM (SELECT 'U9' n UNION ALL SELECT 'U11') t;"
G1=$($Q -N -e "SELECT GroupID FROM ClubGroups WHERE ClubID=$C AND Name='U9'"); G2=$($Q -N -e "SELECT GroupID FROM ClubGroups WHERE ClubID=$C AND Name='U11'")
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\"}"; expectCode "the secretary's role needs the president's password again (46901; task 32: OIBs, medical certificates)" 406 46901
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\"}"; expectCode "so does the treasurer's (46901: the money)" 406 46901
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"; expect "the president gives the secretary's role (a verified account: at once, no password)" 201 '.Result == "added"'
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"; expect "and the treasurer's" 201 '.Result == "added"'
req POST "/clubs/$C/roles/invite" "$TAJ" "{\"Email\":\"$(E tren)\",\"Role\":\"coach\",\"GroupIDs\":[$G1]}"; expect "the secretary invites a coach for a group" 201 ".Result == \"added\" and .Role == \"coach\" and .GroupIDs == \"$G1\""
req POST "/clubs/$C/roles/invite" "$TAJ" "{\"Email\":\"$(E novi)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"; expectCode "the secretary cannot give a board role (403, 117002)" 403 117002
req POST "/clubs/$C/roles/invite" "$TAJ" "{\"Email\":\"$(E novi)\",\"Role\":\"president\",\"Password\":\"$PW\"}"; expectCode "nor the president's, password or not (403, 117002)" 403 117002
req POST "/clubs/$C/roles/invite" "$BLAG" "{\"Email\":\"$(E novi)\",\"Role\":\"coach\",\"GroupIDs\":[$G1]}"; expectCode "a treasurer gives no role at all (403, 117002)" 403 117002
req POST "/clubs/$C/roles/invite" "$TREN" "{\"Email\":\"$(E novi)\",\"Role\":\"coach\",\"GroupIDs\":[$G1]}"; expectCode "nor does a coach (403, 117002)" 403 117002
req GET "/clubs/$C/roles" "$TAJ"; expect "the secretary reads the club's people: four roles" 200 '(.roles | length) == 4'
CR=$(j '.roles[] | select(.Role == "coach") | .ClubRoleID'); PR=$(j '.roles[] | select(.Role == "president") | .ClubRoleID'); TR=$(j '.roles[] | select(.Role == "treasurer") | .ClubRoleID')
req GET "/clubs/$C/roles" "$TREN"; expectCode "a coach cannot (the board only; 403)" 403 117002
req PUT "/clubs/roles/$CR/groups" "$TAJ" "{\"GroupIDs\":[$G1,$G2]}"; expect "the secretary changes the coach's groups" 200 ".GroupIDs == \"$G1,$G2\""
req DELETE "/clubs/roles/$TR" "$TAJ"; expectCode "the secretary cannot take the treasurer's role away (403, 117002)" 403 117002
req GET /clubs "$TREN"; expect "the coach has the club, as a coach only (the console shows the 'open the app' page)" 200 "(.clubs | length) == 1 and .clubs[0].Roles == \"coach\""

echo "== 5. changing the president needs the step-up"
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E novi)\",\"Role\":\"president\"}"; expectCode "giving the president's role without the step-up is refused (46901)" 406 46901
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E novi)\",\"Role\":\"president\",\"Password\":\"Kriva2026x\"}"; expectCode "a wrong password too (115658)" 406 115658
req GET "/clubs/$C/roles" "$PRES"; expect "still one president" 200 '[.roles[] | select(.Role == "president")] | length == 1'
PROOF=$PRES_PROOF; req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E novi)\",\"Role\":\"president\"}"; PROOF=""; expect "with the proof the second president is added" 201 '.Result == "added" and .Role == "president"'
req GET "/clubs/$C/roles" "$PRES"; PR2=$(j "[.roles[] | select(.Role == \"president\" and .ClubRoleID != $PR)][0].ClubRoleID")
req DELETE "/clubs/roles/$PR2" "$TAJ"; expectCode "the secretary cannot remove a president, and is not asked for a password (403, 117002)" 403 117002
req DELETE "/clubs/roles/$PR2" "$PRES"; expectCode "taking a president's role away without the step-up is refused (46901)" 406 46901
PROOF="not-a-proof"; req DELETE "/clubs/roles/$PR2" "$PRES"; PROOF=""; expectCode "a proof that is not one is refused (46902)" 406 46902
req GET "/clubs/$C/roles" "$PRES"; expect "both presidents still there" 200 '[.roles[] | select(.Role == "president")] | length == 2'
req DELETE "/clubs/roles/$CR" "$TAJ"; expect "a coach's role needs no password" 200 '.Role == "coach"'
PROOF=$PRES_PROOF; req DELETE "/clubs/roles/$PR2" "$PRES"; PROOF=""; expect "with the proof the president's role is taken away" 200 '.Role == "president" and .StillInClub == 0'
PROOF=$PRES_PROOF; req DELETE "/clubs/roles/$PR" "$PRES"; PROOF=""; expectCode "the LAST president cannot go, proof or not (117015)" 406 117015

echo "== 6. our admin and the president's role"
req POST "/clubs/admin/$C/roles/invite" "$ADM" "{\"Email\":\"$(E novi)\",\"Role\":\"president\"}"; expectCode "our admin gives a president's role only after the step-up (46901)" 406 46901
req POST "/clubs/admin/$C/roles/invite" "$ADM" "{\"Email\":\"$(E novi)\",\"Role\":\"secretary\"}"; expectCode "a secretary's too, since task 32 (OIBs, medical certificates: 46901)" 406 46901
req POST "/clubs/admin/$C/roles/invite" "$ADM" "{\"Email\":\"$(E novi)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"; expect "with the password in the body the secretary is added" 201 '.Result == "added"'
req POST /user/reauth "$ADM" "{\"Password\":\"$PW\"}"; ADM_PROOF=$(j '.ReauthProof // empty')
PROOF=$ADM_PROOF; req POST "/clubs/admin/$C/roles/invite" "$ADM" "{\"Email\":\"$(E novi)\",\"Role\":\"president\"}"; PROOF=""; expect "with the proof our admin adds a president" 201 '.Result == "added"'
req GET "/clubs/admin/$C" "$ADM"; PR3=$(j "[.roles[] | select(.Role == \"president\" and .ClubRoleID != $PR)][0].ClubRoleID")
req DELETE "/clubs/admin/roles/$PR3" "$ADM"; expectCode "our admin removes a president only after the step-up (46901)" 406 46901
PROOF=$ADM_PROOF; req DELETE "/clubs/admin/roles/$PR3" "$ADM"; PROOF=""; expect "with the proof it goes" 200 '.Role == "president"'
req GET "/admin/actions?targetType=club&limit=100" "$ADM"
expect "the refused grants and president changes are in the audit (club.role-invite / club.president, Result 0)" 200 '([.rows[] | select(.Action == "club.role-invite" and .Result == 0)] | length >= 2) and ([.rows[] | select(.Action == "club.president" and .Result == 0)] | length >= 1)'
req GET "/user/admin/$(uidOf novi)" "$ADM"; expect "the user's page: club roles (one row per role; the ended president's too) and children" 200 "([.clubs[] | select(.ClubID == $C)] | length) == 2 and ([.clubs[] | select(.ClubID == $C and .Role == \"president\" and .Active == 0)] | length) == 1 and (.children | type) == \"array\""

echo "== 7. no proc errors"
N=$($Q -N -e "SELECT COUNT(*) FROM Log4Procedures"); [ "$N" = "0" ] && ok "Log4Procedures is empty" || { STATUS=""; BODY=$($Q -N -e "SELECT Log FROM Log4Procedures LIMIT 5"); no "proc errors ($N)"; }

echo
echo "== $PASSES passed, $FAILS failed"
[ "$FAILS" = "0" ]
