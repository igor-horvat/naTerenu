#!/bin/bash
# ---------------------------------------------------------------------------
# Loads the DEMO DATA (mysql/defaultData/demoData.sql; PLAN §11 task 02) into the LOCAL
# database: "NK Primjer" (active) with a president, a treasurer, a secretary, two coaches, a
# season, a section and three groups; parents with children -- a child with a mother, a father
# and a grandmother as helper; two siblings whose parents each have a link to both; a parent
# alone with one child; a child of 16 with an own account -- and a second club, "KK Primjer"
# (in setup), where one of those parents is the treasurer; and our admin (Users.Role 0) for
# the console; and (task 08) the club's MEMBER RECORDS: nine tied to those persons and thirty
# more, in the three groups, some with data missing (mysql/defaultData/demoMembers.sql + the
# encrypted OIBs from bin/seedDemoOibs.js); and (task 10) invitations, guardians' requests, a named
# payer and one claim code (demoClaims.sql + bin/seedDemoClaimCode.js); and (task 11) the sign-up form, two sign-up
# requests and the children's consents (demoSignup.sql); and (task 12) fee plans, discounts, opening balances, an issued
# charge run and a draft (demoFees.sql); and (task 13) the slips of that run, mailed by the API's worker
# (demoSlips.sql); and (task 14) a member's credit applied and one cash payment with its confirmation (demoPayments.sql);
# and (task 15) a reminder pause and the daily reminder step as of 12.11.2026 (demoDunning.sql); (task 16) the calendar
# (demoEvents.sql); and (task 17) the last 21 days' attendance sheets (demoAttendance.sql); and (task 18) the chat: the
# conversations (demoChat.sql) and their encrypted messages, a report, a kept copy and a concern (bin/seedDemoChat.js); and
# (task 19) four announcements -- important, corrected, withdrawn, one already opened -- and a switched-off mail (demoAnnouncements.sql);
# and (task 20) the players' medical exams -- valid, running out, expired, shortened, one entered by a mother, one by a player and
# confirmed -- and the first rows of the sensitive-data log (demoMedical.sql); and (task 21) the coach register -- a level 1 coach
# alone on U9, a register not entered, a licence running out, a coach's open proposal -- and the criminal-record certificates: one
# due again soon, one missing, a father added as a driver with his check requested (demoBackground.sql); and (task 22) the treasury --
# the cash box and the bank account with their openings, a closed October, cash bills, a deposit, a suggested expense (demoTreasury.sql);
# and (task 23) the books' header and November's cash entries with a storno pair, two pages of each book (demoBooks.sql); and
# (task 24) Glas kluba: three polls -- closed with results, anonymous and open, a coach's -- and decisions 1-4/2026, the fourth
# correcting the second (demoGlas.sql); and (task 25) Luka Horvat's certificate running out (his mother's entry), the club's
# obligations as the daily step makes them and one line dismissed by the secretary with a note (demoHome.sql); and (task 26) NK
# Primjer's export asked by its president (the running API builds the ZIP) and KK Primjer's request to close (demoDataRights.sql).
# The code profile only: it refuses on the server,
# whatever the .env says.
#
#   bash bin/seedDemo.sh          # once, after bin/createTablesInDB.sh (which calls it by
#                                 # itself in the code profile; SKIP_DEMO=1 there skips it)
#
# * Every account gets its OWN random password (openssl). They are PRINTED HERE, ONCE, and
#   stored nowhere else -- the database holds only SHA-256(password + salt), as the API does.
#   Lost them? Rebuild the schema (bin/createTablesInDB.sh), or use "forgot password".
# * Runs once: demoData.sql does nothing when a demo account (@naterenu.test) exists.
# ---------------------------------------------------------------------------
source $(dirname ${0})"/basicExports.sh" || exit 1
cd ${HOMEDIR}

if [ "${ON_SERVER}" = "1" ] || [ "${DEPLOY_ENV}" != "code" ]; then
    echo "ERROR: demo data is for the local (code) profile only." >&2
    exit 1
fi
resolveDbCreds || exit 1
command -v openssl >/dev/null 2>&1 || { echo "ERROR: openssl not found" >&2; exit 1; }

# tag | e-mail | name | surname | Users.Role (0 = our admin, 2 = everybody else) | what
ACCOUNTS="admin|admin@naterenu.test|Demo|Administrator|0|our admin (console)
pres|predsjednik@naterenu.test|Zoran|Predsjednić|2|president, NK Primjer
treas|blagajnik@naterenu.test|Blaženka|Blagajnić|2|treasurer, NK Primjer
sec|tajnik@naterenu.test|Tanja|Tajnić|2|secretary, NK Primjer (safeguarding contact)
coach1|trener1@naterenu.test|Tomislav|Trenerić|2|coach, NK Primjer: U9 and U11
coach2|trener2@naterenu.test|Tina|Jurić|2|coach, NK Primjer: U13 (assistant in U11)
mama1|mama.horvat@naterenu.test|Ana|Horvat|2|mother (guardian) of Luka Horvat
tata1|tata.horvat@naterenu.test|Ivan|Horvat|2|father (guardian) of Luka Horvat
baka1|baka.horvat@naterenu.test|Marija|Horvat|2|grandmother (helper) of Luka Horvat
mama2|mama.kovac@naterenu.test|Petra|Kovač|2|mother (guardian) of Ema and Filip Kovač
tata2|tata.kovac@naterenu.test|Marko|Kovač|2|father (guardian) of Ema and Filip Kovač; treasurer, KK Primjer
mama3|mama.babic@naterenu.test|Sanja|Babić|2|mother, alone, of Nika Babić
mama4|mama.maric@naterenu.test|Ivana|Marić|2|mother (guardian) of Dino Marić
dino|dino.maric@naterenu.test|Dino|Marić|2|a child of 16 with an own account
preskk|predsjednik.kk@naterenu.test|Kristina|Košarić|2|president, KK Primjer
prestk|predsjednik.tk@naterenu.test|Tea|Tenisić|2|president, TK Primjer (tennis)
coachtk|trener.tk@naterenu.test|Toni|Reketić|2|coach, TK Primjer: Teniska škola U10 and Odrasli
mamatk|mama.servic@naterenu.test|Lana|Servić|2|mother (guardian) of Mia Servić, TK Primjer
igractk|igrac.tk@naterenu.test|Boris|Lobić|2|an adult player, TK Primjer (Odrasli)"

