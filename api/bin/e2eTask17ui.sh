#!/bin/bash
# ---------------------------------------------------------------------------
# Task 17 IN HEADLESS CHROME (docs/PLAN.md §4.8; tasks/17-*): ATTENDANCE in the app's web build and the console, on a
# throw-away club (the data made through the API first):
#   the app      the coach's DANAS -> today's training's "📋 Evidencija" -> the sheet: TWO TAPS ("Svi prisutni", Luka
#                absent); then THE NETWORK OFF in the browser, Petar tapped late -> "Nije poslano" on the screen; the network
#                back -> the tap goes by itself, ONCE (one more change, one more request), the banner gone; ☰ › Evidencija
#                with the numbers; the MOTHER sees Luka's numbers on his membership and "not found" for another child;
#   the console  EVIDENCIJA DOLAZAKA: the numbers, a sheet with its change log, the secretary's CORRECTION of an 8-day-old
#                sheet (logged as such), the Excel per group.
#
#   PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh --app --klub -- bash bin/e2eTask17ui.sh
#     (needs app/src/naTerenuApp `npm run build:web` and app/src/naTerenuSrv `npm run build:klub:code` first)
#
# * The CODE PROFILE ONLY, MAIL_SEND=0. Accounts e2e17u-<run>-*@example.com, the club "E17U <run>". Shots in /tmp/nt17/shots.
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
tap(){ node -e 'console.log(new Date(Date.now()+Number(process.argv[1])*1000).toISOString())' -- "${1:-0}"; }
uidOf(){ Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
PW='Proba2026x'
E(){ echo "e2e17u-$RUN-$1@example.com"; }
APP="${APP:-http://localhost:4975}"
KLUB="${KLUB:-http://localhost:4976}"   # the clubs' console (task 75: klub, the board's screens; admin on 4973 is ours)
SHOTS=/tmp/nt17/shots; mkdir -p "$SHOTS"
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
statusOf(){ Q -N -e "SELECT IFNULL(GROUP_CONCAT(CONCAT(Status, IF(Reason <> '', CONCAT(':', Reason), ''))), '-') FROM Attendance WHERE EventID=$1 AND OccurDate='$2' AND MemberID=$3"; }
changesOf(){ Q -N -e "SELECT COUNT(*) FROM AttendanceChanges ch JOIN Attendance a ON a.AttendanceID=ch.AttendanceID WHERE a.EventID=$1 AND a.OccurDate='$2'"; }
putsSince(){ tail -n +"$(($1+1))" "$LOG" | grep -c "router PUT events/:id/attendance"; }
for u in "$APP" "$KLUB"; do curl -s -o /dev/null "$u/" || { echo "ERROR: nothing answers at $u" >&2; exit 1; }; done

echo "== run $RUN  (today $TODAY)"
echo "== 0. an active club (U11 with Luka, Ema, Petar; U13 with Marko), the coach of U11, the secretary; a daily U11 training"
account adm Admin; Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra; PRES=$TOKEN; account taj Tanja Tajnica; TAJ=$TOKEN; account trener Toni Trener; TRENER=$TOKEN
account mama Marta Horvatić; MAMA=$TOKEN; account emama Petra Kovačić; EMAMA=$TOKEN
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E17U $RUN\",\"ShortName\":\"E17U $RUN\",\"Address\":\"Športska 17\",\"PostalCode\":\"42000\",\"City\":\"Varaždin\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"; C=$(j .ClubID)
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"
req POST "/clubs/$C/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$C/seasons" "$TAJ" "{\"Name\":\"$YEAR\",\"StartDate\":\"$((YEAR-1))-01-01\",\"EndDate\":\"$((YEAR+1))-12-31\"}"
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC}"; G11=$(j .GroupID)
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U13\",\"SectionID\":$SEC}"; G13=$(j .GroupID)
req POST "/clubs/$C/places" "$PRES" '{"Name":"Glavni teren","Kind":"field"}'; FIELD=$(j .PlaceID)
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E trener)\",\"Role\":\"coach\",\"GroupIDs\":[$G11]}"
mem(){ req POST "/clubs/$C/members" "$TAJ" "{\"Name\":\"$1\",\"Surname\":\"$2\",\"BirthDate\":\"$3\",\"JoinedDate\":\"$((YEAR-1))-01-10\",\"GroupIDs\":[$4]}"; j .MemberID; }
LUKA=$(mem Luka Horvatić "$((YEAR-10))-05-05" $G11); EMA=$(mem Ema Kovačić "$((YEAR-10))-06-06" $G11); PETAR=$(mem Petar Perić "$((YEAR-10))-07-07" $G11)
MARKO=$(mem Marko Marić "$((YEAR-12))-02-02" $G13)
child(){ req POST /persons/children "$1" "{\"Name\":\"$2\",\"Surname\":\"$3\",\"BirthDate\":\"$4\",\"Relation\":\"mother\"}"; j .PersonID; }
PL=$(child "$MAMA" Luka Horvatić "$((YEAR-10))-05-05"); PE=$(child "$EMAMA" Ema Kovačić "$((YEAR-10))-06-06")
Q -e "UPDATE ClubMembers SET PersonID=$PL WHERE MemberID=$LUKA; UPDATE ClubMembers SET PersonID=$PE WHERE MemberID=$EMA;
      UPDATE Clubs SET Status='active' WHERE ClubID=$C;
      UPDATE MemberGroups SET FromDate='$((YEAR-1))-01-10' WHERE MemberID IN ($LUKA, $EMA, $PETAR, $MARKO);"
