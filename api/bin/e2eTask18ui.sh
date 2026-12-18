#!/bin/bash
# ---------------------------------------------------------------------------
# Task 18 IN HEADLESS CHROME, "WITH TWO BROWSERS" (docs/PLAN.md §4.9; tasks/18-*): the chat in the app's web build and the console, on a
# throw-away club (the data made through the API first) -- each step a fresh browser profile signed in as one person:
#   the mother      Poruke -> U11's conversation: the coach's message; its members are the coach and the mothers (named "mama · Luka"),
#                   NOT the grandmother; later the FATHER the club added is on her member list;
#   the grandmother (pratnja) has no conversation at all;
#   the U13 coach   "Nova poruka" -> Dino (16, marked minor) -> THE PRIVATE CHAT IS REFUSED and "Poruka igraču i roditeljima" is offered;
#                   it opens the conversation of the coach, Dino and his mother;
#   the father      added by the club: U11 is on his Poruke, without the messages from before he came;
#   the U11 coach   a photo where the club has photos off is refused (before any file is picked); he reports the mother's message;
#   the contact     the reported message, deleted by its sender since, is still there in the report -- and its 90-day copy opens only
#                   after the reason is typed (logged); the president sees the log, not the copy;
#   our admin       the console's club page: counts, no text.
#
#   PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh --app --srv -- bash bin/e2eTask18ui.sh
#     (needs app/src/naTerenuApp `npm run build:web` and app/src/naTerenuSrv `npm run build:code` first)
#
# * The CODE PROFILE ONLY, MAIL_SEND=0. Accounts e2e18u-<run>-*@example.com, the club "E18U <run>". Shots in /tmp/nt18/shots.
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
PAGE="${HOMEDIR}../app/bin/webPage.mjs"
RUN=$(date +%s)
FAILS=0; PASSES=0
ok(){ PASSES=$((PASSES+1)); echo "PASS  $1"; }
no(){ FAILS=$((FAILS+1)); echo "FAIL  $1  -- got: ${STATUS} $(echo "$BODY" | jq -c 'del(.body)' 2>/dev/null || echo "${BODY:0:700}")"; }
req(){ local m=$1 p=$2 t=$3 b=$4; local out
  if [ -n "$b" ]; then out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H 'Content-Type: application/json' ${t:+-H "Authorization: Bearer $t"} --data "$b")
  else out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" ${t:+-H "Authorization: Bearer $t"}); fi
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"dev-$RUN-$3\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"${4:-E2E}\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
account(){ signup "$(E $1)" "$PW" "$2" "$3"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1"; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
day(){ node -e 'const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+Number(process.argv[1]));console.log(d.toISOString().slice(0,10))' -- "$1"; }
uidOf(){ Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
PW='Proba2026x'
E(){ echo "e2e18u-$RUN-$1@example.com"; }
APP="${APP:-http://localhost:4975}"
SRV="${SRV:-http://localhost:4973}"
SHOTS=/tmp/nt18/shots; mkdir -p "$SHOTS"
YEAR=$(date +%Y); TODAY=$(date +%Y-%m-%d)

# a page run; $4 = 1 lets console errors of failed requests pass (the network-off step makes them on purpose)
page(){ STATUS=web; BODY=$(node "$PAGE" "$2" 2>&1)
  local errs='([.errors[] | select(test("\\[ApiClient\\] HTTP 40[1346]|Failed to load resource") | not)] | length == 0)'
  [ "${4:-0}" = "1" ] && errs='true'
  if [ "$(echo "$BODY" | jq -r "(.ok == true) and $errs and ($3)" 2>/dev/null)" = "true" ]; then ok "$1"; else no "$1"; fi; }
T(){ echo "[data-testid=$1]"; }
w(){ echo "{\"wait\":\"$(T $1)\",\"timeout\":${2:-15000}}"; }
c(){ echo "{\"click\":\"$(T $1)\"}"; }
f(){ echo "{\"fill\":\"$(T $1)\",\"value\":\"$2\"}"; }
tx(){ echo "{\"text\":\"$(T $1)\",\"as\":\"$2\"}"; }
has(){ echo "{\"eval\":\"!!document.querySelector('$(T $1)')\",\"as\":\"$2\"}"; }
pause(){ echo "{\"eval\":\"new Promise(r => setTimeout(r, ${1:-600}))\",\"as\":\"_\"}"; }
go(){ echo "{\"goto\":\"$1\"}"; }
shot(){ echo "{\"shot\":\"$SHOTS/$1.png\",\"width\":${2:-390},\"height\":${3:-844}}"; }
ws(){ echo "{\"wait\":\"$1\",\"timeout\":${2:-15000}}"; }
cs(){ echo "{\"click\":\"$1\"}"; }
spa(){ echo "{\"eval\":\"(history.pushState({}, '', '$1'), window.dispatchEvent(new PopStateEvent('popstate')), true)\",\"as\":\"_\"}"; }
net(){ echo "{\"network\":\"$1\"}"; }
# wait until an element's text matches (a regexp), or it is gone ("" = gone); answers true / false as $3
until_(){ echo "{\"eval\":\"new Promise(r => { const t0 = Date.now(); const ok = () => { const el = document.querySelector('$(T $1)'); return '$2' === '' ? !el : !!el && new RegExp('$2').test(el.textContent); }; const i = setInterval(() => { if (ok() || Date.now() - t0 > ${4:-40000}) { clearInterval(i); r(ok()); } }, 250); })\",\"as\":\"$3\"}"; }
sel(){ echo "{\"eval\":\"(() => { const s = document.querySelector('$(T $1)'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, '$2'); s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()\",\"as\":\"_\"}"; }
srvIn(){ echo "{\"size\":[1280,900]},$(go "$SRV/login"),$(ws '#login-email' 30000),{\"fill\":\"#login-email\",\"value\":\"$1\"},{\"fill\":\"#login-password\",\"value\":\"$PW\"},$(cs 'button[type=submit]'),$(ws '.sidebar, [data-testid=club-switcher], nav' 30000),$(pause 600)"; }
appIn(){ echo "$(go "$APP$1"),$(w login-email 60000),$(f login-email "$2"),$(f login-password "$PW"),$(c login-submit)"; }

# the secretary invites an existing account to a member; they confirm (task 10's claim, through the API)
claim(){ req POST "/members/$3/invites" "$TAJ" "{\"Email\":\"$(E $1)\",\"Relation\":\"$2\"}"; local t; t=$(eval echo "\$TOK_$1"); sleep 2
  req GET /members/invites/received "$t"; local id; id=$(j '.received[0].InviteID')
  if [ "$2" = self ]; then req POST "/members/invites/$id/decide" "$t" '{"Accept":1}'; else req POST "/members/invites/$id/decide" "$t" "{\"Accept\":1,\"Relation\":\"$2\"}"; fi; }
convOf(){ Q -N -e "SELECT ConversationID FROM Conversations WHERE ClubID=$1 AND SystemKey='$2'"; }
for u in "$APP" "$SRV"; do curl -s -o /dev/null "$u/" || { echo "ERROR: nothing answers at $u" >&2; exit 1; }; done
SECRET="Trening sutra u 17 sati $RUN"

echo "== run $RUN  (today $TODAY)"
echo "== 0. an active club: U11 (Luka: mother, a grandmother as pratnja), U13 (Dino, 16, own account; his mother); the coaches"
account adm Admin; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra Predsjednica; PRES=$TOKEN; account taj Tanja Tajnica; TAJ=$TOKEN; account trener Toni Trener; TRENER=$TOKEN
account trener13 Iva Trenerica; TRENER13=$TOKEN; account mama Marta Horvatić; MAMA=$TOKEN; TOK_mama=$TOKEN
account tata Tomo Horvatić; TATA=$TOKEN; TOK_tata=$TOKEN; account baka Marija Horvatić; BAKA=$TOKEN
account dino Dino Marić; DINO=$TOKEN; TOK_dino=$TOKEN; account dmama Ivana Marić; DMAMA=$TOKEN; TOK_dmama=$TOKEN
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E18U $RUN\",\"ShortName\":\"E18U $RUN\",\"Address\":\"Športska 18\",\"PostalCode\":\"42000\",\"City\":\"Varaždin\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"; C=$(j .ClubID)
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"
req POST "/clubs/$C/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$C/seasons" "$TAJ" "{\"Name\":\"$YEAR\",\"StartDate\":\"$((YEAR-1))-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; G11=$(j .GroupID)
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U13\",\"SectionID\":$SEC}"; G13=$(j .GroupID)
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E trener)\",\"Role\":\"coach\",\"GroupIDs\":[$G11]}"
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E trener13)\",\"Role\":\"coach\",\"GroupIDs\":[$G13]}"
mem(){ req POST "/clubs/$C/members" "$TAJ" "{\"Name\":\"$1\",\"Surname\":\"$2\",\"BirthDate\":\"$3\",\"JoinedDate\":\"$((YEAR-1))-01-10\",\"GroupIDs\":[$4]}"; j .MemberID; }
LUKA=$(mem Luka Horvatić "$((YEAR-10))-05-05" $G11); DINOM=$(mem Dino Marić "$(day -6000)" $G13)
Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$C"
req PUT "/clubs/$C/safeguarding" "$PRES" "{\"UserID\":$(uidOf taj),\"Password\":\"$PW\"}"
claim mama mother $LUKA; claim dmama mother $DINOM; claim dino self $DINOM
PL=$(Q -N -e "SELECT PersonID FROM ClubMembers WHERE MemberID=$LUKA")
Q -e "INSERT INTO Guardians (ChildPersonID, AdultUserID, Relation, Level) VALUES ($PL, $(uidOf baka), 'grandmother', 'helper'); CALL ChatRosterSyncPerson($PL);"
C11=$(convOf $C "group:$G11")
req POST "/chat/conversations/$C11/messages" "$TRENER" "{\"Body\":\"$SECRET\"}"; M1=$(j .MessageID)
[ -n "$C11" ] && [ "$M1" -gt 0 ] 2>/dev/null && ok "the club, the people, U11's conversation with the coach's message" || no "setup"