SQL="CREATE TEMPORARY TABLE tmpDemoUsers (\`Tag\` VARCHAR(20) NOT NULL PRIMARY KEY, \`Email\` VARCHAR(100) NOT NULL, \`Name\` VARCHAR(50) NOT NULL, \`Surname\` VARCHAR(50) NOT NULL, \`Role\` TINYINT UNSIGNED NOT NULL, \`Salt\` VARCHAR(25) NOT NULL, \`Password\` VARCHAR(40) NOT NULL);"
TABLE=""
while IFS='|' read -r tag email name surname role what; do
    # The API's password rule (common/validation/password.validation.ts): 8+, lower, upper, digit.
    pw="Nt$(openssl rand -hex 5)Q7"
    salt="$(openssl rand -hex 10)"
    SQL="${SQL}
INSERT INTO tmpDemoUsers VALUES ('${tag}', '${email}', '${name}', '${surname}', ${role}, '${salt}', '${pw}');"
    TABLE="${TABLE}$(printf '  %-30s %-18s %s' "${email}" "${pw}" "${what}")
"
done <<< "${ACCOUNTS}"

OUT=$( { printf '%s\n' "${SQL}"; sed '/^USE /d' mysql/defaultData/demoData.sql; } \
       | mysql --default-character-set=utf8mb4 -h ${HOSTNAME} -u ${USER} --password="${PASSWORD}" ${DATABASE} -N -B 2>&1 \
       | grep -v "Using a password on the command line" )
echo "${OUT}"

# ---- task 08: the member records of "NK Primjer" (mysql/defaultData/demoMembers.sql) ----------
# Loaded after the demo data -- also into a database that already holds the demo data of an
# earlier task (it runs once: when the demo club has no member yet). THE OIBs are added by
# bin/seedDemoOibs.js: an OIB is stored only encrypted with the API's key, so plain SQL cannot
# seed one (it needs dist/: `npm run build`; without it the members simply have no OIB).
M() { mysql --default-character-set=utf8mb4 -h ${HOSTNAME} -u ${USER} --password="${PASSWORD}" ${DATABASE} -N -B "$@" 2>&1 | grep -v "Using a password on the command line"; }
sed '/^USE /d' mysql/defaultData/demoMembers.sql | M
DEMO_CLUB="$(M -e "SELECT ClubID FROM Clubs WHERE Slug = 'nk-primjer'")"
if [ -n "${DEMO_CLUB}" ]; then
    if OIBS="$(node bin/seedDemoOibs.js "${DEMO_CLUB}")"; then
        printf '%s\n' "${OIBS}" | M
        echo "demo members: $(M -e "SELECT CONCAT(COUNT(*), ' records, ', SUM(OibHash IS NULL), ' without an OIB') FROM ClubMembers WHERE ClubID = ${DEMO_CLUB}")"
    else
        echo "demo members: loaded WITHOUT OIBs (see the message above)."
    fi
fi

# ---- task 09: the demo club's import log and remembered mapping (mysql/defaultData/demoImport.sql) ----
# Idempotent, and also loaded into an older demo database. The sample file to try the import with is
# docs/samples/clanovi-primjer.xlsx (node bin/makeImportSample.js writes it again).
sed '/^USE /d' mysql/defaultData/demoImport.sql | M
[ -n "${DEMO_CLUB}" ] && echo "demo import: $(M -e "SELECT CONCAT(COUNT(*), ' import(s) in the log') FROM ImportBatches WHERE ClubID = ${DEMO_CLUB}"); try docs/samples/clanovi-primjer.xlsx in Članovi -> Uvoz iz Excela"

