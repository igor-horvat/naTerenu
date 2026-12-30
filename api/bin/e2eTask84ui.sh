#!/bin/bash
# ---------------------------------------------------------------------------
# The task 84 UI RUN (docs/PLAN.md §4.29): the club's subscription in headless Chrome, on THROW-AWAY active clubs:
#   * our admin: Pretplate -> the list, a club's page, Cijene i postavke, Kraj uvodnog razdoblja; no page widens a phone-wide window;
#   * the clubs' console: the president's Paket kluba; the secretary has no such entry and the address opens nothing;
#   * WITH THE FREE BETA OFF (by SQL, put back at the end) and the club unpaid: the bar on Blagajna, its rows still there;
#   * the app: Klub › Blagajna says "Uređuje se u konzoli kluba", and no price, plan or link to one.
#
#   ONLY ON A THROWAWAY DATABASE (it turns beta_all_free off for a moment):
#   bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh --srv --klub --app -- bash bin/e2eTask84ui.sh
# Screenshots in /tmp/nt84/shots.
# ---------------------------------------------------------------------------
source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}
if [ "${ON_SERVER}" = "1" ] || [ "${DEPLOY_ENV}" != "code" ]; then
    echo "ERROR: the end-to-end run is for the local (code) profile only." >&2
    exit 1
fi
resolveDbCreds || exit 1
[ -n "${SCRATCH_SEED}" ] || { echo "ERROR: run it inside bin/withScratchDb.sh: it turns beta_all_free off for a moment" >&2; exit 1; }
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
E(){ echo "e2e84u-$RUN-$1@example.com"; }
SRV="${SRV:-http://localhost:4973}"    # our console (admin): our admin's screens
APP="${APP:-http://localhost:4975}"
KLUB="${KLUB:-http://localhost:4976}"   # the clubs' console (task 75): the board's screens
SHOTS=/tmp/nt84/shots; mkdir -p "$SHOTS"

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
account sec Sanja Tajnica; PRES_ID=$(uidOf pres); SEC_ID=$(uidOf sec)
appIn(){ echo "$(go "$APP$1"),$(w login-email 60000),$(f login-email "$2"),$(f login-password "$PW"),$(c login-submit)"; }
NAME="E2E84U $RUN"
C=$(Q -N -e "INSERT INTO Clubs (Oib, LegalName, ShortName, Slug, Status, City, PlanID) VALUES (LPAD(RIGHT('$RUN', 10), 11, '6'), 'E2E UI klub $RUN', '$NAME', 'e2e84u-$RUN', 'active', 'Zagreb', 2); SELECT LAST_INSERT_ID();" 2>/dev/null | tail -1)
Q -e "INSERT INTO ClubRoles (ClubID, UserID, Role, FromDate) VALUES ($C, $PRES_ID, 'president', CURDATE()), ($C, $SEC_ID, 'secretary', CURDATE());
      INSERT INTO Seasons (ClubID, Name, StartDate, EndDate, IsCurrent) VALUES ($C, '2026/27', '2026-08-01', '2027-07-31', 1);
      INSERT INTO ClubMembers (ClubID, MemberNo, Name, Surname, BirthDate, JoinedDate, Category) VALUES ($C, 1, 'Iva', 'E2E', '2015-02-02', '2025-09-01', 'active');
      INSERT INTO ClubSubscriptions (ClubID, FreeUntil) VALUES ($C, CURDATE() + INTERVAL 40 DAY);
      INSERT INTO UserSettings (UserID, ActiveClubID) VALUES ($PRES_ID, $C), ($SEC_ID, $C) ON DUPLICATE KEY UPDATE ActiveClubID = $C;" 2>&1 | grep -v Warning
[ -n "$C" ] && ok "a throw-away active club #$C ($NAME)" || no "club"
# 'yes', or what of the PAGE sticks out of the window (a table scrolls in its own box; the clubs' console's shared header, with the club
# picker, is wider than a phone on every page and is not this task's)
wide(){ echo "{\"eval\":\"[...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > window.innerWidth + 1 && !e.closest('.tablewrap, .header')).slice(0, 6).map(e => e.tagName + '.' + e.className).join(' | ') || 'yes'\",\"as\":\"$1\"}"; }
narrow(){ echo "{\"size\":[390,844]},$(pause 500)"; }

echo "== 1. our admin: Pretplate"
page "Pretplate: the list says the club is free, the beta is on" \
  "[$(adminIn "$(E adm)"),$(go "$SRV/admin/subscriptions"),$(w admin-subscriptions 30000),$(pause 1200),$(tx admin-subscriptions list),$(shot admin-list),$(narrow),$(wide fits),$(shot admin-list-phone 390)]" \
  "(.list | test(\"$NAME\")) and (.list | test(\"besplatno\")) and .fits == \"yes\""
