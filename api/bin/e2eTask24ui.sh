#!/bin/bash
# ---------------------------------------------------------------------------
# The task 24 UI RUN (docs/PLAN.md §4.15): GLAS KLUBA in headless Chrome, on a THROW-AWAY club:
#   * THE CONSOLE, the secretary: Ankete i odluke -> Nova anketa (the question, three options, results after closing, the whole
#     club's parents) -> the API's count (the mother ONCE for two children; the grandmother left out) -> Postavite -> the poll's page
#     with "Anketa: savjetodavno, nije odluka kluba";
#   * THE APP'S WEB BUILD, the mother: Početna's "Otvorene ankete" -> Poruke › Ankete (1) -> the poll -> one option -> sent once;
#     the results hidden until it closes;
#   * THE CONSOLE: the counts and who chose what (named) -> Zatvorite anketu; the mother then sees the results;
#   * THE CONSOLE, the president: Nova odluka (with the poll that advised it and a PDF) -> 1/<year>; "Ispravite" -> 2/<year> naming it;
#     the register says "zamijenjena odlukom 2/<year>";
#   * THE APP, the mother: ☰ › Odluke -> 1/<year> "zamijenjena odlukom 2/<year>" -> its page, the link to the newer one, the PDF.
#
#   PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh --app --klub -- bash bin/e2eTask24ui.sh   # the code builds on 4976 (klub) / 4975
#
# The CODE PROFILE ONLY. Accounts e2e24u-<run>-*@example.com, the club "E24U <run>". PNGs in /tmp/nt24/shots.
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
E(){ echo "e2e24u-$RUN-$1@example.com"; }
APP="${APP:-http://localhost:4975}"
KLUB="${KLUB:-http://localhost:4976}"   # the clubs' console (task 75: klub, the board's screens; admin on 4973 is ours)
SHOTS=/tmp/nt24/shots; mkdir -p "$SHOTS"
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
srvIn(){ echo "{\"size\":[1280,900]},$(go "$KLUB/login"),$(ws '#login-email' 30000),{\"fill\":\"#login-email\",\"value\":\"$1\"},{\"fill\":\"#login-password\",\"value\":\"$PW\"},$(cs 'button[type=submit]'),$(ws '.sidebar, [data-testid=club-switcher], nav' 30000),$(pause 600)"; }
appIn(){ echo "$(go "$APP$1"),$(w login-email 60000),$(f login-email "$2"),$(f login-password "$PW"),$(c login-submit)"; }

# the secretary invites an existing account to a member; they confirm (task 10's claim, through the API)
claim(){ req POST "/members/$3/invites" "$TAJ" "{\"Email\":\"$(E $1)\",\"Relation\":\"$2\"}"; local t; t=$(eval echo "\$TOK_$1"); sleep 2
  req GET /members/invites/received "$t"; local id; id=$(j '.received[0].InviteID')
  if [ "$2" = self ]; then req POST "/members/invites/$id/decide" "$t" '{"Accept":1}'; else req POST "/members/invites/$id/decide" "$t" "{\"Accept\":1,\"Relation\":\"$2\"}"; fi; }
for u in "$APP" "$KLUB"; do curl -s -o /dev/null "$u/" || { echo "ERROR: nothing answers at $u" >&2; exit 1; }; done
printf '%%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%%%EOF\n' > /tmp/nt24/zapisnik.pdf
Q_TEXT="Termin roditeljskog sastanka $RUN?"

echo "== run $RUN  (today $TODAY)"
echo "== 0. an active club: U11 (Luka: the mother, the grandmother as pratnja), U13 (Ema: the same mother)"
account adm Admin; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra Predsjednica; PRES=$TOKEN; account taj Tanja Tajnica; TAJ=$TOKEN
account mama Marta Horvatić; MAMA=$TOKEN; TOK_mama=$TOKEN; account baka Marija Horvatić; BAKA=$TOKEN
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E24U $RUN\",\"ShortName\":\"E24U $RUN\",\"Address\":\"Športska 24\",\"PostalCode\":\"10000\",\"City\":\"Zagreb\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"; C=$(j .ClubID)
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"
req POST "/clubs/$C/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$C/seasons" "$TAJ" "{\"Name\":\"$YEAR\",\"StartDate\":\"$((YEAR-1))-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; G11=$(j .GroupID)
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U13\",\"SectionID\":$SEC}"; G13=$(j .GroupID)
mem(){ req POST "/clubs/$C/members" "$TAJ" "{\"Name\":\"$1\",\"Surname\":\"$2\",\"BirthDate\":\"$3\",\"JoinedDate\":\"$((YEAR-1))-01-10\",\"GroupIDs\":[$4]}"; j .MemberID; }
LUKA=$(mem Luka Horvatić "$((YEAR-10))-05-05" $G11); EMA=$(mem Ema Horvatić "$((YEAR-12))-06-06" $G13)
Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$C"
claim mama mother $LUKA; claim mama mother $EMA
PL=$(Q -N -e "SELECT PersonID FROM ClubMembers WHERE MemberID=$LUKA")
Q -e "INSERT INTO Guardians (ChildPersonID, AdultUserID, Relation, Level) VALUES ($PL, $(uidOf baka), 'grandmother', 'helper');"
[ "$EMA" -gt 0 ] 2>/dev/null && ok "the club and its people" || no "setup"