# ---- task 10: guardians, invitations and claims (mysql/defaultData/demoClaims.sql) ----------------
# Idempotent, and also loaded into an older demo database: the guardians' own contact rows, a named
# payer, a few invitations (pending, expired, revoked) and three requests of guardians. ONE CLAIM CODE
# is made for a demo member with no e-mail on record and shown here ONCE (only its keyed hash is
# stored, so it needs dist/ and the key: bin/seedDemoClaimCode.js); a database that already has a
# live demo code gets no new one -- print a letter in Članovi -> Pozivnice instead.
sed '/^USE /d' mysql/defaultData/demoClaims.sql | M
if [ -n "${DEMO_CLUB}" ]; then
    echo "demo claims: $(M -e "SELECT CONCAT((SELECT COUNT(*) FROM MemberInvites WHERE ClubID = ${DEMO_CLUB}), ' invitation(s), ', (SELECT COUNT(*) FROM MemberRequests WHERE ClubID = ${DEMO_CLUB} AND Status = 'open'), ' open request(s)')")"
    CLAIM_MEMBER="$(M -e "SELECT m.MemberID FROM ClubMembers m WHERE m.ClubID = ${DEMO_CLUB} AND m.PersonID IS NULL AND m.LeftDate IS NULL AND m.BirthDate IS NOT NULL AND NOT EXISTS (SELECT 1 FROM MemberContacts k WHERE k.MemberID = m.MemberID AND k.Email <> '') AND NOT EXISTS (SELECT 1 FROM ClubMembers o WHERE o.ClubID = m.ClubID AND o.ClaimCodeHash IS NOT NULL AND o.ClaimCodeExpiresAt > NOW()) ORDER BY m.MemberNo LIMIT 1")"
    if [ -n "${CLAIM_MEMBER}" ] && CLAIM="$(node bin/seedDemoClaimCode.js)"; then
        M -e "UPDATE ClubMembers SET ClaimCodeHash = '${CLAIM##*$'\t'}', ClaimCodeAt = NOW(), ClaimCodeExpiresAt = NOW() + INTERVAL 90 DAY WHERE MemberID = ${CLAIM_MEMBER}"
        echo "demo claim code (shown once): ${CLAIM%%$'\t'*}  for $(M -e "SELECT CONCAT(Name, ' ', Surname, ', member no. ', MemberNo) FROM ClubMembers WHERE MemberID = ${CLAIM_MEMBER}")  -- open /p/${CLAIM%%$'\t'*} in the app"
    fi
fi

# ---- task 11: the sign-up form, two requests and the children's consents (mysql/defaultData/demoSignup.sql) ----
# Idempotent, and also loaded into an older demo database (once: while the demo club has no form).
sed '/^USE /d' mysql/defaultData/demoSignup.sql | M
[ -n "${DEMO_CLUB}" ] && echo "demo sign-up: $(M -e "SELECT CONCAT('form ', IF((SELECT Open FROM SignupForms WHERE ClubID = ${DEMO_CLUB}) = 1, 'open', 'closed'), ', ', (SELECT COUNT(*) FROM SignupRequests WHERE ClubID = ${DEMO_CLUB}), ' request(s), ', (SELECT COUNT(*) FROM MemberConsents WHERE ClubID = ${DEMO_CLUB}), ' consent row(s)')")  -- the form: /k/nk-primjer/upis in the app, the page: /k/nk-primjer on the site"

# ---- task 12: fee plans, a member's discounts, opening balances, an issued run and a draft (mysql/defaultData/demoFees.sql) ----
# Idempotent, and also loaded into an older demo database (once: while the demo club has no fee plan). Written through the
# real procedures as the treasurer, so the amounts and the HR01 references are the app's own; their result sets are not shown.
sed '/^USE /d' mysql/defaultData/demoFees.sql | M > /dev/null
[ -n "${DEMO_CLUB}" ] && echo "demo fees: $(M -e "SELECT CONCAT((SELECT COUNT(*) FROM FeePlans WHERE ClubID = ${DEMO_CLUB}), ' plan(s), ', (SELECT COUNT(*) FROM Charges WHERE ClubID = ${DEMO_CLUB}), ' charge(s), ', (SELECT COUNT(*) FROM ChargeRuns WHERE ClubID = ${DEMO_CLUB} AND Status = 'draft'), ' draft run(s)')")  -- the console's Članarine; 'Članarine' in the app for the parents"

# ---- task 13: the HUB-3A slips (mysql/defaultData/demoSlips.sql) ----
# A fresh build has them already (issuing the run queued them); an older demo database gets them queued now, as the
# treasurer's "Pošaljite neposlane". The API's minute job mails them (locally only logged: the PDF's name, the links).
sed '/^USE /d' mysql/defaultData/demoSlips.sql | M > /dev/null
[ -n "${DEMO_CLUB}" ] && echo "demo slips: $(M -e "SELECT CONCAT((SELECT COUNT(*) FROM Slips WHERE ClubID = ${DEMO_CLUB} AND ReplacedAt IS NULL), ' slip(s) for ', (SELECT COUNT(DISTINCT PayerUserID) FROM Slips WHERE ClubID = ${DEMO_CLUB}), ' payer(s), ', (SELECT COUNT(*) FROM Slips WHERE ClubID = ${DEMO_CLUB} AND MailState = 'queued'), ' waiting for the API to mail them')")  -- the console's Članarine -> Uplatnice; 'Plati' in the app"

# ---- task 14: payments -- Ema's credit applied, one cash payment with its confirmation (mysql/defaultData/demoPayments.sql) ----
# Idempotent, and also loaded into an older demo database (once: while the demo club has no payment). The statements to try
# are docs/samples/izvadak-primjer.xml and .csv (bin/makeStatementSample.js): imported by hand in Izvadci i uplate.
sed '/^USE /d' mysql/defaultData/demoPayments.sql | M > /dev/null
[ -n "${DEMO_CLUB}" ] && echo "demo payments: $(M -e "SELECT CONCAT((SELECT COUNT(*) FROM Payments WHERE ClubID = ${DEMO_CLUB}), ' payment(s), ', (SELECT COUNT(*) FROM Payments WHERE ClubID = ${DEMO_CLUB} AND Method = 'cash'), ' in cash, ', (SELECT COUNT(*) FROM BankStatements WHERE ClubID = ${DEMO_CLUB}), ' statement(s)')")  -- try docs/samples/izvadak-primjer.xml and .csv in Izvadci i uplate"

