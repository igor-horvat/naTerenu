import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';

import { type Audience, type AudienceWorld, type Scope, viaOf } from '../clubAnnouncements/announcementRules';
import { decisionReader, gapless } from './decisionRules';
import { pollAudience } from './pollRules';
import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';

const API_ROOT = join(__dirname, '../../../..');

/**
 * GLAS KLUBA ON THE REAL DATABASE (task 24's checks: "one answer per account, anonymity in the tables, the counter under parallel
 * inserts, a decision cannot be updated, visibility"). On a MySQL of its own:
 *
 *   npx jest glas.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo (common/testing/throwawayMysql.helperspec.ts); GLAS_DB_SEED=n repeats
 *
 * PollAudienceFill against pollAudience() on the demo club ("NK Primjer") and random audiences inside ONE ROLLED-BACK transaction
 * (the fill opens none). Everything that commits (asking, answering, entering) runs on a THROW-AWAY ACTIVE club made here -- a
 * president, a secretary, a treasurer, a coach of U11; Ema and Filip with their mother (full, both) and their grandmother (a helper
 * of Ema only); Ana, an adult member with her own account; an outsider -- and deleted at the end.
 */
type Row = Record<string, unknown>;
type Sets = Record<string, Row[]> & { exit: number };
function rng(seed: number): () => number {
    let s = seed >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}
const zagrebToday = (): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zagreb', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const utcIn = (ms: number): string => new Date(Date.now() + ms).toISOString().slice(0, 19).replace('T', ' ');