echo "== 1. BROWSER A, the mother: Poruke -> U11 (the coach's message); its members are the coach and the mothers, NOT the grandmother"
STEPS="$(appIn "/poruke" "$(E mama)"),$(w tab-messages 40000),$(w "chat-conv-$C11" 30000),$(tx "chat-conv-$C11" row),$(c "chat-conv-$C11"),$(w "chat-text-$M1" 30000),$(tx "chat-text-$M1" text),$(shot app-thread-mother 390 900),\
$(cs '[aria-label=\"O razgovoru\"]'),$(w chat-info-minors 20000),$(tx chat-info-minors minors),$(c chat-members),$(w "chat-member-$(uidOf trener)" 20000),$(tx "chat-member-$(uidOf mama)" mama),$(tx "chat-member-$(uidOf trener)" coach),$(has "chat-member-$(uidOf baka)" baka),$(shot app-info-mother 390 1100)"
page "the mother's U11: the coach's message; members: 'Toni Trener · trener', 'Marta Horvatić · mama · Luka'; no grandmother" "[$STEPS]" \
  "(.row | test(\"U11\")) and (.text == \"$SECRET\") and (.mama | test(\"mama · Luka\")) and (.coach | test(\"trener\")) and (.baka == false) and (.minors | test(\"maloljetnici\"))"