# ---- task 15: reminders -- a pause, the daily step as of 12.11.2026 (mysql/defaultData/demoDunning.sql) ----
# Idempotent, and also loaded into an older demo database (once: while the demo club has no pause and nothing reminded). On a fresh
# build the step STOPS (a bank account and no statement yet); where the samples were imported on 12.11. it queues the "3 days before"
# reminders and the running API sends them.
sed '/^USE /d' mysql/defaultData/demoDunning.sql | M > /dev/null
[ -n "${DEMO_CLUB}" ] && echo "demo reminders: $(M -e "SELECT CONCAT((SELECT COUNT(*) FROM DunningPauses WHERE ClubID = ${DEMO_CLUB} AND EndedAt IS NULL), ' pause(s), ', (SELECT COUNT(*) FROM DunningSent WHERE ClubID = ${DEMO_CLUB}), ' reminder row(s), ', IFNULL((SELECT CONCAT('last statement ', DATE(MAX(ImportedAt))) FROM BankStatements WHERE ClubID = ${DEMO_CLUB}), 'no statement: the step waits for one'))")  -- the console's Dužnici i opomene"

sed '/^USE /d' mysql/defaultData/demoEvents.sql | M > /dev/null
[ -n "${DEMO_CLUB}" ] && echo "demo calendar: $(M -e "SELECT CONCAT((SELECT COUNT(*) FROM Events WHERE ClubID = ${DEMO_CLUB} AND DeletedAt IS NULL), ' event(s) (3 weekly series), ', (SELECT COUNT(*) FROM EventExceptions x INNER JOIN Events e ON e.EventID = x.EventID WHERE e.ClubID = ${DEMO_CLUB}), ' changed occurrence(s), ', (SELECT COUNT(*) FROM EventReplies r INNER JOIN Events e ON e.EventID = r.EventID WHERE e.ClubID = ${DEMO_CLUB}), ' answer(s)')")  -- Raspored in the app's Moje mode, Danas in Klub mode, the console's Kalendar"

# ---- task 17: attendance -- the last 21 days' training sheets, a guest, a correction (mysql/defaultData/demoAttendance.sql) ----
# Idempotent, and also loaded into an older demo database (once: while the demo club has no attendance). Days counted from today.
sed '/^USE /d' mysql/defaultData/demoAttendance.sql | M > /dev/null
[ -n "${DEMO_CLUB}" ] && echo "demo attendance: $(M -e "SELECT CONCAT((SELECT COUNT(DISTINCT EventID, OccurDate) FROM Attendance WHERE ClubID = ${DEMO_CLUB}), ' sheet(s), ', (SELECT COUNT(*) FROM Attendance WHERE ClubID = ${DEMO_CLUB} AND Kind = 'member'), ' mark(s), ', (SELECT COUNT(*) FROM AttendanceChanges WHERE ClubID = ${DEMO_CLUB}), ' change(s)')")  -- Klub › Danas / Evidencija in the app, Evidencija dolazaka in the console"

# ---- task 18: the chat -- the conversations (mysql/defaultData/demoChat.sql), then the messages (bin/seedDemoChat.js) ----
# Idempotent, and also loaded into an older demo database (once: while the demo club has no message). The conversations go
# through the real procs (ChatRosterSync & co.); a message's text is stored only ENCRYPTED with the API's key, so the messages
# come from bin/seedDemoChat.js (it needs dist/ and FIELD_ENCRYPTION_KEY; without them the conversations stay empty).
sed '/^USE /d' mysql/defaultData/demoChat.sql | M > /dev/null
if [ -n "${DEMO_CLUB}" ] && [ "$(M -e "SELECT COUNT(*) FROM Messages WHERE ClubID = ${DEMO_CLUB} AND Kind <> 'system'")" = "0" ]; then
    CV() { M -e "SELECT IFNULL(MAX(ConversationID), 0) FROM Conversations WHERE ClubID = ${DEMO_CLUB} AND $1"; }
    G11="$(M -e "SELECT g.GroupID FROM ClubGroups g JOIN Seasons s ON s.SeasonID = g.SeasonID AND s.IsCurrent = 1 WHERE g.ClubID = ${DEMO_CLUB} AND g.Name = 'U11' LIMIT 1")"
    G13="$(M -e "SELECT g.GroupID FROM ClubGroups g JOIN Seasons s ON s.SeasonID = g.SeasonID AND s.IsCurrent = 1 WHERE g.ClubID = ${DEMO_CLUB} AND g.Name = 'U13' LIMIT 1")"
    if CHAT="$(node bin/seedDemoChat.js "${DEMO_CLUB}" "u11=$(CV "SystemKey = 'group:${G11}'")" "u11p=$(CV "SystemKey = 'parents:${G11}'")" \
            "u13=$(CV "SystemKey = 'group:${G13}'")" "staff=$(CV "SystemKey = 'staff'")" "board=$(CV "SystemKey = 'board'")" \
            "player=$(CV "Kind = 'player'")" "turnir=$(CV "Kind = 'custom'")" "direct=$(CV "Kind = 'direct'")")"; then
        printf '%s\n' "${CHAT}" | M > /dev/null
    else
        echo "demo chat: the conversations WITHOUT messages (see the message above)."
    fi
