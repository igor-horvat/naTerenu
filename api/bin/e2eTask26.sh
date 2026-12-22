#!/bin/bash
# e2eTask26.sh -- DATA RIGHTS AND THE CLUB'S EXIT (task 26) through the API, against the RUNNING local API:
#   PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh -- bash bin/e2eTask26.sh
#
#   1. THE DEMO, read only (minted tokens): the MOTHER's export holds every consent she signed for LUKA, his charges and payments, her
#      RSVPs, the announcements that reached her, the polls asked of her, the messages she wrote, "who looked at mine".
#   2. A THROW-AWAY ACTIVE CLUB (fixtures by SQL, the erase through the API): a child with a mother and a FATHER (the father signed his
#      consents), a child whose only parent is SOLO (and a second child no club knows), a coach who is also an adult member (a sheet,
#      an announcement, a message in a chat with minors), a treasurer (an entry with and without a cash document, a cash payment),
#      a secretary (a decision). Erase the father -> Luka still has the mother, the consents stay with "Bivši korisnik"; erase SOLO ->
#      the member is "not claimed" again, the members list unchanged, the child no club knows is gone; erase the coach -> the role ends,
#      the sheet keeps "Bivši korisnik" (the coach present stays), the text goes ("Poruka je obrisana") and a 90-day copy is kept, his
#      own member record stays; the treasurer and the secretary -> the names go where they are not the club's record; THE LAST
#      PRESIDENT is refused (115647) until another is named.
#   3. THE CLUB'S EXPORT: the president asks (a coach 403), the worker builds it, the alert, THE ZIP OPENS (the parts, the statutory
#      list, no chat, no health data); with the sensitive data -> its parts and the log's 'export' rows; THE DEMO CLUB's ZIP (books,
#      decisions, the treasury) too.
#   4. CLOSING: the step-up (46901), asked -> our admin's alert, 118015 while the export is not ready, confirmed -> closed, A CLOSED
#      CLUB REFUSES A WRITE (117003), the parents lose it (Moji članovi, Poruke), nothing queued to send, the board still reads.
#   5. OUR ADMIN'S SUPPORT VIEW of the demo club: none of the hidden fields, a 403 for anybody else, the opening IN THE AUDIT.
# Files in /tmp/nt26-e2e.
source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}
if [ "${ON_SERVER}" = "1" ] || [ "${DEPLOY_ENV}" != "code" ]; then
    echo "ERROR: the end-to-end run is for the local (code) profile only." >&2
    exit 1