STEPS="$(appIn "/poruke" "$(E baka)"),$(w tab-messages 40000),$(pause 2500),$(has "chat-conv-$C11" row),$(tx tab-messages screen)"
page "BROWSER B, the grandmother (pratnja): no conversation at all" "[$STEPS]" "(.row == false) and (.screen | test(\"Još nema razgovora\"))"

inner(){ echo "{\"eval\":\"document.body.innerText\",\"as\":\"$1\"}"; }
echo "== 2. the U13 coach: a private chat with Dino (16) is REFUSED, the three-way one is offered and opens"
C13=$(convOf $C "group:$G13")
STEPS="$(appIn "/klub/poruke" "$(E trener13)"),$(w tab-clubMessages 40000),$(w "chat-conv-$C13" 30000),$(pause 2000),$(c header-new),$(w "chat-person-$(uidOf dino)" 30000),$(tx "chat-person-$(uidOf dino)" dino),$(c "chat-person-$(uidOf dino)"),$(w chat-minor-yes 20000),$(tx chat-minor-yes offer),$(tx chat-minor-ask dialog),$(shot app-minor-refused 390 900),$(c chat-minor-yes),$(w chat-thread 30000),$(pause 1500),$(inner thread),$(shot app-three-way 390 900)"
page "Nova poruka -> Dino (marked minor) -> REFUSED; 'Poruka igraču i roditeljima' offered -> the three-way conversation opens" "[$STEPS]" \
  "(.dino | test(\"maloljetan\")) and (.dialog | test(\"Privatni razgovor s maloljetnikom nije dopušten\")) and (.offer | test(\"Poruka igraču i roditeljima\")) and (.thread | test(\"Dino Marić i roditelji\"))"
