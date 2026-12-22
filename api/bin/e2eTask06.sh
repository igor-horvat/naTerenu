#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END RUN of task 06 (docs/PLAN.md §2.4, §1.5; tasks/06-*): THE APP'S WEB BUILD in
# headless Chrome (app/bin/webPage.mjs) against the local API.
#   - every route cold-loads; signed out everything but the club's sign-up form is sign-in;
#   - /raspored, /klub/grupe and /p/<code> signed out go to sign-in and come back;
#   - the club's form on /k/<slug>/upis (task 11) keeps its text through a sign-up (the mailed link is
#     confirmed on the site) and the sign-in after it;
#   - the browser's back button walks back, and the app's own Natrag adds no history;
#   - a coach works "Klub" mode at a desktop width (an address alone picks the only club);
#   - the get-the-app bar shows with a phone's user agent, hides for a day, never on a desktop.
#
#   bash bin/e2eTask06.sh    # the API on 5190 (npm run start:dev), the site on 5974
#                            #   (cd app/src/naTerenuWeb && npm run dev) AND the built app:
#                            #   cd app/src/naTerenuApp && npm run build:web && npm run preview:web   (4975)
#
# * The CODE PROFILE ONLY, with MAIL_SEND=0: it reads the mailed links from the API's log.
# * It WRITES to the local database: accounts e2e6-<run>-*@example.com (one made our admin by
#   SQL) and a club "E6 <run>" with a season, a section and a group.
# * Prints PASS / FAIL per check and exits 1 if any failed. Screenshots: /tmp/nt06/shots/.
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
PAGE="${HOMEDIR}../app/bin/webPage.mjs"
RUN=$(date +%s)
FAILS=0; PASSES=0
ok(){ PASSES=$((PASSES+1)); echo "PASS  $1"; }
no(){ FAILS=$((FAILS+1)); echo "FAIL  $1  -- got: ${STATUS} $(echo "$BODY" | jq -c 'del(.body)' 2>/dev/null || echo "${BODY:0:700}")"; }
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
E(){ echo "e2e6-$RUN-$1@example.com"; }
APP="${APP:-http://localhost:4975}"
SITE="${SITE:-http://localhost:5974}"
SHOTS=/tmp/nt06/shots; mkdir -p "$SHOTS"
SLUG=nk-proba-$RUN

page(){ STATUS=web; BODY=$(node "$PAGE" "$2" 2>&1)
  local errs='(.errors | length == 0)'
  [ "${REFUSED:-0}" = 1 ] && errs='([.errors[] | select(test("\\[ApiClient\\] HTTP 40[136]|Failed to load resource") | not)] | length == 0)'
  if [ "$(echo "$BODY" | jq -r "(.ok == true) and $errs and ($3)" 2>/dev/null)" = "true" ]; then ok "$1"; else no "$1"; fi; }
T(){ echo "[data-testid=$1]"; }
w(){ echo "{\"wait\":\"$(T $1)\",\"timeout\":${2:-15000}}"; }
c(){ echo "{\"click\":\"$(T $1)\"}"; }
f(){ echo "{\"fill\":\"$(T $1)\",\"value\":\"$2\"}"; }
tx(){ echo "{\"text\":\"$(T $1)\",\"as\":\"$2\"}"; }
has(){ echo "{\"eval\":\"!!document.querySelector('$(T $1)')\",\"as\":\"$2\"}"; }
val(){ echo "{\"eval\":\"document.querySelector('$(T $1)')?.value ?? null\",\"as\":\"$2\"}"; }
pause(){ echo "{\"eval\":\"new Promise(r => setTimeout(r, ${1:-600}))\",\"as\":\"_\"}"; }
go(){ echo "{\"goto\":\"$APP$1\"}"; }
path(){ echo "{\"eval\":\"location.pathname\",\"as\":\"$1\"}"; }
# until PATH AS : wait (up to 15 s) until the address bar says PATH.
until_(){ echo "{\"eval\":\"new Promise(r => { const t = Date.now(); const i = setInterval(() => { if (location.pathname === '$1' || Date.now() - t > 15000) { clearInterval(i); r(location.pathname); } }, 100); })\",\"as\":\"$2\"}"; }
back(){ echo "{\"eval\":\"history.back()\",\"as\":\"_\"},$(pause 500)"; }
hlen(){ echo "{\"eval\":\"history.length\",\"as\":\"$1\"}"; }
shot(){ echo "{\"shot\":\"$SHOTS/$1.png\",\"width\":${2:-390},\"height\":${3:-844}}"; }
BODYTXT='{"eval":"document.body.textContent","as":"body"}'
# signInAt PATH EMAIL : a cold load of PATH signed out -> the sign-in form -> signed in.
signInAt(){ echo "$(go "$1"),$(w login-email 60000),$(f login-email "$2"),$(f login-password "$PW"),$(c login-submit)"; }
IPHONE='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
ANDROID='Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'

