#!/bin/bash
# ---------------------------------------------------------------------------
# Task 75 IN HEADLESS CHROME: the console's two builds -- klub (the clubs' boards, 4976) and admin (ours, 4973) -- and who gets
# into which (PLAN §2.5; app/src/naTerenuSrv/src/providers/AuthProvider.tsx):
#
#   account                            klub (4976)                   admin (4973)
#   president, treasurer, secretary    in                            refused, the new session revoked, a link to klub
#   coach, team manager (no board)     /app-only                     refused, /app-only's words
#   ours (Role 0), on no board         refused, a link to admin      in
#   ours and on a board                in, only their own clubs      in, without the club menu
#   parent, player                     refused, today's words        refused, today's words
#
# and: each login page's words (HR and EN) and the tab's title; the treasurer opens Članarine and Blagajna on klub; an old admin
# /club/members?q=… (and /app-only) lands on the same path and query on klub; a board's session stored on admin from before the
# split is signed out there with the way to klub; our admin opens a club and its support view on admin.
#
#   bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh --srv --klub -- bash bin/e2eTask75ui.sh
#        (the builds first: app/src/naTerenuSrv `npm run build:code` and `npm run build:klub:code`; the API's `npm run build`)
#
# * ON A THROWAWAY DATABASE ONLY: it uses the demo's accounts (NK Primjer's board, a coach, a mother, a player, our admin) with
#   this run's passwords from withScratchDb.sh's SCRATCH_SEED and refuses without it; it adds two accounts of its own
#   (e2e75u-<run>-*@example.com: a team manager of NK Primjer, and an admin of ours who is TK Primjer's secretary) by SQL.
# * Prints PASS / FAIL per check and exits 1 if any failed. Screenshots: /tmp/nt75/shots/.
# ---------------------------------------------------------------------------
source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}
if [ "${ON_SERVER}" = "1" ] || [ "${DEPLOY_ENV}" != "code" ]; then
    echo "ERROR: the end-to-end run is for the local (code) profile only." >&2
    exit 1
fi
if [ -z "${SCRATCH_SEED}" ] || [ ! -f "${SCRATCH_SEED}" ]; then
    echo "ERROR: this run uses the demo's accounts: run it on a throwaway database (bin/withScratchDb.sh -- bin/withLocalServers.sh --srv --klub -- …)." >&2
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
no(){ FAILS=$((FAILS+1)); echo "FAIL  $1  -- got: ${STATUS} $(echo "$BODY" | jq -c 'del(.body)' 2>/dev/null || echo "${BODY:0:900}")"; }
req(){ local m=$1 p=$2 t=$3 b=$4; local out
  if [ -n "$b" ]; then out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H 'Content-Type: application/json' ${t:+-H "Authorization: Bearer $t"} --data "$b")
  else out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" ${t:+-H "Authorization: Bearer $t"}); fi
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"E2E\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
PW='Proba2026x'
E(){ echo "e2e75u-$RUN-$1@example.com"; }
account(){ signup "$(E $1)" "$PW" "$2"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; }
pwOf(){ awk -v e="$1" '$1==e {print $2}' "${SCRATCH_SEED}" | head -1; }
uidOf(){ Q -N -e "SELECT UserID FROM Users WHERE Email='$1'"; }
SRV="${SRV:-http://localhost:4973}"     # our console (admin)
KLUB="${KLUB:-http://localhost:4976}"   # the clubs' console (klub)
SHOTS=/tmp/nt75/shots; mkdir -p "$SHOTS"

page(){ STATUS=web; BODY=$(node "$PAGE" "$2" 2>&1)
  local errs='([.errors[] | select(test("\\[ApiClient\\] HTTP 40[1346]|Failed to load resource") | not)] | length == 0)'
  if [ "$(echo "$BODY" | jq -r "(.ok == true) and $errs and ($3)" 2>/dev/null)" = "true" ]; then ok "$1"; else no "$1"; fi; }
