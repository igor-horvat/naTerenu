#!/bin/bash
# ---------------------------------------------------------------------------
# The task 19 UI RUN (docs/PLAN.md §4.10): A CLUB'S ANNOUNCEMENTS in headless Chrome, on a THROW-AWAY club:
#   * THE CONSOLE, the secretary: Obavijesti -> Nova obavijest -> the audience picker (Grupe -> U11, Roditelji i pratnja) -> the
#     API's count -> Pošaljite -> the announcement's page with "Tko je pročitao" (0 opened);
#   * THE APP'S WEB BUILD, the mother: Poruke -> "Obavijesti (1)" -> the row -> open (the text, the PDF) -> it counts as seen;
#   * THE CONSOLE again: "seen by" shows her as opened, the others "poslano e-poštom"; no e-mail on the page;
#   * the U11 COACH in "Klub" mode: Nova obavijest offers only U11 and no "Uprava" (since task 56 on its Kome? page: the Kome row first);
#   * Početna: an IMPORTANT one (sent through the API) is on top of the mother's Home until she opens it.
#
#   PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh --app --klub -- bash bin/e2eTask19ui.sh   # the code builds on 4976 (klub) / 4975
#
# The CODE PROFILE ONLY. Accounts e2e19u-<run>-*@example.com, the club "E19U <run>". PNGs in /tmp/nt19/shots.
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
# * The CODE PROFILE ONLY, MAIL_SEND=0. Accounts e2e19u-<run>-*@example.com, the club "E18U <run>". Shots in /tmp/nt19/shots.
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
# * The CODE PROFILE ONLY, MAIL_SEND=0. Accounts e2e19u-<run>-*@example.com, the club "E18U <run>". Shots in /tmp/nt19/shots.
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
E(){ echo "e2e19u-$RUN-$1@example.com"; }
APP="${APP:-http://localhost:4975}"
KLUB="${KLUB:-http://localhost:4976}"   # the clubs' console (task 75: klub, the board's screens; admin on 4973 is ours)
SHOTS=/tmp/nt19/shots; mkdir -p "$SHOTS"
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
convOf(){ Q -N -e "SELECT ConversationID FROM Conversations WHERE ClubID=$1 AND SystemKey='$2'"; }
for u in "$APP" "$KLUB"; do curl -s -o /dev/null "$u/" || { echo "ERROR: nothing answers at $u" >&2; exit 1; }; done
printf '%%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%%%EOF\n' > /tmp/nt19/raspored.pdf
TITLE="Roditeljski sastanak $RUN"

echo "== run $RUN  (today $TODAY)"
echo "== 0. an active club: U11 (Luka: mother, a grandmother as pratnja), U13 (Dino's mother); the coaches"
account adm Admin; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra Predsjednica; PRES=$TOKEN; account taj Tanja Tajnica; TAJ=$TOKEN; account trener Toni Trener; TRENER=$TOKEN
account trener13 Iva Trenerica; TRENER13=$TOKEN; account mama Marta Horvatić; MAMA=$TOKEN; TOK_mama=$TOKEN
account baka Marija Horvatić; BAKA=$TOKEN; account dmama Ivana Marić; DMAMA=$TOKEN; TOK_dmama=$TOKEN
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E19U $RUN\",\"ShortName\":\"E19U $RUN\",\"Address\":\"Športska 19\",\"PostalCode\":\"42000\",\"City\":\"Varaždin\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"; C=$(j .ClubID)
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"
req POST "/clubs/$C/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$C/seasons" "$TAJ" "{\"Name\":\"$YEAR\",\"StartDate\":\"$((YEAR-1))-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; G11=$(j .GroupID)
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U13\",\"SectionID\":$SEC}"; G13=$(j .GroupID)
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E trener)\",\"Role\":\"coach\",\"GroupIDs\":[$G11]}"
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E trener13)\",\"Role\":\"coach\",\"GroupIDs\":[$G13]}"
mem(){ req POST "/clubs/$C/members" "$TAJ" "{\"Name\":\"$1\",\"Surname\":\"$2\",\"BirthDate\":\"$3\",\"JoinedDate\":\"$((YEAR-1))-01-10\",\"GroupIDs\":[$4]}"; j .MemberID; }
LUKA=$(mem Luka Horvatić "$((YEAR-10))-05-05" $G11); NOA=$(mem Noa Marić "$((YEAR-12))-03-03" $G13)
Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$C"
claim mama mother $LUKA; claim dmama mother $NOA
PL=$(Q -N -e "SELECT PersonID FROM ClubMembers WHERE MemberID=$LUKA")
Q -e "INSERT INTO Guardians (ChildPersonID, AdultUserID, Relation, Level) VALUES ($PL, $(uidOf baka), 'grandmother', 'helper');"
[ "$LUKA" -gt 0 ] 2>/dev/null && ok "the club and its people" || no "setup"