req POST "/clubs/$C/events" "$TRENER" "{\"Kind\":\"training\",\"GroupIDs\":[$G11],\"PlaceID\":$FIELD,\"StartLocal\":\"$(day -10) 17:00\",\"EndLocal\":\"$(day -10) 18:30\",\"RepeatDays\":127,\"RepeatUntil\":\"$(day 5)\",\"RsvpOn\":1}"
EV=$(j .EventID); D1=$(day -1); D8=$(day -8)
Q -e "INSERT INTO EventReplies (EventID, OccurDate, MemberID, Answer, Reason, ByLevel, ByUserID, ByName) VALUES ($EV, '$TODAY', $EMA, 'no', 'Prehlada', 'full', $(uidOf emama), 'Petra Kovačić');"
# yesterday's sheet by the coach (the numbers have more than one day); 8 days back the secretary's (she corrects it below)
req PUT "/events/$EV/attendance" "$TRENER" "{\"Date\":\"$D1\",\"AllPresentAt\":\"$(tap -30)\",\"Marks\":[{\"MemberID\":$LUKA,\"Status\":\"late\",\"TappedAt\":\"$(tap -20)\"}]}"
req PUT "/events/$EV/attendance" "$TAJ" "{\"Date\":\"$D8\",\"AllPresentAt\":\"$(tap -30)\",\"Marks\":[]}"
[ "$EV" -gt 0 ] 2>/dev/null && [ "$(Q -N -e "SELECT COUNT(*) FROM Attendance WHERE EventID=$EV AND Kind='member'")" = "6" ] && ok "the club, the people, the coach's daily series; yesterday's and an 8-day-old sheet" || no "setup"

echo "== 1. the app: the coach's DANAS -> the sheet -> TWO TAPS; then THE NETWORK OFF, a tap, 'Nije poslano', the network back"
L0=$(wc -l < "$LOG")
STEPS="$(appIn "/klub" "$(E trener)"),$(w tab-today 40000),$(w "klub-event-$EV-$TODAY-attendance" 30000),$(tx "klub-event-$EV-$TODAY-attendance" chip),$(c "klub-event-$EV-$TODAY-attendance"),$(w attendance-all 30000),$(tx "attendance-player-$EMA-status" emaBefore),$(shot app-sheet-before 390 1100),\
$(c attendance-all),$(until_ "attendance-player-$PETAR-status" 'Prisutan' allDone 15000),$(c "attendance-player-$LUKA-absent"),$(until_ "attendance-player-$LUKA-status" '^✗ Odsutan$' lukaSent 15000),$(until_ attendance-unsent '' noBanner 15000),$(tx attendance-counts counts),$(shot app-sheet-two-taps 390 1100),\
$(net offline),$(pause 400),$(c "attendance-player-$PETAR-late"),$(w attendance-unsent 15000),$(pause 1500),$(tx attendance-unsent unsent),$(tx "attendance-player-$PETAR-status" petarOffline),$(shot app-sheet-offline 390 1100),\
$(net online),$(until_ attendance-unsent '' sentAfterOnline 40000),$(tx "attendance-player-$PETAR-status" petarOnline),$(shot app-sheet-online 390 1100)"
page "the sheet from Danas: Ema suggested excused; 'Svi prisutni' + Luka absent; offline -> 'Nije poslano: 1'; online -> sent by itself" "[$STEPS]" \
  "(.chip | test(\"Evidencija\")) and (.emaBefore | test(\"Ispričan\")) and .allDone and .lukaSent and .noBanner and (.counts | test(\"Prisutni 1 · kasne 0 · ispričani 1 · odsutni 1\")) and (.unsent | test(\"Nije poslano: 1\")) and (.petarOffline | test(\"Kasni · nije poslano\")) and .sentAfterOnline and (.petarOnline | test(\"^⏱ Kasni$\"))" 1
