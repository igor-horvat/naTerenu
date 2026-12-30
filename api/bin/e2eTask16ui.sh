#!/bin/bash
# ---------------------------------------------------------------------------
# Task 16 IN HEADLESS CHROME (docs/PLAN.md §4.7, §2.3; tasks/16-*): THE CALENDAR AND RSVP in the app's web build and the
# console, on a throw-away club (the data made through the API first):
#   the app      the mother's RASPORED: Luka's trainings in the week, "Dolazim" in place; the GRANDMOTHER (a helper) answers
#                "Ne dolazim" for Ema with a reason; Početna's "Sljedeći termini"; the coach's DANAS in "Klub" mode with the
#                counts, the event's RSVP list (who answered what), CANCEL WITH ONE TAP (a reason) and the parents told;
#                a NEW EVENT through the form that clashes with another on the same field (saved, with the warning);
#                the roster's RSVP icon;
#   the console  KALENDAR: the club's month, an occurrence's answers, the month PER PLACE.
#
#   PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh --app --klub -- bash bin/e2eTask16ui.sh
#     (needs app/src/naTerenuApp `npm run build:web` and app/src/naTerenuSrv `npm run build:klub:code` first)
#
# * The CODE PROFILE ONLY, MAIL_SEND=0. Accounts e2e16u-<run>-*@example.com, the club "E16U <run>". Shots in /tmp/nt16/shots.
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
E(){ echo "e2e16u-$RUN-$1@example.com"; }
APP="${APP:-http://localhost:4975}"
KLUB="${KLUB:-http://localhost:4976}"   # the clubs' console (task 75: klub, the board's screens; admin on 4973 is ours)
SHOTS=/tmp/nt16/shots; mkdir -p "$SHOTS"
YEAR=$(date +%Y); TODAY=$(date +%Y-%m-%d)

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
shot(){ echo "{\"shot\":\"$SHOTS/$1.png\",\"width\":${2:-390},\"height\":${3:-844}}"; }
ws(){ echo "{\"wait\":\"$1\",\"timeout\":${2:-15000}}"; }
cs(){ echo "{\"click\":\"$1\"}"; }
spa(){ echo "{\"eval\":\"(history.pushState({}, '', '$1'), window.dispatchEvent(new PopStateEvent('popstate')), true)\",\"as\":\"_\"}"; }
# a React-controlled <select>: the native setter, then a bubbling change
sel(){ echo "{\"eval\":\"(() => { const s = document.querySelector('$(T $1)'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, '$2'); s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()\",\"as\":\"_\"}"; }
srvIn(){ echo "{\"size\":[1280,900]},$(go "$KLUB/login"),$(ws '#login-email' 30000),{\"fill\":\"#login-email\",\"value\":\"$1\"},{\"fill\":\"#login-password\",\"value\":\"$PW\"},$(cs 'button[type=submit]'),$(ws '.sidebar, [data-testid=club-switcher], nav' 30000),$(pause 600)"; }
appIn(){ echo "$(go "$APP$1"),$(w login-email 60000),$(f login-email "$2"),$(f login-password "$PW"),$(c login-submit)"; }
for u in "$APP" "$KLUB"; do curl -s -o /dev/null "$u/" || { echo "ERROR: nothing answers at $u" >&2; exit 1; }; done

