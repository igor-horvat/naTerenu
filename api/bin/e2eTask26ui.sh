#!/bin/bash
# ---------------------------------------------------------------------------
# The task 26 UI RUN (docs/PLAN.md §3.1 "When a club leaves", §2.1 our admin's support view): THE CONSOLE in headless Chrome, on a
# THROW-AWAY active club (a season, a group, two members; its president and our admin are throw-away accounts):
#   * the president: Postavke kluba -> "Izvoz i zatvaranje" (the sub-navigation) -> "Izvezite podatke kluba" -> the row turns "Spreman" and
#     "Preuzmite" appears (the worker built it; the screen looked again by itself) -> downloaded;
#   * the president asks to close the club: the reason, the club's name typed, the password -> "Zatraženo, čeka potvrdu";
#   * our admin: Klubovi › the club -> "Zatvaranje i izvozi kluba" -> "Potvrdite zatvaranje" with the password -> closed; "Pregled za podršku"
#     -> the read-only view with its banner, the members WITHOUT an OIB column, the chat as counts; the opening is in the audit.
#
#   PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh --srv --klub -- bash bin/e2eTask26ui.sh     (both console builds: ours on 4973 for our admin, klub's on 4976 for the president)
# Screenshots in /tmp/nt26/shots.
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
uidOf(){ Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
PW='Proba2026x'
E(){ echo "e2e26u-$RUN-$1@example.com"; }
SRV="${SRV:-http://localhost:4973}"    # our console (admin): our admin's screens
KLUB="${KLUB:-http://localhost:4976}"   # the clubs' console (task 75): the board's screens
SHOTS=/tmp/nt26/shots; mkdir -p "$SHOTS"

page(){ STATUS=web; BODY=$(node "$PAGE" "$2" 2>&1)
  local errs='([.errors[] | select(test("\\[ApiClient\\] HTTP 40[1346]|Failed to load resource") | not)] | length == 0)'
  if [ "$(echo "$BODY" | jq -r "(.ok == true) and $errs and ($3)" 2>/dev/null)" = "true" ]; then ok "$1"; else no "$1"; fi; }
T(){ echo "[data-testid=$1]"; }
w(){ echo "{\"wait\":\"$(T $1)\",\"timeout\":${2:-15000}}"; }
c(){ echo "{\"click\":\"$(T $1)\"}"; }
f(){ echo "{\"fill\":\"$(T $1)\",\"value\":\"$2\"}"; }
tx(){ echo "{\"text\":\"$(T $1)\",\"as\":\"$2\"}"; }
has(){ echo "{\"eval\":\"!!document.querySelector('$(T $1)')\",\"as\":\"$2\"}"; }
pause(){ echo "{\"eval\":\"new Promise(r => setTimeout(r, ${1:-600}))\",\"as\":\"_\"}"; }
go(){ echo "{\"goto\":\"$1\"}"; }
shot(){ echo "{\"shot\":\"$SHOTS/$1.png\",\"width\":${2:-1280},\"height\":${3:-1100}}"; }
ws(){ echo "{\"wait\":\"$1\",\"timeout\":${2:-15000}}"; }
cs(){ echo "{\"click\":\"$1\"}"; }
srvIn(){ echo "{\"size\":[1280,900]},$(go "$KLUB/login"),$(ws '#login-email' 30000),{\"fill\":\"#login-email\",\"value\":\"$1\"},{\"fill\":\"#login-password\",\"value\":\"$PW\"},$(cs 'button[type=submit]'),$(ws '.sidebar, [data-testid=club-switcher], nav' 30000),$(pause 600)"; }
adminIn(){ echo "{\"size\":[1280,900]},$(go "$SRV/login"),$(ws '#login-email' 30000),{\"fill\":\"#login-email\",\"value\":\"$1\"},{\"fill\":\"#login-password\",\"value\":\"$PW\"},$(cs 'button[type=submit]'),$(ws '.sidebar, [data-testid=club-switcher], nav' 30000),$(pause 600)"; }
# the confirmation's typed word and the password (ActionButton)
word(){ echo "{\"fill\":\".action__type input[autocomplete=off]\",\"value\":\"$1\"}"; }
pass(){ echo "{\"fill\":\".action__type input[type=password]\",\"value\":\"$PW\"}"; }

echo "== run $RUN"
req GET /check ""; [ "$STATUS" = 200 ] && ok "the API" || no "the API"
curl -s -o /dev/null -w '%{http_code}' "$SRV/" | grep -q 200 && ok "our console on $SRV" || { BODY="no console"; no "our console's preview (npm run build:code && npm run preview)"; }
curl -s -o /dev/null -w '%{http_code}' "$KLUB/" | grep -q 200 && ok "the clubs' console on $KLUB" || { BODY="no console"; no "the clubs' console's preview (npm run build:klub:code && npm run preview:klub)"; }
account pres Petar Predsjednik; account adm Admin Admin; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"
PRES_ID=$(uidOf pres)
NAME="E2E26U $RUN"
C=$(Q -N -e "INSERT INTO Clubs (Oib, LegalName, ShortName, Slug, Status, City) VALUES (LPAD(RIGHT('$RUN', 10), 11, '6'), 'E2E UI klub $RUN', '$NAME', 'e2e26u-$RUN', 'active', 'Zagreb'); SELECT LAST_INSERT_ID();")
Q -e "INSERT INTO ClubRoles (ClubID, UserID, Role, FromDate) VALUES ($C, $PRES_ID, 'president', CURDATE());
      INSERT INTO Seasons (ClubID, Name, StartDate, EndDate, IsCurrent) VALUES ($C, '2026/27', '2026-08-01', '2027-07-31', 1);
      INSERT INTO Sections (ClubID, SportID, Sport) VALUES ($C, (SELECT SportID FROM Sports WHERE Code = 'nogomet'), 'Nogomet');
      INSERT INTO ClubGroups (ClubID, SeasonID, SectionID, Name) SELECT $C, (SELECT SeasonID FROM Seasons WHERE ClubID=$C), (SELECT SectionID FROM Sections WHERE ClubID=$C), 'U11';
      INSERT INTO ClubMembers (ClubID, MemberNo, Name, Surname, BirthDate, JoinedDate, Category) VALUES ($C, 1, 'Iva', 'E2E', '2015-02-02', '2025-09-01', 'active'), ($C, 2, 'Ante', 'E2E', '2016-03-03', '2025-09-01', 'active');
      INSERT INTO UserSettings (UserID, ActiveClubID) VALUES ($PRES_ID, $C) ON DUPLICATE KEY UPDATE ActiveClubID = $C;" 2>&1 | grep -v Warning
[ -n "$C" ] && ok "a throw-away active club #$C ($NAME)" || no "club"

echo "== 1. the president: Postavke kluba -> Izvoz i zatvaranje -> the export"
page "Postavke kluba has the sub-navigation; 'Izvoz i zatvaranje' -> 'Izvezite podatke kluba' -> SPREMAN and 'Preuzmite' (the screen looked again by itself)" \
  "[$(srvIn "$(E pres)"),$(go "$KLUB/club/settings"),$(w settings-nav 30000),$(c settings-nav-export),$(w club-export 20000),$(c export-request),$(pause 800),$(ws '[data-testid^=export-download-]' 45000),$(tx exports-table rows),$(shot srv-club-export)]" \
  '(.rows | test("Spreman")) and (.rows | test("Petar Predsjednik"))'
X=$(Q -N -e "SELECT MAX(ExportID) FROM ClubExports WHERE ClubID=$C")
page "'Preuzmite' downloads it (the API audits the download)" \
  "[$(srvIn "$(E pres)"),$(go "$KLUB/club/settings/export"),$(w export-download-$X 30000),$(c export-download-$X),$(pause 2000),{\"text\":\".notice--success\",\"as\":\"note\"}]" \
  '(.note // "") | test("Preuzeto")'
check "the download is in the audit (club.export-download)" "$(Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Action='club.export-download' AND ActorUserID=$PRES_ID")" "1"