check "in the database: Luka absent, Ema excused (Prehlada, from her RSVP), Petar late -- two changes" "$(statusOf $EV $TODAY $LUKA) $(statusOf $EV $TODAY $EMA) $(statusOf $EV $TODAY $PETAR) $(changesOf $EV $TODAY)" "absent excused:Prehlada late 2"
check "and SENT ONCE: three saves reached the API (Svi prisutni, Luka, Petar's tap after the network came back)" "$(putsSince $L0)" "3"
check "the coach is ticked present by 'Svi prisutni'" "$(Q -N -e "SELECT Status FROM Attendance WHERE EventID=$EV AND OccurDate='$TODAY' AND CoachUserID=$(uidOf trener)")" "present"

echo "== 2. the app: ☰ › Evidencija -- the last 7 days and the numbers"
STEPS="$(appIn "/klub/evidencija" "$(E trener)"),$(w klub-attendance-screen 40000),$(w "klub-attendance-sheet-$EV-$TODAY" 30000),$(w klub-attendance-numbers 30000),$(c klub-attendance-numbers),$(w klub-attendance-period-season 30000),$(c klub-attendance-period-season),$(pause 1500),$(w "klub-attendance-player-$LUKA" 30000),$(tx "klub-attendance-sheet-$EV-$TODAY" today),$(tx "klub-attendance-player-$LUKA" luka),$(tx klub-attendance-groups groups),$(shot app-attendance-list 390 1300)"
page "Evidencija: today's sheet marked (3 of 3), Luka 2 of 3 in the season, U11's line" "[$STEPS]" "(.today | test(\"Evidentirano: 3 od 3\")) and (.luka | test(\"2 od 3\")) and (.groups | test(\"U11\"))"

echo "== 3. the app: the MOTHER sees Luka's attendance on his membership; another child is 'not found'"
STEPS="$(appIn "/klubovi/clanstvo/$LUKA" "$(E mama)"),$(w membership-row-attendance 40000),$(c membership-row-attendance),$(w membership-attendance 20000),$(tx membership-attendance-season season),$(tx membership-attendance block),$(shot app-membership-attendance 390 1300),$(spa "/klubovi/clanstvo/$EMA"),$(w membership-error 30000),$(has membership-attendance block2)"
page "the mother: Luka's season 2 of 3 (67 %), the rows; Ema's membership: an error and no attendance" "[$STEPS]" "(.season | test(\"2 od 3 · 67 %\")) and (.block | test(\"Odsutan\")) and (.block2 == false)"

echo "== 4. the console: EVIDENCIJA DOLAZAKA -- the numbers, a sheet with its changes, the secretary's correction, the Excel"
STEPS="$(srvIn "$(E taj)"),$(spa /club/attendance),$(w attendance-screen 20000),$(f attendance-from "$(day -30)"),$(w "attendance-sheet-$EV-$D8" 20000),$(tx "attendance-player-$LUKA" luka),$(shot srv-attendance 1280 1600),\
$(c "attendance-sheet-$EV-$TODAY"),$(w attendance-detail-changes 20000),$(tx attendance-detail-changes changes),\
$(c "attendance-sheet-$EV-$D8"),$(until_ attendance-detail-changes '' d8open 20000),$(w "attendance-detail-player-$LUKA-status" 20000),$(sel "attendance-detail-player-$LUKA-status" excused),$(w "attendance-detail-player-$LUKA-reason" 10000),$(f "attendance-detail-player-$LUKA-reason" 'Bolest'),$(c "attendance-detail-player-$LUKA-save"),$(w attendance-detail-changes 20000),$(tx attendance-detail-changes corrected),\
$(sel attendance-group "$G11"),$(pause 1200),$(c attendance-export),$(until_ attendance-info 'Preuzeto.*igrača: 3, termina: 3' exported 20000),$(shot srv-attendance-detail 1280 1800)"
page "the secretary: Luka's line, today's change log, the 8-day-old sheet corrected (logged as such), the Excel" "[$STEPS]" \
  "(.luka | test(\"Horvatić\")) and (.changes | test(\"Prisutan → Odsutan\")) and .d8open and (.corrected | test(\"ispravak nakon 7 dana\")) and .exported"
check "the correction is in the log, 8 days after, by the secretary" "$(Q -N -e "SELECT CONCAT(ch.OldStatus, '>', ch.NewStatus, ':', ch.NewReason, ':', ch.AfterDays, ':', ch.ByName) FROM AttendanceChanges ch JOIN Attendance a ON a.AttendanceID=ch.AttendanceID WHERE a.EventID=$EV AND a.OccurDate='$D8'")" "present>excused:Bolest:8:Tanja Tajnica"
check "the export is audited" "$(Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Action='attendance.export' AND TargetID=$C")" "1"

echo
echo "== e2e task 17 (ui): $PASSES passed, $FAILS failed  (shots in $SHOTS)"
[ "$FAILS" = 0 ] || exit 1
