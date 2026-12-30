#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 02 (docs/PLAN.md §11; tasks/02-*): sign-up -> verify ->
# login -> refresh -> forgot / new password; a mother adds two children and invites the father
# to both and a grandmother to one as helper; they accept; the grandmother sees only that child
# and cannot invite; the father cannot remove the mother; the levels, the limit of 6, an
# existing account that confirms, a child's own account only from 16; our admin creates a club
# with the president's e-mail; the president accepts, invites a secretary and (the secretary) a
# coach for one group; the coach sets the active club; a coach of club A gets 403 on club B; a
# closed club refuses a write, a paused one too, a club in setup sends nothing to parents; the
# contract's PDF, the plan gate, the console, export, erase and the reminder queue.
#
#   bash bin/e2eTask02.sh        # the API running locally on 5190 (npm run start:dev)
#
# * The CODE PROFILE ONLY, and only with MAIL_SEND=0: it reads the mailed links from the
#   API's log (the code profile logs a suppressed mail's links) and the database.
# * It WRITES to the local database: accounts e2e-<run>-*@example.com (one made our admin by
#   SQL, one erased), their children, two clubs "E2E <run> A / B" (one closed), a contract with
#   a small PDF under api/uploads/. Run it on a scratch or demo database.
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
E(){ echo "e2e-$RUN-$1@example.com"; }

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

echo "== 0. the API"
req GET /check ""; expect "GET /check" 200
STATUS=$(curl -s -o "$TMP/docs.html" -w '%{http_code}' "$API/docs"); BODY=$(head -c 300 "$TMP/docs.html")
[ "$STATUS" = 200 ] && grep -qi "swagger" "$TMP/docs.html" && ok "Swagger renders" || no "Swagger"
STATUS=$(curl -s -o "$TMP/docs.json" -w '%{http_code}' "$API/docs-json"); BODY=""
ROUTES=$(jq '[.paths[] | keys[]] | length' "$TMP/docs.json" 2>/dev/null)
[ "$STATUS" = 200 ] && [ "${ROUTES:-0}" -gt 60 ] && ok "the Swagger document lists ${ROUTES} routes, titled '$(jq -r .info.title "$TMP/docs.json")'" || no "Swagger JSON (${ROUTES})"
[ "$(jq -r .info.title "$TMP/docs.json")" = "Na Terenu API" ] && ok "Swagger title" || no "Swagger title"
V=$($Q -N -e "CALL OibCheck('58204193762', @v); SELECT @v; CALL OibCheck('58204193763', @w); SELECT @w; CALL OibCheck('5820419376', @x); SELECT @x;" | tr '\n' ' ')
[ "$V" = "1 0 0 " ] && ok "OibCheck (the proc): valid 1, wrong digit 0, ten digits 0" || { STATUS=""; BODY="$V"; no "OibCheck"; }

echo "== 1. platform: sign-up, verify, login, refresh, forgot / new password"
req POST /user/signup "" "{\"Email\":\"$(E bad)\",\"Password\":\"$PW\",\"Name\":\"Bad\",\"AcceptPrivacy\":false,\"AcceptTerms\":true}"
expectCode "sign-up without consent is refused (115663)" 406 115663
signup "$(E p)" "$PW" "Petar" "Perić" "en-GB"; [ "$STATUS" = 201 ] || [ "$STATUS" = 200 ] && ok "sign-up (name, e-mail, password; English form)" || no "sign-up"
P_ID=$(uidOf p); P_LANG=$($Q -N -e "SELECT LangID FROM Users WHERE UserID=$P_ID"); P_TZ=$($Q -N -e "SELECT Timezone FROM Users WHERE UserID=$P_ID")
[ "$P_LANG" = "1" ] && ok "the account got the form's language (en = 1)" || { BODY="LangID $P_LANG"; no "LangID"; }
[ "$P_TZ" = "Europe/Zagreb" ] && ok "the default time zone is Europe/Zagreb" || { BODY="$P_TZ"; no "time zone"; }
N=$($Q -N -e "SELECT COUNT(*) FROM Persons WHERE UserID=$P_ID"); O=$($Q -N -e "SELECT (SELECT COUNT(*) FROM Guardians WHERE AdultUserID=$P_ID)+(SELECT COUNT(*) FROM ClubRoles WHERE UserID=$P_ID)")
[ "$N" = "1" ] && [ "$O" = "0" ] && ok "signing up created the user's own person, and nothing else" || { BODY="persons $N other $O"; no "own person"; }
login "$(E p)" "$PW" p; [ "$STATUS" = 406 ] && ok "login before verifying is refused" || no "login before verify"
VTOK=$(lastLink verify_email verifyemail)
[ -n "$VTOK" ] && ok "the verification link is in the (code profile) log: nothing was sent" || no "no verify link in log"
req POST /user/verifyemail "" "{\"Uuid\":\"$VTOK\"}"; [ "$STATUS" = 201 ] || [ "$STATUS" = 200 ] && ok "verify e-mail with the token from the log" || no "verify"
login "$(E p)" "$PW" p; TOK=$TOKEN; expect "login" 201 '.Token != null'
[ "$(echo "$TOK" | cut -d. -f2 | tr '_-' '/+' | awk '{ l=length($0)%4; if (l==2) print $0"=="; else if (l==3) print $0"="; else print $0 }' | base64 -d 2>/dev/null | jq -r 'keys | map(test("club|Club")) | any' 2>/dev/null)" = "true" ] \
  && { BODY="token payload"; no "the JWT carries no club"; } || ok "the JWT carries no club and no club role"
req GET /check/token "$TOK"; expect "check/token with the session" 200
req GET /refresh/token "$TOK"; NEWTOK=$(echo "$BODY" | jq -r 'if type=="string" then . else (.Token // .token // empty) end' 2>/dev/null); [ "$STATUS" = 200 ] && [ -n "$NEWTOK" ] && ok "refresh gives a new token" || no "refresh"
req GET /check/token "$NEWTOK"; expect "the refreshed token works" 200
req POST /user/forgotpassword "" "{\"Email\":\"$(E p)\"}"; [ "$STATUS" = 201 ] || [ "$STATUS" = 200 ] && ok "forgot password" || no "forgot password"
FTOK=$(lastLink password_reset newpassword); [ -n "$FTOK" ] && ok "the reset link is in the log" || no "no reset link"
req POST /user/newpassword "" "{\"Uuid\":\"$FTOK\",\"Password\":\"$PW2\"}"; [ "$STATUS" = 201 ] || [ "$STATUS" = 200 ] && ok "new password" || no "new password"
login "$(E p)" "$PW" p; [ "$STATUS" = 406 ] && ok "the old password is refused" || no "old password still works"
login "$(E p)" "$PW2" p; P_TOK=$TOKEN; expect "login with the new password" 201 '.Token != null'
req GET /persons "$P_TOK"; expect "GET /persons: my own person, no children" 200 '.me.Name == "Petar" and (.children | length) == 0'
req GET /clubs "$P_TOK"; expect "GET /clubs: no club, no active club" 200 '(.clubs | length) == 0 and .ActiveClubID == null'