echo "== run $RUN (app: $APP, site: $SITE)"
$Q -e "DELETE FROM Log4Procedures" 2>/dev/null
req GET /check ""; expect "the API answers (GET /check)" 200
[ "$(curl -s -o /dev/null -w '%{http_code}' "$APP/")" = 200 ] && ok "the preview answers ($APP)" || { STATUS=""; BODY=""; no "the preview does not answer at $APP (npm run build:web && npm run preview:web)"; echo "== $PASSES passed, $FAILS failed"; exit 1; }

echo "== 1. the static side of the build"
for u in /k/$SLUG/upis /p/AB12-CD34 /raspored /klub/grupe /clanarine /prijava /registracija /nema/toga; do
  [ "$(curl -s "$APP$u" | grep -c '<div id="root">')" = 1 ] && ok "cold load $u is the app (SPA fallback)" || { STATUS=""; BODY=""; no "cold load $u"; }
done
[ "$(curl -s -o /dev/null -w '%{http_code}' "$APP/.well-known/nothing")" = 404 ] && ok "a missing .well-known file is a 404, not the app" || { STATUS=""; BODY=""; no ".well-known 404"; }
[ "$(curl -s -o /dev/null -w '%{http_code}' "$APP/_expo/static/js/web/old.js")" = 404 ] && ok "a missing bundle is a 404, not the app" || { STATUS=""; BODY=""; no "bundle 404"; }
curl -s "$APP/robots.txt" | grep -q 'Disallow: /$' && curl -s "$APP/" | grep -q 'name="robots" content="noindex' && ok "the code build is noindex (robots.txt and the page)" || { STATUS=""; BODY=""; no "noindex"; }

echo "== 2. the accounts and a club (through the API)"
account mama Marija; MAMA=$TOKEN
account tren Tin; TREN=$TOKEN
account adm Admin; $Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E6 $RUN\",\"ShortName\":\"E6 $RUN\",\"City\":\"Zagreb\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"
expect "our admin creates a club" 201 '.ClubID > 0'; C=$(j .ClubID)
$Q -e "INSERT INTO Seasons (ClubID, Name, StartDate, EndDate, IsCurrent) VALUES ($C, '2026/27', '2026-08-01', '2027-07-31', 1);
       INSERT INTO Sections (ClubID, SportID, Sport) VALUES ($C, (SELECT SportID FROM Sports WHERE Code = 'nogomet'), 'Nogomet');
       INSERT INTO ClubGroups (ClubID, SeasonID, SectionID, Name) SELECT $C, (SELECT SeasonID FROM Seasons WHERE ClubID=$C), (SELECT SectionID FROM Sections WHERE ClubID=$C), 'U11';"
G=$($Q -N -e "SELECT GroupID FROM ClubGroups WHERE ClubID=$C AND Name='U11'")
# Task 11 built the real form: it shows only for an ACTIVE club whose form is OPEN, at the club's own slug.
$Q -e "UPDATE Clubs SET Slug='$SLUG', Status='active' WHERE ClubID=$C; INSERT INTO SignupForms (ClubID, Open, IntroText) VALUES ($C, 1, 'Dobro došli');"
# what the form needs before 'Pošalji' asks for an account: a name, a date of birth, "I am mama", the notice and the rules.
# Task 61: one question per screen -- each step in turn (Dalje is `signup-next-<step>`), every optional purpose the club asks
# answered "Ne pristajem" (the API's order), to the summary.
PURPOSES=$(curl -s "$API/public/clubs/$SLUG/signup-form" | jq -r '.consents[] | select(.Required == 0) | .Purpose')
cw(){ echo "$(w $1),$(c $1)"; }
fillForm(){ local s p
  s="$(w signup-who-child 30000),$(c signup-who-child),$(w signup-name),$(f signup-name "$1"),$(c signup-next-name),$(w signup-birthDate),$(f signup-birthDate '5.5.2016.'),$(c signup-next-birth)"
  s="$s,$(cw signup-next-sex),$(cw signup-next-oib),$(cw signup-next-address),$(cw signup-rel-mother),$(cw signup-next-group),$(cw signup-next-phone),$(cw signup-next-contacts),$(cw signup-notice),$(cw signup-rules)"
  for p in $PURPOSES; do s="$s,$(cw signup-purpose-$p-no)"; done
  echo "$s,$(cw signup-next-note),$(w signup-summary)"; }
