#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END RUN of task 05 (docs/PLAN.md §2.3, §3.2 steps 4-5; tasks/05-*): THE APP IN A REAL
# BROWSER (its web dev server, headless Chrome, app/bin/webPage.mjs) against the local API.
#   - a mother signs in, sees her children in Home's row of people, adds a child, invites the
#     father to two children and a grandmother as a helper to one;
#   - the father (an existing account) is asked, accepts, and never sees the mother's e-mail;
#   - the grandmother sees one child, the "what I can see" note and no invite button;
#   - a 16-year-old's own account is invited and taken; a 12-year-old's is refused (screen + API);
#   - a coach of two clubs sees "Klub" mode, picks a club, switches it; a second browser opens the
#     same club; a president has "Otvori konzolu"; a parent with no role has no "Klub" switch;
#   - a push token registration is logged.
#
#   bash bin/e2eTask05.sh       # the API on 5190 (npm run start:dev) AND the app's web dev server:
#                               #   cd app/src/naTerenuApp && npm run web      (8095)
#
# * The CODE PROFILE ONLY, with MAIL_SEND=0: it reads the mailed links from the API's log.
# * It WRITES to the local database: accounts e2e5-<run>-*@example.com (one made our admin by
#   SQL), clubs "E5 <run> A / B" with a season, a section and a group each, three children.
# * The first page load waits for Metro to bundle (up to two minutes).
# * Prints PASS / FAIL per check and exits 1 if any failed.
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
Q=Q
API=http://localhost:5190/api/v1
APP="${APP:-http://localhost:8095}"
PAGE="${HOMEDIR}../app/bin/webPage.mjs"
RUN=$(date +%s)
FAILS=0; PASSES=0
ok(){ PASSES=$((PASSES+1)); echo "PASS  $1"; }
no(){ FAILS=$((FAILS+1)); echo "FAIL  $1  -- got: ${STATUS} ${BODY:0:700}"; }
req(){ local m=$1 p=$2 t=$3 b=$4; local out
  if [ -n "$b" ]; then out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H 'Content-Type: application/json' ${t:+-H "Authorization: Bearer $t"} --data "$b")
  else out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" ${t:+-H "Authorization: Bearer $t"}); fi
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
expect(){ if [ "$STATUS" = "$2" ] && { [ -z "$3" ] || [ "$(echo "$BODY" | jq -r "$3" 2>/dev/null)" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"dev-$RUN-$3\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"E2E\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
account(){ signup "$(E $1)" "$PW" "$2"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1"; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
PW='Proba2026x'
E(){ echo "e2e5-$RUN-$1@example.com"; }

# page NAME STEPS-JSON JQ-FILTER : the steps in a fresh browser (a new device); the filter must be true and the page
# must log no error. REFUSED=1: the API is expected to refuse something on the way (the code profile logs it).
page(){ STATUS=web; BODY=$(node "$PAGE" "$2" 2>&1)
  local errs='(.errors | length == 0)'
  [ "${REFUSED:-0}" = 1 ] && errs='([.errors[] | select(test("\\[ApiClient\\] HTTP 40[36]|Failed to load resource") | not)] | length == 0)'
  if [ "$(echo "$BODY" | jq -r "(.ok == true) and $errs and ($3)" 2>/dev/null)" = "true" ]; then ok "$1"; else no "$1"; fi; }
T(){ echo "[data-testid=$1]"; }
w(){ echo "{\"wait\":\"$(T $1)\",\"timeout\":${2:-15000}}"; }
c(){ echo "{\"click\":\"$(T $1)\"}"; }
f(){ echo "{\"fill\":\"$(T $1)\",\"value\":\"$2\"}"; }
tx(){ echo "{\"text\":\"$(T $1)\",\"as\":\"$2\"}"; }
has(){ echo "{\"eval\":\"!!document.querySelector('$(T $1)')\",\"as\":\"$2\"}"; }
pause(){ echo "{\"eval\":\"new Promise(r => setTimeout(r, ${1:-600}))\",\"as\":\"_\"}"; }
# textContent, not innerText: the badges are upper-cased by CSS only.
BODYTXT='{"eval":"document.body.textContent","as":"body"}'
# gone TESTID : wait until it left the page (a form closed: the level under it is live again).
gone(){ echo "{\"eval\":\"new Promise(r => { const t = Date.now(); const i = setInterval(() => { if (!document.querySelector('$(T $1)') || Date.now() - t > 15000) { clearInterval(i); r(!document.querySelector('$(T $1)')); } }, 100); })\",\"as\":\"${2:-gone}\"}"; }
# signIn EMAIL : the sign-in form, then Home.
signIn(){ echo "{\"goto\":\"$APP/\"},$(w login-email 180000),$(f login-email "$1"),$(f login-password "$PW"),$(c login-submit),$(w home-greeting 30000)"; }
# toChildren : Home -> ☰ -> Moja djeca.
toChildren(){ echo "$(c footer-you),$(w menu-children),$(c menu-children),$(w children-screen)"; }

echo "== run $RUN (app: $APP)"
$Q -e "DELETE FROM Log4Procedures" 2>/dev/null
req GET /check ""; expect "the API answers (GET /check)" 200
[ "$(curl -s -o /dev/null -w '%{http_code}' "$APP/")" = 200 ] && ok "the app's web server answers ($APP)" || { STATUS=""; BODY=""; no "the app does not answer at $APP (npm run web)"; echo "== $PASSES passed, $FAILS failed"; exit 1; }

echo "== 1. the accounts, the children, the clubs (through the API)"
account mama Marija; MAMA=$TOKEN
account tata Tomo; TATA=$TOKEN
account baka Bara; BAKA=$TOKEN
account tren Tin; TREN=$TOKEN
[ -n "$MAMA" ] && [ -n "$TATA" ] && [ -n "$BAKA" ] && [ -n "$TREN" ] && ok "four verified accounts (mother, father, grandmother, coach)" || no "accounts"
req POST /persons/children "$MAMA" '{"Name":"Luka","Surname":"E2E","BirthDate":"2016-05-04","Relation":"mother"}'; expect "the mother adds Luka (10)" 201 '.PersonID > 0'; LUKA=$(j .PersonID)
Y12=$(( $(date +%Y) - 12 )); req POST /persons/children "$MAMA" "{\"Name\":\"Ema\",\"Surname\":\"E2E\",\"BirthDate\":\"$Y12-01-02\",\"Relation\":\"mother\"}"; expect "and Ema (12)" 201 '.PersonID > 0'; EMA=$(j .PersonID)
account adm Admin; $Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
for n in A B; do
  req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E5 $RUN $n\",\"ShortName\":\"E5 $RUN $n\",\"City\":\"Zagreb\",\"PresidentEmail\":\"$(E pres$n)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"
  expect "our admin creates club $n" 201 '.ClubID > 0'; eval "C$n=$(j .ClubID)"; eval "PT$n=$(lastLink club_role_invite invite)"
done
for C in $CA $CB; do
  $Q -e "INSERT INTO Seasons (ClubID, Name, StartDate, EndDate, IsCurrent) VALUES ($C, '2026/27', '2026-08-01', '2027-07-31', 1);
         INSERT INTO Sections (ClubID, SportID, Sport) VALUES ($C, (SELECT SportID FROM Sports WHERE Code = 'nogomet'), 'Nogomet');
         INSERT INTO ClubGroups (ClubID, SeasonID, SectionID, Name) SELECT $C, (SELECT SeasonID FROM Seasons WHERE ClubID=$C), (SELECT SectionID FROM Sections WHERE ClubID=$C), 'U11';"
  G=$($Q -N -e "SELECT GroupID FROM ClubGroups WHERE ClubID=$C AND Name='U11'")
  req POST "/clubs/admin/$C/roles/invite" "$ADM" "{\"Email\":\"$(E tren)\",\"Role\":\"coach\",\"GroupIDs\":[$G]}"; expect "the coach gets the role in club $C (a verified account: at once)" 201 '.Result == "added"'
done
req POST "/invites/$PTA/signup" "" "{\"Name\":\"Petra\",\"Surname\":\"E2E\",\"Password\":\"$PW\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; expect "club A's president takes the invitation" 201 '.UserID > 0'
req GET /clubs "$TREN"; expect "the coach has two clubs and no active club yet" 200 '(.clubs | length) == 2 and .ActiveClubID == null'

echo "== 2. the mother: the row of people, a new child, the invitations"
Y16=$(( $(date +%Y) - 17 ))
page "the mother signs in: Za koga? offers 'Svi · Ema · Luka · Ja' (task 48: two children, a row -> its page), no placeholder left on Home (task 24 built the polls), ☰ › Odluke kluba, no 'Klub' switch" \
  "[$(signIn "$(E mama)"),$(w home-people),$(has home-klub-switch klub),$BODYTXT,$(c home-people),$(w person-chip-$LUKA),$(tx person-pick-choices people),$(c person-chip-$LUKA),$(w home-for),$(pause 300),$(tx home-for forWhom),$(c footer-schedule),$(w tab-schedule),$(tx tab-schedule schedule),$(c footer-messages),$(w tab-messages),$(tx tab-messages messages),$(c footer-you),$(w menu-screen),$(has mode-card-moje modeCard),$(tx menu-screen menu)]" \
  '(.people == "SviEmaLukaJa") and (.klub == false) and (.body | test("zadatak 16") | not) and (.body | test("zadatak 19") | not) and (.body | test("zadatak 20") | not) and (.body | test("zadatak 24") | not) and (.forWhom | test("Luka")) and (.schedule | test("Tjedan")) and ((.schedule | test("zadatak 16")) | not) and (.messages | test("Poruke")) and ((.messages | test("zadatak 18")) | not) and (.modeCard == false) and (.menu | test("Moja djeca")) and (.menu | test("Moji klubovi")) and (.menu | test("Članarine")) and ((.menu | test("zadatak 12")) | not) and (.menu | test("Privole")) and ((.menu | test("zadatak 11")) | not) and (.menu | test("Odluke kluba")) and (.body | test("\\{\\{|app:|home\\.") | not)'
page "she adds a child (task 59: one question per screen -- name, date of birth, 'Ja sam: mama') and lands on the child's page; its adults on their page" \
  "[$(signIn "$(E mama)"),$(toChildren),$(c children-add),$(w child-form),$(f child-name Filip),$(f child-surname E2E),$(c child-next-name),$(w child-birth),$(f child-birth "1.2.$Y16"),$(c child-next-birth),$(w chip-iam-mother),$(c chip-iam-mother),$(c child-save),$(w child-page),$(tx children-notice notice),$(tx child-my-link link),$(c child-adults-open),$(w child-adults),$(w adult-0),$(pause 800),$(tx child-adults adults)]" \
  '(.notice | test("Filip")) and (.link | test("mama")) and (.adults | test("Marija E2E")) and (.adults | test("vi"))'
req GET /persons "$MAMA"; expect "three children now, each with her own link" 200 '(.children | length) == 3 and ([.children[] | select(.Relation == "mother" and .Level == "full")] | length) == 3'; FILIP=$(j '.children[] | select(.Name == "Filip") | .PersonID')
page "she invites the father to Luka and Ema (an existing account: 'dobiva obavijest'), and the grandmother as a helper to Luka" \
  "[$(signIn "$(E mama)"),$(toChildren),$(c child-row-$LUKA),$(w child-page),$(c child-adults-open),$(w child-invite),$(c child-invite),$(w invite-email),$(f invite-email "$(E tata)"),$(c invite-next-email),$(w invite-next-name),$(c invite-next-name),$(w chip-rel-father),$(c chip-rel-father),$(w invite-next-level),$(c invite-next-level),$(w chip-for-$EMA),$(c chip-for-$EMA),$(c invite-send),$(gone invite-form g1),$(tx children-notice n1),$(c child-invite),$(w invite-email),$(f invite-email "$(E baka)"),$(c invite-next-email),$(w invite-next-name),$(c invite-next-name),$(w chip-rel-grandmother),$(c chip-rel-grandmother),$(w invite-next-level),$(c invite-next-level),$(w invite-send),$(c invite-send),$(gone invite-form g2),$(tx children-notice n2),$(w child-pending),$(pause 600),$(tx child-pending pending)]" \
  "(.n1 | test(\"već ima račun\")) and .g1 and .g2 and (.n2 | test(\"$(E baka)\")) and (.n2 | test(\"već ima račun\")) and (.pending | test(\"$(E tata)\")) and (.pending | test(\"$(E baka)\")) and (.pending | test(\"pratnja\"))"
req GET /persons/invites/received "$TATA"; expect "the father has one invitation, for both children, as tata / guardian" 200 '(.received | length) == 1 and .received[0].Children == "Ema, Luka" or .received[0].Children == "Luka, Ema"'

echo "== 3. the father: asked, accepts, sees no contact"
page "the father sees who invites, for which children and as what; accepts; both children appear; no contact of anybody else (task 48: his own e-mail is on Izbornik's account tile)" \
  "[$(signIn "$(E tata)"),$(w home-invites),$(toChildren),$(w received-invite),$(tx received-invite inv),$(c received-invite),$(w received-accept),$(c received-accept),$(w child-row-$LUKA),$(w child-row-$EMA),$(w children-notice),$(tx children-notice notice),$(has child-row-$FILIP filip),$(c child-row-$LUKA),$(w child-page),$(c child-adults-open),$(w adult-1),$(tx child-adults adults),$(has child-invite canInvite),$BODYTXT]" \
  "(.inv | test(\"Marija E2E\")) and (.inv | test(\"Luka\")) and (.inv | test(\"Ema\")) and (.inv | test(\"tata\")) and (.notice | test(\"Prihvaćeno\")) and (.filip == false) and (.adults | test(\"Marija E2E\")) and (.adults | test(\"mama\")) and (.canInvite == true) and (.body | test(\"$(E mama)\") | not) and (.body | gsub(\"$(E tata)\"; \"\") | test(\"example.com\") | not)"
req GET "/persons/$LUKA" "$TATA"; expect "the API's answer to the father carries no e-mail, phone or UserID of the mother" 200 '(.adults | length) == 2 and ([.adults[] | keys[]] | unique | all(. as $k | ["GuardianID","IsMe","Level","Name","Relation","Surname"] | index($k) != null)) and (.invites | map(select(.IsMine == 0 and .Email != null)) | length) == 0'

echo "== 4. the grandmother: one child, the note, no invite button"
page "the grandmother accepts; sees Luka only, the 'what I can see' note, no invite button and no own-account card; Home hides fees, warnings and polls for Luka" \
  "[$(signIn "$(E baka)"),$(toChildren),$(w received-invite),$(tx received-invite inv),$(c received-invite),$(w received-accept),$(c received-accept),$(w child-row-$LUKA),$(has child-row-$EMA ema),{\"eval\":\"document.querySelectorAll('[data-testid^=child-row-]').length\",\"as\":\"rows\"},$(c child-row-$LUKA),$(w child-page),$(tx helper-note note),$(has child-own own),$(tx child-my-link link),$(c child-adults-open),$(w adult-2),$(has child-invite canInvite),$(has child-pending pending),$(tx child-adults adults),{\"eval\":\"([...document.querySelectorAll('[data-testid^=adult-]')].find((e) => /^adult-[0-9]+$/.test(e.getAttribute('data-testid')) && e.textContent.includes('(vi)'))?.click(), true)\",\"as\":\"_\"},$(w adult-remove-me),$(has adult-remove-me removeMe),{\"goto\":\"$APP/\"},$(w home-people 60000),$(tx home-people people),$(c person-chip-$LUKA),$(pause 300),$(tx home-for forWhom),$BODYTXT]" \
  '(.inv | test("pratnja")) and (.ema == false) and (.rows == 1) and (.note | test("raspored")) and (.canInvite == false) and (.own == false) and (.pending == false) and (.link | test("baka")) and (.link | test("pratnja")) and (.adults | test("vi")) and (.removeMe == true) and (.people == "SviLukaJa") and (.forWhom | test("pratnja")) and (.body | test("zadatak 16") | not) and (.body | test("zadatak 19") | not) and (.body | test("zadatak 12") | not) and (.body | test("zadatak 24") | not)'
req POST /persons/invites "$BAKA" "{\"Email\":\"$(E x)\",\"Relation\":\"other\",\"ChildIDs\":[$LUKA]}"; expect "the API refuses a helper's invitation too (403, 117302)" 403 '.message == "117302" or (.message | tostring | test("117302")) or (.errorCode | tostring | test("117302"))'

echo "== 5. a child's own account: from 16"
REFUSED=1 page "the 12-year-old's page explains why not and has no button; the 16-year-old's invitation is sent" \
  "[$(signIn "$(E mama)"),$(toChildren),$(c child-row-$EMA),$(w child-page),$(c child-own),$(w child-own-under16),$(tx child-own-under16 why),$(has child-own-invite emaBtn),{\"goto\":\"$APP/\"},$(w home-people 60000),$(toChildren),$(c child-row-$FILIP),$(w child-page),$(c child-own),$(w child-own-invite),$(c child-own-invite),$(w own-form),$(f own-email "$(E filip)"),$(c own-send),$(gone own-form g),$(tx children-notice notice),$(tx child-own own),$(c child-adults-open),$(w child-pending),$(pause 600),$(tx child-pending pending)]" \
  "(.why | test(\"16\")) and (.emaBtn == false) and (.notice | test(\"$(E filip)\")) and (.pending | test(\"vlastiti račun\")) and (.own | test(\"čeka\"))"
FT=$(lastLink own_account_invite invite)
req POST "/invites/$FT/signup" "" "{\"Name\":\"Filip\",\"Surname\":\"E2E\",\"Password\":\"$PW\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; expect "the 16-year-old sets a password on the link" 201 '.Kind == "own_account"'
login "$(E filip)" "$PW" filip; req GET /persons "$TOKEN"; expect "and the account is the existing person (nothing copied)" 200 ".me.PersonID == $FILIP and (.children | length) == 0"
req POST /persons/invites "$MAMA" "{\"Kind\":\"own_account\",\"Email\":\"$(E ema)\",\"ChildIDs\":[$EMA]}"; expect "the API refuses the 12-year-old's own account (406, 117307)" 406 '(. | tostring | test("117307"))'
page "the 16-year-old signs in: no children, so no Za koga (task 48: Svi and Ja would show the same), no 'Klub' switch" "[$(signIn "$(E filip)"),$(has home-people people),$(has home-klub-switch klub)]" '(.people == false) and (.klub == false)'

echo "== 6. the coach: 'Klub' mode, the switcher, a second device"
page "the coach sees 'Klub: odaberite klub', picks club A: Danas · Grupe · Poruke · ☰ under the club's bar; ☰ shows a coach's rows and no console; switches to B" \
  "[$(signIn "$(E tren)"),$(w home-klub-switch),$(tx home-klub-switch sw),$(c home-klub-switch),$(w clubs-screen),$(tx clubs-screen clubs),$(c club-$CA),$(w tab-today),$(tx klub-bar bar),$(tx tab-today today),$(tx footer-today f1),$(tx footer-groups f2),$(tx footer-clubMessages f3),$(tx footer-you f4),$(c footer-groups),$(w tab-groups),$(tx tab-groups groups),$(c footer-clubMessages),$(w tab-clubMessages),$(tx tab-clubMessages msgs),$(c footer-you),$(w mode-card-klub),$(tx mode-card-klub card),$(has klub-console console),$(has menu-kEvents kEvents),$(has menu-kAttendance kAtt),$(has menu-kDebtors kDebtors),$(has menu-kSignups kSignups),$(has menu-children children),$(has menu-settings settings),$(c klub-change),$(w clubs-screen),$(c club-$CB),$(w tab-today),$(pause 400),$(tx klub-bar bar2)]" \
  "(.sw | test(\"odaberite\")) and (.clubs | test(\"E5 $RUN A\")) and (.clubs | test(\"E5 $RUN B\")) and (.clubs | test(\"Trener\")) and (.clubs | test(\"zadatak\") | not) and (.bar | test(\"Klub: E5 $RUN A\")) and (.bar | test(\"Trener\")) and (.f1 | test(\"Danas\")) and (.f2 | test(\"Grupe\")) and (.f3 | test(\"Poruke\")) and (.f4 | test(\"Izbornik\")) and (.today | test(\"Danas\")) and ((.today | test(\"zadatak 16\")) | not) and ((.groups | test(\"zadatak 8\")) | not) and (.msgs | test(\"Poruke\")) and ((.msgs | test(\"zadatak 18\")) | not) and (.card | test(\"E5 $RUN A\")) and (.console == false) and (.kEvents == true) and (.kAtt == true) and (.kDebtors == false) and (.kSignups == false) and (.children == false) and (.settings == true) and (.bar2 | test(\"Klub: E5 $RUN B\"))"
req GET /clubs "$TREN"; expect "the server has club B as the coach's active club" 200 ".ActiveClubID == $CB"
page "a second browser (a new device): the switch names club B and opens it without asking; back to 'Moje' leaves the club on the server" \
  "[$(signIn "$(E tren)"),$(w home-klub-switch),$(tx home-klub-switch sw),$(c home-klub-switch),$(w tab-today),$(tx klub-bar bar),$(c footer-you),$(w klub-leave),$(c klub-leave),$(w home-greeting),$(tx home-klub-switch sw2)]" \
  "(.sw == \"🏟️Klub: E5 $RUN B›\" or (.sw | test(\"Klub: E5 $RUN B\"))) and (.bar | test(\"Klub: E5 $RUN B\")) and (.sw2 | test(\"Klub: E5 $RUN B\"))"
req GET /clubs "$TREN"; expect "still club B on the server" 200 ".ActiveClubID == $CB"
page "a president: one club, straight into 'Klub' mode; ☰ has 'Otvori konzolu' and the board's rows" \
  "[$(signIn "$(E presA)"),$(w home-klub-switch),$(tx home-klub-switch sw),$(c home-klub-switch),$(w tab-today),$(tx klub-bar bar),$(c footer-you),$(w mode-card-klub),$(has klub-console console),$(has klub-change change),$(has menu-kDebtors kDebtors),$(has menu-kSignups kSignups),$(has menu-kDuties kDuties),$(c menu-kDebtors),$(w klub-debtors-screen),$(w klub-debtors-stop-notActive 20000),$(tx klub-debtors-stop-notActive soon)]" \
  "(.sw | test(\"Klub: E5 $RUN A\")) and (.bar | test(\"Predsjednik\")) and (.bar | test(\"U pripremi\")) and (.console == true) and (.change == false) and (.kDebtors == true) and (.kSignups == true) and (.kDuties == true) and (.soon | test(\"nije aktivan\"))"

echo "== 7. English"
req PUT /user/settings/me "$TREN" '{"LangID":1,"ThemeID":0,"PushNotifications":1,"AlertSounds":1}'
page "the same app in English (the account's language)" "[$(signIn "$(E tren)"),$(pause 1500),$(tx footer-home home),$(tx footer-schedule schedule),$(tx home-greeting people),$BODYTXT]" \
  '(.home | test("Home")) and (.schedule | test("Schedule")) and (.people | test("^Welcome, Tin$")) and (.body | test("task 19") | not) and (.body | test("Welcome, Tin")) and (.body | test("Dobrodošli") | not)'

echo "== 8. push"
req POST /notifications/register-token "$MAMA" "{\"PushToken\":\"ExponentPushToken[e2e5-$RUN]\",\"Platform\":\"ios\",\"DeviceID\":\"dev-$RUN-mama\",\"AppVersion\":\"0.0.1\"}"
expect "a push token is registered" 201 ''
grep -q "PushTokenUpsert" "$LOG" && ok "and the registration is in the API's log (PushTokenUpsert)" || { STATUS=""; BODY=""; no "no PushTokenUpsert in the log"; }
grep -q "ExponentPushToken\[e2e5-$RUN\]" "$LOG" && { STATUS=""; BODY=""; no "the token itself is in the log"; } || ok "the token itself is not in the log"
[ "$($Q -N -e "SELECT COUNT(*) FROM Log4Procedures" 2>/dev/null)" = "0" ] && ok "no stored procedure logged an error" || { STATUS=""; BODY="$($Q -N -e "SELECT * FROM Log4Procedures LIMIT 3")"; no "Log4Procedures has rows"; }

echo "== $PASSES passed, $FAILS failed"
[ "$FAILS" = 0 ]