echo "== 1. THE CONSOLE, the secretary: Nova anketa -> the count -> Postavite"
STEPS="$(srvIn "$(E taj)"),$(go "$KLUB/club/polls"),$(w polls-screen 30000),$(tx poll-notice notice),$(c polls-new),$(w poll-form-screen 20000),\
$(f poll-form-question "$Q_TEXT"),$(f poll-form-option-0 "Ponedjeljak 18:30"),$(f poll-form-option-1 "Srijeda 18:30"),$(c poll-form-option-add),$(f poll-form-option-2 "Subota 10:00"),\
$(c poll-form-results-closed),$(w poll-form-preview 20000),$(pause 900),\
{\"eval\":\"document.querySelector('[data-testid=poll-form-preview]').getAttribute('data-people')\",\"as\":\"people\"},$(tx poll-form-helpers helpers),\
$(shot srv-poll-form 1280 1300),$(c poll-form-send),$(w poll-form-send-ok 10000),$(c poll-form-send-ok),$(w poll-screen 20000),$(tx poll-notice pollNotice),$(shot srv-poll 1280 1000)"
page "the form: the mother counted ONCE (two children), the grandmother left out; asked -> the poll's page says it is advisory" "[$STEPS]" \
  "(.notice | test(\"Anketa: savjetodavno, nije odluka kluba\")) and (.people == \"1\") and (.helpers | test(\"Pratnja\")) and (.pollNotice | test(\"savjetodavno\"))"
P1=$(Q -N -e "SELECT MAX(PollID) FROM Polls WHERE ClubID=$C")
O2=$(Q -N -e "SELECT OptionID FROM PollOptions WHERE PollID=$P1 AND Sort=2")
check "stored: three options, results after closing, one recipient row" "$(Q -N -e "SELECT CONCAT((SELECT COUNT(*) FROM PollOptions WHERE PollID=$P1), '|', ResultsWhen, '|', RecipientCount) FROM Polls WHERE PollID=$P1")" "3|closed|1"

echo "== 2. THE APP, the mother: Početna -> Poruke › Ankete (1) -> answer once"
STEPS="$(appIn "/" "$(E mama)"),$(w home-polls 40000),$(tx home-polls home),$(shot app-home 390 1000),$(c footer-messages),$(w messages-segment-polls 30000),\
$(until_ messages-segment-polls '\\(1\\)' seg1 30000),$(c messages-segment-polls),$(w "poll-row-$P1" 30000),$(c "poll-row-$P1"),$(w poll-screen 30000),$(w "poll-pick-$O2" 30000),$(tx poll-notice notice),\
$(c "poll-pick-$O2"),$(c poll-send),$(w poll-send-ok 10000),$(c poll-send-ok),$(w poll-answered 30000),$(tx poll-answered answered),$(tx poll-results results),$(shot app-poll 390 1000)"
page "Početna lists it, Poruke › Ankete (1), the notice, one option sent ONCE, the results hidden until it closes" "[$STEPS]" \
  "(.home | test(\"Termin roditeljskog\")) and (.home | test(\"savjetodavno\")) and (.seg1 == true) and (.notice | test(\"savjetodavno\")) and (.answered | test(\"Srijeda\")) and (.results | test(\"kad se anketa zatvori\"))"
check "one answer, one tally, one row of who chose what (named)" "$(Q -N -e "SELECT CONCAT((SELECT COUNT(AnsweredAt) FROM PollRecipients WHERE PollID=$P1), '|', (SELECT SUM(Votes) FROM PollOptions WHERE PollID=$P1), '|', (SELECT COUNT(*) FROM PollAnswers WHERE PollID=$P1))")" "1|1|1"

