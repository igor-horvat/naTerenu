#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 08 (docs/PLAN.md §4.1, §4.2, §5.4, §5.7, §5.12; tasks/08-*): SEASONS, GROUPS,
# MEMBERS AND THE STATUTORY MEMBERS LIST, through the API. A club gets its season, groups with a place and coaches;
# the secretary adds members (the OIB is encrypted: the database never holds it readable; the keyed hash refuses a
# duplicate; PARALLEL inserts get different member numbers), moves one between groups (history kept), edits one
# (every statutory field logged), marks one as left; WHO SEES WHAT is checked on the JSON (a coach's roster and
# member page carry no OIB and no address; the treasurer gets names, groups and payer contacts); what is missing is
# counted and blocks nothing; THE MEMBERS LIST for a past day leaves out who joined later, the PDF carries č ć đ š ž,
# every export is in the audit; "Nova sezona" previews, then copies the groups and moves members up by age; and a
# member of full age sees the list only by the club's switch.
#
#   bash bin/e2eTask08.sh        # the API running locally on 5190 (npm run start:dev)
#
# * The CODE PROFILE ONLY, and only with MAIL_SEND=0 (it reads mailed links from the API's log).
# * It WRITES to the local database: accounts e2e8-<run>-*@example.com (one made our admin by SQL) and one club
#   "E8 <run>" with its members. Use a scratch or demo database.
# * The files it downloads are kept in /tmp/nt08-e2e/ (the PDF and the Excel of the last run), to look at.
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
E(){ echo "e2e8-$RUN-$1@example.com"; }
IBAN="HR1210010051863000160"
PDF(){ printf '%%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%%%EOF\n' > "$TMP/dpa.pdf"; }
# dpa CLUBID -> a signed DPA record with its PDF on that club
dpa(){ req POST "/clubs/admin/$1/contracts" "$ADM" "{\"Kind\":\"dpa\",\"Status\":\"signed\",\"SignedOn\":\"$(date +%Y-%m-%d)\",\"SignedByName\":\"E2E\"}"; local k; k=$(j .ContractID)
  PDF; STATUS=$(curl -s -o "$TMP/up.json" -w '%{http_code}' -X POST "$API/clubs/admin/contracts/$k/file" -H "Authorization: Bearer $ADM" -F "file=@$TMP/dpa.pdf;type=application/pdf"); BODY=$(cat "$TMP/up.json"); }
# upload PATH FILE TOKEN -> multipart `file`
upload(){ STATUS=$(curl -s -o "$TMP/up.json" -w '%{http_code}' -X POST "$API$1" ${3:+-H "Authorization: Bearer $3"} -F "file=@$2;type=text/csv"); BODY=$(cat "$TMP/up.json"); }

OUTDIR=/tmp/nt08-e2e; mkdir -p "$OUTDIR"
# get PATH TOKEN FILE -> downloads a file; STATUS, and BODY when it is not a file
get(){ STATUS=$(curl -s -o "$3" -D "$TMP/h.txt" -w '%{http_code}' "$API$1" -H "Authorization: Bearer $2"); BODY=$(head -c 300 "$3" | tr -d '\0'); }
# keys JQ-PATH -> the sorted keys of an object in BODY, comma-joined
keys(){ echo "$BODY" | jq -r "$1 | keys | join(\",\")" 2>/dev/null; }
# pdfText FILE -> every inflated stream of a PDF (the content streams and the fonts' ToUnicode maps), as text
pdfText(){ node -e 'const z=require("zlib"),b=require("fs").readFileSync(process.argv[1]),t=b.toString("latin1");let o="",m;const re=/stream\r?\n/g;while((m=re.exec(t))){const s=m.index+m[0].length,e=t.indexOf("endstream",s);try{o+=z.inflateSync(b.subarray(s,e)).toString("latin1")+"\n"}catch(x){}}process.stdout.write(o)' "$1"; }
# xlsxText FILE -> the sheet's XML (cells are inline strings)
xlsxText(){ unzip -p "$1" 'xl/worksheets/sheet1.xml' 2>/dev/null; unzip -p "$1" 'xl/sharedStrings.xml' 2>/dev/null; }
TODAY=$(date +%Y-%m-%d)

echo "== run $RUN"
$Q -e "DELETE FROM Log4Procedures" 2>/dev/null

echo "== 0. the API, the accounts, the club with its board"
req GET /check ""; expect "GET /check" 200
account adm Admin; $Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra; PRES=$TOKEN; account taj Tanja; TAJ=$TOKEN; account blag Blanka; BLAG=$TOKEN
account tren Tomo; TREN=$TOKEN; account tren2 Tina; TREN2=$TOKEN; account clan Cvita; CLAN=$TOKEN; account mama Marta; MAMA=$TOKEN; account nitko Nino; NITKO=$TOKEN
[ -n "$ADM" ] && [ -n "$PRES" ] && [ -n "$TAJ" ] && [ -n "$BLAG" ] && [ -n "$TREN" ] && [ -n "$TREN2" ] && [ -n "$CLAN" ] && [ -n "$MAMA" ] && [ -n "$NITKO" ] && ok "nine verified accounts" || no "accounts"
COIB=$(oib)
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E8 $RUN Čakovec\",\"ShortName\":\"E8 $RUN\",\"Address\":\"Športska 8\",\"PostalCode\":\"40000\",\"City\":\"Čakovec\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$COIB\"}"
C=$(j .ClubID); [ -n "$C" ] && [ "$C" != null ] && ok "our admin makes the club (setup) with its president" || no "club"
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"; expect "the secretary" 201 '.Result == "added"'
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"; expect "the treasurer" 201 '.Result == "added"'
req POST "/clubs/$C/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID); expect "a sport" 201 '.SectionID > 0'
req POST "/clubs/$C/places" "$PRES" '{"Name":"Pomoćni teren","Kind":"field"}'; PL=$(j .PlaceID); expect "a place" 201 '.PlaceID > 0'
# another club, to try its ids here
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Drugi klub E8 $RUN\",\"ShortName\":\"E8b $RUN\",\"PresidentEmail\":\"$(E nitko)\",\"PresidentName\":\"Nino\",\"Oib\":\"$(oib)\"}"; C2=$(j .ClubID)
req POST "/clubs/$C2/sections" "$NITKO" '{"Sport":"Rukomet","MedicalMonths":12}'; SEC2=$(j .SectionID)

