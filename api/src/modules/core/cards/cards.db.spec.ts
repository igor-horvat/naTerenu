import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';

import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';
import { newRef } from './cardRules';

const API_ROOT = join(__dirname, '../../../..');

/**
 * THE MEMBERSHIP CARD ON THE REAL DATABASE (task 78; PLAN §4.23): who holds a card (own, a parent, a helper -- the helper without
 * the member number), the app card made once, the printed card (a parent or the board; never a helper) and its reprint, the
 * cancel, a member who left, a paused club, the console's history, and the coach's check-in list (only the sheet's members,
 * the fee only as each role sees it today).
 *
 *   npx jest cards.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo
 */
type Sets = Record<string, Array<Record<string, unknown>>>;

describeWithMysql('cards: the membership card and the check-in list (the real database)', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    let clubID = 0; let g1 = 0; let g2 = 0; let eventID = 0;
    let today = '';
    const u: Record<string, number> = {};
    const m: Record<string, number> = {};
    const enc = (): string => `v1:${Buffer.from(newRef()).toString('base64')}`;

    const call = async (sql: string, params: unknown[]): Promise<Sets & { exit: number }> => {
        const [res] = await conn.query<RowDataPacket[][]>(sql, params);
        const out: Sets & { exit: number } = { exit: -1 } as Sets & { exit: number };
        for (const rs of (Array.isArray(res) ? res : []) as unknown[]) {
            if (!Array.isArray(rs) || rs.length === 0) continue;
            const first = rs[0] as Record<string, unknown>;
            if ('exit_code' in first) { out.exit = Number(first['exit_code']); continue; }
            const name = typeof first['_set'] === 'string' ? first['_set'] : '';
            if (name) out[name] = rs as Array<Record<string, unknown>>;
        }
        if (out.exit === 117010) {
            const [log] = await conn.query<RowDataPacket[]>('SELECT `Log` FROM `Log4Procedures` ORDER BY 1 DESC LIMIT 3');
            throw new Error(`117010 from ${sql}: ${JSON.stringify(log)}`);
        }
        return out;
    };
    const ins = async (sql: string, p: unknown[]): Promise<number> => ((await conn.query(sql, p))[0] as { insertId: number }).insertId;
    const rows = async (sql: string, p: unknown[] = []) => (await conn.query<RowDataPacket[]>(sql, p))[0] as Array<Record<string, unknown>>;
    const issue = (user: number, member: number, kind: 'app' | 'print') => call('CALL `MemberCardIssue`(?, ?, ?, ?, ?)', [user, member, kind, newRef(), enc()]);
    const mine = (user: number) => call('CALL `MemberCardsMine`(?)', [user]);

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({ ...server().connectOptions, dateStrings: true, multipleStatements: false, charset: 'utf8mb4' });
        today = String((await rows('SELECT CURDATE() AS d'))[0]['d']);
        const stamp = String(Date.now());
        clubID = await ins('INSERT INTO `Clubs` (`Oib`, `LegalName`, `ShortName`, `Slug`, `Status`) VALUES (?, ?, ?, ?, ?)',
            [stamp.slice(-11).padStart(11, '8'), `Iskaznica spec ${stamp}`, `Isk spec ${stamp}`, `isk-spec-${stamp}`, 'active']);
        const season = await ins("INSERT INTO `Seasons` (`ClubID`, `Name`, `StartDate`, `EndDate`, `IsCurrent`) VALUES (?, '2026/27', '2026-08-01', '2027-07-31', 1)", [clubID]);
        const section = await ins("INSERT INTO `Sections` (`ClubID`, `SportID`, `Sport`) VALUES (?, (SELECT `SportID` FROM `Sports` WHERE `Code` = 'ostalo'), 'Spec')", [clubID]);
        g1 = await ins("INSERT INTO `ClubGroups` (`ClubID`, `SeasonID`, `SectionID`, `Name`) VALUES (?, ?, ?, 'U11')", [clubID, season, section]);
        g2 = await ins("INSERT INTO `ClubGroups` (`ClubID`, `SeasonID`, `SectionID`, `Name`) VALUES (?, ?, ?, 'U9')", [clubID, season, section]);
        const user = async (key: string, name: string, own = false): Promise<number> => {
            u[key] = await ins("INSERT INTO `Users` (`Email`, `Name`, `Surname`, `LangID`, `Activity`) VALUES (?, ?, 'Iskaznica', 5, 1)", [`isk-${key}-${stamp}@example.com`, name]);
            if (own) await ins('INSERT INTO `Persons` (`UserID`, `Name`, `Surname`, `BirthDate`) VALUES (?, ?, ?, ?)', [u[key], name, 'Iskaznica', '1990-03-03']);
            return u[key];
        };
        for (const [k, n] of [['pres', 'Predsjednik'], ['sec', 'Tajnica'], ['treas', 'Blagajnik'], ['coach', 'Toni'], ['coach2', 'Iva'], ['mama', 'Marta'], ['baka', 'Baka'], ['stranger', 'Stranac']] as const) {
            await user(k, n);
        }
        await user('adult', 'Ana', true);
        for (const [k, role] of [['pres', 'president'], ['sec', 'secretary'], ['treas', 'treasurer'], ['coach', 'coach'], ['coach2', 'coach']] as const) {
            const r = await ins('INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`) VALUES (?, ?, ?, ?)', [clubID, u[k], role, '2026-01-01']);
            if (k === 'coach') await ins('INSERT INTO `GroupCoaches` (`ClubRoleID`, `GroupID`) VALUES (?, ?)', [r, g1]);
            if (k === 'coach2') await ins('INSERT INTO `GroupCoaches` (`ClubRoleID`, `GroupID`) VALUES (?, ?)', [r, g2]);
        }
        let no = 0;
        const member = async (key: string, name: string, group: number, person: number, left: string | null = null): Promise<number> => {
            no++;
            m[key] = await ins('INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `Surname`, `PersonID`, `BirthDate`, `JoinedDate`, `LeftDate`) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                [clubID, no, name, 'Horvat', person, '2015-05-05', '2026-09-01', left]);
            await ins('INSERT INTO `MemberGroups` (`MemberID`, `GroupID`, `FromDate`) VALUES (?, ?, ?)', [m[key], group, '2026-09-01']);
            return m[key];
        };
        const child = async (name: string): Promise<number> => {
            const p = await ins('INSERT INTO `Persons` (`UserID`, `Name`, `Surname`, `BirthDate`) VALUES (NULL, ?, ?, ?)', [name, 'Horvat', '2015-05-05']);
            await conn.query("INSERT INTO `Guardians` (`ChildPersonID`, `AdultUserID`, `Relation`, `Level`) VALUES (?, ?, 'mother', 'full'), (?, ?, 'grandmother', 'helper')",
                [p, u.mama, p, u.baka]);
            return p;
        };
        await member('luka', 'Luka', g1, await child('Luka'));
        await member('mia', 'Mia', g2, await child('Mia'));
        await member('ivo', 'Ivo', g1, await child('Ivo'), '2026-10-01');
        const anaPerson = Number((await rows('SELECT `PersonID` FROM `Persons` WHERE `UserID` = ?', [u.adult]))[0]['PersonID']);
        await member('ana', 'Ana', g1, anaPerson);
        // a daily U11 training at 17:00 from 3 days ago to 3 days ahead
        eventID = await ins("INSERT INTO `Events` (`ClubID`, `Kind`, `Title`, `StartLocal`, `EndLocal`, `RepeatDays`, `RepeatUntil`) VALUES (?, 'training', 'U11', DATE_SUB(CURDATE(), INTERVAL 3 DAY) + INTERVAL 17 HOUR, DATE_SUB(CURDATE(), INTERVAL 3 DAY) + INTERVAL 18 HOUR, 127, DATE_ADD(CURDATE(), INTERVAL 3 DAY))",
            [clubID]);
        await ins('INSERT INTO `EventGroups` (`EventID`, `GroupID`) VALUES (?, ?)', [eventID, g1]);
    }, 240000);

    afterAll(async () => {
        if (conn) await conn.end();
        await mysqlServer?.stop();
    }, 60000);

    it('WHO HOLDS A CARD: the mother (full) and the grandmother (helper, without the member number); the adult her own; a stranger nobody; a left member nobody', async () => {
        const mama = await mine(u.mama);
        expect(mama.exit).toBe(0);
        const ids = (s: Sets, set: string) => (s[set] ?? []).map((r) => Number(r['MemberID'])).sort((a, b) => a - b);
        expect(ids(mama, 'members')).toEqual([m.luka, m.mia].sort((a, b) => a - b));
        expect(ids(mama, 'missing')).toEqual([m.luka, m.mia].sort((a, b) => a - b));
        const luka = (mama['members'] ?? []).find((r) => Number(r['MemberID']) === m.luka) ?? {};
        expect({ Level: luka['Level'], MemberNo: Number(luka['MemberNo']), Category: luka['Category'], Groups: luka['Groups'], Season: luka['Season'], CanPrint: Number(luka['CanPrint']) })
            .toEqual({ Level: 'full', MemberNo: 1, Category: 'active', Groups: 'U11', Season: '2026/27', CanPrint: 1 });
        const baka = await mine(u.baka);
        const bl = (baka['members'] ?? []).find((r) => Number(r['MemberID']) === m.luka) ?? {};
        expect({ Level: bl['Level'], MemberNo: bl['MemberNo'], Category: bl['Category'], CanPrint: Number(bl['CanPrint']) }).toEqual({ Level: 'helper', MemberNo: null, Category: null, CanPrint: 0 });
        expect(ids(await mine(u.adult), 'members')).toEqual([m.ana]);
        expect(ids(await mine(u.stranger), 'members')).toEqual([]);
        expect(ids(await mine(u.coach), 'members')).toEqual([]);
        // nothing in a card's answer but the card's own
        for (const r of mama['members'] ?? []) expect(Object.keys(r).sort()).toEqual(['CanPrint', 'Category', 'ClubID', 'ClubName', 'ClubStatus', 'Groups', 'Level', 'MemberID', 'MemberNo', 'Name', 'PersonID', 'Season', 'Surname', '_set'].sort());
    });

    let lukaApp = 0;
    it('THE APP CARD is made once: the mother\'s and the grandmother\'s phones get the same one; a stranger 118186; a left member 118188', async () => {
        const a = await issue(u.mama, m.luka, 'app');
        expect(a.exit).toBe(0);
        lukaApp = Number(a['card'][0]['CardID']);
        expect(Number(a['card'][0]['Issued'])).toBe(1);
        const b = await issue(u.baka, m.luka, 'app');
        expect({ exit: b.exit, id: Number(b['card'][0]['CardID']), issued: Number(b['card'][0]['Issued']) }).toEqual({ exit: 0, id: lukaApp, issued: 0 });
        expect((await issue(u.stranger, m.luka, 'app')).exit).toBe(118186);
        expect((await issue(u.coach, m.luka, 'app')).exit).toBe(118186);
        expect((await issue(u.mama, m.ivo, 'app')).exit).toBe(118188);           // left: still her child, no card any more
        expect((await issue(u.pres, m.ivo, 'print')).exit).toBe(118188);          // the board sees him, but he left
        expect((await call('CALL `MemberCardIssue`(?, ?, ?, ?, ?)', [u.mama, m.luka, 'app', 'short', enc()])).exit).toBe(42244);
        expect((await call('CALL `MemberCardIssue`(?, ?, ?, ?, ?)', [u.mama, m.luka, 'app', newRef(), 'plain-key'])).exit).toBe(42244);
        const again = await mine(u.mama);
        expect((again['missing'] ?? []).map((r) => Number(r['MemberID']))).toEqual([m.mia]);
        expect((again['cards'] ?? []).map((r) => Number(r['CardID']))).toEqual([lukaApp]);
    });

    let print1 = 0; let print2 = 0;
    it('THE PRINTED CARD: the mother or the board, never the grandmother; printing again cancels the one before and numbers the new one', async () => {
        expect((await issue(u.baka, m.luka, 'print')).exit).toBe(118187);
        expect((await issue(u.coach, m.luka, 'print')).exit).toBe(118186);
        expect((await issue(u.treas, m.luka, 'print')).exit).toBe(118186);
        const p1 = await issue(u.mama, m.luka, 'print');
        expect(p1.exit).toBe(0);
        print1 = Number(p1['card'][0]['CardID']);
        expect(Number(p1['card'][0]['PrintNo'])).toBe(1);
        const p2 = await issue(u.sec, m.luka, 'print');
        expect(p2.exit).toBe(0);
        print2 = Number(p2['card'][0]['CardID']);
        expect(Number(p2['card'][0]['PrintNo'])).toBe(2);
        const old = (await rows('SELECT `Status`, `CancelReason`, `CancelledByName` FROM `MemberCards` WHERE `CardID` = ?', [print1]))[0];
        expect(old).toEqual({ Status: 'cancelled', CancelReason: 'reprint', CancelledByName: 'Tajnica Iskaznica' });
        // the PDF's read: the active printed card only, its holder's name and groups; never an app card
        const g = await call('CALL `MemberCardGet`(?, ?)', [u.mama, print2]);
        expect(g.exit).toBe(0);
        expect({ Name: g['member'][0]['Name'], Surname: g['member'][0]['Surname'], Groups: g['member'][0]['Groups'], Season: g['member'][0]['Season'] })
            .toEqual({ Name: 'Luka', Surname: 'Horvat', Groups: 'U11', Season: '2026/27' });
        expect((await call('CALL `MemberCardGet`(?, ?)', [u.mama, print1])).exit).toBe(118189);
        expect((await call('CALL `MemberCardGet`(?, ?)', [u.baka, print2])).exit).toBe(118187);
        expect((await call('CALL `MemberCardGet`(?, ?)', [u.stranger, print2])).exit).toBe(118186);
        expect((await call('CALL `MemberCardGet`(?, ?)', [u.mama, lukaApp])).exit).toBe(118186);
    });

    it('A PAUSED CLUB makes no card (ClubWriteCheck); the cards it has keep working', async () => {
        await conn.query("UPDATE `Clubs` SET `Status` = 'paused' WHERE `ClubID` = ?", [clubID]);
        expect((await issue(u.mama, m.luka, 'print')).exit).toBe(117004);
        expect((await mine(u.mama))['missing'] ?? []).toEqual([]);              // nothing to make while paused
        expect(((await mine(u.mama))['cards'] ?? []).length).toBe(2);
        await conn.query("UPDATE `Clubs` SET `Status` = 'active' WHERE `ClubID` = ?", [clubID]);
    });

    it('CANCEL: the mother (lost, renewed), the board (left); never the grandmother; twice = 118189', async () => {
        expect((await call('CALL `MemberCardCancel`(?, ?, ?)', [u.baka, lukaApp, 'renewed'])).exit).toBe(118187);
        expect((await call('CALL `MemberCardCancel`(?, ?, ?)', [u.stranger, lukaApp, 'renewed'])).exit).toBe(118186);
        expect((await call('CALL `MemberCardCancel`(?, ?, ?)', [u.mama, lukaApp, 'left'])).exit).toBe(42245);
        expect((await call('CALL `MemberCardCancel`(?, ?, ?)', [u.mama, lukaApp, 'stolen'])).exit).toBe(42245);
        const c = await call('CALL `MemberCardCancel`(?, ?, ?)', [u.mama, lukaApp, 'renewed']);
        expect({ exit: c.exit, Status: c['card'][0]['Status'], Reason: c['card'][0]['CancelReason'] }).toEqual({ exit: 0, Status: 'cancelled', Reason: 'renewed' });
        expect((await call('CALL `MemberCardCancel`(?, ?, ?)', [u.mama, lukaApp, 'renewed'])).exit).toBe(118189);
        // the next read asks for a new one
        expect(((await mine(u.mama))['missing'] ?? []).map((r) => Number(r['MemberID'])).sort()).toEqual([m.luka, m.mia].sort((a, b) => a - b));
        const n = await issue(u.mama, m.luka, 'app');
        expect(Number(n['card'][0]['CardID'])).not.toBe(lukaApp);
    });

    it('THE CONSOLE\'S HISTORY: the board only, no key and no Ref', async () => {
        const h = await call('CALL `ClubMemberCardsGet`(?, ?)', [u.sec, m.luka]);
        expect(h.exit).toBe(0);
        expect((h['cards'] ?? []).length).toBe(4);
        for (const r of h['cards'] ?? []) { expect(r['SecretEnc']).toBeUndefined(); expect(r['Ref']).toBeUndefined(); }
        expect(Number(h['my'][0]['CanEdit'])).toBe(1);
        for (const k of ['coach', 'treas', 'mama', 'stranger']) expect({ k, exit: (await call('CALL `ClubMemberCardsGet`(?, ?)', [u[k], m.luka])).exit }).toEqual({ k, exit: 118186 });
        const left = await call('CALL `ClubMemberCardsGet`(?, ?)', [u.pres, m.ivo]);
        expect({ exit: left.exit, HasLeft: Number(left['member'][0]['HasLeft']), CanEdit: Number(left['my'][0]['CanEdit']) }).toEqual({ exit: 0, HasLeft: 1, CanEdit: 0 });
    });

    it('THE CHECK-IN LIST: the sheet\'s members only; the coach of another group 117721; the fee as each role sees it today', async () => {
        await issue(u.mama, m.mia, 'app');
        await issue(u.adult, m.ana, 'app');
        const toni = await call('CALL `AttendanceCardsGet`(?, ?, ?)', [u.coach, eventID, today]);
        expect(toni.exit).toBe(0);
        const members = new Set((toni['cards'] ?? []).map((r) => Number(r['MemberID'])));
        expect(members.has(m.luka) && members.has(m.ana)).toBe(true);
        expect(members.has(m.mia)).toBe(false);                                    // U9: not on this sheet
        expect((toni['cards'] ?? []).every((r) => typeof r['SecretEnc'] === 'string')).toBe(true);
        expect((toni['cancelled'] ?? []).map((r) => Number(r['MemberID']))).toContain(m.luka);
        for (const r of toni['cancelled'] ?? []) expect(r['SecretEnc']).toBeUndefined();
        expect({ Fees: toni['my'][0]['Fees'], CanWrite: Number(toni['my'][0]['CanWrite']) }).toEqual({ Fees: 'state', CanWrite: 1 });
        expect((toni['fees'] ?? []).every((r) => 'FeeState' in r && !('BalanceCents' in r))).toBe(true);
        expect((await call('CALL `AttendanceCardsGet`(?, ?, ?)', [u.coach2, eventID, today])).exit).toBe(117721);
        expect((await call('CALL `AttendanceCardsGet`(?, ?, ?)', [u.mama, eventID, today])).exit).toBe(117721);
        const pres = await call('CALL `AttendanceCardsGet`(?, ?, ?)', [u.pres, eventID, today]);
        expect(pres['my'][0]['Fees']).toBe('owes');
        expect((pres['fees'] ?? []).every((r) => 'Owes' in r && !('FeeState' in r))).toBe(true);
        const treas = await call('CALL `AttendanceCardsGet`(?, ?, ?)', [u.treas, eventID, today]);
        // the treasurer has no sheet of his own (AttendanceAccessCheck: the board, the coaches): as today
        expect([0, 117721]).toContain(treas.exit);
    });
});
