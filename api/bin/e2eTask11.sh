#!/bin/bash
# ---------------------------------------------------------------------------
# The END-TO-END CURL RUN of task 11 (docs/PLAN.md §3.3, §2.6; tasks/11-*): THE SIGN-UP FORM AND CONSENTS, through the
# API. The secretary keeps the club's form (questions, the groups that take new members, the consent purposes, the
# rules as a text and as a PDF); a club IN SETUP shows no form to anybody; SIGNED OUT THE FORM IS READABLE and sending
# needs an account; the public page is "not found" until the club switches it on, and carries no person; a mother
# signs her child up (the age filter of groups, the required questions, the notice and the rules); the secretary asks
# a question back, the mother answers, THE SECRETARY APPROVES and the child is in the group, CLAIMED, with the next
# member number and today as the joining date, the mother as guardian and the form's consents as rows; THE MOTHER
# REVOKES "social media" and the board's overview shows it WITH BOTH ROWS IN THE TABLE; A HELPER'S ATTEMPT TO SIGN IS
# REFUSED; a child that is picked is matched, not made again; an adult signs up themself; a refusal needs a reason and
# clears the OIB; a withdrawn request cannot be approved; after a claim by a letter's code the consents are MISSING
# until the father answers them.
#
#   bash bin/e2eTask11.sh        # the API running locally on 5190 (npm run start:dev)
#
# * The CODE PROFILE ONLY, and only with MAIL_SEND=0 (it reads the mails' kinds from the API's log).
# * It WRITES to the local database: accounts e2e11-<run>-*@example.com (one made our admin by SQL) and the club
#   "E11 <run>" with its members. Use a scratch or demo database.
# * The files of the last run are kept in /tmp/nt11-e2e/ (the consents' Excel, the letter, the rules' PDF).
# * Prints PASS / FAIL per check and exits 1 if any failed.
# ---------------------------------------------------------------------------
source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}
if [ "${ON_SERVER}" = "1" ] || [ "${DEPLOY_ENV}" != "code" ]; then
    echo "ERROR: the end-to-end run is for the local (code) profile only." >&2
    exit 1
fi
resolveDbCreds || exit 1
for t in curl jq node openssl; do command -v $t >/dev/null 2>&1 || { echo "ERROR: $t not found" >&2; exit 1; }; done
TMP="$(mktemp -d)"; trap 'rm -rf "${TMP}"' EXIT
LOG="${HOMEDIR}logs/$(date +%Y%m)/$(date +%Y-%m-%d).log"
[ -f "${LOG}" ] || { echo "ERROR: no API log at ${LOG} -- is the API running here?" >&2; exit 1; }
Q(){ MYSQL_PWD="${PASSWORD}" mysql --default-character-set=utf8mb4 -h "${HOSTNAME}" -u "${USER}" "${DATABASE}" "$@"; }
Q=Q
API=http://localhost:5190/api/v1
RUN=$(date +%s)
FAILS=0; PASSES=0
ok(){ PASSES=$((PASSES+1)); echo "PASS  $1"; }
no(){ FAILS=$((FAILS+1)); echo "FAIL  $1  -- got: ${STATUS} ${BODY:0:400}"; }
req(){ local m=$1 p=$2 t=$3 b=$4; local out
  if [ -n "$b" ]; then out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" -H 'Content-Type: application/json' ${t:+-H "Authorization: Bearer $t"} --data "$b")
  else out=$(curl -s -w '\n%{http_code}' -X "$m" "$API$p" ${t:+-H "Authorization: Bearer $t"}); fi
  STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
expect(){ if [ "$STATUS" = "$2" ] && { [ -z "$3" ] || [ "$(echo "$BODY" | jq -r "$3" 2>/dev/null)" = "true" ]; }; then ok "$1"; else no "$1"; fi; }
expectCode(){ if [ "$STATUS" = "$2" ] && echo "$BODY" | grep -q "$3"; then ok "$1"; else no "$1 (want $2 $3)"; fi; }
check(){ if [ "$2" = "$3" ]; then ok "$1"; else STATUS=""; BODY="$2 (want $3)"; no "$1"; fi; }
j(){ echo "$BODY" | jq -r "$1" 2>/dev/null; }
lastLink(){ grep "kind=$1 links:" "$LOG" | tail -1 | grep -oE "/$2/[0-9a-fA-F-]{36}" | tail -1 | sed "s#/$2/##"; }
login(){ req POST /login "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"DeviceId\":\"$(devOf $3)\",\"DeviceInfo\":\"curl\",\"AppVersion\":\"0.0.1\",\"AppName\":\"naterenu\"}"; TOKEN=$(j '.Token // empty'); }
signup(){ req POST /user/signup "" "{\"Email\":\"$1\",\"Password\":\"$2\",\"Name\":\"$3\",\"Surname\":\"${4:-Test}\",\"AcceptPrivacy\":true,\"AcceptTerms\":true,\"Locale\":\"hr\"}"; }
account(){ signup "$(E $1)" "$PW" "$2" "E2E"; req POST /user/verifyemail "" "{\"Uuid\":\"$(lastLink verify_email verifyemail)\"}"; login "$(E $1)" "$PW" "$1"; }
oib(){ node -e 'let f="";for(let i=0;i<10;i++)f+=Math.floor(Math.random()*10);let p=10;for(const c of f){let s=(+c+p)%10;if(s===0)s=10;p=(2*s)%11}console.log(f+((11-p)%10))'; }
uidOf(){ $Q -N -e "SELECT UserID FROM Users WHERE Email='$(E $1)'"; }
# a device id is a UUID's length (36): the consent rows keep it
devOf(){ printf '%s' "e2e11-$RUN-$1-0000000000000000000000000000" | cut -c1-36; }
mailsOf(){ tail -n +$((LOGFROM+1)) "$LOG" | grep -c "kind=$1 "; }
PW='Proba2026x'
E(){ echo "e2e11-$RUN-$1@example.com"; }
OUTDIR=/tmp/nt11-e2e; mkdir -p "$OUTDIR"
TODAY=$(date +%Y-%m-%d)
yearsAgo(){ node -e 'const d=new Date();d.setFullYear(d.getFullYear()-Number(process.argv[1]));d.setDate(d.getDate()+Number(process.argv[2]||0));console.log(d.toISOString().slice(0,10))' "$1" "$2"; }
Y(){ echo $(( $(date +%Y) - $1 )); }
SLUG="e11-$RUN"
CONS='"Consents":{"Notice":1,"Rules":1,"Purposes":{"photos_internal":1,"social_media":1,"public_web":0}}'

echo "== run $RUN"
$Q -e "DELETE FROM Log4Procedures" 2>/dev/null

echo "== 0. the API, the accounts, a club IN SETUP with its board, a season and three groups"
req GET /check ""; expect "GET /check" 200
account adm Admin; $Q -e "UPDATE Users SET Role=0 WHERE Email='$(E adm)'"; login "$(E adm)" "$PW" adm; ADM=$TOKEN
account pres Petra; PRES=$TOKEN; account taj Tanja; TAJ=$TOKEN; account blag Blanka; BLAG=$TOKEN
account mama Marta; MAMA=$TOKEN; account tata Tomo; TATA=$TOKEN; account baka Bara; BAKA=$TOKEN
account clan Cvita; CLAN=$TOKEN; account stranac Stipe; STR=$TOKEN
[ -n "$ADM" ] && [ -n "$PRES" ] && [ -n "$TAJ" ] && [ -n "$BLAG" ] && [ -n "$MAMA" ] && [ -n "$TATA" ] && [ -n "$BAKA" ] && [ -n "$CLAN" ] && [ -n "$STR" ] && ok "nine verified accounts" || no "accounts"
req POST /clubs/admin "$ADM" "{\"Password\":\"$PW\",\"LegalName\":\"Nogometni klub E11 $RUN Čakovec\",\"ShortName\":\"E11 $RUN\",\"Address\":\"Športska 11\",\"PostalCode\":\"40000\",\"City\":\"Čakovec\",\"PresidentEmail\":\"$(E pres)\",\"PresidentName\":\"Petra\",\"Oib\":\"$(oib)\"}"
C=$(j .ClubID); [ -n "$C" ] && [ "$C" != null ] && ok "our admin makes the club (setup) with its president" || no "club"
$Q -e "UPDATE Clubs SET Slug='$SLUG', ContactEmail='klub@example.com', ContactPhone='+38540111222' WHERE ClubID=$C"
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E taj)\",\"Role\":\"secretary\",\"Password\":\"$PW\"}"; expect "the secretary" 201 '.Result == "added"'
req POST "/clubs/$C/roles/invite" "$PRES" "{\"Email\":\"$(E blag)\",\"Role\":\"treasurer\",\"Password\":\"$PW\"}"; expect "the treasurer" 201 '.Result == "added"'
req POST "/clubs/$C/sections" "$PRES" '{"Sport":"Nogomet","MedicalMonths":12}'; SEC=$(j .SectionID)
req POST "/clubs/$C/seasons" "$TAJ" '{"Name":"2026/27","StartDate":"2026-08-01","EndDate":"2027-07-31"}'
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U9\",\"SectionID\":$SEC,\"BornFrom\":\"$(Y 9)-01-01\",\"BornTo\":\"$(Y 8)-12-31\"}"; G9=$(j .GroupID)
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"U11\",\"SectionID\":$SEC,\"BornFrom\":\"$(Y 11)-01-01\",\"BornTo\":\"$(Y 10)-12-31\"}"; G11=$(j .GroupID)
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"Seniori\",\"SectionID\":$SEC,\"BornTo\":\"$(Y 18)-12-31\"}"; GS=$(j .GroupID)
req POST "/clubs/$C/groups" "$TAJ" "{\"Name\":\"Veterani\",\"SectionID\":$SEC,\"BornTo\":\"$(Y 35)-12-31\"}"; GV=$(j .GroupID); expect "a season and four groups" 201 '.GroupID > 0'
BIRTH11="$(Y 10)-05-05"      # fits U11, not U9
BIRTH9="$(Y 9)-06-06"        # fits U9