CP=$(Q -N -e "SELECT ConversationID FROM Conversations WHERE ClubID=$C AND Kind='player'")
check "in the database: the coach, Dino and his mother (auto); no private chat was made" "$(Q -N -e "SELECT GROUP_CONCAT(CONCAT(u.Name, ':', cm.Source) ORDER BY u.Name) FROM ConversationMembers cm JOIN Users u ON u.UserID=cm.UserID WHERE cm.ConversationID=${CP:-0} AND cm.LeftAt IS NULL") $(Q -N -e "SELECT COUNT(*) FROM Conversations WHERE ClubID=$C AND Kind='direct'")" "Dino:picked,Iva:picked,Ivana:auto 0"

echo "== 3. THE FATHER ADDED BY THE CLUB appears in the chat -- in his browser and in the mother's"
claim tata father $LUKA
STEPS="$(appIn "/poruke" "$(E tata)"),$(w tab-messages 40000),$(w "chat-conv-$C11" 30000),$(c "chat-conv-$C11"),$(w chat-thread 30000),$(pause 1200),$(has "chat-text-$M1" oldText),$(shot app-father 390 900)"
page "the father: U11 is on his Poruke; the messages from before he came are not his" "[$STEPS]" "(.oldText == false)"
STEPS="$(appIn "/poruke" "$(E mama)"),$(w "chat-conv-$C11" 40000),$(c "chat-conv-$C11"),$(w chat-thread 30000),$(cs '[aria-label=\"O razgovoru\"]'),$(w chat-members 20000),$(c chat-members),$(w "chat-member-$(uidOf tata)" 20000),$(tx "chat-member-$(uidOf tata)" tata)"
page "the mother's member list: 'Tomo Horvatić · tata · Luka'" "[$STEPS]" "(.tata | test(\"tata · Luka\"))"

echo "== 4. RULE 6: a photo is refused where the club has photos off"
STEPS="$(appIn "/poruke" "$(E trener)"),$(w "chat-conv-$C11" 40000),$(c "chat-conv-$C11"),$(w chat-attach 30000),$(c chat-attach),$(w sheet-gallery 10000),$(c sheet-gallery),$(w chat-error 20000),$(tx chat-error err),$(shot app-photo-refused 390 900)"
page "the coach picks 'Galerija' in U11: refused before any file is picked (117810's sentence)" "[$STEPS]" "(.err | test(\"Fotografije u razgovorima s maloljetnicima\"))"

