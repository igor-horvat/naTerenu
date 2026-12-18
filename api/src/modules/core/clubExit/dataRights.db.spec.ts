import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';

import { supportHiddenFields } from './clubExitRules';
import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';

const API_ROOT = join(__dirname, '../../../..');

/**
 * DATA RIGHTS ON THE REAL DATABASE (task 26's checks: "each erase case, the export's completeness against the table list, the
 * support view's JSON carries none of the hidden fields"). On a MySQL of its own:
 *
 *   npx jest dataRights.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo (common/testing/throwawayMysql.helperspec.ts)
 *
 * EVERY CASE RUNS ON THE DEMO ("NK Primjer") INSIDE ONE TRANSACTION THAT IS ROLLED BACK: AdminUserErase is called with _OwnTx 0 (the
 * caller holds the transaction; the API always passes 1), so the demo's father, its single mother, its treasurer, its coach and its
 * secretary are erased for real -- and come back. Nothing stays behind.
 */
type Row = Record<string, unknown>;
type Sets = Record<string, Row[]> & { exit: number };
const FORMER = 'Bivši korisnik';

describeWithMysql('data rights on the real database (the demo, rolled back)', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    const u: Record<string, number> = {};
    const email: Record<number, string> = {};
    let club = 0; let luka = 0; let lukaPerson = 0; let nika = 0; let nikaPerson = 0; let treasurerMember = 0;
    const rows = async (sql: string, p: unknown[] = []): Promise<Row[]> => (await conn.query<RowDataPacket[]>(sql, p))[0];
    const one = async (sql: string, p: unknown[] = []): Promise<unknown> => Object.values((await rows(sql, p))[0] ?? {})[0];
    const num = async (sql: string, p: unknown[] = []): Promise<number> => Number(await one(sql, p));
    const call = async (sql: string, params: unknown[]): Promise<Sets> => {
        const [res] = await conn.query<RowDataPacket[][]>(sql, params);
        const out = { exit: -1 } as Sets;
        for (const rs of (Array.isArray(res) ? res : []) as unknown[]) {
            if (!Array.isArray(rs) || rs.length === 0) continue;
            const first = rs[0] as Row;
            if ('exit_code' in first) { out.exit = Number(first['exit_code']); continue; }
            const name = String(first['_set'] ?? '');
            if (name) out[name] = rs as Row[];
        }
        return out;
    };
    /** The erase as our admin does it: a deletion request with the export taken, then AdminUserErase in THIS transaction. */
    const erase = async (userID: number): Promise<Sets> => {
        await conn.query("INSERT INTO `DataDeletionRequests` (`UserID`, `Reason`, `Source`, `ExportedAt`) VALUES (?, 'dataRights.db.spec', 'console', NOW())", [userID]);
        return call('CALL `AdminUserErase`(?, ?, ?, 0, 0)', [u['admin'], userID, email[userID]]);
    };
    const claimed = (member: number): Promise<number> => num(`SELECT IF((m.PersonID IS NOT NULL AND (EXISTS (SELECT 1 FROM Persons cp WHERE cp.PersonID = m.PersonID AND cp.UserID IS NOT NULL)
        OR EXISTS (SELECT 1 FROM Guardians cg WHERE cg.ChildPersonID = m.PersonID AND cg.EndedAt IS NULL AND cg.Level = 'full'))), 1, 0) FROM ClubMembers m WHERE m.MemberID = ?`, [member]);

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({
            ...server().connectOptions, multipleStatements: false, dateStrings: true, charset: 'utf8mb4',
        });
        for (const [k, e] of Object.entries({ admin: 'admin', mama: 'mama.horvat', tata: 'tata.horvat', babic: 'mama.babic', treas: 'blagajnik', sec: 'tajnik',
            coach: 'trener1', pres: 'predsjednik' })) {
            const r = (await rows('SELECT `UserID`, `Email` FROM `Users` WHERE `Email` = ? AND `DeletedAt` IS NULL', [`${e}@naterenu.test`]))[0];
            if (!r) throw new Error(`the demo has no ${e}@naterenu.test (bin/seedDemo.sh)`);
            u[k] = Number(r['UserID']); email[u[k]] = String(r['Email']);
        }
        club = await num("SELECT `ClubID` FROM `Clubs` WHERE `ShortName` = 'NK Primjer'");
        const m = async (name: string, surname: string): Promise<Row> => (await rows('SELECT `MemberID`, `PersonID` FROM `ClubMembers` WHERE `ClubID` = ? AND `Name` = ? AND `Surname` = ?', [club, name, surname]))[0];
        const l = await m('Luka', 'Horvat'); luka = Number(l['MemberID']); lukaPerson = Number(l['PersonID']);
        const n = await m('Nika', 'Babić'); nika = Number(n['MemberID']); nikaPerson = Number(n['PersonID']);
        treasurerMember = Number((await m('Blaženka', 'Blagajnić'))['MemberID']);
    }, 240000);
    afterAll(async () => { await conn?.end(); await mysqlServer?.stop(); }, 60000);
    beforeEach(async () => { await conn.query('START TRANSACTION'); });
    afterEach(async () => { await conn.query('ROLLBACK'); });

    it('A GUARDIAN (Luka\'s father): the links end, LUKA STILL HAS THE MOTHER, his consents stay with the signer anonymised, his reported message keeps its report', async () => {
        await conn.query(`INSERT INTO MemberConsents (MemberID, ClubID, Purpose, Given, TextVersion, SignedByUserID, SignedByName, SignedAs, DeviceID, AppName, Locale, Source)
            VALUES (?, ?, 'live_stream', 1, 'spec', ?, 'Ivan Horvat', 'guardian', 'spec-device-tata', 'app', 'hr', 'app')`, [luka, club, u['tata']]);
        const signed = await num('SELECT COUNT(*) FROM MemberConsents WHERE SignedByUserID = ?', [u['tata']]);
        const reports = await rows('SELECT ReportID, MsgFromName, BodyEnc FROM MessageReports WHERE MsgFromUserID = ?', [u['tata']]);
        const r = await erase(u['tata']);
        expect(r.exit).toBe(0);
        expect(Number(r['summary'][0]['ChildrenErased'])).toBe(0);
        expect(await num("SELECT COUNT(*) FROM Guardians WHERE ChildPersonID = ? AND EndedAt IS NULL AND Level = 'full'", [lukaPerson])).toBe(1);
        expect(await num('SELECT AdultUserID FROM Guardians WHERE ChildPersonID = ? AND EndedAt IS NULL AND Level = \'full\'', [lukaPerson])).toBe(u['mama']);
        expect(await claimed(luka)).toBe(1);
        // the consents: the same rows, the signer anonymised, the account's id now a tombstone's
        expect(await num('SELECT COUNT(*) FROM MemberConsents WHERE SignedByUserID = ?', [u['tata']])).toBe(signed);
        expect(await rows("SELECT DISTINCT SignedByName, DeviceID FROM MemberConsents WHERE SignedByUserID = ?", [u['tata']])).toEqual([{ SignedByName: FORMER, DeviceID: '' }]);
        expect(await one('SELECT Email FROM Users WHERE UserID = ?', [u['tata']])).toBe(`deleted-${String(u['tata'])}@invalid.local`);
        // a reported message: the report keeps its copy and the name (the club's safeguarding record), the id goes
        for (const rep of reports) {
            const after = (await rows('SELECT MsgFromUserID, MsgFromName, BodyEnc FROM MessageReports WHERE ReportID = ?', [rep['ReportID']]))[0];
            expect(after).toEqual({ MsgFromUserID: null, MsgFromName: rep['MsgFromName'], BodyEnc: rep['BodyEnc'] });
        }
        expect(await num("SELECT COUNT(*) FROM Messages WHERE FromUserID = ?", [u['tata']])).toBe(0);
    });

    it('A PARENT ALONE WITH A CHILD (Nika\'s mother): the record is "not claimed" again, the person kept, THE MEMBERS LIST UNCHANGED', async () => {
        const count = await num('SELECT COUNT(*) FROM ClubMembers WHERE ClubID = ?', [club]);
        const reg = async (): Promise<Row[]> => (await call('CALL `ClubMembersRegisterGet`(?, ?, CURDATE(), 1)', [u['pres'], club]))['register'] ?? [];
        const before = (await reg()).map((x) => `${String(x['Name'])} ${String(x['Surname'])} ${String(x['JoinedDate'])}`);
        expect(await claimed(nika)).toBe(1);
        const r = await erase(u['babic']);
        expect(r.exit).toBe(0);
        expect(await claimed(nika)).toBe(0);
        expect(await num('SELECT COUNT(*) FROM Persons WHERE PersonID = ?', [nikaPerson])).toBe(1);
        expect(await num('SELECT PersonID FROM ClubMembers WHERE MemberID = ?', [nika])).toBe(nikaPerson);
        expect(await num('SELECT COUNT(*) FROM Guardians WHERE ChildPersonID = ? AND EndedAt IS NULL', [nikaPerson])).toBe(0);
        expect(await num('SELECT COUNT(*) FROM ClubMembers WHERE ClubID = ?', [club])).toBe(count);
        expect((await reg()).map((x) => `${String(x['Name'])} ${String(x['Surname'])} ${String(x['JoinedDate'])}`)).toEqual(before);
    });

    it('AN ADULT MEMBER WITH A CLUB ROLE (the treasurer): the account and the person go, THE STATUTORY RECORD STAYS; the books keep the cashier of a numbered document', async () => {
        const person = await num('SELECT PersonID FROM ClubMembers WHERE MemberID = ?', [treasurerMember]);
        const entries = await rows('SELECT EntryID, CashDocNo, CreatedByName FROM TreasuryEntries WHERE CreatedByUserID = ?', [u['treas']]);
        const taken = await rows('SELECT PaymentID, TakenByName FROM Payments WHERE TakenByUserID = ?', [u['treas']]);
        expect(person).toBeGreaterThan(0);
        const r = await erase(u['treas']);
        expect(r.exit).toBe(0);
        expect(Number(r['summary'][0]['ClubRolesRemoved'])).toBeGreaterThanOrEqual(1);
        expect(await num('SELECT COUNT(*) FROM Persons WHERE PersonID = ?', [person])).toBe(0);
        expect((await rows('SELECT MemberNo, Name, Surname, PersonID, LeftDate FROM ClubMembers WHERE MemberID = ?', [treasurerMember]))[0])
            .toEqual(expect.objectContaining({ Name: 'Blaženka', Surname: 'Blagajnić', PersonID: null }));
        expect(await num('SELECT COUNT(*) FROM ClubRoles WHERE UserID = ?', [u['treas']])).toBe(0);
        for (const e of entries) {
            const name = await one('SELECT CreatedByName FROM TreasuryEntries WHERE EntryID = ?', [e['EntryID']]);
            expect({ entry: e['EntryID'], name }).toEqual({ entry: e['EntryID'], name: e['CashDocNo'] === null ? FORMER : e['CreatedByName'] });
        }
        for (const p of taken) expect(await one('SELECT TakenByName FROM Payments WHERE PaymentID = ?', [p['PaymentID']])).toBe(p['TakenByName']);
        expect(await num('SELECT COUNT(*) FROM TreasuryEntries WHERE CreatedByUserID = ? OR UpdatedByUserID = ?', [u['treas'], u['treas']])).toBe(0);
    });

    it('A COACH: the role ends; THE TEXT OF HIS MESSAGES GOES (the lines stay, "Bivši korisnik"), a 90-DAY COPY of each in a chat with minors; the sheets keep the coach present', async () => {
        const toKeep = await num(`SELECT COUNT(*) FROM Messages m INNER JOIN Conversations c ON c.ConversationID = m.ConversationID
            WHERE m.FromUserID = ? AND m.IsDeleted = 0 AND m.Kind <> 'system' AND c.HasMinors = 1
              AND NOT EXISTS (SELECT 1 FROM MessageKept k WHERE k.MessageID = m.MessageID)`, [u['coach']]);
        const mine = (await rows("SELECT MessageID FROM Messages WHERE FromUserID = ? AND Kind <> 'system'", [u['coach']])).map((x) => Number(x['MessageID']));
        const coachRows = (await rows("SELECT AttendanceID FROM Attendance WHERE CoachUserID = ?", [u['coach']])).map((x) => Number(x['AttendanceID']));
        const marked = (await rows('SELECT AttendanceID FROM Attendance WHERE ByUserID = ?', [u['coach']])).map((x) => Number(x['AttendanceID']));
        expect(mine.length).toBeGreaterThan(0);
        expect(marked.length).toBeGreaterThan(0);
        const keptBefore = await num('SELECT COUNT(*) FROM MessageKept');
        const r = await erase(u['coach']);
        expect(r.exit).toBe(0);
        expect(Number(r['summary'][0]['MessagesKept90Days'])).toBe(toKeep);
        expect(await num('SELECT COUNT(*) FROM MessageKept')).toBe(keptBefore + toKeep);
        const after = await rows(`SELECT DISTINCT IsDeleted, Body, FromName, FromUserID FROM Messages WHERE MessageID IN (${mine.join(',')})`);
        expect(after).toEqual([{ IsDeleted: 1, Body: '', FromName: FORMER, FromUserID: null }]);
        expect(await num(`SELECT COUNT(*) FROM MessageKept WHERE MessageID IN (${mine.join(',')}) AND FromName = 'Tomislav Trenerić' AND KeptUntil > NOW() + INTERVAL 89 DAY`)).toBeGreaterThanOrEqual(toKeep);
        expect(await num('SELECT COUNT(*) FROM ClubRoles WHERE UserID = ?', [u['coach']])).toBe(0);
        if (coachRows.length) expect(await rows(`SELECT DISTINCT CoachName FROM Attendance WHERE AttendanceID IN (${coachRows.join(',')})`)).toEqual([{ CoachName: 'Tomislav Trenerić' }]);
        expect(await rows(`SELECT DISTINCT ByName FROM Attendance WHERE AttendanceID IN (${marked.join(',')})`)).toEqual([{ ByName: FORMER }]);
    });

    it('THE SECRETARY: decisions, polls and medical entries keep "Bivši korisnik"; the decision itself is not touched; the sensitive-data log is anonymised', async () => {
        const decisions = await rows('SELECT DecisionID, Year, Number, Title, Text, SessionDate, Visibility FROM Decisions WHERE EnteredByUserID = ?', [u['sec']]);
        const logs = (await rows('SELECT LogID FROM SensitiveAccessLog WHERE ByUserID = ?', [u['sec']])).map((x) => Number(x['LogID']));
        expect(decisions.length + logs.length).toBeGreaterThan(0);
        const r = await erase(u['sec']);
        expect(r.exit).toBe(0);
        for (const d of decisions) {
            const after = (await rows('SELECT DecisionID, Year, Number, Title, Text, SessionDate, Visibility, EnteredByName, EnteredByUserID FROM Decisions WHERE DecisionID = ?', [d['DecisionID']]))[0];
            expect(after).toEqual({ ...d, EnteredByName: FORMER, EnteredByUserID: null });
        }
        if (logs.length) expect(await rows(`SELECT DISTINCT ByUserID, ByName FROM SensitiveAccessLog WHERE LogID IN (${logs.join(',')})`)).toEqual([{ ByUserID: null, ByName: '' }]);
        expect(await num('SELECT COUNT(*) FROM MedicalChecks WHERE EnteredByUserID = ? OR ConfirmedByUserID = ?', [u['sec'], u['sec']])).toBe(0);
        expect(await num("SELECT COUNT(*) FROM Polls WHERE AuthorName = 'Tanja Tajnić'")).toBe(0);
    });

    it('THE LAST PRESIDENT of an active club is refused (115647), and nothing changes', async () => {
        const before = await one('SELECT Email FROM Users WHERE UserID = ?', [u['pres']]);
        expect((await erase(u['pres'])).exit).toBe(115647);
        expect(await one('SELECT Email FROM Users WHERE UserID = ?', [u['pres']])).toBe(before);
        expect(await num("SELECT COUNT(*) FROM ClubRoles WHERE UserID = ? AND Role = 'president'", [u['pres']])).toBeGreaterThan(0);
    });

    it('THE EXPORT\'S COMPLETENESS: the mother\'s copy carries each part the task names, with rows (and nothing of another adult)', async () => {
        const e = await call('CALL `UserDataExportGet`(?, 0)', [u['mama']]);
        expect(e.exit).toBe(0);
        for (const s of ['profile', 'person', 'children', 'memberRecords', 'memberConsentsSignedByYou', 'feeChargesOfYourChildren', 'eventRepliesByYou',
            'messagesYouSent', 'announcementsToYou', 'pollsAskedOfYou', 'sensitiveAccessToYours', 'memberGroups', 'attendanceOfYou']) {
            expect({ set: s, rows: (e[s] ?? []).length > 0 }).toEqual({ set: s, rows: true });
        }
        expect(e['memberConsentsSignedByYou'].filter((x) => x['Member'] === 'Luka Horvat').length)
            .toBe(await num('SELECT COUNT(*) FROM MemberConsents WHERE SignedByUserID = ? AND MemberID = ?', [u['mama'], luka]));
        expect(e['feeChargesOfYourChildren'].length).toBe(await num('SELECT COUNT(*) FROM Charges WHERE MemberID = ?', [luka]));
        const text = JSON.stringify(e);
        expect(text).not.toContain('tata.horvat@naterenu.test');
        expect(text).not.toContain('baka.horvat@naterenu.test');
        // our admin's copy: no health or criminal-record data
        const staff = await call('CALL `UserDataExportGet`(?, 1)', [u['mama']]);
        expect(staff['medicalChecksOfYours']).toBeUndefined();
        expect(staff['sensitiveDataWithheld']).toHaveLength(1);
    });

    it('OUR ADMIN\'S SUPPORT VIEW: the JSON carries none of the hidden fields (no OIB, chat text, health / criminal-record field, contact)', async () => {
        const v = await call('CALL `AdminClubSupportGet`(?, ?)', [u['admin'], club]);
        expect(v.exit).toBe(0);
        const { exit: _exit, ...sets } = v;
        expect(Object.keys(sets).length).toBeGreaterThan(10);
        expect(supportHiddenFields(sets)).toEqual([]);
        expect(sets['members'].length).toBe(await num('SELECT COUNT(*) FROM ClubMembers WHERE ClubID = ?', [club]));
        // and the club's president is not our admin
        expect((await call('CALL `AdminClubSupportGet`(?, ?)', [u['pres'], club])).exit).toBe(115203);
    });

    it('THE CLUB\'S EXPORT DATA: the sensitive parts only when the president asked, and that look is LOGGED as an export; a non-president\'s request is refused', async () => {
        const q = async (by: number, sens: 0 | 1): Promise<number> => {
            await conn.query("INSERT INTO ClubExports (ClubID, Kind, WithSensitive, RequestedByUserID, RequestedByName, Status, Tries) VALUES (?, 'export', ?, ?, 'spec', 'running', 1)", [club, sens, by]);
            return num('SELECT LAST_INSERT_ID()');
        };
        const logs = (): Promise<number> => num("SELECT COUNT(*) FROM SensitiveAccessLog WHERE ClubID = ? AND Action = 'export' AND Context = 'export'", [club]);
        const n0 = await logs();
        const plain = await call('CALL `ClubExportData`(?)', [await q(u['pres'], 0)]);
        expect(plain.exit).toBe(0);
        expect(plain['members'].length).toBe(await num('SELECT COUNT(*) FROM ClubMembers WHERE ClubID = ?', [club]));
        for (const s of ['medicalChecks', 'backgroundChecks', 'childWorkBans', 'sensitiveLog']) expect(plain[s]).toBeUndefined();
        expect(await logs()).toBe(n0);
        const sens = await call('CALL `ClubExportData`(?)', [await q(u['pres'], 1)]);
        expect(sens.exit).toBe(0);
        expect(sens['medicalChecks'].length).toBeGreaterThan(0);
        expect(await logs()).toBeGreaterThan(n0);
        expect((await rows("SELECT DISTINCT ByUserID, ByRole FROM SensitiveAccessLog WHERE ClubID = ? AND Action = 'export'", [club]))).toContainEqual({ ByUserID: u['pres'], ByRole: 'president' });
        expect((await call('CALL `ClubExportData`(?)', [await q(u['treas'], 1)])).exit).toBe(118008);
        expect(JSON.stringify(sens)).not.toMatch(/"(Body|BodyEnc)":"v\d+:/);
    });
});