echo "== run $RUN  (today $TODAY)"
echo "== 0. an active club (U11, U13, a field), a coach, the secretary; Luka (his mother), Ema (her mother, her grandmother as a helper); a weekly U11 series"
account adm Admin; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra; PRES=$TOKEN; account taj Tanja Tajnica; TAJ=$TOKEN; account trener Toni Trener; TRENER=$TOKEN
account mama Marta Horvatić; MAMA=$TOKEN; account emama Petra Kovačić; EMAMA=$TOKEN; account baka Marija Kovačić; BAKA=$TOKEN
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E16U $RUN\",\"ShortName\":\"E16U $RUN\",\"Address\":\"Športska 16\",\"PostalCode\":\"42000\",\"City\":\"Varaždin\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"; C=$(j .ClubID)
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"
req POST "/clubs/$C/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$C/seasons" "$TAJ" "{\"Name\":\"$YEAR\",\"StartDate\":\"$((YEAR-1))-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; G11=$(j .GroupID)
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U13\",\"SectionID\":$SEC}"; G13=$(j .GroupID)
req POST "/clubs/$C/places" "$PRES" '{"Name":"Glavni teren","Kind":"field"}'; FIELD=$(j .PlaceID)
req POST "/clubs/$C/places" "$PRES" '{"Name":"Dvorana","Kind":"hall"}'; HALL=$(j .PlaceID)
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E trener)\",\"Role\":\"coach\",\"GroupIDs\":[$G11]}"
mem(){ req POST "/clubs/$C/members" "$TAJ" "{\"Name\":\"$1\",\"Surname\":\"$2\",\"BirthDate\":\"$3\",\"JoinedDate\":\"$((YEAR-1))-01-10\",\"GroupIDs\":[$4]}"; j .MemberID; }
LUKA=$(mem Luka Horvatić "$((YEAR-10))-05-05" $G11); EMA=$(mem Ema Kovačić "$((YEAR-10))-06-06" $G11)
child(){ req POST /persons/children "$1" "{\"Name\":\"$2\",\"Surname\":\"$3\",\"BirthDate\":\"$4\",\"Relation\":\"mother\"}"; j .PersonID; }
PL=$(child "$MAMA" Luka Horvatić "$((YEAR-10))-05-05"); PE=$(child "$EMAMA" Ema Kovačić "$((YEAR-10))-06-06")
Q -e "UPDATE ClubMembers SET PersonID=$PL WHERE MemberID=$LUKA; UPDATE ClubMembers SET PersonID=$PE WHERE MemberID=$EMA;
      INSERT INTO Guardians (ChildPersonID, AdultUserID, Relation, Level) VALUES ($PE, $(uidOf baka), 'grandmother', 'helper');
      UPDATE Clubs SET Status='active' WHERE ClubID=$C;"
req POST "/clubs/$C/events" "$TRENER" "{\"Kind\":\"training\",\"GroupIDs\":[$G11],\"PlaceID\":$FIELD,\"StartLocal\":\"$(day 1) 17:00\",\"EndLocal\":\"$(day 1) 18:30\",\"RepeatDays\":127,\"RepeatUntil\":\"$(day 30)\",\"RsvpOn\":1,\"RsvpDeadlineHours\":2,\"RsvpReasonNeeded\":1}"
EV=$(j .EventID); D2=$(day 2); D3=$(day 3)
[ "$EV" -gt 0 ] 2>/dev/null && [ -n "$HALL" ] && ok "the club, the people and the coach's series (every day at 17:00, a month)" || no "setup"

echo "== 1. the app: RASPORED (the mother) -- Luka's trainings, 'Dolazim' in place"
STEPS="$(appIn "/raspored" "$(E mama)"),$(w tab-schedule 40000),$(w "event-$EV-$D2-$LUKA" 30000),$(shot app-schedule),$(c "event-$EV-$D2-$LUKA-rsvp-yes"),$(w "event-$EV-$D2-$LUKA-answer" 15000),$(tx "event-$EV-$D2-$LUKA-answer" answer),$(c schedule-view-list),$(pause 500),$(has schedule-day-$D3 listDay)"
page "the mother's Raspored: Luka on D2, 'Dolazim' tapped -> 'Dolazi · Marta Horvatić (roditelj)'; the list view too" "[$STEPS]" "(.answer | test(\"Dolazi\")) and (.answer | test(\"Marta Horvatić\")) and .listDay"
check "the answer is in the database, as the guardian's" "$(Q -N -e "SELECT CONCAT(Answer, ':', ByLevel) FROM EventReplies WHERE EventID=$EV AND OccurDate='$D2' AND MemberID=$LUKA")" "yes:full"

