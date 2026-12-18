#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 18 (docs/PLAN.md §4.9; tasks/18-*): THE CHAT WITH THE SAFEGUARDING RULES, through the API,
# on a THROW-AWAY club (repeatable):
#   * THE ROSTER: the U11 group's conversation holds its coaches and the guardians of its players -- NOT the grandmother
#     (pratnja); Dino (16, his own account) is in U13's with his mother; staff and board conversations; nobody else reads
#     them -- not the president, not our admin (403, rule 9); our admin's console has counts only;
#   * MESSAGES: a text, a reply, a reaction, a poll (vote, close), unread counts and read marks, mute, delete for me;
#     THE BODY IS CIPHERTEXT IN THE DATABASE and no text is in the API log;
#   * RULE 1 / 4: the U13 coach's private chat with Dino (16) is REFUSED (117806) and "Poruka igraču i roditeljima" holds
#     the coach, Dino and his mother (auto, cannot leave: 117826; can mute); staff <-> a parent yes; parent <-> parent only
#     when the club allows it and of one group; a helper has no chat (117809);
#   * THE ROSTER FOLLOWS THE CLUB, in the same call: the father the club adds (invited, confirms) appears in U11's
#     conversation; Ema moved to U13 (her mother moves), Ema left (out), back in U11 (in); the father's link ended (out);
#   * RULE 6: a photo where the club has photos off is refused (117810) -- in the staff conversation it goes; switched on,
#     the sender is told who has no "internal photos" consent;
#   * RULE 7 / 8: a reported and then deleted message is still there for the safeguarding contact -- with the report's own
#     copy, and the 90-day copy only after a LOGGED request with a reason (the president may not: 117833); after 90 days
#     the daily step removes it;
#   * RULE 10: a concern goes to the safeguarding contact, encrypted;
#   * a conversation staff make: a minor brings their guardian (auto, not removable); a parent cannot make one (117823);
#   * SETUP: staff talk among themselves; nothing goes to parents (117009); the export holds my messages, opened.
#
#   PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh -- bash bin/e2eTask18.sh   # starts the API from dist/ and stops it
#   bash bin/e2eTask18.sh                      # the API already running locally on 5190
#
# * The CODE PROFILE ONLY, MAIL_SEND=0. It WRITES to the local database: accounts e2e18-<run>-*@example.com (one made our
#   admin by SQL), the clubs "E18 <run>" and "E18S <run>". Files in /tmp/nt18-e2e. Prints PASS / FAIL per check, exits 1 on any.
# ---------------------------------------------------------------------------
source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}
if [ "${ON_SERVER}" = "1" ] || [ "${DEPLOY_ENV}" != "code" ]; then
    echo "ERROR: the end-to-end run is for the local (code) profile only." >&2
    exit 1