echo "== 5. RULE 7 / 8: a reported and then deleted message -- still there for the safeguarding contact after the LOGGED request"
# Task 63: Zaštita djece's four lists are rows (safeguarding-list-<reports|concerns|kept|opens>) -> their pages; the items' testIDs
# are the old ones. The president has no row for the copies (the contact only, as the list was).
BAD="Neprimjerena poruka $RUN"
req POST "/chat/conversations/$C11/messages" "$MAMA" "{\"Body\":\"$BAD\"}"; MB=$(j .MessageID)
STEPS="$(appIn "/poruke" "$(E trener)"),$(w "chat-conv-$C11" 40000),$(c "chat-conv-$C11"),$(w "chat-bubble-$MB" 30000),$(c "chat-bubble-$MB"),$(w sheet-report 10000),$(c sheet-report),$(w sheet-inappropriate 10000),$(c sheet-inappropriate),$(w chat-report-send 10000),$(tx chat-report-ask asked),$(c chat-report-send),$(w chat-reported 20000),$(tx chat-reported done),$(shot app-reported 390 900)"
page "the coach taps the mother's message -> Prijavi poruku -> 'Neprimjeren sadržaj' -> 'Prijaviti poruku?' Prijavi -> told where it went" "[$STEPS]" "(.asked | test(\"Prijaviti poruku\")) and (.done | test(\"Poruka je prijavljena\"))"
RP=$(Q -N -e "SELECT ReportID FROM MessageReports WHERE MessageID=${MB:-0}")
[ -z "$RP" ] && { req POST "/chat/messages/$MB/report" "$TRENER" '{"Reason":"inappropriate"}'; RP=$(j .ReportID); echo "      (the tap did not reach the message's page in this browser: reported through the API)"; }
req DELETE "/chat/messages/$MB?ForEveryone=1" "$MAMA"
check "the mother deleted it for everyone; a copy is kept (90 days)" "$(Q -N -e "SELECT COUNT(*) FROM MessageKept WHERE MessageID=$MB")" "1"
KP=$(Q -N -e "SELECT KeptID FROM MessageKept WHERE MessageID=$MB")
STEPS="$(appIn "/klub/zastita" "$(E taj)"),$(w safeguarding-list-reports 40000),$(c safeguarding-list-reports),$(w "safeguarding-report-row-$RP" 20000),$(tx "safeguarding-report-row-$RP" row),$(c "safeguarding-report-row-$RP"),$(w safeguarding-report-body 20000),$(tx safeguarding-report-body report),$(shot app-safeguarding-report 390 1100)"
page "the safeguarding contact: the report (deleted since), and the report's own copy of the text" "[$STEPS]" "(.row | test(\"obrisana nakon prijave\")) and (.report == \"$BAD\")"
STEPS="$(appIn "/klub/zastita" "$(E taj)"),$(w safeguarding-list-kept 40000),$(c safeguarding-list-kept),$(w "safeguarding-kept-row-$KP" 20000),$(inner before),$(c "safeguarding-kept-row-$KP"),$(w safeguarding-reason 20000),$(f safeguarding-reason 'Provjera prijave trenera od danas'),$(c safeguarding-open),$(w safeguarding-kept-body 20000),$(tx safeguarding-kept-body kept),$(shot app-safeguarding-kept 390 1100)"
page "THE 90-DAY COPY: no text on the list; the reason typed; the text after the LOGGED request" "[$STEPS]" "((.before | contains(\"$BAD\")) | not) and (.kept == \"$BAD\")"
check "the request is logged with its reason" "$(Q -N -e "SELECT CONCAT(UserName, ' | ', Reason) FROM MessageKeptOpens WHERE KeptID=$KP")" "Tanja Tajnica | Provjera prijave trenera od danas"
STEPS="$(appIn "/klub/zastita" "$(E pres)"),$(w safeguarding-list-reports 40000),$(has safeguarding-list-kept keptRow),$(c safeguarding-list-opens),$(w safeguarding-opens-page 20000),$(inner screen)"
page "the president: the reports, no list of copies, and the log of the opening (the copy never)" "[$STEPS]" "(.keptRow == false) and (.screen | test(\"Provjera prijave trenera od danas\"))"

echo "== 6. OUR ADMIN'S CONSOLE SHOWS NO TEXT: the club's page has counts only"
STEPS="$(srvIn "$(E adm)"),$(spa "/admin/clubs/$C"),$(w club-chat-counts 30000),$(tx club-chat-counts counts),$(inner page),$(shot srv-chat-counts 1280 1600)"
page "the console's club page: conversations, messages, reports -- counted; no message, no title" "[$STEPS]" \
  "(.counts | test(\"Poruka\")) and ((.page | contains(\"$SECRET\")) | not) and ((.page | contains(\"$BAD\")) | not) and ((.page | contains(\"Provjera prijave\")) | not)"

echo
echo "== e2e task 18 ui: $PASSES passed, $FAILS failed   (shots: $SHOTS)"
[ "$FAILS" = 0 ] || exit 1