echo "== 1. THE CONSOLE, the secretary: Nova obavijest -> the picker -> Pošaljite"
STEPS="$(srvIn "$(E taj)"),$(go "$KLUB/club/announcements"),$(w announcements-screen 30000),$(c announcements-new),$(w announcement-form-screen 20000),\
$(f announcement-form-title "$TITLE"),$(f announcement-form-body "U ponedjeljak u 18:30."),{\"upload\":\"[data-testid=announcement-form-files]\",\"files\":[\"/tmp/nt19/raspored.pdf\"]},\
$(c announcement-form-scope-groups),$(c "announcement-form-group-$G11"),$(w announcement-form-preview 20000),$(pause 900),\
{\"eval\":\"document.querySelector('[data-testid=announcement-form-preview]').getAttribute('data-people')\",\"as\":\"people\"},$(has announcement-form-ToBoard board),\
$(shot srv-form 1280 1100),$(c announcement-form-send),$(w announcement-form-send-ok 10000),$(c announcement-form-send-ok),$(w announcement-screen 20000),\
$(w announcement-seen-counts 20000),$(tx announcement-seen-counts counts),$(tx announcement-body body),$(shot srv-sent 1280 1100)"
page "the picker: U11's parents and pratnja = 2 people (the mother, the grandmother), 'Uprava' offered to the board; sent -> 0 opened" "[$STEPS]" \
  "(.people == \"2\") and (.board == true) and (.counts | test(\"Otvorilo 0 od 2\")) and (.body | test(\"18:30\"))"
A1=$(Q -N -e "SELECT MAX(AnnouncementID) FROM ClubAnnouncements WHERE ClubID=$C")
check "it is stored with its PDF, to U11" "$(Q -N -e "SELECT CONCAT(a.Title, '|', (SELECT COUNT(*) FROM ClubAnnouncementFiles f WHERE f.AnnouncementID=a.AnnouncementID), '|', (SELECT GROUP_CONCAT(t.RefID) FROM ClubAnnouncementTargets t WHERE t.AnnouncementID=a.AnnouncementID)) FROM ClubAnnouncements a WHERE a.AnnouncementID=$A1")" "$TITLE|1|$G11"

echo "== 2. THE APP, the mother: Poruke -> Obavijesti (1) -> open"
STEPS="$(appIn "/poruke" "$(E mama)"),$(w tab-messages 40000),$(w messages-segment-announcements 30000),$(until_ messages-segment-announcements '\\(1\\)' seg1 30000),$(c messages-segment-announcements),\
$(w "ann-row-$A1" 30000),$(tx "ann-row-$A1" row),$(shot app-list 390 900),$(c "ann-row-$A1"),$(w announcement-body 30000),$(tx announcement-body body),$(has "announcement-file-$(Q -N -e "SELECT FileID FROM ClubAnnouncementFiles WHERE AnnouncementID=$A1")" file),$(pause 1500),$(shot app-open 390 900)"
page "the mother: 'Obavijesti (1)', the row, the text and the PDF; opening it counts" "[$STEPS]" "(.seg1 == true) and (.row | test(\"Roditeljski sastanak\")) and (.body | test(\"18:30\")) and (.file == true)"
check "the API counted her open" "$(Q -N -e "SELECT IF(SeenAt IS NULL, 'no', 'yes') FROM ClubAnnouncementRecipients WHERE AnnouncementID=$A1 AND UserID=$(uidOf mama)")" "yes"

echo "== 3. THE CONSOLE: \"seen by\" shows her"
STEPS="$(srvIn "$(E taj)"),$(go "$KLUB/club/announcements/$A1"),$(w announcement-seen-table 30000),$(tx announcement-seen-counts counts),$(tx announcement-seen-table table),\
{\"eval\":\"document.body.innerText.includes('$(E mama)') || document.body.innerText.includes('$(E baka)')\",\"as\":\"email\"},$(shot srv-seen 1280 1000)"
page "Tko je pročitao: 'Otvorilo 1 od 2', Marta Horvatić (mama · Luka) opened, the grandmother 'nije otvoreno'; no recipient's e-mail on the page (the sidebar shows the secretary's own)" "[$STEPS]" \
  "(.counts | test(\"Otvorilo 1 od 2\")) and (.table | test(\"Marta Horvatić\")) and (.table | test(\"mama · Luka\")) and (.table | test(\"pratnja\")) and (.email == false)"

echo "== 4. THE U11 COACH in \"Klub\" mode: only U11, never the board (the Kome row -> Kome?, task 56)"
STEPS="$(appIn "/klub/obavijesti/nova" "$(E trener)"),$(w klub-announcement-form 40000),$(w klub-announcement-audience 30000),$(c klub-announcement-audience),$(w "klub-announcement-group-$G11" 30000),$(has "klub-announcement-group-$G13" u13),\
$(has klub-announcement-ToBoard board),$(has klub-announcement-scope-club club),$(shot app-coach-form 390 1000)"
page "the coach's form: U11 only, no 'Uprava', no whole-club scope" "[$STEPS]" "(.u13 == false) and (.board == false) and (.club == false)"

echo "== 5. Početna: an important one stays on top until opened"
curl -s -o /dev/null -X POST "$API/clubs/$C/announcements" -H "Authorization: Bearer $TAJ" -F "Title=Važno $RUN" -F "Body=Trening otkazan." -F "Scope=groups" -F "GroupIDs=$G11" -F "ToParents=1" -F "Important=1"
A2=$(Q -N -e "SELECT MAX(AnnouncementID) FROM ClubAnnouncements WHERE ClubID=$C")
STEPS="$(appIn "/" "$(E mama)"),$(w home-announcements 40000),$(tx "home-ann-$A2" first),{\"eval\":\"document.querySelector('[data-testid^=home-ann-]').getAttribute('data-testid')\",\"as\":\"top\"},$(shot app-home 390 1000)"
page "the important one is the first row of Početna's announcements" "[$STEPS]" "(.top == \"home-ann-$A2\") and (.first | test(\"Važno\"))"

echo
echo "== $PASSES passed, $FAILS failed (run $RUN; screenshots in $SHOTS)"
[ "$FAILS" -eq 0 ]
