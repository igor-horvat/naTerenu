#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END RUN of task 04 (docs/PLAN.md §1.5, §2.6, §3.2; tasks/04-*): THE SITE'S PAGES IN A
# REAL BROWSER (headless Chrome, app/bin/webPage.mjs) against the local API.
#   - every route cold-loads: the landing (hr, en), the four legal drafts with "Nacrt", the
#     the club's page /k/<slug> (task 11; here: 'not found') and the slip by link /u/<token> (task 13; here: an unknown one), noindex on the token pages;
#   - /invite/<token> for a CLUB ROLE: our admin's club invites its president, the president
#     invites a new e-mail as treasurer -> the link from the log -> the page shows the club and
#     the role -> a name and a password -> that user signs in and has the role;
#   - /invite/<token> for a GUARDIAN LINK: a mother invites the father to two children and a
#     grandmother as a helper to one -> the page shows who invites, the children, as what;
#   - a used, a revoked and an expired invitation say so; an address with an account is told to
#     sign in;
#   - /verifyemail/<uuid> and /newpassword/<uuid>.
#
#   bash bin/e2eTask04.sh                     # the API on 5190 (npm run start:dev) AND the site:
#                                             #   cd app/src/naTerenuWeb && npm run build:code && npm run preview   (4974)
#   WEB=http://localhost:5974 bash bin/e2eTask04.sh     # against `npm run dev` instead
#
# * The CODE PROFILE ONLY, and only with MAIL_SEND=0: it reads the mailed links from the API's
#   log (as bin/e2eTask02.sh, whose helpers these are).
# * It WRITES to the local database: accounts e2e4-<run>-*@example.com (one made our admin by
#   SQL), one club "E4 <run>", two children. Run it on a scratch or demo database.
# * The invitation routes are throttled per address (30 reads, 10 writes a minute): a second run
#   within a minute may see 429s; wait a minute.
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
WEB="${WEB:-http://localhost:4974}"
PAGE="${HOMEDIR}../app/bin/webPage.mjs"
RUN=$(date +%s)
FAILS=0; PASSES=0
ok(){ PASSES=$((PASSES+1)); echo "PASS  $1"; }
no(){ FAILS=$((FAILS+1)); echo "FAIL  $1  -- got: ${STATUS} ${BODY:0:400}"; }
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
PW='Proba2026x'; PW2='Nova2026yz'
E(){ echo "e2e4-$RUN-$1@example.com"; }

# page NAME STEPS-JSON JQ-FILTER : runs the steps in a fresh browser; the filter must be true and the page must log no error.
# REFUSED=1 page ... : the API is EXPECTED to refuse (a dead link): the code profile's debug line "[ApiClient] HTTP 406"
# and the browser's own "Failed to load resource" are then not errors. Anything else still is.
page(){ STATUS=web; BODY=$(node "$PAGE" "$2" 2>&1)
  local errs='(.errors | length == 0)'
  [ "${REFUSED:-0}" = 1 ] && errs='([.errors[] | select(test("\\[ApiClient\\] HTTP 40[46]|Failed to load resource") | not)] | length == 0)'
  if [ "$(echo "$BODY" | jq -r "(.ok == true) and $errs and ($3)" 2>/dev/null)" = "true" ]; then ok "$1"; else no "$1"; fi; }
# What an invitation page shows once it has loaded (any state).
SHOWN='{"text":"[data-testid=invite-title]","as":"title"},{"text":"[data-testid=invite-club]","as":"club"},{"text":"[data-testid=invite-role]","as":"role"},{"text":"[data-testid=invite-children]","as":"children"},{"text":"[data-testid=invite-relation]","as":"relation"},{"text":"[data-testid=invite-level]","as":"level"},{"text":"[data-testid=invite-from]","as":"from"},{"text":"[data-testid=invite-email]","as":"email"},{"eval":"document.querySelector(\"meta[name=robots]\")?.content ?? \"\"","as":"robots"},{"eval":"document.title","as":"docTitle"}'
# openInvite TOKEN : load the page and wait for the form.
openInvite(){ echo "[{\"goto\":\"$WEB/invite/$1\"},{\"wait\":\"[data-testid=invite-form]\"},$SHOWN]"; }
# takeInvite TOKEN NAME : load, fill the form (name, password twice, both consents), send, wait for "ready".
takeInvite(){ echo "[{\"goto\":\"$WEB/invite/$1\"},{\"wait\":\"[data-testid=invite-form]\"},$SHOWN,{\"fill\":\"#inv-name\",\"value\":\"$2\"},{\"fill\":\"#inv-surname\",\"value\":\"E2E\"},{\"fill\":\"#inv-password\",\"value\":\"$PW\"},{\"fill\":\"#inv-confirm\",\"value\":\"$PW\"},{\"check\":\"#inv-privacy\"},{\"check\":\"#inv-terms\"},{\"click\":\"[data-testid=invite-form] button[type=submit]\"},{\"wait\":\"[data-testid=invite-ready]\",\"timeout\":10000},{\"text\":\"[data-testid=invite-ready]\",\"as\":\"ready\"},{\"eval\":\"[...document.querySelectorAll('.stores button, .stores a')].length\",\"as\":\"stores\"},{\"eval\":\"[...document.querySelectorAll('a.btn')].map(a => a.getAttribute('href')).join(' ')\",\"as\":\"links\"}]"; }
# stateOf PATH TESTID : load and wait for a state card.
stateOf(){ echo "[{\"goto\":\"$WEB$1\"},{\"wait\":\"[data-testid=$2]\"},{\"text\":\"[data-testid=$2] .authcard__title\",\"as\":\"title\"},{\"eval\":\"document.querySelector(\\\"meta[name=robots]\\\")?.content ?? \\\"\\\"\",\"as\":\"robots\"}]"; }