echo "== 1. THE CLUB'S FORM (the secretary; the console's Upisi -> Obrazac)"
req GET "/clubs/$C/signup-form" "$TAJ"; expect "a club that never saved one gets the defaults: closed, six purposes, no questions, no group open" 200 '.form.Open == 0 and .form.Saved == 0 and (.form.Purposes | length) == 6 and (.questions | length) == 0 and ([.groups[] | select(.TakesNewMembers == 1)] | length) == 0 and (.groups | length) == 4 and (.links.Form | endswith("/k/'$SLUG'/upis")) and (.links.Page | endswith("/k/'$SLUG'")) and .Draft == 1 and (.texts | length) == 8'
req GET "/clubs/$C/signup-form" "$BLAG"; expectCode "the treasurer does not keep the form (403, 117002)" 403 117002
req GET "/clubs/$C/signup-form" "$STR"; expectCode "nor somebody with no role there (403, 117001)" 403 117001
FORM="{\"Open\":1,\"IntroText\":\"Dobro došli u E11!\",\"Purposes\":[\"social_media\",\"photos_internal\",\"public_web\"],\"RulesText\":\"1. Dolazimo na vrijeme.\\n2. Navijamo pristojno.\",\"PublicPage\":0,\"Questions\":[{\"Kind\":\"text\",\"Label\":\"Prethodni klub\"},{\"Kind\":\"choice\",\"Label\":\"Veličina dresa\",\"Options\":[\"S\",\"M\",\"L\"],\"Required\":1},{\"Kind\":\"yesno\",\"Label\":\"Zna li plivati?\",\"Required\":true}],\"OpenGroupIDs\":[$G9,$G11,$GV]}"
req PUT "/clubs/$C/signup-form" "$BLAG" "$FORM"; expectCode "the treasurer does not save it (403, 117002)" 403 117002
req PUT "/clubs/$C/signup-form" "$TAJ" "{\"Open\":1,\"Purposes\":[\"notice\"]}"; expectCode "the notice is not a club's choice (42101)" 406 42101
req PUT "/clubs/$C/signup-form" "$TAJ" "{\"Open\":1,\"Purposes\":[],\"Questions\":[{\"Kind\":\"choice\",\"Label\":\"Dres\",\"Options\":[\"S\"]}]}"; expectCode "a choice with one option is refused (42102)" 406 42102
req PUT "/clubs/$C/signup-form" "$TAJ" "{\"Open\":1,\"Purposes\":[],\"OpenGroupIDs\":[999999]}"; expectCode "a group that is not this club's is refused (117505)" 406 117505
req PUT "/clubs/$C/signup-form" "$TAJ" "$FORM"; expect "THE SECRETARY SAVES THE FORM: open, with the rules' version stamped" 200 '.Open == 1 and (.RulesVersion | length) == 19'
RV=$(j .RulesVersion)
req GET "/clubs/$C/signup-form" "$PRES"; expect "it reads back: the intro, three purposes IN OUR ORDER, three questions in order, three groups open" 200 '.form.Open == 1 and .form.IntroText == "Dobro došli u E11!" and .form.Purposes == ["photos_internal","public_web","social_media"] and ([.questions[].Label]) == ["Prethodni klub","Veličina dresa","Zna li plivati?"] and .questions[1].Options == ["S","M","L"] and .questions[1].Required == 1 and ([.groups[] | select(.TakesNewMembers == 1) | .Name] | sort) == ["U11","U9","Veterani"] and .form.Saved == 1'
QT=$(j '.questions[0].QuestionID'); QC=$(j '.questions[1].QuestionID'); QY=$(j '.questions[2].QuestionID')
req PUT "/clubs/$C/signup-form" "$TAJ" "{\"Open\":1,\"IntroText\":\"Dobro došli u E11!\",\"Purposes\":[\"social_media\",\"photos_internal\",\"public_web\"],\"Questions\":[{\"QuestionID\":$QC,\"Kind\":\"choice\",\"Label\":\"Veličina dresa\",\"Options\":[\"S\",\"M\",\"L\",\"XL\"],\"Required\":1},{\"QuestionID\":$QT,\"Kind\":\"text\",\"Label\":\"Prethodni klub\"},{\"QuestionID\":$QY,\"Kind\":\"yesno\",\"Label\":\"Zna li plivati?\",\"Required\":1}],\"OpenGroupIDs\":[$G9,$G11]}"
expect "saved again: the questions reordered, an option added, a group closed; the rules untouched keep their version" 200 ".RulesVersion == \"$RV\""
req GET "/clubs/$C/signup-form" "$TAJ"; expect "a question keeps its id while it is on the list" 200 "([.questions[].QuestionID]) == [$QC,$QT,$QY] and (.questions[0].Options | length) == 4 and ([.groups[] | select(.TakesNewMembers == 1) | .Name] | sort) == [\"U11\",\"U9\"] and .form.RulesText == \"1. Dolazimo na vrijeme.\\n2. Navijamo pristojno.\""
req GET "/clubs/$C/checklist" "$PRES"; expect "the checklist's 'signupForm' line is built and green" 200 '([.lines[] | select(.Key == "signupForm")][0] | .Task == 0 and .Done == 1 and .Required == 0)'