echo "== 3. THE CONSOLE: the counts and who chose what -> Zatvorite anketu; the mother then sees the results"
STEPS="$(srvIn "$(E taj)"),$(go "$KLUB/club/polls/$P1"),$(w poll-people 30000),$(tx poll-people people),\
{\"eval\":\"document.querySelector('[data-testid=poll-option-$O2]').getAttribute('data-votes')\",\"as\":\"votes\"},\
$(c poll-close),$(w poll-close-ok 10000),$(c poll-close-ok),$(pause 1500),{\"eval\":\"document.body.innerText.includes('zatvorena')\",\"as\":\"closed\"},$(shot srv-poll-closed 1280 1100)"
page "the secretary: Srijeda 1 vote, Marta Horvatić chose it; closed" "[$STEPS]" "(.votes == \"1\") and (.people | test(\"Marta Horvatić\")) and (.people | test(\"Srijeda\")) and (.closed == true)"
STEPS="$(appIn "/anketa/$P1" "$(E mama)"),$(w poll-results 40000),$(tx poll-state state),$(c poll-results),$(w "poll-result-$O2" 30000),$(tx "poll-result-$O2" result)"
page "the mother now sees the results (counts only)" "[$STEPS]" "(.result | test(\"Srijeda 18:30 · 1\")) and (.state | test(\"Zatvorena\"))"

echo "== 4. THE CONSOLE, the president: Nova odluka (the poll that advised it, a PDF) -> 1/$YEAR; Ispravite -> 2/$YEAR"
STEPS="$(srvIn "$(E pres)"),$(go "$KLUB/club/polls/decisions/new?poll=$P1"),$(w decision-form-screen 30000),$(c decision-form-body-board),\
$(f decision-form-session "1. sjednica Upravnog odbora"),$(f decision-form-title "Termin roditeljskog sastanka"),$(f decision-form-text "Roditeljski sastanak održat će se u srijedu u 18:30."),\
{\"upload\":\"[data-testid=decision-form-files]\",\"files\":[\"/tmp/nt24/zapisnik.pdf\"]},$(pause 400),$(c decision-form-enter),$(w decision-form-enter-ok 10000),$(c decision-form-enter-ok),\
$(w decision-screen 30000),$(w decision-text 20000),{\"eval\":\"document.querySelector('.page').innerText\",\"as\":\"first\"},$(c decision-correct),$(w decision-form-screen 20000),$(pause 800),\
$(f decision-form-text "Roditeljski sastanak održat će se u srijedu u 19:00."),$(c decision-form-enter),$(w decision-form-enter-ok 10000),$(c decision-form-enter-ok),\
$(w decision-replaces 30000),$(tx decision-replaces replaces),$(go "$KLUB/club/polls/decisions"),$(w decisions-table 30000),$(tx "decisions-row-1-$YEAR" row1),$(shot srv-register 1280 900)"
page "1/$YEAR with its PDF and the advising poll; the correction 2/$YEAR names it; the register says ZAMIJENJENA ODLUKOM 2/$YEAR" "[$STEPS]" \
  "(.first | test(\"1/$YEAR\")) and (.first | test(\"zapisnik\")) and (.first | test(\"Termin roditeljskog sastanka $RUN\")) and (.replaces | test(\"ispravlja odluku 1/$YEAR\")) and (.row1 | test(\"zamijenjena odlukom 2/$YEAR\"))"
D1=$(Q -N -e "SELECT DecisionID FROM Decisions WHERE ClubID=$C AND Number=1 AND Year=$YEAR")
check "the register: two decisions, the second replaces the first, one PDF" "$(Q -N -e "SELECT CONCAT(COUNT(*), '|', SUM(ReplacesDecisionID = $D1), '|', (SELECT COUNT(*) FROM DecisionFiles f WHERE f.DecisionID = $D1)) FROM Decisions WHERE ClubID=$C")" "2|1|1"

echo "== 5. THE APP, the mother: ☰ › Odluke -> 1/$YEAR (replaced) -> its page"
STEPS="$(appIn "/odluke" "$(E mama)"),$(w "decisions-row-$D1" 40000),$(tx "decisions-row-$D1" row),$(c "decisions-row-$D1"),$(w decision-replaced-by 30000),$(tx decision-replaced-by replaced),\
$(has "decision-file-$(Q -N -e "SELECT FileID FROM DecisionFiles WHERE DecisionID=$D1")" file),$(tx decision-text text),$(shot app-decision 390 1000)"
page "the mother: 1/$YEAR 'zamijenjena odlukom 2/$YEAR' in the list and on its page, the text, the PDF" "[$STEPS]" \
  "(.row | test(\"zamijenjena odlukom 2/$YEAR\")) and (.replaced | test(\"zamijenjena odlukom 2/$YEAR\")) and (.file == true) and (.text | test(\"18:30\"))"

echo
echo "== $PASSES passed, $FAILS failed (run $RUN; screenshots in $SHOTS)"
[ "$FAILS" -eq 0 ]
