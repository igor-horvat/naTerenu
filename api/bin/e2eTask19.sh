#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 19 (docs/PLAN.md §4.10; tasks/19-*): A CLUB'S ANNOUNCEMENTS, through the API, on a THROW-AWAY
# club (repeatable):
#   * NOTHING IN SETUP: the secretary's send is refused (117009), the preview says so before a file is stored;
#   * THE PICKER: the secretary may pick the club, sections, every group and the board; a coach only their own groups;
#   * THE SECRETARY WRITES TO U11's GUARDIANS (with a PDF): the alert + push for the mother, the father, Ema's mother AND THE
#     GRANDMOTHER (pratnja: her child's groups), the mail -- THE MAIL LOG HAS EXACTLY U11's RECEIVERS (the club's typed contact
#     without an account too), NOT U13's; U13's mother sees nothing (403 117856), nor the file;
#   * SEEN BY: the mother opens it -> the secretary sees her in "seen by" (the others "poslano e-poštom"); names only, no
#     contact; the mother may not see "seen by" (117859);
#   * WHO MAY WRITE TO WHOM: the U11 coach writes to U11, NOT to U13 (403 117852), not to the board; a parent not at all;
#   * THE MAIL RULE: the father switches the club's mail off -> an ordinary one is not mailed to him (off), an IMPORTANT ONE
#     IS; his push switch off -> no push;
#   * CORRECTED: the mark with the time, the old text kept, the mother (who had opened it) is told; WITHDRAWN: the recipients
#     see only that, not the text or the file; a withdrawn one cannot be corrected; the export holds what reached the mother.
#
#   PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh -- bash bin/e2eTask19.sh   # starts the API from dist/ and stops it
#   bash bin/e2eTask19.sh                      # the API already running locally on 5190
#
# * The CODE PROFILE ONLY, MAIL_SEND=0. It WRITES to the local database: accounts e2e19-<run>-*@example.com (one made our
#   admin by SQL), the club "E19 <run>". Files in /tmp/nt19-e2e. Prints PASS / FAIL per check, exits 1 on any.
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
OUTDIR=/tmp/nt19-e2e; mkdir -p "$OUTDIR"
FAILS=0; PASSES=0
ok(){ PASSES=$((PASSES+1)); echo "PASS  $1"; }
no(){ FAILS=$((FAILS+1)); echo "FAIL  $1  -- got: ${STATUS} ${BODY:0:700}"; }
req(){ local m=$1 p=$2 t=$3 b=$4; local out
  if [ -n "$b" ]; then out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H 'Content-Type: application/json' ${t:+-H "Authorization: Bearer $t"} --data "$b")
  else out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" ${t:+-H "Authorization: Bearer $t"}); fi
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
# send TOKEN CLUB <curl -F args...> -> POST /clubs/:id/announcements (multipart)
send(){ local t=$1 c=$2; shift 2; local out; out=$(curl -s -w '\n%{http_code}' -X POST "$API/clubs/$c/announcements" -H "Authorization: Bearer $t" "$@")
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
expect(){ if [ "$STATUS" = "$2" ] && { [ -z "$3" ] || [ "$(echo "$BODY" | jq -r "$3" 2>/dev/null)" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
expectCode(){ if [ "$STATUS" = "$2" ] && echo "$BODY" | grep -q "$3"; then ok "$1"; else no "$1 (want $2 $3)"; fi; }
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
devOf(){ printf '%s' "e2e19-$RUN-$1-0000000000000000000000000000" | cut -c1-36; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"$(devOf $3)\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"${4:-Test}\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
account(){ signup "$(E $1)" "$PW" "$2" "${3:-E2E}"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1"; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
uidOf(){ Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
PW='Proba2026x'
E(){ echo "e2e19-$RUN-$1@example.com"; }
YEAR=$(date +%Y); TODAY=$(date +%Y-%m-%d)
claim(){ req POST "/members/$3/invites" "$TAJ" "{\"Email\":\"$(E $1)\",\"Relation\":\"$2\"}"; local t; t=$(tok $1); sleep 2
  req GET /members/invites/received "$t"; local id; id=$(j '.received[0].InviteID')
  if [ "$2" = self ]; then req POST "/members/invites/$id/decide" "$t" '{"Accept":1}'; else req POST "/members/invites/$id/decide" "$t" "{\"Accept\":1,\"Relation\":\"$2\"}"; fi; }
tok(){ eval echo "\$TOK_$1"; }
# the announcement mails of one announcement: the addresses, sorted (the worker runs right after the send; wait for the queue)
mailsOf(){ local n=0; while [ $n -lt 20 ] && [ "$(Q -N -e "SELECT COUNT(*) FROM ClubAnnouncementRecipients WHERE AnnouncementID=$1 AND MailState IN ('queued','sending')")" != "0" ]; do sleep 0.5; n=$((n+1)); done
  Q -N -e "SELECT IFNULL(GROUP_CONCAT(SUBSTRING_INDEX(SUBSTRING_INDEX(ToMail, '@', 1), '-', -1) ORDER BY ToMail SEPARATOR ','), '-') FROM MailLog WHERE Kind='announcement' AND ToMail LIKE 'e2e19-$RUN-%' AND Subject LIKE '%$2%'"; }
printf '%%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%%%EOF\n' > "$OUTDIR/raspored.pdf"
printf 'not a picture, not a pdf' > "$OUTDIR/virus.exe"

echo "== run $RUN  (today $TODAY)"
Q -e "DELETE FROM Log4Procedures" 2>/dev/null

echo "== 0. a club in SETUP: U11 (Luka: mother, father, grandmother as pratnja; Ema: mother; Leon: the club's typed contact, no account), U13 (Dino 16 + mother; Noa: a typed contact)"
req GET /check ""; expect "GET /check" 200
account adm Admin; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra Predsjednica; PRES=$TOKEN; TOK_pres=$TOKEN; account taj Tanja Tajnica; TAJ=$TOKEN; TOK_taj=$TOKEN
account trener Toni Trener; TRENER=$TOKEN; TOK_trener=$TOKEN; account trener13 Iva Trenerica; TRENER13=$TOKEN; TOK_trener13=$TOKEN
account mama Marta Horvatić; MAMA=$TOKEN; TOK_mama=$TOKEN; account tata Tomo Horvatić; TATA=$TOKEN; TOK_tata=$TOKEN
account baka Marija Horvatić; BAKA=$TOKEN; TOK_baka=$TOKEN; account emama Petra Kovačić; EMAMA=$TOKEN; TOK_emama=$TOKEN
account dino Dino Marić; DINO=$TOKEN; TOK_dino=$TOKEN; account dmama Ivana Marić; DMAMA=$TOKEN; TOK_dmama=$TOKEN
account blag Blaž Blagajnik; BLAG=$TOKEN; TOK_blag=$TOKEN
[ -n "$ADM" ] && [ -n "$TRENER13" ] && [ -n "$DMAMA" ] && [ -n "$BAKA" ] && [ -n "$BLAG" ] && ok "thirteen verified accounts" || no "accounts"
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E19 $RUN\",\"ShortName\":\"E19 $RUN\",\"Address\":\"Športska 19\",\"PostalCode\":\"42000\",\"City\":\"Varaždin\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"P\",\"Oib\":\"$(oib)\"}"; A=$(j .ClubID)
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"; expect "the secretary" 201
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"; expect "the treasurer" 201
req POST "/clubs/$A/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$A/seasons" "$TAJ" "{\"Name\":\"$YEAR\",\"StartDate\":\"$((YEAR-1))-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"
req POST "/clubs/$A/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; G11=$(j .GroupID)
req POST "/clubs/$A/groups" "$TAJ" "{\"Name\":\"U13\",\"SectionID\":$SEC}"; G13=$(j .GroupID)
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E trener)\",\"Role\":\"coach\",\"GroupIDs\":[$G11]}"; expect "a coach of U11" 201
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E trener13)\",\"Role\":\"coach\",\"GroupIDs\":[$G13]}"; expect "a coach of U13" 201
mem(){ req POST "/clubs/$A/members" "$TAJ" "{\"Name\":\"$1\",\"Surname\":\"$2\",\"BirthDate\":\"$3\",\"JoinedDate\":\"$((YEAR-1))-01-10\",\"GroupIDs\":[$4]${5:+,\"Contacts\":[$5]}}"; j .MemberID; }
LUKA=$(mem Luka Horvatić "$((YEAR-10))-05-05" $G11); EMA=$(mem Ema Kovačić "$((YEAR-10))-06-06" $G11)
LEON=$(mem Leon Božić "$((YEAR-10))-02-02" $G11 "{\"Name\":\"Lea Božić\",\"Relation\":\"mother\",\"Email\":\"$(E leonmama)\",\"Phone\":\"091 555 1919\"}")
DINOM=$(mem Dino Marić "$((YEAR-16))-01-01" $G13); NOA=$(mem Noa Blažević "$((YEAR-12))-03-03" $G13 "{\"Name\":\"Nina Blažević\",\"Relation\":\"mother\",\"Email\":\"$(E noamama)\"}")
[ "$LEON" -gt 0 ] 2>/dev/null && [ "$NOA" -gt 0 ] 2>/dev/null && ok "five members, two with a typed contact" || no "members"

echo "== 1. NOTHING IN SETUP; the picker"
req POST "/clubs/$A/announcements/preview" "$TAJ" "{\"Scope\":\"groups\",\"GroupIDs\":[$G11],\"ToParents\":1}"
expect "the preview in setup: who it would reach, and that it cannot go (SendCode 117009)" 201 '.preview.SendCode == 117009'
send "$TAJ" "$A" -F "Title=Probni naslov" -F "Body=Tekst" -F "Scope=groups" -F "GroupIDs=$G11" -F "ToParents=1" -F "files=@$OUTDIR/raspored.pdf;type=application/pdf"
expectCode "THE SECRETARY'S SEND IN SETUP IS REFUSED (117009)" 406 117009
check "and no file was stored for it" "$(ls uploads/announcements/$A 2>/dev/null | wc -l | tr -d ' ')" "0"
check "nothing was written" "$(Q -N -e "SELECT COUNT(*) FROM ClubAnnouncements WHERE ClubID=$A")" "0"
Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$A"
claim mama mother $LUKA; expect "Luka's mother claims him" 201
claim tata father $LUKA; expect "Luka's father too" 201
claim emama mother $EMA; expect "Ema's mother claims her" 201
claim dmama mother $DINOM; expect "Dino's mother claims him" 201
claim dino self $DINOM; expect "Dino (16) claims his own record" 201
PL=$(Q -N -e "SELECT PersonID FROM ClubMembers WHERE MemberID=$LUKA")
Q -e "INSERT INTO Guardians (ChildPersonID, AdultUserID, Relation, Level) VALUES ($PL, $(uidOf baka), 'grandmother', 'helper');"
req GET "/clubs/$A/announcements/options" "$TAJ"
expect "the secretary may pick the club, sections, both groups and the board" 200 "(.access.Scopes == \"club,sections,groups\") and (.access.MayBoard == 1) and ([.groups[].Name] == [\"U11\",\"U13\"]) and (.access.CanSend == 1)"
req GET "/clubs/$A/announcements/options" "$TRENER"
expect "the U11 coach only his own group, never the board" 200 "(.access.Scopes == \"groups\") and (.access.MayBoard == 0) and ([.groups[].Name] == [\"U11\"]) and (.sections | length == 0)"
req GET "/clubs/$A/announcements/options" "$BLAG"; expectCode "the treasurer alone does not write announcements (403 117851)" 403 117851
req GET "/clubs/$A/announcements/options" "$MAMA"; expectCode "a parent has no role there (403 117001)" 403 117001
req POST "/clubs/$A/announcements/preview" "$TAJ" "{\"Scope\":\"groups\",\"GroupIDs\":[$G11],\"ToParents\":1}"
expect "U11's guardians: the mother, the father, Ema's mother, the grandmother (pratnja) and Leon's typed contact; all mailed" 201 '(.preview.People == 5) and (.preview.Parents == 3) and (.preview.Helpers == 1) and (.preview.Contacts == 1) and (.preview.Mails == 5) and (.preview.SendCode == 0)'

echo "== 2. THE SECRETARY WRITES TO U11's GUARDIANS (with a PDF); the mail log has U11's receivers, not U13's"
send "$TAJ" "$A" -F "Title=Roditeljski sastanak $RUN" -F "Body=U ponedjeljak u 18:30 u svlačionici.
Molimo barem jednog roditelja." -F "Scope=groups" -F "GroupIDs=$G11" -F "ToParents=1" -F "files=@$OUTDIR/raspored.pdf;type=application/pdf"
expect "sent: five people, five mails, one file" 201 '(.counts.People == 5) and (.counts.Mails == 5) and (.announcement.AnnouncementID > 0) and (.announcement.AuthorRole == "secretary")'
A1=$(j .announcement.AnnouncementID)
check "THE MAIL LOG: exactly U11's guardians and the typed contact -- not U13's" "$(mailsOf $A1 "Roditeljski sastanak $RUN")" "baka,emama,leonmama,mama,tata"
check "nobody of U13 got a mail of it" "$(Q -N -e "SELECT COUNT(*) FROM MailLog WHERE Kind='announcement' AND Subject LIKE '%$RUN%' AND (ToMail IN ('$(E dmama)','$(E dino)','$(E noamama)','$(E trener13)','$(E trener)'))")" "0"
check "the mail names the receiver's own child, never another's contact" "$(Q -N -e "SELECT IF(BodyText LIKE '%Luka H.%' AND BodyText NOT LIKE '%$(E leonmama)%' AND BodyText NOT LIKE '%555 1919%', 'ok', 'leak') FROM MailLog WHERE Kind='announcement' AND ToMail='$(E mama)' AND Subject LIKE '%$RUN%' LIMIT 1")" "ok"
check "an alert for each account (not the contact), pushed by default" "$(Q -N -e "SELECT COUNT(*) FROM Notifications WHERE Type='announcement' AND RefID=$A1") $(Q -N -e "SELECT SUM(Push) FROM ClubAnnouncementRecipients WHERE AnnouncementID=$A1")" "4 4"
req GET /club-announcements/mine "$MAMA"
expect "the mother's Poruke › Obavijesti: it, not seen, one unread, through Luka" 200 "([.announcements[] | select(.AnnouncementID == $A1) | \"\(.SeenAt):\(.Via[0].Name):\(.Files)\"] == [\"null:Luka Horvatić:1\"]) and (.unread.Unread == 1)"
req GET /club-announcements/mine "$BAKA"; expect "THE GRANDMOTHER (pratnja) gets her child's group's announcement" 200 "([.announcements[] | select(.AnnouncementID == $A1) | .Kinds] == [\"helper\"])"
req GET /club-announcements/mine "$DMAMA"; expect "U13's mother: nothing" 200 "([.announcements[] | select(.AnnouncementID == $A1)] | length) == 0"
req GET "/club-announcements/$A1" "$DMAMA"; expectCode "nor can she open it (403 117856)" 403 117856
req GET "/club-announcements/$A1" "$MAMA"; F1=$(j '.files[0].FileID')
expect "the mother opens it: the text, the file, the club's name; no contact anywhere" 200 "(.announcement.Body | test(\"18:30\")) and (.files | length == 1) and (.announcement.ClubName == \"E19 $RUN\") and ([.. | objects | keys[]] | map(select(test(\"Email|Phone|Address|Oib\"))) | length == 0)"
out=$(curl -s -o "$OUTDIR/f.pdf" -w '%{http_code} %{content_type}' "$API/club-announcements/$A1/files/$F1" -H "Authorization: Bearer $MAMA")
check "the attachment, streamed to her" "$out $(head -c 5 "$OUTDIR/f.pdf")" "200 application/pdf %PDF-"
req GET "/club-announcements/$A1/files/$F1" "$DMAMA"; expectCode "not to U13's mother (403 117860)" 403 117860
send "$TAJ" "$A" -F "Title=Datoteka" -F "Body=x" -F "Scope=groups" -F "GroupIDs=$G11" -F "ToParents=1" -F "files=@$OUTDIR/virus.exe"
expectCode "a file that is neither a PDF nor a picture is refused (117862)" 406 117862

echo "== 3. SEEN BY: the mother opens it, the secretary sees her"
req GET "/club-announcements/$A1/seen-by" "$TAJ"; expect "before: nobody has opened it; all five mailed (\"poslano e-poštom\")" 200 '(.counts.Seen == 0) and (.counts.Mailed == 5)'
req POST "/club-announcements/$A1/seen" "$MAMA"; expect "the mother opens it in the app (counted)" 201 '.Counted == 1 and .First == 1'
req POST "/club-announcements/$A1/seen" "$MAMA"; expect "again: the first open is kept" 201 '.Counted == 1 and .First == 0'
check "her alert about it is read" "$(Q -N -e "SELECT IsRead FROM Notifications WHERE Type='announcement' AND RefID=$A1 AND UserID=$(uidOf mama)")" "1"
req GET "/club-announcements/$A1/seen-by" "$TAJ"
expect "THE SECRETARY SEES HER IN \"SEEN BY\"; the others not opened, mailed; the contact by the name the club typed" 200 "(.counts.Seen == 1) and ([.people[] | select(.SeenAt != null) | .Name] == [\"Marta Horvatić\"]) and ([.people[] | select(.SeenAt == null) | .MailState] | unique == [\"sent\"]) and ([.people[] | select(.Kind == \"contact\") | .Name] == [\"Lea Božić\"])"
check "seen by: names, kinds and children only -- no e-mail, phone, address or OIB" "$(echo "$BODY" | jq -r '[.people[] | .. | objects | keys[]] | map(select(test("Email|Phone|Address|Oib"))) | length') $(echo "$BODY" | grep -c "@example.com\|555 1919")" "0 0"
req GET "/club-announcements/$A1/seen-by" "$MAMA"; expectCode "the mother does not see \"seen by\" (403 117859)" 403 117859
req GET "/club-announcements/$A1/seen-by" "$TRENER"; expectCode "nor the U11 coach, who did not write it (403 117856)" 403 117856
req GET "/club-announcements/$A1/seen-by" "$PRES"; expect "the president does" 200 '.counts.Seen == 1'
req GET "/clubs/$A/announcements" "$TAJ"; expect "the club's list: it, with 1 of 5 seen, 5 mailed" 200 "([.announcements[] | select(.AnnouncementID == $A1) | \"\(.Seen)/\(.Recipients)/\(.Mailed):\(.Targets)\"] == [\"1/5/5:U11\"])"

echo "== 4. WHO MAY WRITE TO WHOM"
send "$TRENER" "$A" -F "Title=Trening U13" -F "Body=x" -F "Scope=groups" -F "GroupIDs=$G13" -F "ToParents=1"; expectCode "THE U11 COACH CANNOT WRITE TO U13 (403 117852)" 403 117852
send "$TRENER" "$A" -F "Title=Trening" -F "Body=x" -F "Scope=groups" -F "GroupIDs=$G11,$G13" -F "ToParents=1"; expectCode "nor to U11 and U13 together (403 117852)" 403 117852
send "$TRENER" "$A" -F "Title=Svima" -F "Body=x" -F "Scope=club" -F "ToParents=1"; expectCode "nor to the whole club (403 117852)" 403 117852
send "$TRENER" "$A" -F "Title=Upravi" -F "Body=x" -F "Scope=groups" -F "GroupIDs=$G11" -F "ToBoard=1"; expectCode "nor to the board (403 117852)" 403 117852
send "$BLAG" "$A" -F "Title=Članarina" -F "Body=x" -F "Scope=club" -F "ToParents=1"; expectCode "the treasurer alone writes none (403 117851)" 403 117851
send "$MAMA" "$A" -F "Title=Roditeljima" -F "Body=x" -F "Scope=groups" -F "GroupIDs=$G11" -F "ToParents=1"; expectCode "a parent writes none (403 117001)" 403 117001
send "$TRENER" "$A" -F "Title=Trening U11 $RUN" -F "Body=Ponesite kopačke." -F "Scope=groups" -F "GroupIDs=$G11" -F "ToParents=1" -F "ToPlayers=1"
expect "the U11 coach writes to U11's guardians and players: yes" 201 '(.announcement.AuthorRole == "coach") and (.counts.People == 5)'
send "$PRES" "$A" -F "Title=Svima $RUN" -F "Body=Skupština." -F "Scope=club" -F "ToParents=1" -F "ToPlayers=1" -F "ToCoaches=1" -F "ToBoard=1"
expect "the president to the whole club: guardians, players (Dino), coaches, the board -- never herself" 201 '(.counts.People == 12) and (.counts.Contacts == 2)'
A3=$(j .announcement.AnnouncementID)
check "...Dino as a player, both coaches, the secretary and the treasurer as the board; not the president" "$(Q -N -e "SELECT GROUP_CONCAT(SUBSTRING_INDEX(SUBSTRING_INDEX(u.Email, '@', 1), '-', -1), ':', r.Kinds ORDER BY u.Email SEPARATOR ' ') FROM ClubAnnouncementRecipients r JOIN Users u ON u.UserID=r.UserID WHERE r.AnnouncementID=$A3 AND (FIND_IN_SET('player', r.Kinds) OR FIND_IN_SET('coach', r.Kinds) OR FIND_IN_SET('board', r.Kinds))")" "blag:board dino:player taj:board trener:coach trener13:coach"

echo "== 5. THE MAIL RULE: important ones always go by mail"
req PUT /club-announcements/settings "$TATA" "{\"ClubID\":$A,\"EmailOn\":0,\"PushOn\":0}"
expect "the father switches the club's mail and push off" 200 "([.prefs[] | select(.ClubID == $A) | \"\(.PushOn)\(.EmailOn)\"] == [\"00\"])"
req PUT /club-announcements/settings "$DMAMA" "{\"ClubID\":$(Q -N -e "SELECT ClubID FROM Clubs WHERE Slug='nk-primjer'"),\"EmailOn\":0}"
expectCode "a switch for a club she is not tied to is refused (403 117861)" 403 117861
send "$TAJ" "$A" -F "Title=Obično $RUN" -F "Body=Obična obavijest." -F "Scope=groups" -F "GroupIDs=$G11" -F "ToParents=1"
A4=$(j .announcement.AnnouncementID)
check "an ordinary one: not mailed to the father (off), no push for him" "$(Q -N -e "SELECT CONCAT(MailState, ':', Push) FROM ClubAnnouncementRecipients WHERE AnnouncementID=$A4 AND UserID=$(uidOf tata)")" "off:0"
check "the mail log: everyone but the father" "$(mailsOf $A4 "Obično $RUN")" "baka,emama,leonmama,mama"
send "$TAJ" "$A" -F "Title=Važno $RUN" -F "Body=Važna obavijest." -F "Scope=groups" -F "GroupIDs=$G11" -F "ToParents=1" -F "Important=1"
A5=$(j .announcement.AnnouncementID)
check "the mail log: all five, the subject says VAŽNO" "$(mailsOf $A5 "VAŽNO: Važno $RUN")" "baka,emama,leonmama,mama,tata"
check "AN IMPORTANT ONE IS MAILED TO THE FATHER ANYWAY (still no push)" "$(Q -N -e "SELECT CONCAT(MailState, ':', Push) FROM ClubAnnouncementRecipients WHERE AnnouncementID=$A5 AND UserID=$(uidOf tata)")" "sent:0"
req GET /club-announcements/mine "$MAMA"; expect "the important one is marked for Početna (stays on top until opened)" 200 "([.announcements[] | select(.AnnouncementID == $A5) | \"\(.IsImportant):\(.SeenAt)\"] == [\"1:null\"]) and (.unread.Important >= 1)"

echo "== 6. CORRECTED: never silently"
req PUT "/club-announcements/$A1" "$TAJ" "{\"Title\":\"Roditeljski sastanak $RUN\",\"Body\":\"U ponedjeljak u 19:00 (ne u 18:30) u svlačionici.\"}"
expect "the secretary corrects it" 200 '(.announcement.Changed == 1) and (.announcement.CorrectedAt != null) and (.Told == 1)'
req GET "/club-announcements/$A1" "$EMAMA"
expect "A CORRECTED ANNOUNCEMENT SHOWS THE MARK (ispravljeno, with the time) and keeps the old text" 200 '(.announcement.CorrectedAt != null) and (.announcement.Body | test("19:00")) and (.edits | length == 1) and (.edits[0].OldBody | test("18:30"))'
check "the mother, who had opened it, is told (announcement_corrected); Ema's mother, who had not, is not" "$(Q -N -e "SELECT GROUP_CONCAT(SUBSTRING_INDEX(SUBSTRING_INDEX(u.Email, '@', 1), '-', -1)) FROM Notifications n JOIN Users u ON u.UserID=n.UserID WHERE n.Type='announcement_corrected' AND n.RefID=$A1")" "mama"
req PUT "/club-announcements/$A1" "$TAJ" "{\"Title\":\"Roditeljski sastanak $RUN\",\"Body\":\"U ponedjeljak u 19:00 (ne u 18:30) u svlačionici.\"}"
expect "the same text again changes nothing" 200 '.announcement.Changed == 0'
req PUT "/club-announcements/$A1" "$MAMA" '{"Title":"Moj naslov","Body":"x"}'; expectCode "a recipient cannot correct it (403 117857)" 403 117857
req PUT "/club-announcements/$A1" "$TRENER" '{"Title":"Moj naslov","Body":"x"}'; expectCode "nor a coach who did not write it (403 117856)" 403 117856

echo "== 7. WITHDRAWN: it says so"
req POST "/club-announcements/$A4/withdraw" "$TAJ" '{"Reason":"Poslano greškom."}'; expect "the secretary withdraws one" 201 '.announcement.WithdrawnAt != null and .announcement.Already == 0'
req POST "/club-announcements/$A4/withdraw" "$TAJ" '{}'; expect "twice = once" 201 '.announcement.Already == 1'
req GET "/club-announcements/$A4" "$MAMA"; expect "a recipient sees that it was withdrawn -- not the text" 200 '(.announcement.WithdrawnAt != null) and (.announcement.Hidden == 1) and (.announcement.Body == "") and (.files | length == 0)'
req GET "/club-announcements/$A4" "$TAJ"; expect "its author still reads it" 200 '(.announcement.Body | test("Obična")) and (.my.CanManage == 0)'
req PUT "/club-announcements/$A4" "$TAJ" '{"Title":"Opet","Body":"x"}'; expectCode "a withdrawn one cannot be corrected (117858)" 406 117858
req GET /club-announcements/mine "$MAMA"; expect "in her list: withdrawn, no excerpt, not unread" 200 "([.announcements[] | select(.AnnouncementID == $A4) | \"\(.WithdrawnAt != null):\(.Excerpt)\"] == [\"true:\"])"
check "the export holds what reached the mother (announcementsToYou)" "$(Q -N -e "CALL UserDataExportGet($(uidOf mama), 0)" 2>/dev/null | grep -c "^announcementsToYou")" "5"
check "nothing was written to the procedure error log" "$(Q -N -e "SELECT COUNT(*) FROM Log4Procedures")" "0"

echo
echo "== $PASSES passed, $FAILS failed (run $RUN)"
[ "$FAILS" -eq 0 ]
