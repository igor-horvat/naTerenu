#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 15 (docs/PLAN.md §4.6, §5.11, §5.12; tasks/15-*): REMINDERS AND DEBTORS, through the
# API, on a THROW-AWAY club (repeatable), WITH THE JOB'S DAY AS A PARAMETER (POST /admin/jobs/run { Step: dunning, AsOf },
# the code profile only). An active club with an account and a statement imported now; on day D (today + 5):
#   * Luka's fee is due in 3 days ("before": push only) -> his mother (Croatian) and his father (English) get an alert;
#   * Nika's fee was due 8 days ago ("after": push + mail with the slip) -> her mother: an alert and a mail;
#   * Petar's fee was due 22 days ago ("opomena": mail with the slip and the card) -> his own account, in English;
#   * Ivo is PAUSED (a reason only the treasurer sees) and Ema has nobody to send to: neither gets anything.
# The treasurer's preview says so before the run; the run sends each step ONCE (the same day again, and the next day,
# add nothing); after MARKING THE STATEMENT OLD the job sends nothing and the console's answer says why; a club in setup
# sends nothing. The debtors per role (the secretary: names only; a coach: the icon), the Excel with a "=..." name
# escaped, the steps saved (a bad placeholder refused), the sample, a pause ended. Every change is audited.
#
#   JOBS=0 bash bin/withLocalServers.sh -- bash bin/e2eTask15.sh   # starts the API from dist/ (its timer off) and stops it
#   bash bin/e2eTask15.sh                                           # the API already running locally on 5190
#
# * The CODE PROFILE ONLY, with MAIL_SEND=0 (mail is only logged).
# * It WRITES to the local database: accounts e2e15-<run>-*@example.com (one made our admin by SQL) and the club
#   "E15 <run>". The daily step runs for EVERY active club as of D (today + 5 .. + 8): other active clubs may get reminder
#   rows too (logged mails); at the end the future days' JobRuns rows and the rows made for OTHER clubs on those days are
#   deleted (the real timer must still run on those days). The files of the last run are in /tmp/nt15-e2e/.
# * Prints PASS / FAIL per check and exits 1 if any failed.
# ---------------------------------------------------------------------------
source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}
if [ "${ON_SERVER}" = "1" ] || [ "${DEPLOY_ENV}" != "code" ]; then
    echo "ERROR: the end-to-end run is for the local (code) profile only." >&2
    exit 1