T(){ echo "[data-testid=$1]"; }
w(){ echo "{\"wait\":\"$(T $1)\",\"timeout\":${2:-20000}}"; }
c(){ echo "{\"click\":\"$(T $1)\"}"; }
tx(){ echo "{\"text\":\"$(T $1)\",\"as\":\"$2\"}"; }
has(){ echo "{\"eval\":\"!!document.querySelector('$(T $1)')\",\"as\":\"$2\"}"; }
ev(){ echo "{\"eval\":\"$1\",\"as\":\"$2\"}"; }
pause(){ echo "{\"eval\":\"new Promise(r => setTimeout(r, ${1:-600}))\",\"as\":\"_\"}"; }
go(){ echo "{\"goto\":\"$1\"}"; }
ws(){ echo "{\"wait\":\"$1\",\"timeout\":${2:-20000}}"; }
cs(){ echo "{\"click\":\"$1\"}"; }
shot(){ echo "{\"shot\":\"$SHOTS/$1.png\",\"width\":${2:-1280},\"height\":${3:-900}}"; }
# in BASE EMAIL PASSWORD : the console's sign-in form filled and sent (what follows waits for its answer)
in_(){ echo "{\"size\":[1280,900]},$(go "$1/login"),$(ws '#login-email' 30000),{\"fill\":\"#login-email\",\"value\":\"$2\"},{\"fill\":\"#login-password\",\"value\":\"$3\"},$(cs 'button[type=submit]')"; }
shell(){ echo "$(ws '.sidebar' 30000),$(pause 800)"; }
refused(){ echo "$(w login-error 30000),$(pause 1500)"; }   # the revoke is sent as the refusal shows: give it its moment
# what the page says, read after it settled
PATHNOW=$(ev 'location.origin + location.pathname + location.search' href)
ERR=$(tx login-error err)
STORED=$(ev "localStorage.getItem('naterenusrv_auth_tokens') === null" nothingStored)
CLUBLINKS=$(ev "document.querySelectorAll('.sidebar a[href^=\\\"/club\\\"]').length" clubLinks)
ADMINLINKS=$(ev "document.querySelectorAll('.sidebar a[href^=\\\"/admin\\\"], .sidebar a[href=\\\"/home\\\"]').length" adminLinks)
GOTO_KLUB=$(ev "document.querySelector('[data-testid=login-goto-klub]')?.getAttribute('href') ?? null" toKlub)
GOTO_STAFF=$(ev "document.querySelector('[data-testid=login-goto-staff]')?.getAttribute('href') ?? null" toStaff)
srvSessions(){ Q -N -e "SELECT CONCAT(COUNT(*), '/', COALESCE(SUM(RevokedAt IS NULL), 0)) FROM UserSessions WHERE UserID=$1 AND AppName='srv'"; }

# THE TEXTS, from the files the builds carry
TXT(){ jq -r "$2" "${HOMEDIR}../app/src/assets/i18n/srv/$1.json"; }
KLUB_TITLE=$(TXT HR .klubBrand.title); STAFF_TITLE=$(TXT HR .staffBrand.title)
OURS_GO_ADMIN=$(TXT HR .klubBrand.oursGoAdmin); BOARD_GO_KLUB=$(TXT HR .staffBrand.boardGoKlub); ONLY_OURS=$(TXT HR .staffBrand.onlyOurs)
NOT_ALLOWED=$(TXT HR .shell.notAllowed); APP_ONLY_TITLE=$(TXT HR .appOnly.title)
jqs(){ printf '%s' "$1" | jq -Rs .; }   # a text as a JSON string, for the checks' expressions

echo "== run $RUN"
req GET /check ""; [ "$STATUS" = 200 ] && ok "the API" || no "the API"
for u in "$SRV" "$KLUB"; do curl -s -o /dev/null -w '%{http_code}' "$u/" | grep -q 200 && ok "a console answers on $u" || { BODY="nothing on $u"; no "the consoles' previews (npm run build:code / build:klub:code)"; }; done

