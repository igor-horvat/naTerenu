#!/bin/bash
# ---------------------------------------------------------------------------
# Task 11 IN THE BROWSER (headless Chrome; docs/PLAN.md §3.3, §2.6): the sign-up form and consents on the three
# front ends, against the local API.
#   the site     /k/<slug> of a club with the page OFF says "not found"; switched on (in the console) it shows the
#                name, the groups that take new members and "Upiši se" -> the form's address; no person on it
#   the console  Upisi -> Obrazac: the secretary opens the form, writes the intro, switches the public page on, saves;
#                Upisi: the request, with the OIB; ODOBRITE into a group; Upisi -> Privole: who has which consent,
#                the revoked one; the member's page lists BOTH ROWS of the revoked purpose
#   the app      /k/<slug>/upis SIGNED OUT is readable (the club, the intro, the questions, the consent texts marked
#                "Nacrt"), one question per screen since task 61; THE GROUPS ARE FILTERED BY THE DATE OF BIRTH; "Pošalji"
#                needs an account and THE TYPED TEXT IS KEPT (back on the summary); signed in it is sent and waits; ☰ -> Privole: the parent REVOKES "social media";
#                a helper sees no consents; a new purpose the club asks shows as MISSING on Početna and is answered;
#                "Klub" mode -> Upisi: the secretary refuses a request with a reason
# (The sign-up path -- a NEW account, the mailed link, back on the form with the text kept, sent -- is e2eTask06.sh.)
#
#   bash bin/e2eTask11ui.sh     # needs: the API (5190), the app's web build's preview (4975: npm run build:web &&
#                               # npm run preview:web), the clubs' console's preview of a CODE build (4976: npm run
#                               # build:klub:code && npm run preview:klub; task 75) and the site's (4974: npm run build:code &&
#                               # npm run preview)
#
# * The CODE PROFILE ONLY. It WRITES to the local database: accounts e2e11u-<run>-*@example.com and one club.
# * Prints PASS / FAIL per check and exits 1 if any failed. Screenshots: /tmp/nt11/shots/.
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
uidOf(){ $Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
PW='Proba2026x'
E(){ echo "e2e11u-$RUN-$1@example.com"; }
APP="${APP:-http://localhost:4975}"
KLUB="${KLUB:-http://localhost:4976}"   # the clubs' console (task 75: klub, the board's screens; admin on 4973 is ours)
SITE="${SITE:-http://localhost:4974}"
SHOTS=/tmp/nt11/shots; mkdir -p "$SHOTS"
SLUG="e11u-$RUN"
Y(){ echo $(( $(date +%Y) - $1 )); }

page(){ STATUS=web; BODY=$(node "$PAGE" "$2" 2>&1)
  local errs='(.errors | length == 0)'
  [ "${REFUSED:-0}" = 1 ] && errs='([.errors[] | select(test("\\[ApiClient\\] HTTP 40[1346]|Failed to load resource") | not)] | length == 0)'
  if [ "$(echo "$BODY" | jq -r "(.ok == true) and $errs and ($3)" 2>/dev/null)" = "true" ]; then ok "$1"; else no "$1"; fi; }
T(){ echo "[data-testid=$1]"; }
w(){ echo "{\"wait\":\"$(T $1)\",\"timeout\":${2:-15000}}"; }
c(){ echo "{\"click\":\"$(T $1)\"}"; }
f(){ echo "{\"fill\":\"$(T $1)\",\"value\":\"$2\"}"; }
# ft TESTID TEXT : types into a TEXTAREA (a multiline field), the way `fill` does for an input
ft(){ echo "{\"eval\":\"(() => { const el = document.querySelector('$(T $1)'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, '$2'); el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()\",\"as\":\"_\"}"; }
# sw TESTID : turns a switch of the app (react-native-web draws a checkbox inside it)
sw(){ echo "{\"click\":\"$(T $1) input\"}"; }
tx(){ echo "{\"text\":\"$(T $1)\",\"as\":\"$2\"}"; }
has(){ echo "{\"eval\":\"!!document.querySelector('$(T $1)')\",\"as\":\"$2\"}"; }
val(){ echo "{\"eval\":\"document.querySelector('$(T $1)')?.value ?? null\",\"as\":\"$2\"}"; }
attr(){ echo "{\"eval\":\"document.querySelector('$(T $1)')?.getAttribute('$2') ?? null\",\"as\":\"$3\"}"; }
count(){ echo "{\"eval\":\"document.querySelectorAll('$1').length\",\"as\":\"$2\"}"; }
pause(){ echo "{\"eval\":\"new Promise(r => setTimeout(r, ${1:-600}))\",\"as\":\"_\"}"; }
go(){ echo "{\"goto\":\"$APP$1\"}"; }
until_(){ echo "{\"eval\":\"new Promise(r => { const t = Date.now(); const i = setInterval(() => { if (location.pathname === '$1' || Date.now() - t > 15000) { clearInterval(i); r(location.pathname); } }, 100); })\",\"as\":\"$2\"}"; }
signInAt(){ echo "$(go "$1"),$(w login-email 60000),$(f login-email "$2"),$(f login-password "$PW"),$(c login-submit)"; }
shot(){ echo "{\"shot\":\"$SHOTS/$1.png\",\"width\":${2:-390},\"height\":${3:-844}}"; }
# Task 61: the sign-up form is one question per screen, each an inner level; the TOP level's ‹ Natrag is the last in the page
backTop(){ echo "{\"eval\":\"([...document.querySelectorAll('[data-testid=header-back]')].pop().click(), true)\",\"as\":\"_\"}"; }
cw(){ echo "$(w $1),$(c $1)"; }
gos(){ echo "{\"goto\":\"$KLUB$1\"}"; }
ws(){ echo "{\"wait\":\"$1\",\"timeout\":${2:-15000}}"; }
cs(){ echo "{\"click\":\"$1\"}"; }
srvIn(){ echo "{\"size\":[1280,900]},$(gos /login),$(ws '#login-email' 30000),{\"fill\":\"#login-email\",\"value\":\"$1\"},{\"fill\":\"#login-password\",\"value\":\"$PW\"},$(cs 'button[type=submit]'),$(ws '.sidebar, [data-testid=club-switcher], nav' 30000),$(pause 600)"; }
spa(){ echo "{\"eval\":\"(history.pushState({}, '', '$1'), window.dispatchEvent(new PopStateEvent('popstate')), true)\",\"as\":\"_\"}"; }
BODYTXT='{"eval":"document.body.textContent","as":"body"}'
for u in "$APP" "$KLUB" "$SITE"; do curl -s -o /dev/null "$u/" || { echo "ERROR: nothing answers at $u" >&2; exit 1; }; done

echo "== run $RUN"
$Q -e "DELETE FROM Log4Procedures" 2>/dev/null

echo "== 0. accounts and an ACTIVE club with three groups; the form is still closed, the page off"
account adm Admin; $Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra; PRES=$TOKEN; account taj Tanja; TAJ=$TOKEN; account mama Marta; MAMA=$TOKEN; account baka Bara; BAKA=$TOKEN; account tata Tomo; TATA=$TOKEN
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E11U $RUN Varaždin\",\"ShortName\":\"E11U $RUN\",\"Address\":\"Igrališna 5\",\"PostalCode\":\"42000\",\"City\":\"Varaždin\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"
C=$(j .ClubID)
$Q -e "UPDATE Clubs SET Slug='$SLUG', Status='active', ContactEmail='klub@example.com' WHERE ClubID=$C"
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"
req POST "/clubs/$C/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$C/seasons" "$TAJ" '{"Name":"2026/27","StartDate":"2026-08-01","EndDate":"2027-07-31"}'
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U9\",\"SectionID\":$SEC,\"BornFrom\":\"$(Y 9)-01-01\",\"BornTo\":\"$(Y 8)-12-31\"}"; G9=$(j .GroupID)
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC,\"BornFrom\":\"$(Y 11)-01-01\",\"BornTo\":\"$(Y 10)-12-31\"}"; G11=$(j .GroupID)
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"Seniori\",\"SectionID\":$SEC,\"BornTo\":\"$(Y 18)-12-31\"}"; GS=$(j .GroupID)
# the questions, the purposes, the rules and the open groups through the API; the form stays CLOSED for the console to open
req PUT "/clubs/$C/signup-form" "$TAJ" "{\"Open\":0,\"Purposes\":[\"photos_internal\",\"social_media\"],\"RulesText\":\"1. Dolazimo na vrijeme.\",\"PublicPage\":0,\"Questions\":[{\"Kind\":\"choice\",\"Label\":\"Veličina dresa\",\"Options\":[\"S\",\"M\",\"L\"],\"Required\":1},{\"Kind\":\"text\",\"Label\":\"Prethodni klub\"}],\"OpenGroupIDs\":[$G9,$G11]}"
expect "a club with two open groups, two questions and a closed form" 200 '.Open == 0'
req GET "/clubs/$C/signup-form" "$TAJ"; QC=$(j '.questions[0].QuestionID'); QT=$(j '.questions[1].QuestionID')
BIRTH="5.5.$(Y 10)."       # fits U11, not U9
BIRTH9="5.5.$(Y 8)."       # fits U9, not U11

echo "== 1. the site: the club's page is OFF -> not found; the app: the form is closed"
REFUSED=1 page "/k/<slug> of a club with the page off: NOT FOUND, noindex, the club's name nowhere" \
  "[{\"goto\":\"$SITE/k/$SLUG\"},$(w club-page-not-found 20000),$BODYTXT,{\"eval\":\"document.querySelector('meta[name=robots]')?.content ?? ''\",\"as\":\"robots\"}]" \
  "(.body | test(\"nije pronađena\")) and ((.body | test(\"E11U $RUN\")) | not) and (.robots | test(\"noindex\"))"
REFUSED=1 page "/k/<slug>/upis while the form is closed: 'the club is not taking sign-ups now', and no form" \
  "[$(go /k/$SLUG/upis),$(w signup-closed 60000),$(has signup-send send),$(has signup-name name)]" '(.send == false) and (.name == false)'

echo "== 2. the console: Upisi -> Obrazac (the secretary)"
STEPS="$(srvIn "$(E taj)"),$(spa /club/signups),$(ws '[data-testid=signups-screen]'),$(ws '[data-testid=signups-screen] .empty, [data-testid=signups-table]'),$(tx signups-screen list),$(c signups-to-form),$(ws '[data-testid=signup-form-screen]'),$(val signup-form-link link),$(val signup-page-link plink)"
STEPS="$STEPS,{\"eval\":\"document.querySelector('[data-testid=signup-form-open]').checked\",\"as\":\"open0\"},{\"eval\":\"document.querySelector('[data-testid=signup-form-page]').checked\",\"as\":\"page0\"},{\"eval\":\"document.querySelectorAll('[data-testid=signup-form-groups] .chip--on').length\",\"as\":\"groupsOn\"},$(count '[data-testid^=signup-form-question-label-]' questions)"
STEPS="$STEPS,{\"eval\":\"[...document.querySelectorAll('[data-testid=signup-form-purposes] input')].map((i) => i.checked ? 1 : 0).join('')\",\"as\":\"purposes\"},$(tx signup-form-screen body)"
STEPS="$STEPS,$(c signup-form-open),$(ft signup-form-intro 'Dobro došli u naš klub!'),$(c signup-form-page),$(pause 200),$(shot srv-signup-form 1280 1600),$(c signup-form-save),$(ws '.notice--success, .notice' 15000),$(pause 800),{\"eval\":\"document.querySelector('[data-testid=signup-form-open]').checked\",\"as\":\"open1\"}"
page "the list is empty; Obrazac shows the links, two open groups, two questions, the purposes with their texts (drafts); the secretary opens the form, writes the intro, switches the page on and saves" "[$STEPS]" \
  "(.list | test(\"Nema zahtjeva\")) and (.link | endswith(\"/k/$SLUG/upis\")) and (.plink | endswith(\"/k/$SLUG\")) and (.open0 == false) and (.page0 == false) and (.groupsOn == 2) and (.questions == 2) and (.purposes == \"101000\") and (.body | test(\"Nacrt\")) and (.body | test(\"Fotografije unutar kluba\")) and (.open1 == true)"
req GET "/clubs/$C/signup-form" "$TAJ"; expect "it is saved: open, the intro, the public page on, the rest untouched" 200 '.form.Open == 1 and .form.IntroText == "Dobro došli u naš klub!" and .club.PublicPage == 1 and (.questions | length) == 2 and .form.Purposes == ["photos_internal","social_media"] and ([.groups[] | select(.TakesNewMembers == 1)] | length) == 2'

echo "== 3. the site: the page is ON"
page "/k/<slug>: the club's name, the two groups that take new members with their years, the contact, 'Upiši se' to the form's address; no person" \
  "[{\"goto\":\"$SITE/k/$SLUG\"},$(w club-page 20000),$(tx club-page-name name),$(tx club-page-groups groups),$(tx club-page-contact contact),$(attr club-page-signup href href),$BODYTXT,{\"eval\":\"document.title\",\"as\":\"title\"},$(shot site-club-page 390 900)]" \
  "(.name == \"E11U $RUN\") and (.groups | test(\"U9\")) and (.groups | test(\"U11\")) and ((.groups | test(\"Seniori\")) | not) and (.contact | test(\"klub@example.com\")) and (.href | endswith(\"/k/$SLUG/upis\")) and ((.body | test(\"Petra|Tanja|E2E\")) | not) and (.title | test(\"E11U $RUN\"))"

echo "== 4. the app: the form SIGNED OUT, the age filter, 'Pošalji' -> sign-in -> back with the text kept -> sent"
# Task 61: one question per screen -- the club and Tko se upisuje?, then each step (a Choice goes on by itself, Dalje is
# `signup-next-<step>`, off with the step's problem above it), the summary; after the sign-in the summary again, everything kept.
STEPS="$(go /k/$SLUG/upis),$(w signup-screen 60000),$(w signup-who-child 30000),$(tx signup-club club),$(tx signup-intro intro),$(has signup-signedout hint),$(has login-email login)"
STEPS="$STEPS,$(c signup-who-child),$(w signup-name),$(f signup-name Luka),$(f signup-surname Horvatić),$(c signup-next-name),$(w signup-birthDate),$(f signup-birthDate "$BIRTH9"),$(c signup-next-birth)"
STEPS="$STEPS,$(cw signup-next-sex),$(cw signup-next-oib),$(w signup-city),$(f signup-city Varaždin),$(c signup-next-address),$(cw signup-rel-mother),$(w signup-groups),$(has signup-group-$G9 g9a),$(has signup-group-$G11 g11a)"
STEPS="$STEPS,$(backTop),$(backTop),$(backTop),$(backTop),$(backTop),$(w signup-step-birth),$(f signup-birthDate "$BIRTH"),$(c signup-next-birth),$(cw signup-next-sex),$(cw signup-next-oib),$(cw signup-next-address),$(cw signup-next-relation)"
STEPS="$STEPS,$(w signup-groups),$(pause 400),$(has signup-group-$G9 g9b),$(has signup-group-$G11 g11b),$(tx signup-groups-hint ghint),$(c signup-group-$G11),$(cw signup-next-phone),$(cw signup-next-contacts)"
STEPS="$STEPS,$(w signup-step-q-$QC),$(tx signup-step-q-$QC e1),$(c "signup-q-$QC-M"),$(w signup-q-$QT),$(f signup-q-$QT 'NK Stari'),$(c signup-next-q-$QT),$(w signup-step-notice),$(tx signup-draft draft),$(tx signup-step-notice e2),$(c signup-notice)"
STEPS="$STEPS,$(cw signup-rules),$(w signup-step-purpose-photos_internal),$(tx signup-step-purpose-photos_internal consents),$(tx signup-text-photos_internal text),$(c signup-purpose-photos_internal-yes),$(cw signup-purpose-social_media-yes),$(cw signup-next-note)"
STEPS="$STEPS,$(w signup-summary),$(tx signup-summary summary),$(shot app-signup-form 390 2600)"
STEPS="$STEPS,$(c signup-send),$(w login-email),$(until_ /prijava p1),$(f login-email "$(E mama)"),$(f login-password "$PW"),$(c login-submit),$(w signup-screen 30000),$(until_ /k/$SLUG/upis p2),$(w signup-summary 30000),$(tx signup-sum-name name),$(tx signup-sum-q-$QT prev),$(has signup-signedout-summary hint2)"
STEPS="$STEPS,$(tx signup-sum-purpose-social_media social),$(c signup-sum-birth),$(pause 300),$(val signup-birthDate birth),$(backTop),$(pause 300),$(c signup-send),$(w signup-sent 20000),$(w signup-requests),$(tx signup-requests mine),$(has signup-name formAfter)"
REFUSED=1 page "signed out the form is readable (the club, the intro, the questions, the consents marked 'Nacrt', a text to read); the date of birth leaves only its group; a required question and the notice are asked for on their steps; sending opens sign-in and comes back to the summary WITH THE TEXT KEPT; it is sent and waits" "[$STEPS]" \
  "(.club | startswith(\"E11U $RUN\")) and (.intro == \"Dobro došli u naš klub!\") and (.hint == true) and (.login == false) and (.e1 | test(\"Veličina dresa\")) and (.e1 | test(\"Odgovorite na obavezno pitanje\")) and (.consents | test(\"Fotografije unutar kluba\")) and (.draft | test(\"nacrt\"; \"i\")) and (.g9a == true) and (.g11a == false) and (.text | test(\"E11U $RUN\")) and (.g9b == false) and (.g11b == true) and (.ghint | test(\"upisano godište\")) and (.e2 | test(\"Obavezno za upis\")) and (.e2 | test(\"Potvrđujem\")) and (.summary | test(\"Veličina dresa\")) and (.p1 == \"/prijava\") and (.p2 == \"/k/$SLUG/upis\") and (.name | test(\"Luka Horvatić\")) and (.birth == \"$BIRTH\") and (.prev | test(\"NK Stari\")) and (.hint2 == false) and (.social | test(\"Pristajem\")) and (.mine | test(\"Čeka odgovor kluba\")) and (.mine | test(\"Luka Horvatić\"))"
req GET "/clubs/$C/signup-requests" "$TAJ"; expect "the request is in the API: open, for U11, from the mother" 200 '.summary.Open == 1 and .requests[0].Name == "Luka" and .requests[0].GroupName == "U11" and .requests[0].ByName == "Marta E2E"'; R1=$(j '.requests[0].RequestID')
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
check "what was signed on the form: the notice, the rules, photos yes, social media yes; from the web app, in Croatian" "$($Q -N -e "SELECT CONCAT(JSON_LENGTH(Consents), '/', (SELECT SUM(j.g) FROM JSON_TABLE(Consents, '\$[*]' COLUMNS (g INT PATH '\$.Given')) j), '/', AppName, '/', Locale) FROM SignupRequests WHERE RequestID=$R1")" "4/4/naterenu/hr"
page "the draft is gone once sent: the form opens empty again (nothing chosen, no name), with the request on its first screen" \
  "[$(signInAt /klubovi "$(E mama)"),$(w clubs-screen 30000),$(go /k/$SLUG/upis),$(w signup-screen 60000),$(w signup-requests 30000),$(c signup-request-$R1),$(w signup-request-status-$R1),$(tx signup-request-status-$R1 st),$(go /k/$SLUG/upis),$(w signup-who-child 60000),$(attr signup-who-child aria-selected chosen),$(c signup-who-child),$(w signup-name),$(val signup-name name)]" '(.name == "") and (.chosen == "false") and (.st | test("Čeka odgovor kluba"))'

echo "== 5. the console: the secretary approves into the group"
STEPS="$(srvIn "$(E taj)"),$(spa /club/signups),$(ws '[data-testid=signups-table]'),$(tx signups-table list),$(c signups-open-$R1),$(ws '[data-testid=signup-request-screen]'),$(tx signup-request-oib oib),$(tx signup-request-consents consents),$(tx signup-request-screen body),$(val signup-decide-group group)"
STEPS="$STEPS,$(shot srv-signup-request 1280 1500),$(c signup-approve),$(ws '[data-testid=signup-approve-ok]'),{\"text\":\".action__asktitle\",\"as\":\"ask\"},$(c signup-approve-ok),$(ws '[data-testid=signup-request-member]' 20000),$(attr signup-request-status data-status st),$(has signup-approve still)"
page "Upisi lists the request; its page shows what the form carried and what was signed; ODOBRITE into U11 -> approved, with the member" "[$STEPS]" \
  "(.list | test(\"Luka Horvatić\")) and (.list | test(\"U11\")) and (.oib == \"—\") and (.consents | test(\"Fotografije unutar kluba\")) and (.body | test(\"Veličina dresa\")) and (.body | test(\"NK Stari\")) and (.group == \"$G11\") and (.ask | test(\"U11\")) and (.st == \"approved\") and (.still == false)"
M1=$($Q -N -e "SELECT MemberID FROM SignupRequests WHERE RequestID=$R1")
check "THE CHILD IS IN THE GROUP, CLAIMED: member no. 1, joined today, in U11, the mother its guardian (full)" "$($Q -N -e "SELECT CONCAT(m.MemberNo, '/', m.JoinedDate = CURDATE(), '/', (SELECT g.Name FROM MemberGroups mg INNER JOIN ClubGroups g ON g.GroupID=mg.GroupID WHERE mg.MemberID=m.MemberID AND mg.ToDate IS NULL), '/', (SELECT CONCAT(gd.Relation, ':', gd.Level) FROM Guardians gd WHERE gd.ChildPersonID=m.PersonID AND gd.AdultUserID=$(uidOf mama) AND gd.EndedAt IS NULL)) FROM ClubMembers m WHERE m.MemberID=$M1")" "1/1/U11/mother:full"

echo "== 6. the app: ☰ -> Privole; the parent REVOKES 'social media'"
STEPS="$(signInAt /privole "$(E mama)"),$(w consents-screen 30000),$(w consents-member-$M1),$(tx consents-member-$M1 row),$(c consents-member-$M1),$(w consents-member-screen),$(until_ /privole/$M1 p),$(w consents-states),$(tx consents-state-social_media s0),$(tx consents-state-notice n0),$(has consents-switch-notice nsw)"
STEPS="$STEPS,$(shot app-consents 390 1700),$(c consents-texts),$(w consents-text-social_media-read),$(c consents-text-social_media-read),$(w consents-text-social_media-read-body),$(tx consents-text-social_media-read-body text),$(go /privole/$M1),$(w consents-switch-social_media 30000),$(c consents-switch-social_media),$(pause 1500),$(tx consents-state-social_media s1),$(tx consents-state-photos_internal ph),$(c consents-history-toggle),$(w consents-history),$(count '[data-testid=consents-history-social_media]' rows)"
page "Privole: the child with its club; each purpose with its state and date; the text can be read; switching 'social media' off shows 'ne' at once, and the history holds BOTH rows" "[$STEPS]" \
  "(.row | test(\"Luka Horvatić\")) and (.row | test(\"E11U $RUN\")) and (.p == \"/privole/$M1\") and (.s0 | test(\"^da\")) and (.n0 | test(\"^da\")) and (.nsw == false) and (.text | test(\"društvenim mrežama\")) and (.s1 | test(\"^ne\")) and (.ph | test(\"^da\")) and (.rows == 2)"
check "both rows are in the table: the consent from the form, untouched, and the revocation from the app" "$($Q -N -e "SELECT GROUP_CONCAT(CONCAT(Given, ':', Source, ':', AppName) ORDER BY ConsentID SEPARATOR ' ') FROM MemberConsents WHERE MemberID=$M1 AND Purpose='social_media'")" "1:signup:naterenu 0:app:naterenu"
$Q -e "INSERT INTO Guardians (ChildPersonID, AdultUserID, Relation, Level, AddedByUserID) SELECT PersonID, $(uidOf baka), 'grandmother', 'helper', $(uidOf mama) FROM ClubMembers WHERE MemberID=$M1"
REFUSED=1 page "a HELPER (the grandmother) has no consents to read or sign: the list is empty, and the child's address is refused" \
  "[$(signInAt /privole "$(E baka)"),$(w consents-screen 30000),$(w consents-empty),$(has consents-member-$M1 row),$(go /privole/$M1),$(w consents-error 30000),$(tx consents-error err),$(has consents-states states)]" \
  '(.row == false) and (.states == false) and (.err | test("roditelj ili skrbnik|skrbnik"; "i"))'
req POST "/members/mine/$M1/consents" "$BAKA" '{"Items":[{"Purpose":"social_media","Given":1}]}'; [ "$STATUS" = 403 ] && echo "$BODY" | grep -q 117302 && ok "and the API refuses her attempt to sign (403, 117302)" || no "helper sign"

echo "== 7. the console: the consents overview, and the member's rows"
STEPS="$(srvIn "$(E taj)"),$(spa /club/signups/consents),$(ws '[data-testid=consents-table]'),$(attr consents-cell-$M1-social_media data-state social),$(attr consents-cell-$M1-photos_internal data-state photos),$(attr consents-cell-$M1-notice data-state notice),$(tx consents-missing-$M1 missing),$(tx consents-members members),$(shot srv-consents 1280 800)"
STEPS="$STEPS,$(spa /club/members/$M1),$(ws '[data-testid=member-consents-table]'),$(count '[data-testid=member-consent-social_media]' rows),{\"eval\":\"[...document.querySelectorAll('[data-testid=member-consent-social_media]')].map((r) => r.dataset.given + r.dataset.current).join(' ')\",\"as\":\"given\"},$(tx member-consents-table table)"
page "Upisi -> Privole: social media 'ne', photos 'da', nothing missing; the member's page lists BOTH ROWS of social media (the revocation holds, above the consent), with who signed" "[$STEPS]" \
  '(.social == "refused") and (.photos == "given") and (.notice == "given") and (.missing == "—") and (.members == "1") and (.rows == 2) and (.given == "01 10") and (.table | test("Marta E2E")) and (.table | test("obrazac za upis")) and (.table | test("aplikacija"))'
STATUS=$(curl -s -o "$SHOTS/privole.xlsx" -w '%{http_code}' "$API/clubs/$C/consents/export" -H "Authorization: Bearer $TAJ"); [ "$STATUS" = 200 ] && [ "$(head -c 2 "$SHOTS/privole.xlsx")" = PK ] && ok "the export is an Excel file" || no "export"

echo "== 8. a purpose the club starts asking is MISSING: Početna says so, and it is answered"
# Task 48: Početna's Treba vas tile -- with one warning it opens that member's Privole itself, with more its page lists them.
req PUT "/clubs/$C/signup-form" "$TAJ" '{"Open":1,"IntroText":"Dobro došli u naš klub!","Purposes":["photos_internal","social_media","live_stream"],"PublicPage":1}'
STEPS="$(signInAt / "$(E mama)"),$(w home-people 30000),{\"wait\":\"[data-testid=home-warnings], [data-testid=home-consents-$M1]\",\"timeout\":20000},{\"eval\":\"(document.querySelector('[data-testid=home-warnings]')?.click(), true)\",\"as\":\"_\"},$(w home-consents-$M1 20000),$(tx home-consents-$M1 card),$(c home-consents-$M1),$(w consents-member-screen),$(until_ /privole/$M1 p),$(w consents-missing),$(tx consents-missing miss),$(c consents-pending-live_stream-yes),$(w consents-save-missing 20000),$(c consents-save-missing),$(pause 1500),$(has consents-missing after),$(tx consents-state-live_stream ls)"
page "Početna: 'Privole za: Luka'; it opens that child's Privole with what is missing; answered, nothing is missing" "[$STEPS]" \
  '(.card | test("Luka")) and (.p == "/privole/'$M1'") and (.miss | test("Prijenos utakmica uživo")) and (.after == false) and (.ls | test("^da"))'

echo "== 9. 'Klub' mode in the app: the secretary refuses a request with a reason"
# Task 63: what was signed is Facts (each purpose and its answer: no colon, the text runs them together), Odbijte zahtjev a row
# under Više -> its own page (the reason typed, Odustani · Odbijte); the testIDs are the old ones.
req POST "/signup/$SLUG/requests" "$TATA" "{\"Who\":\"child\",\"Name\":\"Filip\",\"Surname\":\"Babić\",\"BirthDate\":\"$(Y 9)-03-03\",\"Relation\":\"father\",\"GroupID\":$G9,\"Answers\":[{\"QuestionID\":$QC,\"Value\":\"S\"}],\"Consents\":{\"Notice\":1,\"Rules\":1}}"; R2=$(j .RequestID)
STEPS="{\"size\":[1280,900]},$(signInAt /klub/upisi "$(E taj)"),$(w klub-signups-screen 30000),$(w klub-signup-$R2 20000),$(tx klub-signups-screen list),$(c klub-signup-$R2),$(w klub-signup-screen),$(until_ /klub/upisi/$R2 p),$(w klub-signup-decide),$(tx klub-signup-name name),$(tx klub-signup-consents consents)"
STEPS="$STEPS,$(c klub-signup-refuse),$(w klub-signup-text),$(c klub-signup-text-send),$(w klub-signup-error),$(tx klub-signup-error e),$(ft klub-signup-text 'Grupa U9 je popunjena.'),$(c klub-signup-text-send),$(w klub-signup-note 20000),$(tx klub-signup-note note),$(tx klub-signup-status st),$(has klub-signup-decide decide)"
page "☰ Upisi in 'Klub' mode: the open request; its page; a refusal needs its reason; refused" "[$STEPS]" \
  "(.list | test(\"Filip Babić\")) and (.p == \"/klub/upisi/$R2\") and (.name == \"Filip Babić\") and (.consents | test(\"Fotografije unutar kluba[^a-zA-Z]*ne\")) and (.e | test(\"obrazloženje\"; \"i\")) and (.note | test(\"odbijen\")) and (.st | test(\"Odbijen\")) and (.decide == false)"
req GET /signup/requests "$TATA"; expect "the father sees the refusal and its reason" 200 '.requests[0].Status == "refused" and .requests[0].DecideReason == "Grupa U9 je popunjena."'
page "the father's 'Moji klubovi' shows the request with the club's reason" \
  "[$(signInAt /klubovi "$(E tata)"),$(w clubs-screen 30000),$(w signup-request-$R2 20000),$(c signup-request-$R2),$(w signup-request-status-$R2),$(tx signup-request-status-$R2 st),$(tx signup-request-reason-$R2 reason)]" '(.st | test("Odbijen")) and (.reason | test("Grupa U9 je popunjena."))'
check "no proc failed (Log4Procedures is empty)" "$($Q -N -e "SELECT COUNT(*) FROM Log4Procedures")" 0

echo
echo "== $PASSES passed, $FAILS failed"
[ "$FAILS" = 0 ] || exit 1
