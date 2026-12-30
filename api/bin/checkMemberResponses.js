#!/usr/bin/env node
/**
 * THE CONTACT-DETAILS CHECK (task 19; PLAN §4.0 "members' contact details are hidden from each other by default", §4.9 rule 5,
 * §2.1, §5.12): calls EVERY MEMBER-FACING GET ROUTE of the running local API -- the list comes from its own Swagger document --
 * as each demo persona (a parent, another parent, a helper, a coach, a 16-year-old player; since task 70 TK Primjer's parent, adult
 * player and coach), with every id of the demo clubs'
 * records the route can take (their own and everybody else's), and FAILS when an answer carries ANOTHER PERSON'S e-mail,
 * phone, address or OIB beyond what the plan allows that persona:
 *   everyone      their own account's e-mail and phone, their own contact rows, what they typed on their own sign-up
 *                 requests, the clubs' and places' PUBLIC contact data;
 *   a guardian    (full) their own children's records: the address (and the OIB, which no route should send anyway);
 *   a helper      nothing of the child but what §2.1 lists (the address is NOT theirs: never for a helper);
 *   a coach /     the contacts of the members NOW in their groups as the club typed them ("staff see the contacts of their
 *   team manager  own groups' guardians on the member page", §4.9 rule 5) -- never a member's address or OIB (§5.12);
 *   a player      their own record.
 * What is scanned: JSON and text answers (whole), PDFs (the text runs of every page, through the fonts' ToUnicode maps, as
 * bin/pdfClaimCodes.js reads them) and Excel files (their XML). A picture (a barcode PNG, a chat photo) is not read.
 * How a value is found: an e-mail as a case-insensitive substring; a phone by its last 8 digits in any run of 8+ digits
 * (spaces, dashes, a +385 allowed between); an address (≥ 6 characters) as a substring that does not continue into a digit
 * or a letter; an OIB as an 11-digit run. The demo data's people only (clubs NK Primjer and KK Primjer, @naterenu.test).
 *
 * LOGGING IN WITHOUT A PASSWORD: the demo passwords are stored nowhere (bin/seedDemo.sh prints them once), so this mints a
 * short-lived access token per persona with the CODE PROFILE's own JWT_SECRET from api/.env -- the code profile only; it
 * refuses anything else. Nothing is written to the database; the tokens live 15 minutes and are never printed.
 *
 *   node bin/checkMemberResponses.js [--persona mama] [--route /members] [--verbose]     (the API on 5190: bin/CheckMemberResponses.sh)
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const HOME = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const VERBOSE = args.includes('--verbose');
const ONLY_PERSONA = opt('--persona');
const ONLY_ROUTE = opt('--route');
/** A CONTROL RUN: one more account as a persona (e.g. the secretary, who sees members' contacts by role) -- it MUST report findings. */
const AS = opt('--as');
/** Write every decoded PDF / Excel text there (to see what the check reads). */
const DUMP = opt('--dump');
const API = (process.env.API ?? 'http://localhost:5190') + '/api/v1';

// ---- the environment: the code profile only ------------------------------------------------------------------------
const env = {};
for (const line of fs.readFileSync(path.join(HOME, '.env'), 'utf8').split('\n')) {
    const m = /^\s*([A-Z0-9_]+)=(.*)$/.exec(line);
    if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
}
for (const k of Object.keys(env)) if (process.env[k] === undefined) process.env[k] = env[k];
if (['production', 'development'].includes(process.env.NODE_ENV ?? '') || (process.env.DEPLOY_ENV && process.env.DEPLOY_ENV !== 'code')) {
    console.error('ERROR: the contact-details check is for the local (code) profile only.');
    process.exit(2);
}
if (!process.env.JWT_SECRET) { console.error('ERROR: no JWT_SECRET in api/.env'); process.exit(2); }
const mysql = require(path.join(HOME, 'node_modules/mysql2/promise'));
const jwt = require(path.join(HOME, 'node_modules/jsonwebtoken'));
let fieldCrypto = null;
try { fieldCrypto = require(path.join(HOME, 'dist/common/crypto/fieldCrypto.js')); } catch { /* no dist/: OIBs not decrypted */ }

const PERSONAS = [
    { key: 'mama', email: 'mama.horvat@naterenu.test', what: 'a parent (Luka Horvat\'s mother)' },
    { key: 'mamaKovac', email: 'mama.kovac@naterenu.test', what: 'a parent of two (Ema and Filip Kovač)' },
    { key: 'baka', email: 'baka.horvat@naterenu.test', what: 'a helper (pratnja: Luka\'s grandmother)' },
    { key: 'trener1', email: 'trener1@naterenu.test', what: 'a coach (U9, U11)' },
    { key: 'trener2', email: 'trener2@naterenu.test', what: 'a coach (U11, U13)' },
    { key: 'dino', email: 'dino.maric@naterenu.test', what: 'a player of 16 with his own account' },
    // task 70: TK Primjer (courts and booking) -- a parent who books for her daughter, an adult player who books for himself, the coach
    { key: 'mamaServic', email: 'mama.servic@naterenu.test', what: 'a parent at TK Primjer (Mia Servić\'s mother; books a court)' },
    { key: 'igracTk', email: 'igrac.tk@naterenu.test', what: 'an adult player at TK Primjer (books a court)' },
    { key: 'trenerTk', email: 'trener.tk@naterenu.test', what: 'TK Primjer\'s coach (the day\'s sheet with names)' },
];