fi
[ -n "${DEMO_CLUB}" ] && echo "demo chat: $(M -e "SELECT CONCAT((SELECT COUNT(*) FROM Conversations WHERE ClubID = ${DEMO_CLUB}), ' conversation(s), ', (SELECT COUNT(*) FROM Messages WHERE ClubID = ${DEMO_CLUB} AND Kind <> 'system'), ' message(s), ', (SELECT COUNT(*) FROM MessageReports WHERE ClubID = ${DEMO_CLUB}), ' report(s), ', (SELECT COUNT(*) FROM MessageKept WHERE ClubID = ${DEMO_CLUB}), ' kept copy(ies), ', (SELECT COUNT(*) FROM ConcernReports WHERE ClubID = ${DEMO_CLUB}), ' concern(s)')")  -- Poruke in the app (both modes); Klub › Zaštita djece for the safeguarding contact (tajnik@)"

# ---- task 19: the club's announcements (mysql/defaultData/demoAnnouncements.sql) ----
# Idempotent, and also loaded into an older demo database (once: while the demo club has none). Through the real procs; the
# running API's minute job mails the queued ones (logged only in the code profile).
sed '/^USE /d' mysql/defaultData/demoAnnouncements.sql | M > /dev/null
[ -n "${DEMO_CLUB}" ] && echo "demo announcements: $(M -e "SELECT CONCAT((SELECT COUNT(*) FROM ClubAnnouncements WHERE ClubID = ${DEMO_CLUB}), ' announcement(s), ', (SELECT COUNT(*) FROM ClubAnnouncementRecipients r JOIN ClubAnnouncements a ON a.AnnouncementID = r.AnnouncementID WHERE a.ClubID = ${DEMO_CLUB}), ' recipient row(s), ', (SELECT COUNT(*) FROM ClubAnnouncementRecipients r JOIN ClubAnnouncements a ON a.AnnouncementID = r.AnnouncementID WHERE a.ClubID = ${DEMO_CLUB} AND r.MailState = 'queued'), ' mail(s) queued')")  -- Poruke › Obavijesti in the app, Obavijesti in the console"

# ---- task 20: medical certificates and the sensitive-data log (mysql/defaultData/demoMedical.sql) ----
# Idempotent, and also loaded into an older demo database (once: while the demo club has no check). Through the real procs
# (the log rows they write have no app: the seed has no session). The reminders and the digest are the API's daily step.
sed '/^USE /d' mysql/defaultData/demoMedical.sql | M > /dev/null
[ -n "${DEMO_CLUB}" ] && echo "demo medical: $(M -e "SELECT CONCAT((SELECT COUNT(*) FROM MedicalChecks WHERE ClubID = ${DEMO_CLUB}), ' exam(s) recorded, ', (SELECT COUNT(*) FROM MedicalChecks WHERE ClubID = ${DEMO_CLUB} AND EnteredBy <> 'staff' AND ConfirmedAt IS NULL), ' entered by a parent and not confirmed, ', (SELECT COUNT(*) FROM SensitiveAccessLog WHERE ClubID = ${DEMO_CLUB}), ' row(s) in the sensitive-data log')")  -- Uprava › Liječničke svjedodžbe in the console, the roster's 🩺 in the app"

# ---- task 21: the coach register and criminal-record certificates (mysql/defaultData/demoBackground.sql) ----
# Idempotent, and also loaded into an older demo database (once: while the demo club has no coach profile). Through the real
# procs (their log rows have no app: the seed has no session). The secretary's switch stays off: she gets "nije pronađeno".
sed '/^USE /d' mysql/defaultData/demoBackground.sql | M > /dev/null
[ -n "${DEMO_CLUB}" ] && echo "demo coaches and checks: $(M -e "SELECT CONCAT((SELECT COUNT(*) FROM CoachProfiles WHERE ClubID = ${DEMO_CLUB}), ' coach profile(s), ', (SELECT COUNT(*) FROM CoachProposals WHERE ClubID = ${DEMO_CLUB} AND Status = 'open'), ' open proposal(s), ', (SELECT COUNT(*) FROM BackgroundChecks WHERE ClubID = ${DEMO_CLUB}), ' criminal-record check(s), ', (SELECT COUNT(*) FROM BackgroundAdded WHERE ClubID = ${DEMO_CLUB} AND EndedAt IS NULL), ' person(s) added by the president')")  -- Uprava › Treneri (tajnik@) and › Posebna uvjerenja (predsjednik@) in the console"

sed '/^USE /d' mysql/defaultData/demoTreasury.sql | M > /dev/null
[ -n "${DEMO_CLUB}" ] && echo "demo treasury: $(M -e "SELECT CONCAT(COUNT(*), ' entr(ies), ', SUM(Status = 'suggested'), ' suggested, ', SUM(CashDocKind IS NOT NULL), ' cash document(s), ', (SELECT COUNT(*) FROM MonthClosings WHERE ClubID = ${DEMO_CLUB}), ' closed month(s)') FROM TreasuryEntries WHERE ClubID = ${DEMO_CLUB}")  -- Blagajna in the console, Klub › Blagajna in the app (blagajnik@)"