echo "== the accounts (the demo's, and two of this run's)"
NK=$(Q -N -e "SELECT ClubID FROM Clubs WHERE Slug='nk-primjer'"); TK=$(Q -N -e "SELECT ClubID FROM Clubs WHERE Slug='tk-primjer'")
TK_NAME=$(Q -N -e "SELECT ShortName FROM Clubs WHERE ClubID=$TK")
PRES=predsjednik@naterenu.test; TREAS=blagajnik@naterenu.test; SEC=tajnik@naterenu.test; COACH=trener1@naterenu.test
MOTHER=mama.horvat@naterenu.test; PLAYER=dino.maric@naterenu.test; ADMIN=admin@naterenu.test
for e in $PRES $TREAS $SEC $COACH $MOTHER $PLAYER $ADMIN; do [ -n "$(pwOf $e)" ] || { echo "ERROR: no demo password for $e in SCRATCH_SEED" >&2; exit 1; }; done
account tm Tea; TM=$(E tm); TM_ID=$(uidOf "$TM")
account ours Olga; OURS=$(E ours); OURS_ID=$(uidOf "$OURS")
Q -e "UPDATE Users SET Role=0 WHERE UserID=$OURS_ID;
      INSERT INTO ClubRoles (ClubID, UserID, Role, FromDate) VALUES ($NK, $TM_ID, 'team_manager', CURDATE()), ($TK, $OURS_ID, 'secretary', CURDATE());"
ROLES=$(Q -N -e "SELECT CONCAT_WS(',',
    (SELECT GROUP_CONCAT(DISTINCT Role) FROM ClubRoles WHERE UserID=(SELECT UserID FROM Users WHERE Email='$PRES') AND Active=1),
    (SELECT COUNT(*) FROM ClubRoles WHERE UserID IN (SELECT UserID FROM Users WHERE Email IN ('$MOTHER','$PLAYER','$ADMIN')) AND Active=1),
    (SELECT Role FROM Users WHERE Email='$ADMIN'),
    (SELECT GROUP_CONCAT(Role) FROM ClubRoles WHERE UserID=(SELECT UserID FROM Users WHERE Email='$COACH') AND Active=1))")
check "the cast: the president's role, the mother / the player / our admin on no board, our admin Role 0, the coach a coach only" "$ROLES" "president,0,0,coach"
[ -n "$TM_ID" ] && [ -n "$OURS_ID" ] && ok "this run's team manager (NK Primjer) and our admin who is $TK_NAME's secretary" || no "this run's accounts"

echo "== the login pages: whose console it is (HR and EN), the tab's title"
page "klub's login: \"$KLUB_TITLE\", the board's line, no way to admin on the page; the tab says it too" \
  "[{\"size\":[1280,900]},$(go "$KLUB/login"),$(w login-klub 30000),{\"text\":\".authcard__title\",\"as\":\"title\"},{\"text\":\".authcard__sub\",\"as\":\"sub\"},$(has login-klub-way way),$(ev document.title doc),$(shot klub-login)]" \
  "(.title == $(jqs "$KLUB_TITLE")) and (.sub == $(jqs "$(TXT HR .klubBrand.login)")) and (.way == false) and (.doc == $(jqs "$KLUB_TITLE"))"
page "admin's login: \"$STAFF_TITLE\", ours only, and the way to klub ($KLUB/login)" \
  "[{\"size\":[1280,900]},$(go "$SRV/login"),$(w login-staff 30000),{\"text\":\".authcard__title\",\"as\":\"title\"},{\"text\":\".authcard__sub\",\"as\":\"sub\"},$(tx login-klub-way way),$(ev "document.querySelector('[data-testid=login-klub-link]')?.getAttribute('href')" link),$(ev document.title doc),$(shot admin-login)]" \
  "(.title == $(jqs "$STAFF_TITLE")) and (.sub == $(jqs "$(TXT HR .staffBrand.login)")) and (.way | startswith($(jqs "$(TXT HR .staffBrand.klubWay)"))) and (.link == \"$KLUB/login\") and (.doc == $(jqs "$STAFF_TITLE"))"