echo "== 1. the structure: a season, groups with a place and coaches (the secretary and the president)"
req GET "/clubs/$C/groups" "$TAJ"; expect "no season yet: no groups" 200 '.season == null and (.groups | length) == 0 and .my.CanEdit == 1'
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; expectCode "a group needs a season first (117510)" 406 117510
req POST "/clubs/$C/seasons" "$TAJ" '{"Name":"2026/27","StartDate":"2027-07-31","EndDate":"2026-08-01"}'; expectCode "the end must be after the start (117506)" 406 117506
req POST "/clubs/$C/seasons" "$TAJ" '{"Name":"2026/27","StartDate":"2026-08-01","EndDate":"2027-07-31"}'; S1=$(j .SeasonID); expect "the secretary makes the season: the first is the current one" 201 '.SeasonID > 0 and .IsCurrent == 1'
req POST "/clubs/$C/seasons" "$TAJ" '{"Name":"2026/27","StartDate":"2026-08-01","EndDate":"2027-07-31"}'; expectCode "the same name twice is refused (117507)" 406 117507
req POST "/clubs/$C/seasons" "$BLAG" '{"Name":"2028/29","StartDate":"2028-08-01","EndDate":"2029-07-31"}'; expectCode "the treasurer does not make seasons (403, 117002)" 403 117002
req POST "/clubs/$C/seasons" "$NITKO" '{"Name":"2028/29","StartDate":"2028-08-01","EndDate":"2029-07-31"}'; expectCode "somebody from another club: not found (403, 117001)" 403 117001
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U9\",\"SectionID\":$SEC,\"BornFrom\":\"2017-01-01\",\"BornTo\":\"2018-12-31\",\"PlaceID\":$PL,\"TakesNewMembers\":1}"; G9=$(j .GroupID); expect "U9 (born 2017-2018, a place, takes new members)" 201 ".GroupID > 0 and .SeasonID == $S1"
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC,\"BornFrom\":\"2015-01-01\",\"BornTo\":\"2016-12-31\",\"PlaceID\":$PL,\"TakesNewMembers\":1}"; G11=$(j .GroupID); expect "U11" 201 '.GroupID > 0'
req POST "/clubs/$C/groups" "$PRES" "{\"Name\":\"U13\",\"SectionID\":$SEC,\"BornFrom\":\"2013-01-01\",\"BornTo\":\"2014-12-31\"}"; G13=$(j .GroupID); expect "U13 (the president)" 201 '.GroupID > 0'
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"Veterani\",\"SectionID\":$SEC}"; GV=$(j .GroupID); expect "a group with no age limits" 201 '.GroupID > 0'
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; expectCode "the same name in the season is refused (117509)" 406 117509
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U15\",\"SectionID\":$SEC,\"BornFrom\":\"2012-01-01\",\"BornTo\":\"2011-01-01\"}"; expectCode "born-from after born-to is refused (117508)" 406 117508
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U15\",\"SectionID\":$SEC2}"; expectCode "another club's sport is refused (117019)" 406 117019
req PUT "/clubs/$C/groups/$G13" "$TAJ" "{\"Name\":\"U13\",\"SectionID\":$SEC,\"BornFrom\":\"2013-01-01\",\"BornTo\":\"2014-12-31\",\"PlaceID\":$PL,\"TakesNewMembers\":0}"; expect "a group is changed (its place)" 200 ".GroupID == $G13"
req POST "/clubs/$C/roles/invite" "$TAJ" "{\"Email\":\"$(E tren)\",\"Role\":\"coach\",\"GroupIDs\":[$G11]}"; expect "a coach for U11" 201 '.Result == "added"'
req POST "/clubs/$C/roles/invite" "$TAJ" "{\"Email\":\"$(E tren2)\",\"Role\":\"coach\",\"GroupIDs\":[$G13]}"; expect "a second coach for U13" 201 '.Result == "added"'
req GET "/clubs/$C/roles" "$TAJ"; R1=$(j "[.roles[] | select(.Role == \"coach\" and (.Email | test(\"-tren@\")))][0].ClubRoleID"); R2=$(j "[.roles[] | select(.Role == \"coach\" and (.Email | test(\"-tren2@\")))][0].ClubRoleID")
req PUT "/clubs/$C/groups/$G11/coaches" "$TAJ" "{\"Coaches\":[{\"ClubRoleID\":$R1,\"Kind\":\"main\"},{\"ClubRoleID\":$R2,\"Kind\":\"assistant\"}]}"; expect "U11's coaches: a main one and an assistant" 200 ".GroupID == $G11"
req PUT "/clubs/$C/groups/$G11/coaches" "$TAJ" '{"Coaches":[{"ClubRoleID":1,"Kind":"main"}]}'; expectCode "a role of another club is refused (117514)" 406 117514
req GET "/clubs/$C/groups" "$TAJ"; expect "the secretary sees the four groups with their sport, place, coaches and counts" 200 "(.groups | length) == 4 and .season.Name == \"2026/27\" and ([.groups[] | select(.Name == \"U9\")][0] | .PlaceName == \"Pomoćni teren\" and .Sport == \"Nogomet\" and .MemberCount == 0 and .TakesNewMembers == 1) and ([.coaches[] | select(.GroupID == $G11) | .Kind] == [\"main\",\"assistant\"])"
req GET "/clubs/$C/groups" "$TREN"; expect "a coach sees only their own group" 200 "([.groups[].GroupID] == [$G11]) and .my.CanEdit == 0 and .groups[0].IsMine == 1"
req GET "/clubs/$C/groups" "$TREN2"; expect "the second coach: U13 and (as assistant) U11" 200 "([.groups[].GroupID] | sort) == ([$G11,$G13] | sort)"
req GET "/clubs/$C/groups" "$NITKO"; expectCode "another club's person: 403" 403 117001
req GET /clubs "$TREN2"; expect "GET /clubs lists a coach's groups (the current season's)" 200 "([.roles[] | select(.ClubID == $C)][0].GroupIDs | split(\",\") | map(tonumber) | sort) == ([$G11,$G13] | sort)"