echo "== 2. persons and guardian links"
account mama Ana; MAMA=$TOKEN; [ -n "$MAMA" ] && ok "the mother signs up, verifies, logs in" || no "mother"
req POST /persons/children "$MAMA" '{"Name":"Luka","Surname":"E2E","BirthDate":"2016-03-21","Sex":"m","Relation":"grandmother"}'
expectCode "a child is added by a guardian's relation only (42058)" 406 42058
req POST /persons/children "$MAMA" '{"Name":"Luka","Surname":"E2E","BirthDate":"2031-03-21","Relation":"mother"}'
expectCode "a birth date in the future is refused (117312)" 406 117312
req POST /persons/children "$MAMA" '{"Name":"Luka","Surname":"E2E","BirthDate":"2016-03-21","Sex":"m","Relation":"mother"}'; expect "the mother adds a child (Luka)" 201 '.PersonID > 0 and .GuardianID > 0'
C1=$(j .PersonID); M_G1=$(j .GuardianID)
req POST /persons/children "$MAMA" '{"Name":"Ema","Surname":"E2E","BirthDate":"2018-09-02","Sex":"f","Relation":"mother"}'; expect "the mother adds a second child (Ema)" 201 '.PersonID > 0'
C2=$(j .PersonID); M_G2=$(j .GuardianID)
req GET /persons "$MAMA"; expect "whoever adds a child is its first guardian (full)" 200 '(.children | length) == 2 and all(.children[]; .Level == "full" and .Relation == "mother" and .Adults == 1)'
req POST /persons/invites "$MAMA" "{\"Email\":\"$(E mama)\",\"Relation\":\"father\",\"ChildIDs\":[$C1]}"; expectCode "she cannot invite her own address (117308)" 406 117308
req POST /persons/invites "$MAMA" "{\"Email\":\"$(E tata)\",\"Relation\":\"father\",\"ChildIDs\":[$C1,999999]}"; expectCode "a child that is not hers is 'not found' (117301)" 403 117301
req POST /persons/invites "$MAMA" "{\"Email\":\"$(E tata)\",\"Name\":\"Ivan\",\"Relation\":\"father\",\"ChildIDs\":[$C1,$C2]}"
expect "the mother invites the father to BOTH children (new e-mail; father defaults to full)" 201 '.InviteID > 0 and .Level == "full" and .HasAccount == 0 and (has("Token") | not) and (tostring | test("invite/") | not)'
F_TOKEN=$(lastLink guardian_invite invite); [ -n "$F_TOKEN" ] && ok "the father's link is in the log only" || no "no father link"
req POST /persons/invites "$MAMA" "{\"Email\":\"$(E baka)\",\"Name\":\"Marija\",\"Relation\":\"grandmother\",\"ChildIDs\":[$C1]}"
expect "the mother invites a grandmother to ONE child (grandmother defaults to helper)" 201 '.Level == "helper"'
B_TOKEN=$(lastLink guardian_invite invite)
N=$($Q -N -e "SELECT COUNT(*) FROM GuardianInvites WHERE TokenHash IN ('$F_TOKEN','$B_TOKEN')"); H=$($Q -N -e "SELECT COUNT(*) FROM GuardianInvites WHERE TokenHash = SHA2('$F_TOKEN',256)")
[ "$N" = "0" ] && [ "$H" = "1" ] && ok "the database holds only the token's SHA-256" || { BODY="raw $N hash $H"; no "token hash"; }
inviteRead "$F_TOKEN"; expect "the public page of the invitation: kind, children by first name, no ids" 200 '.Kind == "guardian" and .Children == "Luka, Ema" and .Relation == "father" and .EmailHasAccount == 0 and (has("InviteID") | not)'
req GET /persons "$MAMA"; expect "nothing is attached before the father accepts" 200 'all(.children[]; .Adults == 1)'
inviteSignup "$F_TOKEN" Ivan; expect "the father accepts (sets a password: the token proves the address) -> a link to each child" 201 '.Kind == "guardian" and .Attached == 2'
inviteSignup "$F_TOKEN" Ivan; expectCode "the token is spent (117101)" 406 117101
inviteSignup "$B_TOKEN" Marija; expect "the grandmother accepts -> one link" 201 '.Attached == 1'
login "$(E tata)" "$PW" tata; TATA=$TOKEN; expect "the father logs in at once (the account is verified)" 201 '.Token != null'
login "$(E baka)" "$PW" baka; BAKA=$TOKEN
req GET /persons "$TATA"; expect "the father sees both children, as a guardian" 200 '(.children | length) == 2 and all(.children[]; .Level == "full" and .Relation == "father")'
req GET /persons "$BAKA"; expect "the grandmother sees ONLY that child, as a helper" 200 '(.children | length) == 1 and .children[0].Name == "Luka" and .children[0].Level == "helper"'
req GET "/persons/$C2" "$BAKA"; expectCode "the other child is 'not found' for her (403, 117301)" 403 117301
req POST /persons/invites "$BAKA" "{\"Email\":\"$(E djed)\",\"Relation\":\"grandfather\",\"ChildIDs\":[$C1]}"; expectCode "the grandmother (a helper) cannot invite (403, 117302)" 403 117302
req PUT "/persons/$C1" "$BAKA" '{"Name":"Lukica"}'; expectCode "a helper cannot change the child (403, 117302)" 403 117302
req GET "/persons/$C1" "$BAKA"
expect "what one adult sees of another: name, relation, level -- no contact, no ids, no other children" 200 \
  '(.adults | length) == 3 and all(.adults[]; (keys | sort) == ["GuardianID","IsMe","Level","Name","Relation","Surname"]) and (.invites | length) == 0 and .person.MyLevel == "helper" and (tostring | test("@example.com") | not)'