echo "== run $RUN (site: $WEB)"
$Q -e "DELETE FROM Log4Procedures" 2>/dev/null
req GET /check ""; expect "the API answers (GET /check)" 200
[ "$(curl -s -o /dev/null -w '%{http_code}' "$WEB/")" = 200 ] && ok "the site answers ($WEB)" || { STATUS=""; BODY=""; no "the site does not answer at $WEB (npm run preview)"; echo "== $PASSES passed, $FAILS failed"; exit 1; }

echo "== 1. every route cold-loads"
TEXT='{"eval":"document.body.innerText","as":"body"},{"eval":"document.title","as":"docTitle"},{"eval":"document.querySelector(\"meta[name=robots]\")?.content ?? \"\"","as":"robots"}'
CLEAN='(.body | test("\\{\\{|web\\.[a-z]+\\.") | not)'
page "/ : the landing for club boards, in Croatian, with 'Prijavite klub' (the club request in the app's web build)" "[{\"goto\":\"$WEB/\"},{\"wait\":\"[data-testid=club-request]\"},{\"text\":\"[data-testid=club-request]\",\"as\":\"cta\"},{\"eval\":\"document.querySelector('[data-testid=club-request]').getAttribute('href')\",\"as\":\"href\"},{\"text\":\".hero__title\",\"as\":\"h1\"},{\"eval\":\"document.querySelectorAll('.tile').length\",\"as\":\"tiles\"},$TEXT]" \
  "(.cta == \"Prijavite klub\") and (.href | endswith(\"/prijava-kluba\")) and (.h1 | length > 5) and (.tiles == 6) and (.docTitle | startswith(\"Na Terenu\")) and $CLEAN and (.body | test(\"€|EUR\") | not)"
page "/?lang=en : the landing in English" "[{\"goto\":\"$WEB/?lang=en\"},{\"wait\":\"[data-testid=club-request]\"},{\"text\":\"[data-testid=club-request]\",\"as\":\"cta\"},{\"eval\":\"document.documentElement.lang\",\"as\":\"lang\"},$TEXT]" \
  "(.cta == \"Register your club\") and (.lang == \"en\") and $CLEAN"
# Task 27 filled the cookie notice's list (every key the app, its web build and the console keep): cookies has nothing left in
# [...] -- it is still a draft (the lawyer has not read it) and must name what it lists; the other three still have [...] to fill.
for p in terms privacy cookies dpa; do
  if [ "$p" = cookies ]; then LEFT='(.body | test("attendance-outbox")) and (.body | test("naterenusrv_auth_tokens"))'; else LEFT='(.body | test("\\["))'; fi
  page "/$p : a legal draft, marked 'Nacrt'$([ "$p" = cookies ] && echo ", the full list of what is kept" || echo ", its [...] left to fill")" "[{\"goto\":\"$WEB/$p\"},{\"wait\":\"[data-testid=draft-mark]\"},{\"text\":\"[data-testid=draft-mark]\",\"as\":\"draft\"},{\"text\":\".prose__updated\",\"as\":\"updated\"},{\"eval\":\"document.querySelectorAll('.prose section').length\",\"as\":\"sections\"},{\"eval\":\"document.querySelectorAll('.prose li').length\",\"as\":\"bullets\"},$TEXT]" \
    "(.draft | startswith(\"Nacrt\")) and (.updated | test(\"2026\")) and (.sections >= 6) and (.bullets >= 3) and $LEFT and $CLEAN"