echo "== 2. IN SETUP nobody outside sees the form; the public page is off by default"
req GET "/public/clubs/$SLUG/signup-form" ""; expectCode "a club in setup shows no form (117562)" 406 117562
req POST "/signup/$SLUG/requests" "$MAMA" "{\"Who\":\"child\",\"Name\":\"Luka\",\"Surname\":\"Horvatić\",\"BirthDate\":\"$BIRTH11\",\"Relation\":\"mother\",$CONS}"; expectCode "and takes no request (117562)" 406 117562
req GET "/public/clubs/$SLUG" ""; expectCode "the public page: NOT FOUND (404, 117561)" 404 117561
$Q -e "UPDATE Clubs SET Status='active' WHERE ClubID=$C"

echo "== 3. SIGNED OUT, THE FORM IS READABLE; sending needs an account"
req GET "/public/clubs/$SLUG/signup-form" ""; expect "no token: the club, the intro, the two open groups with their age limits, the three questions" 200 ".club.ShortName == \"E11 $RUN\" and .form.IntroText == \"Dobro došli u E11!\" and ([.groups[].Name] | sort) == [\"U11\",\"U9\"] and (.groups[0].BornFrom != null) and (.questions | length) == 3 and .questions[0].Options == [\"S\",\"M\",\"L\",\"XL\"] and (.form.RulesText | contains(\"Dolazimo\"))"
expect "the consent texts with their versions: the notice, the rules (the club's version), the three purposes the club asks; marked as drafts" 200 "([.consents[].Purpose]) == [\"notice\",\"rules\",\"photos_internal\",\"public_web\",\"social_media\"] and .consents[1].Version == \"$RV\" and (.consents[0].Version | test(\"^[0-9]{4}-[0-9]{2}-[0-9]{2}\$\")) and (.consents[2].Body[0] | contains(\"E11 $RUN\")) and ([.consents[].Required]) == [1,1,0,0,0] and .Draft == 1"
expect "no person and no id of the club in it" 200 '(.club | has("ClubID") | not) and ([.. | objects | keys[]] | map(select(test("Member|User|Person|Coach|Email"))) | length) == 0'
req GET "/public/clubs/$SLUG/signup-form?Lang=en" ""; expect "the texts in English" 200 '.consents[0].Title | startswith("Notice")'
req POST "/signup/$SLUG/requests" "" "{\"Who\":\"child\",\"Name\":\"Luka\",\"BirthDate\":\"$BIRTH11\",\"Relation\":\"mother\",$CONS}"; check "sending with no account: 401" "$STATUS" 401
req GET "/public/clubs/nema-takvog-kluba/signup-form" ""; expectCode "a slug nobody has: the same refusal" 406 117562

echo "== 4. THE CLUB'S PUBLIC PAGE: off = not found; on = only what the club switched on, and no person"
req GET "/public/clubs/$SLUG" ""; expectCode "the club is active, the page is OFF: NOT FOUND (404, 117561)" 404 117561
req GET "/public/clubs/$SLUG/logo" ""; expectCode "its logo too" 404 117561
req PUT "/clubs/$C/signup-form" "$TAJ" "{\"Open\":1,\"IntroText\":\"Dobro došli u E11!\",\"Purposes\":[\"social_media\",\"photos_internal\",\"public_web\"],\"PublicPage\":1}"; expect "the secretary switches the page on" 200
req GET "/public/clubs/$SLUG" ""; expect "ON: the name, the sport, the groups that take new members, the contact, 'the form is open'" 200 ".club.ShortName == \"E11 $RUN\" and .club.FormOpen == 1 and ([.sports[].Sport]) == [\"Nogomet\"] and ([.groups[].Name] | sort) == [\"U11\",\"U9\"] and .club.ContactEmail == \"klub@example.com\" and .club.HasLogo == 0"
expect "NO MEMBER NAMES, EVER: no person, no count, no id" 200 '([.. | objects | keys[]] | map(select(test("Member|User|Person|Coach|Count|ClubID|Oib"))) | length) == 0'
req PUT "/clubs/$C/signup-form" "$TAJ" "{\"Open\":1,\"IntroText\":\"Dobro došli u E11!\",\"Purposes\":[\"social_media\",\"photos_internal\",\"public_web\"],\"PublicPage\":1,\"PageSports\":0,\"PageContact\":0}"
req GET "/public/clubs/$SLUG" ""; expect "each part by its own switch: sports and contact off" 200 '(.sports | length) == 0 and .club.ContactEmail == "" and .club.ContactPhone == "" and (.groups | length) == 2'
req GET "/public/clubs/NIJE_slug" ""; expectCode "not a slug's shape (42109)" 406 42109