EN_SET="$(ev "localStorage.setItem('naterenusrv_lang', 'en')" _)"
page "in English: \"$(TXT EN .klubBrand.title)\" on klub" \
  "[{\"size\":[1280,900]},$(go "$KLUB/login"),$(w login-klub 30000),$EN_SET,$(go "$KLUB/login"),$(w login-klub 30000),{\"text\":\".authcard__title\",\"as\":\"title\"},{\"text\":\".authcard__sub\",\"as\":\"sub\"},$(ev document.title doc)]" \
  "(.title == $(jqs "$(TXT EN .klubBrand.title)")) and (.sub == $(jqs "$(TXT EN .klubBrand.login)")) and (.doc == $(jqs "$(TXT EN .klubBrand.title)"))"
page "in English: \"$(TXT EN .staffBrand.title)\" on admin, with the way to klub" \
  "[{\"size\":[1280,900]},$(go "$SRV/login"),$(w login-staff 30000),$EN_SET,$(go "$SRV/login"),$(w login-staff 30000),{\"text\":\".authcard__title\",\"as\":\"title\"},{\"text\":\".authcard__sub\",\"as\":\"sub\"},$(tx login-klub-way way),$(ev document.title doc)]" \
  "(.title == $(jqs "$(TXT EN .staffBrand.title)")) and (.sub == $(jqs "$(TXT EN .staffBrand.login)")) and (.way | startswith($(jqs "$(TXT EN .staffBrand.klubWay)"))) and (.doc == $(jqs "$(TXT EN .staffBrand.title)"))"

echo "== klub ($KLUB): the board in, everybody else as the table says"
page "the president: in, Pregled, the brand line \"$KLUB_TITLE\", the club switcher, none of our menu" \
  "[$(in_ "$KLUB" "$PRES" "$(pwOf $PRES)"),$(shell),$(w overview-screen 30000),$PATHNOW,$(tx brand-line brand),$(has club-switcher sw),$ADMINLINKS,$CLUBLINKS,$(shot klub-president)]" \
  "(.href == \"$KLUB/club/overview\") and (.brand == $(jqs "$KLUB_TITLE")) and (.sw == true) and (.adminLinks == 0) and (.clubLinks > 5)"