done
page "/dpa?lang=en : the DPA summary in English, marked 'Draft'" "[{\"goto\":\"$WEB/dpa?lang=en\"},{\"wait\":\"[data-testid=draft-mark]\"},{\"text\":\"[data-testid=draft-mark]\",\"as\":\"draft\"},$TEXT]" "(.draft | startswith(\"Draft\")) and $CLEAN"
# Task 11 built the page: a club whose public page is off (the default) and a slug nobody has are both "not found", noindex.
REFUSED=1 page "/k/<slug> : a club's page that is off or unknown says 'not found' (task 11)" "[{\"goto\":\"$WEB/k/nema-takvog-kluba-e2e\"},{\"wait\":\"[data-testid=club-page-not-found]\"},$TEXT]" "$CLEAN and (.robots | test(\"noindex\"))"
REFUSED=1 page "/u/<token> : an unknown slip link is 'not found' (task 13), noindex, a title that names nobody" "[{\"goto\":\"$WEB/u/11111111-2222-4333-8444-555555555555\"},{\"wait\":\"[data-testid=slip-not-found]\"},$TEXT]" "$CLEAN and (.robots | test(\"noindex\")) and (.docTitle | test(\"Uplatnica\"))"
page "an unknown path lands on the landing" "[{\"goto\":\"$WEB/nema-takve-stranice\"},{\"wait\":\"[data-testid=club-request]\"},{\"eval\":\"location.pathname\",\"as\":\"path\"}]" '.path == "/"'
page "/invite/<not a token> says the link is invalid, without asking the API" "$(stateOf /invite/nije-token invite-invalid)" '(.title | length > 3) and (.robots | test("noindex"))'
page "/verifyemail/<not a uuid> says so" "[{\"goto\":\"$WEB/verifyemail/x\"},{\"wait\":\".authcard__icon\"},{\"text\":\".authcard__title\",\"as\":\"title\"}]" '.title == "Neispravna poveznica"'
page "/newpassword/<not a uuid> says so" "[{\"goto\":\"$WEB/newpassword/x\"},{\"wait\":\".authcard__icon\"},{\"text\":\".authcard__title\",\"as\":\"title\"}]" '.title == "Neispravna poveznica"'
for p in invite/x verifyemail/x newpassword/x u/x; do
  STATUS=$(curl -s -o /dev/null -D - "$WEB/$p" | tr -d '\r' | grep -i '^x-robots-tag:' | head -1); BODY=""
  echo "$STATUS" | grep -qi noindex && ok "/$p answers X-Robots-Tag: noindex" || no "/$p has no X-Robots-Tag"
done
STATUS=$(curl -s -o /dev/null -D - "$WEB/terms" | tr -d '\r' | grep -ci '^x-robots-tag:'); BODY=""
[ "$STATUS" = 0 ] && ok "/terms carries no X-Robots-Tag (the dev host's comes from .htaccess and the build's meta)" || no "/terms has an X-Robots-Tag"

echo "== 2. the accounts and the club"
account adm Admin; $Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
[ -n "$ADM" ] && ok "our admin (Users.Role 0, set by SQL) signs in" || no "admin"
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E4 $RUN\",\"ShortName\":\"E4 $RUN\",\"City\":\"Zagreb\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"
expect "our admin creates the club; the president (a new e-mail) is invited" 201 '.ClubID > 0 and .President.Result == "invited"'
C=$(j .ClubID)
PR_TOKEN=$(lastLink club_role_invite invite); [ -n "$PR_TOKEN" ] && ok "the president's link is in the log" || no "no president link"

echo "== 3. /invite/<token>: a club role"
page "the president's page: the club, the role, the address; then a name and a password -> 'ready', store buttons and the two links" "$(takeInvite "$PR_TOKEN" Petra)" \
  "(.title == \"E4 $RUN\") and (.club == \"E4 $RUN, Zagreb\") and (.role == \"predsjednik\") and (.email == \"$(E pres)\") and (.robots | test(\"noindex\")) and (.docTitle | test(\"E4\") | not) and (.ready | test(\"$(E pres)\")) and (.stores == 2) and (.links | test(\"naterenucode://\")) and (.links | test(\":8095\"))"
login "$(E pres)" "$PW" pres; PRES=$TOKEN
req GET /clubs "$PRES"; expect "the president signs in and has the role" 200 "(.clubs | length) == 1 and .clubs[0].ClubID == $C and .clubs[0].Roles == \"president\""