echo "== 5. A MOTHER SIGNS HER CHILD UP"
OIBL=$(oib)
ANS="\"Answers\":[{\"QuestionID\":$QC,\"Value\":\"M\"},{\"QuestionID\":$QY,\"Value\":\"yes\"},{\"QuestionID\":$QT,\"Value\":\"NK Stari\"}]"
BASE="\"Who\":\"child\",\"Name\":\"Luka\",\"Surname\":\"Horvatić\",\"BirthDate\":\"$BIRTH11\",\"Sex\":\"m\",\"Relation\":\"mother\",\"Address\":\"Ulica 1\",\"PostalCode\":\"40000\",\"City\":\"Čakovec\",\"Phone\":\"+385911112222\",\"Contacts\":[{\"Name\":\"Tomo Horvatić\",\"Relation\":\"father\",\"Email\":\"$(E tata)\",\"Phone\":\"+385913334444\"}],\"AppName\":\"naterenu\",\"Locale\":\"hr\""
req POST "/signup/$SLUG/requests" "$MAMA" "{$BASE,\"Oib\":\"$OIBL\",\"GroupID\":$G11,\"Answers\":[{\"QuestionID\":$QY,\"Value\":\"yes\"}],$CONS}"; expectCode "a required question of the club is not answered (42106)" 406 42106
req POST "/signup/$SLUG/requests" "$MAMA" "{$BASE,\"GroupID\":$G11,\"Answers\":[{\"QuestionID\":$QC,\"Value\":\"XXL\"},{\"QuestionID\":$QY,\"Value\":\"yes\"}],$CONS}"; expectCode "an answer that is not one of the choices (42105)" 406 42105
req POST "/signup/$SLUG/requests" "$MAMA" "{$BASE,\"GroupID\":$G9,$ANS,$CONS}"; expectCode "THE AGE FILTER: U9 is for another year of birth (117569)" 406 117569
req POST "/signup/$SLUG/requests" "$MAMA" "{$BASE,\"GroupID\":$GS,$ANS,$CONS}"; expectCode "a group that takes no new members (117568)" 406 117568
req POST "/signup/$SLUG/requests" "$MAMA" "{$BASE,\"GroupID\":$G11,$ANS,\"Consents\":{\"Notice\":1,\"Rules\":0}}"; expectCode "the club's rules must be accepted (117570)" 406 117570
req POST "/signup/$SLUG/requests" "$MAMA" "{$BASE,\"Oib\":\"12345678901\",\"GroupID\":$G11,$ANS,$CONS}"; expectCode "an OIB with a wrong check digit (42073)" 406 42073
req POST "/signup/$SLUG/requests" "$MAMA" "{\"Who\":\"child\",\"Name\":\"Luka\",\"BirthDate\":\"$BIRTH11\",\"Relation\":\"grandmother\",$ANS,$CONS}"; expectCode "a grandmother does not sign a child up (42103)" 406 42103
req POST "/signup/$SLUG/requests" "$MAMA" "{\"Who\":\"child\",\"Name\":\"Stari\",\"BirthDate\":\"1990-01-01\",\"Relation\":\"mother\",$ANS,$CONS}"; expectCode "'my child' of full age is refused (117564)" 406 117564
req POST "/signup/$SLUG/requests" "$MAMA" "{\"Who\":\"self\",\"Name\":\"Mala\",\"BirthDate\":\"$(yearsAgo 16 -30)\",$ANS,$CONS}"; expectCode "a 16-year-old does not sign up alone (117565)" 406 117565
NOTIF0=$($Q -N -e "SELECT COUNT(*) FROM Notifications WHERE Type='signup_request'")
req POST "/signup/$SLUG/requests" "$MAMA" "{$BASE,\"Oib\":\"$OIBL\",\"GroupID\":$G11,$ANS,$CONS}"; expect "THE FORM IS SENT: an open request" 201 '.Status == "open" and .RequestID > 0'
R1=$(j .RequestID)
req POST "/signup/$SLUG/requests" "$MAMA" "{$BASE,\"GroupID\":$G11,$ANS,$CONS}"; expectCode "the same child again: a request already waits (117567)" 406 117567
check "the president and the secretary got the alert signup_request (the treasurer did not)" "$($Q -N -e "SELECT CONCAT(COUNT(*), '/', SUM(UserID IN ($(uidOf pres),$(uidOf taj)))) FROM Notifications WHERE Type='signup_request' AND RefID=$C AND Message='Luka Horvatić'")" "2/2"
check "the OIB is stored encrypted, with its keyed hash; nothing readable" "$($Q -N -e "SELECT CONCAT(OibEnc LIKE 'v%:%', '/', CHAR_LENGTH(OibHash), '/', OibEnc LIKE '%$OIBL%') FROM SignupRequests WHERE RequestID=$R1")" "1/64/0"
check "the request keeps what was signed, with the API's versions, and the device" "$($Q -N -e "SELECT CONCAT(JSON_LENGTH(Consents), '/', JSON_UNQUOTE(JSON_EXTRACT(Consents,'\$[1].Version')), '/', JSON_EXTRACT(Consents,'\$[3].Given'), '/', DeviceID) FROM SignupRequests WHERE RequestID=$R1")" "5/$RV/0/$(devOf mama)"
check "no member record exists yet" "$($Q -N -e "SELECT COUNT(*) FROM ClubMembers WHERE ClubID=$C")" 0
req GET /signup/requests "$MAMA"; expect "THE PARENT SEES THE REQUEST'S STATUS" 200 ".requests | length == 1 and .[0].RequestID == $R1 and .[0].Status == \"open\" and .[0].GroupName == \"U11\" and .[0].ClubName == \"E11 $RUN\" and (.[0] | has(\"Oib\") | not)"
req GET /signup/requests "$TATA"; expect "another account sees none" 200 '.requests | length == 0'

echo "== 6. THE SECRETARY: the list, one request, a question back"
req GET "/clubs/$C/signup-requests" "$TAJ"; expect "the list: one open request, no OIB in it" 200 ".summary.Open == 1 and (.requests | length) == 1 and .requests[0].HasOib == 1 and .requests[0].ByName == \"Marta E2E\" and (.requests[0] | has(\"Oib\") | not) and (.requests[0] | has(\"OibEnc\") | not)"
req GET "/clubs/$C/signup-requests" "$BLAG"; expectCode "the treasurer does not see the requests (403, 117002)" 403 117002
req GET "/signup-requests/$R1" "$TAJ"; expect "one request: the OIB opened, the contacts, the answers with their labels, what was signed" 200 ".request.Oib == \"$OIBL\" and (.request | has(\"OibEnc\") | not) and .request.Contacts[0].Name == \"Tomo Horvatić\" and ([.request.Answers[] | .Label + \"=\" + .Value]) == [\"Veličina dresa=M\",\"Prethodni klub=NK Stari\",\"Zna li plivati?=yes\"] and ([.request.Consents[] | select(.Given == 1) | .Purpose]) == [\"notice\",\"rules\",\"photos_internal\",\"social_media\"] and .request.ByEmail == \"$(E mama)\" and .request.SameNameMembers == 0 and (.groups | length) == 4"
req GET "/signup-requests/$R1" "$STR"; expectCode "somebody else: no such request (117572)" 406 117572
req POST "/signup-requests/$R1/decide" "$BLAG" '{"Action":"approve"}'; expectCode "the treasurer does not decide (403, 117002)" 403 117002
req POST "/signup-requests/$R1/decide" "$TAJ" '{"Action":"question"}'; expectCode "a question needs its text (117576)" 406 117576
LOGFROM=$(wc -l < "$LOG")
req POST "/signup-requests/$R1/decide" "$TAJ" '{"Action":"question","Text":"Je li Luka već trenirao nogomet?"}'; expect "THE SECRETARY ASKS A QUESTION BACK: the request stays open" 201 '.Status == "open" and .Action == "question" and .MemberID == null'
sleep 1
check "the parent got the alert signup_question and a mail" "$($Q -N -e "SELECT COUNT(*) FROM Notifications WHERE Type='signup_question' AND UserID=$(uidOf mama) AND RefID=$R1 AND Message='E11 $RUN: Luka Horvatić'")/$(mailsOf signup_question)" "1/1"
req GET /signup/requests "$MAMA"; expect "she sees the question" 200 '.requests[0].Status == "open" and .requests[0].Question == "Je li Luka već trenirao nogomet?" and .requests[0].Answer == ""'
req POST "/signup/requests/$R1/answer" "$TATA" '{"Answer":"Da"}'; expectCode "only the sender answers (117572)" 406 117572
req POST "/signup/requests/$R1/answer" "$MAMA" '{"Answer":"Da, dvije godine u NK Stari."}'; expect "she answers" 201 ".RequestID == $R1"
req GET "/signup-requests/$R1" "$TAJ"; expect "the secretary reads the answer" 200 '.request.Answer == "Da, dvije godine u NK Stari." and .request.Status == "open" and .request.QuestionByName == "Tanja E2E"'
req GET "/clubs/$C/signup-requests" "$TAJ"; expect "the list marks it answered" 200 '.requests[0].HasQuestion == 1 and .requests[0].HasAnswer == 1'