B_G1=$(j '.adults[] | select(.IsMe == 1) | .GuardianID'); F_G1=$(j '.adults[] | select(.Relation == "father") | .GuardianID')
req GET "/persons/$C1" "$TATA"; expect "the father sees the mother by name and relation" 200 '[.adults[] | select(.Relation == "mother" and .Name == "Ana")] | length == 1'
req DELETE "/persons/guardians/$M_G1" "$TATA"; expectCode "the father CANNOT remove the mother (403, 117304)" 403 117304
req PUT "/persons/guardians/$M_G1" "$TATA" '{"Level":"helper"}'; expectCode "nor change her level (117313)" 406 117313
req DELETE "/persons/guardians/$M_G1" "$BAKA"; expectCode "the grandmother removes nobody else (403, 117302)" 403 117302
req DELETE "/persons/guardians/$M_G2" "$BAKA"; expectCode "a link of a child that is not hers is 'not found' (403, 117305)" 403 117305
req PUT "/persons/guardians/$B_G1" "$TATA" '{"Level":"helper","Relation":"other"}'; expect "a guardian changes a helper's relation" 200 '.Relation == "other" and .Level == "helper"'
req DELETE "/persons/guardians/$B_G1" "$TATA"; expect "a guardian removes a helper" 200 '.Self == 0 and .PersonErased == 0'
req GET /persons "$BAKA"; expect "the grandmother no longer sees the child" 200 '(.children | length) == 0'
req GET /notifications "$BAKA"; echo "$BODY" | grep -q guardian_removed && ok "she got the alert guardian_removed" || no "no guardian_removed alert"

echo "-- an existing account gets an alert and confirms; the limit of 6"
for i in 1 2 3 4 5; do account "x$i" "Odrasli$i"; eval "X$i=\$TOKEN"; done
req POST /persons/invites "$MAMA" "{\"Email\":\"$(E x1)\",\"Relation\":\"other\",\"Level\":\"helper\",\"ChildIDs\":[$C2]}"
expect "inviting an address that HAS an account: an invitation, not a link" 201 '.HasAccount == 1 and .InviteID > 0'; I1=$(j .InviteID)
req GET /persons "$X1"; expect "nothing attached unasked" 200 '(.children | length) == 0'
req GET /persons/invites/received "$X1"; expect "the invited account sees it waiting (who, which child, as what)" 200 '(.received | length) == 1 and .received[0].Children == "Ema" and .received[0].InviterName == "Ana E2E"'
req GET /notifications "$X1"; echo "$BODY" | grep -q guardian_invite && ok "and got the alert guardian_invite" || no "no guardian_invite alert"
req POST "/persons/invites/$I1/decide" "$X2" '{"Accept":1}'; expectCode "another account cannot take it by its id (117101)" 406 117101
req POST "/persons/invites/$I1/decide" "$X1" '{"Accept":1}'; expect "the invited account confirms -> the link is made" 201 '.Accepted == 1 and .Attached == 1'
req POST /persons/invites "$MAMA" "{\"Email\":\"$(E x2)\",\"Relation\":\"other\",\"ChildIDs\":[$C2]}"; I2=$(j .InviteID)
req POST "/persons/invites/$I2/decide" "$X2" '{"Accept":0}'; expect "an invitation can be declined" 201 '.Accepted == 0 and .Attached == 0'
req POST /persons/invites "$MAMA" "{\"Email\":\"$(E x1)\",\"Relation\":\"other\",\"ChildIDs\":[$C2]}"; expectCode "an account already tied to the child is not invited again (117306)" 406 117306
for i in 2 3 4; do
  req POST /persons/invites "$MAMA" "{\"Email\":\"$(E x$i)\",\"Relation\":\"other\",\"ChildIDs\":[$C2]}"; ID=$(j .InviteID)
  eval "T=\$X$i"; req POST "/persons/invites/$ID/decide" "$T" '{"Accept":1}'
done
req GET "/persons/$C2" "$MAMA"; expect "the child now has 6 adults" 200 '(.adults | length) == 6'
req POST /persons/invites "$MAMA" "{\"Email\":\"$(E x5)\",\"Relation\":\"other\",\"ChildIDs\":[$C2]}"; expectCode "the 7th adult is refused (117303)" 406 117303
$Q -e "UPDATE Guardians SET EndedAt = NOW() WHERE ChildPersonID = $C2 AND AdultUserID = $(uidOf x4)"
req POST /persons/invites "$MAMA" "{\"Email\":\"$(E x5)\",\"Relation\":\"other\",\"ChildIDs\":[$C2]}"; I5=$(j .InviteID)
$Q -e "UPDATE Guardians SET EndedAt = NULL WHERE ChildPersonID = $C2 AND AdultUserID = $(uidOf x4)"
req POST "/persons/invites/$I5/decide" "$X5" '{"Accept":1}'; expectCode "the limit holds when the invitation is TAKEN too (117303)" 406 117303
req DELETE "/persons/invites/$I5" "$TATA"; expect "the other guardian of the child may take the invitation back" 200 '.InviteID > 0'

echo "-- a child's own account only from 16"
req POST /persons/invites "$MAMA" "{\"Kind\":\"own_account\",\"Email\":\"$(E luka)\",\"ChildIDs\":[$C1]}"; expectCode "an own account for a child of 10 is refused (117307)" 406 117307
Y15=$(node -e 'const d=new Date();d.setFullYear(d.getFullYear()-16);d.setDate(d.getDate()+1);console.log(d.toISOString().slice(0,10))')
Y16=$(node -e 'const d=new Date();d.setFullYear(d.getFullYear()-16);d.setDate(d.getDate()-1);console.log(d.toISOString().slice(0,10))')
req POST /persons/children "$MAMA" "{\"Name\":\"Petnaest\",\"Surname\":\"E2E\",\"BirthDate\":\"$Y15\",\"Relation\":\"mother\"}"; C15=$(j .PersonID)
req POST /persons/invites "$MAMA" "{\"Kind\":\"own_account\",\"Email\":\"$(E p15)\",\"ChildIDs\":[$C15]}"; expectCode "one day short of 16 is still refused (117307)" 406 117307
req POST /persons/children "$MAMA" "{\"Name\":\"Dino\",\"Surname\":\"E2E\",\"BirthDate\":\"$Y16\",\"Sex\":\"m\",\"Relation\":\"mother\"}"; C16=$(j .PersonID)
req POST /persons/invites "$MAMA" "{\"Kind\":\"own_account\",\"Email\":\"$(E dino)\",\"ChildIDs\":[$C16,$C1]}"; expectCode "an own account names exactly one child (117309)" 406 117309
req POST /persons/invites "$MAMA" "{\"Kind\":\"own_account\",\"Email\":\"$(E dino)\",\"ChildIDs\":[$C16]}"; expect "a child of 16 is invited to an own account" 201 '.Kind == "own_account"'
D_TOKEN=$(lastLink own_account_invite invite)
$Q -e "UPDATE Persons SET BirthDate = '$Y15' WHERE PersonID = $C16"
inviteSignup "$D_TOKEN" Dino; expectCode "under 16 is refused again when the invitation is taken (117307)" 406 117307
N=$($Q -N -e "SELECT COUNT(*) FROM Users WHERE Email='$(E dino)'"); [ "$N" = "0" ] && ok "and no account was made" || { BODY="users $N"; no "account made"; }
$Q -e "UPDATE Persons SET BirthDate = '$Y16' WHERE PersonID = $C16"
inviteSignup "$D_TOKEN" Dino; expect "the child takes the invitation" 201 '.Kind == "own_account" and .Attached == 1'
login "$(E dino)" "$PW" dino; DINO=$TOKEN
req GET /persons "$DINO"; expect "the account is tied to the EXISTING person (no second person)" 200 ".me.PersonID == $C16 and (.children | length) == 0"
N=$($Q -N -e "SELECT COUNT(*) FROM Persons WHERE UserID=$(uidOf dino)"); [ "$N" = "1" ] && ok "one person for that account" || { BODY="$N"; no "persons of the child"; }
req GET /persons "$MAMA"; expect "the mother still sees him, now with an account" 200 "[.children[] | select(.PersonID == $C16 and .HasAccount == 1 and .Level == \"full\")] | length == 1"
req POST /persons/invites "$MAMA" "{\"Kind\":\"own_account\",\"Email\":\"$(E dino2)\",\"ChildIDs\":[$C16]}"; expectCode "a child with an account is not invited again (117314)" 406 117314