# ---- task 23: the books (mysql/defaultData/demoBooks.sql) ----
# Idempotent, and also loaded into an older demo database (once: while the demo club has none of its entries). The header's RNO number
# (MADE UP) and activity code where empty, and 32 cash entries of November 2026 with a storno pair: both books run onto a second page.
sed '/^USE /d' mysql/defaultData/demoBooks.sql | M > /dev/null
[ -n "${DEMO_CLUB}" ] && echo "demo books: $(M -e "SELECT CONCAT('RNO ', c.RnoNumber, ', activity ', c.ActivityCode, '; ', (SELECT COUNT(*) FROM TreasuryEntries e JOIN TreasuryAccounts a ON a.AccountID = e.AccountID OR a.AccountID = e.ToAccountID WHERE e.ClubID = c.ClubID AND a.Kind = 'cash' AND YEAR(e.EntryDate) = 2026), ' row(s) in the 2026 cash book') FROM Clubs c WHERE c.ClubID = ${DEMO_CLUB}")  -- Blagajna › Knjige in the console (blagajnik@)"

# ---- task 24: Glas kluba -- polls and the register of decisions (mysql/defaultData/demoGlas.sql) ----
# Idempotent, and also loaded into an older demo database (once: while the demo club has no poll and no decision). Through the real
# procs: three polls (one closed with its results, one anonymous and open, the U11 coach's open one) and decisions 1-4/2026 (4 corrects 2).
sed '/^USE /d' mysql/defaultData/demoGlas.sql | M > /dev/null
[ -n "${DEMO_CLUB}" ] && echo "demo Glas kluba: $(M -e "SELECT CONCAT((SELECT COUNT(*) FROM Polls WHERE ClubID = ${DEMO_CLUB}), ' poll(s), ', (SELECT COUNT(*) FROM PollRecipients r JOIN Polls p ON p.PollID = r.PollID WHERE p.ClubID = ${DEMO_CLUB} AND r.AnsweredAt IS NOT NULL), ' answer(s), ', (SELECT COUNT(*) FROM Decisions WHERE ClubID = ${DEMO_CLUB}), ' decision(s) in the register')")  -- Ankete i odluke in the console (tajnik@), Poruke › Ankete and ☰ › Odluke in the app"

# ---- task 25: Home, the child's page and the obligations list (mysql/defaultData/demoHome.sql) ----
# Idempotent, and also loaded into an older demo database. Through the real procs: Luka's certificate moved by his mother (running
# out), ObligationsRun for the club (today's fill), one "members' data" line dismissed by the secretary (once).
sed '/^USE /d' mysql/defaultData/demoHome.sql | M > /dev/null
[ -n "${DEMO_CLUB}" ] && echo "demo obligations: $(M -e "SELECT CONCAT(SUM(Status = 'open'), ' open (', SUM(Status = 'open' AND Source = 'data'), ' from the data, ', SUM(Status = 'open' AND Source = 'calendar'), ' from the calendar), ', SUM(Status IN ('done', 'dismissed')), ' decided') FROM Obligations WHERE ClubID = ${DEMO_CLUB}")  -- Uprava › Obveze and Pregled in the console (predsjednik@, tajnik@), Klub › Obveze in the app"

# ---- task 26: the club's export and a closing request (mysql/defaultData/demoDataRights.sql) ----
# Idempotent, and also loaded into an older demo database. Through the real procs: NK Primjer's president asks for the club's export
# (the RUNNING API builds the ZIP and alerts him), KK Primjer's president asks to close it (the closing export queued; nobody confirms).
sed '/^USE /d' mysql/defaultData/demoDataRights.sql | M > /dev/null
[ -n "${DEMO_CLUB}" ] && echo "demo exports and closing: $(M -e "SELECT CONCAT((SELECT COUNT(*) FROM ClubExports), ' club export(s) (', (SELECT COUNT(*) FROM ClubExports WHERE Status IN ('queued','running')), ' waiting for the API), ', (SELECT COUNT(*) FROM ClubClosures WHERE Status = 'asked'), ' closing request(s) waiting')")  -- Postavke kluba › Izvoz i zatvaranje (predsjednik@), Klubovi › KK Primjer (admin@)"

# ---- task 69: the tennis club "TK Primjer" (mysql/defaultData/demoTennis.sql) ----
# Runs once, when its accounts exist and the club does not: a Tenis section, a president and a coach, two groups, members and a guardian.
TENNIS="$(sed '/^USE /d' mysql/defaultData/demoTennis.sql | M)"
[[ "${TENNIS}" == *"demo tennis club loaded"* ]] && echo "demo tennis club: TK Primjer -- Postavke kluba › Moduli lists six features, each \"dolazi sa zadatkom N\" (predsjednik.tk@)"

# ---- task 70: TK Primjer's courts and bookings (mysql/defaultData/demoCourts.sql) ----
# Runs once, when TK Primjer exists and has no court: Teren 1-3, the hours in two periods, the U10 series on Teren 2, the Monday
# block on Teren 3, two bookings on Teren 1.
COURTS="$(sed '/^USE /d' mysql/defaultData/demoCourts.sql | M)"
[[ "${COURTS}" == *"demo courts loaded"* ]] && echo "demo courts: TK Primjer -- Teren 1-3, the hours Zima / Ljeto, two bookings; app ☰ › Rezerviraj teren (igrac.tk@, mama.servic@), Klub › Tereni (trener.tk@), the console's Tereni and Rezervacije (predsjednik.tk@)"