echo "== 2. the app: the GRANDMOTHER (pratnja) answers 'Ne dolazim' for Ema, with a reason (the event asks for one)"
STEPS="$(appIn "/raspored" "$(E baka)"),$(w tab-schedule 40000),$(w "event-$EV-$D2-$EMA" 30000),$(c "event-$EV-$D2-$EMA-rsvp-no"),$(w "event-$EV-$D2-$EMA-rsvp-reason" 10000),$(f "event-$EV-$D2-$EMA-rsvp-reason" 'Prehlada'),$(c "event-$EV-$D2-$EMA-rsvp-send"),$(w "event-$EV-$D2-$EMA-answer" 15000),$(tx "event-$EV-$D2-$EMA-answer" answer),$(shot app-schedule-helper)"
page "the grandmother's Raspored: Ema 'Ne dolazi: Prehlada' (as pratnja)" "[$STEPS]" "(.answer | test(\"Ne dolazi: Prehlada\")) and (.answer | test(\"pratnja\"))"
check "the helper's answer is in the database" "$(Q -N -e "SELECT CONCAT(Answer, ':', ByLevel, ':', Reason) FROM EventReplies WHERE EventID=$EV AND OccurDate='$D2' AND MemberID=$EMA")" "no:helper:Prehlada"

echo "== 3. the app: Početna's 'Sljedeći termini' for the mother"
STEPS="$(appIn "/" "$(E mama)"),$(w home-events 40000),$(tx home-events events)"
page "Početna lists Luka's next trainings with the answer buttons" "[$STEPS]" "(.events | test(\"Trening U11\")) and (.events | test(\"Dolazim\"))"

echo "== 4. the app: the coach's DANAS -- the counts; the event's list; CANCEL WITH ONE TAP"
NOTIF0=$(Q -N -e "SELECT IFNULL(MAX(NotificationID), 0) FROM Notifications")
STEPS="$(appIn "/klub" "$(E trener)"),$(w tab-today 40000),$(w "klub-event-$EV-$D2" 30000),$(tx "klub-event-$EV-$D2" counts),$(shot app-today),$(c "klub-event-$EV-$D2"),$(w event-replies-open 20000),$(c event-replies-open),$(w event-replies 20000),$(tx event-counts sum),$(tx "event-reply-$LUKA" luka),$(tx "event-reply-$EMA" ema),$(shot app-event-replies 390 1100),{\"eval\":\"(document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })), true)\",\"as\":\"_\"},$(w event-cancel 10000),$(c event-cancel),$(w event-cancel-reason 10000),$(f event-cancel-reason 'Teren pod vodom'),$(c event-cancel-next),$(w event-cancel-scope 10000),$(c event-cancel-scope),$(w event-cancel-scope-one 10000),$(c event-cancel-scope-one),$(pause 600),$(c event-cancel-ok),$(w event-done 20000),$(tx event-done done),$(w event-cancelled 15000),$(shot app-event-cancelled 390 1100)"
page "Danas: ✓ 1 · ✗ 1 · ? 0; the list says who answered what; cancelled with one tap, the group told" "[$STEPS]" \
  "(.counts | test(\"1 · ✗ 1 · \\\\? 0\")) and (.luka | test(\"Marta Horvatić\")) and (.ema | test(\"Prehlada\")) and (.ema | test(\"pratnja\")) and (.done | test(\"Obaviješteno: 3\"))"
check "the alerts: Luka's mother, Ema's mother and grandmother" "$(Q -N -e "SELECT GROUP_CONCAT(UserID ORDER BY UserID) FROM Notifications WHERE Type='event_cancelled' AND RefID=$EV AND NotificationID > $NOTIF0")" "$(Q -N -e "SELECT GROUP_CONCAT(UserID ORDER BY UserID) FROM Users WHERE Email IN ('$(E mama)', '$(E emama)', '$(E baka)')")"