echo "== 2. the president asks to close the club (the reason, the name typed, the password)"
page "'Zatražite zatvaranje kluba' -> asked, waiting for our admin" \
  "[$(srvIn "$(E pres)"),$(go "$KLUB/club/settings/export"),$(w closure-form 30000),$(f close-reason 'Klub prestaje s radom (e2e).'),$(c close-ask),$(pause 500),$(word "$NAME"),$(pass),$(c close-ask-ok),$(w closure-asked 20000),$(tx closure-asked asked),$(shot srv-close-asked)]" \
  '.asked | test("Zatraženo")'
check "the request and its closing export" "$(Q -N -e "SELECT CONCAT(k.Status, '/', x.Kind) FROM ClubClosures k JOIN ClubExports x ON x.ExportID = k.ExportID WHERE k.ClubID=$C")" "asked/closing"

echo "== 3. our admin: the club's page -> confirm the closing (the password) -> the support view"
for _ in $(seq 1 30); do [ "$(Q -N -e "SELECT x.Status FROM ClubClosures k JOIN ClubExports x ON x.ExportID = k.ExportID WHERE k.ClubID=$C")" = "ready" ] && break; sleep 1; done
page "Klubovi › the club: 'Zatvaranje i izvozi kluba' -> 'Potvrdite zatvaranje' with the password -> the club is closed" \
  "[$(adminIn "$(E adm)"),$(go "$SRV/admin/clubs/$C"),$(w club-exit-admin 30000),$(tx club-exit-admin before),$(c club-close-confirm),$(pause 500),$(pass),$(c club-close-confirm-ok),$(pause 2500),$(tx club-exit-admin after),$(shot srv-admin-exit)]" \
  '(.before | test("Zatraženo")) and (.after | test("Klub je zatvoren"))'
check "the club is closed" "$(Q -N -e "SELECT Status FROM Clubs WHERE ClubID=$C")" "closed"
A0=$(Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Action='club.support-view' AND TargetID=$C")
page "'Pregled za podršku': read only, the banner, the members WITHOUT an OIB, the chat as counts" \
  "[$(adminIn "$(E adm)"),$(go "$SRV/admin/clubs/$C"),$(w club-support-link 30000),$(c club-support-link),$(w club-support 20000),$(w support-members 10000),{\"text\":\".notice--info\",\"as\":\"banner\"},$(tx support-members members),$(has support-chat chat),$(shot srv-support 1280 1600)]" \
  '(.banner | test("samo za čitanje")) and (.members | test("Iva")) and (.members | test("[0-9]{11}") | not) and (.members | test("Ima OIB")) and .chat'
check "THE OPENING IS IN THE AUDIT (club.support-view)" "$(Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Action='club.support-view' AND TargetID=$C")" "$((A0 + 1))"
page "the president: the closed club reads, the screen says it is closed" \
  "[$(srvIn "$(E pres)"),$(go "$KLUB/club/settings/export"),$(w closure-closed 30000),{\"text\":\".notice--warning\",\"as\":\"note\"}]" \
  '.note | test("zatvoren")'

echo ""
echo "== $PASSES passed, $FAILS failed (screenshots in $SHOTS)"
[ "$FAILS" = 0 ]