// Routes that are not member-facing (our admin's, the console's platform part) or not a GET of data.
const SKIP = [/^\/admin\b/, /^\/clubs\/admin\b/, /^\/docs/, /^\/logs?\b/, /\/reauth/, /^\/database/, /^\/check\/version/];
// Tokens cannot be guessed: a route that needs one is not walked.
const TOKEN_PARAMS = new Set(['token', 'Token', 'Uuid', 'uuid', 'Code', 'code', 'Oib']);

const norm = (s) => String(s ?? '').trim();
const digits = (s) => String(s ?? '').replace(/\D/g, '');
const last8 = (s) => { const d = digits(s); return d.length >= 8 ? d.slice(-8) : ''; };
const today = new Date();
const dayStr = (d) => d.toISOString().slice(0, 10);
const addDays = (n) => { const d = new Date(today); d.setDate(d.getDate() + n); return dayStr(d); };

async function main() {
    const db = await mysql.createConnection({
        // process.env: the .env's values, unless the caller exported its own (bin/rehearsal.sh: a throwaway MySQL's DB_PORT)
        host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306), user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME,
        dateStrings: true, charset: 'utf8mb4',
    });
    const q = async (sql, p = []) => (await db.query(sql, p))[0];
    const clubs = (await q("SELECT ClubID FROM Clubs WHERE Slug IN ('nk-primjer', 'kk-primjer', 'tk-primjer') ORDER BY ClubID")).map((r) => r.ClubID);
    if (clubs.length === 0) { console.error('ERROR: no demo clubs (bash bin/seedDemo.sh)'); process.exit(2); }
    const IN = clubs.join(',');

    // ---- whose data is where: every person value of the demo -----------------------------------------------------
    // [{ kind: email|phone|address|oib, value, owner: 'who', ownerKey: { user?, member?, contact? } }]
    const values = [];
    const push = (kind, value, owner, ownerKey) => {
        const v = norm(value);
        if (!v) return;
        if (kind === 'phone' && !last8(v)) return;
        if (kind === 'address' && v.length < 6) return;
        if (kind === 'oib' && !/^\d{11}$/.test(v)) return;
        values.push({ kind, value: v, owner, ownerKey });
    };
    const demoUsers = await q(`SELECT u.UserID, u.Email, u.Phone, TRIM(CONCAT(u.Name, ' ', u.Surname)) AS N FROM Users u
        WHERE u.Email LIKE '%@naterenu.test' OR u.UserID IN (SELECT r.UserID FROM ClubRoles r WHERE r.ClubID IN (${IN}))`);
    for (const u of demoUsers) {
        push('email', u.Email, `${u.N} (account ${u.UserID})`, { user: u.UserID });
        push('phone', u.Phone, `${u.N} (account ${u.UserID})`, { user: u.UserID });
    }
    const members = await q(`SELECT m.MemberID, m.ClubID, m.PersonID, TRIM(CONCAT(m.Name, ' ', m.Surname)) AS N, m.Address, m.OibEnc FROM ClubMembers m WHERE m.ClubID IN (${IN})`);
    let keys = null;
    if (fieldCrypto) { try { keys = fieldCrypto.loadFieldKeys(); } catch { keys = null; } }
    let oibs = 0;
    for (const m of members) {
        push('address', m.Address, `${m.N} (member ${m.MemberID})`, { member: m.MemberID });
        if (keys && m.OibEnc) {
            const oib = fieldCrypto.decryptField(keys, `member-oib:${m.ClubID}`, m.OibEnc);
            if (oib) { push('oib', oib, `${m.N} (member ${m.MemberID})`, { member: m.MemberID }); oibs += 1; }
        }
    }
    const contacts = await q(`SELECT c.ContactID, c.MemberID, c.Name, c.Email, c.Phone, c.UserID FROM MemberContacts c
        INNER JOIN ClubMembers m ON m.MemberID = c.MemberID WHERE m.ClubID IN (${IN})`);
    for (const c of contacts) {
        push('email', c.Email, `${c.Name} (contact ${c.ContactID} of member ${c.MemberID})`, { contact: c.ContactID, user: c.UserID });
        push('phone', c.Phone, `${c.Name} (contact ${c.ContactID} of member ${c.MemberID})`, { contact: c.ContactID, user: c.UserID });
    }
    const signups = await q(`SELECT s.RequestID, s.ByUserID AS UserID, s.Address, s.Phone, s.Contacts FROM SignupRequests s WHERE s.ClubID IN (${IN})`);
    for (const s of signups) {
        push('address', s.Address, `sign-up request ${s.RequestID}`, { user: s.UserID });
        push('phone', s.Phone, `sign-up request ${s.RequestID}`, { user: s.UserID });
        let cs = s.Contacts;
        if (typeof cs === 'string') { try { cs = JSON.parse(cs); } catch { cs = []; } }
        for (const c of Array.isArray(cs) ? cs : []) {
            push('email', c.Email, `a contact on sign-up request ${s.RequestID}`, { user: s.UserID });
            push('phone', c.Phone, `a contact on sign-up request ${s.RequestID}`, { user: s.UserID });
        }
    }
    for (const r of await q(`SELECT InviteID, Email FROM MemberInvites WHERE ClubID IN (${IN})`)) push('email', r.Email, `member invitation ${r.InviteID}`, {});
    // PUBLIC: the clubs' and the places' contact data are the club's, not a person's
    const publicValues = new Set();
    for (const c of await q('SELECT ContactEmail, ContactPhone, Address, Oib FROM Clubs')) {
        for (const v of [c.ContactEmail, c.Address, c.Oib]) if (norm(v)) publicValues.add(norm(v).toLowerCase());
        if (last8(c.ContactPhone)) publicValues.add(`tel:${last8(c.ContactPhone)}`);
    }
    for (const p of await q('SELECT Address FROM Places')) if (norm(p.Address)) publicValues.add(norm(p.Address).toLowerCase());
    const isPublic = (v) => publicValues.has(v.kind === 'phone' ? `tel:${last8(v.value)}` : v.value.toLowerCase());

    // ---- what each persona may see ---------------------------------------------------------------------------------
    const allowedFor = async (userID) => {
        const ok = new Set();
        const add = (kind, value) => { if (norm(value)) ok.add(`${kind}:${kind === 'phone' ? last8(value) : norm(value).toLowerCase()}`); };
        const me = (await q('SELECT Email, Phone FROM Users WHERE UserID = ?', [userID]))[0] ?? {};
        add('email', me.Email); add('phone', me.Phone);
        for (const c of await q('SELECT Email, Phone FROM MemberContacts WHERE UserID = ?', [userID])) { add('email', c.Email); add('phone', c.Phone); }
        for (const s of await q('SELECT Address, Phone FROM SignupRequests WHERE ByUserID = ?', [userID])) { add('address', s.Address); add('phone', s.Phone); }
        const own = await q('SELECT m.MemberID, m.ClubID, m.Address, m.OibEnc FROM ClubMembers m INNER JOIN Persons p ON p.PersonID = m.PersonID WHERE p.UserID = ?', [userID]);
        const kids = await q(`SELECT m.MemberID, m.ClubID, m.Address, m.OibEnc FROM ClubMembers m INNER JOIN Guardians g ON g.ChildPersonID = m.PersonID
            WHERE g.AdultUserID = ? AND g.EndedAt IS NULL AND g.Level = 'full'`, [userID]);
        for (const m of [...own, ...kids]) {
            add('address', m.Address);
            if (keys && m.OibEnc) add('oib', fieldCrypto.decryptField(keys, `member-oib:${m.ClubID}`, m.OibEnc));
        }
        // a coach / team manager: the contacts of the members NOW in their groups
        const coached = await q(`SELECT DISTINCT c.Email, c.Phone FROM GroupCoaches gc
            INNER JOIN ClubRoles r ON r.ClubRoleID = gc.ClubRoleID AND r.UserID = ? AND r.Active = 1 AND r.Role IN ('coach', 'team_manager')
            INNER JOIN ClubGroups g ON g.GroupID = gc.GroupID AND g.Active = 1
            INNER JOIN Seasons s ON s.SeasonID = g.SeasonID AND s.IsCurrent = 1
            INNER JOIN MemberGroups mg ON mg.GroupID = g.GroupID AND mg.ToDate IS NULL
            INNER JOIN ClubMembers m ON m.MemberID = mg.MemberID AND (m.LeftDate IS NULL OR m.LeftDate > CURDATE())
            INNER JOIN MemberContacts c ON c.MemberID = m.MemberID`, [userID]);
        for (const c of coached) { add('email', c.Email); add('phone', c.Phone); }
        return ok;
    };
    const keyOf = (v) => `${v.kind}:${v.kind === 'phone' ? last8(v.value) : v.value.toLowerCase()}`;

    // ---- task 78: the membership cards exist once somebody opens them (GET /cards/mine makes the app cards); on a THROWAWAY
    // database (SCRATCH_SEED) the mother also prints one for each child, so /cards/:CardID/pdf has a printed card to walk -------
    const mintFor = (u, key) => jwt.sign({ userID: u.UserID, role: u.Role, passUuid: u.PassUuid, perm: u.Perm, jti: crypto.randomUUID(), deviceID: `contact-check-${key}` },
        process.env.JWT_SECRET, { algorithm: 'HS384', expiresIn: '15m' });
    for (const persona of PERSONAS) {
        const u = (await q('SELECT UserID, Role, PassUuid, Perm FROM Users WHERE Email = ?', [persona.email]))[0];
        if (!u) continue;
        const auth = { Authorization: `Bearer ${mintFor(u, persona.key)}` };
        const mine = await fetch(`${API}/cards/mine`, { headers: auth }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        if (!process.env.SCRATCH_SEED || persona.key !== 'mama') continue;
        for (const m of mine?.data?.members ?? mine?.members ?? []) {
            if (Number(m.CanPrint) === 1 && m.Level === 'full') await fetch(`${API}/members/${m.MemberID}/cards/print`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: '{}' }).catch(() => null);
        }
    }

    // ---- the id pools: every record of the demo clubs a route can take -------------------------------------------
    const ids = async (sql) => [...new Set((await q(sql)).map((r) => Number(Object.values(r)[0])).filter((n) => n > 0))];
    const pools = {
        ClubID: clubs,
        MemberID: await ids(`SELECT MemberID FROM ClubMembers WHERE ClubID IN (${IN}) ORDER BY MemberID`),
        GroupID: await ids(`SELECT GroupID FROM ClubGroups WHERE ClubID IN (${IN})`),
        SeasonID: await ids(`SELECT SeasonID FROM Seasons WHERE ClubID IN (${IN})`),
        SectionID: await ids(`SELECT SectionID FROM Sections WHERE ClubID IN (${IN})`),
        PlaceID: await ids(`SELECT PlaceID FROM Places WHERE ClubID IN (${IN})`),
        PersonID: await ids(`SELECT PersonID FROM ClubMembers WHERE ClubID IN (${IN}) AND PersonID IS NOT NULL UNION SELECT p.PersonID FROM Persons p INNER JOIN Users u ON u.UserID = p.UserID WHERE u.Email LIKE '%@naterenu.test'`),
        UserID: demoUsers.map((u) => u.UserID),
        EventID: await ids(`SELECT EventID FROM Events WHERE ClubID IN (${IN})`),
        ConversationID: await ids(`SELECT ConversationID FROM Conversations WHERE ClubID IN (${IN})`),
        MessageID: await ids(`SELECT m.MessageID FROM Messages m INNER JOIN Conversations c ON c.ConversationID = m.ConversationID WHERE c.ClubID IN (${IN}) ORDER BY m.MessageID DESC LIMIT 40`),
        PhotoID: await ids(`SELECT p.PhotoID FROM MessagePhotos p INNER JOIN Messages m ON m.MessageID = p.MessageID INNER JOIN Conversations c ON c.ConversationID = m.ConversationID WHERE c.ClubID IN (${IN})`),
        // a chat's message polls (task 18) and the club's polls to an audience (task 24: /polls/:PollID, its Excel)
        PollID: await ids(`SELECT p.PollID FROM MessagePolls p INNER JOIN Messages m ON m.MessageID = p.MessageID INNER JOIN Conversations c ON c.ConversationID = m.ConversationID WHERE c.ClubID IN (${IN}) UNION SELECT PollID FROM Polls WHERE ClubID IN (${IN})`),
        // task 24: the register of decisions (/decisions/:DecisionID)
        DecisionID: await ids(`SELECT DecisionID FROM Decisions WHERE ClubID IN (${IN})`),
        ReportID: await ids(`SELECT ReportID FROM MessageReports WHERE ClubID IN (${IN})`),
        KeptID: await ids(`SELECT KeptID FROM MessageKept WHERE ClubID IN (${IN})`),
        ConcernID: await ids(`SELECT ConcernID FROM ConcernReports WHERE ClubID IN (${IN})`),
        ChargeID: await ids(`SELECT ChargeID FROM Charges WHERE ClubID IN (${IN}) ORDER BY ChargeID LIMIT 45`),
        PaymentID: await ids(`SELECT PaymentID FROM Payments WHERE ClubID IN (${IN})`),
        StatementID: await ids(`SELECT StatementID FROM BankStatements WHERE ClubID IN (${IN})`),
        PlanID: await ids(`SELECT FeePlanID FROM FeePlans WHERE ClubID IN (${IN})`),
        FeePlanID: await ids(`SELECT FeePlanID FROM FeePlans WHERE ClubID IN (${IN})`),
        RunID: await ids(`SELECT RunID FROM ChargeRuns WHERE ClubID IN (${IN})`),
        RequestID: await ids(`SELECT RequestID FROM SignupRequests WHERE ClubID IN (${IN}) UNION SELECT RequestID FROM MemberRequests r INNER JOIN ClubMembers m ON m.MemberID = r.MemberID WHERE m.ClubID IN (${IN})`),
        InviteID: await ids(`SELECT InviteID FROM MemberInvites WHERE ClubID IN (${IN}) UNION SELECT InviteID FROM Invites WHERE ClubID IN (${IN}) UNION SELECT InviteID FROM GuardianInvites`),
        AnnouncementID: await ids(`SELECT AnnouncementID FROM ClubAnnouncements WHERE ClubID IN (${IN})`),
        FileID: await ids(`SELECT f.FileID FROM ClubAnnouncementFiles f INNER JOIN ClubAnnouncements a ON a.AnnouncementID = f.AnnouncementID WHERE a.ClubID IN (${IN})`),
        // task 70: a booking's page (/bookings/:BookingID), the courts' periods and blocks
        BookingID: await ids(`SELECT BookingID FROM Bookings WHERE ClubID IN (${IN})`),
        PeriodID: await ids(`SELECT PeriodID FROM CourtPeriods WHERE ClubID IN (${IN})`),
        BlockID: await ids(`SELECT BlockID FROM CourtBlocks WHERE ClubID IN (${IN})`),
        // task 72: a lesson's page and its players' medical icons (/lessons/:LessonID), a coach's slots, types and packs
        LessonID: await ids(`SELECT LessonID FROM Lessons WHERE ClubID IN (${IN})`),
        SlotID: await ids(`SELECT SlotID FROM LessonSlots WHERE ClubID IN (${IN})`),
        TypeID: await ids(`SELECT TypeID FROM LessonTypes WHERE ClubID IN (${IN})`),
        PackID: await ids(`SELECT PackID FROM LessonPacks WHERE ClubID IN (${IN})`),
        // task 73: a ladder (/ladders/:LadderID, its moves), a player's page (/ladder-players/:PlayerID), a challenge's (/ladder/challenges/:ChallengeID)
        LadderID: await ids(`SELECT LadderID FROM Ladders WHERE ClubID IN (${IN})`),
        PlayerID: await ids(`SELECT p.LadderPlayerID FROM LadderPlayers p INNER JOIN Ladders l ON l.LadderID = p.LadderID WHERE l.ClubID IN (${IN})`),
        ChallengeID: await ids(`SELECT ChallengeID FROM LadderChallenges WHERE ClubID IN (${IN})`),
        // task 74: a tournament (/tournaments/:TournamentID, its order of play's PDF), an event (/tournament-events/:TournamentEventID, its
        // draw's PDF), a match (/tournament-matches/:MatchID); EntryID is in POST routes only
        TournamentID: await ids(`SELECT TournamentID FROM Tournaments WHERE ClubID IN (${IN})`),
        TournamentEventID: await ids(`SELECT TournamentEventID FROM TournamentEvents WHERE ClubID IN (${IN})`),
        EntryID: await ids(`SELECT EntryID FROM TournamentEntries WHERE ClubID IN (${IN})`),
        MatchID: await ids(`SELECT MatchID FROM TournamentMatches WHERE ClubID IN (${IN})`),
        // task 78: the membership cards (/cards/:CardID/pdf), made by the warm-up above
        CardID: await ids(`SELECT CardID FROM MemberCards WHERE ClubID IN (${IN})`),
        // task 79: a team match (/team-matches/:TeamMatchID; the occurrence's routes take EventID and Date), the demo's two
        TeamMatchID: await ids(`SELECT TeamMatchID FROM TeamMatches WHERE ClubID IN (${IN})`),
        // task 80: a vote (/votes/:VoteID, its member's page /votes/:VoteID/mine and the roll's PDF); the statute's versions and the
        // objections are in POST routes only
        VoteID: await ids(`SELECT VoteID FROM Votes WHERE ClubID IN (${IN})`),
        // task 82: a session is a Votes row too (/sessions/:VoteID, /sessions/:VoteID/mine, the minutes' PDF and scan); a proxy's
        // signed paper (/sessions/proxies/:ProxyID/file); the paper entries and the filings are in POST routes only
        ProxyID: await ids(`SELECT p.ProxyID FROM AssemblyProxies p INNER JOIN Votes v ON v.VoteID = p.VoteID WHERE v.ClubID IN (${IN})`),
        // task 83: volunteering (/volunteering/actions/:ActionID; the board's /volunteer-actions/:ActionID, /volunteers/:VolunteerID,
        // a sign-up's contract (/volunteer-signups/:SignupID/contract/pdf | file), a confirmation's PDF); hours and costs are POSTs
        ActionID: await ids(`SELECT ActionID FROM VolunteerActions WHERE ClubID IN (${IN})`),
        VolunteerID: await ids(`SELECT VolunteerID FROM Volunteers WHERE ClubID IN (${IN})`),
        SignupID: await ids(`SELECT s.SignupID FROM VolunteerSignups s INNER JOIN VolunteerActions a ON a.ActionID = s.ActionID WHERE a.ClubID IN (${IN})`),
        ConfirmationID: await ids(`SELECT c.ConfirmationID FROM VolunteerConfirmations c INNER JOIN Volunteers v ON v.VolunteerID = c.VolunteerID WHERE v.ClubID IN (${IN})`),
        Slug: ['nk-primjer', 'kk-primjer', 'tk-primjer'],
    };
    // pairs that belong together
    const pairs = {
        'DecisionID,FileID': (await q(`SELECT f.DecisionID, f.FileID FROM DecisionFiles f INNER JOIN Decisions d ON d.DecisionID = f.DecisionID WHERE d.ClubID IN (${IN})`)).map((r) => [r.DecisionID, r.FileID]),
        'AnnouncementID,FileID': (await q(`SELECT f.AnnouncementID, f.FileID FROM ClubAnnouncementFiles f INNER JOIN ClubAnnouncements a ON a.AnnouncementID = f.AnnouncementID WHERE a.ClubID IN (${IN})`)).map((r) => [r.AnnouncementID, r.FileID]),
        'ReportID,PhotoID': (await q(`SELECT r.ReportID, p.PhotoID FROM MessageReports r INNER JOIN MessagePhotos p ON p.MessageID = r.MessageID WHERE r.ClubID IN (${IN})`)).map((r) => [r.ReportID, r.PhotoID]),
        'KeptID,PhotoID': (await q(`SELECT k.KeptID, p.PhotoID FROM MessageKept k INNER JOIN MessagePhotos p ON p.MessageID = k.MessageID WHERE k.ClubID IN (${IN})`)).map((r) => [r.KeptID, r.PhotoID]),
    };
    const BANKLINE = await ids(`SELECT t.TransactionID FROM BankTransactions t INNER JOIN BankStatements s ON s.StatementID = t.StatementID WHERE s.ClubID IN (${IN}) LIMIT 30`).catch(() => []);
    // task 21: a coach's profile and a person's criminal-record page take an account's id (the demo accounts)
    const aliases = { id: null, TransactionID: BANKLINE, LineID: BANKLINE, BankTransactionID: BANKLINE, ChildPersonID: pools.PersonID, OptionID: [],
        CoachUserID: pools.UserID, SubjectUserID: pools.UserID };
    const poolFor = (name) => pools[name] ?? aliases[name] ?? null;
    // the query parameters a route REQUIRES, by name
    const QUERY = {
        ClubID: String(clubs[0]), From: addDays(-14), To: addDays(28), Date: addDays(0), Day: addDays(0), Q: 'an', Year: String(today.getFullYear()),
        Period: `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}`, Format: 'xlsx', Lang: 'hr', GroupID: String(pools.GroupID[0] ?? ''),
        Limit: '50', Scope: 'current',
        // task 72: the coach hours' month, a coach's free times of one type (Toni's, the demo's)
        Month: `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}`,
        CoachUserID: String((await q("SELECT UserID FROM Users WHERE Email = 'trener.tk@naterenu.test'"))[0]?.UserID ?? ''),
        TypeID: String(pools.TypeID[0] ?? ''),
    };
    /** A required query parameter with a pool is walked over the pool too (both clubs, every group). */
    const QUERY_POOLS = { ClubID: pools.ClubID, GroupID: pools.GroupID };
    /** Query parameters a route needs that its Swagger entry does not mark as required. */
    const QUERY_EXTRA = { '/events/{EventID}/attendance/guests': ['Date', 'Q'], '/chat/people': ['ClubID'] };

    // ---- the routes, from the API's own Swagger document ---------------------------------------------------------
    let doc;
    try {
        const r = await fetch(`${API}/docs-json`);
        doc = await r.json();
    } catch (e) {
        console.error(`ERROR: the API's Swagger document (${API}/docs-json) did not answer -- is the API running on 5190? ${e.message}`);
        process.exit(2);
    }
    const routes = [];
    for (const [p, ops] of Object.entries(doc.paths ?? {})) {
        const op = ops.get;
        if (!op) continue;
        const rel = p.replace(/^\/api\/v1/, '');
        if (SKIP.some((re) => re.test(rel))) continue;
        if (ONLY_ROUTE && !rel.startsWith(ONLY_ROUTE)) continue;
        const params = (op.parameters ?? []).filter((x) => x.in === 'path').map((x) => x.name);
        const query = [...new Set([...(op.parameters ?? []).filter((x) => x.in === 'query' && x.required).map((x) => x.name), ...(QUERY_EXTRA[rel] ?? [])])];
        if (params.some((x) => TOKEN_PARAMS.has(x))) continue;
        routes.push({ path: rel, params, query });
    }

    // ---- the answers: what a person can read in them ---------------------------------------------------------------
    const pdfText = (buf) => {
        const raw = buf.toString('latin1');
        const streams = [];
        const re = /stream\r?\n/g;
        let m;
        while ((m = re.exec(raw))) {
            const s = m.index + m[0].length;
            const e = raw.indexOf('endstream', s);
            try { streams.push(zlib.inflateSync(buf.subarray(s, e)).toString('latin1')); } catch { streams.push(raw.slice(s, e)); }
        }
        const hexes = (line) => (line.match(/<[0-9a-fA-F]+>/g) ?? []).map((h) => h.slice(1, -1));
        const maps = [];
        for (const s of streams) {
            if (!s.includes('beginbfrange') && !s.includes('beginbfchar')) continue;
            const map = new Map();
            for (const line of s.split(/\r?\n/)) {
                const h = hexes(line);
                if (h.length < 2) continue;
                const from = parseInt(h[0], 16);
                if (line.includes('[')) h.slice(2).forEach((u, k) => map.set(from + k, String.fromCodePoint(parseInt(u, 16))));
                else if (h.length >= 3) {
                    const to = parseInt(h[1], 16); const u = parseInt(h[2], 16);
                    for (let g = from; g <= to && g - from < 4096; g++) map.set(g, String.fromCodePoint(u + g - from));
                } else map.set(from, String.fromCodePoint(parseInt(h[1], 16)));
            }
            maps.push(map);
        }
        const out = [];
        for (const s of streams) {
            if (!s.includes('TJ') && !s.includes('Tj')) continue;
            for (const map of maps) {
                const lines = [];
                for (const line of s.split(/\r?\n/)) {
                    if (!/T[Jj]$/.test(line)) continue;
                    const glyphs = hexes(line).join('').match(/.{4}/g) ?? [];
                    lines.push(glyphs.map((g) => map.get(parseInt(g, 16)) ?? '').join(''));
                }
                out.push(lines.join(' '));
            }
        }
        return out.join('\n');
    };
    const xlsxText = (buf) => {
        const tmp = path.join(require('os').tmpdir(), `nt-check-${process.pid}-${crypto.randomUUID()}.xlsx`);
        fs.writeFileSync(tmp, buf);
        try { return execFileSync('unzip', ['-p', tmp], { maxBuffer: 64 * 1024 * 1024 }).toString('utf8').replace(/<[^>]+>/g, ' '); } catch { return ''; } finally { fs.unlinkSync(tmp); }
    };

    const findIn = (text, forbidden) => {
        const found = [];
        const lower = text.toLowerCase();
        const runs = new Set();
        for (const m of text.matchAll(/\+?\d[\d \-/().]{6,}\d/g)) { const l = last8(m[0]); if (l) runs.add(l); }
        const elevens = new Set((text.match(/(?<!\d)\d{11}(?!\d)/g) ?? []));
        for (const v of forbidden) {
            if (v.kind === 'email' && lower.includes(v.value.toLowerCase())) found.push(v);
            else if (v.kind === 'phone' && runs.has(last8(v.value))) found.push(v);
            else if (v.kind === 'oib' && elevens.has(v.value)) found.push(v);
            else if (v.kind === 'address') {
                const a = v.value.toLowerCase();
                let i = lower.indexOf(a);
                while (i >= 0) {
                    const next = lower.charAt(i + a.length);
                    const prev = i > 0 ? lower.charAt(i - 1) : ' ';
                    if (!/[\p{L}\p{N}]/u.test(next) && !/[\p{L}\p{N}]/u.test(prev)) { found.push(v); break; }
                    i = lower.indexOf(a, i + 1);
                }
            }
        }
        return found;
    };
    /** Where in a JSON answer a value sits (the first path), for the report. */
    const whereIn = (obj, needle, at = '$') => {
        if (obj === null || obj === undefined) return null;
        if (typeof obj !== 'object') {
            const s = String(obj).toLowerCase();
            const n = needle.toLowerCase();
            return s.includes(n) || (last8(needle) && last8(String(obj)) === last8(needle) && /\d{8}/.test(digits(String(obj)))) ? at : null;
        }
        for (const [k, v] of Object.entries(obj)) {
            const r = whereIn(v, needle, Array.isArray(obj) ? `${at}[${k}]` : `${at}.${k}`);
            if (r) return r;
        }
        return null;
    };

    // ---- the walk -------------------------------------------------------------------------------------------------
    const findings = [];
    const stats = { calls: 0, ok: 0, refused: 0, other: 0, scannedPdf: 0, scannedXlsx: 0, skippedBinary: 0 };
    const personas = AS ? [{ key: 'control', email: AS, what: `CONTROL RUN as ${AS} (findings expected)` }]
        : PERSONAS.filter((p) => !ONLY_PERSONA || p.key === ONLY_PERSONA);
    const perRoute = new Map();
    for (const persona of personas) {
        const u = (await q('SELECT UserID, Role, PassUuid, Perm FROM Users WHERE Email = ?', [persona.email]))[0];
        if (!u) { console.log(`(no ${persona.email} in this database: skipped)`); continue; }
        const token = jwt.sign({ userID: u.UserID, role: u.Role, passUuid: u.PassUuid, perm: u.Perm, jti: crypto.randomUUID(), deviceID: `contact-check-${persona.key}` },
            process.env.JWT_SECRET, { algorithm: 'HS384', expiresIn: '15m' });
        const allowed = await allowedFor(u.UserID);
        const forbidden = values.filter((v) => !allowed.has(keyOf(v)) && !isPublic(v) && !(v.ownerKey.user && v.ownerKey.user === u.UserID));
        const perPersona = { calls: 0, ok: 0 };
        for (const r of routes) {
            const combos = [];
            const key = r.params.join(',');
            if (r.params.length === 0) combos.push([]);
            else if (pairs[key]) combos.push(...pairs[key]);
            else if (r.params.length === 1) {
                const pool = poolFor(r.params[0]);
                if (!pool) { if (VERBOSE) console.log(`  (no ids for :${r.params[0]} in ${r.path})`); continue; }
                for (const x of pool) combos.push([x]);
            } else {
                const pls = r.params.map(poolFor);
                if (pls.some((x) => !x || x.length === 0)) continue;
                const n = Math.max(...pls.map((x) => x.length));
                for (let i = 0; i < Math.min(n, 30); i++) combos.push(pls.map((x) => x[i % x.length]));
            }
            const pooledQ = r.query.filter((name) => QUERY_POOLS[name]);
            const qCombos = pooledQ.length === 0 ? [{}] : QUERY_POOLS[pooledQ[0]].map((v) => ({ [pooledQ[0]]: String(v) }));
            for (const combo of combos) for (const qc of qCombos) {
                let url = r.path;
                r.params.forEach((name, i) => { url = url.replace(`{${name}}`, encodeURIComponent(String(combo[i]))); });
                const qs = r.query.map((name) => `${name}=${encodeURIComponent(qc[name] ?? QUERY[name] ?? '1')}`).join('&');
                const full = `${API}${url}${qs ? `?${qs}` : ''}`;
                let res;
                try { res = await fetch(full, { headers: { Authorization: `Bearer ${token}` } }); } catch (e) { stats.other += 1; continue; }
                stats.calls += 1; perPersona.calls += 1;
                const type = res.headers.get('content-type') ?? '';
                const buf = Buffer.from(await res.arrayBuffer());
                const st = perRoute.get(r.path) ?? {};
                const code = res.status >= 400 ? `${res.status}:${(/"(?:exitCode|code|message)"\s*:\s*"?(\d+)/.exec(buf.toString('utf8')) ?? [])[1] ?? ''}` : String(res.status);
                st[code] = (st[code] ?? 0) + 1;
                perRoute.set(r.path, st);
                if (res.status >= 400) { stats.refused += 1; continue; }
                stats.ok += 1; perPersona.ok += 1;
                let text = '';
                let json = null;
                if (type.includes('json')) { text = buf.toString('utf8'); try { json = JSON.parse(text); } catch { json = null; } }
                else if (type.includes('pdf') || buf.subarray(0, 5).toString('latin1') === '%PDF-') {
                    text = pdfText(buf); stats.scannedPdf += 1;
                    if (DUMP) { fs.mkdirSync(DUMP, { recursive: true }); fs.writeFileSync(path.join(DUMP, `${persona.key}${url.replace(/\W+/g, '_')}.txt`), text); }
                    if (VERBOSE) console.log(`  PDF ${url}: ${text.replace(/\s+/g, ' ').slice(0, 160)}`);
                }
                else if (type.includes('spreadsheet') || type.includes('excel') || buf.subarray(0, 2).toString('latin1') === 'PK') {
                    text = xlsxText(buf); stats.scannedXlsx += 1;
                    if (DUMP) { fs.mkdirSync(DUMP, { recursive: true }); fs.writeFileSync(path.join(DUMP, `${persona.key}${url.replace(/\W+/g, '_')}.xlsx.txt`), text); }
                }
                else if (type.startsWith('text/') || type.includes('csv')) text = buf.toString('utf8');
                else { stats.skippedBinary += 1; continue; }
                for (const v of findIn(text, forbidden)) {
                    findings.push({
                        persona: persona.key, route: `GET ${url}${qs ? `?${qs}` : ''}`, template: r.path, kind: v.kind, value: v.value, owner: v.owner,
                        where: json ? whereIn(json, v.value) ?? '(the answer)' : (type.includes('pdf') ? '(the PDF)' : type.includes('sheet') ? '(the Excel)' : '(the text)'),
                    });
                }
            }
        }
        console.log(`${persona.key.padEnd(10)} ${persona.what}: ${perPersona.calls} calls, ${perPersona.ok} answered, ${forbidden.length} values not theirs to see`);
    }
    await db.end();
    if (VERBOSE) {
        console.log('\nper route (status[:code] -> calls):');
        for (const [p, st] of [...perRoute.entries()].sort()) console.log(`  ${p}  ${Object.entries(st).map(([k, v]) => `${k}x${v}`).join(' ')}`);
    }

    // ---- the report -------------------------------------------------------------------------------------------------
    console.log(`\n${routes.length} member-facing GET routes, ${stats.calls} calls (${stats.ok} answered, ${stats.refused} refused); scanned ${stats.scannedPdf} PDF(s), ${stats.scannedXlsx} Excel file(s); ${stats.skippedBinary} picture(s) not read; ${oibs} OIB(s) decrypted to look for.`);
    if (findings.length === 0) {
        console.log('OK - no answer carries another person\'s e-mail, phone, address or OIB beyond what the plan allows.');
        return 0;
    }
    // one line per (persona, route template, kind, field)
    const grouped = new Map();
    for (const f of findings) {
        const k = `${f.persona} | ${f.template} | ${f.kind} | ${String(f.where).replace(/\[\d+\]/g, '[]')}`;
        const g = grouped.get(k) ?? { ...f, n: 0, owners: new Set() };
        g.n += 1; g.owners.add(f.owner);
        grouped.set(k, g);
    }
    console.log(`\nFAIL - ${findings.length} leak(s) in ${grouped.size} place(s):`);
    for (const g of grouped.values()) {
        console.log(`  ${g.persona.padEnd(10)} ${g.template}  ${g.kind} at ${String(g.where).replace(/\[\d+\]/g, '[]')}  (${g.n}x; e.g. ${g.route}; whose: ${[...g.owners].slice(0, 3).join('; ')})`);
    }
    return 1;
}

main().then((code) => process.exit(code)).catch((e) => { console.error(e); process.exit(2); });