echo "== 7. THE SECRETARY APPROVES: the child is in the group, CLAIMED"
req POST "/signup-requests/$R1/decide" "$TAJ" "{\"Action\":\"approve\",\"GroupID\":$GS}"; expect "into the group the secretary picks or -- here -- another one is allowed too" 201 '.Status == "approved"'
M0=$(j .MemberID)
# that was to show the secretary may place a member anywhere; put Luka where he belongs for the rest of the run
req PUT "/members/$M0/groups" "$TAJ" "{\"GroupIDs\":[$G11]}"
M1=$M0
check "A MEMBER RECORD WITH THE NEXT NUMBER AND TODAY AS THE JOINING DATE, the OIB kept encrypted, the address" "$($Q -N -e "SELECT CONCAT(MemberNo, '/', JoinedDate, '/', Name, ' ', Surname, '/', BirthDate, '/', OibEnc IS NOT NULL, '/', City, '/', Category) FROM ClubMembers WHERE MemberID=$M1")" "1/$TODAY/Luka Horvatić/$BIRTH11/1/Čakovec/active"
check "CLAIMED: it has its person, and THE SENDER IS ITS GUARDIAN (mother, full)" "$($Q -N -e "SELECT CONCAT(m.PersonID IS NOT NULL, '/', g.Relation, '/', g.Level, '/', g.EndedAt IS NULL) FROM ClubMembers m INNER JOIN Guardians g ON g.ChildPersonID=m.PersonID AND g.AdultUserID=$(uidOf mama) WHERE m.MemberID=$M1")" "1/mother/full/1"
check "the contacts: the sender first (her account's e-mail, the payer, her own row), then the father as typed" "$($Q -N -e "SELECT GROUP_CONCAT(CONCAT(Ord, ':', Relation, ':', Email, ':', IsPayer, ':', UserID IS NOT NULL) ORDER BY Ord SEPARATOR ' ') FROM MemberContacts WHERE MemberID=$M1")" "1:mother:$(E mama):1:1 2:father:$(E tata):0:0"
check "THE FORM'S CONSENTS ARE ROWS: five, signed by the mother as guardian AT THE TIME THE FORM WAS SENT, from her device" "$($Q -N -e "SELECT CONCAT(COUNT(*), '/', SUM(k.SignedByUserID=$(uidOf mama)), '/', SUM(k.SignedAs='guardian'), '/', SUM(k.SignedAt=r.CreatedAt), '/', SUM(k.DeviceID='$(devOf mama)'), '/', SUM(k.Source='signup'), '/', SUM(k.Given)) FROM MemberConsents k INNER JOIN SignupRequests r ON r.RequestID=k.SignupRequestID WHERE k.MemberID=$M1")" "5/5/5/5/5/5/4"
check "the request is approved and names the member" "$($Q -N -e "SELECT CONCAT(Status, '/', MemberID, '/', DecidedByName) FROM SignupRequests WHERE RequestID=$R1")" "approved/$M1/Tanja E2E"
check "the parent got the alert signup_decided and the mail" "$($Q -N -e "SELECT COUNT(*) FROM Notifications WHERE Type='signup_decided' AND UserID=$(uidOf mama) AND RefID=$R1")/$(mailsOf signup_decided)" "1/1"
req GET /members/mine "$MAMA"; expect "THE CHILD IS IN THE GROUP in the mother's app (level full)" 200 ".members | length == 1 and .[0].MemberID == $M1 and .[0].Level == \"full\" and .[0].Groups == \"U11\""
P1=$(j '.members[0].PersonID')
req GET /persons "$MAMA"; expect "'Moja djeca': the person was made from the form" 200 ".children | length == 1 and .[0].PersonID == $P1 and .[0].Name == \"Luka\" and .[0].Relation == \"mother\" and .[0].Level == \"full\""
req GET "/members/$M1" "$TAJ"; expect "the console: the member is claimed, in U11" 200 '.member.Claimed == 1 and .member.MemberNo == 1'
req GET /signup/requests "$MAMA"; expect "the request's status for the parent: approved, with the member" 200 ".requests[0].Status == \"approved\" and .requests[0].MemberID == $M1"
req POST "/signup-requests/$R1/decide" "$TAJ" '{"Action":"refuse","Text":"x"}'; expectCode "a decided request is final (117572)" 406 117572
req POST "/signup/requests/$R1/withdraw" "$MAMA"; expectCode "and cannot be withdrawn (117572)" 406 117572
req POST "/signup/$SLUG/requests" "$MAMA" "{$BASE,\"GroupID\":$G11,$ANS,$CONS}"; expectCode "the child is a member now: not twice (117566)" 406 117566
check "the approval is audited by ids, with no name in it" "$($Q -N -e "SELECT CONCAT(COUNT(*), '/', SUM(Summary LIKE '%Luka%' OR IFNULL(Details,'') LIKE '%Luka%')) FROM AdminActions WHERE Action='signup.decide' AND TargetID=$R1 AND Result=1")" "2/0"

echo "== 8. PRIVOLE: each purpose with its state; REVOKING ADDS A ROW"
req GET /members/consents "$MAMA"; expect "per child: the notice and the rules confirmed, photos yes, the website no, social media yes; nothing missing; she may sign" 200 ".members | length == 1 and .[0].MemberID == $M1 and .[0].CanSign == 1 and ([.[0].States[] | .Purpose + \":\" + .State]) == [\"notice:given\",\"rules:given\",\"photos_internal:given\",\"public_web:refused\",\"social_media:given\"] and (.[0].Missing | length) == 0 and (.[0].States[2].SignedAt != null)"
req GET "/members/mine/$M1/consents" "$MAMA"; expect "one child: the texts to read (with the club's rules), and the history" 200 "(.texts | length) == 5 and (.rules.RulesText | contains(\"Dolazimo\")) and (.history | length) == 5 and .member.CanSign == 1 and .Draft == 1"
req POST "/members/mine/$M1/consents" "$MAMA" '{"Items":[{"Purpose":"social_media","Given":0}],"AppName":"naterenu","Locale":"hr"}'; expect "THE MOTHER REVOKES 'social media': one row written" 201 '.Written == 1 and ([.states[] | select(.Purpose == "social_media")][0].State == "refused") and (.history | length) == 6'
req POST "/members/mine/$M1/consents" "$MAMA" '{"Items":[{"Purpose":"social_media","Given":0}]}'; expect "the same again writes nothing (a double tap)" 201 '.Written == 0 and (.history | length) == 6'
check "BOTH ROWS ARE IN THE TABLE: the consent (untouched) and the revocation above it" "$($Q -N -e "SELECT GROUP_CONCAT(CONCAT(Given, ':', Source) ORDER BY ConsentID SEPARATOR ' ') FROM MemberConsents WHERE MemberID=$M1 AND Purpose='social_media'")" "1:signup 0:app"
check "'HAS THIS MEMBER CONSENT X NOW?' (MemberConsentCheck): social media no, internal photos yes, never asked no" "$($Q -N -e "CALL MemberConsentCheck($M1, 'social_media', @a); CALL MemberConsentCheck($M1, 'photos_internal', @b); CALL MemberConsentCheck($M1, 'live_stream', @c); SELECT CONCAT(@a, '/', @b, '/', @c);")" "0/1/0"
req POST "/members/mine/$M1/consents" "$MAMA" '{"Items":[{"Purpose":"public_web","Given":1},{"Purpose":"social_media","Given":1}]}'; expect "she gives two: two more rows" 201 '.Written == 2 and (.history | length) == 8 and ([.states[] | select(.State == "given")] | length) == 5'
req POST "/members/mine/$M1/consents" "$MAMA" '{"Items":[{"Purpose":"social_media","Given":0}]}'; expect "and revokes social media again" 201 '.Written == 1'
check "four rows for that purpose now, none changed: yes, no, yes, no" "$($Q -N -e "SELECT GROUP_CONCAT(Given ORDER BY ConsentID SEPARATOR '') FROM MemberConsents WHERE MemberID=$M1 AND Purpose='social_media'")" "1010"
req POST "/members/mine/$M1/consents" "$MAMA" '{"Items":[{"Purpose":"notice","Given":0}]}'; expectCode "the notice cannot be 'revoked' (117575)" 406 117575
req POST "/members/mine/$M1/consents" "$MAMA" '{"Items":[{"Purpose":"photos","Given":1}]}'; expectCode "an unknown purpose (42107)" 406 42107
req POST "/members/mine/$M1/consents" "$STR" '{"Items":[{"Purpose":"social_media","Given":1}]}'; expectCode "somebody else's child: not found (403, 117501)" 403 117501
req GET "/members/mine/$M1/consents" "$STR"; expectCode "nor readable" 403 117501

