#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 24 (docs/PLAN.md §4.15, §9 question 27; tasks/24-*): GLAS KLUBA, FIRST STEP -- polls and the
# register of decisions -- through the API, on a THROW-AWAY club (repeatable):
#   * NOTHING IN SETUP: the secretary's poll is refused (117009); the preview says so;
#   * THE SECRETARY ASKS THE CLUB A POLL (named, results after closing): the alert carries "Anketa: savjetodavno, nije odluka
#     kluba" FIRST; THE MOTHER WITH TWO CHILDREN IS ONE RECIPIENT and ANSWERS ONCE (again: 117969); the grandmother (pratnja)
#     gets nothing (117966); the results stay hidden from her until the poll closes, then they show; nobody answers a closed
#     poll (117968); the secretary sees who chose what (named), the mother never; the Excel (the notice on top) is the
#     secretary's (the mother 117967);
#   * WHO ASKS WHOM: the treasurer nobody (117961), the U11 coach not the club (117962) but U11 yes;
#   * AN ANONYMOUS POLL: the answer counts, the database holds no PollAnswers row of it, the secretary gets no names;
#   * THE REGISTER OF DECISIONS: the president enters decision 1/<year> WITH A PDF (members see it; a board-only 2/<year> they
#     do not); the mother reads 1 and its PDF in her list; the grandmother nothing; AN EDIT IS REFUSED (PUT / DELETE 117979,
#     audited); the replacing decision 3/<year> LINKS BOTH WAYS ("zamijenjena odlukom 3/<year>"); a second replacement of 1 is
#     refused (117981); a scan added later (append-only); the advising poll linked; the register as PDF (read back) and Excel
#     (the board; the coach 117978); the mother's own export.
#
#   PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh -- bash bin/e2eTask24.sh   # starts the API from dist/ and stops it
#   bash bin/e2eTask24.sh                      # the API already running locally on 5190
#
# * The CODE PROFILE ONLY, MAIL_SEND=0. It WRITES to the local database: accounts e2e24-<run>-*@example.com (one made our
#   admin by SQL), the club "E24 <run>". Files in /tmp/nt24-e2e. Prints PASS / FAIL per check, exits 1 on any.
# * Today being in 2026, the register's first number is "1/2026" (the task's "1/2027" is the same rule a year on).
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
OUTDIR=/tmp/nt24-e2e; mkdir -p "$OUTDIR"
FAILS=0; PASSES=0
ok(){ PASSES=$((PASSES+1)); echo "PASS  $1"; }
no(){ FAILS=$((FAILS+1)); echo "FAIL  $1  -- got: ${STATUS} ${BODY:0:700}"; }
req(){ local m=$1 p=$2 t=$3 b=$4; local out
  if [ -n "$b" ]; then out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H 'Content-Type: application/json' ${t:+-H "Authorization: Bearer $t"} --data "$b")
  else out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" ${t:+-H "Authorization: Bearer $t"}); fi
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
# multi TOKEN PATH <curl -F args...> -> POST multipart
multi(){ local t=$1 p=$2; shift 2; local out; out=$(curl -s -w '\n%{http_code}' -X POST "$API$p" -H "Authorization: Bearer $t" "$@")
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
# fileGet TOKEN PATH OUT -> STATUS = "<code> <content-type>"
fileGet(){ STATUS=$(curl -s -o "$3" -w '%{http_code} %{content_type}' "$API$2" -H "Authorization: Bearer $1"); BODY=""; }
expect(){ if [ "$STATUS" = "$2" ] && { [ -z "$3" ] || [ "$(echo "$BODY" | jq -r "$3" 2>/dev/null)" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
expectCode(){ if [ "$STATUS" = "$2" ] && echo "$BODY" | grep -q "$3"; then ok "$1"; else no "$1 (want $2 $3)"; fi; }
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
devOf(){ printf '%s' "e2e24-$RUN-$1-0000000000000000000000000000" | cut -c1-36; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"$(devOf $3)\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"${4:-Test}\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
account(){ signup "$(E $1)" "$PW" "$2" "${3:-E2E}"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1"; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
uidOf(){ Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
PW='Proba2026x'
E(){ echo "e2e24-$RUN-$1@example.com"; }
YEAR=$(date +%Y); TODAY=$(TZ=Europe/Zagreb date +%Y-%m-%d)
claim(){ req POST "/members/$3/invites" "$TAJ" "{\"Email\":\"$(E $1)\",\"Relation\":\"$2\"}"; local t; t=$(tok $1); sleep 2
  req GET /members/invites/received "$t"; local id; id=$(j '.received[0].InviteID')
  if [ "$2" = self ]; then req POST "/members/invites/$id/decide" "$t" '{"Accept":1}'; else req POST "/members/invites/$id/decide" "$t" "{\"Accept\":1,\"Relation\":\"$2\"}"; fi; }
tok(){ eval echo "\$TOK_$1"; }
closes(){ node -e 'console.log(new Date(Date.now() + Number(process.argv[1]) * 3600e3).toISOString())' -- "$1"; }
printf '%%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%%%EOF\n' > "$OUTDIR/zapisnik.pdf"
printf 'not a scan' > "$OUTDIR/virus.exe"
NOTICE='Anketa: savjetodavno, nije odluka kluba'

echo "== run $RUN  (today $TODAY)"
Q -e "DELETE FROM Log4Procedures" 2>/dev/null

echo "== 0. a club in SETUP: U11 (Luka: mother + grandmother as pratnja), U13 (Ema: the same mother; Dino 16, own account)"
req GET /check ""; expect "GET /check" 200
account adm Admin; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra Predsjednica; PRES=$TOKEN; TOK_pres=$TOKEN; account taj Tanja Tajnica; TAJ=$TOKEN; TOK_taj=$TOKEN
account blag Blaž Blagajnik; BLAG=$TOKEN; account trener Toni Trener; TRENER=$TOKEN
account mama Marta Horvatić; MAMA=$TOKEN; TOK_mama=$TOKEN; account baka Marija Horvatić; BAKA=$TOKEN; TOK_baka=$TOKEN
account dino Dino Marić; DINO=$TOKEN; TOK_dino=$TOKEN
[ -n "$ADM" ] && [ -n "$BAKA" ] && [ -n "$DINO" ] && [ -n "$TRENER" ] && ok "eight verified accounts" || no "accounts"
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E24 $RUN\",\"ShortName\":\"E24 $RUN\",\"Address\":\"Športska 24\",\"PostalCode\":\"10000\",\"City\":\"Zagreb\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"P\",\"Oib\":\"$(oib)\"}"; A=$(j .ClubID)
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"; expect "the secretary" 201
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"; expect "the treasurer" 201
req POST "/clubs/$A/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$A/seasons" "$TAJ" "{\"Name\":\"$YEAR\",\"StartDate\":\"$((YEAR-1))-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"
req POST "/clubs/$A/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; G11=$(j .GroupID)
req POST "/clubs/$A/groups" "$TAJ" "{\"Name\":\"U13\",\"SectionID\":$SEC}"; G13=$(j .GroupID)
req POST "/clubs/$A/roles/invite" "$PRES" "{\"Email\":\"$(E trener)\",\"Role\":\"coach\",\"GroupIDs\":[$G11]}"; expect "a coach of U11" 201
mem(){ req POST "/clubs/$A/members" "$TAJ" "{\"Name\":\"$1\",\"Surname\":\"$2\",\"BirthDate\":\"$3\",\"JoinedDate\":\"$((YEAR-1))-01-10\",\"GroupIDs\":[$4]}"; j .MemberID; }
LUKA=$(mem Luka Horvatić "$((YEAR-10))-05-05" $G11); EMA=$(mem Ema Horvatić "$((YEAR-12))-06-06" $G13); DINOM=$(mem Dino Marić "$((YEAR-16))-01-01" $G13)
[ "$DINOM" -gt 0 ] 2>/dev/null && ok "three members" || no "members"

echo "== 1. NOTHING IN SETUP"
POLL_BODY(){ echo "{\"Question\":\"$1\",\"Options\":[\"Utorak 18:00\",\"Srijeda 18:00\",\"Četvrtak 17:30\"],\"Multiple\":0,\"Anonymous\":${2:-0},\"ResultsWhen\":\"${3:-closed}\",\"ClosesAt\":\"$(closes 48)\",\"Scope\":\"${4:-club}\",\"GroupIDs\":[${5:-}],\"ToParents\":1,\"ToPlayers\":1}"; }
req POST "/clubs/$A/polls/preview" "$TAJ" '{"Scope":"club","ToParents":1,"ToPlayers":1}'
expect "the preview in setup says it cannot go (SendCode 117009)" 201 '.preview.SendCode == 117009'
req POST "/clubs/$A/polls" "$TAJ" "$(POLL_BODY "Termin roditeljskog sastanka?")"; expectCode "THE SECRETARY'S POLL IN SETUP IS REFUSED (117009)" 406 117009
check "nothing was written" "$(Q -N -e "SELECT COUNT(*) FROM Polls WHERE ClubID=$A")" "0"
Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$A"
claim mama mother $LUKA; expect "Luka's mother claims him" 201
claim mama mother $EMA; expect "the same mother claims Ema" 201
claim dino self $DINOM; expect "Dino (16) claims his own record" 201
PL=$(Q -N -e "SELECT PersonID FROM ClubMembers WHERE MemberID=$LUKA")
Q -e "INSERT INTO Guardians (ChildPersonID, AdultUserID, Relation, Level) VALUES ($PL, $(uidOf baka), 'grandmother', 'helper');"

echo "== 2. THE SECRETARY ASKS THE CLUB A POLL (named, results after closing): the mother of two answers ONCE"
req POST "/clubs/$A/polls/preview" "$TAJ" '{"Scope":"club","ToParents":1,"ToPlayers":1}'
expect "the preview: the mother ONCE (two children), Dino; the grandmother left out (pratnja)" 201 '(.preview.People == 2) and (.preview.Parents == 1) and (.preview.Players == 1) and (.preview.HelpersLeftOut == 1) and (.preview.SendCode == 0)'
req POST "/clubs/$A/polls" "$TAJ" "$(POLL_BODY "Termin roditeljskog sastanka $RUN?")"
expect "asked: two accounts" 201 '(.poll.PollID > 0) and (.counts.People == 2) and (.poll.Anonymous == 0) and (.poll.ResultsWhen == "closed")'
P1=$(j .poll.PollID)
check "THE ALERT: the advisory notice first" "$(Q -N -e "SELECT IF(Message LIKE 'Anketa: savjetodavno, nije odluka kluba · E24 $RUN: Termin roditeljskog sastanka%', 'ok', Message) FROM Notifications WHERE Type='poll' AND RefID=$P1 AND UserID=$(uidOf mama)")" "ok"
check "ONE recipient row for the mother, through both children" "$(Q -N -e "SELECT CONCAT(COUNT(*), ':', JSON_LENGTH(MAX(Via))) FROM PollRecipients WHERE PollID=$P1 AND UserID=$(uidOf mama)")" "1:2"
req GET /polls/mine "$MAMA"
expect "the mother's Poruke › Ankete: it, open, not answered, through Luka and Ema; the notice" 200 "(.notice.hr == \"$NOTICE\") and ([.polls[] | select(.PollID == $P1) | \"\(.IsClosed):\(.AnsweredAt):\([.Via[].Name] | sort | join(\",\"))\"] == [\"0:null:Ema Horvatić,Luka Horvatić\"]) and (.unread.Open == 1)"
req GET /polls/mine "$BAKA"; expect "the grandmother (pratnja): no polls" 200 '(.polls | length) == 0'
req GET "/polls/$P1" "$BAKA"; expectCode "nor can she open it (403 117966)" 403 117966
req GET "/polls/$P1" "$MAMA"
expect "the mother opens it: the question, three options, NO COUNTS before it closes, she may answer" 200 '(.options | length == 3) and ([.options[].Votes] == [null,null,null]) and (.my.CanAnswer == 1) and (.my.ResultsVisible == 0) and (.people == null) and (.notice.hr | test("savjetodavno"))'
O1=$(j '.options[0].OptionID'); O2=$(j '.options[1].OptionID'); O3=$(j '.options[2].OptionID')
check "opening it read her alert" "$(Q -N -e "SELECT IsRead FROM Notifications WHERE Type='poll' AND RefID=$P1 AND UserID=$(uidOf mama)")" "1"
req PUT "/polls/$P1/answer" "$MAMA" "{\"OptionIDs\":[$O1,$O2]}"; expectCode "two options in a single-answer poll (117970)" 406 117970
req PUT "/polls/$P1/answer" "$MAMA" "{\"OptionIDs\":[$O2]}"; expect "THE MOTHER ANSWERS (once, for herself)" 200 '.answer.Answered == 1'
req PUT "/polls/$P1/answer" "$MAMA" "{\"OptionIDs\":[$O1]}"; expectCode "AGAIN: refused, one answer per account (117969)" 406 117969
req PUT "/polls/$P1/answer" "$BAKA" "{\"OptionIDs\":[$O1]}"; expectCode "the grandmother cannot answer (403 117966)" 403 117966
req GET "/polls/$P1" "$MAMA"; expect "results AFTER CLOSING: still hidden from her after answering; her own choice shown" 200 "([.options[].Votes] == [null,null,null]) and (.my.ResultsVisible == 0) and (.my.MyOptionIDs == \"$O2\") and (.my.CanAnswer == 0) and (.my.AnswerCode == 117969)"
req PUT "/polls/$P1/answer" "$DINO" "{\"OptionIDs\":[$O3]}"; expect "Dino answers for himself" 200 '.answer.Answered == 2'
check "the tally: one per answer, and one PollAnswers row each (named)" "$(Q -N -e "SELECT CONCAT(SUM(Votes), ':', (SELECT COUNT(*) FROM PollAnswers WHERE PollID=$P1)) FROM PollOptions WHERE PollID=$P1")" "2:2"
req GET "/polls/$P1" "$TAJ"
expect "the secretary (manager): the counts all along, WHO CHOSE WHAT (named) -- names only" 200 "([.options[].Votes] == [0,1,1]) and ([.people[] | select(.OptionIDs == \"$O2\") | .Name] == [\"Marta Horvatić\"]) and ([.. | objects | keys[]] | map(select(test(\"Email|Phone|Address|Oib\"))) | length == 0)"
req GET "/polls/$P1/export" "$MAMA"; expectCode "the mother cannot export it (403 117967)" 403 117967
req POST "/polls/$P1/close" "$MAMA"; expectCode "nor close it (403 117967)" 403 117967

echo "== 3. WHO ASKS WHOM"
req POST "/clubs/$A/polls" "$BLAG" "$(POLL_BODY "Blagajnik pita?")"; expectCode "the treasurer asks nobody (403 117961)" 403 117961
req POST "/clubs/$A/polls" "$TRENER" "$(POLL_BODY "Trener pita klub?")"; expectCode "the U11 coach does not ask the club (403 117962)" 403 117962
req POST "/clubs/$A/polls" "$TRENER" "$(POLL_BODY "Trener pita U13?" 0 closed groups $G13)"; expectCode "nor U13 (403 117962)" 403 117962
req POST "/clubs/$A/polls" "$TRENER" "$(POLL_BODY "Dres za turnir $RUN?" 0 answered groups $G11)"; expect "but U11 yes: the mother (through Luka) only" 201 '.counts.People == 1'
P3=$(j .poll.PollID)
req GET "/clubs/$A/polls" "$TRENER"; expect "the coach's list: only his own poll" 200 "[.polls[].PollID] == [$P3]"
req GET "/clubs/$A/polls" "$TAJ"; expect "the secretary's list: every poll of the club, with counts" 200 "([.polls[].PollID] | sort) == ([$P1, $P3] | sort)"
req GET "/clubs/$A/polls" "$MAMA"; expectCode "a parent has no role there (403 117001)" 403 117001
req POST "/clubs/$A/polls" "$TAJ" "{\"Question\":\"Krivo?\",\"Options\":[\"Da\"],\"ResultsWhen\":\"closed\",\"ClosesAt\":\"$(closes 48)\",\"Scope\":\"club\",\"ToParents\":1}"; expectCode "one option is not a poll (117972 / 42189)" 406 '4218\|11797'
req POST "/clubs/$A/polls" "$TAJ" "{\"Question\":\"Kasno?\",\"Options\":[\"Da\",\"Ne\"],\"ResultsWhen\":\"closed\",\"ClosesAt\":\"$(closes -1)\",\"Scope\":\"club\",\"ToParents\":1}"; expectCode "a closing time in the past (117971)" 406 117971

echo "== 4. CLOSED: the results show; nobody answers any more; the Excel"
req POST "/polls/$P1/close" "$TAJ"; expect "the secretary closes it" 201 '(.poll.Already == 0) and (.poll.ClosedAt | test("Z$"))'
req GET "/polls/$P1" "$MAMA"; expect "NOW THE MOTHER SEES THE RESULTS (counts only, no names)" 200 '([.options[].Votes] == [0,1,1]) and (.my.ResultsVisible == 1) and (.poll.IsClosed == 1) and (.people == null) and (.counts.Answered == 2)'
req PUT "/polls/$P1/answer" "$MAMA" "{\"OptionIDs\":[$O1]}"; expectCode "a closed poll takes no answer (117968 or 117969)" 406 '11796[89]'
req POST "/polls/$P1/close" "$TAJ"; expect "closing twice = once" 201 '.poll.Already == 1'
out=$(curl -s -o "$OUTDIR/anketa.xlsx" -w '%{http_code} %{content_type}' "$API/polls/$P1/export" -H "Authorization: Bearer $TAJ")
check "the results' Excel (the secretary)" "$out" "200 application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
X=$(node -e 'const { readSheet } = require("read-excel-file/node"); (async () => { const a = await readSheet(process.argv[1]); const b = await readSheet(process.argv[1], 2).catch(() => []); console.log(JSON.stringify({ a, b })); })()' -- "$OUTDIR/anketa.xlsx")
check "the Excel: the notice on top, the counts, who chose what on sheet 2" "$(echo "$X" | jq -r "(.a[1][0] == \"$NOTICE\") and ([.a[] | select(.[0] == \"Srijeda 18:00\") | .[1]] == [1]) and ([.b[] | select(.[0] == \"Marta Horvatić\") | .[4]] == [\"Srijeda 18:00\"])")" "true"
check "audited: poll.create, poll.close, poll.export -- never an answer" "$(Q -N -e "SELECT GROUP_CONCAT(DISTINCT Action ORDER BY Action) FROM AdminActions WHERE (TargetType='poll' AND TargetID=$P1) OR (TargetType='club' AND TargetID=$A AND Action LIKE 'poll.%')")" "poll.close,poll.create,poll.export"

echo "== 5. AN ANONYMOUS POLL: the answer counts; no link is stored; no names for anybody"
req POST "/clubs/$A/polls" "$TAJ" "$(POLL_BODY "Zadovoljstvo treninzima $RUN?" 1 answered)"; P2=$(j .poll.PollID); expect "an anonymous poll" 201 '.poll.Anonymous == 1'
req GET "/polls/$P2" "$MAMA"; A1=$(j '.options[0].OptionID')
req PUT "/polls/$P2/answer" "$MAMA" "{\"OptionIDs\":[$A1]}"; expect "the mother answers it" 200 '.answer.Answered == 1'
check "THE DATABASE: the tally and 'has answered' only -- no PollAnswers row of it" "$(Q -N -e "SELECT CONCAT((SELECT COUNT(*) FROM PollAnswers WHERE PollID=$P2), ':', (SELECT SUM(Votes) FROM PollOptions WHERE PollID=$P2), ':', (SELECT COUNT(AnsweredAt) FROM PollRecipients WHERE PollID=$P2))")" "0:1:1"
req GET "/polls/$P2" "$TAJ"; expect "the secretary: the counts, NO NAMES (not even who answered)" 200 '(.people == null) and (.options[0].Votes == 1) and (.counts.Answered == 1)'
req GET "/polls/$P2" "$MAMA"; expect "the mother: answered, results after answering; her choice is not stored, not even for her" 200 '(.my.ResultsVisible == 1) and (.my.MyOptionIDs == "") and (.my.AnsweredAt != null)'

echo "== 6. THE REGISTER OF DECISIONS: 1/$YEAR with a PDF; members see it"
multi "$PRES" "/clubs/$A/decisions" -F "Body=assembly" -F "SessionDate=$TODAY" -F "Session=Redovna skupština" -F "Title=Visina članarine za sljedeću godinu" \
    -F "Text=Članarina iznosi 30,00 € mjesečno.
Plaća se do 15. u mjesecu." -F "Visibility=members" -F "PollID=$P1" -F "files=@$OUTDIR/zapisnik.pdf;type=application/pdf"
expect "THE PRESIDENT ENTERS DECISION 1/$YEAR (members see it), with the signed minutes" 201 "(.decision.Label == \"1/$YEAR\") and (.decision.Files == 1) and (.decision.Visibility == \"members\")"
D1=$(j .decision.DecisionID)
req POST "/clubs/$A/decisions" "$TAJ" "{\"Body\":\"board\",\"SessionDate\":\"$TODAY\",\"Session\":\"2. sjednica UO\",\"Title\":\"Nabava opreme\",\"Text\":\"Nabavlja se 20 lopti.\",\"Visibility\":\"board\"}"
expect "the secretary enters 2/$YEAR, for the board only" 201 "(.decision.Label == \"2/$YEAR\") and (.decision.Visibility == \"board\")"
D2=$(j .decision.DecisionID)
req POST "/clubs/$A/decisions" "$MAMA" "{\"Body\":\"board\",\"SessionDate\":\"$TODAY\",\"Title\":\"Mama upisuje\",\"Text\":\"x\",\"Visibility\":\"members\"}"; expectCode "a parent does not enter decisions (403 117976)" 403 117976
req POST "/clubs/$A/decisions" "$TRENER" "{\"Body\":\"board\",\"SessionDate\":\"$TODAY\",\"Title\":\"Trener upisuje\",\"Text\":\"x\",\"Visibility\":\"members\"}"; expectCode "nor a coach (403 117976)" 403 117976
req POST "/clubs/$A/decisions" "$TAJ" "{\"Body\":\"board\",\"SessionDate\":\"$((YEAR+1))-01-01\",\"Title\":\"Iz budućnosti\",\"Text\":\"x\",\"Visibility\":\"members\"}"; expectCode "a day in the future (117983)" 406 117983
multi "$TAJ" "/clubs/$A/decisions" -F "Body=board" -F "SessionDate=$TODAY" -F "Title=Krivi prilog" -F "Text=x" -F "Visibility=members" -F "files=@$OUTDIR/virus.exe"; expectCode "a file that is not a PDF or a picture (117985)" 406 117985
check "no number was burnt by the refusals" "$(Q -N -e "SELECT LastNumber FROM DecisionCounters WHERE ClubID=$A AND Year=$YEAR")" "2"
req GET /decisions/mine "$MAMA"
expect "THE MOTHER (☰ › Odluke): 1/$YEAR, not the board's 2/$YEAR" 200 "([.decisions[] | select(.ClubID == $A) | .Label] == [\"1/$YEAR\"]) and ([.clubs[] | select(.ClubID == $A) | .Board] == [0])"
req GET "/decisions/$D1" "$MAMA"; F1=$(j '.files[0].FileID')
expect "she opens it: the text, the minutes, the advising poll" 200 "(.decision.Text | test(\"30,00\")) and (.files | length == 1) and (.poll.PollID == $P1) and (.poll.CanOpen == 1) and (.replacedBy == null)"
fileGet "$MAMA" "/decisions/$D1/files/$F1" "$OUTDIR/d1.pdf"; check "and its PDF" "$STATUS" "200 application/pdf"
req GET "/decisions/$D2" "$MAMA"; expectCode "the board's decision is not hers (403 117977)" 403 117977
req GET /decisions/mine "$BAKA"; expect "the grandmother (pratnja): no decisions" 200 "([.decisions[] | select(.ClubID == $A)] | length) == 0"
req GET "/decisions/$D1" "$BAKA"; expectCode "nor can she open one (403 117977)" 403 117977
req GET "/decisions/$D1" "$DINO"; expect "Dino (a member with his own account) reads it" 200 ".decision.Label == \"1/$YEAR\""
req GET "/clubs/$A/decisions" "$BLAG"; expect "the treasurer (the board) sees both" 200 "([.decisions[].Label] | sort) == ([\"1/$YEAR\", \"2/$YEAR\"] | sort)"
req GET "/clubs/$A/decisions" "$TRENER"; expect "the coach the published one" 200 "[.decisions[].Label] == [\"1/$YEAR\"]"

echo "== 7. AN EDIT IS REFUSED; the replacing decision links both ways"
req PUT "/decisions/$D1" "$PRES" '{"Title":"Promijenjeno"}'; expectCode "THE PRESIDENT'S EDIT IS REFUSED (117979: never edited)" 406 117979
req DELETE "/decisions/$D1" "$PRES"; expectCode "and a delete (117979)" 406 117979
check "the decision is as it was entered" "$(Q -N -e "SELECT Title FROM Decisions WHERE DecisionID=$D1")" "Visina članarine za sljedeću godinu"
check "the refused edit is audited (decision.edit, Result 0)" "$(Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Action='decision.edit' AND TargetID=$D1 AND Result=0")" "2"
req POST "/clubs/$A/decisions" "$PRES" "{\"Body\":\"assembly\",\"SessionDate\":\"$TODAY\",\"Session\":\"Izvanredna skupština\",\"Title\":\"Ispravak odluke o članarini\",\"Text\":\"Članarina iznosi 25,00 € mjesečno.\",\"Visibility\":\"members\",\"ReplacesDecisionID\":$D1,\"ReplaceKind\":\"correction\"}"
expect "THE REPLACING DECISION 3/$YEAR names 1/$YEAR" 201 "(.decision.Label == \"3/$YEAR\") and (.decision.ReplacesLabel == \"1/$YEAR\") and (.decision.ReplaceKind == \"correction\")"
D3=$(j .decision.DecisionID)
req GET "/decisions/$D1" "$MAMA"; expect "the old one: zamijenjena odlukom 3/$YEAR (it links forward)" 200 "(.replacedBy.Label == \"3/$YEAR\") and (.replacedBy.ReplaceKind == \"correction\") and (.replacedBy.DecisionID == $D3)"
req GET "/decisions/$D3" "$MAMA"; expect "the new one: ispravlja odluku 1/$YEAR (it links back)" 200 "(.replaces.Label == \"1/$YEAR\") and (.replaces.DecisionID == $D1) and (.replaces.Visible == 1)"
req GET "/clubs/$A/decisions" "$MAMA"; expect "the list carries both links" 200 "([.decisions[] | select(.Label == \"1/$YEAR\") | .ReplacedByLabel] == [\"3/$YEAR\"]) and ([.decisions[] | select(.Label == \"3/$YEAR\") | .ReplacesLabel] == [\"1/$YEAR\"])"
req POST "/clubs/$A/decisions" "$PRES" "{\"Body\":\"assembly\",\"SessionDate\":\"$TODAY\",\"Title\":\"Drugi ispravak\",\"Text\":\"x\",\"Visibility\":\"members\",\"ReplacesDecisionID\":$D1,\"ReplaceKind\":\"repeal\"}"
expectCode "1/$YEAR cannot be replaced twice (117981: name the newer one)" 406 117981
req POST "/clubs/$A/decisions" "$PRES" "{\"Body\":\"assembly\",\"SessionDate\":\"$TODAY\",\"Title\":\"Bez vrste\",\"Text\":\"x\",\"Visibility\":\"members\",\"ReplacesDecisionID\":$D3}"
expectCode "a decision to replace needs the kind (117988)" 406 117988
multi "$TAJ" "/decisions/$D1/files" -F "files=@$OUTDIR/zapisnik.pdf;type=application/pdf"; expect "a scan ADDED later (append-only)" 201 '.files.Files == 2 and .files.Added == 1'
multi "$MAMA" "/decisions/$D1/files" -F "files=@$OUTDIR/zapisnik.pdf;type=application/pdf"; expectCode "not by a parent (403 117977 / 117976)" 403 '11797[67]'
check "the counter: 3, no gap" "$(Q -N -e "SELECT CONCAT(LastNumber, ':', (SELECT GROUP_CONCAT(Number ORDER BY Number) FROM Decisions WHERE ClubID=$A AND Year=$YEAR)) FROM DecisionCounters WHERE ClubID=$A AND Year=$YEAR")" "3:1,2,3"

echo "== 8. THE REGISTER AS PDF AND EXCEL (the board; Uprava)"
out=$(curl -s -D "$OUTDIR/h.txt" -o "$OUTDIR/knjiga.pdf" -w '%{http_code} %{content_type}' "$API/clubs/$A/decisions/export?Format=pdf&Year=$YEAR" -H "Authorization: Bearer $TAJ")
check "the register's PDF (the secretary)" "$out" "200 application/pdf"
check "X-Rows = 3" "$(grep -i '^x-rows' "$OUTDIR/h.txt" | tr -d '\r' | awk '{print $2}')" "3"
T=$(node bin/pdfText.js "$OUTDIR/knjiga.pdf")
check "the PDF reads: the title, the club, 1/2/3, ZAMIJENJENA ODLUKOM 3/$YEAR, the texts, č ć đ š ž" "$(echo "$T" | grep -c -e "KNJIGA ODLUKA ZA $YEAR. GODINU" -e "Nogometni klub E24 $RUN" -e "ZAMIJENJENA ODLUKOM 3/$YEAR" -e "ispravlja odluku 1/$YEAR" -e 'TEKSTOVI ODLUKA' -e 'Članarina iznosi 30,00 € mjesečno.' | awk '{print ($1 >= 6) ? "ok" : $1}')" "ok"
out=$(curl -s -o "$OUTDIR/knjiga.xlsx" -w '%{http_code}' "$API/clubs/$A/decisions/export?Format=xlsx&Year=$YEAR" -H "Authorization: Bearer $BLAG")
check "the register's Excel (the treasurer: the board)" "$out" "200"
X=$(node -e 'const { readSheet } = require("read-excel-file/node"); readSheet(process.argv[1]).then((r) => console.log(JSON.stringify(r)))' -- "$OUTDIR/knjiga.xlsx")
check "the Excel: three rows in the register's order, the old one marked" "$(echo "$X" | jq -r "([.[4:][] | .[0]] == [\"1/$YEAR\",\"2/$YEAR\",\"3/$YEAR\"]) and (.[4][8] | test(\"ZAMIJENJENA ODLUKOM 3/$YEAR\"))")" "true"
req GET "/clubs/$A/decisions/export?Format=pdf" "$TRENER"; expectCode "the coach does not export it (403 117978)" 403 117978
req GET "/clubs/$A/decisions/export?Format=pdf" "$MAMA"; expectCode "nor a parent (403 117978)" 403 117978
check "audited: decision.enter x3, decision.file-add, decisions.export" "$(Q -N -e "SELECT CONCAT(SUM(Action='decision.enter' AND Result=1), ':', SUM(Action='decision.file-add' AND Result=1), ':', SUM(Action='decisions.export' AND Result=1)) FROM AdminActions WHERE (TargetType='club' AND TargetID=$A) OR (TargetType='decision' AND TargetID IN ($D1,$D2,$D3))")" "3:1:2"

echo "== 9. HER OWN EXPORT"
req GET /user/export/me "$MAMA"
expect "the mother's export: the polls asked of her, her NAMED choice, none for the anonymous one" 200 "([.data.pollsAskedOfYou[]? | select(.PollID == $P1) | .YourChoice] == [\"Srijeda 18:00\"]) and ([.data.pollsAskedOfYou[]? | select(.PollID == $P2) | .YourChoice] == [null])"

echo
echo "== task 24: $PASSES passed, $FAILS failed (run $RUN; files in $OUTDIR)"
[ "$FAILS" -eq 0 ]