fi
resolveDbCreds || exit 1
for t in curl jq node unzip; do command -v $t >/dev/null 2>&1 || { echo "ERROR: $t not found" >&2; exit 1; }; done
[ -f dist/modules/core/clubExit/clubExitRules.js ] || { echo "ERROR: no dist/ (npm run build)" >&2; exit 1; }
LOG="${HOMEDIR}logs/$(date +%Y%m)/$(date +%Y-%m-%d).log"
[ -f "${LOG}" ] || { echo "ERROR: no API log at ${LOG} -- is the API running here?" >&2; exit 1; }
Q(){ MYSQL_PWD="${PASSWORD}" mysql --default-character-set=utf8mb4 -h "${HOSTNAME}" -u "${USER}" "${DATABASE}" "$@"; }
API=http://localhost:5190/api/v1
RUN=$(date +%s)
OUT=/tmp/nt26-e2e; rm -rf "$OUT"; mkdir -p "$OUT"
FAILS=0; PASSES=0
ok(){ PASSES=$((PASSES+1)); echo "PASS  $1"; }
no(){ FAILS=$((FAILS+1)); echo "FAIL  $1  -- got: ${STATUS} ${BODY:0:700}"; }
# req METHOD PATH TOKEN [JSON]      PROOF set = the step-up proof goes along as X-Reauth-Proof.
req(){ local m=$1 p=$2 t=$3 b=$4; local out
  if [ -n "$b" ]; then out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H 'Content-Type: application/json' ${t:+-H "Authorization: Bearer $t"} ${PROOF:+-H "X-Reauth-Proof: $PROOF"} --data "$b")
  else out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" ${t:+-H "Authorization: Bearer $t"} ${PROOF:+-H "X-Reauth-Proof: $PROOF"}); fi
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
expect(){ if [ "$STATUS" = "$2" ] && { [ -z "$3" ] || [ "$(echo "$BODY" | jq -r "$3" 2>/dev/null)" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
expectCode(){ if [ "$STATUS" = "$2" ] && echo "$BODY" | grep -q "$3"; then ok "$1"; else no "$1 (want $2 $3)"; fi; }
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
devOf(){ printf '%s' "e2e26-$RUN-$1-0000000000000000000000000000" | cut -c1-36; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"$(devOf $3)\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"${4:-Test}\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
account(){ signup "$(E $1)" "$PW" "$2" "${3:-E2E}"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1"; }
uidOf(){ Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
pidOf(){ Q -N -e "SELECT PersonID FROM Persons WHERE UserID=$1"; }
PW='Proba2026x'
E(){ echo "e2e26-$RUN-$1@example.com"; }
TODAY=$(TZ=Europe/Zagreb date +%Y-%m-%d)
mint(){ node -e '
const fs=require("fs"),path=require("path"),crypto=require("crypto");
for(const l of fs.readFileSync(".env","utf8").split("\n")){const m=/^\s*([A-Z0-9_]+)=(.*)$/.exec(l);if(m&&process.env[m[1]]===undefined)process.env[m[1]]=m[2].trim().replace(/^["\x27]|["\x27]$/g,"");}
const mysql=require(path.resolve("node_modules/mysql2/promise")),jwt=require(path.resolve("node_modules/jsonwebtoken"));
(async()=>{const c=await mysql.createConnection({host:process.env.DB_HOST,port:Number(process.env.DB_PORT||3306),user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME});
const [r]=await c.query("SELECT UserID, Role, PassUuid, Perm FROM Users WHERE UserID = ?",[Number(process.argv[1])]);await c.end();
if(!r[0]){console.log("");return;}
console.log(jwt.sign({userID:r[0].UserID,role:r[0].Role,passUuid:r[0].PassUuid,perm:r[0].Perm,jti:crypto.randomUUID(),deviceID:"e2e26-"+String(r[0].UserID)},process.env.JWT_SECRET,{algorithm:"HS384",expiresIn:"15m"}));})();
' "$1"; }
# eraseUser <who> <token>: the deletion request, our admin's export (step-up), the erase (typed address)
eraseUser(){ local id; id=$(uidOf $1)
  req POST /user/deletion-request "$2" '{"Reason":"e2e26"}'
  PROOF=$ADM_PROOF; req GET "/user/admin/$id/export" "$ADM"; PROOF=""
  PROOF=$ADM_PROOF; req POST "/user/admin/$id/erase" "$ADM" "{\"ConfirmEmail\":\"$(E $1)\"}"; PROOF=""; }
# waitReady <club> <export> <token>: the worker builds it (a request kicks it at once); 60 s at most
waitReady(){ local s=""; for _ in $(seq 1 60); do req GET "/clubs/$1/exports" "$3"; s=$(j ".exports[] | select(.ExportID == $2) | .Status"); [ "$s" = "ready" ] || [ "$s" = "failed" ] && break; sleep 1; done; echo "$s"; }

echo "== run $RUN  (today $TODAY)"
Q -e "DELETE FROM Log4Procedures" 2>/dev/null
req GET /check ""; expect "GET /check" 200

echo "== 1. THE DEMO, read only: the mother's export"
MAMA_ID=$(Q -N -e "SELECT UserID FROM Users WHERE Name='Ana' AND Surname='Horvat' AND DeletedAt IS NULL ORDER BY UserID LIMIT 1")
LUKA=$(Q -N -e "SELECT MemberID FROM ClubMembers WHERE Name='Luka' AND Surname='Horvat' AND ClubID=(SELECT ClubID FROM Clubs WHERE ShortName='NK Primjer')")
DEMO=$(Q -N -e "SELECT ClubID FROM Clubs WHERE ShortName='NK Primjer'")
MAMA_T=$(mint "$MAMA_ID")
req GET /user/export/me "$MAMA_T"; echo "$BODY" > "$OUT/mother-export.json"
expect "the mother's export (GET /user/export/me)" 200 '.data | type == "object"'
check "every consent she signed for LUKA is in it" "$(j '[.data.memberConsentsSignedByYou[]? | select(.Member == "Luka Horvat")] | length')" \
    "$(Q -N -e "SELECT COUNT(*) FROM MemberConsents WHERE SignedByUserID=$MAMA_ID AND MemberID=$LUKA")"
check "Luka's charges (as her card shows them)" "$(j '[.data.feeChargesOfYourChildren[]? | select(.Member == "Luka Horvat")] | length')" \
    "$(Q -N -e "SELECT COUNT(*) FROM Charges WHERE MemberID=$LUKA")"
check "Luka's payments" "$(j '[.data.paymentsOfYourChildren[]? | select(.Member == "Luka Horvat")] | length')" "$(Q -N -e "SELECT COUNT(*) FROM Payments WHERE MemberID=$LUKA")"
check "her member records: hers and Luka's (never an OIB)" "$(j '[.data.memberRecords[]?.Whose] | sort | join(",")'),$(j '[.data.memberRecords[]? | has("Oib") or has("OibEnc")] | any')" "your_child,yours,false"
check "the answers she gave, the announcements that reached her, the polls asked of her, her messages" \
    "$(j '[(.data.eventRepliesByYou | length) > 0, (.data.announcementsToYou | length) > 0, (.data.pollsAskedOfYou | length) > 0, (.data.messagesYouSent | length) > 0] | all')" "true"
check "who looked at hers and Luka's health data" "$(j '(.data.sensitiveAccessToYours | length) > 0')" "true"
echo "$BODY" | grep -q '"BodyEnc"\|"OibEnc"' && no "the export carries a ciphertext column" || ok "no ciphertext column in the file"

echo "== 2. A THROW-AWAY CLUB: the erase, case by case"
account adm Admin; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
req POST /user/reauth "$ADM" "{\"Password\":\"$PW\"}"; ADM_PROOF=$(j '.ReauthProof // empty')
[ -n "$ADM" ] && [ -n "$ADM_PROOF" ] && ok "our admin (Role 0 by SQL), with the step-up" || no "admin"
account pres Predrag Predsjednik; PRES=$TOKEN; account pres2 Petra Predsjednica; PRES2=$TOKEN
account mama Marija Horvat; MAMA=$TOKEN; account tata Tomo Horvat; TATA=$TOKEN; account solo Sanja Sama; SOLO=$TOKEN
account coach Kruno Trener; COACH=$TOKEN; account blag Branka Blagajnica; BLAG=$TOKEN; account sec Silva Tajnica; SEC=$TOKEN
[ -n "$PRES" ] && [ -n "$PRES2" ] && [ -n "$MAMA" ] && [ -n "$TATA" ] && [ -n "$SOLO" ] && [ -n "$COACH" ] && [ -n "$BLAG" ] && [ -n "$SEC" ] \
    && ok "eight verified accounts" || no "accounts"
PRES_ID=$(uidOf pres); PRES2_ID=$(uidOf pres2); MAMA_U=$(uidOf mama); TATA_ID=$(uidOf tata); SOLO_ID=$(uidOf solo); COACH_ID=$(uidOf coach); BLAG_ID=$(uidOf blag); SEC_ID=$(uidOf sec)
C=$(Q -N -e "INSERT INTO Clubs (Oib, LegalName, ShortName, Slug, Status, City, PublicPage) VALUES (LPAD(RIGHT('$RUN', 10), 11, '7'), 'E2E klub $RUN', 'E2E26 $RUN', 'e2e26-$RUN', 'active', 'Zagreb', 1); SELECT LAST_INSERT_ID();")
Q -e "INSERT INTO ClubRoles (ClubID, UserID, Role, FromDate) VALUES ($C, $PRES_ID, 'president', CURDATE()), ($C, $COACH_ID, 'coach', CURDATE()), ($C, $BLAG_ID, 'treasurer', CURDATE()), ($C, $SEC_ID, 'secretary', CURDATE());
      INSERT INTO Seasons (ClubID, Name, StartDate, EndDate, IsCurrent) VALUES ($C, '2026/27', '2026-08-01', '2027-07-31', 1);
      INSERT INTO Sections (ClubID, SportID, Sport) VALUES ($C, (SELECT SportID FROM Sports WHERE Code = 'nogomet'), 'Nogomet');
      INSERT INTO ClubGroups (ClubID, SeasonID, SectionID, Name, BornFrom, BornTo) SELECT $C, (SELECT SeasonID FROM Seasons WHERE ClubID=$C), (SELECT SectionID FROM Sections WHERE ClubID=$C), 'U11', '2015-01-01', '2016-12-31';"
G=$(Q -N -e "SELECT GroupID FROM ClubGroups WHERE ClubID=$C")
Q -e "INSERT INTO GroupCoaches (ClubRoleID, GroupID, Kind) SELECT ClubRoleID, $G, 'main' FROM ClubRoles WHERE ClubID=$C AND UserID=$COACH_ID"
# Luka (mother + father), Sami (SOLO only), Bez kluba (SOLO, no club), the coach's own member record
LP=$(Q -N -e "INSERT INTO Persons (Name, Surname, BirthDate, CreatedByUserID) VALUES ('Luka', 'E2E$RUN', '2016-03-03', $MAMA_U); SELECT LAST_INSERT_ID();")
SP=$(Q -N -e "INSERT INTO Persons (Name, Surname, BirthDate, CreatedByUserID) VALUES ('Sami', 'E2E$RUN', '2015-04-04', $SOLO_ID); SELECT LAST_INSERT_ID();")
NP=$(Q -N -e "INSERT INTO Persons (Name, Surname, BirthDate, CreatedByUserID) VALUES ('Bez kluba', 'E2E$RUN', '2019-05-05', $SOLO_ID); SELECT LAST_INSERT_ID();")
Q -e "INSERT INTO Guardians (ChildPersonID, AdultUserID, Relation, Level) VALUES ($LP, $MAMA_U, 'mother', 'full'), ($LP, $TATA_ID, 'father', 'full'), ($SP, $SOLO_ID, 'mother', 'full'), ($NP, $SOLO_ID, 'mother', 'full')"
LM=$(Q -N -e "INSERT INTO ClubMembers (ClubID, MemberNo, Name, Surname, BirthDate, JoinedDate, Category, PersonID) VALUES ($C, 1, 'Luka', 'E2E$RUN', '2016-03-03', '2025-09-01', 'active', $LP); SELECT LAST_INSERT_ID();")
SM=$(Q -N -e "INSERT INTO ClubMembers (ClubID, MemberNo, Name, Surname, BirthDate, JoinedDate, Category, PersonID) VALUES ($C, 2, 'Sami', 'E2E$RUN', '2015-04-04', '2025-09-01', 'active', $SP); SELECT LAST_INSERT_ID();")
KM=$(Q -N -e "INSERT INTO ClubMembers (ClubID, MemberNo, Name, Surname, BirthDate, JoinedDate, Category, PersonID) VALUES ($C, 3, 'Kruno', 'Trener', '1990-01-01', '2024-01-01', 'executive', $(pidOf $COACH_ID)); SELECT LAST_INSERT_ID();")
Q -e "INSERT INTO MemberGroups (MemberID, GroupID, FromDate) VALUES ($LM, $G, '2025-09-01'), ($SM, $G, '2025-09-01');
      INSERT INTO MemberConsents (MemberID, ClubID, Purpose, Given, TextVersion, SignedByUserID, SignedByName, SignedAs, DeviceID, AppName, Locale, Source)
        VALUES ($LM, $C, 'photos_internal', 1, '2026-11', $TATA_ID, 'Tomo Horvat', 'guardian', 'e2e26-device-tata', 'app', 'hr', 'app'),
               ($LM, $C, 'social_media', 0, '2026-11', $TATA_ID, 'Tomo Horvat', 'guardian', 'e2e26-device-tata', 'app', 'hr', 'app');"
# the coach: a sheet, an announcement, a message in the group's chat (with minors); the treasurer: two entries and a cash payment; the
# secretary: a decision
EV=$(Q -N -e "INSERT INTO Events (ClubID, Kind, Title, StartLocal, EndLocal, CreatedByUserID) VALUES ($C, 'training', 'Trening U11', CONCAT(CURDATE() - INTERVAL 2 DAY, ' 17:00:00'), CONCAT(CURDATE() - INTERVAL 2 DAY, ' 18:30:00'), $COACH_ID); SELECT LAST_INSERT_ID();")
Q -e "INSERT INTO EventGroups (EventID, GroupID) VALUES ($EV, $G);
      INSERT INTO Attendance (ClubID, EventID, OccurDate, Kind, MemberID, GroupID, Status, MarkedAt, ByUserID, ByName) VALUES ($C, $EV, CURDATE() - INTERVAL 2 DAY, 'member', $LM, $G, 'present', NOW(3), $COACH_ID, 'Kruno Trener');
      INSERT INTO Attendance (ClubID, EventID, OccurDate, Kind, CoachUserID, CoachName, Status, MarkedAt, ByUserID, ByName) VALUES ($C, $EV, CURDATE() - INTERVAL 2 DAY, 'coach', $COACH_ID, 'Kruno Trener', 'present', NOW(3), $COACH_ID, 'Kruno Trener');
      INSERT INTO ClubAnnouncements (ClubID, AuthorUserID, AuthorName, AuthorRole, Title, Body, Scope, SentAt) VALUES ($C, $COACH_ID, 'Kruno Trener', 'coach', 'Trening u subotu', 'Ponesite lopte.', 'groups', NOW());"
CV=$(Q -N -e "INSERT INTO Conversations (ClubID, Kind, GroupID, Title, HasMinors) VALUES ($C, 'group', $G, 'U11', 1); SELECT LAST_INSERT_ID();")
Q -e "INSERT INTO ConversationMembers (ConversationID, UserID, Standing, Source) VALUES ($CV, $COACH_ID, 'staff', 'system'), ($CV, $MAMA_U, 'guardian', 'system'), ($CV, $TATA_ID, 'guardian', 'system');"
MSG=$(Q -N -e "INSERT INTO Messages (ConversationID, ClubID, FromUserID, FromName, Kind, Body, SentAt) VALUES ($CV, $C, $COACH_ID, 'Kruno Trener', 'text', 'v1:ZTJlMjYtY2lwaGVydGV4dC1vZi1hLW1lc3NhZ2U=', NOW()); SELECT LAST_INSERT_ID();")
CASH=$(Q -N -e "INSERT INTO TreasuryAccounts (ClubID, Kind) VALUES ($C, 'cash'); SELECT LAST_INSERT_ID();")
Q -e "INSERT INTO TreasuryEntries (ClubID, AccountID, EntryDate, Kind, AmountCents, Type, Status, Source, Description, CashDocKind, CashDocYear, CashDocNo, CreatedByUserID, CreatedByName)
        VALUES ($C, $CASH, CURDATE(), 'in', 3000, 'membership', 'booked', 'hand', 'Članarina gotovinom', 'uplatnica', YEAR(CURDATE()), 1, $BLAG_ID, 'Branka Blagajnica'),
               ($C, $CASH, CURDATE(), 'out', 1200, 'equipment', 'booked', 'hand', 'Lopte', NULL, NULL, NULL, $BLAG_ID, 'Branka Blagajnica');
      INSERT INTO Payments (ClubID, MemberID, Method, AmountCents, PaidOn, PayerName, TakenByUserID, TakenByName, Status, CreatedByUserID, CreatedByName)
        VALUES ($C, $LM, 'cash', 3000, CURDATE(), 'Marija Horvat', $BLAG_ID, 'Branka Blagajnica', 'active', $BLAG_ID, 'Branka Blagajnica');
      INSERT INTO DecisionCounters (ClubID, Year, LastNumber) VALUES ($C, YEAR(CURDATE()), 1);
      INSERT INTO Decisions (ClubID, Year, Number, Body, SessionDate, Session, Title, Text, Visibility, EnteredByUserID, EnteredByName, EnteredByRole, EnteredAt)
        VALUES ($C, YEAR(CURDATE()), 1, 'board', CURDATE(), '1. sjednica', 'Odluka o članarini', 'Članarina je 30 eura.', 'members', $SEC_ID, 'Silva Tajnica', 'secretary', NOW());" 2>&1 | grep -v Warning
[ -n "$C" ] && [ -n "$LM" ] && [ -n "$MSG" ] && ok "club #$C: Luka (mother + father), Sami (SOLO), the coach's own record, a sheet, an announcement, a message, two entries, a payment, a decision" || no "fixtures"
REG0=$(Q -N -e "SELECT COUNT(*) FROM ClubMembers WHERE ClubID=$C")

echo "-- a guardian (the father)"
eraseUser tata "$TATA"
expect "the father is erased (deletion request -> our admin's export -> erase)" 201 '.GuardianLinksEnded == 1 and .ChildrenErased == 0'
check "LUKA STILL HAS THE MOTHER (one active guardian link)" "$(Q -N -e "SELECT COUNT(*) FROM Guardians WHERE ChildPersonID=$LP AND EndedAt IS NULL")" "1"
check "the consents he signed stay as rows, the signer anonymised (name, device), the account row a tombstone" \
    "$(Q -N -e "SELECT CONCAT(COUNT(*), '|', MIN(SignedByName), '|', MAX(DeviceID), '|', (SELECT Email FROM Users WHERE UserID=$TATA_ID)) FROM MemberConsents WHERE MemberID=$LM")" \
    "2|Bivši korisnik||deleted-$TATA_ID@invalid.local"
req GET /members/mine "$MAMA"; expect "the mother still sees Luka" 200 "[.members[]? | select(.MemberID == $LM)] | length == 1"

echo "-- a parent alone with a child (SOLO)"
eraseUser solo "$SOLO"
expect "SOLO is erased" 201 '.GuardianLinksEnded == 2 and .ChildrenErased == 1'
check "SAMI'S RECORD IS 'NOT CLAIMED' AGAIN: the person stays (the club points at it), nobody tied to it" \
    "$(Q -N -e "SELECT CONCAT((SELECT COUNT(*) FROM Persons WHERE PersonID=$SP), (SELECT COUNT(*) FROM Guardians WHERE ChildPersonID=$SP AND EndedAt IS NULL), IFNULL((SELECT PersonID FROM ClubMembers WHERE MemberID=$SM), 0) = $SP)")" "101"
check "the child no club knows is erased with her" "$(Q -N -e "SELECT COUNT(*) FROM Persons WHERE PersonID=$NP")" "0"
req GET "/clubs/$C/members?Search=Sami" "$PRES"; expect "the president's list: Sami not claimed (the club may invite anew)" 200 "[.members[]? | select(.MemberID == $SM) | .Claimed] == [0]"
check "THE MEMBERS LIST IS UNCHANGED (rows)" "$(Q -N -e "SELECT COUNT(*) FROM ClubMembers WHERE ClubID=$C")" "$REG0"

echo "-- a person with a club role who is also an adult member (the coach)"
eraseUser coach "$COACH"
expect "the coach is erased" 201 '.ClubRolesRemoved == 1 and .MessagesErased == 1 and .MessagesKept90Days == 1'
check "the role ended (no row of his in the club)" "$(Q -N -e "SELECT COUNT(*) FROM ClubRoles WHERE UserID=$COACH_ID")" "0"
check "the sheet: who marked = 'Bivši korisnik', THE COACH PRESENT keeps his name (the club's record)" \
    "$(Q -N -e "SELECT GROUP_CONCAT(CONCAT(Kind, ':', ByName, ':', IFNULL(NULLIF(CoachName, ''), '-')) ORDER BY Kind SEPARATOR ' / ') FROM Attendance WHERE EventID=$EV")" \
    "member:Bivši korisnik:- / coach:Bivši korisnik:Kruno Trener"
check "his announcement stays, by 'Bivši korisnik'" "$(Q -N -e "SELECT CONCAT(AuthorName, '|', IFNULL(AuthorUserID, 0)) FROM ClubAnnouncements WHERE ClubID=$C")" "Bivši korisnik|0"
check "HIS MESSAGE: the text gone, the line stays ('Poruka je obrisana') under 'Bivši korisnik'" \
    "$(Q -N -e "SELECT CONCAT(IsDeleted, '|', Body, '|', FromName, '|', IFNULL(FromUserID, 0)) FROM Messages WHERE MessageID=$MSG")" "1||Bivši korisnik|0"
check "THE 90-DAY COPY for the safeguarding contact (a chat with minors), with his name, to its term" \
    "$(Q -N -e "SELECT CONCAT(FromName, '|', DATEDIFF(KeptUntil, NOW()) BETWEEN 89 AND 90, '|', BodyEnc LIKE 'v1:%') FROM MessageKept WHERE MessageID=$MSG")" "Kruno Trener|1|1"
check "HIS OWN MEMBER RECORD STAYS (the statutory list), no longer tied to a person" \
    "$(Q -N -e "SELECT CONCAT(COUNT(*), '|', IFNULL(MAX(PersonID), 0)) FROM ClubMembers WHERE MemberID=$KM")" "1|0"
req GET "/clubs/$C/members" "$PRES"; expect "the president still lists him (and the list is unchanged)" 200 "([.members[]? | select(.MemberID == $KM)] | length == 1) and (.members | length == $REG0)"

echo "-- the treasurer and the secretary: names gone where they are not the club's record"
eraseUser blag "$BLAG"; expect "the treasurer is erased" 201
check "the numbered cash document keeps its cashier, the other entry 'Bivši korisnik'" \
    "$(Q -N -e "SELECT GROUP_CONCAT(CONCAT(IFNULL(CashDocNo, '-'), ':', CreatedByName) ORDER BY EntryID SEPARATOR ' / ') FROM TreasuryEntries WHERE ClubID=$C")" "1:Branka Blagajnica / -:Bivši korisnik"
check "the cash payment: the receiver stays (the confirmation's), who typed it goes" \
    "$(Q -N -e "SELECT CONCAT(TakenByName, '|', CreatedByName, '|', IFNULL(TakenByUserID, 0)) FROM Payments WHERE ClubID=$C")" "Branka Blagajnica|Bivši korisnik|0"
eraseUser sec "$SEC"; expect "the secretary is erased" 201
check "the decision stays in the register, entered by 'Bivši korisnik'" \
    "$(Q -N -e "SELECT CONCAT(Number, '/', Year, '|', Title, '|', EnteredByName, '|', IFNULL(EnteredByUserID, 0)) FROM Decisions WHERE ClubID=$C")" "1/$(date +%Y)|Odluka o članarini|Bivši korisnik|0"

echo "-- the last president"
PROOF=$ADM_PROOF; req POST "/user/admin/$PRES_ID/erase" "$ADM" "{\"ConfirmEmail\":\"$(E pres)\"}"; PROOF=""
expectCode "THE LAST PRESIDENT of an active club cannot be erased (115647)" 406 115647
req POST /user/deletion-request "$PRES" '{}'; expectCode "nor ask to be (115614)" 406 115614
Q -e "INSERT INTO ClubRoles (ClubID, UserID, Role, FromDate) VALUES ($C, $PRES2_ID, 'president', CURDATE())"
eraseUser pres "$PRES"; expect "once another president is named, the first one can go" 201 '.ClubRolesRemoved == 1'

echo "== 3. THE CLUB'S EXPORT (the throw-away club, then the demo)"
COACH2=$(mint "$(Q -N -e "SELECT UserID FROM ClubRoles WHERE ClubID=$DEMO AND Role='coach' AND Active=1 ORDER BY ClubRoleID LIMIT 1")")
req GET "/clubs/$DEMO/exports" "$COACH2"; expectCode "a coach may not export the club (118001, a 403)" 403 118001
req POST "/clubs/$C/exports" "$PRES2" '{"WithSensitive":0}'; expect "the president asks for the export" 201 '.Status == "queued"'; X1=$(j .ExportID)
req POST "/clubs/$C/exports" "$PRES2" '{}'; [ "$STATUS" = 406 ] && echo "$BODY" | grep -q 118002 && ok "a second one while it is made: 118002" \
    || { [ "$STATUS" = 201 ] && ok "(the first was already built; a second one is fine)"; X1B=$(j .ExportID); } || no "second request"
check "THE WORKER BUILDS IT (the request kicks it)" "$(waitReady $C $X1 "$PRES2")" "ready"
req GET /notifications "$PRES2"; expect "the president's alert club_export_ready (the download is in the console)" 200 "[.. | objects | select(.Type? == \"club_export_ready\" and .RefID? == $X1)] | length >= 1"
curl -s -o "$OUT/club.zip" -w '%{http_code}' -H "Authorization: Bearer $PRES2" "$API/club-exports/$X1/file" > "$OUT/club.code"
check "the ZIP downloads" "$(cat $OUT/club.code)" "200"
unzip -tq "$OUT/club.zip" >/dev/null 2>&1 && ok "THE CLUB'S ZIP OPENS (unzip -t)" || no "the ZIP is broken"
unzip -l "$OUT/club.zip" > "$OUT/club.list"
for f in PROCITAJ-ME.txt podaci-excel/podaci-kluba.xlsx podaci-csv/01-clanovi.csv podaci-csv/10-zaduzenja.csv podaci-csv/11-uplate.csv podaci-csv/17-evidencija-dolazaka.csv podaci-csv/18-obavijesti.csv "popis-clanova/Popis-clanova-$TODAY.pdf" odluke/Knjiga-odluka.pdf; do
    grep -q " $f\$" "$OUT/club.list" && ok "in the ZIP: $f" || { BODY="$(cat $OUT/club.list | tail -40)"; STATUS=""; no "missing in the ZIP: $f"; }
done
check "the members CSV: a header + one row per record (the erased coach's record too)" "$(unzip -p "$OUT/club.zip" podaci-csv/01-clanovi.csv | grep -c .)" "$((REG0 + 1))"
grep -qi "poruk\|chat\|svlacion\|lijecnick\|posebna-uvjerenja" "$OUT/club.list" && no "chat or health data in an export without them" || ok "no chat, no health or criminal-record part"
unzip -p "$OUT/club.zip" PROCITAJ-ME.txt | grep -q "tekstovi poruka iz Svlačionice" && ok "the README says what is NOT in it" || no "readme"
req GET "/club-exports/$X1/file" "$COACH2"; expectCode "anybody else: 118003 (a 403)" 403 118003

Q -e "INSERT INTO MedicalChecks (ClubID, MemberID, ExamDate, FitUntil, IntervalMonths, GuardianConsent, EnteredBy, EnteredRole, EnteredByName) VALUES ($C, $LM, CURDATE() - INTERVAL 10 DAY, CURDATE() + INTERVAL 355 DAY, 12, 1, 'staff', 'president', 'Petra Predsjednica')" 2>/dev/null
req POST "/clubs/$C/exports" "$PRES2" '{"WithSensitive":1}'; X2=$(j .ExportID)
check "with the sensitive data: built" "$(waitReady $C $X2 "$PRES2")" "ready"
curl -s -o "$OUT/club-sens.zip" -H "Authorization: Bearer $PRES2" "$API/club-exports/$X2/file"
unzip -l "$OUT/club-sens.zip" | grep -q "lijecnicki-pregledi.csv" && ok "its health and criminal-record parts are in it" || no "sensitive parts"
check "THE LOOK IS LOGGED as an export (SensitiveAccessLog, the president)" \
    "$(Q -N -e "SELECT COUNT(*) > 0 FROM SensitiveAccessLog WHERE ClubID=$C AND Action='export' AND Context='export' AND ByUserID=$PRES2_ID AND ByRole='president'")" "1"

DPRES=$(mint "$(Q -N -e "SELECT UserID FROM ClubRoles WHERE ClubID=$DEMO AND Role='president' AND Active=1 ORDER BY ClubRoleID LIMIT 1")")
req POST "/clubs/$DEMO/exports" "$DPRES" '{}'; XD=$(j .ExportID)
if [ "$STATUS" = 406 ]; then XD=$(Q -N -e "SELECT MAX(ExportID) FROM ClubExports WHERE ClubID=$DEMO"); fi
check "THE DEMO CLUB's export is built" "$(waitReady $DEMO $XD "$DPRES")" "ready"
curl -s -o "$OUT/demo.zip" -H "Authorization: Bearer $DPRES" "$API/club-exports/$XD/file"
unzip -tq "$OUT/demo.zip" >/dev/null 2>&1 && ok "the demo club's ZIP opens" || no "demo ZIP broken"
unzip -l "$OUT/demo.zip" > "$OUT/demo.list"
grep -q "knjige/2026/.*\.pdf" "$OUT/demo.list" && grep -q "blagajna/2026/unosi-2026.xlsx" "$OUT/demo.list" && grep -q "odluke/Knjiga-odluka.xlsx" "$OUT/demo.list" \
    && ok "with the books, the treasury and the register of decisions" || { BODY="$(head -60 $OUT/demo.list)"; STATUS=""; no "demo ZIP parts"; }
check "the demo's members CSV holds every record" "$(unzip -p "$OUT/demo.zip" podaci-csv/01-clanovi.csv | grep -c .)" "$(( $(Q -N -e "SELECT COUNT(*) FROM ClubMembers WHERE ClubID=$DEMO") + 1 ))"
unzip -p "$OUT/demo.zip" podaci-csv/01-clanovi.csv | head -1 | grep -q "OIB" && ok "the members' OIBs (opened for the president)" || no "OIB column"

echo "== 4. CLOSING the throw-away club"
req POST "/clubs/$C/close" "$PRES2" '{"Reason":"Klub prestaje s radom (e2e)."}'; expectCode "without the step-up: 46901" 406 46901
req POST /user/reauth "$PRES2" "{\"Password\":\"$PW\"}"; P2_PROOF=$(j '.ReauthProof // empty')
PROOF=$P2_PROOF; req POST "/clubs/$C/close" "$PRES2" '{"Reason":"Klub prestaje s radom (e2e)."}'; PROOF=""
expect "the president asks to close the club" 201 '.Status == "asked" and .ExportID > 0'; XC=$(j .ExportID)
req GET /notifications "$ADM"; expect "our admin's alert club_close_asked" 200 '[.. | objects | select(.Type? == "club_close_asked")] | length >= 1'
waitReady $C $XC "$PRES2" >/dev/null
Q -e "UPDATE ClubExports SET Status='running' WHERE ExportID=$XC"
PROOF=$ADM_PROOF; req POST "/clubs/admin/$C/close-confirm" "$ADM" '{}'; PROOF=""; expectCode "not while the closing export is not ready (118015)" 406 118015
Q -e "UPDATE ClubExports SET Status='ready' WHERE ExportID=$XC"
PROOF=$ADM_PROOF; req POST "/clubs/admin/$C/close-confirm" "$ADM" '{}'; PROOF=""
expect "OUR ADMIN CONFIRMS: the club is closed" 201 '.Status == "closed"'
req PUT "/clubs/$C" "$PRES2" '{"ContactPhone":"+385 1 2345 678"}'; expectCode "A CLOSED CLUB REFUSES A WRITE (117003)" 406 117003
req GET "/clubs/$C" "$PRES2"; expect "its board still reads it" 200 '.club.Status == "closed"'
req GET /members/mine "$MAMA"; expect "THE MOTHER LOST THE CLUB: no Luka in her members" 200 "[.members[]? | select(.ClubID == $C)] | length == 0"
req GET /chat/conversations "$MAMA"; [ "$STATUS" = 200 ] && [ "$(j "[.. | objects | select(.ConversationID? == $CV)] | length")" = "0" ] && ok "nor its chat" || no "the closed club's chat still listed"
check "nothing of the club queued to be sent (slips, reminders, announcements, invitations)" \
    "$(Q -N -e "SELECT (SELECT COUNT(*) FROM Slips WHERE ClubID=$C AND MailState='queued') + (SELECT COUNT(*) FROM DunningSent WHERE ClubID=$C AND State='queued') + (SELECT COUNT(*) FROM MemberInvites WHERE ClubID=$C AND Status IN ('queued','pending')) + (SELECT COUNT(*) FROM ReminderQueue WHERE ClubID=$C AND Status=0)")" "0"
req GET /notifications "$PRES2"; expect "the board's alert club_closed" 200 "[.. | objects | select(.Type? == \"club_closed\" and .RefID? == $C)] | length >= 1"
req GET "/clubs/$C/exports" "$PRES2"; expect "the closing export stays downloadable for its president" 200 "[.exports[] | select(.ExportID == $XC) | .CanDownload] == [1]"
req GET "/user/export/me" "$MAMA"; expect "the mother's own export still carries Luka's record of the closed club" 200 "[.data.memberRecords[]? | select(.MemberID == $LM)] | length == 1"

echo "== 5. OUR ADMIN'S SUPPORT VIEW (the demo club)"
A0=$(Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Action='club.support-view' AND TargetID=$DEMO")
req GET "/clubs/admin/$DEMO/support" "$ADM"; echo "$BODY" > "$OUT/support.json"
expect "the support view opens (read only)" 200 '(.members | length > 0) and (.chat.Messages >= 0)'
check "NONE OF THE HIDDEN FIELDS (no OIB, chat text, health / criminal-record field, contact)" \
    "$(j '[paths(scalars) | map(tostring) | last | select(test("^(Oib|OibEnc|OibHash|Body|BodyEnc|ExamDate|FitUntil|IssuedOn|Clear|PersonName|Email|Phone|Address|Iban|PartyName|PayerName)$"))] | length')" "0"
check "no value looks like a person's OIB" "$(j '[paths(scalars) as $p | select(($p | last) != "ClubOib") | getpath($p) | tostring | select(test("(^|[^0-9])[0-9]{11}([^0-9]|$)"))] | length')" "0"
check "THE OPENING IS IN THE AUDIT (club.support-view)" "$(Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Action='club.support-view' AND TargetID=$DEMO")" "$((A0 + 1))"
req GET "/clubs/admin/$DEMO/support" "$DPRES"; [ "$STATUS" = 403 ] || [ "$STATUS" = 406 ] && ok "a club's own president cannot open it ($STATUS)" || no "support view open to a non-admin"
req GET "/clubs/admin/$C/exit" "$ADM"; expect "our admin's panel: the closing and the exports (never the file)" 200 '(.closure.Status == "closed") and ([.exports[] | has("FileS3Key")] | any | not)'

echo "== 6. nothing failed in the procs"
N=$(Q -N -e "SELECT COUNT(*) FROM Log4Procedures"); check "Log4Procedures is empty" "$N" "0"
grep -E "club export [0-9]+ failed" "$LOG" | grep -q "$(date +%Y-%m-%d)" && grep -E "club export ($X1|$X2|$XD|$XC) failed" "$LOG" >/dev/null && no "an export failed in the log" || ok "no failed export of this run in the API log"

echo ""
echo "== $PASSES passed, $FAILS failed (files in $OUT)"
[ "$FAILS" = 0 ]