echo "-- leaving: the last guardian, and a person nothing else points at"
req DELETE "/persons/guardians/$M_G2" "$MAMA"; expect "the mother removes HERSELF from one child; the father is still its guardian, the child stays" 200 '.Self == 1 and .PersonErased == 0'
req GET /persons "$TATA"; expect "the father still has both" 200 '(.children | length) == 2'
req POST /persons/children "$X5" '{"Name":"Sam","Surname":"E2E","BirthDate":"2019-01-01","Relation":"father"}'; CS=$(j .PersonID); GS=$(j .GuardianID)
req DELETE "/persons/guardians/$GS" "$X5"; expect "a child's LAST guardian leaves -> the person is erased" 200 '.PersonErased == 1'
N=$($Q -N -e "SELECT COUNT(*) FROM Persons WHERE PersonID=$CS"); [ "$N" = "0" ] && ok "the person row is gone" || { BODY="$N"; no "person not erased"; }

echo "== 3. our admin: a club with its first president's e-mail"
signup "$(E adm)" "$PW" "Admin"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"
$Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"
login "$(E adm)" "$PW" adm; ADM=$TOKEN; [ -n "$ADM" ] && ok "our admin (Role 0 by SQL) signs in" || no "admin login"
req POST /user/reauth "$ADM" "{\"Password\":\"$PW\"}"; ADM_PROOF=$(j '.ReauthProof // empty')
[ -n "$ADM_PROOF" ] && ok "our admin's step-up proof" || no "admin step-up"
AOIB=$(oib); BOIB=$(oib)
req POST /clubs/admin "$P_TOK" "{\"Oib\":\"$AOIB\",\"LegalName\":\"X\",\"ShortName\":\"X klub\",\"PresidentEmail\":\"$(E pres)\"}"
[ "$STATUS" = 403 ] && ok "a normal user may not create a club (403)" || no "user creates a club"
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"Oib\":\"${AOIB:0:10}$(( (${AOIB:10:1} + 1) % 10 ))\",\"LegalName\":\"X\",\"ShortName\":\"X klub\",\"PresidentEmail\":\"$(E pres)\"}"
expectCode "an OIB with a wrong check digit is refused (42034)" 406 42034
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"Oib\":\"$AOIB\",\"LegalName\":\"Nogometni klub E2E $RUN A\",\"ShortName\":\"E2E $RUN A\",\"Address\":\"Sportska 1\",\"City\":\"Zagreb\",\"PostalCode\":\"10000\",\"LegalForm\":\"udruga\",\"InVat\":0,\"ProfitTaxPayer\":0,\"Bookkeeping\":\"single\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Zoran\"}"
expect "our admin creates a club and invites its president (new e-mail -> invited; the club starts in setup)" 201 '.ClubID > 0 and .Status == "setup" and .President.Result == "invited" and (.Slug | test("^e2e-[0-9]+-a$"))'
A=$(j .ClubID)
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"Oib\":\"$AOIB\",\"LegalName\":\"Y\",\"ShortName\":\"Y klub $RUN\",\"PresidentEmail\":\"$(E pres)\"}"; expectCode "a second club with the same OIB is refused (117013)" 406 117013
PR_TOKEN=$(lastLink club_role_invite invite); [ -n "$PR_TOKEN" ] && ok "the president's link is in the log only (a board invitation goes out in setup)" || no "no president link"
inviteRead "$PR_TOKEN"; expect "the public page of the invitation" 200 '.Kind == "club_role" and .Role == "president" and .Blocked == 0 and (has("ClubID") | not)'
inviteSignup "$PR_TOKEN" Zoran; expect "the president accepts (sets a password) -> the role is attached" 201 '.Kind == "club_role" and .Attached == 1'
login "$(E pres)" "$PW" pres; PRES=$TOKEN
req GET /clubs "$PRES"; expect "the president's clubs: one, role president" 200 "(.clubs | length) == 1 and .clubs[0].ClubID == $A and .clubs[0].Roles == \"president\""
req GET /notifications "$PRES"; echo "$BODY" | grep -q club_role_added && ok "with the alert club_role_added" || no "no club_role_added alert"
# club B: its president is an EXISTING verified account -> the role at once
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"Oib\":\"$BOIB\",\"LegalName\":\"Kosarkaski klub E2E $RUN B\",\"ShortName\":\"E2E $RUN B\",\"PresidentEmail\":\"$(E p)\"}"
expect "club B: the president's e-mail is a verified account -> the role AT ONCE" 201 '.President.Result == "added" and .President.UserID > 0'
B=$(j .ClubID)
grep -q "kind=club_role_added" "$LOG" && ok "and the mail 'Dobili ste ulogu' was written (not sent)" || no "no club_role_added mail"
req GET /clubs "$P_TOK"; expect "Petar is president of B without accepting anything" 200 "[.clubs[] | select(.ClubID == $B and .Roles == \"president\")] | length == 1"