# ---- task 72: TK Primjer's private lessons (mysql/defaultData/demoLessons.sql) ----
# Runs once, when TK Primjer exists and has no lesson coach: through the real procs -- Toni gives lessons, his type with a pack of
# 5, Thursdays 10-12 without a court for four weeks, Boris booked the first; billed after the lesson.
LESSONS="$(sed '/^USE /d' mysql/defaultData/demoLessons.sql | M)"
[[ "${LESSONS}" == *"demo lessons loaded"* ]] && echo "demo lessons: TK Primjer -- Toni Reketić gives private lessons (Thursdays 10-12), Boris Lobić booked one; app ☰ › Privatni sati (igrac.tk@, mama.servic@), Klub › Privatni sati (trener.tk@), the console's Privatni sati (predsjednik.tk@)"

# ---- task 73: TK Primjer's ladder (mysql/defaultData/demoLadder.sql) ----
# Runs once, when TK Primjer exists and has no ladder: four adult members without an account, the ladder "Seniori - singl" with six
# players (Tea 3rd, Boris 5th), the task's rules; no challenge yet (bin/e2eTask73.sh plays the story).
LADDER="$(sed '/^USE /d' mysql/defaultData/demoLadder.sql | M)"
[[ "${LADDER}" == *"demo ladder loaded"* ]] && echo "demo ladder: TK Primjer -- \"Seniori - singl\", six players (Tea Tenisić 3rd, Boris Lobić 5th); app ☰ › Rang-lista (igrac.tk@, predsjednik.tk@), Klub › Rang-liste and the console's Rang-liste (predsjednik.tk@)"

# ---- task 74: TK Primjer's tournament (mysql/defaultData/demoTournaments.sql) ----
# Runs once, when TK Primjer has its ladder and no tournament: "Zimski klupski turnir" on the first Saturday 9 or more days ahead --
# "Muški singl" drawn (Ivan and Marko seeded from the ladder, Boris Lobić against Ivan), the first round on Teren 3, one result in;
# "Juniori do 12" open (5,00 EUR).
TOURNAMENTS="$(sed '/^USE /d' mysql/defaultData/demoTournaments.sql | M)"
[[ "${TOURNAMENTS}" == *"demo tournament loaded"* ]] && echo "demo tournament: TK Primjer -- \"Zimski klupski turnir\", Muški singl drawn (Boris Lobić plays Ivan Forić on Teren 3), Juniori do 12 open; app ☰ › Turniri (igrac.tk@, mama.servic@), Klub › Turniri (trener.tk@), the console's Turniri (predsjednik.tk@)"

# ---- task 79: NK Primjer's U11 matches (mysql/defaultData/demoMatches.sql) ----
# Runs once, when NK Primjer has its match and no team match: last Saturday's home match against NK Podravina played (3:1, the taps,
# the result told) and the next Saturday's at NK Varaždin with its squad, lineup and the call sent.
MATCHES="$(sed '/^USE /d' mysql/defaultData/demoMatches.sql | M)"
[[ "${MATCHES}" == *"demo matches loaded"* ]] && echo "demo matches: NK Primjer U11 -- NK Podravina 3:1 last Saturday, the call for NK Varaždin sent; app Termin › Utakmica (mama.horvat@, trener1@), Klub › Utakmice (trener1@), the console's Utakmice (predsjednik@)"

# ---- task 80: NK Primjer's statute rules and one vote (mysql/defaultData/demoVotes.sql) ----
# Runs once, when NK Primjer has no statute rules: the rules of a MADE-UP statute typed by the president and confirmed by the
# treasurer, the board's three, vote 1/<year> (the annual assembly, binding, in 14 days) with its frozen roll, mama.horvat's objection.
VOTES="$(sed '/^USE /d' mysql/defaultData/demoVotes.sql | M)"
[[ "${VOTES}" == *"demo votes loaded"* ]] && echo "demo votes: NK Primjer -- the statute's rules confirmed, vote 1 (Godišnja skupština) called with its roll, an objection open; app Moje › Glasanja (mama.horvat@, mama.maric@, dino.maric@), the console's Glas kluba › Statut / Glasanja (predsjednik@, blagajnik@, tajnik@)"

# ---- task 82: one session of NK Primjer's assembly (mysql/defaultData/demoAssemblies.sql) ----
# Runs once, when NK Primjer has its confirmed statute and no session: 2/<year> in 10 days, its agenda of three, the roll frozen.
SESSIONS="$(sed '/^USE /d' mysql/defaultData/demoAssemblies.sql | M)"
[[ "${SESSIONS}" == *"demo sessions loaded"* ]] && echo "demo sessions: NK Primjer -- 2/<year> Sjednica Skupštine called for 10 days from now (agenda of three); app Moje › Glasanja (mama.maric@, dino.maric@), the console's Glasanja › the session (predsjednik@, tajnik@)"

# ---- task 83: NK Primjer's volunteers (mysql/defaultData/demoVolunteers.sql) ----
# Runs once, when NK Primjer has no volunteering action: Uređenje igrališta (Dino with his mother's consent, mama.horvat; hours a week
# ago, one confirmed, a confirmation asked) and Pomoć trenerima U9 (with children, long-term: nobody yet).
VOLUNTEERS="$(sed '/^USE /d' mysql/defaultData/demoVolunteers.sql | M)"
[[ "${VOLUNTEERS}" == *"demo volunteers loaded"* ]] && echo "demo volunteers: NK Primjer -- 2 action(s), 2 volunteer(s) on Uređenje igrališta, Dino's 3 h to confirm; app ☰ › Više › Volontiranje (dino.maric@, mama.horvat@, trener1@), the console's Volonteri (predsjednik@, tajnik@)"