echo "== 5. the app: a NEW EVENT through the form -- U11 on the field at 17:30 on D3: saved, with the clash warning"
D3HR="$(echo "$D3" | awk -F- '{printf "%d.%d.%s", $3, $2, $1}')"
# Task 53: one question per screen -- U11 (the coach's only group) is preselected, the form opens on Gdje?; the summary's rows open
# Vrsta, Protivnik, Koji dan? (Drugi dan… typed: klub-event-form-day) and U koliko sati? (the TimeSteps' + by 15 minutes).
STEPS="$(appIn "/klub/dogadaji/novi" "$(E trener)"),$(w klub-event-form 40000),$(w klub-event-form-place-$FIELD 20000),$(c klub-event-form-place-$FIELD),$(w klub-event-form-kind-row 10000),$(c klub-event-form-kind-row),$(w klub-event-form-kind-match 10000),$(c klub-event-form-kind-match),$(pause 300),$(w klub-event-form-opponent-row 10000),$(c klub-event-form-opponent-row),$(w klub-event-form-opponent 10000),$(f klub-event-form-opponent 'NK Zrinski'),$(c klub-event-form-opponent-ok),$(pause 300),$(c klub-event-form-day-row),$(w klub-event-form-day-other 10000),$(c klub-event-form-day-other),$(w klub-event-form-day 10000),$(f klub-event-form-day "$D3HR"),$(c klub-event-form-day-ok),$(pause 300),$(c klub-event-form-time-row),$(w klub-event-form-start-plus 10000),$(c klub-event-form-start-plus),$(c klub-event-form-start-plus),$(c klub-event-form-end-plus),$(c klub-event-form-end-plus),$(c klub-event-form-time-next),$(pause 300),$(c klub-event-form-save),$(w klub-event-clashes 20000),$(tx klub-event-clashes clash),$(shot app-event-form-clash 390 900)"
page "the form saves the match and warns: it overlaps the training on Glavni teren" "[$STEPS]" "(.clash | test(\"Trening U11\")) and (.clash | test(\"Glavni teren\"))"
check "the match is saved with its title from the kind, the group and the opponent" "$(Q -N -e "SELECT Title FROM Events WHERE ClubID=$C AND Kind='match'")" "Utakmica U11 – NK Zrinski"

echo "== 6. the app: the roster's RSVP icon (the group's next event)"
STEPS="$(appIn "/klub/grupe/$G11" "$(E trener)"),$(w roster-screen 40000),$(w roster-next-event 20000),$(tx roster-next-event next),{\"eval\":\"!!document.querySelector('[data-testid^=roster-icons-$LUKA-rsvp-]')\",\"as\":\"icon\"}"
page "the roster names the next event and shows each member's RSVP icon" "[$STEPS]" "(.next | test(\"Trening U11\")) and .icon"

echo "== 7. the console: KALENDAR -- the month, an occurrence's answers, per place"
STEPS="$(srvIn "$(E taj)"),$(spa /club/calendar),$(w calendar-screen 20000),$(w "calendar-event-$EV-$D3" 20000),$(c "calendar-event-$EV-$D3"),$(w calendar-detail 20000),$(pause 800),$(tx calendar-detail detail),$(has "calendar-day-$D2" d2),$(shot srv-calendar 1280 1400),$(sel calendar-place "$HALL"),$(pause 1200),{\"eval\":\"document.querySelectorAll('[data-testid^=calendar-event-]').length\",\"as\":\"inHall\"}"
page "the secretary's Kalendar: the series in the month, D3's detail with the answers; the hall's month is empty" "[$STEPS]" "(.detail | test(\"Glavni teren\")) and (.detail | test(\"Bez odgovora\")) and .d2 and (.inHall == 0)"

echo
echo "== e2e task 16 (ui): $PASSES passed, $FAILS failed  (shots in $SHOTS)"
[ "$FAILS" = 0 ] || exit 1