echo "== 4. the president: club data, the bank account, the board; the secretary: a coach for one group"
req PUT "/clubs/$A" "$PRES" '{"City":"Split","PostalCode":"21000","InVat":1,"Bookkeeping":"double","ChargeRunDay":5,"PublicPage":1,"ContactEmail":"klub@example.com"}'; expect "the president changes the club's data, tax profile and settings" 200 ".ClubID == $A"
req GET "/clubs/$A" "$PRES"; expect "and reads them back (the other fields kept)" 200 '.club.City == "Split" and .club.InVat == 1 and .club.Bookkeeping == "double" and .club.ChargeRunDay == 5 and .club.PublicPage == 1 and .club.Address == "Sportska 1" and .club.LegalForm == "udruga" and .club.ProfitTaxPayer == 0 and .my.IsPresident == 1'
req POST "/clubs/$A/bank-accounts" "$PRES" '{"Iban":"HR2923600001102345678","BankName":"Demo banka","IsDefault":1}'; [ "$STATUS" = 406 ] && echo "$BODY" | grep -q 4690 && ok "the IBAN wants the password step-up (4690x without it)" || no "bank account without step-up"
req POST "/clubs/$A/bank-accounts" "$PRES" "{\"Iban\":\"HR29 2360 0001 1023 4567 8\",\"BankName\":\"Demo banka\",\"IsDefault\":1,\"Password\":\"$PW\"}"; expect "with the password: the bank account is saved" 201 '.BankAccountID > 0'
req POST "/clubs/$A/bank-accounts" "$PRES" "{\"Iban\":\"HR2923600001102345679\",\"Password\":\"$PW\"}"; expectCode "a wrong IBAN is refused (42022)" 406 42022
$Q -e "INSERT INTO Seasons (ClubID, Name, StartDate, EndDate, IsCurrent) VALUES ($A, '2026/27', '2026-08-01', '2027-07-31', 1), ($B, '2026/27', '2026-08-01', '2027-07-31', 1);
       INSERT INTO Sections (ClubID, SportID, Sport) VALUES ($A, (SELECT SportID FROM Sports WHERE Code = 'nogomet'), 'Nogomet'), ($B, (SELECT SportID FROM Sports WHERE Code = 'kosarka'), 'Košarka');
       INSERT INTO ClubGroups (ClubID, SeasonID, SectionID, Name) SELECT $A, (SELECT SeasonID FROM Seasons WHERE ClubID=$A), (SELECT SectionID FROM Sections WHERE ClubID=$A), n FROM (SELECT 'U9' n UNION ALL SELECT 'U11') t;
       INSERT INTO ClubGroups (ClubID, SeasonID, SectionID, Name) SELECT $B, (SELECT SeasonID FROM Seasons WHERE ClubID=$B), (SELECT SectionID FROM Sections WHERE ClubID=$B), 'Škola košarke';"
GA1=$($Q -N -e "SELECT GroupID FROM ClubGroups WHERE ClubID=$A AND Name='U9'"); GA2=$($Q -N -e "SELECT GroupID FROM ClubGroups WHERE ClubID=$A AND Name='U11'"); GB1=$($Q -N -e "SELECT GroupID FROM ClubGroups WHERE ClubID=$B LIMIT 1")
ok "(a season, a section and groups by SQL: their procedures are task 08)"
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Name\":\"Tanja\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"; expect "the president invites a secretary (new e-mail)" 201 '.Result == "invited" and .InviteID > 0 and (tostring | test("invite/") | not)'
S_TOKEN=$(lastLink club_role_invite invite)
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Name\":\"Tanja\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"; S_TOKEN2=$(lastLink club_role_invite invite)
inviteRead "$S_TOKEN"; expectCode "a new invitation revokes the old one (117101)" 406 117101
inviteSignup "$S_TOKEN2" Tanja; expect "the secretary accepts" 201 '.Attached == 1'
login "$(E taj)" "$PW" taj; TAJ=$TOKEN
account tren Tomislav; TREN=$TOKEN
req POST "/clubs/$A/roles/invite" "$TAJ" "{\"Email\":\"$(E tren)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"; expectCode "the secretary cannot give a board role (403, 117002)" 403 117002
req POST "/clubs/$A/roles/invite" "$TAJ" "{\"Email\":\"$(E tren)\",\"Role\":\"coach\"}"; expectCode "a coach needs a group (42009)" 406 42009
req POST "/clubs/$A/roles/invite" "$TAJ" "{\"Email\":\"$(E tren)\",\"Role\":\"coach\",\"GroupIDs\":[$GB1]}"; expectCode "a group of ANOTHER club is refused (117007)" 406 117007
req POST "/clubs/$A/roles/invite" "$TAJ" "{\"Email\":\"$(E tren)\",\"Role\":\"coach\",\"GroupIDs\":[$GA1]}"
expect "the secretary invites a coach for ONE group (a verified account -> the role at once)" 201 ".Result == \"added\" and .Role == \"coach\" and .GroupIDs == \"$GA1\""
req GET /clubs "$TREN"; expect "the coach's clubs: the club, role coach, that group; no active club yet" 200 "(.clubs | length) == 1 and .clubs[0].Roles == \"coach\" and .roles[0].GroupIDs == \"$GA1\" and .ActiveClubID == null"
CR=$(j '.roles[0].ClubRoleID')
req PUT /clubs/active "$TREN" "{\"ClubID\":$A}"; expect "the coach sets the active club" 200 ".ActiveClubID == $A"
req GET /clubs "$TREN"; expect "and it is kept on the server (a second device reads the same)" 200 ".ActiveClubID == $A and .clubs[0].IsActive == 1"
req PUT /clubs/active "$TREN" "{\"ClubID\":$B}"; expectCode "the active club can only be a club where he has a role (403, 117005)" 403 117005
req PUT /clubs/active "$MAMA" "{\"ClubID\":$A}"; expectCode "a parent without a club role cannot enter 'Klub' mode (403, 117005)" 403 117005
req GET "/clubs/$A" "$TREN"; expect "the coach reads the club's card: no OIB, no tax profile, no IBAN, only his own group" 200 '.club.Oib == null and .club.InVat == null and (.bankAccounts | length) == 0 and (.groups | length) == 1 and .groups[0].Name == "U9" and .my.IsCoach == 1'
req GET "/clubs/$A/roles" "$TREN"; expectCode "the staff list is the board's (403, 117002)" 403 117002
req PUT "/clubs/$A" "$TREN" '{"City":"Rijeka"}'; expectCode "a coach cannot change the club (403, 117002)" 403 117002
req GET "/clubs/$B" "$TREN"; expectCode "a coach of club A gets 403 on club B (read)" 403 117001
req GET "/clubs/$B/roles" "$TREN"; expectCode "a coach of club A gets 403 on club B (its people)" 403 117001
req PUT "/clubs/$B" "$TREN" '{"City":"Rijeka"}'; expectCode "a coach of club A gets 403 on club B (write)" 403 117001
req POST "/clubs/$B/roles/invite" "$TREN" "{\"Email\":\"$(E x1)\",\"Role\":\"coach\",\"GroupIDs\":[$GB1]}"; expectCode "a coach of club A gets 403 on club B (invite)" 403 117001
req GET "/clubs/$B/plan" "$TREN"; expectCode "a coach of club A gets 403 on club B (plan)" 403 117001
req PUT "/clubs/roles/$CR/groups" "$TAJ" "{\"GroupIDs\":[$GA1,$GA2]}"; expect "the secretary gives the coach a second group" 200 ".GroupIDs == \"$GA1,$GA2\""
req PUT "/clubs/roles/$CR/groups" "$TAJ" "{\"GroupIDs\":[$GB1]}"; expectCode "never a group of another club (117007)" 406 117007
req GET "/clubs/$A/roles" "$TAJ"; expect "the board sees the club's people" 200 '(.roles | length) == 3'
PRES_ROLE=$(j '.roles[] | select(.Role == "president") | .ClubRoleID')
req DELETE "/clubs/roles/$PRES_ROLE" "$PRES"; expectCode "the last president cannot leave (117015)" 406 117015
req DELETE "/clubs/roles/$PRES_ROLE" "$TAJ"; expectCode "the secretary cannot remove the president (403, 117002)" 403 117002
req GET "/clubs/$A/plan" "$TREN"; expectCode "the plan is the president's and the treasurer's: a coach gets 403 (117002; task 84)" 403 117002
req GET "/clubs/$A/plan" "$PRES"; expect "the plan gate: a free club resolves as Uprava while the beta is on" 200 '.PlanKey == "free" and .EffectivePlanKey == "uprava" and .IsBeta == 1'
# an UNVERIFIED account: invited, and the role attaches when the address is verified
signup "$(E blag)" "$PW" "Blaženka"; BL_VTOK=$(lastLink verify_email verifyemail)
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"; expect "an account that is NOT verified yet is invited, not added" 201 '.Result == "invited"'
N=$($Q -N -e "SELECT COUNT(*) FROM ClubRoles WHERE UserID=$(uidOf blag)"); [ "$N" = "0" ] && ok "no role before the address is verified" || { BODY="$N"; no "role before verify"; }
req POST /user/verifyemail "" "{\"Uuid\":\"$BL_VTOK\"}"; login "$(E blag)" "$PW" blag; BLAG=$TOKEN
req GET /clubs "$BLAG"; expect "verifying the address attaches the role (also without the link)" 200 "(.clubs | length) == 1 and .clubs[0].Roles == \"treasurer\""
req GET "/clubs/$A" "$BLAG"; expect "the treasurer sees the tax profile and the bank account" 200 '.club.InVat == 1 and (.bankAccounts | length) == 1 and .bankAccounts[0].Iban == "HR2923600001102345678" and .bankAccounts[0].IsDefault == 1'
# the invitation of a signed-in account with ANOTHER e-mail
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E novi)\",\"Role\":\"team_manager\",\"GroupIDs\":[$GA2]}"; TM_TOKEN=$(lastLink club_role_invite invite)
req POST "/invites/$TM_TOKEN/accept" "$MAMA" ""; expectCode "a forwarded link is useless to another account (117103)" 406 117103