req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"; expect "the president invites a new e-mail as treasurer" 201 '.Result == "invited"'
T_TOKEN=$(lastLink club_role_invite invite); [ -n "$T_TOKEN" ] && [ "$T_TOKEN" != "$PR_TOKEN" ] && ok "the treasurer's link is in the log" || no "no treasurer link"
page "the treasurer's page: the club, 'blagajnik', who invites; a password is set" "$(takeInvite "$T_TOKEN" Blanka)" \
  "(.club == \"E4 $RUN, Zagreb\") and (.role == \"blagajnik\") and (.from == \"Petra\") and (.email == \"$(E blag)\") and (.ready | test(\"Uloga u klubu\"))"
login "$(E blag)" "$PW" blag; BLAG=$TOKEN
req GET /clubs "$BLAG"; expect "the treasurer signs in and has the role" 200 "(.clubs | length) == 1 and .clubs[0].ClubID == $C and .clubs[0].Roles == \"treasurer\""
REFUSED=1 page "the USED link says the invitation is no longer valid" "$(stateOf /invite/$T_TOKEN invite-gone)" '.title == "Pozivnica više ne vrijedi"'

req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E opoz)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"; R_ID=$(j .InviteID); R_TOKEN=$(lastLink club_role_invite invite)
req DELETE "/invites/id/$R_ID" "$PRES"; expect "the president revokes an invitation" 200
REFUSED=1 page "the REVOKED link says so" "$(stateOf /invite/$R_TOKEN invite-gone)" '.title == "Pozivnica više ne vrijedi"'

req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E istek)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"; X_ID=$(j .InviteID); X_TOKEN=$(lastLink club_role_invite invite)
page "an English browser gets the invitation in English" "[{\"goto\":\"$WEB/invite/$X_TOKEN?lang=en\"},{\"wait\":\"[data-testid=invite-form]\"},$SHOWN]" '(.role == "secretary") and (.docTitle | startswith("Invitation"))'
$Q -e "UPDATE Invites SET ExpiresAt = UTC_TIMESTAMP() - INTERVAL 1 DAY WHERE InviteID = ${X_ID:-0}"
REFUSED=1 page "the EXPIRED link says so" "$(stateOf /invite/$X_TOKEN invite-gone)" '.title == "Pozivnica više ne vrijedi"'

signup "$(E ima)" "$PW" "Iva"; req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E ima)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"; H_TOKEN=$(lastLink club_role_invite invite)
page "an address that already has an account (not verified) is told to sign in, with no form" "[{\"goto\":\"$WEB/invite/$H_TOKEN\"},{\"wait\":\"[data-testid=invite-has-account]\"},{\"eval\":\"!!document.querySelector('[data-testid=invite-form]')\",\"as\":\"form\"},{\"text\":\"[data-testid=invite-role]\",\"as\":\"role\"}]" '(.form == false) and (.role == "tajnik")'

echo "== 4. /invite/<token>: a child's guardian and helper"
account mama Marta; MAMA=$TOKEN
req POST /persons/children "$MAMA" '{"Name":"Luka","Surname":"E2E","BirthDate":"2016-03-21","Sex":"m","Relation":"mother"}'; C1=$(j .PersonID)
req POST /persons/children "$MAMA" '{"Name":"Ema","Surname":"E2E","BirthDate":"2018-09-02","Sex":"f","Relation":"mother"}'; C2=$(j .PersonID)
[ -n "$C1" ] && [ -n "$C2" ] && [ "$C1" != null ] && [ "$C2" != null ] && ok "a mother with two children" || no "children"
req POST /persons/invites "$MAMA" "{\"Email\":\"$(E tata)\",\"Name\":\"Ivan\",\"Relation\":\"father\",\"ChildIDs\":[$C1,$C2]}"; expect "she invites the father to both" 201
F_TOKEN=$(lastLink guardian_invite invite)
req POST /persons/invites "$MAMA" "{\"Email\":\"$(E baka)\",\"Name\":\"Marija\",\"Relation\":\"grandmother\",\"ChildIDs\":[$C1]}"; expect "and the grandmother to one (a helper by default)" 201
B_TOKEN=$(lastLink guardian_invite invite)
[ -n "$F_TOKEN" ] && [ -n "$B_TOKEN" ] && [ "$F_TOKEN" != "$B_TOKEN" ] && ok "both links are in the log" || no "guardian links"
page "the father's page: who invites, both children by first name, 'tata', 'skrbnik'; no club; a password is set" "$(takeInvite "$F_TOKEN" Ivan)" \
  "(.from == \"Marta\") and (.children == \"Luka, Ema\") and (.relation == \"tata\") and (.level == \"skrbnik\") and (.club == null) and (.role == null) and (.email == \"$(E tata)\") and (.docTitle | test(\"Luka|Marta\") | not) and (.ready | test(\"povezani\"))"