# the TOP level's (or the top screen's) ‹ Natrag: the last in the page (the form's steps are inner levels under it)
backTop(){ echo "{\"eval\":\"([...document.querySelectorAll('[data-testid=header-back]')].pop().click(), true)\",\"as\":\"_\"}"; }
req POST "/clubs/admin/$C/roles/invite" "$ADM" "{\"Email\":\"$(E tren)\",\"Role\":\"coach\",\"GroupIDs\":[$G]}"; expect "the coach gets the role (one club, no active club yet)" 201 '.Result == "added"'
req GET /clubs "$TREN"; expect "the coach has one club and no active club" 200 '(.clubs | length) == 1 and .ActiveClubID == null'

echo "== 3. signed out: only the sign-up form opens"
page "signed out, / /raspored /poruke /clanarine /klub /klub/grupe /p/<code> /djeca and an unknown address all show sign-in at /prijava" \
  "[$(go /),$(w login-email 60000),$(until_ /prijava p1),$(go /raspored),$(w login-email),$(until_ /prijava p2),$(has tab-schedule t2),$(go /poruke),$(w login-email),$(until_ /prijava p3),$(go /clanarine),$(w login-email),$(until_ /prijava p4),$(go /klub),$(w login-email),$(until_ /prijava p5),$(go /klub/grupe),$(w login-email),$(until_ /prijava p6),$(go /p/AB12-CD34),$(w login-email),$(until_ /prijava p7),$(has claim-screen claim),$(go /djeca),$(w login-email),$(until_ /prijava p8),$(go /nema/toga),$(w login-email),$(until_ /prijava p9),$(has footer-home footer),$(has header-back hb)]" \
  '([.p1,.p2,.p3,.p4,.p5,.p6,.p7,.p8,.p9] | all(. == "/prijava")) and (.t2 == false) and (.claim == false) and (.footer == false) and (.hb == false)'
page "/registracija cold-loads the sign-up form; /prijava the sign-in form" \
  "[$(go /registracija),$(w register-email 60000),$(path p1),$(go /prijava),$(w login-email),$(path p2),$(has register-email r2)]" \
  '(.p1 == "/registracija") and (.p2 == "/prijava") and (.r2 == false)'
page "/k/<slug>/upis opens signed out: the club's name, the form, the signed-out hint, no sign-in form; /k/<slug> is the same address" \
  "[$(go /k/$SLUG/upis),$(w signup-screen 60000),$(w signup-club 30000),$(tx signup-club club),$(has signup-signedout hint),$(has login-email login),$(path p1),$(tx signup-signedout send),$(shot signup-signedout),$(go /k/$SLUG),$(w signup-screen),$(until_ /k/$SLUG/upis p2)]" \
  "(.club | test(\"E6 $RUN\")) and (.hint == true) and (.login == false) and (.p1 == \"/k/$SLUG/upis\") and (.send | test(\"otvara prijavu\")) and (.p2 == \"/k/$SLUG/upis\")"

echo "== 4. signed out -> sign-in -> back to the same route"
page "/raspored signed out: sign-in, then Raspored at /raspored" \
  "[$(signInAt /raspored "$(E mama)"),$(w tab-schedule 30000),$(until_ /raspored p),$(tx tab-schedule body),$(has login-email login)]" \
  '(.p == "/raspored") and (.body | test("Tjedan")) and (.login == false)'
page "/clanarine signed out: sign-in, then Članarine (task 12) at /clanarine; Natrag leads to ☰" \
  "[$(signInAt /clanarine "$(E mama)"),$(w fees-screen 30000),$(until_ /clanarine p),$(tx fees-screen body),$(c header-back),$(w menu-screen),$(until_ /izbornik p2)]" \
  '(.p == "/clanarine") and ((.body | test("zadatak 12")) | not) and (.p2 == "/izbornik")'