page "the treasurer: in, opens Članarine (/club/fees) and Blagajna (/club/treasury) from the menu" \
  "[$(in_ "$KLUB" "$TREAS" "$(pwOf $TREAS)"),$(shell),$(cs ".sidebar a[href=\\\"/club/fees\\\"]"),$(w fees-plans-screen 30000),$PATHNOW,$(ev 'location.pathname' p1),$(shot klub-treasurer-fees),$(cs ".sidebar a[href=\\\"/club/treasury\\\"]"),$(w treasury-screen 30000),$(ev 'location.pathname' p2),$(w treasury-balance-cash 30000),$(has treasury-balance-cash cash),$(shot klub-treasurer-treasury)]" \
  "(.p1 == \"/club/fees\") and (.p2 == \"/club/treasury\") and (.cash == true)"
page "the secretary: in, Pregled" \
  "[$(in_ "$KLUB" "$SEC" "$(pwOf $SEC)"),$(shell),$(w overview-screen 30000),$PATHNOW]" \
  "(.href == \"$KLUB/club/overview\")"
for who in coach tm; do
  if [ $who = coach ]; then EM=$COACH; P="$(pwOf $COACH)"; L="a coach"; else EM=$TM; P=$PW; L="a team manager"; fi
  page "$L (no board role): /app-only, \"$APP_ONLY_TITLE\"" \
    "[$(in_ "$KLUB" "$EM" "$P"),$(w app-only 30000),$PATHNOW,$(tx app-only body),$(shot klub-$who)]" \
    "(.href == \"$KLUB/app-only\") and (.body | contains($(jqs "$APP_ONLY_TITLE")))"
done
A_ID=$(uidOf $ADMIN); BEFORE=$(srvSessions $A_ID)
page "our admin on no board: refused, with the way to admin ($SRV/login); nothing stored" \
  "[$(in_ "$KLUB" "$ADMIN" "$(pwOf $ADMIN)"),$(refused),$ERR,$GOTO_STAFF,$PATHNOW,$STORED,$(shot klub-ours-refused)]" \
  "(.err | contains($(jqs "$OURS_GO_ADMIN"))) and (.toStaff == \"$SRV/login\") and (.href == \"$KLUB/login\") and (.nothingStored == true)"
AFTER=$(srvSessions $A_ID)
check "the refused sign-in's session is revoked at once (sessions / active: one more, none active)" "$AFTER" "$(( ${BEFORE%/*} + 1 ))/${BEFORE#*/}"
page "our admin who is $TK_NAME's secretary: in, only that club (the switcher has one option), none of our menu" \
  "[$(in_ "$KLUB" "$OURS" "$PW"),$(shell),$(w overview-screen 30000),$PATHNOW,$(ev "[...document.querySelectorAll('[data-testid=club-switcher] option')].map(o => o.textContent).join('|')" clubs),$ADMINLINKS,$(shot klub-ours-board)]" \
  "(.href == \"$KLUB/club/overview\") and (.clubs | startswith($(jqs "$TK_NAME"))) and (.clubs | contains(\"|\") | not) and (.adminLinks == 0)"
for who in mother player; do
  if [ $who = mother ]; then EM=$MOTHER; L="a parent"; else EM=$PLAYER; L="a player"; fi
  page "$L: refused, today's words, no way elsewhere" \
    "[$(in_ "$KLUB" "$EM" "$(pwOf $EM)"),$(refused),$ERR,$GOTO_STAFF,$GOTO_KLUB,$STORED]" \
    "(.err == $(jqs "$NOT_ALLOWED")) and (.toStaff == null) and (.toKlub == null) and (.nothingStored == true)"
done

echo "== admin ($SRV): ours in, the board sent to klub"
for who in pres treas sec; do
  case $who in pres) EM=$PRES; L="the president";; treas) EM=$TREAS; L="the treasurer";; sec) EM=$SEC; L="the secretary";; esac
  U=$(uidOf $EM); BEFORE=$(srvSessions $U)
  page "$L: refused on admin, with the way to klub ($KLUB/login); nothing stored" \
    "[$(in_ "$SRV" "$EM" "$(pwOf $EM)"),$(refused),$ERR,$GOTO_KLUB,$PATHNOW,$STORED,$(shot admin-$who-refused)]" \
    "(.err | contains($(jqs "$BOARD_GO_KLUB"))) and (.toKlub == \"$KLUB/login\") and (.href == \"$SRV/login\") and (.nothingStored == true)"
  check "$L's new session on admin is revoked (one more, none active)" "$(srvSessions $U)" "$(( ${BEFORE%/*} + 1 ))/${BEFORE#*/}"
done
for who in coach tm; do
  if [ $who = coach ]; then EM=$COACH; P="$(pwOf $COACH)"; L="a coach"; else EM=$TM; P=$PW; L="a team manager"; fi
  page "$L: refused on admin with /app-only's words" \
    "[$(in_ "$SRV" "$EM" "$P"),$(refused),$ERR,$STORED]" \
    "(.err | contains($(jqs "$APP_ONLY_TITLE"))) and (.err | contains($(jqs "$(TXT HR .appOnly.body)"))) and (.nothingStored == true)"
done
page "our admin on no board: in, Klubovi, the brand line \"$STAFF_TITLE\", no club menu" \
  "[$(in_ "$SRV" "$ADMIN" "$(pwOf $ADMIN)"),$(shell),$(w admin-clubs 30000),$PATHNOW,$(tx brand-line brand),$CLUBLINKS,$(has club-switcher sw),$(shot admin-ours)]" \
  "(.href == \"$SRV/admin/clubs\") and (.brand == $(jqs "$STAFF_TITLE")) and (.clubLinks == 0) and (.sw == false)"
page "our admin who is $TK_NAME's secretary: in on admin, without the club menu" \
  "[$(in_ "$SRV" "$OURS" "$PW"),$(shell),$(w admin-clubs 30000),$PATHNOW,$CLUBLINKS,$(has club-switcher sw),$ADMINLINKS]" \
  "(.href == \"$SRV/admin/clubs\") and (.clubLinks == 0) and (.sw == false) and (.adminLinks > 3)"