echo "== 5. the club-status guard"
req PUT "/clubs/admin/$A/status" "$PRES" '{"Status":"active"}'; [ "$STATUS" = 403 ] && ok "only our admin switches the status (403)" || no "president switches status"
ready $A; req PUT "/clubs/admin/$A/status" "$ADM" "{\"Status\":\"active\",\"Password\":\"$PW\"}"; unready $A; expect "our admin: setup -> active" 200 '.Status == "active" and .OldStatus == "setup"'
req PUT "/clubs/admin/$A/status" "$ADM" "{\"Status\":\"setup\",\"Password\":\"$PW\"}"; expectCode "active -> setup is not a step (117008)" 406 117008
V=$($Q -N -e "CALL ClubSendCheck($A, 'parents', @a); CALL ClubSendCheck($B, 'parents', @b); CALL ClubSendCheck($B, 'staff', @c); SELECT @a, @b, @c;" | tr '\t' ' ')
[ "$V" = "0 117009 0" ] && ok "may this club send? active: parents yes; setup: parents no (117009), staff yes" || { STATUS=""; BODY="$V"; no "ClubSendCheck"; }
req PUT "/clubs/admin/$A/status" "$ADM" "{\"Status\":\"paused\",\"Password\":\"$PW\"}"; expect "our admin pauses the club" 200 '.Status == "paused"'
req PUT "/clubs/$A" "$PRES" '{"City":"Zadar"}'; expectCode "a PAUSED club is read-only (117004)" 406 117004
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E x3)\",\"Role\":\"coach\",\"GroupIDs\":[$GA1]}"; expectCode "no role is given in a paused club (117004)" 406 117004
req GET "/clubs/$A" "$PRES"; expect "reading still works" 200 '.club.Status == "paused" and .club.City == "Split"'
inviteRead "$TM_TOKEN"; expect "an invitation into a paused club shows as blocked" 200 '.Blocked == 1'
ready $A; req PUT "/clubs/admin/$A/status" "$ADM" "{\"Status\":\"active\",\"Password\":\"$PW\"}"; unready $A; expect "resumed" 200 '.Status == "active"'
req PUT "/clubs/$A" "$PRES" '{"City":"Zadar"}'; expect "and writable again" 200
req PUT "/clubs/$B" "$P_TOK" '{"City":"Osijek"}'; expect "club B (setup) takes a write from its president" 200
req PUT "/clubs/admin/$B/status" "$ADM" "{\"Status\":\"closed\",\"Password\":\"$PW\"}"; expect "our admin closes club B" 200 '.Status == "closed"'
req PUT "/clubs/$B" "$P_TOK" '{"City":"Pula"}'; expectCode "a CLOSED club refuses a write (117003)" 406 117003
req POST "/clubs/$B/roles/invite" "$P_TOK" "{\"Email\":\"$(E x3)\",\"Role\":\"secretary\",\"Password\":\"$PW2\"}"; expectCode "and gives no role (117003)" 406 117003
req GET "/clubs/$B" "$P_TOK"; expect "its president still reads it" 200 '.club.Status == "closed" and .club.City == "Osijek"'
req PUT /clubs/active "$P_TOK" "{\"ClubID\":$B}"; expectCode "a closed club cannot be the active club (117003)" 406 117003
req PUT "/clubs/admin/$B/status" "$ADM" "{\"Status\":\"active\",\"Password\":\"$PW\"}"; expectCode "closed is final (117008)" 406 117008