fi
resolveDbCreds || exit 1
for t in curl jq node unzip; do command -v $t >/dev/null 2>&1 || { echo "ERROR: $t not found" >&2; exit 1; }; done
[ -f dist/modules/core/dunning/dunningRules.js ] || { echo "ERROR: no dist/ -- npm run build first" >&2; exit 1; }
TMP="$(mktemp -d)"; trap 'rm -rf "${TMP}"' EXIT
LOG="${HOMEDIR}logs/$(date +%Y%m)/$(date +%Y-%m-%d).log"
[ -f "${LOG}" ] || { echo "ERROR: no API log at ${LOG} -- is the API running here?" >&2; exit 1; }
Q(){ MYSQL_PWD="${PASSWORD}" mysql --default-character-set=utf8mb4 -h "${HOSTNAME}" -u "${USER}" "${DATABASE}" "$@"; }
API=http://localhost:5190/api/v1
RUN=$(date +%s)
FAILS=0; PASSES=0
ok(){ PASSES=$((PASSES+1)); echo "PASS  $1"; }
no(){ FAILS=$((FAILS+1)); echo "FAIL  $1  -- got: ${STATUS} ${BODY:0:500}"; }
req(){ local m=$1 p=$2 t=$3 b=$4; local out
  if [ -n "$b" ]; then out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H 'Content-Type: application/json' ${t:+-H "Authorization: Bearer $t"} ${PROOF:+-H "X-Reauth-Proof: $PROOF"} --data "$b")
  else out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" ${t:+-H "Authorization: Bearer $t"} ${PROOF:+-H "X-Reauth-Proof: $PROOF"}); fi
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
upload(){ local p=$1 t=$2 f=$3; shift 3; local out
  out=$(curl -s -w '\n%{http_code}' -X POST "$API$p" -H "Authorization: Bearer $t" -F "file=@$f" "$@")
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
file(){ local p=$1 out=$2 t=$3; STATUS=$(curl -s -o "$out" -D "$TMP/h.txt" -w '%{http_code}' "$API$p" ${t:+-H "Authorization: Bearer $t"}); BODY=$(head -c 300 "$out" | tr -d '\0'); }
expect(){ if [ "$STATUS" = "$2" ] && { [ -z "$3" ] || [ "$(echo "$BODY" | jq -r "$3" 2>/dev/null)" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
expectCode(){ if [ "$STATUS" = "$2" ] && echo "$BODY" | grep -q "$3"; then ok "$1"; else no "$1 (want $2 $3)"; fi; }
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
devOf(){ printf '%s' "e2e15-$RUN-$1-0000000000000000000000000000" | cut -c1-36; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"$(devOf $3)\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"${4:-Test}\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
account(){ signup "$(E $1)" "$PW" "$2" "${3:-E2E}"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1"; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
uidOf(){ Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
iban(){ node -e 'const b=process.argv[1];let r=0;for(const c of b+"172700")r=(r*10+Number(c))%97;console.log("HR"+String(98-r).padStart(2,"0")+b)' "$1"; }
day(){ node -e 'const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+Number(process.argv[1]));console.log(d.toISOString().slice(0,10))' -- "$1"; }
per(){ echo "${1:0:4}${1:5:2}"; }
audits(){ Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Action='$1' AND ActorUserID=$(uidOf blag) AND DateLC > NOW() - INTERVAL 15 MINUTE"; }
sentOf(){ Q -N -e "SELECT IFNULL(GROUP_CONCAT(CONCAT(StepKey, ':', IFNULL(PayerUserID, 0)) ORDER BY StepKey, PayerUserID), '-') FROM DunningSent WHERE MemberID=$1"; }
countSent(){ Q -N -e "SELECT COUNT(*) FROM DunningSent WHERE ClubID=$C"; }
jobAt(){ local tries=0; while :; do req POST /admin/jobs/run "$ADM" "{\"Step\":\"dunning\",\"AsOf\":\"$1\"}"; [ "$STATUS" = "406" ] && echo "$BODY" | grep -q 118603 && [ $tries -lt 20 ] && { tries=$((tries+1)); sleep 1; continue; }; break; done; }
clubOf(){ echo "$BODY" | jq -c "[.Summary.perClub[] | select(.ClubID == $C)][0]" 2>/dev/null; }
# the worker is kicked by the run; with the timer off (JOBS=0) other clubs' rows may fill its first batch: run the minute job by hand
waitWorker(){ for i in $(seq 1 40); do [ "$(Q -N -e "SELECT COUNT(*) FROM DunningSent WHERE ClubID=$C AND State IN ('queued','sending')")" = "0" ] && return 0
  [ $((i % 4)) = 0 ] && req POST /admin/jobs/run "$ADM" '{"Step":"dunning-messages"}'; sleep 0.5; done; return 1; }
PW='Proba2026x'
E(){ echo "e2e15-$RUN-$1@example.com"; }
OUTDIR=/tmp/nt15-e2e; mkdir -p "$OUTDIR"; rm -f "$OUTDIR"/*
YEAR=$(date +%Y); TODAY=$(date +%Y-%m-%d)
D=$(day 5); D1=$(day 6); D2=$(day 8)   # within 10 days of the import; the demo club's charges reach no new step on these days
DUE_LUKA=$(day 8); DUE_NIKA=$(day -3); DUE_PETAR=$(day -17); DUE_IVO=$(day -3); DUE_EMA=$(day -3); DUE_NEW=$(day 1)
CLUBIBAN=$(iban "1001005$(printf '%010d' $((RUN % 10000000000)))")

echo "== run $RUN  (today $TODAY, the job's day D = $D; the club's account $CLUBIBAN)"
Q -e "DELETE FROM Log4Procedures" 2>/dev/null

echo "== 0. accounts, an ACTIVE club with an account, five members with charges at each step on D"
req GET /check ""; expect "GET /check" 200
account adm Admin; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra; PRES=$TOKEN; account taj Tanja; TAJ=$TOKEN; account blag Blanka Blagić; BLAG=$TOKEN; account trener Toni; TRENER=$TOKEN
account mama Marta Horvatić; MAMA=$TOKEN; account tata Tom Horvatić; TATA=$TOKEN; account nmama Sanja Babić; NMAMA=$TOKEN
account petar Petar Perić; PETAR=$TOKEN; account imama Iva Ivić; IMAMA=$TOKEN
Q -e "UPDATE Users SET LangID=1 WHERE Email IN ('$(E tata)', '$(E petar)')"
[ -n "$ADM" ] && [ -n "$PRES" ] && [ -n "$BLAG" ] && [ -n "$MAMA" ] && [ -n "$TATA" ] && [ -n "$NMAMA" ] && [ -n "$PETAR" ] && [ -n "$TRENER" ] && ok "eleven verified accounts (the father and Petar read English)" || no "accounts"
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E15 $RUN\",\"ShortName\":\"E15 $RUN\",\"Address\":\"Športska 15\",\"PostalCode\":\"42000\",\"City\":\"Varaždin\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"
C=$(j .ClubID); [ -n "$C" ] && [ "$C" != null ] && ok "our admin makes the club" || no "club"
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"; expect "the secretary" 201
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"; expect "the treasurer" 201
req POST "/clubs/$C/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$C/seasons" "$TAJ" "{\"Name\":\"$YEAR\",\"StartDate\":\"$((YEAR-1))-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"; SEASON=$(j .SeasonID)
[ -z "$SEASON" ] || [ "$SEASON" = null ] && SEASON=$(Q -N -e "SELECT SeasonID FROM Seasons WHERE ClubID=$C")
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; G11=$(j .GroupID)
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E trener)\",\"Role\":\"coach\",\"GroupIDs\":[$G11]}"; expect "a coach of U11" 201
mem(){ req POST "/clubs/$C/members" "$TAJ" "{\"Name\":\"$1\",\"Surname\":\"$2\",\"BirthDate\":\"$3\",\"JoinedDate\":\"$((YEAR-1))-01-10\",\"GroupIDs\":[$G11]}"; j .MemberID; }
LUKA=$(mem Luka Horvatić "$((YEAR-10))-05-05"); NIKA=$(mem Nika Babić "$((YEAR-10))-03-03"); PETARM=$(mem Petar Perić "1990-02-02")
IVO=$(mem Ivo Ivić "$((YEAR-9))-04-04"); EMA=$(mem Ema '=HYPERLINK(\"http://x\")' "$((YEAR-9))-06-06")   # the Excel's cell is 'Surname Name': it starts with =
child(){ req POST /persons/children "$1" "{\"Name\":\"$2\",\"Surname\":\"$3\",\"BirthDate\":\"$4\",\"Relation\":\"mother\"}"; j .PersonID; }
PL=$(child "$MAMA" Luka Horvatić "$((YEAR-10))-05-05"); PN=$(child "$NMAMA" Nika Babić "$((YEAR-10))-03-03"); PI=$(child "$IMAMA" Ivo Ivić "$((YEAR-9))-04-04")
PP=$(Q -N -e "SELECT PersonID FROM Persons WHERE UserID=$(uidOf petar)")
Q -e "UPDATE ClubMembers SET PersonID=$PL WHERE MemberID=$LUKA; UPDATE ClubMembers SET PersonID=$PN WHERE MemberID=$NIKA; UPDATE ClubMembers SET PersonID=$PI WHERE MemberID=$IVO;
      UPDATE ClubMembers SET PersonID=$PP WHERE MemberID=$PETARM; INSERT INTO Guardians (ChildPersonID, AdultUserID, Relation, Level) VALUES ($PL, $(uidOf tata), 'father', 'full');"
[ "$LUKA" -gt 0 ] 2>/dev/null && [ "$EMA" -gt 0 ] 2>/dev/null && [ -n "$PL" ] && [ -n "$PP" ] && ok "Luka (mother + father), Nika (mother), Petar (adult, own account), Ivo (mother), Ema '=HYPERLINK…' (nobody)" || no "members"
req POST /user/reauth "$PRES" "{\"Password\":\"$PW\"}"; PROOF=$(j .ReauthProof)
req POST "/clubs/$C/bank-accounts" "$PRES" "{\"Iban\":\"$CLUBIBAN\",\"BankName\":\"E2E banka\",\"HolderName\":\"NK E15\",\"IsDefault\":1}"; PROOF=""
expect "the club's account (the president, step-up)" 201
Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$C"
req POST "/clubs/$C/fees/plans" "$BLAG" "{\"SeasonID\":$SEASON,\"Name\":\"Trenarina U11\",\"IncomeType\":\"training\",\"AmountCents\":3600,\"Rhythm\":\"monthly\",\"Months\":[],\"DueDay\":15,\"GroupIDs\":[$G11]}"; PLAN=$(j .FeePlanID)
issue(){ req POST "/fees/members/$1/charges" "$BLAG" "{\"FeePlanID\":$PLAN,\"Period\":\"$(per $2)\",\"DueDate\":\"$2\"}"; j .ChargeID; }
CL=$(issue $LUKA "$DUE_LUKA"); CN=$(issue $NIKA "$DUE_NIKA"); CP=$(issue $PETARM "$DUE_PETAR"); CI=$(issue $IVO "$DUE_IVO"); CE=$(issue $EMA "$DUE_EMA")
[ "$CL" -gt 0 ] 2>/dev/null && [ "$CE" -gt 0 ] 2>/dev/null && ok "five charges: on D Luka's is due in 3 days, Nika's, Ivo's and Ema's 8 days ago, Petar's 22 days ago" || no "charges $CL $CN $CP $CI $CE"
NREF=0
printf '<?xml version="1.0" encoding="UTF-8"?>\n<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02"><BkToCstmrStmt><GrpHdr><MsgId>E15</MsgId></GrpHdr><Stmt><Id>E15-1</Id><ElctrncSeqNb>1</ElctrncSeqNb><Acct><Id><IBAN>%s</IBAN></Id><Ccy>EUR</Ccy></Acct><Ntry><Amt Ccy="EUR">100.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>%s</Dt></BookgDt><AcctSvcrRef>E15%s</AcctSvcrRef><NtryDtls><TxDtls><RltdPties><Dbtr><Nm>GRAD</Nm></Dbtr></RltdPties><RmtInf><Ustrd>Potpora</Ustrd></RmtInf></TxDtls></NtryDtls></Ntry></Stmt></BkToCstmrStmt></Document>\n' "$CLUBIBAN" "$TODAY" "$RUN" > "$OUTDIR/izvadak.xml"
upload "/clubs/$C/statements" "$BLAG" "$OUTDIR/izvadak.xml"; expect "a statement imported now (the bank's word is fresh)" 201 '.LinesNew == 1'

echo "== 1. A PAUSE (the treasurer): Ivo's reminders until a day, with a reason"
req POST "/fees/members/$IVO/dunning-pause" "$BLAG" "{\"Until\":\"$TODAY\",\"Reason\":\"Socijalni slučaj\"}"; expectCode "a pause must end after today (117663)" 406 117663
req POST "/fees/members/$IVO/dunning-pause" "$BLAG" "{\"Until\":\"$(day 40)\",\"Reason\":\"x\"}"; expectCode "a pause needs a reason (42128)" 406 42128
req POST "/fees/members/$IVO/dunning-pause" "$TAJ" "{\"Until\":\"$(day 40)\",\"Reason\":\"Socijalni slučaj\"}"; expectCode "the secretary may not pause (117002)" 403 117002
req POST "/fees/members/$IVO/dunning-pause" "$BLAG" "{\"Until\":\"$(day 40)\",\"Reason\":\"Socijalni slučaj\"}"; expect "Ivo paused until D+35" 201 ".MemberID == $IVO and .PauseID > 0"
PAUSE=$(j .PauseID)

echo "== 2. THE PREVIEW (what would go out on D) -- the treasurer"
req GET "/clubs/$C/dunning?Day=$D" "$BLAG"
expect "the default steps; the stop: none (statement imported today); on D: Luka before, Nika after, Petar warning go; Ivo paused; Ema nobody to send to" 200 \
  "([.steps[] | \"\(.StepKey):\(.Days):\(.Enabled)\"] == [\"before:-3:1\",\"after:7:1\",\"warning:21:1\",\"monthly:30:1\"]) and .state.Stop == \"\" and .state.ImportAgeDays == 5 and
   ([.preview[] | select(.ChargeID == $CL) | \"\(.StepKey)/\(.Status)\"] == [\"before/due\"]) and ([.preview[] | select(.ChargeID == $CN) | \"\(.StepKey)/\(.Status)\"] == [\"after/due\"]) and
   ([.preview[] | select(.ChargeID == $CP) | \"\(.StepKey)/\(.Status)\"] == [\"warning/due\"]) and ([.preview[] | select(.ChargeID == $CI) | .Status] == [\"paused\"]) and
   ([.preview[] | select(.ChargeID == $CE) | .Status] == [\"noPayer\"]) and .counts.Due == 3 and .counts.Messages == 4 and (.pauses | length) == 1 and .pauses[0].Reason == \"Socijalni slučaj\" and .notes.DayAllowed == 1"
check "the preview names the payers: Luka's mother and father (never the child)" "$(echo "$BODY" | jq -r ".preview[] | select(.ChargeID == $CL) | .Payers")" "Marta Horvatić, Tom Horvatić"
req GET "/clubs/$C/dunning" "$TAJ"; expectCode "the secretary has no reminders screen (117002)" 403 117002

echo "== 3. THE JOB AS OF D (our admin, the code profile): each charge at its step, once; the payers only"
MAILID0=$(Q -N -e "SELECT IFNULL(MAX(MailLogID), 0) FROM MailLog"); NOTIF0=$(Q -N -e "SELECT IFNULL(MAX(NotificationID), 0) FROM Notifications")
jobAt "$D"; expect "the job ran as of D" 201 '.Claimed == 1 and .Status == "done"'
check "THIS CLUB: 4 rows made, 3 charges due, 1 paused, 1 nobody" "$(clubOf | jq -r '"\(.Made) \(.Due) \(.Paused) \(.NoPayer) \(.Stop)"')" "4 3 1 1 "
check "Luka: 'before' to his mother and his father" "$(sentOf $LUKA)" "before:$(uidOf mama),before:$(uidOf tata)"
check "Nika: 'after' to her mother; Petar: 'warning' to himself" "$(sentOf $NIKA) $(sentOf $PETARM)" "after:$(uidOf nmama) warning:$(uidOf petar)"
check "Ivo (paused) and Ema (nobody) get nothing" "$(sentOf $IVO) $(sentOf $EMA)" "- -"
waitWorker && ok "the worker sent every message (none left queued)" || no "worker: $(Q -N -e "SELECT GROUP_CONCAT(State) FROM DunningSent WHERE ClubID=$C")"
check "what became of them: Luka's two pushed (alerted), Nika's and Petar's mailed (sent)" \
  "$(Q -N -e "SELECT GROUP_CONCAT(CONCAT(StepKey, '=', State) ORDER BY StepKey, PayerUserID) FROM DunningSent WHERE ClubID=$C")" "before=alerted,before=alerted,after=sent,warning=sent"
check "THE LANGUAGE: the mother's alert in Croatian, the father's in English (the step's text)" \
  "$(Q -N -e "SELECT CONCAT(SUBSTRING_INDEX((SELECT Message FROM Notifications WHERE NotificationID > $NOTIF0 AND UserID=$(uidOf mama) AND Type='fee_reminder' LIMIT 1), ':', 1), '|', SUBSTRING_INDEX((SELECT Message FROM Notifications WHERE NotificationID > $NOTIF0 AND UserID=$(uidOf tata) AND Type='fee_reminder' LIMIT 1), ':', 1))")" \
  "Podsjetnik iz kluba E15 $RUN|A reminder from E15 $RUN"
check "the mails: Nika's mother 'Podsjetnik' (hr), Petar 'Overdue notice' (en); PDFs attached (the slip; the slip and the card)" \
  "$(Q -N -e "SELECT GROUP_CONCAT(CONCAT(SUBSTRING_INDEX(Subject, ':', 1), '>', IF(Attachment LIKE '%.pdf', 'pdf', '-')) ORDER BY ToMail) FROM MailLog WHERE MailLogID > $MAILID0 AND Kind='fee_reminder' AND ToMail IN ('$(E nmama)', '$(E petar)')")" \
  "Podsjetnik>pdf,Overdue notice>pdf"
check "nothing went to the child, to Ivo's mother or to anybody about Ema" "$(Q -N -e "SELECT COUNT(*) FROM Notifications WHERE NotificationID > $NOTIF0 AND Type='fee_reminder' AND UserID IN ($(uidOf imama))") $(Q -N -e "SELECT COUNT(*) FROM MailLog WHERE MailLogID > $MAILID0 AND ToMail='$(E imama)'")" "0 0"
check "the mail log keeps the attachment's name (Overdue-notice-Petar-P-…)" "$(Q -N -e "SELECT Attachment FROM MailLog WHERE MailLogID > $MAILID0 AND ToMail='$(E petar)' AND Kind='fee_reminder'" | grep -c "Overdue-notice-Petar-P-$D")" "1"

echo "== 4. ONCE PER STEP: the same day again, and the next day, add nothing"
N1=$(countSent)
jobAt "$D"; check "D again: nothing new" "$(clubOf | jq -r '"\(.Made) \(.Sent)"') $(countSent)" "0 3 $N1"
jobAt "$D1"; check "D+1: nothing new (no new step reached)" "$(clubOf | jq -r '.Made') $(countSent)" "0 $N1"
req GET "/clubs/$C/dunning?Day=$D" "$BLAG"; expect "the preview of D now says 'sent'" 200 "[.preview[] | select(.ChargeID == $CL or .ChargeID == $CN or .ChargeID == $CP) | .Status] | all(. == \"sent\")"
req GET "/clubs/$C/dunning/sent?From=$TODAY&To=$D2" "$BLAG"
expect "Poslano: four messages, with the payer, the step and the state" 200 '(.messages | length) == 4 and ([.messages[] | .StepKey] | sort) == ["after","before","before","warning"] and ([.messages[] | select(.StepKey == "warning") | .States] == ["sent"])'

echo "== 5. THE STATEMENT STOP: a new charge reaches 'after' on D2; with the statement marked old nothing goes, and the console says why"
req POST "/fees/members/$NIKA/charges" "$BLAG" "{\"FeePlanID\":$PLAN,\"Period\":\"$(per $(day 40))\",\"DueDate\":\"$DUE_NEW\"}"; CNEW=$(j .ChargeID)
req GET "/clubs/$C/dunning?Day=$D2" "$BLAG"; expect "on D2 (8 days after the import) Nika's new charge would go" 200 "[.preview[] | select(.ChargeID == $CNEW) | .Status] == [\"due\"] and .state.Stop == \"\""
Q -e "UPDATE BankStatements SET ImportedAt = ImportedAt - INTERVAL 30 DAY WHERE ClubID=$C"
req GET "/clubs/$C/dunning?Day=$D2" "$BLAG"
expect "MARKED OLD: the console's answer -- Stop statementOld, the last import's day and age; every row 'stopped'" 200 \
  "(.state.Stop == \"statementOld\") and (.state.ImportAgeDays > 10) and (.state.LastImportAt != null) and .counts.Due == 0 and ([.preview[] | select(.ChargeID == $CNEW) | .Status] == [\"stopped\"])"
N2=$(countSent)
jobAt "$D2"; check "the job as of D2 sends NOTHING for this club, and says why" "$(clubOf | jq -r '"\(.Made) \(.Stop)"') $(countSent)" "0 statementOld $N2"
Q -e "UPDATE BankStatements SET ImportedAt = ImportedAt + INTERVAL 30 DAY WHERE ClubID=$C"
jobAt "$D2"; check "a fresh import again: the waiting reminder goes, once" "$(clubOf | jq -r '.Made') $(sentOf $NIKA)" "1 after:$(uidOf nmama),after:$(uidOf nmama)"
waitWorker >/dev/null

echo "== 6. A CLUB IN SETUP SENDS NOTHING"
Q -e "UPDATE Clubs SET Status='setup' WHERE ClubID=$C"
req GET "/clubs/$C/dunning?Day=$D2" "$BLAG"; expect "in setup the console says notActive" 200 '.state.Stop == "notActive"'
N3=$(countSent); jobAt "$(day 7)"; check "the job skips it" "$(clubOf) $(countSent)" "null $N3"
Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$C"

echo "== 7. DEBTORS: who owes what, since when, the last reminder -- per role"
req GET "/clubs/$C/debtors" "$BLAG"
expect "the treasurer: amounts, since when, the last reminder and its step, Ivo's pause WITH ITS REASON" 200 \
  "(.View == \"full\") and ([.debtors[] | select(.MemberID == $PETARM) | \"\(.OverdueCents)/\(.LastReminderStep)/\(.LastReminderDay)\"] == [\"3600/warning/$D\"]) and ([.debtors[] | select(.MemberID == $IVO) | .PauseReason] == [\"Socijalni slučaj\"]) and .totals.Debtors >= 4"
req GET "/clubs/$C/debtors?GroupID=$G11" "$TAJ"
expect "the secretary: who owes, names only -- no amount, no reminder, no pause" 200 '(.View == "owes") and (.debtors | length) >= 4 and ([.debtors[] | has("OverdueCents") or has("PauseReason") or has("LastReminderDay") or has("FeeState")] | any | not)'
req GET "/clubs/$C/debtors" "$TRENER"
expect "the coach: the members of U11 who owe, one icon each (today Petar 'owes': 17 days, the club's opomena step is 21)" 200 \
  "(.View == \"icon\") and ([.debtors[] | select(.MemberID == $PETARM) | .FeeState] == [\"warn\"]) and ([.debtors[] | has(\"OverdueCents\") or has(\"PauseReason\") or has(\"MemberNo\")] | any | not)"
file "/clubs/$C/debtors/export" "$OUTDIR/duznici.xlsx" "$BLAG"
check "the Excel: a file, X-Rows" "$STATUS $(grep -i '^x-rows' "$TMP/h.txt" | tr -d '\r' | awk '{print $2}' | grep -cE '^[0-9]+$')" "200 1"
unzip -o -q "$OUTDIR/duznici.xlsx" -d "$OUTDIR/xlsx" 2>/dev/null
XML=$(cat "$OUTDIR"/xlsx/xl/worksheets/*.xml "$OUTDIR"/xlsx/xl/sharedStrings.xml 2>/dev/null)
check "it opens as an Excel file (the zip's parts are there)" "$([ -f "$OUTDIR/xlsx/[Content_Types].xml" ] && [ -f "$OUTDIR/xlsx/xl/workbook.xml" ] && echo yes)" "yes"
check "the '=HYPERLINK…' name is TEXT (escaped with a leading quote), never a formula; no reason in the file" \
  "$(echo "$XML" | grep -cE "(\'|&apos;|&#39;)=HYPERLINK") $(echo "$XML" | grep -c '<f>') $(echo "$XML" | grep -c 'Socijalni')" "1 0 0"
node -e "const r=require('read-excel-file/node');r(process.argv[1]).then((rows)=>{const all=Array.isArray(rows[0]&&rows[0].data)?rows.flatMap((x)=>x.data):rows;const c=all.flat().find((v)=>typeof v==='string'&&v.includes('HYPERLINK'));console.log(String(c).startsWith(\"'=\")?'escaped':'NOT');}).catch(()=>console.log('unreadable'))" "$OUTDIR/duznici.xlsx" > "$TMP/x.txt" 2>/dev/null
check "read back as a spreadsheet: the cell starts with '=" "$(cat "$TMP/x.txt")" "escaped"
file "/clubs/$C/debtors/export" "$TMP/x.xlsx" "$TAJ"; check "the secretary gets no export (403)" "$STATUS" "403"

echo "== 8. THE STEPS: a bad placeholder refused; the club's own text saved; the sample shows it"
req PUT "/clubs/$C/dunning/steps" "$BLAG" '{"Steps":[{"StepKey":"after","Enabled":1,"Days":7,"Push":1,"Email":1,"WithSlip":1,"WithCard":0,"TextHr":"Dug {{iznos}}"}]}'; expectCode "an unknown placeholder (42127)" 406 42127
req PUT "/clubs/$C/dunning/steps" "$BLAG" '{"Steps":[{"StepKey":"warning","Enabled":1,"Days":5,"Push":0,"Email":1,"WithSlip":1,"WithCard":1}]}'; expectCode "the opomena before the reminder (42127)" 406 42127
req PUT "/clubs/$C/dunning/steps" "$TAJ" '{"Steps":[{"StepKey":"after","Enabled":0,"Days":7,"Push":1,"Email":1,"WithSlip":1,"WithCard":0}]}'; expectCode "the secretary may not (117002)" 403 117002
req PUT "/clubs/$C/dunning/steps" "$BLAG" '{"Steps":[{"StepKey":"after","Enabled":1,"Days":7,"Push":1,"Email":1,"WithSlip":1,"WithCard":0,"TextHr":"Dragi roditelji, za {{member}} je otvoreno {{amount}} od {{due}}. Hvala! {{club}}"}]}'
expect "the club's text for 'after' (hr) saved, ours kept for en" 200 '[.steps[] | select(.StepKey == "after") | "\(.Custom)/\(.TextEn)"] == ["1/null"]'
req GET "/clubs/$C/dunning/sample?Step=after&Lang=hr" "$BLAG"; expect "the sample: the club's text, the mail" 200 '(.Text | startswith("Dragi roditelji, za Luka H. je otvoreno 55,00 €")) and (.Html | contains("Dragi roditelji")) and .Subject == "Podsjetnik: E15 '"$RUN"' · Luka H. · 55,00 €"'
req GET "/clubs/$C/dunning/sample?Step=warning&Lang=en" "$BLAG"; expect "the English opomena (ours)" 200 '(.Text | startswith("Overdue notice from E15")) and .WithCard == 1'

echo "== 9. THE PAUSE ENDS; THE AUDIT"
req POST "/dunning-pauses/$PAUSE/end" "$BLAG"; expect "the pause ended" 201 ".PauseID == $PAUSE"
req POST "/dunning-pauses/$PAUSE/end" "$BLAG"; expectCode "ended twice (117664)" 406 117664
req POST "/dunning-pauses/$PAUSE/end" "$TRENER"; expectCode "a coach may not end it (403)" 403 117002
req GET "/clubs/$C/dunning?Day=$D2" "$BLAG"; expect "Ivo is no longer paused: his reminder would go" 200 "[.preview[] | select(.ChargeID == $CI) | .Status] == [\"due\"]"
check "audited: the settings, the pause and its end, the export (refusals too)" "$(audits dunning.settings) $(audits dunning.pause) $(audits dunning.pause-end) $(audits dunning.debtors-export)" "3 2 2 1"
check "no proc error was logged" "$(Q -N -e "SELECT COUNT(*) FROM Log4Procedures WHERE Log LIKE 'Dunning%' OR Log LIKE 'ClubDunning%'")" "0"

# What the runs "as of" the future left behind, gone: the job's record of those days (or the real timer would skip them) and
# the rows it made for OTHER clubs on those days (or their real reminders would count as sent). This club's rows stay.
Q -e "DELETE FROM JobRuns WHERE JobKey='dunning' AND RunDate > CURDATE(); DELETE FROM DunningSent WHERE RunDay > CURDATE() AND ClubID <> $C"

echo
echo "== $PASSES passed, $FAILS failed  (club E15 $RUN = #$C; files in $OUTDIR)"
[ "$FAILS" = "0" ]