# task 10 built the claim screen: the address keeps the code, and a made-up code gets the API's refusal (it spends one of
# the account's five wrong codes an hour; api/bin/e2eTask10.sh tests the claim itself).
REFUSED=1 page "/p/<code> signed out: sign-in, then the claim screen (task 10) at /p/<code>" \
  "[$(signInAt /p/ABCDE-23456 "$(E mama)"),$(w claim-screen 30000),$(until_ /p/ABCDE-23456 p),$(tx claim-screen body)]" \
  '(.p == "/p/ABCDE-23456") and ((.body | test("zadatak 10")) | not)'
page "/klub/grupe signed out, a coach with one club and no active club: sign-in, then Grupe at /klub/grupe in that club" \
  "[$(signInAt /klub/grupe "$(E tren)"),$(w tab-groups 30000),$(w klub-bar),$(until_ /klub/grupe p),$(tx klub-bar bar),$(tx tab-groups body)]" \
  "(.p == \"/klub/grupe\") and (.bar | test(\"E6 $RUN\")) and ((.body | test(\"zadatak 8\")) | not)"
req GET /clubs "$TREN"; expect "the server now has that club as the coach's active club" 200 ".ActiveClubID == $C"
REFUSED=1 page "/klub signed out, a parent with no club role: sign-in, then back in 'Moje' at /" \
  "[$(signInAt /klub "$(E mama)"),$(w home-greeting 30000),$(until_ / p),$(has klub-bar bar)]" \
  '(.p == "/") and (.bar == false)'

echo "== 5. the form keeps its text through sign-up"
NEW=$(E nova)
# One browser: type, "Pošalji" -> sign-in -> sign-up -> "Provjerite e-mail" (the test confirms the mailed link below) ...
STEPS1="$(go /k/$SLUG/upis),$(w signup-screen 60000),$(fillForm 'Luka Proba'),$(c signup-send),$(w login-email),$(until_ /prijava p1),$(has header-back hb),$(c login-to-register),$(w register-email),$(until_ /registracija p2),$(f register-name 'Nova Proba'),$(f register-email "$NEW"),$(f register-password "$PW"),$(f register-confirm "$PW"),$(c register-accept-terms),$(c register-accept-privacy),$(c register-submit),$(w dialog-button-0 20000),$BODYTXT,$(c dialog-button-0),$(w login-email)"
# ... and, in the SAME browser, the sign-in after the link was confirmed: back on the form, the text kept.
STEPS2="$(f login-email "$NEW"),$(f login-password "$PW"),$(c login-submit),$(w signup-screen 30000),$(until_ /k/$SLUG/upis p3),$(w signup-summary 30000),$(val signup-name name),$(val signup-birthDate birth),$(has signup-signedout-summary hint),$(tx signup-send send),$(has login-email login),$(shot signup-signedin),$(c signup-send),$(w signup-sent 20000),$(has signup-requests sentList),$(pause 300),{\"eval\":\"history.state?.naterenu?.idx\",\"as\":\"idx\"},$(path p4),$(has login-email login2)"
( for i in $(seq 1 150); do U=$(grep "kind=verify_email links:" "$LOG" | grep -c .); L=$($Q -N -e "SELECT COUNT(*) FROM Users WHERE Email='$NEW'" 2>/dev/null); [ "$L" = 1 ] && break; sleep 0.2; done
  sleep 0.5; UUID=$(lastLink verify_email verifyemail)
  node "$PAGE" "[{\"goto\":\"$SITE/verifyemail/$UUID\"},{\"eval\":\"new Promise(r => setTimeout(r, 2500))\",\"as\":\"_\"},{\"eval\":\"document.body.textContent\",\"as\":\"body\"}]" > /tmp/nt06/verify.json 2>&1 ) &
VERIFIER=$!
page "type, 'Pošalji' -> sign-in over the form (Natrag there) -> sign-up -> 'Provjerite e-mail' -> (link confirmed on the site) -> sign-in -> the form at its address with the text kept, on the form's own history entry (Back does not lead to sign-in again)" \
  "[$STEPS1,$(pause 9000),$STEPS2]" \
  "(.p1 == \"/prijava\") and (.hb == true) and (.p2 == \"/registracija\") and (.body | test(\"e-mail|e-poštu|E-mail\"; \"i\")) and (.p3 == \"/k/$SLUG/upis\") and (.name == \"Luka Proba\") and (.birth == \"5.5.2016.\") and (.hint == false) and (.send | test(\"Pošaljite zahtjev\")) and (.sentList == true) and (.login == false) and (.login2 == false) and (.idx == 0) and (.p4 == \"/k/$SLUG/upis\")"