login "$(E tata)" "$PW" tata; TATA=$TOKEN
req GET /persons "$TATA"; expect "the father signs in and is a guardian (full) of both children" 200 '(.children | length) == 2 and all(.children[]; .Level == "full" and .Relation == "father")'
page "the grandmother's page: the one child, 'baka', 'pratnja'; a password is set" "$(takeInvite "$B_TOKEN" Marija)" \
  '(.from == "Marta") and (.children == "Luka") and (.relation == "baka") and (.level == "pratnja") and (.title | length > 3)'
login "$(E baka)" "$PW" baka; BAKA=$TOKEN
req GET /persons "$BAKA"; expect "the grandmother signs in and is a helper of the one child" 200 "(.children | length) == 1 and .children[0].PersonID == $C1 and .children[0].Level == \"helper\" and .children[0].Relation == \"grandmother\""
REFUSED=1 page "the father's USED link says so" "$(stateOf /invite/$F_TOKEN invite-gone)" '.title == "Pozivnica više ne vrijedi"'

echo "== 5. /verifyemail/<uuid> and /newpassword/<uuid>"
signup "$(E novi)" "$PW" "Nina"; V_TOKEN=$(lastLink verify_email verifyemail)
login "$(E novi)" "$PW" novi0; [ -z "$TOKEN" ] && ok "an unverified account cannot sign in yet" || no "unverified signed in"
page "the verify link confirms the address" "[{\"goto\":\"$WEB/verifyemail/$V_TOKEN\"},{\"wait\":\".authcard__icon\",\"timeout\":10000},{\"text\":\".authcard__title\",\"as\":\"title\"},{\"eval\":\"document.querySelector(\\\"meta[name=robots]\\\")?.content ?? \\\"\\\"\",\"as\":\"robots\"}]" '(.title == "E-pošta je potvrđena") and (.robots | test("noindex"))'
login "$(E novi)" "$PW" novi1; [ -n "$TOKEN" ] && ok "and the account signs in" || no "verified login"
REFUSED=1 page "the same link a second time fails with the API's code" "[{\"goto\":\"$WEB/verifyemail/$V_TOKEN\"},{\"wait\":\".authcard__foot\",\"timeout\":10000},{\"text\":\".authcard__title\",\"as\":\"title\"},{\"text\":\".authcard__sub\",\"as\":\"sub\"}]" '(.title == "Potvrda nije uspjela") and (.sub | length > 5) and (.sub | test("^errorcode") | not)'
req POST /user/forgotpassword "" "{\"Email\":\"$(E novi)\"}"; N_TOKEN=$(lastLink password_reset newpassword); [ -n "$N_TOKEN" ] && ok "the reset link is in the log" || no "no reset link"
page "a weak password is told on the page" "[{\"goto\":\"$WEB/newpassword/$N_TOKEN\"},{\"wait\":\"#np-password\"},{\"fill\":\"#np-password\",\"value\":\"kratka\"},{\"fill\":\"#np-confirm\",\"value\":\"kratka\"},{\"click\":\"button[type=submit]\"},{\"wait\":\".notice--error\"},{\"text\":\".notice--error\",\"as\":\"error\"}]" '.error | test("8")'
page "the new-password link sets the password" "[{\"goto\":\"$WEB/newpassword/$N_TOKEN\"},{\"wait\":\"#np-password\"},{\"fill\":\"#np-password\",\"value\":\"$PW2\"},{\"fill\":\"#np-confirm\",\"value\":\"$PW2\"},{\"click\":\"button[type=submit]\"},{\"wait\":\".authcard__icon\",\"timeout\":10000},{\"text\":\".authcard__title\",\"as\":\"title\"}]" '.title == "Lozinka je promijenjena"'
login "$(E novi)" "$PW" novi2; [ -z "$TOKEN" ] && ok "the old password no longer works" || no "old password still works"
login "$(E novi)" "$PW2" novi3; [ -n "$TOKEN" ] && ok "the new one does" || no "new password login"

N=$($Q -N -e "SELECT COUNT(*) FROM Log4Procedures"); [ "$N" = "0" ] && ok "no stored-procedure error was logged" || { STATUS=""; BODY=$($Q -N -e "SELECT Log FROM Log4Procedures LIMIT 5"); no "proc errors ($N)"; }

echo "== $PASSES passed, $FAILS failed"
[ "$FAILS" = 0 ]