echo "== 9. A HELPER'S ATTEMPT TO SIGN IS REFUSED"
$Q -e "INSERT INTO Guardians (ChildPersonID, AdultUserID, Relation, Level, AddedByUserID) VALUES ($P1, $(uidOf baka), 'grandmother', 'helper', $(uidOf mama))"
req GET /members/mine "$BAKA"; expect "the grandmother is the child's helper" 200 ".members | length == 1 and .[0].Level == \"helper\""
ROWS0=$($Q -N -e "SELECT COUNT(*) FROM MemberConsents WHERE MemberID=$M1")
req POST "/members/mine/$M1/consents" "$BAKA" '{"Items":[{"Purpose":"social_media","Given":1}]}'; expectCode "A HELPER CANNOT SIGN (403, 117302)" 403 117302
check "and nothing was written" "$($Q -N -e "SELECT COUNT(*) FROM MemberConsents WHERE MemberID=$M1")" "$ROWS0"
req GET /members/consents "$BAKA"; expect "consents are not on a helper's list at all" 200 '.members | length == 0'
req GET "/members/mine/$M1/consents" "$BAKA"; expectCode "one child's consents: refused too (403, 117302)" 403 117302
req POST "/signup/$SLUG/requests" "$BAKA" "{\"Who\":\"child\",\"PersonID\":$P1,$ANS,$CONS}"; expectCode "nor can a helper sign the child up (403, 117302)" 403 117302

echo "== 10. THE BOARD'S CONSENTS OVERVIEW, and its export"
req GET "/clubs/$C/consents" "$TAJ"; expect "who has which consent: Luka -- social media REVOKED, the rest given, nothing missing" 200 ".purposes == [\"notice\",\"rules\",\"photos_internal\",\"public_web\",\"social_media\"] and (.rows | length) == 1 and ([.rows[0].States[] | .State]) == [\"given\",\"given\",\"given\",\"given\",\"refused\"] and .rows[0].Missing == 0 and .rows[0].CanSign == 1 and .summary.Members == 1 and .summary.WithMissing == 0 and ([.totals[] | select(.Purpose == \"social_media\")][0] | .Refused == 1 and .Given == 0)"
req GET "/members/$M1/consents" "$TAJ"; expect "the member's rows for the club: ALL NINE, newest first, the revocation above the consent, with who signed and from what" 200 "(.rows | length) == 9 and .rows[0].Purpose == \"social_media\" and .rows[0].Given == 0 and ([.rows[] | select(.Purpose == \"social_media\") | .Given]) == [0,1,0,1] and .rows[0].SignedByName == \"Marta E2E\" and .rows[0].SignedAs == \"guardian\" and .rows[0].AppName == \"\" and .rows[8].Source == \"signup\" and .member.MemberNo == 1"
req GET "/members/$M1/consents" "$BLAG"; expectCode "the treasurer does not read consents (403, 117002)" 403 117002
req GET "/clubs/$C/consents" "$BLAG"; expectCode "nor the overview" 403 117002
req GET "/clubs/$C/consents?GroupID=$G9" "$TAJ"; expect "per group: nobody in U9" 200 '(.rows | length) == 0'
req GET "/clubs/$C/consents?GroupID=$G11" "$TAJ"; expect "per group: Luka in U11" 200 '(.rows | length) == 1 and .rows[0].Groups == "U11"'
STATUS=$(curl -s -o "$OUTDIR/privole.xlsx" -D "$TMP/h.txt" -w '%{http_code}' "$API/clubs/$C/consents/export?GroupID=$G11" -H "Authorization: Bearer $TAJ"); BODY=$(grep -i -E 'content-disposition|x-rows' "$TMP/h.txt" | tr -d '\r' | tr '\n' ' ')
[ "$STATUS" = 200 ] && echo "$BODY" | grep -q 'x-rows: 1\|X-Rows: 1' && echo "$BODY" | grep -q '.xlsx' && [ "$(head -c 2 "$OUTDIR/privole.xlsx")" = "PK" ] && ok "THE EXPORT: an Excel file with one row" || no "export"
check "the export is audited (counts, no name)" "$($Q -N -e "SELECT CONCAT(COUNT(*), '/', SUM(Summary LIKE '%Luka%')) FROM AdminActions WHERE Action='consents.export' AND TargetID=$C AND Result=1")" "1/0"

echo "== 11. A CHILD THE PARENT ALREADY HAS IS PICKED, NOT TYPED AGAIN; an adult signs up themself"
req POST /persons/children "$MAMA" "{\"Name\":\"Ema\",\"Surname\":\"Horvatić\",\"BirthDate\":\"$BIRTH9\",\"Sex\":\"f\",\"Relation\":\"mother\"}"; PE=$(j .PersonID)
PERSONS0=$($Q -N -e "SELECT COUNT(*) FROM Persons")
req POST "/signup/$SLUG/requests" "$TATA" "{\"Who\":\"child\",\"PersonID\":$PE,$ANS,$CONS}"; expectCode "a child that is not yours cannot be picked (403, 117301)" 403 117301
req POST "/signup/$SLUG/requests" "$MAMA" "{\"Who\":\"child\",\"PersonID\":$PE,\"GroupID\":$G9,$ANS,\"Consents\":{\"Notice\":1,\"Rules\":1}}"; expect "she picks Ema: no name typed" 201 '.Status == "open"'
R2=$(j .RequestID)
req GET "/signup-requests/$R2" "$TAJ"; expect "the request carries the person's name and date of birth, and says the person is known" 200 ".request.Name == \"Ema\" and .request.BirthDate[0:10] == \"$BIRTH9\" and .request.KnownPerson == 1 and .request.Oib == null and ([.request.Consents[] | select(.Given == 0) | .Purpose] | length) == 3"
req POST "/signup-requests/$R2/decide" "$TAJ" '{"Action":"approve"}'; expect "approved into the group she wanted (none given by the secretary)" 201 '.Status == "approved" and .MemberNo == 2'
M2=$(j .MemberID)
check "MATCHED, NOT MADE: the member points at the person she already had, and no person was added" "$($Q -N -e "SELECT CONCAT((SELECT PersonID FROM ClubMembers WHERE MemberID=$M2) = $PE, '/', (SELECT COUNT(*) FROM Persons) - $PERSONS0, '/', (SELECT COUNT(*) FROM Guardians WHERE ChildPersonID=$PE))")" "1/0/1"
check "Ema is in U9; her three optional purposes are 'no' on record" "$($Q -N -e "SELECT CONCAT((SELECT g.Name FROM MemberGroups mg INNER JOIN ClubGroups g ON g.GroupID=mg.GroupID WHERE mg.MemberID=$M2 AND mg.ToDate IS NULL), '/', (SELECT COUNT(*) FROM MemberConsents WHERE MemberID=$M2 AND Given=0), '/', (SELECT COUNT(*) FROM MemberConsents WHERE MemberID=$M2))")" "U9/3/5"
req GET /members/consents "$MAMA"; expect "Privole lists both children" 200 '.members | length == 2'
req PUT "/clubs/$C/signup-form" "$TAJ" "{\"Open\":1,\"IntroText\":\"Dobro došli u E11!\",\"Purposes\":[\"social_media\",\"photos_internal\",\"public_web\"],\"PublicPage\":1,\"OpenGroupIDs\":[$G9,$G11,$GV]}"
req POST "/signup/$SLUG/requests" "$CLAN" "{\"Who\":\"self\",\"Name\":\"Cvita\",\"Surname\":\"Odrasla\",\"BirthDate\":\"1985-02-02\",\"GroupID\":$GV,$ANS,$CONS}"; expect "AN ADULT SIGNS UP THEMSELF" 201 '.Status == "open"'
R3=$(j .RequestID)
req POST "/signup-requests/$R3/decide" "$PRES" '{"Action":"approve"}'; expect "the president approves" 201 '.Status == "approved" and .MemberNo == 3'
M3=$(j .MemberID)
check "the member is the sender's own person; the consents are signed 'self'; the contact row is 'self'" "$($Q -N -e "SELECT CONCAT((SELECT p.UserID FROM ClubMembers m INNER JOIN Persons p ON p.PersonID=m.PersonID WHERE m.MemberID=$M3) = $(uidOf clan), '/', (SELECT COUNT(*) FROM MemberConsents WHERE MemberID=$M3 AND SignedAs='self'), '/', (SELECT Relation FROM MemberContacts WHERE MemberID=$M3))")" "1/5/self"
req POST "/members/mine/$M3/consents" "$CLAN" '{"Items":[{"Purpose":"photos_internal","Given":0}]}'; expect "a member of full age signs for themself" 201 '.Written == 1 and .member.Level == "own" and .member.CanSign == 1'

