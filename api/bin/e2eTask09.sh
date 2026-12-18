#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 09 (docs/PLAN.md §4.1 step 3, §5.4, §5.12; tasks/09-*): THE IMPORT OF MEMBERS FROM
# EXCEL AND CSV, through the API. The secretary uploads the sample file (docs/samples/clanovi-primjer.xlsx), the
# columns are guessed from its Croatian headers, the DRY RUN shows the expected counts (19 new, 2 duplicates, 3 wrong,
# 2 with a warning) and writes nothing; the missing group is made and the dry run says so; APPLY puts the rows in (in
# one transaction, the OIBs encrypted, NOTHING SENT); the same file again -- as Excel and as a Windows-1250 CSV --
# changes nothing; a file with one changed address shows one changed row; a statutory change goes through
# MemberChanges; member numbers from a file move the counter past the highest; the log lists the batches and its
# refused rows download with a "=" cell escaped; the kept files are pruned by the daily step.
#
#   bash bin/e2eTask09.sh        # the API running locally on 5190 (bash bin/start.sh, or npm run start:dev)
#
# * The CODE PROFILE ONLY, and only with MAIL_SEND=0 (it reads mailed links from the API's log).
# * It WRITES to the local database: accounts e2e9-<run>-*@example.com (one made our admin by SQL) and two clubs
#   "E9 <run>" with their members. Use a scratch or demo database.
# * The files it downloads are kept in /tmp/nt09-e2e/ (the template and the refused rows of the last run), to look at.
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
SAMPLE="${HOMEDIR}docs/samples/clanovi-primjer.xlsx"; SAMPLECSV="${HOMEDIR}docs/samples/clanovi-primjer.csv"
[ -f "$SAMPLE" ] && [ -f "$SAMPLECSV" ] || { echo "ERROR: no sample file: node bin/makeImportSample.js" >&2; exit 1; }
Q(){ MYSQL_PWD="${PASSWORD}" mysql --default-character-set=utf8mb4 -h "${HOSTNAME}" -u "${USER}" "${DATABASE}" "$@"; }
Q=Q
API=http://localhost:5190/api/v1
RUN=$(date +%s)
FAILS=0; PASSES=0
ok(){ PASSES=$((PASSES+1)); echo "PASS  $1"; }
no(){ FAILS=$((FAILS+1)); echo "FAIL  $1  -- got: ${STATUS} ${BODY:0:400}"; }
req(){ local m=$1 p=$2 t=$3 b=$4; local out
  if [ -n "$b" ]; then out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H 'Content-Type: application/json' ${t:+-H "Authorization: Bearer $t"} ${PROOF:+-H "X-Reauth-Proof: $PROOF"} --data "$b")
  else out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" ${t:+-H "Authorization: Bearer $t"} ${PROOF:+-H "X-Reauth-Proof: $PROOF"}); fi
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
expect(){ if [ "$STATUS" = "$2" ] && { [ -z "$3" ] || [ "$(echo "$BODY" | jq -r "$3" 2>/dev/null)" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
expectCode(){ if [ "$STATUS" = "$2" ] && echo "$BODY" | grep -q "$3"; then ok "$1"; else no "$1 (want $2 $3)"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"dev-$RUN-$3\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"${4:-Test}\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"${5:-hr}\"}"; }
account(){ signup "$(E $1)" "$PW" "$2" "E2E"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1"; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
# the sample file's OIB of its i-th row (bin/makeImportSample.js makes them the same way)
sampleOib(){ node -e 'const t=String(3141592650+Number(process.argv[1])*7919).slice(0,10);let p=10;for(const c of t){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(t+((11-p)%10))' "$1"; }
PW='Proba2026x'
E(){ echo "e2e9-$RUN-$1@example.com"; }
# upload PATH FILE TOKEN [NAME] -> multipart `file`
upload(){ STATUS=$(curl -s -o "$TMP/up.json" -w '%{http_code}' -X POST "$API$1" ${3:+-H "Authorization: Bearer $3"} -F "file=@$2${4:+;filename=$4}"); BODY=$(cat "$TMP/up.json"); }
OUTDIR=/tmp/nt09-e2e; mkdir -p "$OUTDIR"
get(){ STATUS=$(curl -s -o "$3" -D "$TMP/h.txt" -w '%{http_code}' "$API$1" -H "Authorization: Bearer $2"); BODY=$(head -c 300 "$3" | tr -d '\0'); }
# sheet FILE -> the first sheet as JSON rows
sheet(){ node -e 'require("read-excel-file/node").readSheet(process.argv[1]).then((r)=>console.log(JSON.stringify(r)))' "$1"; }
# dry BATCH TOKEN [SKIP-JSON] -> the dry run with the mapping the upload answered (MAPPING)
dry(){ req POST "/imports/$1/dry-run" "$2" "{\"Mapping\":$MAPPING${3:+,\"Skip\":$3}}"; FP=$(j .Fingerprint); }
members(){ $Q -N -e "SELECT COUNT(*) FROM ClubMembers WHERE ClubID=$C"; }

echo "== run $RUN"
$Q -e "DELETE FROM Log4Procedures" 2>/dev/null

echo "== 0. the API, the accounts, the club with a season and the groups U9 / U11 / U13"
req GET /check ""; expect "GET /check" 200
account adm Admin; $Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra; PRES=$TOKEN; account taj Tanja; TAJ=$TOKEN; account blag Blanka; BLAG=$TOKEN; account nitko Nino; NITKO=$TOKEN
[ -n "$ADM" ] && [ -n "$PRES" ] && [ -n "$TAJ" ] && [ -n "$BLAG" ] && [ -n "$NITKO" ] && ok "five verified accounts" || no "accounts"
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E9 $RUN\",\"ShortName\":\"E9 $RUN\",\"City\":\"Zagreb\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"
C=$(j .ClubID); [ -n "$C" ] && [ "$C" != null ] && ok "our admin makes the club (in setup)" || no "club"
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"; expect "the secretary" 201 '.Result == "added"'
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"; expect "the treasurer" 201 '.Result == "added"'
req POST "/clubs/$C/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$C/seasons" "$TAJ" '{"Name":"2026/27","StartDate":"2026-08-01","EndDate":"2027-07-31"}'
for g in U9 U11 U13; do req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"$g\",\"SectionID\":$SEC}"; done
req GET "/clubs/$C/groups" "$TAJ"; expect "a season with three groups" 200 '(.groups | length) == 3'
G9=$(j '[.groups[] | select(.Name == "U9")][0].GroupID'); G11=$(j '[.groups[] | select(.Name == "U11")][0].GroupID')
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Drugi klub E9 $RUN\",\"ShortName\":\"E9b $RUN\",\"PresidentEmail\":\"$(E nitko)\",\"PresidentName\":\"Nino\",\"Oib\":\"$(oib)\"}"; C2=$(j .ClubID)
SENT0=$($Q -N -e "SELECT (SELECT COUNT(*) FROM MailLog) + (SELECT COUNT(*) FROM Notifications) + (SELECT COUNT(*) FROM ReminderQueue) + (SELECT COUNT(*) FROM Invites) + (SELECT COUNT(*) FROM GuardianInvites)")

echo "== 1. the template and the empty log"
get "/clubs/$C/imports/template" "$TAJ" "$OUTDIR/predlozak.xlsx"
[ "$STATUS" = 200 ] && [ "$(sheet "$OUTDIR/predlozak.xlsx" | jq -r '.[0] | (index("Ime") != null and index("OIB") != null and index("Datum rođenja") != null and index("Grupa") != null and index("E-mail roditelja") != null)')" = true ] && [ "$(sheet "$OUTDIR/predlozak.xlsx" | jq -r 'length')" = 2 ] \
  && ok "the template downloads: an Excel with the headers and one example row" || no "template"
grep -qi "filename\*=UTF-8''Predlo%C5%BEak" "$TMP/h.txt" && ok "its name keeps the Croatian letters (Predložak uvoza članova.xlsx)" || { BODY=$(cat "$TMP/h.txt"); no "template name"; }
get "/clubs/$C/imports/template" "$BLAG" "$TMP/x"; expectCode "the treasurer gets no template (403, 117002)" 403 117002
get "/clubs/$C/imports/template" "$NITKO" "$TMP/x"; expectCode "somebody from another club: 403 (117001)" 403 117001
req GET "/clubs/$C/imports" "$TAJ"; expect "the log is empty; the fields and limits are listed" 200 '(.batches | length) == 0 and (.fields | index("SurnameName") != null) and .limits.Rows == 5000'

echo "== 2. upload: the file is parsed and kept, the columns are guessed"
upload "/clubs/$C/imports" "$SAMPLE" "$BLAG"; expectCode "the treasurer cannot upload (403, 117002)" 403 117002
upload "/clubs/$C/imports" "$SAMPLE" "$NITKO"; expectCode "nor somebody from another club (403, 117001)" 403 117001
STATUS=$(curl -s -o "$TMP/up.json" -w '%{http_code}' -X POST "$API/clubs/$C/imports" -H "Authorization: Bearer $TAJ"); BODY=$(cat "$TMP/up.json"); expectCode "no file (42088)" 406 42088
printf '\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1 old excel' > "$TMP/old.xls"; upload "/clubs/$C/imports" "$TMP/old.xls" "$TAJ"; expectCode "an old .xls is refused with what to do (117524)" 406 117524
printf 'Ime;Prezime\n' > "$TMP/head.csv"; upload "/clubs/$C/imports" "$TMP/head.csv" "$TAJ"; expectCode "a header alone is an empty file (117522)" 406 117522
head -c 300000 /dev/urandom > "$TMP/noise.bin"; printf 'PK\x03\x04' | cat - "$TMP/noise.bin" > "$TMP/fake.xlsx"; upload "/clubs/$C/imports" "$TMP/fake.xlsx" "$TAJ"; expectCode "a file that is not Excel is refused (117521)" 406 117521
head -c 5300000 /dev/zero | tr '\0' 'a' > "$TMP/big.csv"; upload "/clubs/$C/imports" "$TMP/big.csv" "$TAJ"
[ "$STATUS" = 413 ] || [ "$STATUS" = 406 ] && ok "a file over 5 MB is refused ($STATUS)" || no "size limit"
upload "/clubs/$C/imports" "$SAMPLE" "$TAJ" "Članovi 2026.xlsx"; B1=$(j .BatchID); MAPPING=$(echo "$BODY" | jq -c .mapping)
expect "the secretary uploads the sample: 24 rows, an Excel, the name kept with its Croatian letters" 201 '.BatchID > 0 and .Rows == 24 and .Format == "xlsx" and .FileName == "Članovi 2026.xlsx" and (.sample | length) == 5'
[ "$MAPPING" = '["","SurnameName","Oib","BirthDate","Sex","Address","Group","JoinedDate","ContactName","ContactEmail","ContactPhone","Note"]' ] \
  && ok "the guess: Prezime i ime, OIB, Datum rođenja, Spol, Adresa, Selekcija, Datum upisa, the parent's name / e-mail / phone, Napomena; R.br. is left out" || { BODY="$MAPPING"; no "guessed mapping"; }
expect "nothing was remembered yet" 201 '(.remembered | add) == 0'
KEY=$($Q -N -e "SELECT FileS3Key FROM ImportBatches WHERE BatchID=$B1")
[[ "$KEY" == imports/$C/*.xlsx ]] && [ -f "${HOMEDIR}uploads/$KEY" ] && cmp -s "${HOMEDIR}uploads/$KEY" "$SAMPLE" && ok "the file is kept as it was (imports/<club>/<uuid>.xlsx on the disk)" || { BODY="$KEY"; no "kept file"; }
[ "$(members)" = 0 ] && ok "an upload writes no member" || no "members after upload"

echo "== 3. the dry run: the expected counts, per row, and nothing written"
dry $B1 "$NITKO"; expectCode "another club's person cannot see the batch (403, 117525)" 403 117525
dry $B1 "$BLAG"; expectCode "nor the club's treasurer (403, 117002)" 403 117002
req POST "/imports/$B1/dry-run" "$TAJ" '{"Mapping":["","PersonID"]}'; expectCode "a field that is not the import's (42089)" 406 42089
req POST "/imports/$B1/dry-run" "$TAJ" '{"Mapping":["","","Oib","BirthDate","","","","","","","",""]}'; expectCode "a mapping with no name column (117527)" 406 117527
req POST "/imports/$B1/dry-run" "$TAJ" '{"Mapping":["Name","Oib"]}'; expectCode "a mapping of another width (117527)" 406 117527
dry $B1 "$TAJ"; FP1=$FP
expect "THE SAMPLE'S COUNTS: 24 rows = 19 new, 2 duplicates, 3 wrong; 2 with a warning" 201 '.counts == {"Rows":24,"New":19,"Changed":0,"Duplicate":2,"Wrong":3,"Skipped":0,"Warnings":2}'
expect "row 18 repeats row 3 (the same OIB), row 19 repeats row 12 (name and date of birth)" 201 '([.rows[] | select(.Status == "duplicate") | [.Row, .Of.kind, .Of.row]] == [[18,"row",3],[19,"row",12]])'
expect "the wrong rows carry the reason: a bad OIB, an impossible date, a group that does not exist" 201 '([.rows[] | select(.Status == "wrong") | [.Row, .Errors[0].key]] == [[20,"oibBad"],[21,"birthBad"],[22,"groupMissing"]])'
expect "the missing group is named, so it can be made from here" 201 '.missingGroups == [{"Name":"U15","Rows":1}] and .unmapped == ["R.br."]'
expect "warnings do not refuse: a birth year alone (row 6), an e-mail that is not one (row 15)" 201 '([.rows[] | select((.Warnings | length) > 0) | [.Row, .Status, .Warnings[0].key]] == [[6,"new","birthYearOnly"],[15,"new","emailBad"]])'
expect "a row shows the member as read: the merged name split, the date from an Excel serial number" 201 '([.rows[] | select(.Row == 5)][0] | .Name == "Tin" and .Surname == "Dujmović" and .BirthDate == "2017-07-04")'
expect "the answer carries no rows to write and no OIB" 201 '([.rows[] | has("write")] | any | not) and (tostring | test("OibEnc|OibHash") | not)'
[ "$(members)" = 0 ] && ok "the dry run writes no member" || no "members after the dry run"
[ "$($Q -N -e "SELECT CONCAT(Status,'|',RowsNew,'|',RowsDuplicate,'|',RowsWrong,'|',RowsWarning,'|',LENGTH(Fingerprint)) FROM ImportBatches WHERE BatchID=$B1")" = "checked|19|2|3|2|64" ] && ok "the batch keeps the counts and the fingerprint" || no "batch after the dry run"
[ "$($Q -N -e "SELECT GROUP_CONCAT(CONCAT(Header,'=',Field) ORDER BY Header SEPARATOR ',') FROM ImportMappings WHERE ClubID=$C AND Header IN ('prezime i ime','selekcija','r br')")" = "prezime i ime=SurnameName,r br=,selekcija=Group" ] \
  && ok "THE MAPPING IS REMEMBERED for the club, by normalised header ('r br' = not imported)" || no "remembered mapping"
dry $B1 "$TAJ" '[2,20]'; expect "rows ticked off are skipped (and the result's fingerprint changes)" 201 ".counts.Skipped == 2 and .counts.New == 18 and .counts.Wrong == 2 and .Fingerprint != \"$FP1\""

echo "== 4. the missing group is made from the dry run"
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U15\",\"SectionID\":$SEC}"; expect "the secretary makes U15" 201 '.GroupID > 0'
dry $B1 "$TAJ"; FP1=$FP
expect "the dry run again: 20 new, 2 wrong, no group missing" 201 '.counts.New == 20 and .counts.Wrong == 2 and (.missingGroups | length) == 0'

echo "== 5. apply: one transaction, the OIBs encrypted, nothing sent"
req POST "/imports/$B1/apply" "$TAJ" '{"Fingerprint":"nope"}'; expectCode "a fingerprint that is not one (42091)" 406 42091
req POST "/imports/$B1/apply" "$TAJ" "{\"Fingerprint\":\"$(printf 'a%.0s' $(seq 64))\"}"; expectCode "a fingerprint of another result is refused (117528)" 406 117528
req POST "/imports/$B1/apply" "$BLAG" "{\"Fingerprint\":\"$FP1\"}"; expectCode "the treasurer cannot apply (403, 117002)" 403 117002
req POST "/imports/$B1/apply" "$NITKO" "{\"Fingerprint\":\"$FP1\"}"; expectCode "nor another club's person (403, 117525)" 403 117525
[ "$(members)" = 0 ] && ok "a refused apply wrote nothing" || no "members after refused applies"
req POST "/imports/$B1/apply" "$TAJ" "{\"Fingerprint\":\"$FP1\"}"; expect "THE SECRETARY APPLIES: 20 new, 0 changed" 201 '.RowsNew == 20 and .RowsChanged == 0 and .RowsDuplicate == 2 and .RowsWrong == 2 and .AppliedAt != null'
[ "$(members)" = 20 ] && ok "the club has 20 members" || no "members after apply"
[ "$($Q -N -e "SELECT CONCAT(MIN(MemberNo),'-',MAX(MemberNo),'/',COUNT(DISTINCT MemberNo)) FROM ClubMembers WHERE ClubID=$C")" = "1-20/20" ] && [ "$($Q -N -e "SELECT LastNo FROM MemberCounters WHERE ClubID=$C")" = 20 ] \
  && ok "member numbers 1-20 from the counter, in the file's order" || no "member numbers"
O1=$(sampleOib 1)
N=$($Q -N -e "SELECT (SELECT COUNT(*) FROM ClubMembers WHERE ClubID=$C AND OibEnc LIKE 'v%:%' AND LENGTH(OibHash)=64) = 14 AND (SELECT COUNT(*) FROM ClubMembers WHERE ClubID=$C AND OibEnc IS NULL AND OibHash IS NULL) = 6 AND (SELECT COUNT(*) FROM ClubMembers WHERE ClubID=$C AND CONCAT_WS('|', Name, Surname, IFNULL(OibEnc,''), IFNULL(OibHash,''), Address, Note) LIKE '%$O1%') = 0 AND (SELECT COUNT(*) FROM ImportBatches WHERE CONCAT_WS('|', IFNULL(CAST(Mapping AS CHAR),''), IFNULL(CAST(Refused AS CHAR),'')) LIKE '%$O1%') = 0")
[ "$N" = 1 ] && ok "14 OIBs are ciphertext with a keyed hash, 6 members have none, and no OIB is readable in the database" || no "OIBs at rest"
req GET "/clubs/$C/members?Search=Juri%C4%87" "$TAJ"; MJ=$(j '.members[0].MemberID')
req GET "/members/$MJ" "$TAJ"; expect "the OIB that Excel kept as a number has its leading zero back; the address cell is split" 200 '(.member.Oib | test("^0[0-9]{10}$")) and .member.Address == "Brezovička 2" and .member.PostalCode == "10020" and .member.City == "Zagreb" and .member.Note == "alergija na pelud"'
expect "his group and his parent's contact (the payer) came along" 200 '(.groups | length) == 1 and .groups[0].Name == "U11" and (.contacts | length) == 1 and .contacts[0].Name == "Nina Jurić" and .contacts[0].Phone == "+385915550110" and .contacts[0].IsPayer == 1'
req GET "/clubs/$C/members?Search=Vidovi%C4%87" "$TAJ"; MV=$(j '.members[0].MemberID')
req GET "/members/$MV" "$TAJ"; expect "a member of full age: born 1975, no group, the contact is his own" 200 '.member.BirthDate == "1975-04-04" and .member.JoinedDate == "2010-03-15" and (.groups | length) == 0 and .contacts[0].Relation == "self"'
req GET "/clubs/$C/groups" "$TAJ"; expect "the groups' counts: U9 6, U11 7, U13 5, U15 1" 200 '([.groups[] | {(.Name): .MemberCount}] | add) == {"U9":6,"U11":7,"U13":5,"U15":1}'
SENT1=$($Q -N -e "SELECT (SELECT COUNT(*) FROM MailLog) + (SELECT COUNT(*) FROM Notifications) + (SELECT COUNT(*) FROM ReminderQueue) + (SELECT COUNT(*) FROM Invites) + (SELECT COUNT(*) FROM GuardianInvites)")
[ "$SENT0" = "$SENT1" ] && ok "NOTHING WAS SENT: no mail, alert, queued reminder or invitation since the start" || { BODY="$SENT0 -> $SENT1"; no "something was sent"; }
[ "$($Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Action='members.import' AND TargetID=$B1 AND Summary LIKE '%20 new%'")" = 1 ] && ok "the import is in the audit (the counts, no name)" || no "audit"
req POST "/imports/$B1/apply" "$TAJ" "{\"Fingerprint\":\"$FP1\"}"; expectCode "a batch is applied once (117526)" 406 117526
dry $B1 "$TAJ"; expectCode "and cannot be checked again (117526)" 406 117526

echo "== 6. the same file again changes nothing -- as Excel and as a Windows-1250 CSV"
CH0=$($Q -N -e "SELECT COUNT(*) FROM MemberChanges WHERE ClubID=$C")
upload "/clubs/$C/imports" "$SAMPLE" "$PRES"; B2=$(j .BatchID); MAPPING=$(echo "$BODY" | jq -c .mapping)
expect "the president uploads it again: every column's mapping is the remembered one" 201 '(.remembered | add) == 12 and .mapping[1] == "SurnameName" and .mapping[0] == ""'
dry $B2 "$PRES"; expect "THE SECOND IMPORT: 0 new, 0 changed, 22 duplicates (20 members, 2 repeated rows), 2 wrong" 201 '.counts.New == 0 and .counts.Changed == 0 and .counts.Duplicate == 22 and .counts.Wrong == 2'
expect "a duplicate names the member it already is" 201 '([.rows[] | select(.Row == 2)][0] | .Status == "duplicate" and .Of.kind == "member" and .Of.memberNo == 1)'
req POST "/imports/$B2/apply" "$PRES" "{\"Fingerprint\":\"$FP\"}"; expectCode "there is nothing to apply (117529)" 406 117529
upload "/clubs/$C/imports" "$SAMPLECSV" "$TAJ"; B3=$(j .BatchID); MAPPING=$(echo "$BODY" | jq -c .mapping)
expect "the CSV twin: Windows-1250 and ; are found, the letters are right" 201 '.Format == "csv" and .Encoding == "windows-1250" and .Rows == 24 and .headers[3] == "Datum rođenja" and (.sample[0][1] == "Anić Marko")'
dry $B3 "$TAJ"; expect "the CSV of the same list: 0 new, 0 changed" 201 '.counts.New == 0 and .counts.Changed == 0 and .counts.Duplicate == 22 and .counts.Wrong == 2'
[ "$(members)" = 20 ] && [ "$($Q -N -e "SELECT COUNT(*) FROM MemberChanges WHERE ClubID=$C")" = "$CH0" ] && ok "still 20 members, and no change logged" || no "second import changed something"

echo "== 7. a file with one changed address: one changed row"
LC_ALL=C sed 's/Ulica breza 4/Nova cesta 99/' "$SAMPLECSV" > "$TMP/adresa.csv"
upload "/clubs/$C/imports" "$TMP/adresa.csv" "$TAJ"; B4=$(j .BatchID); MAPPING=$(echo "$BODY" | jq -c .mapping)
dry $B4 "$TAJ"; expect "ONE CHANGED ROW, and it says which field: the address, old -> new" 201 '.counts.Changed == 1 and .counts.New == 0 and ([.rows[] | select(.Status == "changed")] | length == 1 and .[0].Row == 2 and .[0].MemberNo == 1 and .[0].Changes == [{"field":"Address","old":"Ulica breza 4","new":"Nova cesta 99"}])'
req POST "/imports/$B4/apply" "$TAJ" "{\"Fingerprint\":\"$FP\"}"; expect "applied: 0 new, 1 changed" 201 '.RowsNew == 0 and .RowsChanged == 1'
req GET "/clubs/$C/members?Search=Ani%C4%87" "$TAJ"; MA=$(j '.members[0].MemberID')
req GET "/members/$MA" "$TAJ"; expect "only the address changed: the OIB, the group and the contact are as they were" 200 ".member.Address == \"Nova cesta 99\" and .member.City == \"Zagreb\" and .member.Oib == \"$O1\" and .member.MemberNo == 1 and (.groups | length) == 1 and (.contacts | length) == 1 and (.changes | length) == 0"

echo "== 8. a statutory change goes through MemberChanges; member numbers from the file move the counter"
printf 'Članski broj,Ime,Prezime,OIB,Datum rođenja,Kategorija članstva\n,Marko,Anić,%s,13.5.2017.,podupirući\n120,Novi,Stodvadeset,,1.1.2010.,\n,Bez,Broja,,,\n1,Zauzeti,Broj,,,\n' "$O1" > "$TMP/brojevi.csv"
upload "/clubs/$C/imports" "$TMP/brojevi.csv" "$TAJ"; B5=$(j .BatchID); MAPPING=$(echo "$BODY" | jq -c .mapping)
expect "a comma-separated UTF-8 file with other headers is guessed too" 201 '.Encoding == "utf-8" and .mapping == ["MemberNo","Name","Surname","Oib","BirthDate","Category"]'
dry $B5 "$TAJ"; expect "1 changed (date of birth, category), 2 new, 1 wrong: its member number is taken" 201 '.counts.Changed == 1 and .counts.New == 2 and .counts.Wrong == 1 and ([.rows[] | select(.Status == "changed")][0].Changes | map(.field)) == ["BirthDate","Category"] and ([.rows[] | select(.Status == "wrong")][0].Errors[0].key == "memberNoTaken")'
req POST "/imports/$B5/apply" "$TAJ" "{\"Fingerprint\":\"$FP\"}"; expect "applied" 201 '.RowsNew == 2 and .RowsChanged == 1'
req GET "/members/$MA" "$TAJ"; expect "THE CHANGE IS IN THE LOG OF STATUTORY FIELDS: date of birth and category, old and new, by the secretary" 200 '.member.BirthDate == "2017-05-13" and .member.Category == "supporting" and .member.Name == "Marko" and ([.changes[] | [.Field, .OldValue, .NewValue]] | sort) == [["BirthDate","2017-05-12","2017-05-13"],["Category","active","supporting"]] and (.changes[0].ByName | test("Tanja"))'
[ "$($Q -N -e "SELECT GROUP_CONCAT(CONCAT(Name,'=',MemberNo) ORDER BY MemberNo SEPARATOR ',') FROM ClubMembers WHERE ClubID=$C AND MemberNo > 20")" = "Novi=120,Bez=121" ] && [ "$($Q -N -e "SELECT LastNo FROM MemberCounters WHERE ClubID=$C")" = 121 ] \
  && ok "THE COUNTER MOVED PAST THE FILE'S HIGHEST NUMBER: 120 from the file, the next one 121" || { BODY=$($Q -N -e "SELECT MemberNo, Name FROM ClubMembers WHERE ClubID=$C AND MemberNo > 20"); no "the counter after an import with numbers"; }
req POST "/clubs/$C/members" "$TAJ" '{"Name":"Ručno","Surname":"Dodan"}'; expect "a member typed afterwards gets 122" 201 '.MemberNo == 122'

echo "== 9. the import log, and the refused rows as a file"
req GET "/clubs/$C/imports" "$PRES"; expect "the log: three applied imports, newest first, with who and the counts" 200 "(.batches | map(.BatchID)) == [$B5,$B4,$B1] and (.batches[2] | .FileName == \"Članovi 2026.xlsx\" and .RowsNew == 20 and .RowsWrong == 2 and .RefusedRows == 6 and .FileKept == 1 and (.ByName | test(\"Tanja\")))"
req GET "/clubs/$C/imports" "$BLAG"; expectCode "the treasurer does not see the log (403, 117002)" 403 117002
get "/imports/$B1/refused" "$TAJ" "$OUTDIR/odbijeni.xlsx"; ROWS=$(sheet "$OUTDIR/odbijeni.xlsx")
[ "$STATUS" = 200 ] && [ "$(echo "$ROWS" | jq -r '(.[0][0:3] == ["Redak","Ishod","Razlog"]) and (.[0][4] == "Prezime i ime") and (length == 7) and ([.[1:][] | .[0]] == [6,15,18,19,20,21])')" = true ] \
  && ok "the refused rows download as Excel: the row, the outcome, the reason, then the file's own columns" || { BODY="${ROWS:0:400}"; no "refused rows file"; }
[ "$(echo "$ROWS" | jq -r '[.[] | select(.[0] == 20)][0] | (.[1] == "Odbijeno" and (.[2] | test("OIB nije ispravan")) and .[4] == "Rakić Ivan" and .[14] == "'"'"'=SUM(1;2)")')" = true ] \
  && ok "A CELL THAT STARTS WITH = IS ESCAPED in the downloaded log ('=SUM(1;2))" || { BODY=$(echo "$ROWS" | jq -c '[.[] | select(.[0] == 20)][0]'); no "formula cell not escaped"; }
unzip -p "$OUTDIR/odbijeni.xlsx" 'xl/worksheets/sheet1.xml' | grep -q '<f>' && { BODY="a formula element"; no "the sheet holds a formula"; } || ok "the sheet holds no formula element at all"
get "/imports/$B1/refused" "$BLAG" "$TMP/x"; expectCode "the treasurer cannot download them (403, 117002)" 403 117002
get "/imports/$B1/refused" "$NITKO" "$TMP/x"; expectCode "nor another club's person (403, 117525)" 403 117525

echo "== 10. the kept files do not stay: the daily step"
upload "/clubs/$C/imports" "$SAMPLE" "$TAJ"; B6=$(j .BatchID)
$Q -e "UPDATE ImportBatches SET CreatedAt = NOW() - INTERVAL 8 DAY WHERE BatchID=$B6; UPDATE ImportBatches SET AppliedAt = NOW() - INTERVAL 91 DAY WHERE BatchID=$B4"
req POST /admin/jobs/run "$ADM" '{"Step":"import-files-prune"}'
if [ "$STATUS" = 406 ] && echo "$BODY" | grep -q 4690; then req POST /user/reauth "$ADM" "{\"Password\":\"$PW\"}"; PROOF=$(j .Proof); req POST /admin/jobs/run "$ADM" '{"Step":"import-files-prune"}'; PROOF=""; fi
expect "our admin runs import-files-prune" 201 '.Status == "done"'
[ "$($Q -N -e "SELECT GROUP_CONCAT(CONCAT(BatchID,':',Status,':',IF(FileS3Key IS NULL,'gone','kept')) ORDER BY BatchID SEPARATOR ',') FROM ImportBatches WHERE BatchID IN ($B1,$B4,$B6)")" = "$B1:applied:kept,$B4:applied:gone,$B6:abandoned:gone" ] \
  && ok "an upload nobody applied for 7 days is abandoned; an import 90 days old loses its file; a fresh one keeps it" || { BODY=$($Q -N -e "SELECT BatchID, Status, FileS3Key FROM ImportBatches WHERE BatchID IN ($B1,$B4,$B6)"); no "prune"; }
get "/imports/$B4/refused" "$TAJ" "$TMP/x"; expectCode "its refused rows can no longer be downloaded (117530)" 406 117530
MAPPING='["","SurnameName","Oib","BirthDate","Sex","Address","Group","JoinedDate","ContactName","ContactEmail","ContactPhone","Note"]'
dry $B6 "$TAJ"; expectCode "an abandoned upload cannot be checked (117526)" 406 117526
req GET "/clubs/$C/imports" "$TAJ"; expect "the log still lists the old import, without its file" 200 "([.batches[] | select(.BatchID == $B4)][0].FileKept == 0)"

echo "== 11. a paused club is read-only"
req PUT "/clubs/admin/$C/status" "$ADM" "{\"Status\":\"paused\",\"Password\":\"$PW\"}"
if [ "$STATUS" = 200 ]; then
  upload "/clubs/$C/imports" "$SAMPLE" "$TAJ"; expectCode "a paused club takes no upload (117004)" 406 117004
else echo "      (the status switch answered $STATUS ${BODY:0:120}: skipped -- ClubWriteCheck is held by import.spec.ts)"; fi

ERRS=$($Q -N -e "SELECT COUNT(*) FROM Log4Procedures")
[ "$ERRS" = 0 ] && ok "no procedure logged an SQL error" || { BODY=$($Q -N -e "SELECT Log FROM Log4Procedures LIMIT 5"); no "Log4Procedures has $ERRS row(s)"; }
echo
echo "== $PASSES passed, $FAILS failed (files: $OUTDIR)"
[ "$FAILS" = 0 ]