echo "== 6. our admin: the contract (DPA), the plan, the console"
req POST "/clubs/admin/$A/contracts" "$ADM" '{"Kind":"dpa","Status":"signed"}'; expectCode "a signed contract needs its date (117006)" 406 117006
req POST "/clubs/admin/$A/contracts" "$ADM" '{"Kind":"dpa","Status":"signed","SignedOn":"2026-11-10","SignedByName":"Zoran E2E","PlanTerms":"Pilot: besplatno."}'; expect "the DPA record" 201 '.ContractID > 0'
K=$(j .ContractID)
printf '%%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%%%EOF\n' > "$TMP/dpa.pdf"; printf 'not a pdf' > "$TMP/x.pdf"
STATUS=$(curl -s -o "$TMP/up.json" -w '%{http_code}' -X POST "$API/clubs/admin/contracts/$K/file" -H "Authorization: Bearer $ADM" -F "file=@$TMP/x.pdf;type=application/pdf"); BODY=$(cat "$TMP/up.json")
expectCode "a file that is not a PDF is refused (42027)" 406 42027
STATUS=$(curl -s -o "$TMP/up.json" -w '%{http_code}' -X POST "$API/clubs/admin/contracts/$K/file" -H "Authorization: Bearer $ADM" -F "file=@$TMP/dpa.pdf;type=application/pdf"); BODY=$(cat "$TMP/up.json")
expect "the signed PDF is stored (the disk in the code profile)" 201 '.Stored == 1'
KEY=$($Q -N -e "SELECT FileS3Key FROM ClubContracts WHERE ContractID=$K"); [ -f "${UPLOADS_DIR:-uploads}/$KEY" ] && ok "under api/uploads/$KEY" || { BODY="$KEY"; no "file not on disk"; }
STATUS=$(curl -s -o "$TMP/down.pdf" -w '%{http_code}' "$API/clubs/admin/contracts/$K/file" -H "Authorization: Bearer $ADM"); BODY=$(head -c 8 "$TMP/down.pdf")
[ "$STATUS" = 200 ] && cmp -s "$TMP/dpa.pdf" "$TMP/down.pdf" && ok "and comes back through the API" || no "contract download"
STATUS=$(curl -s -o "$TMP/down2" -w '%{http_code}' "$API/clubs/admin/contracts/$K/file" -H "Authorization: Bearer $PRES"); BODY=$(head -c 100 "$TMP/down2")
[ "$STATUS" = 403 ] && ok "the contract is our admin's only (the president gets 403)" || no "president reads the contract"
req GET "/clubs/admin/$A" "$ADM"; expect "the club in the console: its people, the invitations, the contract" 200 '.club.Status == "active" and (.roles | length) == 4 and (.contracts | length) == 1 and .contracts[0].HasFile == 1 and .EffectivePlanID == 2'
req GET "/clubs/admin/list?q=E2E%20$RUN" "$ADM"; expect "the list" 200 '(.rows | length) == 2 and ([.rows[] | select(.HasDpa == 1)] | length) == 1'
req PUT "/clubs/admin/$A/plan" "$ADM" "{\"PlanID\":2,\"Password\":\"$PW\"}"; expect "the plan on paper" 200 '.PlanID == 2'
req GET "/clubs/$A/plan" "$PRES"; expect "a paid plan is not 'beta'" 200 '.PlanKey == "uprava" and .IsBeta == 0'
req PUT "/clubs/admin/$A/plan" "$ADM" "{\"PlanID\":1,\"Password\":\"$PW\"}"
req GET /admin/flags "$ADM"; expect "the free beta is on" 200 '.betaAllFree == true'
PROOF=$ADM_PROOF; req PUT /admin/flags "$ADM" '{"BetaAllFree":0}'; PROOF=""
[ "$STATUS" = 200 ] && ok "with nobody to lose anything the free beta can be switched off (task 84)" || no "the beta off"
req GET "/clubs/$A/plan" "$PRES"; expect "the club's free days still open everything (task 84)" 200 '.EffectivePlanKey == "uprava" and .EffectiveCourts == 1'
START=$($Q -N -e "SELECT ConfigValue FROM AppConfig WHERE ConfigKey='subscription_starts_on'")
$Q -e "UPDATE AppConfig SET ConfigValue='2026-01-01' WHERE ConfigKey='subscription_starts_on'; UPDATE ClubSubscriptions SET FreeUntil=NULL WHERE ClubID=$A;"
req GET "/clubs/$A/plan" "$PRES"; expect "after them the free plan is what it has" 200 '.EffectivePlanKey == "free" and .IsBeta == 0 and .EffectiveCourts == 0'
V=$($Q -N -e "CALL ClubPlanCheck($A, 'medical', @a); SELECT @a; CALL ClubPlanCheck($A, 'courts', @a); SELECT @a;" | tr '\n' ' '); [ "$V" = "117401 117403 " ] && ok "ClubPlanCheck refuses Uprava (117401) and Tereni (117403) then" || { STATUS=""; BODY="$V"; no "ClubPlanCheck"; }
$Q -e "UPDATE AppConfig SET ConfigValue='$START' WHERE ConfigKey='subscription_starts_on'"
req PUT /admin/flags "$ADM" '{"BetaAllFree":1}'; expect "and on again" 200 '.betaAllFree == true'
req GET /admin/dashboard "$ADM"; expect "the console's dashboard counts clubs, children and links" 200 '.kpi.ClubsActive >= 1 and .kpi.ClubsClosed >= 1 and .kpi.Children >= 3 and .kpi.GuardianLinks >= 5'
req GET "/user/admin/$(uidOf tata)" "$ADM"; expect "an account in the console: its club roles and its children" 200 '(.children | length) == 2 and (.clubs | length) == 0'
req GET "/persons/admin/users/$(uidOf tata)/guardians" "$ADM"; expect "our admin sees who is tied to the father's children" 200 '(.links | length) >= 3'
req DELETE "/persons/admin/guardians/$F_G1" "$ADM"; [ "$STATUS" = 406 ] && echo "$BODY" | grep -q 4690 && ok "removing a guardian wants the step-up" || no "admin removes a guardian without step-up"
PROOF=$ADM_PROOF; req DELETE "/persons/admin/guardians/$F_G1" "$ADM"; PROOF=""
expect "our admin CAN remove a guardian (the father from Luka)" 200 '.Level == "full" and .PersonErased == 0'
req GET /persons "$TATA"; expect "the father has one child left" 200 '(.children | length) == 1 and .children[0].Name == "Ema"'
N=$($Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Action IN ('club.create','club.role-invite','club.status','club.view','contract.save','contract.file','club.plan','guardian.remove','guardian.view') AND Result = 1 AND ActorUserID = $(uidOf adm)")
[ "$N" -ge 12 ] && ok "every admin action is audited ($N rows)" || { BODY="$N"; no "audit rows"; }
N=$($Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Result = 0 AND ActorUserID = $(uidOf adm)"); [ "$N" -ge 3 ] && ok "refusals too ($N rows)" || { BODY="$N"; no "refusal rows"; }

echo "== 7. the reminder queue, export, erase"
$Q -e "CALL ReminderQueueAdd('generic', 7, 0, $(uidOf tren), UTC_TIMESTAMP(), 'push', 'E2E podsjetnik $RUN');
       CALL ReminderQueueAdd('generic', 8, $B, $(uidOf tren), UTC_TIMESTAMP(), 'push', 'iz zatvorenog kluba $RUN');" >/dev/null
req POST /admin/jobs/run "$ADM" '{"Step":"reminders"}'
[ "$STATUS" = 201 ] || [ "$STATUS" = 200 ] && ok "the jobs worker runs the reminders job on demand" || no "jobs run"
S=$($Q -N -e "SELECT GROUP_CONCAT(Status ORDER BY RefID) FROM ReminderQueue WHERE Message LIKE '%$RUN'")
[ "$S" = "2,4" ] && ok "a due reminder is sent (2); one of a club that may not send is withdrawn at fire time (4)" || { BODY="$S"; no "reminder queue statuses"; }
req GET /notifications "$TREN"; echo "$BODY" | grep -q "E2E podsjetnik $RUN" && ok "and is in the inbox" || no "reminder not in the inbox"
req GET /admin/jobs "$ADM"; expect "the console's jobs page lists the reminders job and the daily steps" 200 '(tostring | test("reminders")) and (tostring | test("mail-log-prune"))'
req GET /user/export/me "$MAMA"; expect "the mother's export: her person, her children, her invitations" 200 '(tostring | test("children")) and (tostring | test("guardianInvitesSent")) and (tostring | test("Dino"))'
echo "$BODY" | grep -q "$(E tata)\|$(E baka)" && { no "the export carries another adult's address"; } || ok "but never another adult's address"
req POST /user/deletion-request "$PRES" '{}'; expectCode "the only president of a club cannot ask to be deleted (115614)" 406 115614
# x5 has no child left; give it one where it is the LAST guardian, and one shared with the mother
req POST /persons/children "$X5" '{"Name":"Jedini","Surname":"E2E","BirthDate":"2019-05-05","Relation":"father"}'; CL=$(j .PersonID)
req POST /persons/invites "$MAMA" "{\"Email\":\"$(E x5)\",\"Relation\":\"other\",\"Level\":\"full\",\"ChildIDs\":[$C1]}"; IX=$(j .InviteID)
req POST "/persons/invites/$IX/decide" "$X5" '{"Accept":1}'
X5_ID=$(uidOf x5)
req POST /user/deletion-request "$X5" '{"Reason":"e2e"}'; [ "$STATUS" = 201 ] || [ "$STATUS" = 200 ] && ok "an account asks to be deleted" || no "deletion request"
PROOF=$ADM_PROOF; req GET "/user/admin/$X5_ID/export" "$ADM"; PROOF=""; expect "our admin takes the export first (step-up)" 200
PROOF=$ADM_PROOF; req POST "/user/admin/$X5_ID/erase" "$ADM" "{\"ConfirmEmail\":\"$(E x5)\"}"; PROOF=""
expect "the account is erased: its links end, the child it was the last guardian of goes with it" 201 '.GuardianLinksEnded == 2 and .ChildrenErased == 1'
N=$($Q -N -e "SELECT CONCAT((SELECT COUNT(*) FROM Persons WHERE PersonID=$CL), (SELECT COUNT(*) FROM Persons WHERE PersonID=$C1), (SELECT COUNT(*) FROM Persons WHERE UserID=$X5_ID), (SELECT COUNT(*) FROM Guardians WHERE AdultUserID=$X5_ID))")
[ "$N" = "0100" ] && ok "that child is gone, the shared child stays, the account's own person and links are gone" || { BODY="$N"; no "erase result"; }
login "$(E x5)" "$PW" x5; [ "$STATUS" != 201 ] && ok "the erased account cannot sign in" || no "erased account signs in"

echo "== 8. nothing leaked, nothing failed"
N=$($Q -N -e "SELECT COUNT(*) FROM Log4Procedures"); [ "$N" = "0" ] && ok "no procedure error was logged" || { BODY=$($Q -N -e "SELECT Log FROM Log4Procedures LIMIT 5"); no "procedure errors ($N)"; }
N=$($Q -N -e "SELECT COUNT(*) FROM MailLog WHERE Sent = 1"); [ "$N" = "0" ] && ok "no mail was sent (the code profile only logs it)" || { BODY="$N"; no "mail was sent"; }
for T in "$F_TOKEN" "$PR_TOKEN" "$S_TOKEN2"; do
  grep -v "links:" "$LOG" | grep -q "$T" && { BODY="$T"; no "an invitation token is in the access log"; }
done; ok "invitation tokens are masked in the access log (only the code profile's 'not sent' line names a link)"
N=$($Q -N -e "SELECT COUNT(*) FROM MailLog WHERE BodyText REGEXP 'invite/[0-9a-f]{8}-'"); [ "$N" = "0" ] && ok "and stripped from the mail log" || { BODY="$N"; no "token in the mail log"; }
grep -q "$PW\|$PW2" "$LOG" && { BODY=""; no "a password is in the log"; } || ok "no password in the log"
grep -iE '"level":"error"|\[error\]| ERROR ' "$LOG" | grep -v "refused\|Refused" | grep -q . && { BODY=$(grep -iE '"level":"error"|\[error\]| ERROR ' "$LOG" | tail -2 | cut -c1-300); no "errors in the API log"; } || ok "no error in the API log"

# last, because it uses the minute's allowance up: the public invitation routes are rate-limited per address
for i in $(seq 1 34); do STATUS=$(curl -s -o "$TMP/thr.json" -w '%{http_code}' "$API/invites/00000000-0000-4000-8000-0000000000$(printf '%02d' $i)"); [ "$STATUS" = 429 ] && break; done; BODY=$(cat "$TMP/thr.json")
expectCode "the public invitation routes are rate-limited per address (429, 117111)" 429 117111

echo
echo "== $PASSES passed, $FAILS failed (run $RUN)"
[ "$FAILS" = "0" ]