echo "== 12. A REFUSAL NEEDS A REASON; a withdrawn request cannot be approved"
OIBF=$(oib)
req POST "/signup/$SLUG/requests" "$TATA" "{\"Who\":\"child\",\"Name\":\"Filip\",\"Surname\":\"Babić\",\"BirthDate\":\"$BIRTH11\",\"Relation\":\"father\",\"Oib\":\"$OIBF\",$ANS,$CONS}"; R4=$(j .RequestID); expect "the father sends a request with no group ('the club decides')" 201 '.Status == "open"'
req POST "/signup-requests/$R4/decide" "$TAJ" '{"Action":"approve"}'; expectCode "approving needs a group then (117577)" 406 117577
req POST "/signup-requests/$R4/decide" "$TAJ" '{"Action":"refuse"}'; expectCode "a refusal needs its reason (117576)" 406 117576
LOGFROM=$(wc -l < "$LOG")
req POST "/signup-requests/$R4/decide" "$TAJ" '{"Action":"refuse","Text":"Grupa U11 je popunjena do proljeća."}'; expect "REFUSED WITH A REASON" 201 '.Status == "refused" and .MemberID == null'
sleep 1
check "the request keeps the reason; the OIB typed on the form is cleared; no member was made" "$($Q -N -e "SELECT CONCAT(Status, '/', DecideReason, '/', OibEnc IS NULL, '/', OibHash IS NULL, '/', MemberID IS NULL) FROM SignupRequests WHERE RequestID=$R4")" "refused/Grupa U11 je popunjena do proljeća./1/1/1"
check "the father got the alert and the mail" "$($Q -N -e "SELECT COUNT(*) FROM Notifications WHERE Type='signup_decided' AND UserID=$(uidOf tata) AND RefID=$R4")/$(mailsOf signup_decided)" "1/1"
req GET /signup/requests "$TATA"; expect "he sees the reason" 200 '.requests[0].Status == "refused" and .requests[0].DecideReason == "Grupa U11 je popunjena do proljeća."'
req POST "/signup/$SLUG/requests" "$TATA" "{\"Who\":\"child\",\"Name\":\"Filip\",\"Surname\":\"Babić\",\"BirthDate\":\"$BIRTH11\",\"Relation\":\"father\",\"Oib\":\"$OIBF\",\"GroupID\":$G11,$ANS,$CONS}"; R5=$(j .RequestID); expect "he may ask again" 201 '.Status == "open"'
req POST "/signup/requests/$R5/withdraw" "$MAMA"; expectCode "only the sender withdraws (117572)" 406 117572
req POST "/signup/requests/$R5/withdraw" "$TATA"; expect "HE WITHDRAWS IT" 201 '.Status == "withdrawn"'
check "withdrawn, the OIB cleared" "$($Q -N -e "SELECT CONCAT(Status, '/', OibEnc IS NULL) FROM SignupRequests WHERE RequestID=$R5")" "withdrawn/1"
req POST "/signup-requests/$R5/decide" "$TAJ" "{\"Action\":\"approve\",\"GroupID\":$G11}"; expectCode "a withdrawn request cannot be approved (117572)" 406 117572
req GET "/clubs/$C/signup-requests?Status=all" "$TAJ"; expect "the club's list with every status" 200 '(.requests | length) == 5 and .summary.Open == 0 and ([.requests[].Status] | sort) == ["approved","approved","approved","refused","withdrawn"]'
req POST "/signup/$SLUG/requests" "$TATA" "{\"Who\":\"child\",\"Name\":\"Dupli\",\"Surname\":\"Oib\",\"BirthDate\":\"$BIRTH11\",\"Relation\":\"father\",\"Oib\":\"$OIBL\",\"GroupID\":$G11,$ANS,$CONS}"; R6=$(j .RequestID)
req GET "/signup-requests/$R6" "$TAJ"; expect "a request with a member's OIB: the secretary is warned" 200 ".request.SameOibMemberID == $M1"
req POST "/signup-requests/$R6/decide" "$TAJ" '{"Action":"approve"}'; expectCode "and the approval is refused: that OIB is a member already (117503)" 406 117503
check "nothing was written by the refused approval (no number spent)" "$($Q -N -e "SELECT CONCAT((SELECT LastNo FROM MemberCounters WHERE ClubID=$C), '/', (SELECT COUNT(*) FROM ClubMembers WHERE ClubID=$C))")" "3/3"
req POST "/signup/requests/$R6/withdraw" "$TATA"