if [[ "${OUT}" != *"demo data loaded"* ]]; then
    echo "No demo logins (the demo data was not loaded now)."
    exit 0
fi

cat <<TXT

Na Terenu demo logins (${DATABASE}, $(date '+%Y-%m-%d %H:%M')). SHOWN ONCE, STORED NOWHERE:
copy what you need now.

  e-mail                         password           who
${TABLE}
  Clubs: "NK Primjer" (/k/nk-primjer, OIB 58204193762, ACTIVE, a signed DPA record, groups U9 / U11 / U13)
  and "KK Primjer" (/k/kk-primjer, OIB 31975028646, in SETUP: it sends nothing to parents; its onboarding checklist is open).
  And "TK Primjer" (/k/tk-primjer, OIB 48273159607, ACTIVE, a tennis club: section Tenis, groups Teniska škola U10 and Odrasli;
  its racket features in Postavke kluba › Moduli, each "dolazi sa zadatkom 71-74"; task 69; since task 70 its courts Teren 1-3
  with the hours, the rules' defaults and two bookings: Tereni and Rezervacije in the console, Rezerviraj teren in the app; since
  task 72 Toni Reketić's private lessons, Thursdays 10-12, one booked by Boris Lobić: Privatni sati in the console and the app).
  The RNO register holds the 16 made-up rows of docs/samples/rno-sample.csv (try the lookup with OIB 99000001003).
  One club request waits in the console: "RK Uzorak", asked by mama.babic@naterenu.test as its secretary (sport: Rukomet).
  Children: Luka Horvat (2016), Ema (2015) and Filip (2017) Kovač, Nika Babić (2014); Dino Marić (2010) has his own account.
  Import: Članovi -> Uvoz iz Excela with api/docs/samples/clanovi-primjer.xlsx (19 new, 2 duplicates, 3 wrong); one import is in the log.
  Statements: Izvadci i uplate -> Uvezite izvadak with api/docs/samples/izvadak-primjer.xml, then izvadak-primjer.csv (hand-made; one cash payment, confirmation 1).
  Calendar: NK Primjer's U9 / U11 / U13 weekly trainings, a match, a parents' meeting, a tournament (counted from today); Raspored in the app, Danas as trener1, Kalendar in the console.
  Attendance: the last 21 days' training sheets (a guest, one correction by the secretary); Klub › Evidencija as trener1, Luka's numbers for mama.horvat, Evidencija dolazaka in the console.
  Announcements: 4 in NK Primjer (the president's to the club, the secretary's IMPORTANT one to U11's parents -- opened by mama.horvat --, the U13 coach's corrected one, a withdrawn one); Poruke › Obavijesti in the app, Obavijesti in the console.
  Treasury: NK Primjer's cash box (opens 250,00 on 1.10.2026; October CLOSED; isplatnice 1-3, uplatnica 1 = Petar Jurić's cash membership) and bank account (1.250,00 on 1.11.); a deposit waits for its bank line; Blagajna in the console, Klub › Blagajna in the app (blagajnik@).
  Books: November's bar takings, tournament fees and small expenses in cash (a storno pair) -- Blagajna › Knjige: knjiga blagajne and knjiga primitaka i izdataka for 2026, PDF / Excel, "NACRT" until our admin records the accountant's confirmation (Sustav).
  Medical: 22 players' exams in NK Primjer (3 running out, 2 expired, Luka's entered by mama.horvat: "unio roditelj", running out); Uprava › Liječničke svjedodžbe and Evidencija uvida (the president) in the console, the roster's 🩺 as trener1.
  Home: mama.horvat's Početna = Luka's trainings, an open fee, his certificate running out, an unanswered poll; baka.horvat's = the trainings only.
  Obligations: Uprava › Obveze (the president every line; the secretary no criminal-record line; the treasurer the money's); one dismissed with a note.
  Votes: NK Primjer's statute rules (made up; typed by the president, confirmed by the treasurer) and vote 1 (the annual assembly, in 14 days; the roll frozen, mama.horvat's objection open; Dino's mother can give the written consent); Moje › Glasanja in the app, Glas kluba › Statut / Glasanja in the console.
  Matches: the U11's home match against NK Podravina last Saturday (3:1, the taps, the season's record) and the next Saturday's at NK Varaždin (the squad called: Luka's adults got "Poziv na utakmicu"); Termin › Utakmica in the app, Klub › Utakmice as trener1, Utakmice in the console.
  Data rights: NK Primjer's export (Postavke kluba › Izvoz i zatvaranje, predsjednik@; the running API builds the ZIP); KK Primjer's request to close waits for admin@ (Klubovi › KK Primjer), with the support view.
  Members of NK Primjer: 39 records (9 tied to the people above, 30 more), in U9 / U11 / U13; 12 have no OIB, some no address or date, 2 have left.
  Pilot readiness: GET /api/v1/check names the last finished daily step (srv › Sustav › Poslovi runs one by hand); the whole first version, as
  the story of a new club "NK Proba", is api/bin/rehearsal.sh -- on its OWN throwaway database, never this one (docs/REHEARSAL.md, docs/GO-LIVE.md).
TXT