echo "== 2. members: add, the OIB encrypted, the keyed hash, the member number"
OIB1=$(oib); OIB2=$(oib); BAD="${OIB1:0:10}$(( (${OIB1:10:1} + 1) % 10 ))"
M1="{\"Name\":\"Željko\",\"Surname\":\"Đurđević\",\"Oib\":\"$OIB1\",\"BirthDate\":\"2015-09-02\",\"Sex\":\"m\",\"Address\":\"Tajna ulica 77\",\"PostalCode\":\"40000\",\"City\":\"Čakovec\",\"JoinedDate\":\"2024-09-01\",\"Category\":\"active\",\"Note\":\"Alergija na travu.\",\"GroupIDs\":[$G11],\"Contacts\":[{\"Name\":\"Ana Đurđević\",\"Relation\":\"mother\",\"Email\":\"ana$RUN@example.com\",\"Phone\":\"+385911112222\",\"IsPayer\":false},{\"Name\":\"Ivo Đurđević\",\"Relation\":\"father\",\"Phone\":\"+385913334444\",\"IsPayer\":true}]}"
req POST "/clubs/$C/members" "$BLAG" "$M1"; expectCode "the treasurer does not add members (403, 117002)" 403 117002
req POST "/clubs/$C/members" "$TREN" "$M1"; expectCode "nor does a coach (403, 117002)" 403 117002
req POST "/clubs/$C/members" "$NITKO" "$M1"; expectCode "nor somebody from another club (403, 117001)" 403 117001
req POST "/clubs/$C/members" "$TAJ" "{\"Name\":\"Krivi\",\"Oib\":\"$BAD\"}"; expectCode "a wrong OIB check digit is refused (42073)" 406 42073
req POST "/clubs/$C/members" "$TAJ" "$M1"; A=$(j .MemberID); expect "the secretary adds a member: number 1" 201 '.MemberID > 0 and .MemberNo == 1 and .Created == 1'
ENC=$($Q -N -e "SELECT OibEnc FROM ClubMembers WHERE MemberID=$A"); HASH=$($Q -N -e "SELECT OibHash FROM ClubMembers WHERE MemberID=$A")
[[ "$ENC" == v*:* ]] && [[ "$ENC" != *"$OIB1"* ]] && [ ${#HASH} = 64 ] && ok "in the database the OIB is ciphertext (v<key>:...) with a 64-character keyed hash" || { STATUS=""; BODY="$ENC / $HASH"; no "OIB at rest"; }
N=$($Q -N -e "SELECT (SELECT COUNT(*) FROM ClubMembers WHERE CONCAT_WS('|', Name, Surname, IFNULL(OibEnc,''), IFNULL(OibHash,''), Address, Note) LIKE '%$OIB1%') + (SELECT COUNT(*) FROM MemberChanges WHERE CONCAT_WS('|', IFNULL(OldValue,''), IFNULL(NewValue,'')) LIKE '%$OIB1%')")
[ "$N" = 0 ] && ok "the OIB is nowhere readable in the member tables" || { STATUS=""; BODY="$N"; no "a readable OIB in the database"; }
grep -q "$OIB1" "$LOG" && { STATUS=""; BODY="found"; no "the OIB is in the API's log"; } || ok "and not in the API's log"
req POST "/clubs/$C/members" "$TAJ" "{\"Name\":\"Dvojnik\",\"Surname\":\"Isti\",\"Oib\":\"$OIB1\"}"; expectCode "a second member with the same OIB is refused by the hash (117503)" 406 117503
req POST "/clubs/$C2/members" "$NITKO" "{\"Name\":\"Željko\",\"Surname\":\"Đurđević\",\"Oib\":\"$OIB1\"}"; expect "the same OIB in ANOTHER club is that club's business" 201 '.MemberNo == 1'
H2=$($Q -N -e "SELECT OibHash FROM ClubMembers WHERE ClubID=$C2 LIMIT 1"); [ -n "$H2" ] && [ "$H2" != "$HASH" ] && ok "and hashes differently there (two clubs' hashes cannot be joined)" || { STATUS=""; BODY="$H2"; no "hash scope"; }
# two inserts at the same moment, then ten
for i in 1 2; do curl -s -X POST "$API/clubs/$C/members" -H 'Content-Type: application/json' -H "Authorization: Bearer $TAJ" --data "{\"Name\":\"Usporedni $i\",\"Surname\":\"Član\",\"GroupIDs\":[$G9]}" > "$TMP/par$i.json" & done; wait
P1=$(jq -r .MemberNo "$TMP/par1.json"); P2=$(jq -r .MemberNo "$TMP/par2.json")
[ "$(printf '%s\n%s\n' "$P1" "$P2" | sort -n | tr '\n' ' ')" = "2 3 " ] && ok "two parallel inserts get the numbers 2 and 3" || { STATUS=""; BODY="$P1 $P2"; no "two parallel inserts"; }
for i in $(seq 1 10); do curl -s -X POST "$API/clubs/$C/members" -H 'Content-Type: application/json' -H "Authorization: Bearer $TAJ" --data "{\"Name\":\"Deset $i\",\"Surname\":\"Bez podataka\"}" > "$TMP/ten$i.json" & done; wait
TEN=$(cat "$TMP"/ten*.json | jq -r .MemberNo | sort -n | tr '\n' ' ')
[ "$TEN" = "4 5 6 7 8 9 10 11 12 13 " ] && ok "ten parallel inserts get ten different numbers, 4 to 13" || { STATUS=""; BODY="$TEN"; no "ten parallel inserts"; }
req POST "/clubs/$C/members" "$TAJ" '{"Name":"Stari","Surname":"Broj","MemberNo":5}'; expectCode "a member number that is taken is refused (117504)" 406 117504
req POST "/clubs/$C/members" "$TAJ" "{\"Name\":\"Ćiril\",\"Surname\":\"Šimić\",\"MemberNo\":100,\"BirthDate\":\"2013-05-05\",\"JoinedDate\":\"2026-01-10\",\"GroupIDs\":[$G13],\"Contacts\":[{\"Name\":\"Mara Šimić\",\"Relation\":\"mother\",\"Phone\":\"+385915556666\",\"IsPayer\":true}]}"; B=$(j .MemberID); expect "the club's own old number (100) is taken as given" 201 '.MemberNo == 100'
req POST "/clubs/$C/members" "$TAJ" "{\"Name\":\"Božo\",\"Surname\":\"Žagar\",\"Oib\":\"$OIB2\",\"BirthDate\":\"1988-02-03\",\"JoinedDate\":\"2020-03-01\",\"Category\":\"supporting\",\"Address\":\"Odrasla 1\",\"City\":\"Čakovec\"}"; D=$(j .MemberID); expect "and the counter goes on from it: 101 (an adult, supporting member)" 201 '.MemberNo == 101'
req POST "/clubs/$C/members" "$TAJ" "{\"Name\":\"X\",\"GroupIDs\":[$((G13+100000))]}"; expectCode "a group that is not the club's is refused (117505)" 406 117505
req POST "/clubs/$C/members" "$TAJ" '{"Name":"X","BirthDate":"2099-01-01"}'; expectCode "a birth date in the future is refused (117502)" 406 117502

echo "== 3. who sees what (the JSON itself)"
req GET "/members/$A" "$TAJ"; expect "the secretary's member page: the OIB, the address, the note, both contacts, the group" 200 ".member.Oib == \"$OIB1\" and .member.Address == \"Tajna ulica 77\" and .member.Note == \"Alergija na travu.\" and (.contacts | length) == 2 and (.groups | length) == 1 and .groups[0].ToDate == null and .my.CanEdit == 1 and (.member | has(\"OibEnc\") | not)"
req GET "/members/$A" "$PRES"; expect "the president gets the OIB too" 200 ".member.Oib == \"$OIB1\""
req GET "/members/$A" "$TREN"; K=$(keys .member)
[ "$STATUS" = 200 ] && [ "$K" = "BirthDate,ClubID,IsMinor,MemberID,MemberNo,Name,Surname" ] && ok "a coach's member page carries exactly: number, name, birth date" || no "coach member keys ($K)"
echo "$BODY" | grep -qE "$OIB1|Tajna ulica|Alergija|OibEnc|\"Oib\"|\"Address\"|\"Note\"|\"changes\":\[\{" && no "the coach's JSON carries an OIB, an address, a note or the log" || ok "the coach's JSON has no OIB, no address, no note and no log"
expect "the coach gets the contacts (to reach a parent) and the current group" 200 '(.contacts | length) == 2 and (.groups | length) == 1 and (.changes | length) == 0 and .my.CanEdit == 0'
req GET "/members/$B" "$TREN"; expectCode "a member of another coach's group is not found for this coach (403, 117501)" 403 117501
req GET "/members/$D" "$TREN"; expectCode "nor a member in no group (403, 117501)" 403 117501
req GET "/members/$A" "$BLAG"; K=$(keys .member)
[ "$STATUS" = 200 ] && [ "$K" = "Category,ClubID,LeftDate,MemberID,MemberNo,Name,Surname" ] && ok "the treasurer's member page: number, name, category" || no "treasurer member keys ($K)"
expect "the treasurer gets the PAYER contact only" 200 '(.contacts | length) == 1 and .contacts[0].Name == "Ivo Đurđević" and .contacts[0].IsPayer == 1'
echo "$BODY" | grep -qE "$OIB1|Tajna ulica|Alergija|2015-09-02" && no "the treasurer's JSON carries an OIB, an address, a note or a birth date" || ok "the treasurer's JSON has no OIB, no address, no note, no birth date"
req GET "/members/$A" "$NITKO"; expectCode "another club's person: 403 (117501)" 403 117501
req GET "/members/$A" "$CLAN"; expectCode "an account with no role: 403 (117501)" 403 117501
req GET "/clubs/$C/members?GroupID=$G11" "$TREN"; K=$(keys '.members[0]')
[ "$STATUS" = 200 ] && [ "$K" = "BirthDate,FeeState,GroupIDs,Groups,IsMinor,MemberID,MemberNo,Name,Surname" ] && ok "a coach's ROSTER row: number, name, birth date, groups, and (task 12) the fees icon, never an amount" || no "roster keys ($K)"
echo "$BODY" | grep -qE "$OIB1|Tajna ulica|Oib|Address|City|Note|missing\":\{" && no "the roster carries an OIB or an address" || ok "the roster's JSON has no OIB and no address (and no 'missing' counts)"
expect "the roster holds the group's one member" 200 '(.members | length) == 1 and .members[0].Name == "Željko" and .missing == null'
req GET "/clubs/$C/members" "$TREN"; expect "without a filter a coach still gets only their groups' members" 200 '(.members | length) == 1'
req GET "/clubs/$C/members?Status=all" "$TREN2"; expect "the second coach: U13's member and (as assistant) U11's" 200 '(.members | length) == 2'
req GET "/clubs/$C/members?GroupID=$G13" "$TREN"; expectCode "another coach's roster is refused (117505)" 406 117505
req GET "/clubs/$C/members" "$BLAG"; K=$(keys '.members[0]')
[ "$STATUS" = 200 ] && [ "$K" = "BalanceCents,Category,FeeState,GroupIDs,Groups,LeftDate,MemberID,MemberNo,Name,Surname" ] && ok "the treasurer's list: names, groups, category, and (task 12) the fee state and the balance" || no "treasurer list keys ($K)"
expect "the treasurer sees every member, and no 'missing' counts" 200 '(.members | length) == 15 and .missing == null'
req GET "/clubs/$C/members" "$NITKO"; expectCode "another club's person gets no list (403)" 403 117001

echo "== 4. the list: search, filters, what is missing (and it blocks nothing)"
req GET "/clubs/$C/members" "$TAJ"; expect "the secretary's list: 15 members; 13 without an OIB, 12 without a birth date, a joining date, an address and a contact, 11 without a group" 200 '(.members | length) == 15 and .missing.Members == 15 and .missing.NoOib == 13 and .missing.NoBirthDate == 12 and .missing.NoJoined == 12 and .missing.NoAddress == 13 and .missing.NoGroup == 11 and .missing.NoContact == 13 and (.members[0] | has("HasOib")) and (.members[0] | has("Oib") | not)'
req GET "/clubs/$C/members?Missing=oib" "$TAJ"; expect "the filter 'no OIB'" 200 '(.members | length) == 13 and ([.members[] | select(.HasOib == 1)] | length) == 0'
req GET "/clubs/$C/members?Missing=group" "$TAJ"; expect "the filter 'no group'" 200 '(.members | length) == 11'
req GET "/clubs/$C/members?GroupID=$G9" "$TAJ"; expect "the filter by group" 200 '(.members | length) == 2'
req GET "/clubs/$C/members?Category=supporting" "$TAJ"; expect "the filter by category" 200 '(.members | length) == 1 and .members[0].Surname == "Žagar"'
req GET "/clubs/$C/members?Search=%C4%91ur%C4%91" "$TAJ"; expect "search by a part of the surname (đurđ)" 200 '(.members | length) == 1 and .members[0].Name == "Željko"'
req GET "/clubs/$C/members?Search=100" "$TAJ"; expect "search by the member number" 200 '(.members | length) == 1 and .members[0].MemberNo == 100'
req GET "/clubs/$C/members?Search=$OIB2" "$TAJ"; expect "the secretary finds a member by the OIB (through its hash)" 200 '(.members | length) == 1 and .members[0].Surname == "Žagar"'
req GET "/clubs/$C/members?Search=$OIB2" "$BLAG"; expect "the treasurer's search by an OIB finds nobody" 200 '(.members | length) == 0'
req GET "/clubs/$C/members?Missing=oib" "$BLAG"; expect "and the treasurer's 'missing' filter is ignored" 200 '(.members | length) == 15'

echo "== 5. move between groups (history kept), edit (every statutory field logged), left and back"
req PUT "/members/$A/groups" "$TREN" "{\"GroupIDs\":[$G13]}"; expectCode "a coach does not move members (403, 117002)" 403 117002
req PUT "/members/$A/groups" "$TAJ" "{\"GroupIDs\":[$G9]}"; expect "the secretary moves the member from U11 to U9" 200 ".GroupIDs == \"$G9\""
req PUT "/members/$A/groups" "$TAJ" "{\"GroupIDs\":[$G9,$G13]}"; expect "and adds U13 (two groups at once)" 200 "(.GroupIDs | split(\",\") | map(tonumber) | sort) == ([$G9,$G13] | sort)"
req PUT "/members/$A/groups" "$TAJ" "{\"GroupIDs\":[$G13]}"; expect "then only U13" 200 ".GroupIDs == \"$G13\""
req GET "/members/$A" "$TAJ"; expect "the history is kept: U11 and U9 ended, U13 is open" 200 "(.groups | length) == 3 and ([.groups[] | select(.ToDate == null) | .GroupID] == [$G13]) and ([.groups[] | select(.ToDate != null) | .Name] | sort) == [\"U11\",\"U9\"] and ([.groups[] | select(.ToDate != null) | .ToDate] | all(. == \"$TODAY\"))"
req GET "/members/$A" "$TREN"; expectCode "the old group's coach no longer reaches the member (403)" 403 117501
req GET "/members/$A" "$TREN2"; expect "the new group's coach does" 200 '.member.Name == "Željko"'
req PUT "/members/$A/groups" "$TAJ" "{\"GroupIDs\":[$((G13+100000))]}"; expectCode "a group that is not the club's is refused (117505)" 406 117505
req PUT "/members/$A" "$TAJ" "{\"Name\":\"Željko\",\"Surname\":\"Đurđević-Šarić\",\"BirthDate\":\"2015-09-03\",\"Sex\":\"m\",\"Address\":\"Tajna ulica 78\",\"PostalCode\":\"40000\",\"City\":\"Čakovec\",\"JoinedDate\":\"2024-09-01\",\"Category\":\"honorary\",\"Note\":\"\"}"; expect "the secretary edits the record (the OIB and the contacts are not sent: kept)" 200 ".MemberID == $A and .Created == 0 and .MemberNo == 1"
req GET "/members/$A" "$TAJ"; expect "three statutory fields changed -> three log rows (old, new, who); the address is not statutory; the OIB and contacts are kept" 200 ".member.Oib == \"$OIB1\" and (.contacts | length) == 2 and (.changes | length) == 3 and ([.changes[].Field] | sort) == [\"BirthDate\",\"Category\",\"Surname\"] and ([.changes[] | select(.Field == \"BirthDate\")][0] | .OldValue == \"2015-09-02\" and .NewValue == \"2015-09-03\" and (.ByName | test(\"Tanja\")))"
OIB3=$(oib)
req PUT "/members/$A" "$PRES" "{\"Name\":\"Željko\",\"Surname\":\"Đurđević-Šarić\",\"Oib\":\"$OIB3\",\"BirthDate\":\"2015-09-03\",\"Sex\":\"m\",\"Address\":\"Tajna ulica 78\",\"PostalCode\":\"40000\",\"City\":\"Čakovec\",\"JoinedDate\":\"2024-09-01\",\"Category\":\"honorary\"}"; expect "the president corrects the OIB" 200 ".MemberID == $A"
req GET "/members/$A" "$TAJ"; expect "the OIB's change is logged, old and new readable to the secretary" 200 ".member.Oib == \"$OIB3\" and ([.changes[] | select(.Field == \"Oib\")][0] | .OldValue == \"$OIB1\" and .NewValue == \"$OIB3\" and (.ByName | test(\"Petra\")))"
N=$($Q -N -e "SELECT COUNT(*) FROM MemberChanges WHERE MemberID=$A AND Field='Oib' AND OldValue LIKE 'v%:%' AND NewValue LIKE 'v%:%' AND OldValue NOT LIKE '%$OIB1%'")
[ "$N" = 1 ] && ok "in the database the log's OIB values are ciphertext" || { STATUS=""; BODY="$N"; no "the log's OIB at rest"; }
req PUT "/members/$D" "$TAJ" "{\"Name\":\"Božo\",\"Surname\":\"Žagar\",\"Oib\":\"$OIB3\",\"Category\":\"supporting\"}"; expectCode "an edit to an OIB another member has is refused (117503)" 406 117503
req PUT "/members/$A" "$BLAG" '{"Name":"Hak"}'; expectCode "the treasurer does not edit (403, 117002)" 403 117002
req PUT "/members/$A/left" "$TAJ" '{"LeftDate":"2099-01-01"}'; expectCode "an end date in the future is refused (117502)" 406 117502
req PUT "/members/$B/left" "$TAJ" "{\"LeftDate\":\"$TODAY\",\"Reason\":\"Prelazak u drugi klub.\"}"; expect "a member is marked as left" 200 ".LeftDate == \"$TODAY\""
req GET "/members/$B" "$TAJ"; expect "the row stays: the end date, the reason, the group ended, the change logged" 200 ".member.LeftDate == \"$TODAY\" and .member.LeftReason == \"Prelazak u drugi klub.\" and .member.MemberNo == 100 and ([.groups[] | select(.ToDate == null)] | length) == 0 and ([.changes[] | select(.Field == \"LeftDate\")] | length) == 1"
req GET "/clubs/$C/members" "$TAJ"; expect "the list of current members no longer has them" 200 '(.members | length) == 14 and ([.members[] | select(.MemberNo == 100)] | length) == 0'
req GET "/clubs/$C/members?Status=left" "$TAJ"; expect "the former members' list does" 200 '(.members | length) == 1 and .members[0].MemberNo == 100'
req GET "/clubs/$C/members?Status=all" "$TREN2"; expect "a coach never gets a former member" 200 '([.members[] | select(.MemberNo == 100)] | length) == 0'
req PUT "/members/$B/groups" "$TAJ" "{\"GroupIDs\":[$G13]}"; expectCode "a former member is not put in a group (117511)" 406 117511
req POST "/clubs/$C/members" "$TAJ" '{"Name":"Novi","Surname":"Nakon odlaska"}'; expect "the number of a member who left is never reused: the next is 102" 201 '.MemberNo == 102'
E1=$(j .MemberID)

echo "== 6. the statutory members list: for a day, with or without former members, PDF and Excel, audited"
# Željko joined 2024-09-01; Božo 2020-03-01; Ćiril 2026-01-10 and left today; the rest have no joining date
get "/clubs/$C/members/export?Format=xlsx&Date=2025-06-30" "$TAJ" "$OUTDIR/popis-2025-06-30.xlsx"; X=$(xlsxText "$OUTDIR/popis-2025-06-30.xlsx")
[ "$STATUS" = 200 ] && echo "$X" | grep -q "Đurđević-Šarić Željko" && echo "$X" | grep -q "Žagar Božo" && ! echo "$X" | grep -q "Šimić" && ok "the list for 30.06.2025. has who had joined by then and LEAVES OUT the member who joined in 2026" || no "the list for a past day"
echo "$X" | grep -q "Stanje na dan 30.06.2025." && echo "$X" | grep -q "$COIB" && echo "$X" | grep -q "Nogometni klub E8 $RUN Čakovec" && echo "$X" | grep -q "$OIB3" && echo "$X" | grep -q "03.09.2015." && echo "$X" | grep -q "počasni" && ok "its header: the club's name, OIB and the day; a row: the OIB, the dates, the category" || no "the Excel's header and row"
echo "$X" | grep -qE "Tajna ulica|Ana Đurđević|385911" && no "the list carries an address or a contact" || ok "exactly the čl. 12 fields: no address, no contact"
grep -qi "spreadsheetml" "$TMP/h.txt" && grep -qi "attachment; filename=\"Popis-clanova-E8-$RUN-2025-06-30.xlsx\"" "$TMP/h.txt" && ok "served as an Excel attachment with a plain file name" || { BODY=$(cat "$TMP/h.txt"); no "the Excel's headers"; }
get "/clubs/$C/members/export?Format=xlsx&Date=2024-01-01" "$TAJ" "$TMP/a.xlsx"; X=$(xlsxText "$TMP/a.xlsx")
echo "$X" | grep -q "Žagar Božo" && ! echo "$X" | grep -q "Željko" && ok "the list for 01.01.2024. leaves out the member who joined in September 2024 too" || no "the list for 01.01.2024."
get "/clubs/$C/members/export?Format=xlsx" "$TAJ" "$TMP/b.xlsx"; X=$(xlsxText "$TMP/b.xlsx")
! echo "$X" | grep -q "Šimić" && echo "$X" | grep -q "Stanje na dan $(date +%d.%m.%Y)." && ok "today's list, without former members: who left is not on it" || no "today's list"
get "/clubs/$C/members/export?Format=xlsx&Former=1" "$TAJ" "$OUTDIR/popis-s-bivsima.xlsx"; X=$(xlsxText "$OUTDIR/popis-s-bivsima.xlsx")
echo "$X" | grep -q "Šimić Ćiril" && echo "$X" | grep -q "s bivšim članovima" && echo "$X" | grep -q "$(date +%d.%m.%Y)." && ok "with former members: who left is on it, with the end date" || no "the list with former members"
get "/clubs/$C/members/export?Format=pdf&Former=1" "$PRES" "$OUTDIR/popis.pdf"; PT=$(pdfText "$OUTDIR/popis.pdf")
[ "$STATUS" = 200 ] && [ "$(head -c 5 "$OUTDIR/popis.pdf")" = "%PDF-" ] && grep -qi "application/pdf" "$TMP/h.txt" && ok "the PDF (the president)" || no "the PDF"
MISS=""; for cp in 010d 0107 0111 0161 017e 010c 0160 017d 0110; do echo "$PT" | grep -qi "<$cp>" || MISS="$MISS $cp"; done
[ -z "$MISS" ] && ok "the PDF's embedded font carries č ć đ š ž (and Č Š Ž Đ): its text maps to those letters" || { STATUS=""; BODY="missing:$MISS"; no "Croatian letters in the PDF"; }
grep -a -q "NotoSans" "$OUTDIR/popis.pdf" && ok "drawn with the embedded Noto Sans" || no "the PDF's font"
get "/clubs/$C/members/export?Format=pdf&Date=2099-01-01" "$TAJ" "$TMP/x.pdf"; expectCode "a day in the future is refused (117515)" 406 117515
get "/clubs/$C/members/export?Format=csv" "$TAJ" "$TMP/x.pdf"; expectCode "an unknown format is refused (42085)" 406 42085
get "/clubs/$C/members/export?Format=pdf" "$BLAG" "$TMP/x.pdf"; expectCode "the treasurer does not export the list (403, 117002)" 403 117002
get "/clubs/$C/members/export?Format=pdf" "$TREN" "$TMP/x.pdf"; expectCode "nor a coach (403, 117002)" 403 117002
get "/clubs/$C/members/export?Format=pdf" "$NITKO" "$TMP/x.pdf"; expectCode "nor another club's person (403, 117001)" 403 117001
req GET "/admin/actions?targetType=club&targetID=$C&limit=50" "$ADM"
expect "every export is in the audit: who, which day, which format; the refusals too; no name and no OIB in a row" 200 "([.rows[] | select(.Action == \"members.list-export\" and .Result == 1)] | length) == 5 and ([.rows[] | select(.Action == \"members.list-export\" and .Result == 0)] | length) == 4 and ([.rows[] | select(.Action == \"members.list-export\" and .Result == 1) | .Summary] | any(test(\"state on 2025-06-30\") and test(\"as xlsx\"))) and ([.rows[] | select(.Action == \"members.list-export\") | .Summary] | any(test(\"$OIB3|Željko|Đurđević\")) | not)"
# task 84: the list the law asks for is in the free core, so it exports for a club that pays nothing.
$Q -e "UPDATE AppConfig SET ConfigValue='0' WHERE ConfigKey='beta_all_free'; UPDATE AppConfig SET ConfigValue='2026-01-01' WHERE ConfigKey='subscription_starts_on'; INSERT INTO ClubSubscriptions (ClubID, FreeUntil) VALUES ($C, NULL) ON DUPLICATE KEY UPDATE FreeUntil=NULL;"
EFF=$($Q -N -e "CALL ClubEffectivePlanGet($C, @p, @t); SELECT CONCAT(@p, '/', @t)")
get "/clubs/$C/members/export?Format=pdf" "$TAJ" "$TMP/x.pdf"; R1S=$STATUS; R1B=$BODY
$Q -e "UPDATE AppConfig SET ConfigValue='1' WHERE ConfigKey='beta_all_free'; UPDATE AppConfig SET ConfigValue='2027-09-01' WHERE ConfigKey='subscription_starts_on'"
STATUS=$R1S; BODY="$EFF"; [ "$R1S" = 200 ] && [ "$EFF" = "1/0" ] && ok "with the free beta off and nothing paid the members list still exports (the law's list; task 84)" || no "the members list of a club that pays nothing"

echo "== 7. 'Nova sezona': the preview, then the copy by group key with members moved up by age"
req PUT "/members/$A/groups" "$TAJ" "{\"GroupIDs\":[$G11]}"                       # Željko (2015) back in U11
req PUT "/members/$D/groups" "$TAJ" "{\"GroupIDs\":[$GV]}"                        # the adult in the group with no limits
NS='{"Name":"2027/28","StartDate":"2027-08-01","EndDate":"2028-07-31","MoveByAge":1}'
req POST "/clubs/$C/seasons/new/preview" "$BLAG" "$NS"; expectCode "the treasurer gets no preview (403, 117002)" 403 117002
req POST "/clubs/$C/seasons/new/preview" "$TAJ" '{"Name":"2025/26","StartDate":"2025-08-01","EndDate":"2026-07-31"}'; expectCode "a new season must start after the current one (117506)" 406 117506
req POST "/clubs/$C/seasons/new/preview" "$TAJ" "$NS"
expect "the preview: four groups with the age limits a year on; Željko (2015) goes U11 -> U13; members with no birth date stay, with the reason; the adult stays" 200 ".season.Applied == 0 and .season.SeasonID == 0 and .season.YearsShift == 1 and .season.FromName == \"2026/27\" and (.groups | length) == 4 and ([.groups[] | select(.Name == \"U11\")][0] | .BornFrom == \"2016-01-01\" and .BornTo == \"2017-12-31\" and .NewGroupID == null) and ([.moves[] | select(.MemberID == $A)][0] | .FromGroup == \"U11\" and .ToGroup == \"U13\" and .Kind == \"up\") and ([.moves[] | select(.FromGroup == \"U9\") | .Reason] == [\"noBirthDate\",\"noBirthDate\"]) and ([.moves[] | select(.MemberID == $D)][0] | .Kind == \"stay\" and .Reason == \"\") and (.moves | length) == 4"
N=$($Q -N -e "SELECT CONCAT((SELECT COUNT(*) FROM Seasons WHERE ClubID=$C), '/', (SELECT COUNT(*) FROM ClubGroups WHERE ClubID=$C), '/', (SELECT COUNT(*) FROM MemberGroups mg JOIN ClubMembers m USING (MemberID) WHERE m.ClubID=$C AND mg.ToDate IS NULL))")
[ "$N" = "1/4/4" ] && ok "the preview wrote nothing (1 season, 4 groups, 4 open stays)" || { STATUS=""; BODY="$N"; no "the preview wrote something"; }
req POST "/clubs/$C/seasons/new" "$TAJ" "$NS"; S2=$(j .season.SeasonID)
expect "applied: the new season, the groups copied, the same moves" 201 ".season.Applied == 1 and .season.SeasonID > 0 and ([.groups[] | select(.NewGroupID == null)] | length) == 0 and ([.moves[] | select(.MemberID == $A)][0].ToGroup == \"U13\")"
N11=$(j '[.groups[] | select(.Name == "U11")][0].NewGroupID'); N13=$(j '[.groups[] | select(.Name == "U13")][0].NewGroupID')
req POST "/clubs/$C/seasons/new" "$TAJ" "$NS"; expectCode "a second tap does not fork the season (117507)" 406 117507
req GET "/clubs/$C/groups" "$TAJ"; expect "the new season is the current one: four groups with the SAME keys, new limits, the place and the coaches carried over" 200 ".season.SeasonID == $S2 and .season.IsCurrent == 1 and (.groups | length) == 4 and ([.groups[] | select(.Name == \"U11\")][0] | .GroupKey == $G11 and .GroupID == $N11 and .BornFrom == \"2016-01-01\" and .PlaceName == \"Pomoćni teren\") and ([.coaches[] | select(.GroupID == $N11) | .Kind] == [\"main\",\"assistant\"]) and ([.groups[] | select(.Name == \"U13\")][0].MemberCount == 1)"
req GET "/clubs/$C/groups?SeasonID=$S1" "$TAJ"; expect "the old season is still there, with its groups (and nobody in them now)" 200 ".season.IsCurrent == 0 and (.groups | length) == 4 and ([.groups[].MemberCount] | add) == 0"
req GET "/members/$A" "$TAJ"; expect "the member's history: U11 of 2026/27 ended today, U13 of 2027/28 is open" 200 "([.groups[] | select(.ToDate == null)][0] | .GroupID == $N13 and .SeasonName == \"2027/28\") and ([.groups[] | select(.SeasonName == \"2026/27\" and .ToDate == null)] | length) == 0"
req GET /clubs "$TREN"; expect "the coach's groups follow the season (GET /clubs: the new U11)" 200 "([.roles[] | select(.ClubID == $C)][0].GroupIDs == \"$N11\")"
req GET "/clubs/$C/members?GroupID=$N13" "$TREN2"; expect "and the new U13's roster has the member who moved up" 200 '(.members | length) == 1 and .members[0].Name == "Željko"'
req GET "/clubs/$C" "$TAJ"; expect "GET /clubs/:id lists every season's groups and marks the current season's" 200 "(.groups | length) == 8 and ([.groups[] | select(.IsCurrent == 1)] | length) == 4 and (.seasons | length) == 2"

echo "== 8. the members' side: MemberAccessCheck, and the list by the club's switch"
# No claim exists before task 10: tie two records to persons by SQL -- the adult member to the account 'clan', a child of 'mama' to a minor member.
$Q -e "UPDATE ClubMembers SET PersonID = (SELECT PersonID FROM Persons WHERE UserID = $(uidOf clan)) WHERE MemberID = $D"
req POST /persons/children "$MAMA" '{"Name":"Željko","Surname":"Đurđević","BirthDate":"2015-09-03","Sex":"m","Relation":"mother"}'; KID=$(j .PersonID)
$Q -e "UPDATE ClubMembers SET PersonID = $KID WHERE MemberID = $A"
req GET /members/mine "$CLAN"; expect "a club in setup shows nothing to members and parents" 200 '(.members | length) == 0'
req GET "/members/mine/$D" "$CLAN"; expectCode "not even the own record (403, 117501)" 403 117501
$Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$C"
req GET /members/mine "$CLAN"; expect "active: my membership (own, of full age: may ask for the list)" 200 ".members[0].MemberID == $D and .members[0].Level == \"own\" and .members[0].CanSeeList == 1 and .members[0].MemberNo == 101 and .members[0].Groups == \"Veterani\""
req GET "/members/mine/$D" "$CLAN"; K=$(keys .member)
[ "$STATUS" = 200 ] && [ "$K" = "Address,BirthDate,Category,City,ClubID,ClubName,HasLeft,HasOib,IsMinor,JoinedDate,LeftDate,Level,MemberID,MemberNo,Name,PersonID,PostalCode,Surname" ] && ok "my own record, as the club keeps it -- HasOib, never the OIB" || no "own record keys ($K)"
echo "$BODY" | grep -q "$OIB2" && no "the member's own record carries the OIB" || ok "the OIB is not sent even to the member"
req GET /members/mine "$MAMA"; expect "a guardian sees the child's membership (level full; not theirs to ask for the list)" 200 ".members[0].MemberID == $A and .members[0].Level == \"full\" and .members[0].CanSeeList == 0"
req GET "/members/mine/$A" "$MAMA"; expect "and the child's record" 200 '.member.BirthDate == "2015-09-03" and .member.HasOib == 1 and (.groups | length) == 1 and .groups[0].Name == "U13"'
req GET "/members/mine/$A" "$CLAN"; expectCode "somebody else's record is not found (403, 117501)" 403 117501
req GET "/members/mine/$B" "$MAMA"; expectCode "a record nobody claimed is nobody's (403, 117501)" 403 117501
$Q -e "UPDATE Guardians SET Level='helper', Relation='grandmother' WHERE ChildPersonID=$KID"
req GET "/members/mine/$A" "$MAMA"; K=$(keys .member)
[ "$STATUS" = 200 ] && [ "$K" = "ClubID,ClubName,HasLeft,IsPayer,Level,MemberID,Name,Surname" ] && ok "a helper (pratnja) gets the name, the club and the groups only (and, since task 10, whether a guardian named them the payer)" || no "helper keys ($K)"
$Q -e "UPDATE Guardians SET Level='full', Relation='mother' WHERE ChildPersonID=$KID"
req GET "/clubs/$C/members/for-members" "$CLAN"; expect "the club's switch is off by default: no list ('dostupan je na uvid kod tajnika')" 200 '.Open == 0 and (.members | length) == 0'
req PUT "/clubs/$C" "$PRES" '{"MembersSeeList":1}'; expect "the president switches 'members see the list' on" 200 ".ClubID == $C"
req GET "/clubs/$C/members/for-members" "$CLAN"; K=$(keys '.members[0]')
expect "on: the members OF FULL AGE, by name and category" 200 '.Open == 1 and (.members | length) == 1 and .members[0].Surname == "Žagar" and .members[0].Category == "supporting"'
[ "$K" = "Category,Name,Surname" ] && ok "a row is a name and a category, nothing else" || no "for-members keys ($K)"
echo "$BODY" | grep -qE "Željko|Đurđević|$OIB2|Odrasla" && no "the members' list carries a minor, an OIB or an address" || ok "no minor, no OIB, no address in it"
req GET "/clubs/$C/members/for-members" "$MAMA"; expectCode "a guardian of a minor member does not get the list (403, 117501)" 403 117501
req GET "/clubs/$C/members/for-members" "$TAJ"; expectCode "a club role is not a membership (403, 117501)" 403 117501
$Q -e "UPDATE ClubMembers SET BirthDate = CURDATE() - INTERVAL 17 YEAR WHERE MemberID = $D"
req GET "/clubs/$C/members/for-members" "$CLAN"; expectCode "a member under 18 does not get it (403, 117513)" 403 117513
$Q -e "UPDATE ClubMembers SET BirthDate = '1988-02-03' WHERE MemberID = $D"

echo "== 9. the onboarding checklist's lines, the status guard, the person rule"
req GET "/clubs/$C/checklist" "$PRES"; expect "structure and members are green from the real data" 200 '([.lines[] | select(.Key == "structure" or .Key == "members") | .State] == ["done","done"])'
$Q -e "UPDATE Clubs SET Status='paused' WHERE ClubID=$C"
req POST "/clubs/$C/members" "$TAJ" '{"Name":"Pauza"}'; expectCode "a paused club is read-only (117004)" 406 117004
req PUT "/members/$A/groups" "$TAJ" "{\"GroupIDs\":[$N11]}"; expectCode "moves too (117004)" 406 117004
req GET "/clubs/$C/members" "$TAJ"; expect "reads still work" 200 '(.members | length) == 15'
$Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$C"
# the child's last guardian goes: the person stays (a club's record points at it), nobody is tied to it
GID=$($Q -N -e "SELECT GuardianID FROM Guardians WHERE ChildPersonID=$KID AND EndedAt IS NULL")
req DELETE "/persons/guardians/$GID" "$MAMA"
N=$($Q -N -e "SELECT CONCAT((SELECT COUNT(*) FROM Persons WHERE PersonID=$KID), '/', (SELECT COUNT(*) FROM Guardians WHERE ChildPersonID=$KID AND EndedAt IS NULL), '/', (SELECT IFNULL(PersonID,0) FROM ClubMembers WHERE MemberID=$A))")
[ "$N" = "1/0/$KID" ] && ok "the last guardian left: the person is kept for the club's record, with nobody tied to it ('not claimed')" || { BODY="$STATUS $BODY -> $N"; no "the orphan rule with a member record"; }
req GET /members/mine "$MAMA"; expect "and the former guardian sees nothing of it" 200 '(.members | length) == 0'

echo "== 10. no proc errors"
N=$($Q -N -e "SELECT COUNT(*) FROM Log4Procedures"); [ "$N" = "0" ] && ok "Log4Procedures is empty" || { STATUS=""; BODY=$($Q -N -e "SELECT Log FROM Log4Procedures LIMIT 5"); no "proc errors ($N)"; }

echo
echo "== $PASSES passed, $FAILS failed   (files: $OUTDIR)"
[ "$FAILS" = 0 ]