page "the club's page: its agreement, its periods, a payment to record" \
  "[$(adminIn "$(E adm)"),$(go "$SRV/admin/subscriptions/$C"),$(w admin-subscription 30000),$(pause 1200),$(tx admin-subscription club),$(shot admin-club 1280 1700),$(narrow),$(wide fits)]" \
  '(.club | test("Dogovor s klubom")) and (.club | test("19,00")) and .fits == "yes"'
page "Cijene i postavke: the proposed list, no IBAN" \
  "[$(adminIn "$(E adm)"),$(go "$SRV/admin/subscriptions/prices"),$(w admin-subscription-prices 30000),$(pause 1200),$(tx admin-subscription-prices prices),$(shot admin-prices 1280 1700),$(narrow),$(wide fits)]" \
  '(.prices | test("29,00")) and (.prices | test("49,00")) and .fits == "yes"'
page "Kraj uvodnog razdoblja: who would lose what" \
  "[$(adminIn "$(E adm)"),$(go "$SRV/admin/subscriptions/switch"),$(w admin-subscription-switch 30000),$(pause 1200),$(tx admin-subscription-switch sw),$(shot admin-switch 1280 1400),$(narrow),$(wide fits)]" \
  '(.sw | test("Tko bi što izgubio")) and .fits == "yes"'

echo "== 2. the clubs' console: Paket kluba"
page "the president: free, what belongs to what, no slip yet, nothing read-only" \
  "[$(srvIn "$(E pres)"),$(go "$KLUB/club/plan"),$(w club-plan 30000),$(pause 1200),$(tx club-plan plan),$(has club-plan-slip-pdf slip),$(shot klub-plan 1280 1500),$(narrow),$(wide fits),$(shot klub-plan-phone 390 1600)]" \
  '(.plan | test("besplatno")) and (.plan | test("Popis članova")) and (.slip | not) and .fits == "yes"'
page "the secretary: no entry in the menu, and the address opens nothing" \
  "[$(srvIn "$(E sec)"),$(go "$KLUB/club/plan"),$(pause 3000),$(has club-plan plan),{\"eval\":\"document.body.innerText\",\"as\":\"all\"}]" \
  '(.plan | not) and (.all | test("Članovi")) and (.all | test("Paket kluba") | not)'

echo "== 3. the beta off, the club unpaid (this throwaway database only)"
Q -e "UPDATE AppConfig SET ConfigValue='2026-01-01' WHERE ConfigKey='subscription_starts_on'; UPDATE AppConfig SET ConfigValue='0' WHERE ConfigKey='beta_all_free';
      UPDATE ClubSubscriptions SET FreeUntil = CURDATE() - INTERVAL 40 DAY WHERE ClubID=$C;"
page "Paket kluba says it: not paid, a part is read-only" \
  "[$(srvIn "$(E pres)"),$(go "$KLUB/club/plan"),$(w club-plan 30000),$(pause 1200),$(tx club-plan plan),$(shot klub-plan-late 1280 1500)]" \
  '(.plan | test("nije plaćeno")) and (.plan | test("samo za čitanje"))'
page "our admin sees what that club would lose: the list fits a phone's width too" \
  "[$(adminIn "$(E adm)"),$(go "$SRV/admin/subscriptions/switch"),$(w plan-loss 30000),$(pause 1200),$(tx plan-loss loss),$(shot admin-switch-loss 1280 1400),$(narrow),$(wide fits)]" \
  "(.loss | test(\"$NAME\")) and .fits == \"yes\""
page "Blagajna opens with the bar on top; Članovi has none" \
  "[$(srvIn "$(E pres)"),$(go "$KLUB/club/treasury"),$(w plan-readonly 30000),$(pause 1200),$(tx plan-readonly bar),$(shot klub-treasury),$(go "$KLUB/club/members"),$(pause 2500),$(has plan-readonly members)]" \
  '(.bar | test("samo za čitanje")) and (.members | not)'
page "THE APP, Klub › Blagajna: 'Uređuje se u konzoli kluba', no price and no link" \
  "[{\"size\":[390,844]},$(appIn /klub/blagajna "$(E pres)"),$(w read-only-treasury 60000),$(tx read-only-treasury note),$(shot app-treasury 390 844)]" \
  '(.note | test("Uređuje se u konzoli kluba")) and (.note | test("€|paket|plati"; "i") | not)'
Q -e "UPDATE AppConfig SET ConfigValue='1' WHERE ConfigKey='beta_all_free'; UPDATE AppConfig SET ConfigValue='2027-09-01' WHERE ConfigKey='subscription_starts_on';"

echo "== $PASSES passed, $FAILS failed (screenshots in $SHOTS)"
[ "$FAILS" = 0 ]