for who in mother player; do
  if [ $who = mother ]; then EM=$MOTHER; L="a parent"; else EM=$PLAYER; L="a player"; fi
  page "$L: refused on admin, today's words" \
    "[$(in_ "$SRV" "$EM" "$(pwOf $EM)"),$(refused),$ERR,$GOTO_KLUB,$STORED]" \
    "(.err == $(jqs "$NOT_ALLOWED")) and (.toKlub == null) and (.nothingStored == true)"
done

echo "== the old paths, a session from before the split, our admin's support view"
page "an old admin /club/members?q=Horvat lands on klub with the same path and query (the secretary signed in there)" \
  "[$(in_ "$KLUB" "$SEC" "$(pwOf $SEC)"),$(shell),$(go "$SRV/club/members?q=Horvat"),$(ws '[data-testid=members-screen]' 30000),$PATHNOW,$(shot klub-old-path)]" \
  "(.href == \"$KLUB/club/members?q=Horvat\")"
page "an old admin /app-only lands on klub's /app-only (the coach signed in there)" \
  "[$(in_ "$KLUB" "$COACH" "$(pwOf $COACH)"),$(w app-only 30000),$(go "$SRV/app-only"),$(w app-only 30000),$PATHNOW]" \
  "(.href == \"$KLUB/app-only\")"
req POST /login "" "{\"Email\":\"$PRES\",\"Password\":\"$(pwOf $PRES)\",\"DeviceId\":\"e2e75-$RUN-stored\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"srv\"}"
OLD=$(j '.Token // empty'); PRES_ID=$(uidOf $PRES)
EXP=$(( ($(date +%s) + 3600) * 1000 ))
SEED_STORED="$(ev "(localStorage.setItem('naterenusrv_auth_tokens', JSON.stringify({ accessToken: '$OLD', refreshToken: '', expiresAt: $EXP })), localStorage.setItem('naterenusrv_auth_user', JSON.stringify({ userID: $PRES_ID, email: '$PRES', name: 'Demo', surname: 'Predsjednik', role: 2, langID: 5, themeID: null })), true)" _)"
page "a board's session stored on admin from before the split: signed out there, \"$ONLY_OURS\", with the way to klub" \
  "[{\"size\":[1280,900]},$(go "$SRV/login"),$(w login-staff 30000),$SEED_STORED,$(go "$SRV/admin/clubs"),$(refused),$ERR,$GOTO_KLUB,$PATHNOW,$STORED,$(shot admin-stored-board)]" \
  "(.err | startswith($(jqs "$ONLY_OURS"))) and (.toKlub == \"$KLUB/login\") and (.href == \"$SRV/login\") and (.nothingStored == true)"
page "our admin opens NK Primjer from Klubovi, then its support view (read only, audited)" \
  "[$(in_ "$SRV" "$ADMIN" "$(pwOf $ADMIN)"),$(shell),$(w admin-clubs 30000),$(ws "a.table__link[href=\\\"/admin/clubs/$NK\\\"]" 20000),$(cs "a.table__link[href=\\\"/admin/clubs/$NK\\\"]"),$(w admin-club 30000),$(ev 'location.pathname' p1),$(w club-support-link 20000),$(c club-support-link),$(w club-support 30000),$(ev 'location.pathname' p2),$(has club-support-counts counts),$(shot admin-support)]" \
  "(.p1 == \"/admin/clubs/$NK\") and (.p2 == \"/admin/clubs/$NK/support\") and (.counts == true)"
N=$(Q -N -e "SELECT COUNT(*) FROM AdminActions WHERE Action='club.support-view' AND TargetID=$NK" 2>/dev/null || echo 0)
[ "${N:-0}" -ge 1 ] && ok "the support view's opening is in the audit ($N)" || { STATUS=""; BODY="audit rows: $N"; no "the support view's opening in the audit"; }

echo
echo "== $PASSES passed, $FAILS failed (screenshots in $SHOTS)"
[ "$FAILS" = 0 ]