wait $VERIFIER
[ "$($Q -N -e "SELECT COUNT(*) FROM Users WHERE Email='$NEW' AND Activity = 1" 2>/dev/null)" = 1 ] && ok "the mailed link, opened on the site, confirmed the new account's e-mail" || { STATUS=""; BODY="$(cat /tmp/nt06/verify.json | cut -c1-400)"; no "the mailed verify link on the site"; }
page "the form signed out with Natrag from sign-in: the text is still there, and a reload keeps it" \
  "[$(go /k/$SLUG/upis),$(w signup-screen 60000),$(fillForm 'Ema Proba'),$(c signup-send),$(w login-email),$(backTop),$(w signup-screen),$(until_ /k/$SLUG/upis p1),$(w signup-summary),$(val signup-name n1),$(go /k/$SLUG/upis),$(w signup-screen),$(w signup-summary 30000),$(pause 500),$(val signup-name n2)]" \
  "(.p1 == \"/k/$SLUG/upis\") and (.n1 == \"Ema Proba\") and (.n2 == \"Ema Proba\")"

echo "== 6. signed in: every route cold-loads, and the back button walks back"
REFUSED=1 page "signed in, each address cold-loads its own screen and keeps its address" \
  "[$(signInAt / "$(E mama)"),$(w home-greeting 30000),$(until_ / p0),$(go /raspored),$(w tab-schedule),$(path p1),$(go /poruke),$(w tab-messages),$(path p2),$(go /izbornik),$(w menu-screen),$(path p3),$(go /djeca),$(w children-screen),$(path p4),$(go /klubovi),$(w clubs-screen),$(path p5),$(go /clanarine),$(w fees-screen),$(path p6),$(go /privole),$(w consents-screen),$(path p7),$(go /profil),$(w header-back),$(path p8),$(go /postavke),$(w header-back),$(path p9),$(go /pomoc),$(w header-back),$(path p10),$(go /obavijesti),$(w header-back),$(path p11),$(go /k/$SLUG/upis),$(w signup-screen),$(path p12),$(go /p/ABCDE-23456),$(w claim-screen),$(path p13),$(go /prijava),$(w home-greeting),$(until_ / p14),$(go /nema/toga),$(w home-greeting),$(until_ / p15)]" \
  "([.p0,.p1,.p2,.p3,.p4,.p5,.p6,.p7,.p8,.p9,.p10,.p11,.p12,.p13,.p14,.p15] == [\"/\",\"/raspored\",\"/poruke\",\"/izbornik\",\"/djeca\",\"/klubovi\",\"/clanarine\",\"/privole\",\"/profil\",\"/postavke\",\"/pomoc\",\"/obavijesti\",\"/k/$SLUG/upis\",\"/p/ABCDE-23456\",\"/\",\"/\"])"
page "the back button walks back through tabs and screens, forward goes forward, and the app's own Natrag adds no history" \
  "[$(signInAt / "$(E mama)"),$(w home-greeting 30000),$(c footer-schedule),$(w tab-schedule),$(until_ /raspored a1),$(c footer-you),$(w menu-screen),$(until_ /izbornik a2),$(c menu-children),$(w children-screen),$(until_ /djeca a3),$(hlen h1),$(back),$(until_ /izbornik b1),$(has children-screen cs),$(back),$(until_ /raspored b2),$(w tab-schedule),$(back),$(until_ / b3),$(w home-greeting),{\"eval\":\"history.forward()\",\"as\":\"_\"},$(until_ /raspored f1),$(w tab-schedule),$(c footer-you),$(w menu-screen),$(c menu-fees),$(w fees-screen),$(until_ /clanarine a4),$(hlen h2),$(c header-back),$(until_ /izbornik a5),$(hlen h3)]" \
  '([.a1,.a2,.a3,.b1,.b2,.b3,.f1,.a4,.a5] == ["/raspored","/izbornik","/djeca","/izbornik","/raspored","/","/raspored","/clanarine","/izbornik"]) and (.cs == false) and (.h3 == .h2)'

