#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 10 (docs/PLAN.md §3.2, §4.1 steps 4-7; tasks/10-*): GUARDIANS, INVITATIONS AND
# CLAIMS, through the API. A club in SETUP prepares a batch of invitations and NOTHING is sent; active, the batch goes
# out; a NEW e-mail claims through the mailed link; an EXISTING account sees "the club tied you to Luka H." and
# confirms (also: "it is the child I already have"); the FATHER invited by the club sees THE SAME child; an adult
# member claims themself; a CODE from a printed letter claims a child and a second use is refused; a guardian of
# member A gets "not found" for member B; payers (a helper named the payer) and WHAT A HELPER MAY READ; contact
# details change at once, a corrected date of birth is accepted by the secretary and IS IN THE CHANGE LOG; "leave the
# club" is a request; the secretary ends a guardian's link with a reason (audited); a child's own account from 16;
# the rule at 18 (the notice, "keep them", the end); and SIX WRONG CODES ARE THROTTLED.
#
#   bash bin/e2eTask10.sh        # the API running locally on 5190 (npm run start:dev)
#
# * The CODE PROFILE ONLY, and only with MAIL_SEND=0 (it reads mailed links from the API's log).
# * It WRITES to the local database: accounts e2e10-<run>-*@example.com (one made our admin by SQL) and the club
#   "E10 <run>" with its members. Use a scratch or demo database.
# * The wrong-code throttle is in the API's memory, per account and per address: every run spends 7 of this address's
#   20 wrong codes an hour. A third run within the hour: restart the API first.
# * The letters' PDF of the last run is kept in /tmp/nt10-e2e/, to look at.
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
LOG="${HOMEDIR}logs/$(date +%Y%m)/$(date +%Y-%m-%d).log"
[ -f "${LOG}" ] || { echo "ERROR: no API log at ${LOG} -- is the API running here?" >&2; exit 1; }
Q(){ MYSQL_PWD="${PASSWORD}" mysql --default-character-set=utf8mb4 -h "${HOSTNAME}" -u "${USER}" "${DATABASE}" "$@"; }
Q=Q
API=http://localhost:5190/api/v1
RUN=$(date +%s)
FAILS=0; PASSES=0
ok(){ PASSES=$((PASSES+1)); echo "PASS  $1"; }
no(){ FAILS=$((FAILS+1)); echo "FAIL  $1  -- got: ${STATUS} ${BODY:0:300}"; }
req(){ local m=$1 p=$2 t=$3 b=$4; local out
  if [ -n "$b" ]; then out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H 'Content-Type: application/json' ${t:+-H "Authorization: Bearer $t"} ${PROOF:+-H "X-Reauth-Proof: $PROOF"} --data "$b")
  else out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" ${t:+-H "Authorization: Bearer $t"} ${PROOF:+-H "X-Reauth-Proof: $PROOF"}); fi
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
expect(){ if [ "$STATUS" = "$2" ] && { [ -z "$3" ] || [ "$(echo "$BODY" | jq -r "$3" 2>/dev/null)" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
expectCode(){ if [ "$STATUS" = "$2" ] && echo "$BODY" | grep -q "$3"; then ok "$1"; else no "$1 (want $2 $3)"; fi; }
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"dev-$RUN-$3\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"${4:-Test}\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
account(){ signup "$(E $1)" "$PW" "$2" "E2E"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1"; }
# inviteSignup TOKEN NAME [RELATION] -> the no-session sign-up of an invitation (throttled per address: waits once)
inviteSignup(){ local b="{\"Name\":\"$2\",\"Surname\":\"E2E\",\"Password\":\"$PW\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"${3:+,\"Relation\":\"$3\"}}"
  req POST "/invites/$1/signup" "" "$b"
  if [ "$STATUS" = 429 ]; then echo "      (invitation sign-ups are throttled: waiting 61 s)"; sleep 61; req POST "/invites/$1/signup" "" "$b"; fi; }
inviteRead(){ req GET "/invites/$1" ""
  if [ "$STATUS" = 429 ]; then echo "      (invitation reads are throttled: waiting 61 s)"; sleep 61; req GET "/invites/$1" ""; fi; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
uidOf(){ $Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
PW='Proba2026x'
E(){ echo "e2e10-$RUN-$1@example.com"; }
OUTDIR=/tmp/nt10-e2e; mkdir -p "$OUTDIR"
# runJob STEP [ASOF] -> the jobs worker's step, by hand, as our admin (the step-up when it is asked for)
runJob(){ local b="{\"Step\":\"$1\"${2:+,\"AsOf\":\"$2\"}}"; req POST /admin/jobs/run "$ADM" "$b"
  if [ "$STATUS" = 406 ] && echo "$BODY" | grep -q 4690; then req POST /user/reauth "$ADM" "{\"Password\":\"$PW\"}"; PROOF=$(j .Proof); req POST /admin/jobs/run "$ADM" "$b"; PROOF=""; fi; }
# sendInvites -> runs the invitations' job; TOKENS = the tokens of the member_invite mails it logged, in order
sendInvites(){ local from; from=$(wc -l < "$LOG"); runJob member-invites; sleep 1
  TOKENS=($(tail -n +$((from+1)) "$LOG" | grep "kind=member_invite links:" | grep -oE "/invite/[0-9a-fA-F-]{36}" | sed 's#/invite/##')); }
# tokenFor EMAIL-TAG MEMBERID -> the token mailed for that pending invitation (the worker sends in InviteID order)
tokenFor(){ local idx; idx=$($Q -N -e "SELECT COUNT(*) FROM MemberInvites i WHERE i.InviteID IN (${SENT_IDS}) AND i.InviteID < (SELECT InviteID FROM MemberInvites WHERE Email='$(E $1)' AND MemberID=$2 AND InviteID IN (${SENT_IDS}))"); echo "${TOKENS[$idx]}"; }
# sentNow -> remembers which invitations the last sendInvites mailed (the newest pending ones)
sentNow(){ SENT_IDS=$($Q -N -e "SELECT IFNULL(GROUP_CONCAT(InviteID ORDER BY InviteID),'0') FROM (SELECT InviteID FROM MemberInvites WHERE ClubID=$C AND Status='pending' ORDER BY InviteID DESC LIMIT ${#TOKENS[@]}) x"); }
keys(){ echo "$BODY" | jq -r "$1 | keys | join(\",\")" 2>/dev/null; }
TODAY=$(date +%Y-%m-%d)
yearsAgo(){ node -e 'const d=new Date();d.setFullYear(d.getFullYear()-Number(process.argv[1]));d.setDate(d.getDate()+Number(process.argv[2]||0));console.log(d.toISOString().slice(0,10))' "$1" "$2"; }

echo "== run $RUN"
$Q -e "DELETE FROM Log4Procedures" 2>/dev/null

echo "== 0. the API, the accounts, a club IN SETUP with its board, a season and a group"
req GET /check ""; expect "GET /check" 200
account adm Admin; $Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra; PRES=$TOKEN; account taj Tanja; TAJ=$TOKEN; account blag Blanka; BLAG=$TOKEN
account mama Marta; MAMA=$TOKEN; account tata Tomo; TATA=$TOKEN; account baka Bara; BAKA=$TOKEN
account clan Cvita; CLAN=$TOKEN; account stranac Stipe; STR=$TOKEN; account kriv Kruno; KRIV=$TOKEN
[ -n "$ADM" ] && [ -n "$PRES" ] && [ -n "$TAJ" ] && [ -n "$BLAG" ] && [ -n "$MAMA" ] && [ -n "$TATA" ] && [ -n "$BAKA" ] && [ -n "$CLAN" ] && [ -n "$STR" ] && [ -n "$KRIV" ] && ok "ten verified accounts" || no "accounts"
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E10 $RUN Čakovec\",\"ShortName\":\"E10 $RUN\",\"Address\":\"Športska 10\",\"PostalCode\":\"40000\",\"City\":\"Čakovec\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"
C=$(j .ClubID); [ -n "$C" ] && [ "$C" != null ] && ok "our admin makes the club (setup) with its president" || no "club"
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"; expect "the secretary" 201 '.Result == "added"'
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"; expect "the treasurer" 201 '.Result == "added"'
req POST "/clubs/$C/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$C/seasons" "$TAJ" '{"Name":"2026/27","StartDate":"2026-08-01","EndDate":"2027-07-31"}'
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; G=$(j .GroupID); expect "a season and a group" 201 '.GroupID > 0'

echo "== 1. the member records (they exist before any account does)"
add(){ req POST "/clubs/$C/members" "$TAJ" "$1"; echo "$(j .MemberID)"; }
A=$(add "{\"Name\":\"Luka\",\"Surname\":\"Horvatić\",\"BirthDate\":\"2015-05-05\",\"Sex\":\"m\",\"JoinedDate\":\"2024-09-01\",\"GroupIDs\":[$G],\"Contacts\":[{\"Name\":\"Marta Horvatić\",\"Relation\":\"mother\",\"Email\":\"$(E mama)\",\"Phone\":\"+385911112222\"},{\"Name\":\"Novi Tata\",\"Relation\":\"father\",\"Email\":\"$(E novitata)\"}]}")
B=$(add "{\"Name\":\"Ema\",\"Surname\":\"Kovačić\",\"BirthDate\":\"2016-03-03\",\"Sex\":\"f\",\"GroupIDs\":[$G],\"Contacts\":[{\"Name\":\"Nova Mama\",\"Relation\":\"mother\",\"Email\":\"$(E novamama)\"}]}")
CC=$(add "{\"Name\":\"Filip\",\"Surname\":\"Babić\",\"BirthDate\":\"2014-07-07\",\"Sex\":\"m\",\"GroupIDs\":[$G],\"Contacts\":[{\"Name\":\"Stipe Babić\",\"Relation\":\"father\",\"Phone\":\"+385913334444\"}]}")
D=$(add "{\"Name\":\"Cvita\",\"Surname\":\"Odrasla\",\"BirthDate\":\"1990-01-01\",\"Sex\":\"f\",\"Category\":\"supporting\",\"Contacts\":[{\"Name\":\"Cvita Odrasla\",\"Relation\":\"self\",\"Email\":\"$(E clan)\"}]}")
EE=$(add "{\"Name\":\"Nika\",\"Surname\":\"Horvatić\",\"BirthDate\":\"2017-09-09\",\"Sex\":\"f\",\"GroupIDs\":[$G],\"Contacts\":[{\"Name\":\"Marta Horvatić\",\"Relation\":\"mother\",\"Email\":\"$(E mama)\"}]}")
F=$(add "{\"Name\":\"Bez\",\"Surname\":\"Kontakta\",\"BirthDate\":\"2015-01-01\"}")
S16=$(add "{\"Name\":\"Dino\",\"Surname\":\"Šesnaest\",\"BirthDate\":\"$(yearsAgo 16 -40)\",\"Sex\":\"m\",\"Contacts\":[{\"Name\":\"Marta Horvatić\",\"Relation\":\"mother\",\"Email\":\"$(E mama)\"}]}")
S15=$(add "{\"Name\":\"Mali\",\"Surname\":\"Petnaest\",\"BirthDate\":\"$(yearsAgo 15 -40)\"}")
NB=$(add "{\"Name\":\"Bez\",\"Surname\":\"Datuma\",\"Contacts\":[{\"Name\":\"Bez Datuma\",\"Relation\":\"self\",\"Email\":\"$(E bezdatuma)\"}]}")
L=$(add "{\"Name\":\"Otišao\",\"Surname\":\"Član\",\"BirthDate\":\"2015-02-02\",\"Contacts\":[{\"Name\":\"Roditelj\",\"Relation\":\"mother\",\"Email\":\"$(E otisao)\"}]}")
req PUT "/members/$L/left" "$TAJ" "{\"LeftDate\":\"$TODAY\",\"Reason\":\"selidba\"}"
[ -n "$A" ] && [ -n "$B" ] && [ -n "$CC" ] && [ -n "$D" ] && [ -n "$EE" ] && [ -n "$F" ] && [ -n "$S16" ] && [ -n "$S15" ] && [ -n "$NB" ] && [ -n "$L" ] && [ "$L" != null ] && ok "ten member records, none claimed" || no "members"
req GET "/clubs/$C/members?Status=all" "$TAJ"; expect "the console's list: every record 'none', Claimed 0, no guardians" 200 '([.members[] | select(.ClaimState != "none" or .Claimed != 0 or .Guardians != "")] | length) == 0 and (.members | length) == 10'

echo "== 2. IN SETUP: the batch is PREPARED and nothing is sent"
NOTIF0=$($Q -N -e "SELECT COUNT(*) FROM Notifications"); MAIL0=$($Q -N -e "SELECT COUNT(*) FROM MailLog")
req POST "/clubs/$C/members/invites" "$BLAG" "{\"MemberIDs\":[$A]}"; expectCode "the treasurer does not invite (403, 117002)" 403 117002
req POST "/clubs/$C/members/invites" "$STR" "{\"MemberIDs\":[$A]}"; expectCode "nor somebody with no role there (403, 117001)" 403 117001
req POST "/clubs/$C/members/invites" "$TAJ" "{\"MemberIDs\":[$A,$B,$CC,$D,$EE]}"
expect "A BATCH TO FIVE MEMBERS: five invitations queued, one member has no e-mail, PREPARED (the club is in setup)" 201 ".summary.Queued == 5 and .summary.Skipped == 1 and .summary.Prepared == 1 and ([.results[] | select(.MemberID == $A)] | length) == 2 and ([.results[] | select(.MemberID == $CC)][0].Skip == \"noEmail\")"
sendInvites
check "in setup the worker sends NOTHING: no mail" "${#TOKENS[@]}" 0
check "and no mail-log row, no alert" "$($Q -N -e "SELECT (SELECT COUNT(*) FROM MailLog) - $MAIL0 + (SELECT COUNT(*) FROM Notifications) - $NOTIF0")" 0
check "the five invitations wait as 'queued', with no token" "$($Q -N -e "SELECT CONCAT(COUNT(*), '/', SUM(Status='queued'), '/', SUM(TokenHash IS NULL)) FROM MemberInvites WHERE ClubID=$C")" "5/5/5"
req GET /members/invites/received "$MAMA"; expect "the invited parent sees nothing yet" 200 '(.received | length) == 0'
req GET "/clubs/$C/members/invites" "$TAJ"; expect "the console: 5 queued, 'prepared'" 200 '.summary.Queued == 5 and .summary.Prepared == 1 and (.invites | length) == 5 and ([.invites[].Status] | unique) == ["queued"]'
req GET "/clubs/$C/members?Claim=invited" "$TAJ"; expect "the list's filter 'invited': the four members with an invitation" 200 '(.members | length) == 4 and ([.members[].ClaimState] | unique) == ["invited"]'
req GET "/clubs/$C/checklist" "$PRES"; expect "the checklist's 'preview' line is built and not done yet" 200 '([.lines[] | select(.Key == "preview")][0] | .Task == 0 and .Done == 0)'
req GET "/clubs/$C/members/invites/preview?Seen=1" "$PRES"; expect "the board looks at what parents will get: the mail, and who can be reached" 200 ".preview.Members == 9 and .preview.Queued == 5 and (.mail.Html | contains(\"E10 $RUN\")) and (.mail.Subject | contains(\"E10 $RUN\")) and (.letter.Link | contains(\"/p/\"))"
req GET "/clubs/$C/checklist" "$PRES"; expect "and the 'preview' line is green" 200 '([.lines[] | select(.Key == "preview")][0].Done == 1)'
# a letter may be prepared in setup; its code does not claim until the club is active
STATUS=$(curl -s -o "$OUTDIR/pisma-setup.pdf" -D "$TMP/h.txt" -w '%{http_code}' -X POST "$API/clubs/$C/members/claim-letters" -H "Authorization: Bearer $TAJ" -H 'Content-Type: application/json' --data "{\"MemberIDs\":[$F]}")
CODE0=$(node bin/pdfClaimCodes.js "$OUTDIR/pisma-setup.pdf" | head -1)
[ "$STATUS" = 201 ] && [ ${#CODE0} = 11 ] && ok "a letter can be prepared in setup" || { BODY="$CODE0"; no "letter in setup"; }
req POST /members/claim/check "$STR" "{\"Code\":\"$CODE0\"}"; expectCode "its code does not claim while the club is in setup (117009)" 406 117009

echo "== 3. ACTIVE: the batch goes out"
$Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$C"
sendInvites; sentNow
check "five mails with a link went out (logged, not sent: the code profile)" "${#TOKENS[@]}" 5
check "the five are 'pending' for 14 days, each with its token's HASH" "$($Q -N -e "SELECT CONCAT(SUM(Status='pending'), '/', SUM(CHAR_LENGTH(TokenHash)=64), '/', SUM(DATEDIFF(ExpiresAt, NOW()) IN (13,14))) FROM MemberInvites WHERE ClubID=$C")" "5/5/5"
check "no token is stored" "$($Q -N -e "SELECT COUNT(*) FROM MemberInvites WHERE ClubID=$C AND TokenHash IN ('${TOKENS[0]}','${TOKENS[1]}')")" 0
check "the accounts that exist got the alert member_invite (the mother two, the adult member one)" "$($Q -N -e "SELECT CONCAT((SELECT COUNT(*) FROM Notifications WHERE Type='member_invite' AND UserID=$(uidOf mama)), '/', (SELECT COUNT(*) FROM Notifications WHERE Type='member_invite' AND UserID=$(uidOf clan)))")" "2/1"
check "the alert says 'NK ...: Luka H.'" "$($Q -N -e "SELECT COUNT(*) FROM Notifications WHERE Type='member_invite' AND UserID=$(uidOf mama) AND Message='E10 $RUN: Luka H.'")" 1

echo "== 4. A NEW E-MAIL CLAIMS THROUGH THE LINK FROM THE LOG"
TB=$(tokenFor novamama $B)
inviteRead "$TB"; expect "the site's page: a claim invitation, the member as 'Ema K.', no account yet" 200 ".Kind == \"member\" and .Children == \"Ema K.\" and .ClubName == \"E10 $RUN\" and .Relation == \"mother\" and .EmailHasAccount == 0 and .Blocked == 0"
inviteSignup "$TB" "Nova"; expect "she sets a password: the account is made and THE CLAIM ATTACHES" 201 '.Kind == "member" and .Attached == 1'
login "$(E novamama)" "$PW" novamama; NOVA=$TOKEN
req GET /members/mine "$NOVA"; expect "the new parent sees her child in the club (level full)" 200 ".members | length == 1 and .[0].MemberID == $B and .[0].Level == \"full\" and .[0].Name == \"Ema\" and .[0].Groups == \"U11\""
PB=$(j '.members[0].PersonID')
req GET /persons "$NOVA"; expect "'Moja djeca': the person was made from the record, she is its mother" 200 ".children | length == 1 and .[0].PersonID == $PB and .[0].Name == \"Ema\" and .[0].BirthDate[0:10] == \"2016-03-03\" and .[0].Relation == \"mother\" and .[0].Level == \"full\""
inviteRead "$TB"; expectCode "the link is spent (117101)" 406 117101
req GET "/members/$B" "$TAJ"; expect "the console: claimed, with the guardian who claimed (name and relation)" 200 '.member.Claimed == 1 and .member.ClaimState == "claimed" and (.guardians | length) == 1 and .guardians[0].Name == "Nova" and .guardians[0].Relation == "mother" and (.guardians[0] | has("Email") | not)'
req GET "/clubs/$C/members?Claim=claimed" "$TAJ"; expect "and in the list" 200 "(.members | length) == 1 and .members[0].MemberID == $B and (.members[0].Guardians | contains(\"Nova E2E (mother)\"))"

echo "== 5. AN EXISTING ACCOUNT CONFIRMS"
req GET /members/invites/received "$MAMA"; expect "the mother sees the two invitations: 'the club tied you to Luka H.'" 200 "(.received | length) == 2 and ([.received[].MemberName] | sort) == [\"Luka H.\",\"Nika H.\"] and .received[0].ClubName == \"E10 $RUN\" and .received[0].IsSelf == 0"
IA=$(j '[.received[] | select(.MemberName == "Luka H.")][0].InviteID'); IE=$(j '[.received[] | select(.MemberName == "Nika H.")][0].InviteID')
req POST "/members/invites/$IA/decide" "$STR" '{"Accept":1,"Relation":"mother"}'; expectCode "somebody else cannot take her invitation (117101)" 406 117101
req GET /members/mine "$MAMA"; expect "nothing attached unasked" 200 '(.members | length) == 0'
req POST "/members/invites/$IA/decide" "$MAMA" '{"Accept":1,"Relation":"mother"}'; expect "she confirms" 201 ".Accepted == 1 and .MemberID == $A"
PA=$(j .PersonID)
req GET /members/mine "$MAMA"; expect "and sees Luka in the club" 200 "(.members | length) == 1 and .members[0].MemberID == $A and .members[0].Level == \"full\" and .members[0].PersonID == $PA"
# "matched to a child the claimer is already tied to (name and date of birth, with the parent's OK)"
req POST /persons/children "$MAMA" '{"Name":"Nika","Surname":"Horvatić","BirthDate":"2017-09-09","Sex":"f","Relation":"mother"}'; PN=$(j .PersonID)
req GET /members/invites/received "$MAMA"; expect "for Nika the app offers the child she already has (MatchPersonID)" 200 "(.received | length) == 1 and .received[0].MatchPersonID == $PN"
PERSONS0=$($Q -N -e "SELECT COUNT(*) FROM Persons")
req POST "/members/invites/$IE/decide" "$MAMA" "{\"Accept\":1,\"Relation\":\"mother\",\"PersonID\":$PA}"; expectCode "a child that does not match is refused (117545)" 406 117545
req POST "/members/invites/$IE/decide" "$MAMA" "{\"Accept\":1,\"Relation\":\"mother\",\"PersonID\":$PN}"; expect "she says yes: the record points at HER EXISTING child" 201 ".Accepted == 1 and .PersonID == $PN"
check "no second person was made" "$($Q -N -e "SELECT COUNT(*) FROM Persons")" "$PERSONS0"
# the adult member: the person is the claimer's own
req GET /members/invites/received "$CLAN"; ID=$(j '.received[0].InviteID'); expect "the adult member's invitation says 'this is you'" 200 '.received[0].IsSelf == 1'
req POST "/members/invites/$ID/decide" "$CLAN" '{"Accept":1}'; expect "she confirms" 201 ".MemberID == $D"
req GET /members/mine "$CLAN"; expect "FOR AN ADULT MEMBER THE PERSON IS THE CLAIMER'S OWN (level own)" 200 ".members[0].MemberID == $D and .members[0].Level == \"own\""
check "the record points at her own person" "$($Q -N -e "SELECT (SELECT PersonID FROM ClubMembers WHERE MemberID=$D) = (SELECT PersonID FROM Persons WHERE UserID=$(uidOf clan))")" 1

echo "== 6. THE FATHER INVITED BY THE CLUB SEES THE SAME CHILD"
TT=$(tokenFor novitata $A)
inviteSignup "$TT" "Novi" "father"; expect "the father (a new e-mail, the club's second contact) takes his link" 201 '.Kind == "member" and .Attached == 1'
login "$(E novitata)" "$PW" novitata; NTATA=$TOKEN
req GET /members/mine "$NTATA"; expect "he sees the SAME member, and THE SAME PERSON as the mother" 200 ".members[0].MemberID == $A and .members[0].PersonID == $PA and .members[0].Level == \"full\""
req GET "/persons/$PA" "$NTATA"; expect "two adults of one child: by name and relation only" 200 '(.adults | length) == 2 and ([.adults[].Relation] | sort) == ["father","mother"] and ([.adults[] | has("Email") or has("Phone") or has("UserID")] | any | not)'
req GET /persons "$NTATA"; expect "and he does not see her other child" 200 '(.children | length) == 1'
# the second parent of an already claimed member, invited one by one from the member's page (an existing account)
req POST "/members/$B/invites" "$BLAG" "{\"Email\":\"$(E tata)\",\"Relation\":\"father\"}"; expectCode "the treasurer does not (403, 117002)" 403 117002
req POST "/members/$B/invites" "$TAJ" "{\"Email\":\"$(E tata)\",\"Name\":\"Tomo\",\"Relation\":\"father\"}"; expect "the secretary invites Ema's father (he has an account)" 201 '.InviteID > 0 and .Prepared == 0'
sleep 2; req GET /members/invites/received "$TATA"; ID=$(j '.received[0].InviteID'); expect "he gets it at once (the worker is kicked)" 200 '(.received | length) == 1 and .received[0].MemberName == "Ema K."'
req POST "/members/invites/$ID/decide" "$TATA" '{"Accept":1}'; expect "and confirms (the club's record says 'father')" 201 ".MemberID == $B and .PersonID == $PB"
req POST "/members/$B/invites" "$TAJ" "{\"Email\":\"$(E tata)\",\"Relation\":\"father\"}"; expectCode "inviting somebody already tied is refused (117546)" 406 117546
req POST "/members/$D/invites" "$TAJ" "{\"Email\":\"$(E tata)\",\"Relation\":\"father\"}"; expectCode "a guardian is not invited to a member of full age (117544)" 406 117544
req POST "/members/$L/invites" "$TAJ" "{\"Email\":\"$(E tata)\",\"Relation\":\"father\"}"; expectCode "nor to a member who left (117541)" 406 117541

echo "== 7. A CODE FROM A LETTER CLAIMS A CHILD; A SECOND USE IS REFUSED"
STATUS=$(curl -s -o "$OUTDIR/pisma.pdf" -D "$TMP/h.txt" -w '%{http_code}' -X POST "$API/clubs/$C/members/claim-letters" -H "Authorization: Bearer $BLAG" -H 'Content-Type: application/json' --data "{\"MemberIDs\":[$CC]}"); BODY=$(head -c 200 "$OUTDIR/pisma.pdf")
expectCode "the treasurer prints no letters (403, 117002)" 403 117002
STATUS=$(curl -s -o "$OUTDIR/pisma.pdf" -D "$TMP/h.txt" -w '%{http_code}' -X POST "$API/clubs/$C/members/claim-letters" -H "Authorization: Bearer $TAJ" -H 'Content-Type: application/json' --data "{\"MemberIDs\":[$CC,$F,$L]}")
CODES=($(node bin/pdfClaimCodes.js "$OUTDIR/pisma.pdf"))
[ "$STATUS" = 201 ] && head -c 5 "$OUTDIR/pisma.pdf" | grep -q '%PDF' && grep -qi 'x-letters: 2' "$TMP/h.txt" && [ ${#CODES[@]} = 2 ] && ok "the secretary prints the letters: a PDF, a page and a code per current member (the one who left gets none)" || { BODY="${CODES[*]}"; no "letters"; }
# the letters are ordered by surname: Babić, Kontakta
CODE_C=${CODES[0]}; CODE_F=${CODES[1]}; PLAIN_C=$(echo "$CODE_C" | tr -d '-')
check "the database holds only a hash of the code, with an expiry" "$($Q -N -e "SELECT CONCAT(CHAR_LENGTH(ClaimCodeHash), '/', ClaimCodeHash NOT LIKE '%$PLAIN_C%', '/', DATEDIFF(ClaimCodeExpiresAt, NOW()) BETWEEN 89 AND 90) FROM ClubMembers WHERE MemberID=$CC")" "64/1/1"
check "the letter printed in setup is dead: a new letter replaced its code" "$($Q -N -e "SELECT COUNT(*) FROM ClubMembers WHERE MemberID=$F AND ClaimCodeHash IS NOT NULL")" 1
req POST /members/claim/check "$STR" "{\"Code\":\"$CODE0\"}"; expectCode "(the old code: 117548)" 406 117548
req GET "/members/$CC" "$TAJ"; expect "the console: 'letter', with the code's expiry and never the code" 200 '.member.ClaimState == "letter" and (.member.ClaimCodeExpiresAt != null) and (.member | has("ClaimCodeHash") | not)'
req POST /members/claim/check "$STR" "{\"Code\":\"$(echo "$CODE_C" | tr 'A-Z' 'a-z' | sed 's/-/ /')\"}"; expect "the parent types the code (lower case, a space): THE CHILD'S NAME AND DATE OF BIRTH, to check" 201 '.claim.Name == "Filip" and .claim.Surname == "Babić" and .claim.BirthDate[0:10] == "2014-07-07" and .claim.CanGuardian == 1 and .claim.CanSelf == 0 and .claim.Claimed == 0 and (.matches | length) == 0'
req POST /members/claim "$STR" "{\"Code\":\"$CODE_C\",\"As\":\"self\"}"; expectCode "'this is me' for a 12-year-old is refused (117553)" 406 117553
req POST /members/claim "$STR" "{\"Code\":\"$CODE_C\",\"As\":\"guardian\"}"; expectCode "he must say mama, tata or skrbnik (117547)" 406 117547
req POST /members/claim "$STR" "{\"Code\":\"$CODE_C\",\"As\":\"guardian\",\"Relation\":\"father\"}"; expect "he confirms: THE CODE CLAIMS THE CHILD" 201 ".MemberID == $CC and .PersonID > 0 and .ClubName == \"E10 $RUN\""
req GET /members/mine "$STR"; expect "and he sees Filip in the club" 200 ".members[0].MemberID == $CC and .members[0].Level == \"full\""
req POST /members/claim "$TATA" "{\"Code\":\"$CODE_C\",\"As\":\"guardian\",\"Relation\":\"father\"}"; expectCode "A SECOND USE IS REFUSED: the code is dead (117548)" 406 117548
req POST /members/claim/check "$TATA" "{\"Code\":\"$CODE_C\"}"; expectCode "also for a look (117548)" 406 117548
check "the used code is gone from the record" "$($Q -N -e "SELECT COUNT(*) FROM ClubMembers WHERE MemberID=$CC AND ClaimCodeHash IS NULL")" 1
grep -q "$CODE_C\|$PLAIN_C" "$LOG" && { STATUS=""; BODY="found"; no "the code is in the API's log"; } || ok "the code is not in the API's log"
# the secretary can make a new one (for the second parent)
STATUS=$(curl -s -o "$OUTDIR/pisma2.pdf" -w '%{http_code}' -X POST "$API/clubs/$C/members/claim-letters" -H "Authorization: Bearer $TAJ" -H 'Content-Type: application/json' --data "{\"MemberIDs\":[$CC]}"); CODE_C2=$(node bin/pdfClaimCodes.js "$OUTDIR/pisma2.pdf" | head -1)
req POST /members/claim/check "$TATA" "{\"Code\":\"$CODE_C2\"}"; expect "the secretary makes a new one: the second adult sees the record is already claimed" 201 '.claim.Claimed == 1 and .claim.Mine == 0'

echo "== 8. A GUARDIAN OF MEMBER A GETS 'NOT FOUND' FOR MEMBER B"
req GET "/members/mine/$CC" "$STR"; expect "his own child: yes" 200 ".member.MemberID == $CC and .member.Level == \"full\""
req GET "/members/mine/$A" "$STR"; expectCode "another member: not found (403, 117501)" 403 117501
req PUT "/members/mine/$A/payer" "$STR" '{"GuardianID":0}'; expectCode "its payer (403, 117501)" 403 117501
req PUT "/members/mine/$A/contact" "$STR" '{"Phone":"+385999999999"}'; expectCode "its contact (403, 117501)" 403 117501
req POST "/members/mine/$A/requests" "$STR" '{"Kind":"correction","Corrections":[{"Field":"Name","Value":"Hak"}]}'; expectCode "a correction (403, 117501)" 403 117501
req POST "/members/mine/$A/requests" "$STR" '{"Kind":"leave"}'; expectCode "leaving (403, 117501)" 403 117501
req GET "/members/mine/$F" "$MAMA"; expectCode "a record nobody claimed is nobody's (403, 117501)" 403 117501
req GET "/members/$A" "$STR"; expectCode "and the club's side of it is closed to a parent (403, 117501)" 403 117501

echo "== 9. PAYERS, AND WHAT A HELPER MAY READ"
req POST /persons/invites "$MAMA" "{\"Email\":\"$(E baka)\",\"Relation\":\"grandmother\",\"ChildIDs\":[$PA]}"; expect "the mother adds a grandmother (a helper)" 201 '.Level == "helper"'
req GET /persons/invites/received "$BAKA"; req POST "/persons/invites/$(j '.received[0].InviteID')/decide" "$BAKA" '{"Accept":1}'; expect "who accepts" 201 '.Attached == 1'
req GET "/members/mine/$A" "$MAMA"; expect "a guardian's view: the record, the child's adults by name, who pays (EVERY GUARDIAN by default), her own contact" 200 '.member.MemberNo > 0 and .member.BirthDate != null and (.member | has("OibEnc") | not) and (.adults | length) == 3 and ([.adults[] | select(.Level == "full") | .IsPayer] | all) and ([.adults[] | select(.Level == "helper")][0].IsPayer == 0) and ([.adults[] | has("Email") or has("Phone") or has("UserID")] | any | not) and .myContact.Phone == "+385911112222"'
GB=$(j '[.adults[] | select(.Level == "helper")][0].GuardianID'); GT=$(j '[.adults[] | select(.Relation == "father")][0].GuardianID')
req GET "/members/mine/$A" "$BAKA"; check "A HELPER READS the name, the club, the groups and whether she pays -- nothing else" "$(keys .member)" "ClubID,ClubName,HasLeft,IsPayer,Level,MemberID,Name,Surname"
expect "no adults, no contact, no requests for a helper" 200 '.member.Level == "helper" and .member.IsPayer == 0 and (.adults | length) == 0 and .myContact == null and (.requests | length) == 0 and (.groups | length) == 1'
req GET /members/mine "$BAKA"; expect "her list: no member number and no category" 200 '.members[0].Level == "helper" and .members[0].MemberNo == null and .members[0].Category == null'
check "by default a helper may not see the fees (MemberFeesAccessCheck)" "$($Q -N -e "CALL MemberFeesAccessCheck($(uidOf baka), $A, @c, @l); SELECT CONCAT(@c, '/', @l)")" "0/helper"
check "the fees go to every guardian (MemberPayersGet)" "$($Q -N -e "CALL MemberPayersGet($A)" | awk '$1=="payers"{print $NF}' | sort | uniq -c | awk '{print $1":"$2}' | paste -sd, -)" "2:guardian"
req PUT "/members/mine/$A/payer" "$BAKA" "{\"GuardianID\":$GB}"; expectCode "a helper cannot name a payer (403, 117302)" 403 117302
req PUT "/members/mine/$A/payer" "$MAMA" '{"GuardianID":999999}'; expectCode "a payer must be an adult of that child (117555)" 406 117555
req PUT "/members/mine/$A/payer" "$MAMA" "{\"GuardianID\":$GB}"; expect "A GUARDIAN NAMES ONE PAYER, WHO MAY BE A HELPER" 200 ".PayerGuardianID == $GB"
req GET "/members/mine/$A" "$BAKA"; expect "the helper now reads that she pays" 200 '.member.IsPayer == 1'
check "and may see the fees" "$($Q -N -e "CALL MemberFeesAccessCheck($(uidOf baka), $A, @c, @l); SELECT @c")" 1
check "the fees go to her alone (named)" "$($Q -N -e "CALL MemberPayersGet($A)" | awk '$1=="payers"{print $2":"$NF}')" "$(uidOf baka):named"
req GET "/members/mine/$A" "$MAMA"; expect "the guardians see who pays" 200 '([.adults[] | select(.IsPayer == 1)] | length) == 1 and ([.adults[] | select(.IsNamedPayer == 1)][0].Level == "helper")'
req POST "/members/mine/$A/requests" "$BAKA" '{"Kind":"leave"}'; expectCode "a helper asks the club nothing (403, 117302)" 403 117302
req PUT "/members/mine/$A/contact" "$BAKA" '{"Phone":"+385955555555"}'; expectCode "and changes no contact (403, 117302)" 403 117302

echo "== 10. A GUARDIAN'S CORRECTIONS: contact details at once; a statutory field is a request"
req PUT "/members/mine/$A/contact" "$MAMA" '{"Phone":"+385 98 765 4321","Address":"Nova ulica 5","PostalCode":"40000","City":"Čakovec"}'; expect "the mother changes her phone and the address" 200 ".MemberID == $A"
req GET "/members/$A" "$TAJ"; expect "CONTACT DETAILS CHANGE AT ONCE in the club's record; the father's row is untouched" 200 '.member.Address == "Nova ulica 5" and .member.City == "Čakovec" and ([.contacts[] | select(.Relation == "mother")][0].Phone == "+385 98 765 4321") and ([.contacts[] | select(.Relation == "father")][0].Name == "Novi Tata") and (.changes | length) == 0'
req POST "/members/mine/$A/requests" "$MAMA" '{"Kind":"correction","Corrections":[{"Field":"BirthDate","Value":"2099-01-01"}]}'; expectCode "a birth date in the future is refused (117552)" 406 117552
req POST "/members/mine/$A/requests" "$MAMA" '{"Kind":"correction","Corrections":[{"Field":"JoinedDate","Value":"2020-01-01"}]}'; expectCode "only the name, the OIB and the birth date can be asked (42098)" 406 42098
OIBA=$(oib)
req POST "/members/mine/$A/requests" "$MAMA" "{\"Kind\":\"correction\",\"Corrections\":[{\"Field\":\"BirthDate\",\"Value\":\"2015-05-06\"},{\"Field\":\"Oib\",\"Value\":\"$OIBA\"}],\"Note\":\"Krivo je upisan dan.\"}"; expect "she sends two corrections: the date of birth and the OIB" 201 '(.requests | length) == 2'
req GET "/members/mine/$A" "$MAMA"; expect "the record is NOT changed yet; she sees her open requests (the OIB's value is not echoed)" 200 '.member.BirthDate[0:10] == "2015-05-05" and ([.requests[] | select(.Status == "open")] | length) == 2 and ([.requests[] | select(.Field == "Oib")][0].NewValue == null)'
check "the OIB waits as ciphertext" "$($Q -N -e "SELECT CONCAT(NewValue LIKE 'v%:%', '/', NewValue NOT LIKE '%$OIBA%', '/', CHAR_LENGTH(NewHash)) FROM MemberRequests WHERE MemberID=$A AND Field='Oib'")" "1/1/64"
check "the president and the secretary got the alert member_request" "$($Q -N -e "SELECT COUNT(DISTINCT UserID) FROM Notifications WHERE Type='member_request' AND RefID=$C AND UserID IN ($(uidOf pres),$(uidOf taj))")" 2
req GET "/clubs/$C/members/requests" "$BLAG"; expectCode "the treasurer does not see the requests (403, 117002)" 403 117002
req GET "/clubs/$C/members/requests" "$TAJ"; expect "the secretary sees them: old -> new, who asked, the note; the OIB readable for her" 200 ".summary.Open == 2 and ([.requests[] | select(.Field == \"BirthDate\")][0] | .OldValue == \"2015-05-05\" and .NewValue == \"2015-05-06\" and .ByName == \"Marta E2E\" and .Note == \"Krivo je upisan dan.\") and ([.requests[] | select(.Field == \"Oib\")][0] | .OldValue == null and .NewValue == \"$OIBA\")"
RB=$(j '[.requests[] | select(.Field == "BirthDate")][0].RequestID'); RO=$(j '[.requests[] | select(.Field == "Oib")][0].RequestID')
req POST "/members/requests/$RB/decide" "$BLAG" '{"Accept":1}'; expectCode "the treasurer does not decide (403, 117002)" 403 117002
req POST "/members/requests/$RB/decide" "$TAJ" '{"Accept":1}'; expect "THE SECRETARY ACCEPTS THE CORRECTED DATE OF BIRTH" 201 '.Status == "accepted" and .Field == "BirthDate"'
req GET "/members/$A" "$TAJ"; expect "the record has it, AND IT IS IN THE CHANGE LOG (field, old, new, who)" 200 '.member.BirthDate[0:10] == "2015-05-06" and (.changes | length) == 1 and (.changes[0] | .Field == "BirthDate" and .OldValue == "2015-05-05" and .NewValue == "2015-05-06" and .ByName == "Tanja E2E")'
req POST "/members/requests/$RB/decide" "$TAJ" '{"Accept":1}'; expectCode "once (117551)" 406 117551
req POST "/members/requests/$RO/decide" "$TAJ" '{"Accept":0,"Reason":"Donesite presliku osobne iskaznice."}'; expect "she refuses the OIB with a reason" 201 '.Status == "refused"'
req GET "/members/mine/$A" "$MAMA"; expect "the mother sees both answers, and the reason" 200 '.member.BirthDate[0:10] == "2015-05-06" and .member.HasOib == 0 and ([.requests[] | select(.Field == "BirthDate")][0].Status == "accepted") and ([.requests[] | select(.Field == "Oib")][0] | .Status == "refused" and .DecideReason == "Donesite presliku osobne iskaznice.")'
check "and got the alert member_request_decided twice" "$($Q -N -e "SELECT COUNT(*) FROM Notifications WHERE Type='member_request_decided' AND RefID=$A AND UserID=$(uidOf mama)")" 2
check "both decisions are audited, with the field's name and no value" "$($Q -N -e "SELECT CONCAT(COUNT(*), '/', SUM(Summary LIKE '%2015%' OR Summary LIKE '%$OIBA%' OR IFNULL(Details,'') LIKE '%$OIBA%')) FROM AdminActions WHERE Action='member.request-decide' AND TargetID IN ($RB,$RO) AND Result=1")" "2/0"

echo "== 11. LEAVE A CLUB IS A REQUEST TO THE SECRETARY"
req POST "/members/mine/$EE/requests" "$MAMA" '{"Kind":"leave","Note":"Selimo se u Split."}'; expect "the mother asks to take Nika out" 201 '.requests[0].Kind == "leave"'
req GET "/members/mine/$EE" "$MAMA"; expect "nothing has changed: the end date is the club's to set" 200 '.member.HasLeft == 0 and .requests[0].Kind == "leave" and .requests[0].Status == "open"'
req GET "/clubs/$C/members/requests" "$TAJ"; RL=$(j '[.requests[] | select(.Kind == "leave")][0].RequestID'); expect "the secretary sees it" 200 '([.requests[] | select(.Kind == "leave")][0].Note == "Selimo se u Split.")'
req POST "/members/requests/$RL/decide" "$TAJ" "{\"Accept\":1,\"LeftDate\":\"$TODAY\",\"Reason\":\"na zahtjev roditelja\"}"; expect "and accepts it with the end date" 201 '.Status == "accepted" and .Kind == "leave"'
req GET "/members/$EE" "$TAJ"; expect "the member has left on that date, the groups are closed, the change is logged" 200 ".member.LeftDate[0:10] == \"$TODAY\" and .member.LeftReason == \"na zahtjev roditelja\" and ([.groups[] | select(.ToDate == null)] | length) == 0 and .changes[0].Field == \"LeftDate\""
req GET "/members/mine/$EE" "$MAMA"; expect "the claim stays: the mother still sees the history" 200 '.member.HasLeft == 1'

echo "== 12. THE SECRETARY ENDS A GUARDIAN'S LINK, with a reason, audited"
req POST "/members/$A/guardians/$GT/end" "$BLAG" '{"Reason":"pisani zahtjev majke"}'; expectCode "the treasurer cannot (403, 117002)" 403 117002
req POST "/members/$A/guardians/$GT/end" "$MAMA" '{"Reason":"pisani zahtjev majke"}'; expectCode "nor the other guardian, through the club's route (403, 117501)" 403 117501
req POST "/members/$A/guardians/$GT/end" "$TAJ" '{"Reason":"x"}'; expectCode "a reason is needed (117549)" 406 117549
req POST "/members/$B/guardians/$GT/end" "$TAJ" '{"Reason":"pisani zahtjev majke"}'; expectCode "a link of another member is not found (403, 117305)" 403 117305
req POST "/members/$A/guardians/$GT/end" "$TAJ" '{"Reason":"Pisani zahtjev majke od 10.11.2026."}'; expect "the secretary ends the father's link" 201 ".MemberID == $A and .PersonID == $PA"
req GET "/members/mine/$A" "$NTATA"; expectCode "the father no longer sees the child (403, 117501)" 403 117501
req GET "/members/$A" "$TAJ"; expect "the record is still claimed (the mother)" 200 '.member.Claimed == 1 and (.guardians | length) == 1 and .guardians[0].Relation == "mother"'
check "the reason is on the link, and he was told" "$($Q -N -e "SELECT CONCAT((SELECT EndReason FROM Guardians WHERE GuardianID=$GT), '/', (SELECT COUNT(*) FROM Notifications WHERE Type='guardian_removed' AND UserID=$(uidOf novitata) AND RefID=$PA))")" "Pisani zahtjev majke od 10.11.2026./1"
check "audited as member.guardian-end: the refusals and the action" "$($Q -N -e "SELECT CONCAT(SUM(Result=1), '/', SUM(Result=0) >= 3) FROM AdminActions WHERE Action='member.guardian-end' AND TargetID IN ($A,$B)")" "1/1"

echo "== 13. A CHILD'S OWN ACCOUNT FROM 16, tied to the claimed member"
req POST "/members/$S15/invites" "$TAJ" "{\"Email\":\"$(E mali)\",\"Relation\":\"self\"}"; expectCode "under 16 the club cannot invite the child's own address (117553)" 406 117553
req POST "/members/$NB/invites" "$TAJ" "{\"Email\":\"$(E bezdatuma)\",\"Relation\":\"self\"}"; expectCode "nor with no birth date on the record (117553)" 406 117553
req POST "/clubs/$C/members/invites" "$TAJ" "{\"MemberIDs\":[$S16,$NB,$L,$B]}"; expect "a batch says why it skipped: no birth date, left, already tied" 201 "([.results[] | select(.MemberID == $NB)][0].Skip == \"noBirthDate\") and ([.results[] | select(.MemberID == $L)][0].Skip == \"left\") and ([.results[] | select(.MemberID == $B)][0].Skip == \"noEmail\" or [.results[] | select(.MemberID == $B)][0].Skip == \"tied\") and ([.results[] | select(.MemberID == $S16)][0].InviteID > 0)"
sleep 2; req GET /members/invites/received "$MAMA"; ID=$(j '.received[0].InviteID'); req POST "/members/invites/$ID/decide" "$MAMA" '{"Accept":1,"Relation":"mother"}'; expect "the mother claims her 16-year-old" 201 ".MemberID == $S16"
PS=$(j .PersonID)
sendInvites
req POST "/members/$S16/invites" "$TAJ" "{\"Email\":\"$(E dino)\",\"Relation\":\"self\"}"; expect "the club invites the 16-year-old's own e-mail" 201 '.InviteID > 0'
sleep 2; TD=$(lastLink member_invite invite)
inviteRead "$TD"; expect "the site: a claim invitation for the member's own address" 200 '.Kind == "member" and .Relation == "self"'
inviteSignup "$TD" "Dino"; expect "he sets a password" 201 '.Attached == 1'
login "$(E dino)" "$PW" dino; DINO=$TOKEN
req GET /members/mine "$DINO"; expect "HIS ACCOUNT IS TIED TO THE CLAIMED MEMBER (level own), the same person: nothing was copied" 200 ".members[0].MemberID == $S16 and .members[0].Level == \"own\" and .members[0].PersonID == $PS"
req GET /persons "$DINO"; expect "he sees that an adult is tied to him" 200 ".me.PersonID == $PS and .me.Adults == 1 and .me.KeepGuardians == 0"
req GET "/members/mine/$S16" "$MAMA"; expect "under 18 the guardian keeps everything" 200 '.member.Level == "full"'
check "a minor's own account is never a payer: the fees go to the guardian" "$($Q -N -e "CALL MemberPayersGet($S16)" | awk '$1=="payers"{print $2":"$NF}')" "$(uidOf mama):guardian"

echo "== 14. THE RULE AT 18: the notice 30 days before; the links end unless the member keeps them on"
$Q -e "UPDATE Persons SET BirthDate='$(yearsAgo 18 20)' WHERE PersonID=$PS; UPDATE ClubMembers SET BirthDate='$(yearsAgo 18 20)' WHERE MemberID=$S16"
runJob guardians-age18; expect "the daily step: one person noticed, nothing ended" 201 '.Status == "done" and .Summary.noticed == 1 and .Summary.ended == 0'
check "the guardian and the member got the alert guardian_age18" "$($Q -N -e "SELECT COUNT(*) FROM Notifications WHERE Type='guardian_age18' AND RefID=$PS AND UserID IN ($(uidOf mama),$(uidOf dino))")" 2
runJob guardians-age18; expect "a second run notices nobody again" 201 '.Summary.noticed == 0 and .Summary.ended == 0'
req PUT /persons/me/keep-guardians "$DINO" '{"Keep":1}'; expect "the member says: my parents stay" 200 '.KeepGuardians == 1 and .Ended == 0'
$Q -e "UPDATE Persons SET BirthDate='$(yearsAgo 18 -1)' WHERE PersonID=$PS; UPDATE ClubMembers SET BirthDate='$(yearsAgo 18 -1)' WHERE MemberID=$S16"
runJob guardians-age18; expect "18 and kept on: the step ends nothing" 201 '.Summary.ended == 0'
req GET "/members/mine/$S16" "$MAMA"; expect "the mother still sees him" 200 '.member.Level == "full"'
req PUT /persons/me/keep-guardians "$DINO" '{"Keep":0}'; expect "he changes his mind: of full age, the link ends now" 200 '.KeepGuardians == 0 and .Ended == 1'
req GET "/members/mine/$S16" "$MAMA"; expectCode "the mother's access has ended (403, 117501)" 403 117501
check "the fees now go to the member himself" "$($Q -N -e "CALL MemberPayersGet($S16)" | awk '$1=="payers"{print $2":"$NF}')" "$(uidOf dino):own"
# and the step itself ends the links of somebody who never said "keep them": Filip's father, with Filip made 18 by SQL
$Q -e "UPDATE Persons p INNER JOIN ClubMembers m ON m.PersonID=p.PersonID SET p.BirthDate='$(yearsAgo 18 -2)', m.BirthDate='$(yearsAgo 18 -2)' WHERE m.MemberID=$CC"
runJob guardians-age18; expect "the step ends the guardian's link of a member who turned 18" 201 '.Summary.ended == 1'
req GET "/members/mine/$CC" "$STR"; expectCode "his father no longer sees the record (403, 117501)" 403 117501
req GET "/members/$CC" "$TAJ"; expect "the record is 'not claimed' again: the club invites the member himself" 200 '.member.Claimed == 0 and (.guardians | length) == 0'
check "the link says why it ended" "$($Q -N -e "SELECT g.EndReason FROM Guardians g INNER JOIN ClubMembers m ON m.PersonID=g.ChildPersonID WHERE m.MemberID=$CC")" "age18"

echo "== 15. the invitations' list, a revoke, and what the logs hold"
req GET "/clubs/$C/members/invites" "$TAJ"; expect "the console lists the invitations with their states" 200 '.summary.Prepared == 0 and ([.invites[] | select(.Status == "accepted")] | length) >= 6'
req POST "/members/$F/invites" "$TAJ" "{\"Email\":\"$(E netko)\",\"Relation\":\"mother\"}"; IR=$(j .InviteID)
req DELETE "/members/invites/$IR" "$BLAG"; expectCode "the treasurer does not revoke (403, 117002)" 403 117002
req DELETE "/members/invites/$IR" "$TAJ"; expect "the secretary takes an invitation back" 200 ".InviteID == $IR"
check "it is revoked" "$($Q -N -e "SELECT Status FROM MemberInvites WHERE InviteID=$IR")" "revoked"
check "the batches are audited with counts only" "$($Q -N -e "SELECT CONCAT(COUNT(*) >= 2, '/', SUM(Summary LIKE '%@%' OR IFNULL(Details,'') LIKE '%@%')) FROM AdminActions WHERE Action='members.invite-batch' AND TargetID=$C")" "1/0"
check "the letters are audited too" "$($Q -N -e "SELECT COUNT(*) >= 3 FROM AdminActions WHERE Action='members.claim-letters' AND TargetID=$C AND Result=1")" 1
check "no proc failed (Log4Procedures is empty)" "$($Q -N -e "SELECT COUNT(*) FROM Log4Procedures")" 0

echo "== 16. SIX WRONG CODES ARE THROTTLED (per account; only a wrong code counts)"
for i in 1 2 3 4 5; do req POST /members/claim/check "$KRIV" "{\"Code\":\"AAAAA-BBBB$i\"}"; [ "$STATUS" = 406 ] && echo "$BODY" | grep -q 117548 || { no "wrong code $i should be 406 117548"; }; done
ok "five wrong codes: each 'not a valid code' (117548)"
req POST /members/claim/check "$KRIV" '{"Code":"AAAAA-BBBB6"}'; expectCode "THE SIXTH IS THROTTLED (429, 117550)" 429 117550
req POST /members/claim/check "$KRIV" "{\"Code\":\"$CODE_F\"}"; expectCode "and so is a right code, for the hour (429)" 429 117550
req POST /members/claim "$KRIV" "{\"Code\":\"$CODE_F\",\"As\":\"guardian\",\"Relation\":\"mother\"}"; expectCode "the claim itself too (429)" 429 117550
req POST /members/claim/check "$BAKA" "{\"Code\":\"$CODE_F\"}"; expect "another account is not slowed down" 201 '.claim.Name == "Bez"'

echo
echo "== $PASSES passed, $FAILS failed"
[ "$FAILS" = 0 ] || exit 1