echo "== 13. AFTER A CLAIM (task 10) THE CONSENTS ARE MISSING until the guardian answers"
req POST "/clubs/$C/members" "$TAJ" "{\"Name\":\"Nika\",\"Surname\":\"Stara\",\"BirthDate\":\"$BIRTH9\",\"GroupIDs\":[$G9]}"; M4=$(j .MemberID)
req GET "/clubs/$C/consents" "$TAJ"; expect "the overview: a record nobody claimed misses everything and nobody can sign for it" 200 "([.rows[] | select(.MemberID == $M4)][0] | .Missing == 5 and .CanSign == 0) and .summary.WithMissing == 1 and .summary.CannotSign == 1 and .summary.Members == 4"
STATUS=$(curl -s -o "$OUTDIR/pismo.pdf" -w '%{http_code}' -X POST "$API/clubs/$C/members/claim-letters" -H "Authorization: Bearer $TAJ" -H 'Content-Type: application/json' --data "{\"MemberIDs\":[$M4]}")
CODE=$(node bin/pdfClaimCodes.js "$OUTDIR/pismo.pdf" | head -1)
req POST /members/claim "$TATA" "{\"Code\":\"$CODE\",\"As\":\"guardian\",\"Relation\":\"father\"}"; expect "the father claims Nika with the letter's code" 201 ".MemberID == $M4"
req GET /members/consents "$TATA"; expect "THE FIRST RUN ASKS FOR WHAT IS MISSING: the notice, the rules and the three purposes" 200 ".members | length == 1 and .[0].MemberID == $M4 and .[0].Missing == [\"notice\",\"rules\",\"photos_internal\",\"public_web\",\"social_media\"] and ([.[0].States[].State] | unique) == [\"none\"]"
req POST "/members/mine/$M4/consents" "$TATA" '{"Items":[{"Purpose":"notice","Given":1},{"Purpose":"rules","Given":1},{"Purpose":"photos_internal","Given":1},{"Purpose":"public_web","Given":0},{"Purpose":"social_media","Given":0}],"AppName":"naterenu","Locale":"hr"}'
expect "he answers them all: five rows, nothing missing (a 'no' is an answer)" 201 '.Written == 5 and (.missing | length) == 0'
check "the rows carry the API's versions (the rules: the club's) and where they were signed" "$($Q -N -e "SELECT CONCAT(SUM(Purpose='rules' AND TextVersion='$RV'), '/', SUM(Purpose='notice' AND TextVersion REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}\$'), '/', SUM(Source='app' AND AppName='naterenu' AND Locale='hr' AND DeviceID='$(devOf tata)')) FROM MemberConsents WHERE MemberID=$M4")" "1/1/5"
req GET "/clubs/$C/consents" "$TAJ"; expect "the overview: nothing missing anywhere" 200 '.summary.WithMissing == 0 and .summary.CannotSign == 0'

echo "== 14. THE CLUB'S RULES AS A PDF; new rules are a new version"
printf '%%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%%%EOF\n' > "$OUTDIR/pravila.pdf"
echo "nije pdf" > "$TMP/x.pdf"
up(){ local out; out=$(curl -s -w '\n%{http_code}' -X POST "$API/clubs/$C/signup-form/rules-file" -H "Authorization: Bearer $1" -F "file=@$2;filename=$3"); STATUS=$(echo "$out" | tail -1); BODY=$(echo "$out" | sed '$d'); }
req GET "/public/clubs/$SLUG/rules" ""; expectCode "no file yet (117579)" 406 117579
up "$TAJ" "$TMP/x.pdf" "pravila.pdf"; expectCode "a file that is not a PDF is refused (42110)" 406 42110
up "$BLAG" "$OUTDIR/pravila.pdf" "pravila.pdf"; expectCode "the treasurer does not upload (403, 117002)" 403 117002
up "$TAJ" "$OUTDIR/pravila.pdf" "Pravila kluba.pdf"; expect "the secretary uploads the rules" 201 '.HasRulesFile == 1 and .RulesFileName == "Pravila kluba.pdf"'
STATUS=$(curl -s -o "$TMP/out.pdf" -D "$TMP/h.txt" -w '%{http_code}' "$API/public/clubs/$SLUG/rules"); BODY=$(grep -i 'content-type' "$TMP/h.txt")
[ "$STATUS" = 200 ] && echo "$BODY" | grep -q 'application/pdf' && cmp -s "$TMP/out.pdf" "$OUTDIR/pravila.pdf" && ok "anybody reads the PDF while the form is open" || no "public rules"
STATUS=$(curl -s -o "$TMP/out2.pdf" -w '%{http_code}' "$API/members/mine/$M1/rules-file" -H "Authorization: Bearer $MAMA"); cmp -s "$TMP/out2.pdf" "$OUTDIR/pravila.pdf" && [ "$STATUS" = 200 ] && ok "a guardian reads it from Privole" || no "member rules file"
STATUS=$(curl -s -o /dev/null -w '%{http_code}' "$API/members/mine/$M1/rules-file" -H "Authorization: Bearer $BAKA"); check "a helper does not (403)" "$STATUS" 403
check "the file is a private key under the club's prefix, known to the sweep" "$($Q -N -e "SELECT RulesFileS3Key LIKE 'clubs/$C/rules-%.pdf' FROM SignupForms WHERE ClubID=$C")" 1
sleep 1
req PUT "/clubs/$C/signup-form" "$TAJ" "{\"Open\":1,\"IntroText\":\"Dobro došli u E11!\",\"Purposes\":[\"social_media\",\"photos_internal\",\"public_web\"],\"RulesText\":\"1. Dolazimo na vrijeme.\\n2. Navijamo pristojno.\\n3. Novo pravilo.\",\"PublicPage\":1}"
expect "the rules' text changes: a new version" 200 ".RulesVersion != \"$RV\""
req GET /members/consents "$MAMA"; expect "THE GUARDIANS ARE ASKED AGAIN: the rules were accepted in an older version" 200 '([.members[] | .Missing] | unique) == [["rules"]] and ([.members[0].States[] | select(.Purpose == "rules")][0] | .State == "given" and .Outdated == 1)'
req POST "/members/mine/$M1/consents" "$MAMA" '{"Items":[{"Purpose":"rules","Given":1}]}'; expect "she accepts the new rules: a new row with the new version" 201 '.Written == 1 and (.missing | length) == 0'
req DELETE "/clubs/$C/signup-form/rules-file" "$TAJ"; expect "the file is taken away" 200 '.HasRulesFile == 0'
req GET "/public/clubs/$SLUG/rules" ""; expectCode "and is gone for everybody (117579)" 406 117579

echo "== 15. the form closed again; export and erase; what the logs hold"
req PUT "/clubs/$C/signup-form" "$TAJ" "{\"Open\":0,\"Purposes\":[\"photos_internal\"],\"PublicPage\":1}"; expect "the secretary closes the form and asks one purpose only" 200 '.Open == 0'
req GET "/public/clubs/$SLUG/signup-form" ""; expectCode "the form is closed for everybody (117562)" 406 117562
req GET "/public/clubs/$SLUG" ""; expect "the page stays, without 'Upiši se'" 200 '.club.FormOpen == 0'
req GET /members/consents "$MAMA"; expect "Privole shows only what the club asks now (the old rows stay in the table)" 200 '([.members[0].States[].Purpose]) == ["notice","rules","photos_internal"]'
check "the export of the mother's data holds her requests and every consent she signed" "$($Q -N -e "CALL UserDataExportGet($(uidOf mama), 0)" 2>/dev/null | grep -c -E '^(signupRequestsByYou|memberConsentsSignedByYou)')" "$(( 2 + $($Q -N -e "SELECT COUNT(*) FROM MemberConsents WHERE SignedByUserID=$(uidOf mama)") ))"
CONSENTS0=$($Q -N -e "SELECT COUNT(*) FROM MemberConsents WHERE ClubID=$C")
check "no consent row of the club was ever changed: every purpose's first row still says what was signed on the form" "$($Q -N -e "SELECT COUNT(*) FROM MemberConsents k INNER JOIN SignupRequests r ON r.RequestID=k.SignupRequestID, JSON_TABLE(r.Consents, '\$[*]' COLUMNS (Purpose VARCHAR(30) PATH '\$.Purpose', Given INT PATH '\$.Given', Version VARCHAR(40) PATH '\$.Version')) j WHERE k.ClubID=$C AND j.Purpose COLLATE utf8mb4_unicode_ci = k.Purpose AND (j.Given <> k.Given OR j.Version COLLATE utf8mb4_unicode_ci <> k.TextVersion OR k.SignedAt <> r.CreatedAt)")" 0
check "no request body is in the API's log (no OIB, no answer, no reason)" "$(grep -c -E "$OIBL|$OIBF|NK Stari|popunjena do proljeća|Je li Luka" "$LOG")" 0
check "no proc failed (Log4Procedures is empty)" "$($Q -N -e "SELECT COUNT(*) FROM Log4Procedures")" 0
check "the consents are all still there" "$($Q -N -e "SELECT COUNT(*) FROM MemberConsents WHERE ClubID=$C")" "$CONSENTS0"

echo
echo "== $PASSES passed, $FAILS failed"
[ "$FAILS" = 0 ] || exit 1