fi
resolveDbCreds || exit 1
for t in curl jq node; do command -v $t >/dev/null 2>&1 || { echo "ERROR: $t not found" >&2; exit 1; }; done
LOG="${HOMEDIR}logs/$(date +%Y%m)/$(date +%Y-%m-%d).log"
[ -f "${LOG}" ] || { echo "ERROR: no API log at ${LOG} -- is the API running here?" >&2; exit 1; }
Q(){ MYSQL_PWD="${PASSWORD}" mysql --default-character-set=utf8mb4 -h "${HOSTNAME}" -u "${USER}" "${DATABASE}" "$@"; }
API=http://localhost:5190/api/v1
RUN=$(date +%s)
OUTDIR=/tmp/nt18-e2e; mkdir -p "$OUTDIR"
FAILS=0; PASSES=0
ok(){ PASSES=$((PASSES+1)); echo "PASS  $1"; }
no(){ FAILS=$((FAILS+1)); echo "FAIL  $1  -- got: ${STATUS} ${BODY:0:700}"; }
req(){ local m=$1 p=$2 t=$3 b=$4; local out
  if [ -n "$b" ]; then out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H 'Content-Type: application/json' ${t:+-H "Authorization: Bearer $t"} ${PROOF:+-H "X-Reauth-Proof: $PROOF"} --data "$b")
  else out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" ${t:+-H "Authorization: Bearer $t"} ${PROOF:+-H "X-Reauth-Proof: $PROOF"}); fi
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
# upload CONV TOKEN FILE... -> POST /chat/conversations/:id/photos (multipart)
upload(){ local c=$1 t=$2; shift 2; local args=(); for f in "$@"; do args+=(-F "files=@$f;type=image/jpeg"); done
  local out; out=$(curl -s -w '\n%{http_code}' -X POST "$API/chat/conversations/$c/photos" -H "Authorization: Bearer $t" "${args[@]}" -F "Caption=Slika s treninga")
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
expect(){ if [ "$STATUS" = "$2" ] && { [ -z "$3" ] || [ "$(echo "$BODY" | jq -r "$3" 2>/dev/null)" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
expectCode(){ if [ "$STATUS" = "$2" ] && echo "$BODY" | grep -q "$3"; then ok "$1"; else no "$1 (want $2 $3)"; fi; }
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
devOf(){ printf '%s' "e2e18-$RUN-$1-0000000000000000000000000000" | cut -c1-36; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"$(devOf $3)\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"${4:-Test}\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
account(){ signup "$(E $1)" "$PW" "$2" "${3:-E2E}"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1"; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
uidOf(){ Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
day(){ node -e 'const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+Number(process.argv[1]));console.log(d.toISOString().slice(0,10))' -- "$1"; }
runJob(){ local b="{\"Step\":\"$1\"}"; req POST /admin/jobs/run "$ADM" "$b"
  if [ "$STATUS" = 406 ] && echo "$BODY" | grep -q 4690; then req POST /user/reauth "$ADM" "{\"Password\":\"$PW\"}"; PROOF=$(j .Proof); req POST /admin/jobs/run "$ADM" "$b"; PROOF=""; fi; }
PW='Proba2026x'
E(){ echo "e2e18-$RUN-$1@example.com"; }
YEAR=$(date +%Y); TODAY=$(date +%Y-%m-%d)
convOf(){ Q -N -e "SELECT ConversationID FROM Conversations WHERE ClubID=$1 AND SystemKey='$2'"; }
membersOf(){ Q -N -e "SELECT IFNULL(GROUP_CONCAT(u.Name ORDER BY u.Name SEPARATOR ','), '-') FROM ConversationMembers cm JOIN Users u ON u.UserID=cm.UserID WHERE cm.ConversationID=$1 AND cm.LeftAt IS NULL"; }
# invite EMAIL-TAG RELATION MEMBER -> the secretary invites an existing account to a member; they confirm
claim(){ req POST "/members/$3/invites" "$TAJ" "{\"Email\":\"$(E $1)\",\"Relation\":\"$2\"}"; local t; t=$(tok $1); sleep 2
  req GET /members/invites/received "$t"; local id; id=$(j '.received[0].InviteID')
  if [ "$2" = self ]; then req POST "/members/invites/$id/decide" "$t" '{"Accept":1}'; else req POST "/members/invites/$id/decide" "$t" "{\"Accept\":1,\"Relation\":\"$2\"}"; fi; }
tok(){ eval echo "\$TOK_$1"; }
SECRET="Tajna poruka $RUN: trening se seli u dvoranu"

echo "== run $RUN  (today $TODAY)"
Q -e "DELETE FROM Log4Procedures" 2>/dev/null

echo "== 0. an active club: U11 (Luka, Ema), U13 (Dino, 16, his own account); a coach of each, the board; the parents claim through the club"
req GET /check ""; expect "GET /check" 200
account adm Admin; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra Predsjednica; PRES=$TOKEN; TOK_pres=$TOKEN; account taj Tanja Tajnica; TAJ=$TOKEN; TOK_taj=$TOKEN
account trener Toni Trener; TRENER=$TOKEN; TOK_trener=$TOKEN; account trener13 Iva Trenerica; TRENER13=$TOKEN; TOK_trener13=$TOKEN
account mama Marta Horvatić; MAMA=$TOKEN; TOK_mama=$TOKEN; account tata Tomo Horvatić; TATA=$TOKEN; TOK_tata=$TOKEN
account baka Marija Horvatić; BAKA=$TOKEN; TOK_baka=$TOKEN; account emama Petra Kovačić; EMAMA=$TOKEN; TOK_emama=$TOKEN
account dino Dino Marić; DINO=$TOKEN; TOK_dino=$TOKEN; account dmama Ivana Marić; DMAMA=$TOKEN; TOK_dmama=$TOKEN
[ -n "$ADM" ] && [ -n "$TRENER13" ] && [ -n "$DMAMA" ] && [ -n "$BAKA" ] && ok "twelve verified accounts" || no "accounts"
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E18 $RUN\",\"ShortName\":\"E18 $RUN\",\"Address\":\"Športska 18\",\"PostalCode\":\"42000\",\"City\":\"Varaždin\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"P\",\"Oib\":\"$(oib)\"}"; A=$(j .ClubID)
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"; expect "the secretary" 201
req POST "/clubs/$A/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$A/seasons" "$TAJ" "{\"Name\":\"$YEAR\",\"StartDate\":\"$((YEAR-1))-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"
req POST "/clubs/$A/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; G11=$(j .GroupID)
req POST "/clubs/$A/groups" "$TAJ" "{\"Name\":\"U13\",\"SectionID\":$SEC}"; G13=$(j .GroupID)
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E trener)\",\"Role\":\"coach\",\"GroupIDs\":[$G11]}"; expect "a coach of U11" 201
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E trener13)\",\"Role\":\"coach\",\"GroupIDs\":[$G13]}"; expect "a coach of U13" 201
mem(){ req POST "/clubs/$A/members" "$TAJ" "{\"Name\":\"$1\",\"Surname\":\"$2\",\"BirthDate\":\"$3\",\"JoinedDate\":\"$((YEAR-1))-01-10\",\"GroupIDs\":[$4]}"; j .MemberID; }
LUKA=$(mem Luka Horvatić "$((YEAR-10))-05-05" $G11); EMA=$(mem Ema Kovačić "$((YEAR-10))-06-06" $G11)
DINOM=$(mem Dino Marić "$(day -6000)" $G13)
Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$A"
req PUT "/clubs/$A/safeguarding" "$PRES" "{\"UserID\":$(uidOf taj),\"Password\":\"$PW\"}"; expect "the president names the secretary the safeguarding contact" 200
claim mama mother $LUKA; expect "Luka's mother claims him (the club's invitation, confirmed)" 201
claim emama mother $EMA; expect "Ema's mother claims her" 201
claim dmama mother $DINOM; expect "Dino's mother claims him" 201
claim dino self $DINOM; expect "Dino (16) claims his own record" 201
PL=$(Q -N -e "SELECT PersonID FROM ClubMembers WHERE MemberID=$LUKA")
Q -e "INSERT INTO Guardians (ChildPersonID, AdultUserID, Relation, Level) VALUES ($PL, $(uidOf baka), 'grandmother', 'helper'); CALL ChatRosterSyncPerson($PL);"
[ "$LUKA" -gt 0 ] 2>/dev/null && [ "$DINOM" -gt 0 ] 2>/dev/null && ok "Luka (mother; a grandmother as pratnja), Ema (mother) in U11; Dino (16, own account; mother) in U13" || no "members"

echo "== 1. THE ROSTER: U11's conversation = its coach + the guardians; not the grandmother; nobody else reads it"
C11=$(convOf $A "group:$G11"); C13=$(convOf $A "group:$G13"); CSTAFF=$(convOf $A staff); CBOARD=$(convOf $A board)
check "the system conversations exist: U11, U13, staff, board" "$([ -n "$C11" ] && [ -n "$C13" ] && [ -n "$CSTAFF" ] && [ -n "$CBOARD" ] && echo yes)" "yes"
check "U11 holds the coach and the mothers -- not the grandmother" "$(membersOf $C11)" "Marta,Petra,Toni"
check "U13 holds its coach, Dino (16, own account) and his mother" "$(membersOf $C13)" "Dino,Iva,Ivana"
check "staff: every role; board: the board" "$(membersOf $CSTAFF) | $(membersOf $CBOARD)" "Iva,Petra,Tanja,Toni | Petra,Tanja"
req GET /chat/conversations "$MAMA"; expect "the mother's Poruke: U11 (with the club's name)" 200 "([.conversations[] | select(.ClubID == $A) | .Title] == [\"U11\"]) and (.conversations[0].ClubName == \"E18 $RUN\")"
req GET /chat/conversations "$BAKA"; expect "the grandmother (pratnja) is in no conversation" 200 "([.conversations[] | select(.ClubID == $A)] | length) == 0"
req GET "/chat/conversations/$C11" "$MAMA"
expect "the members: names and why (\"Marta Horvatić, mother of Luka\"), the coach's role" 200 '([.members[] | select(.Name == "Marta Horvatić") | "\(.Standing):\(.Relation):\(.Children)"] == ["guardian:mother:Luka"]) and ([.members[] | select(.Name == "Toni Trener") | .Roles] == ["coach"])'
check "RULE 5: no e-mail, phone or address anywhere in the conversation's answer" "$(echo "$BODY" | jq -r '[.. | objects | keys[]] | map(select(test("Email|Phone|Address|Oib"))) | length')" "0"
req GET "/chat/conversations/$C11" "$PRES"; expectCode "RULE 9: the president is not in U11 and does not read it (403 117801)" 403 117801
req GET "/chat/conversations/$C11/messages" "$ADM"; expectCode "RULE 9: nor our admin (403 117801)" 403 117801
req GET "/chat/conversations/$C11" "$BAKA"; expectCode "nor the grandmother" 403 117801

echo "== 2. MESSAGES: text, reply, reaction, poll, read marks, mute -- the body is ciphertext in the database"
req POST "/chat/conversations/$C11/messages" "$TRENER" "{\"Body\":\"$SECRET\"}"; expect "the coach writes to U11" 201 ".MessageID > 0 and .Body == \"$SECRET\""
M1=$(j .MessageID)
STORED=$(Q -N -e "SELECT Body FROM Messages WHERE MessageID=$M1")
[[ "$STORED" =~ ^v[0-9]+: ]] && ! echo "$STORED" | grep -q "Tajna" && ok "THE BODY IS CIPHERTEXT IN THE DATABASE (v<key>:…, not the text)" || { STATUS=""; BODY="$STORED"; no "ciphertext"; }
req GET /chat/conversations "$EMAMA"; expect "Ema's mother: one unread, the preview decrypted" 200 "([.conversations[] | select(.ConversationID == $C11) | \"\(.UnreadCount):\(.LastBody)\"] == [\"1:$SECRET\"])"
req GET "/chat/conversations/$C11/messages" "$EMAMA"; expect "she reads it" 200 "(.messages[0].Body == \"$SECRET\") and (.messages[0].FromName == \"Toni Trener\")"
req GET /chat/conversations "$EMAMA"; expect "and it is read" 200 "([.conversations[] | select(.ConversationID == $C11) | .UnreadCount] == [0])"
req POST "/chat/conversations/$C11/messages" "$MAMA" "{\"Body\":\"Luka dolazi.\",\"ReplyToMessageID\":$M1}"; expect "the mother replies (a quote)" 201 ".ReplyToMessageID == $M1"
req PUT "/chat/messages/$M1/reaction" "$MAMA" '{"Emoji":"👍"}'; expect "a reaction" 200 '.Emoji == "👍"'
req PUT "/chat/messages/$M1/reaction" "$MAMA" '{"Emoji":"💩"}'; expectCode "only the offered reactions (42143)" 406 42143
req POST "/chat/conversations/$C11/polls" "$TRENER" '{"Question":"Tko dolazi na turnir?","Options":["Da","Ne","Možda"]}'; expect "a poll" 201 '.Kind == "poll"'
P1=$(Q -N -e "SELECT PollID FROM MessagePolls WHERE MessageID=$(j .MessageID)")
OPT=$(Q -N -e "SELECT OptionID FROM MessagePollOptions WHERE PollID=$P1 ORDER BY SortOrder LIMIT 1")
check "the poll's options are ciphertext too" "$(Q -N -e "SELECT SUM(Text REGEXP '^v[0-9]+:') FROM MessagePollOptions WHERE PollID=$P1")" "3"
req POST "/chat/conversations/$C11/polls" "$TRENER" '{"Question":"Isto?","Options":["Pizza","pizza"]}'; expectCode "two equal options are refused (117817)" 406 117817
req POST "/chat/polls/$P1/vote" "$EMAMA" "{\"OptionIDs\":[$OPT]}"; expect "Ema's mother votes" 201
req GET "/chat/conversations/$C11/messages" "$TRENER"; expect "the page: the reply's quote, the reaction, the poll with who voted (decrypted options)" 200 "([.messages[] | select(.Kind == \"poll\") | .Poll.Options[0] | \"\(.Text):\(.VoterIDs | length)\"] == [\"Da:1\"]) and ([.messages[] | select(.MessageID == $M1) | .Reactions[0].Emoji] == [\"👍\"]) and ([.messages[] | select(.ReplyToMessageID == $M1) | .ReplyBody] == [\"$SECRET\"])"
req POST "/chat/polls/$P1/close" "$MAMA"; expectCode "only who asked closes it (117821)" 406 117821
req POST "/chat/polls/$P1/close" "$TRENER"; expect "the coach closes it" 201
req PUT "/chat/conversations/$C11/mute" "$EMAMA" '{"Muted":1}'; expect "mute (for me)" 200 '.IsMuted == 1'
req DELETE "/chat/messages/$M1" "$EMAMA"; expect "delete for me" 200 '.ForEveryone == 0'
req GET "/chat/conversations/$C11/messages" "$EMAMA"; expect "gone for her only" 200 "([.messages[] | select(.MessageID == $M1)] | length) == 0"
req DELETE "/chat/messages/$M1?ForEveryone=1" "$MAMA"; expectCode "delete for everyone: only one's own (117813)" 406 117813
req DELETE "/chat/conversations/$C11" "$MAMA"; expectCode "a group's conversation is never hidden or left (117827)" 406 117827

echo "== 3. RULE 1 / RULE 4: no private chat with a minor -- the three-way instead; who may write privately"
req GET "/chat/people?ClubID=$A" "$TRENER13"; expect "the coach's picker lists Dino as a minor (with his record for the three-way), never a contact" 200 "([.people[] | select(.Name == \"Dino Marić\") | \"\(.Minor):\(.MemberID)\"] == [\"1:$DINOM\"]) and ([.. | objects | keys[]] | map(select(test(\"Email|Phone\"))) | length) == 0"
req POST /chat/direct "$TRENER13" "{\"ClubID\":$A,\"UserID\":$(uidOf dino)}"; expectCode "THE COACH'S PRIVATE CHAT WITH THE 16-YEAR-OLD IS REFUSED (117806)" 406 117806
req POST /chat/for-member "$TRENER13" "{\"MemberID\":$DINOM}"; expect "\"Poruka igraču i roditeljima\" is made instead" 201 '.ConversationID > 0 and .Created == 1'
CP=$(j .ConversationID)
check "it holds the coach, Dino and his mother" "$(membersOf $CP)" "Dino,Iva,Ivana"
check "his mother is in as rule 2's guardian (auto)" "$(Q -N -e "SELECT Source FROM ConversationMembers WHERE ConversationID=$CP AND UserID=$(uidOf dmama)")" "auto"
req POST "/chat/conversations/$CP/leave" "$DMAMA"; expectCode "the mother cannot leave it (117826)" 406 117826
req PUT "/chat/conversations/$CP/mute" "$DMAMA" '{"Muted":1}'; expect "she can mute it" 200 '.IsMuted == 1'
req POST /chat/for-member "$TRENER" "{\"MemberID\":$DINOM}"; expectCode "not a coach of Dino's group (403 117829)" 403 117829
req POST /chat/direct "$TRENER13" "{\"ClubID\":$A,\"UserID\":$(uidOf dmama)}"; expect "staff <-> a parent: yes" 201 '.ConversationID > 0'
CD=$(j .ConversationID)
req POST "/chat/conversations/$CD/messages" "$DMAMA" '{"Body":"Hvala na poruci."}'; expect "she writes back" 201
req POST /chat/direct "$MAMA" "{\"ClubID\":$A,\"UserID\":$(uidOf emama)}"; expectCode "parent <-> parent: not while the club does not allow it (117807)" 406 117807
req PUT "/clubs/$A" "$PRES" '{"ParentChats":1}'; expect "the president allows parent chats" 200
req POST /chat/direct "$MAMA" "{\"ClubID\":$A,\"UserID\":$(uidOf emama)}"; expect "now the two U11 mothers may" 201 '.ConversationID > 0'
req POST /chat/direct "$MAMA" "{\"ClubID\":$A,\"UserID\":$(uidOf dmama)}"; expectCode "but not with a parent of another group (117807)" 406 117807
req POST /chat/direct "$BAKA" "{\"ClubID\":$A,\"UserID\":$(uidOf trener)}"; expectCode "the grandmother (pratnja) has no chat (117809)" 406 117809
req POST /chat/custom "$MAMA" "{\"ClubID\":$A,\"Title\":\"Roditelji\",\"MemberIDs\":[$(uidOf emama)]}"; expectCode "a parent does not make conversations (403 117823)" 403 117823
req POST /chat/custom "$TRENER13" "{\"ClubID\":$A,\"Title\":\"Turnir Poreč\",\"MemberIDs\":[$(uidOf dino),$(uidOf trener)]}"; expect "the coach makes 'Turnir Poreč' with Dino and Toni" 201 '.ConversationID > 0'
CC=$(j .ConversationID)
check "Dino's mother came in with him (rule 2)" "$(membersOf $CC)" "Dino,Iva,Ivana,Toni"
req PUT "/chat/conversations/$CC/members" "$TRENER13" "{\"Remove\":[$(uidOf dmama)]}"; expectCode "she cannot be removed (117826)" 406 117826

echo "== 4. THE ROSTER FOLLOWS THE CLUB, IN THE SAME CALL: a new guardian, a move, leaving, coming back, an ended link"
claim tata father $LUKA; expect "the club adds Luka's father (invited; he confirms)" 201
check "THE FATHER ADDED BY THE CLUB APPEARS IN U11's CONVERSATION" "$(membersOf $C11)" "Marta,Petra,Tomo,Toni"
req GET /chat/conversations "$TATA"; expect "and on his Poruke" 200 "([.conversations[] | select(.ConversationID == $C11)] | length) == 1"
check "he sees what is said from now on: the earlier messages are not his" "$(Q -N -e "SELECT ClearedUpToID >= (SELECT MAX(MessageID) FROM Messages WHERE ConversationID=$C11) FROM ConversationMembers WHERE ConversationID=$C11 AND UserID=$(uidOf tata)")" "1"
req PUT "/members/$EMA/groups" "$TAJ" "{\"GroupIDs\":[$G13]}"; expect "MOVE: Ema from U11 to U13" 200
check "her mother left U11's conversation and is in U13's" "$(membersOf $C11) | $(membersOf $C13)" "Marta,Tomo,Toni | Dino,Iva,Ivana,Petra"
req PUT "/members/$EMA/left" "$TAJ" "{\"LeftDate\":\"$TODAY\",\"Reason\":\"Seli se\"}"; expect "LEAVE: Ema leaves the club" 200
check "her mother is in no conversation of Ema's groups" "$(membersOf $C13)" "Dino,Iva,Ivana"
req PUT "/members/$EMA/left" "$TAJ" '{"LeftDate":null}'; req PUT "/members/$EMA/groups" "$TAJ" "{\"GroupIDs\":[$G11]}"; expect "JOIN: Ema back, into U11" 200
check "her mother is back in U11's" "$(membersOf $C11)" "Marta,Petra,Tomo,Toni"
GT=$(Q -N -e "SELECT GuardianID FROM Guardians WHERE ChildPersonID=$PL AND AdultUserID=$(uidOf tata) AND EndedAt IS NULL")
req POST "/members/$LUKA/guardians/$GT/end" "$TAJ" '{"Reason":"Odluka suda"}'; expect "AN ENDED LINK: the secretary ends the father's link" 201
check "he is out of U11's conversation at once" "$(membersOf $C11)" "Marta,Petra,Toni"
req GET "/chat/conversations/$C11/messages" "$TATA"; expectCode "and reads it no more (403 117801)" 403 117801
check "every change is logged with its reason" "$(Q -N -e "SELECT CONCAT(\`Change\`, ':', Reason) FROM ConversationMemberLog WHERE ConversationID=$C11 AND UserID=$(uidOf tata) ORDER BY LogID")" "$(printf 'added:roster\nremoved:roster')"
runJob chat-roster-notify; expect "the minute job tells the phones (conversations:changed)" 201

echo "== 5. RULE 6: photos in a conversation with minors are off unless the club switches them on"
printf '\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00' > "$OUTDIR/p.jpg"; head -c 2000 /dev/urandom >> "$OUTDIR/p.jpg"; printf '\xff\xd9' >> "$OUTDIR/p.jpg"
req GET "/chat/conversations/$C11/photo-check" "$TRENER"; expect "U11 has minors; the club has photos off" 200 '.photos.Allowed == 0 and .photos.HasMinors == 1 and .photos.Code == 117810'
upload $C11 "$TRENER" "$OUTDIR/p.jpg"; expectCode "A PHOTO IS REFUSED WHERE THE CLUB HAS PHOTOS OFF (117810)" 406 117810
check "no file was stored for it" "$(ls "${HOMEDIR}uploads/chat/$A" 2>/dev/null | wc -l | tr -d ' ')" "0"
upload $CSTAFF "$TRENER" "$OUTDIR/p.jpg"; expect "in the staff conversation (no minors) it goes" 201 '.Kind == "photos"'
PH=$(Q -N -e "SELECT PhotoID FROM MessagePhotos WHERE MessageID=$(j .MessageID)")
STATUS=$(curl -s -o "$OUTDIR/got.jpg" -w '%{http_code}' "$API/chat/photos/$PH" -H "Authorization: Bearer $PRES"); check "a staff member opens it" "$STATUS $(cmp -s "$OUTDIR/p.jpg" "$OUTDIR/got.jpg" && echo same)" "200 same"
req GET "/chat/photos/$PH" "$MAMA"; expectCode "a parent cannot (403 117812)" 403 117812
req PUT "/clubs/$A" "$PRES" '{"PhotosInMinorsChats":1}'; expect "the president switches photos on" 200
req GET "/chat/conversations/$C11/photo-check" "$TRENER"; expect "now allowed -- and the coach is told who has no 'internal photos' consent" 200 '.photos.Allowed == 1 and ([.missing[].Name] | sort) == ["Ema","Luka"]'
upload $C11 "$TRENER" "$OUTDIR/p.jpg"; expect "the photo goes" 201

echo "== 6. RULE 7 / RULE 8: a message reported and then deleted is kept for the safeguarding contact"
BAD="Neprimjerena poruka $RUN"
req POST "/chat/conversations/$C11/messages" "$MAMA" "{\"Body\":\"$BAD\"}"; MB=$(j .MessageID)
req POST "/chat/messages/$MB/report" "$TRENER" '{"Reason":"inappropriate","Note":"Nije za grupu djece."}'; expect "the coach reports it" 201 '.ReportID > 0 and .Already == 0'
RP=$(j .ReportID)
check "the alert goes to the safeguarding contact and the president (the club's name, never the text)" "$(Q -N -e "SELECT GROUP_CONCAT(u.Name ORDER BY u.Name), MAX(n.Message LIKE '%Neprimjerena%') FROM Notifications n JOIN Users u ON u.UserID=n.UserID WHERE n.Type='chat_report' AND n.RefID=$RP")" "$(printf 'Petra,Tanja\t0')"
check "the report's copy is ciphertext" "$(Q -N -e "SELECT BodyEnc REGEXP '^v[0-9]+:' FROM MessageReports WHERE ReportID=$RP")" "1"
req DELETE "/chat/messages/$MB?ForEveryone=1" "$MAMA"; expect "the sender deletes it for everyone -- kept (a conversation with minors)" 200 '.ForEveryone == 1 and .Kept == 1'
req GET "/chat/conversations/$C11/messages" "$EMAMA"; expect "gone for the members: 'deleted', no text" 200 "([.messages[] | select(.MessageID == $MB) | \"\(.IsDeleted):\(.Body)\"] == [\"1:\"])"
req GET "/chat/safeguarding?ClubID=$A" "$MAMA"; expectCode "a parent sees no safeguarding matters (403 117839)" 403 117839
req GET "/chat/safeguarding?ClubID=$A" "$ADM"; expectCode "nor our admin (403 117839)" 403 117839
req GET "/chat/safeguarding?ClubID=$A" "$TAJ"; expect "the contact: the report (message now deleted) and the kept copy -- WITHOUT TEXT" 200 "(.me.IsContact == 1) and ([.reports[] | select(.ReportID == $RP) | .MessageDeleted] == [1]) and ((.kept | length) == 1) and ((. | tostring | contains(\"Neprimjerena\")) | not)"
KP=$(j '.kept[0].KeptID')
req GET "/chat/reports/$RP" "$PRES"; expect "THE REPORTED, DELETED MESSAGE IS STILL THERE -- the report's own copy, for the president" 200 ".report.Body == \"$BAD\" and .report.Note == \"Nije za grupu djece.\" and .report.MessageDeleted == 1"
req GET "/chat/reports/$RP" "$ADM"; expectCode "our admin does not read it (403 117832)" 403 117832
req POST "/chat/kept/$KP/open" "$TAJ" '{"Reason":"kratko"}'; expectCode "the 90-day copy needs a reason (42147)" 406 42147
req POST "/chat/kept/$KP/open" "$PRES" '{"Reason":"Provjera prijave roditelja"}'; expectCode "the president may not open it -- the contact only (403 117833)" 403 117833
O0=$(Q -N -e "SELECT IFNULL(MAX(OpenID),0) FROM MessageKeptOpens")
req POST "/chat/kept/$KP/open" "$TAJ" '{"Reason":"Provjera prijave trenera od danas"}'; expect "THE CONTACT OPENS IT THROUGH A LOGGED REQUEST: the text" 201 ".kept.Body == \"$BAD\" and .kept.OpenID > $O0"
check "the request is in the log (who, why)" "$(Q -N -e "SELECT CONCAT(UserName, ' | ', Reason) FROM MessageKeptOpens WHERE OpenID > $O0")" "Tanja Tajnica | Provjera prijave trenera od danas"
check "and audited (chat.kept-open, no text)" "$(Q -N -e "SELECT CONCAT(Action, ':', Result, ':', Summary LIKE '%Neprimjerena%') FROM AdminActions WHERE Action='chat.kept-open' ORDER BY AdminActionID DESC LIMIT 1")" "chat.kept-open:1:0"
req GET "/chat/safeguarding?ClubID=$A" "$PRES"; expect "the president sees the log of openings (who, why) -- not the copies" 200 '(.kept | length) == 0 and (.opens | length) == 1'
req POST "/chat/reports/$RP/handle" "$TAJ" '{"Note":"Razgovarano s roditeljem."}'; expect "the contact marks the report handled" 201 '.Status == "handled"'
Q -e "UPDATE MessageKept SET KeptUntil = NOW() - INTERVAL 1 MINUTE WHERE KeptID=$KP"
runJob chat-kept-purge; expect "after 90 days the daily step removes the copy" 201
check "the copy is gone; the log of the opening stays; the report keeps its own copy" "$(Q -N -e "SELECT (SELECT COUNT(*) FROM MessageKept WHERE KeptID=$KP), (SELECT COUNT(*) FROM MessageKeptOpens WHERE KeptID=$KP), (SELECT COUNT(*) FROM MessageReports WHERE ReportID=$RP AND BodyEnc <> '')")" "$(printf '0\t1\t1')"

echo "== 7. RULE 10: a concern goes to the safeguarding contact, encrypted"
req GET /chat/concern-clubs "$MAMA"; expect "the form: my club and who receives it" 200 "([.clubs[] | select(.ClubID == $A) | .ContactName] == [\"Tanja Tajnica\"])"
req POST /chat/concerns "$MAMA" "{\"ClubID\":$A,\"Text\":\"Zabrinuta sam zbog ponašanja na treningu $RUN.\"}"; expect "the mother sends a concern" 201 '.ConcernID > 0 and .ToContact == 1'
KC=$(j .ConcernID)
check "stored encrypted; the alert to the contact only" "$(Q -N -e "SELECT BodyEnc REGEXP '^v[0-9]+:', (SELECT GROUP_CONCAT(u.Name) FROM Notifications n JOIN Users u ON u.UserID=n.UserID WHERE n.Type='chat_concern' AND n.RefID=$KC) FROM ConcernReports WHERE ConcernID=$KC")" "$(printf '1\tTanja')"
req GET "/chat/concerns/$KC" "$TAJ"; expect "the contact reads it" 200 ".concern.Text == \"Zabrinuta sam zbog ponašanja na treningu $RUN.\""
req GET "/chat/concerns/$KC" "$TRENER"; expectCode "a coach does not (403 117838)" 403 117838
req POST /chat/concerns "$BAKA" "{\"ClubID\":$A,\"Text\":\"Pratnja bez statusa u klubu piše ovo.\"}"; expectCode "a helper has no standing in the club (403 117837)" 403 117837

echo "== 8. SETUP: staff talk; nothing goes to parents"
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Klub E18S $RUN\",\"ShortName\":\"E18S $RUN\",\"Address\":\"x\",\"PostalCode\":\"42000\",\"City\":\"Varaždin\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"P\",\"Oib\":\"$(oib)\"}"; S=$(j .ClubID)
CS=$(convOf $S staff)
req POST "/chat/conversations/$CS/messages" "$PRES" '{"Body":"Dobrodošli u stožer."}'; expect "in setup the staff conversation works (the president writes to the board)" 201
req POST "/clubs/$S/members" "$PRES" "{\"Name\":\"Ana\",\"Surname\":\"Proba\",\"BirthDate\":\"$((YEAR-9))-01-01\"}"; MS=$(j .MemberID)
req POST /chat/for-member "$PRES" "{\"MemberID\":$MS}"; expectCode "the three-way to parents waits for the club to start (117009)" 406 117009

echo "== 9. our admin's console: counts only; the export opens my own messages; nothing in the log"
req GET "/chat/admin/clubs/$A" "$ADM"; expect "OUR ADMIN'S CONSOLE: counts, no text, no names" 200 '(.chat.Messages > 0) and (.chat.ReportsHandled == 1) and ((.chat | keys | map(select(test("Title|Name|Body|Text"))) | length) == 0)'
req GET "/chat/admin/clubs/$A" "$PRES"; expectCode "for our admin only (115203)" 406 115203
req GET /user/export/me "$MAMA"; expect "the mother's export: her messages, OPENED" 200 "([.data.messagesYouSent[].Body] | index(\"Luka dolazi.\")) != null"
grep -q "Tajna poruka $RUN" "$LOG" && { STATUS=""; BODY="a message's text is in the API log"; no "no message text in the log"; } || ok "NO MESSAGE TEXT IN THE API LOG"
grep -q "Zabrinuta sam" "$LOG" && { STATUS=""; BODY="a concern is in the API log"; no "no concern in the log"; } || ok "no concern in the API log"
check "no chat proc failed" "$(Q -N -e "SELECT COUNT(*) FROM Log4Procedures WHERE Log LIKE 'Chat%' OR Log LIKE 'Conversation%' OR Log LIKE 'Message%' OR Log LIKE 'ClubChat%' OR Log LIKE 'Concern%'")" "0"

echo
echo "== e2e task 18: $PASSES passed, $FAILS failed"
[ "$FAILS" = 0 ] || exit 1