echo "== 7. a coach in 'Klub' mode at a desktop width"
page "a coach on a laptop (1280x800): /klub is Danas in the club, ☰ lists the coach's rows, a row has its address, Natrag returns" \
  "[{\"size\":[1280,800]},$(signInAt /klub "$(E tren)"),$(w tab-today 30000),$(w klub-bar),$(until_ /klub p1),$(tx klub-bar bar),$(shot klub-desktop-danas 1280 800),$(c footer-groups),$(w tab-groups),$(until_ /klub/grupe p2),$(c footer-clubMessages),$(w tab-clubMessages),$(until_ /klub/poruke p3),$(c footer-you),$(w menu-screen),$(until_ /klub/izbornik p4),$(tx menu-screen menu),$(has menu-kDebtors debtors),$(shot klub-desktop-menu 1280 800),$(c menu-kAttendance),$(w klub-attendance-screen),$(until_ /klub/evidencija p5),$(c header-back),$(until_ /klub/izbornik p6),$(go /klub/dogadaji),$(w klub-events-screen),$(path p7),$(go /),$(w tab-today),$(until_ /klub p8),$(go /raspored),$(w tab-schedule),$(path p9),$(has klub-bar bar2)]" \
  "([.p1,.p2,.p3,.p4,.p5,.p6,.p7,.p8,.p9] == [\"/klub\",\"/klub/grupe\",\"/klub/poruke\",\"/klub/izbornik\",\"/klub/evidencija\",\"/klub/izbornik\",\"/klub/dogadaji\",\"/klub\",\"/raspored\"]) and (.bar | test(\"E6 $RUN\")) and ((.menu | test(\"zadatak 16\")) | not) and ((.menu | test(\"zadatak 17\")) | not) and ((.menu | test(\"zadatak 19\")) | not) and (.menu | test(\"Obavijesti\")) and (.debtors == false) and (.bar2 == false)"

echo "== 8. the get-the-app bar"
page "an iPhone's browser: the bar is over the sign-up form, the form still takes text, ✕ hides it, and a reload keeps it hidden" \
  "[{\"ua\":\"$IPHONE\"},$(go /k/$SLUG/upis),$(w signup-screen 60000),$(w get-app-bar),$(tx get-app-bar bar),$(w signup-who-child 30000),$(c signup-who-child),$(w signup-name),$(f signup-name 'Iva Proba'),$(val signup-name name),$(shot getapp-iphone),{\"eval\":\"(() => { const b = document.querySelector('[data-testid=get-app-bar]').getBoundingClientRect(); const s = document.querySelector('[data-testid=signup-screen]').getBoundingClientRect(); return s.top >= b.bottom - 1; })()\",\"as\":\"below\"},{\"click\":\"[data-testid=get-app-bar] [role=button]\"},$(pause 300),$(has get-app-bar after),$(go /k/$SLUG/upis),$(w signup-screen),$(pause 400),$(has get-app-bar reload),{\"eval\":\"Number(localStorage.getItem('naTerenuApp_getAppBarHiddenUntil')) - Date.now() > 23 * 3600 * 1000\",\"as\":\"day\"}]" \
  '(.bar | test("Na Terenu")) and (.bar | test("Preuzmi")) and (.name == "Iva Proba") and (.below == true) and (.after == false) and (.reload == false) and (.day == true)'
page "an Android phone's browser: the bar shows on sign-in too" \
  "[{\"ua\":\"$ANDROID\"},$(go /),$(w login-email 60000),$(w get-app-bar),$(has get-app-bar bar)]" '.bar == true'
page "a desktop browser: no bar, on the form or on sign-in" \
  "[$(go /k/$SLUG/upis),$(w signup-screen 60000),$(pause 500),$(has get-app-bar b1),$(go /),$(w login-email),$(pause 300),$(has get-app-bar b2)]" '(.b1 == false) and (.b2 == false)'

[ "$($Q -N -e "SELECT COUNT(*) FROM Log4Procedures" 2>/dev/null)" = "0" ] && ok "no stored procedure logged an error" || { STATUS=""; BODY="$($Q -N -e "SELECT * FROM Log4Procedures LIMIT 3")"; no "Log4Procedures has rows"; }

echo "== $PASSES passed, $FAILS failed (screenshots: $SHOTS)"
[ "$FAILS" = 0 ]