describeWithMysql('Glas kluba on the real database', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    const seed = Number(process.env.GLAS_DB_SEED ?? Date.now() % 100000);
    const rand = rng(seed);
    const chance = (p: number): boolean => rand() < p;
    const today = zagrebToday();
    const year = Number(today.slice(0, 4));
    const u: Record<string, number> = {};
    let club = 0; let group = 0;
    const m: Record<string, number> = {};
    const connect = () => createConnection({
        ...server().connectOptions, multipleStatements: false, dateStrings: true, charset: 'utf8mb4',
    });
    const rows = async (sql: string, p: unknown[] = [], c: Connection = conn): Promise<Row[]> => (await c.query<RowDataPacket[]>(sql, p))[0];
    const one = async (sql: string, p: unknown[] = []): Promise<unknown> => Object.values((await rows(sql, p))[0] ?? {})[0];
    const call = async (sql: string, params: unknown[], c: Connection = conn): Promise<Sets> => {
        const [res] = await c.query<RowDataPacket[][]>(sql, params);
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
    const ask = (by: number, o: { anonymous?: boolean; multiple?: boolean; when?: 'answered' | 'closed'; parents?: boolean; players?: boolean; board?: boolean; scope?: string; groups?: number[] } = {}, c: Connection = conn) =>
        call('CALL `ClubPollCreate`(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', [by, club, 'Koji termin vam odgovara?', JSON.stringify(['Utorak', 'Srijeda', 'Četvrtak']),
            o.multiple ? 1 : 0, o.anonymous ? 1 : 0, o.when ?? 'answered', utcIn(86_400_000), o.scope ?? 'club', '[]', JSON.stringify(o.groups ?? []),
            o.parents === false ? 0 : 1, o.players === false ? 0 : 1, 0, o.board ? 1 : 0, 1], c);
    const answer = (by: number, poll: number, options: number[], c: Connection = conn) => call('CALL `PollAnswerSet`(?,?,?)', [by, poll, JSON.stringify(options)], c);
    const get = (by: number, poll: number) => call('CALL `PollGet`(?,?)', [by, poll]);
    const enter = (by: number, o: { title?: string; vis?: string; day?: string; replaces?: number; kind?: string; poll?: number } = {}, c: Connection = conn) =>
        call('CALL `ClubDecisionCreate`(?,?,?,?,?,?,?,?,?,?,?,?,?)', [by, club, 'board', o.day ?? today, '1. sjednica UO', o.title ?? 'Odluka', 'Tekst odluke.',
            o.vis ?? 'members', o.poll ?? 0, o.replaces ?? 0, o.kind ?? '', '[]', 1], c);

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await connect();
        process.stdout.write(`glas.db.spec seed ${String(seed)} (GLAS_DB_SEED=${String(seed)} repeats it)\n`);
        const stamp = String(Date.now());
        const ins = async (sql: string, p: unknown[]): Promise<number> => ((await conn.query(sql, p))[0] as { insertId: number }).insertId;
        club = await ins('INSERT INTO `Clubs` (`Oib`, `LegalName`, `ShortName`, `Slug`, `Status`) VALUES (?, ?, ?, ?, ?)',
            [stamp.slice(-11).padStart(11, '7'), `Glas spec ${stamp}`, `Glas ${stamp}`, `glas-spec-${stamp}`, 'active']);
        for (const k of ['pres', 'sec', 'treas', 'coach', 'mama', 'baka', 'ana', 'out']) {
            u[k] = await ins('INSERT INTO `Users` (`Email`, `Name`, `Surname`, `Activity`) VALUES (?, ?, ?, 1)', [`glas-${k}-${stamp}@example.com`, k, 'Glasić']);
        }
        const role = (k: string, r: string) => ins('INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`) VALUES (?, ?, ?, CURDATE())', [club, u[k], r]);
        await role('pres', 'president'); await role('sec', 'secretary'); await role('treas', 'treasurer');
        const coachRole = await role('coach', 'coach');
        const season = await ins("INSERT INTO `Seasons` (`ClubID`, `Name`, `StartDate`, `EndDate`, `IsCurrent`) VALUES (?, 'Sezona', ?, ?, 1)", [club, `${String(year - 1)}-08-01`, `${String(year + 1)}-07-31`]);
        const section = await ins("INSERT INTO `Sections` (`ClubID`, `SportID`, `Sport`) VALUES (?, (SELECT `SportID` FROM `Sports` WHERE `Code` = 'nogomet'), 'Nogomet')", [club]);
        group = await ins("INSERT INTO `ClubGroups` (`ClubID`, `SeasonID`, `SectionID`, `Name`) VALUES (?, ?, ?, 'U11')", [club, season, section]);
        await conn.query('INSERT INTO `GroupCoaches` (`ClubRoleID`, `GroupID`) VALUES (?, ?)', [coachRole, group]);
        const person = (name: string, userID: number | null) => ins('INSERT INTO `Persons` (`Name`, `Surname`, `UserID`, `BirthDate`) VALUES (?, ?, ?, ?)',
            [name, 'Glasić', userID, userID ? '1990-01-01' : `${String(year - 10)}-05-05`]);
        const ema = await person('Ema', null); const filip = await person('Filip', null); const ana = await person('Ana', u.ana);
        for (const [k, p, no] of [['ema', ema, 1], ['filip', filip, 2], ['ana', ana, 3]] as const) {
            m[k] = await ins('INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `Surname`, `PersonID`, `BirthDate`) VALUES (?, ?, ?, ?, ?, ?)',
                [club, no, k, 'Glasić', p, k === 'ana' ? '1990-01-01' : `${String(year - 10)}-05-05`]);
            await conn.query('INSERT INTO `MemberGroups` (`MemberID`, `GroupID`, `FromDate`) VALUES (?, ?, CURDATE())', [m[k], group]);
        }
        await conn.query("INSERT INTO `Guardians` (`ChildPersonID`, `AdultUserID`, `Relation`, `Level`) VALUES (?, ?, 'mother', 'full'), (?, ?, 'mother', 'full'), (?, ?, 'grandmother', 'helper')",
            [ema, u.mama, filip, u.mama, ema, u.baka]);
    }, 240000);

    afterAll(async () => {
        if (club) {
            const polls = (await rows('SELECT PollID FROM Polls WHERE ClubID = ?', [club])).map((r) => Number(r['PollID']));
            for (const t of ['PollAnswers', 'PollRecipients', 'PollOptions', 'PollTargets']) {
                if (polls.length) await conn.query(`DELETE FROM \`${t}\` WHERE PollID IN (?)`, [polls]);
            }
            // the register: the newest first (a correction points at its original)
            for (const d of await rows('SELECT DecisionID FROM Decisions WHERE ClubID = ? ORDER BY DecisionID DESC', [club])) {
                await conn.query('DELETE FROM DecisionFiles WHERE DecisionID = ?', [d['DecisionID']]);
                await conn.query('DELETE FROM Decisions WHERE DecisionID = ?', [d['DecisionID']]);
            }
            if (polls.length) await conn.query('DELETE FROM Notifications WHERE Type = ? AND RefID IN (?)', ['poll', polls]);
            if (polls.length) await conn.query('DELETE FROM Polls WHERE PollID IN (?)', [polls]);
            await conn.query('DELETE g FROM Guardians g JOIN Persons p ON p.PersonID = g.ChildPersonID JOIN ClubMembers cm ON cm.PersonID = p.PersonID WHERE cm.ClubID = ?', [club]);
            const persons = (await rows('SELECT PersonID FROM ClubMembers WHERE ClubID = ? AND PersonID IS NOT NULL', [club])).map((r) => Number(r['PersonID']));
            await conn.query('DELETE FROM `Clubs` WHERE `ClubID` = ?', [club]);
            if (persons.length) await conn.query('DELETE FROM Persons WHERE PersonID IN (?)', [persons]);
        }
        const ids = Object.values(u);
        if (ids.length) await conn.query('DELETE FROM `Users` WHERE `UserID` IN (?)', [ids]);
        await conn.end();
        await mysqlServer?.stop();
    }, 60000);

    // ---------------------------------------------------------------------------------------------------------------
    it('PollAudienceFill = pollAudience on 60 random audiences of the demo club (rolled back)', async () => {
        const demo = Number(await one("SELECT ClubID FROM Clubs WHERE ShortName = 'NK Primjer' LIMIT 1"));
        if (!demo) throw new Error('no demo club: bash bin/seedDemo.sh');
        await conn.query('START TRANSACTION');
        try {
            const w: AudienceWorld = {
                clubID: demo,
                members: (await rows('SELECT MemberID, PersonID, Name, Surname, IF(LeftDate IS NOT NULL AND LeftDate <= CURDATE(), 1, 0) AS L FROM ClubMembers WHERE ClubID = ?', [demo]))
                    .map((r) => ({ MemberID: Number(r['MemberID']), PersonID: r['PersonID'] === null ? null : Number(r['PersonID']), Name: String(r['Name']), Surname: String(r['Surname']), Left: Number(r['L']) === 1 })),
                groups: (await rows('SELECT g.GroupID, g.SectionID, IF(g.Active = 1 AND s.IsCurrent = 1, 1, 0) AS C FROM ClubGroups g JOIN Seasons s ON s.SeasonID = g.SeasonID WHERE g.ClubID = ?', [demo]))
                    .map((r) => ({ GroupID: Number(r['GroupID']), SectionID: Number(r['SectionID']), Current: Number(r['C']) === 1 })),
                stays: (await rows('SELECT mg.MemberID, mg.GroupID FROM MemberGroups mg JOIN ClubMembers m ON m.MemberID = mg.MemberID WHERE m.ClubID = ? AND mg.ToDate IS NULL', [demo]))
                    .map((r) => ({ MemberID: Number(r['MemberID']), GroupID: Number(r['GroupID']) })),
                guardians: (await rows('SELECT ChildPersonID, AdultUserID, Level, Relation FROM Guardians WHERE EndedAt IS NULL'))
                    .map((r) => ({ ChildPersonID: Number(r['ChildPersonID']), AdultUserID: Number(r['AdultUserID']), Level: String(r['Level']) as 'full' | 'helper', Relation: String(r['Relation']) })),
                personAccounts: (await rows('SELECT PersonID, UserID FROM Persons WHERE UserID IS NOT NULL')).map((r) => ({ PersonID: Number(r['PersonID']), UserID: Number(r['UserID']) })),
                contacts: (await rows('SELECT c.ContactID, c.MemberID, c.Relation, c.Email, c.UserID FROM MemberContacts c JOIN ClubMembers m ON m.MemberID = c.MemberID WHERE m.ClubID = ?', [demo]))
                    .map((r) => ({ ContactID: Number(r['ContactID']), MemberID: Number(r['MemberID']), Relation: String(r['Relation']), Email: String(r['Email']), UserID: r['UserID'] === null ? null : Number(r['UserID']) })),
                roles: (await rows('SELECT ClubRoleID, UserID, Role FROM ClubRoles WHERE ClubID = ? AND Active = 1', [demo])).map((r) => ({ ClubRoleID: Number(r['ClubRoleID']), UserID: Number(r['UserID']), Role: String(r['Role']) })),
                groupCoaches: (await rows('SELECT gc.GroupID, gc.ClubRoleID FROM GroupCoaches gc JOIN ClubGroups g ON g.GroupID = gc.GroupID WHERE g.ClubID = ?', [demo])).map((r) => ({ GroupID: Number(r['GroupID']), ClubRoleID: Number(r['ClubRoleID']) })),
                users: (await rows("SELECT UserID, IFNULL(Email, '') AS Email, IF(DeletedAt IS NULL AND Activity = 1, 1, 0) AS U FROM Users")).map((r) => ({ UserID: Number(r['UserID']), Email: String(r['Email']), Usable: Number(r['U']) === 1 })),
                accountEmails: new Set((await rows("SELECT LOWER(TRIM(Email)) AS E FROM Users WHERE IFNULL(Email, '') <> ''")).map((r) => String(r['E']))),
                prefs: (await rows('SELECT UserID, PushOn, EmailOn FROM ClubAnnouncementPrefs WHERE ClubID = ?', [demo])).map((r) => ({ UserID: Number(r['UserID']), PushOn: Number(r['PushOn']) === 1, EmailOn: Number(r['EmailOn']) === 1 })),
            };
            const groups = w.groups.filter((g) => g.Current).map((g) => g.GroupID);
            const sections = [...new Set(w.groups.map((g) => g.SectionID))];
            const authors = [...new Set(w.roles.map((r) => r.UserID)), 0];
            let nonEmpty = 0;
            for (let i = 0; i < 60; i += 1) {
                const scope: Scope = (['club', 'sections', 'groups'] as const)[Math.floor(rand() * 3)];
                const a: Audience = {
                    scope, sectionIDs: scope === 'sections' ? sections.filter(() => chance(0.7)) : [], groupIDs: scope === 'groups' ? groups.filter(() => chance(0.5)) : [],
                    toParents: chance(0.75), toPlayers: chance(0.4), toCoaches: chance(0.3), toBoard: chance(0.3),
                };
                if (scope === 'groups' && a.groupIDs.length === 0) a.groupIDs = [groups[0]];
                if (scope === 'sections' && a.sectionIDs.length === 0) a.sectionIDs = [sections[0]];
                const author = authors[Math.floor(rand() * authors.length)];
                await conn.query('CALL PollAudienceFill(?,?,?,?,?,?,?,?,?)', [demo, author, a.scope, JSON.stringify(a.sectionIDs), JSON.stringify(a.groupIDs),
                    a.toParents ? 1 : 0, a.toPlayers ? 1 : 0, a.toCoaches ? 1 : 0, a.toBoard ? 1 : 0]);
                const got = (await rows('SELECT UserID, Kinds, Via, Push FROM tmpPollAudience ORDER BY UserID')).map((r) => ({
                    UserID: Number(r['UserID']), Kinds: String(r['Kinds']).split(',').filter(Boolean),
                    Via: viaOf(r['Via']).map((v) => `${String(v.MemberID)}:${v.Relation}`).sort(), Push: Number(r['Push']) === 1,
                }));
                const want = pollAudience(w, author, a).map((r) => ({ ...r, Via: r.Via.map((v) => `${String(v.MemberID)}:${v.Relation}`).sort() }));
                expect({ i, a, author, got }).toEqual({ i, a, author, got: want });
                // never a helper-only account (the grandmother), never twice the same account
                expect(new Set(got.map((g) => g.UserID)).size).toBe(got.length);
                if (want.length) nonEmpty += 1;
            }
            expect(nonEmpty).toBeGreaterThan(30);
        } finally {
            await conn.query('ROLLBACK');
        }
    });

    // ---------------------------------------------------------------------------------------------------------------
    it('ONE ANSWER PER ACCOUNT: the mother of two is one recipient; the grandmother none; five parallel answers -> one counted', async () => {
        const pre = await call('CALL `ClubPollCreate`(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', [u.sec, club, '', '[]', 0, 0, 'answered', null, 'club', '[]', '[]', 1, 1, 0, 0, 0]);
        expect(pre['preview'][0]).toMatchObject({ People: 2, Parents: 1, Players: 1, HelpersLeftOut: 1 });
        const p = await ask(u.sec);
        expect(p.exit).toBe(0);
        const poll = Number(p['poll'][0]['PollID']);
        const rec = await rows('SELECT UserID, Kinds, Via FROM PollRecipients WHERE PollID = ? ORDER BY UserID', [poll]);
        expect(rec.map((r) => Number(r['UserID']))).toEqual([u.mama, u.ana].sort((a, b) => a - b));
        const mama = rec.find((r) => Number(r['UserID']) === u.mama);
        expect(viaOf(mama?.['Via']).map((v) => v.Name).sort()).toEqual(['ema Glasić', 'filip Glasić']);
        // the alert carries the notice first
        expect(String(await one("SELECT Message FROM Notifications WHERE Type = 'poll' AND RefID = ? AND UserID = ?", [poll, u.mama]))).toMatch(/^Anketa: savjetodavno, nije odluka kluba · /);
        // the grandmother (a helper), the outsider: not asked
        expect((await answer(u.baka, poll, [1])).exit).toBe(117966);
        expect((await answer(u.out, poll, [1])).exit).toBe(117966);
        const opts = (await get(u.sec, poll))['options'].map((o) => Number(o['OptionID']));
        // five connections answer as the mother AT ONCE
        const extra = await Promise.all([0, 1, 2, 3].map(() => connect()));
        try {
            const res = await Promise.all([conn, ...extra].map((c, i) => answer(u.mama, poll, [opts[i % 3]], c)));
            expect(res.map((r) => r.exit).sort()).toEqual([0, 117969, 117969, 117969, 117969]);
        } finally {
            await Promise.all(extra.map((c) => c.end()));
        }
        expect(Number(await one('SELECT SUM(Votes) FROM PollOptions WHERE PollID = ?', [poll]))).toBe(1);
        expect(Number(await one('SELECT COUNT(*) FROM PollAnswers WHERE PollID = ?', [poll]))).toBe(1);
        expect(Number(await one('SELECT COUNT(AnsweredAt) FROM PollRecipients WHERE PollID = ?', [poll]))).toBe(1);
        // and later again: still one
        expect((await answer(u.mama, poll, [opts[1]])).exit).toBe(117969);
        // a single-answer poll takes one option; a multiple one several
        expect((await answer(u.ana, poll, [opts[0], opts[1]])).exit).toBe(117970);
        const multi = Number((await ask(u.sec, { multiple: true }))['poll'][0]['PollID']);
        const mo = (await get(u.sec, multi))['options'].map((o) => Number(o['OptionID']));
        expect((await answer(u.ana, multi, [mo[0], mo[2]])).exit).toBe(0);
        expect((await answer(u.ana, multi, [opts[0]])).exit).toBe(117969);
    });

    // ---------------------------------------------------------------------------------------------------------------
    it('ANONYMITY IN THE TABLES: an anonymous poll writes no PollAnswers row; nothing links an account to an option; the manager gets no names', async () => {
        const poll = Number((await ask(u.sec, { anonymous: true }))['poll'][0]['PollID']);
        const opts = (await get(u.sec, poll))['options'].map((o) => Number(o['OptionID']));
        expect((await answer(u.mama, poll, [opts[2]])).exit).toBe(0);
        expect((await answer(u.ana, poll, [opts[0]])).exit).toBe(0);
        expect(Number(await one('SELECT COUNT(*) FROM PollAnswers WHERE PollID = ?', [poll]))).toBe(0);
        // every column of every Glas table, searched for a link: only "has answered" and the tally exist
        const cols = (await rows("SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('PollRecipients', 'PollOptions', 'Polls')"))
            .map((r) => `${String(r['TABLE_NAME'])}.${String(r['COLUMN_NAME'])}`);
        expect(cols).not.toContain('PollRecipients.OptionID');
        expect(cols).not.toContain('PollOptions.UserID');
        const rec = await rows('SELECT * FROM PollRecipients WHERE PollID = ? AND UserID = ?', [poll, u.mama]);
        expect(JSON.stringify(rec)).not.toContain(`"OptionID"`);
        expect((await rows('SELECT Label, Votes FROM PollOptions WHERE PollID = ? ORDER BY Sort', [poll])).map((r) => Number(r['Votes']))).toEqual([1, 0, 1]);
        const mgr = await get(u.sec, poll);
        expect(mgr['people']).toBeUndefined();
        expect(mgr['my'][0]['IsManager']).toBe(1);
        const mine = await get(u.mama, poll);
        expect(mine['my'][0]['MyOptionIDs']).toBe('');                 // not even her own: it is not stored
        expect(mine['my'][0]['AnsweredAt']).toBeTruthy();
        // a NAMED poll: who chose what, for the manager only
        const named = Number((await ask(u.sec, { anonymous: false }))['poll'][0]['PollID']);
        const no = (await get(u.sec, named))['options'].map((o) => Number(o['OptionID']));
        expect((await answer(u.mama, named, [no[1]])).exit).toBe(0);
        const people = (await get(u.sec, named))['people'];
        expect(people.find((r) => String(r['OptionIDs']) === String(no[1]))?.['Name']).toBe('mama Glasić');
        expect((await get(u.mama, named))['people']).toBeUndefined();
        expect((await get(u.mama, named))['my'][0]['MyOptionIDs']).toBe(String(no[1]));
        // her own export: the named choice yes, the anonymous one no
        const exp = await call('CALL `UserDataExportGet`(?, 0)', [u.mama]);
        const sets = exp['pollsAskedOfYou'];
        expect(sets.find((r) => Number(r['PollID']) === named)?.['YourChoice']).toBe('Srijeda');
        expect(sets.find((r) => Number(r['PollID']) === poll)?.['YourChoice']).toBeNull();
        expect((await call('CALL `UserDataExportGet`(?, 1)', [u.mama]))['pollsAskedOfYou'].every((r) => r['YourChoice'] === null)).toBe(true);
    });

    // ---------------------------------------------------------------------------------------------------------------
    it('RESULTS AFTER CLOSING: hidden from a recipient who answered until it closes; the coach of U11 asks U11 only; the treasurer nobody', async () => {
        const poll = Number((await ask(u.sec, { when: 'closed' }))['poll'][0]['PollID']);
        const opts = (await get(u.sec, poll))['options'].map((o) => Number(o['OptionID']));
        expect((await answer(u.mama, poll, [opts[0]])).exit).toBe(0);
        const before = await get(u.mama, poll);
        expect(before['my'][0]['ResultsVisible']).toBe(0);
        expect(before['options'].every((o) => o['Votes'] === null)).toBe(true);
        expect((await get(u.sec, poll))['options'][0]['Votes']).toBe(1);    // the manager all along
        expect((await call('CALL `PollClose`(?, ?)', [u.mama, poll])).exit).toBe(117967);
        expect((await call('CALL `PollClose`(?, ?)', [u.sec, poll])).exit).toBe(0);
        expect((await call('CALL `PollClose`(?, ?)', [u.sec, poll]))['poll'][0]['Already']).toBe(1);
        const after = await get(u.mama, poll);
        expect(after['my'][0]['ResultsVisible']).toBe(1);
        expect(after['options'][0]['Votes']).toBe(1);
        expect((await answer(u.ana, poll, [opts[0]])).exit).toBe(117968);
        // who asks whom
        expect((await ask(u.coach, { scope: 'club' })).exit).toBe(117962);
        expect((await ask(u.coach, { scope: 'groups', groups: [group] })).exit).toBe(0);
        expect((await ask(u.treas)).exit).toBe(117961);
        expect((await ask(u.out)).exit).toBe(117001);
    });

    // ---------------------------------------------------------------------------------------------------------------
    it('THE COUNTER UNDER PARALLEL INSERTS: five connections enter 15 decisions at once -> 1..15 of the year, no gap, no twin; a refusal and a rollback take no number', async () => {
        const extra = await Promise.all([0, 1, 2, 3].map(() => connect()));
        try {
            const res = await Promise.all([conn, ...extra].map(async (c, i) => {
                const out: number[] = [];
                for (let k = 0; k < 3; k += 1) {
                    const r = await enter(i % 2 === 0 ? u.sec : u.pres, { title: `Paralelna ${String(i)}-${String(k)}` }, c);
                    expect(r.exit).toBe(0);
                    out.push(Number(r['decision'][0]['Number']));
                }
                return out;
            }));
            const nos = res.flat();
            expect(nos.length).toBe(15);
            expect(gapless(nos)).toBe(true);
        } finally {
            await Promise.all(extra.map((c) => c.end()));
        }
        // refused: the future, a coach, the treasurer -- no number burnt
        expect((await enter(u.sec, { day: '2099-01-01' })).exit).toBe(117983);
        expect((await enter(u.coach)).exit).toBe(117976);
        expect((await enter(u.treas)).exit).toBe(117976);
        // a number taken inside a transaction that rolls back comes back
        await conn.query('START TRANSACTION');
        await conn.query('CALL DecisionNumberNext(?, ?, @n)', [club, year]);
        expect(Number(await one('SELECT @n'))).toBe(16);
        await conn.query('ROLLBACK');
        const next = await enter(u.sec, { title: 'Šesnaesta' });
        expect(next['decision'][0]).toMatchObject({ Number: 16, Year: year, Label: `16/${String(year)}` });
        // the year is the decision's day's: one of last year starts that year at 1
        const old = await enter(u.sec, { day: `${String(year - 1)}-12-30`, title: 'Prošlogodišnja' });
        expect(old['decision'][0]).toMatchObject({ Number: 1, Year: year - 1 });
        const numbers = (await rows('SELECT Number FROM Decisions WHERE ClubID = ? AND Year = ?', [club, year])).map((r) => Number(r['Number']));
        expect(gapless(numbers)).toBe(true);
    });

    // ---------------------------------------------------------------------------------------------------------------
    it('A DECISION CANNOT BE UPDATED: a correction is a new decision naming the old one, which is never touched; one replacement each, also in parallel', async () => {
        const first = Number((await enter(u.sec, { title: 'Visina članarine' }))['decision'][0]['DecisionID']);
        const before = JSON.stringify(await rows('SELECT * FROM Decisions WHERE DecisionID = ?', [first]));
        const extra = await connect();
        let corr = 0;
        try {
            const [a, b] = await Promise.all([
                enter(u.sec, { title: 'Ispravak A', replaces: first, kind: 'correction' }),
                enter(u.pres, { title: 'Ispravak B', replaces: first, kind: 'correction' }, extra),
            ]);
            expect([a.exit, b.exit].sort()).toEqual([0, 117981]);
            corr = Number((a.exit === 0 ? a : b)['decision'][0]['DecisionID']);
        } finally {
            await extra.end();
        }
        expect(JSON.stringify(await rows('SELECT * FROM Decisions WHERE DecisionID = ?', [first]))).toBe(before);
        const old = await call('CALL `DecisionGet`(?, ?)', [u.mama, first]);
        expect(old['replacedBy'][0]).toMatchObject({ DecisionID: corr, ReplaceKind: 'correction' });
        const neu = await call('CALL `DecisionGet`(?, ?)', [u.mama, corr]);
        expect(neu['replaces'][0]).toMatchObject({ DecisionID: first, Visible: 1, Title: 'Visina članarine' });
        // the next correction names the newest
        expect((await enter(u.sec, { replaces: first, kind: 'repeal' })).exit).toBe(117981);
        expect((await enter(u.sec, { replaces: corr, kind: 'repeal', title: 'Stavljanje izvan snage' })).exit).toBe(0);
        expect((await enter(u.sec, { replaces: corr })).exit).toBe(117988);
        expect((await enter(u.sec, { kind: 'repeal' })).exit).toBe(117988);
        // the counter row only goes up; nothing else in the schema changes a decision
        expect(Number(await one('SELECT LastNumber FROM DecisionCounters WHERE ClubID = ? AND Year = ?', [club, year])))
            .toBe(Number(await one('SELECT MAX(Number) FROM Decisions WHERE ClubID = ? AND Year = ?', [club, year])));
    });

    // ---------------------------------------------------------------------------------------------------------------
    it('VISIBILITY: the board every decision; the coach, the mother and Ana the published ones; the grandmother and the outsider nothing (the twin agrees)', async () => {
        const board = Number((await enter(u.sec, { title: 'Samo za upravu', vis: 'board' }))['decision'][0]['DecisionID']);
        const pub = Number((await enter(u.pres, { title: 'Za sve članove', vis: 'members' }))['decision'][0]['DecisionID']);
        const list = async (by: number) => {
            const r = await call('CALL `ClubDecisionsList`(?, ?, 0, ?, 0)', [by, club, '']);
            return { exit: r.exit, ids: new Set((r['decisions'] ?? []).map((d) => Number(d['DecisionID']))) };
        };
        const facts = async (by: number) => ({
            roles: new Set((await rows('SELECT Role FROM ClubRoles WHERE ClubID = ? AND UserID = ? AND Active = 1', [club, by])).map((r) => String(r['Role']))),
            ownMember: Number(await one('SELECT COUNT(*) FROM ClubMembers cm JOIN Persons p ON p.PersonID = cm.PersonID WHERE cm.ClubID = ? AND p.UserID = ?', [club, by])) > 0,
            fullGuardian: Number(await one("SELECT COUNT(*) FROM ClubMembers cm JOIN Guardians g ON g.ChildPersonID = cm.PersonID AND g.Level = 'full' AND g.EndedAt IS NULL WHERE cm.ClubID = ? AND g.AdultUserID = ?", [club, by])) > 0,
            clubStatus: 'active',
        });
        for (const [who, sees] of [['pres', 'all'], ['sec', 'all'], ['treas', 'all'], ['coach', 'pub'], ['mama', 'pub'], ['ana', 'pub'], ['baka', 'none'], ['out', 'none']] as const) {
            const l = await list(u[who]);
            const twin = decisionReader(await facts(u[who]));
            if (sees === 'none') {
                expect({ who, exit: l.exit }).toEqual({ who, exit: 117001 });
                expect(twin.code).toBe(117001);
                expect((await call('CALL `DecisionGet`(?, ?)', [u[who], pub])).exit).toBe(117977);
                continue;
            }
            expect({ who, exit: l.exit, twin: twin.code, board: twin.board }).toEqual({ who, exit: 0, twin: 0, board: sees === 'all' });
            expect({ who, pub: l.ids.has(pub), board: l.ids.has(board) }).toEqual({ who, pub: true, board: sees === 'all' });
            expect({ who, get: (await call('CALL `DecisionGet`(?, ?)', [u[who], board])).exit }).toEqual({ who, get: sees === 'all' ? 0 : 117977 });
        }
        // DecisionsMine: the mother's published ones, never the board's
        const mine = await call('CALL `DecisionsMine`(?)', [u.mama]);
        const mineIDs = new Set(mine['decisions'].map((d) => Number(d['DecisionID'])));
        expect(mineIDs.has(pub)).toBe(true);
        expect(mineIDs.has(board)).toBe(false);
        expect((await call('CALL `DecisionsMine`(?)', [u.baka]))['decisions']).toBeUndefined();
        // the export: the board only (the coach 117978)
        expect((await call('CALL `ClubDecisionsList`(?, ?, 0, ?, 1)', [u.coach, club, ''])).exit).toBe(117978);
        expect((await call('CALL `ClubDecisionsList`(?, ?, 0, ?, 1)', [u.treas, club, ''])).exit).toBe(0);
        // a setup club shows its members nothing
        await conn.query("UPDATE Clubs SET Status = 'setup' WHERE ClubID = ?", [club]);
        expect((await list(u.mama)).exit).toBe(117001);
        expect((await list(u.sec)).exit).toBe(0);
        await conn.query("UPDATE Clubs SET Status = 'active' WHERE ClubID = ?", [club]);
    });
});
