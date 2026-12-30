import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';

import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';
import { CATEGORIES, DEFAULT_DECISION_TYPES, FEE_RULES, type FeeRule, ageOn, rollEntry } from './voteRules';

const API_ROOT = join(__dirname, '../../../..');

/**
 * VOTES 1 ON THE REAL DATABASE (task 80; PLAN §4.25): a throw-away ACTIVE club with its board (a president, a treasurer, a secretary),
 * a coach, a mother (full guardian of three: Ana 9, Teo 15, Lea 21 -- of full age now), a grandmother (a helper), Dino 16 with an own
 * account, an adult member with an own account and no date of birth, and the club's others without a person.
 *
 *   npx jest votes.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo; VOTES_DB_SEED=n repeats a random run
 *
 *  1. THE STATUTE: the president types (118222 to the others), the typist never confirms (118223), another board member sends it back
 *     with a note or confirms it; a new version replaces the old, whose rules stay as they were
 *  2. THE ROLL'S TWIN: VoteRollFill (through the call's preview) = rollEntry on random members and random statutes, every reason
 *  3. THE FREEZE: the call numbers the vote of the year with no gap (five connections at once), copies the rules, freezes the roll; a
 *     later payment, a new member and a consent change nothing on it (the next preview sees them); the alerts
 *  4. CORRECTIONS AND OBJECTIONS: with a reason in the log, only while open, a helper never, one open at a time, accepted = corrected
 *  5. A MEMBER'S SIDE: "Imaš pravo glasa" or why not, for me and my minors; the parent's written consent for 14-17 only
 *  6. A BODY'S VOTE: the board's members only, a consultation without the statute's clause; cancelling tells the same people
 */
type Row = Record<string, unknown>;
type Sets = Record<string, Row[]> & { exit: number };

let seed = Number(process.env['VOTES_DB_SEED'] ?? Math.floor(Math.random() * 1e9));
const rand = (): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)];

describeWithMysql(`votes 1: the statute's rules, the roll, the freeze (the real database; VOTES_DB_SEED=${String(seed)})`, () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    let clubID = 0;
    let today = '';
    let stamp = '';
    let memberNo = 100;
    const u: Record<string, number> = {};
    const m: Record<string, number> = {};

    const rows = async (sql: string, p: unknown[] = []): Promise<Row[]> => (await conn.query<RowDataPacket[]>(sql, p))[0] as Row[];
    const one = async (sql: string, p: unknown[] = []): Promise<unknown> => Object.values((await rows(sql, p))[0] ?? {})[0];
    const ins = async (sql: string, p: unknown[]): Promise<number> => ((await conn.query(sql, p))[0] as { insertId: number }).insertId;
    const parse = (res: unknown): Sets => {
        const out = { exit: -1 } as Sets;
        for (const rs of (Array.isArray(res) ? res : []) as unknown[]) {
            if (!Array.isArray(rs) || rs.length === 0) continue;
            const first = rs[0] as Row;
            if ('exit_code' in first) { out.exit = Number(first['exit_code']); continue; }
            const tag = first['_set'];
            if (typeof tag === 'string' && tag) out[tag] = rs as Row[];
        }
        if (out.exit === -1) out.exit = 0;
        return out;
    };
    const callOn = async (c: Connection, name: string, params: unknown[]): Promise<Sets> => {
        const out = parse((await c.query<RowDataPacket[][]>(`CALL \`${name}\`(${params.map(() => '?').join(', ')})`, params))[0]);
        if (out.exit === 118221 || out.exit === 117010) {
            const log = await c.query<RowDataPacket[]>('SELECT `Log` FROM `Log4Procedures` ORDER BY 1 DESC LIMIT 2');
            throw new Error(`${String(out.exit)} from ${name}: ${JSON.stringify(log[0])}`);
        }
        return out;
    };
    const call = (name: string, params: unknown[]): Promise<Sets> => callOn(conn, name, params);
    const yearsAgo = (n: number, days = 0): string => {
        const d = new Date(`${today}T12:00:00Z`);
        d.setUTCFullYear(d.getUTCFullYear() - n);
        d.setUTCDate(d.getUTCDate() - days);
        return d.toISOString().slice(0, 10);
    };
    const user = async (key: string, name: string, birth: string | null = '1980-01-01'): Promise<number> => {
        u[key] = await ins("INSERT INTO `Users` (`Email`, `Name`, `Surname`, `LangID`, `Activity`) VALUES (?, ?, 'Glas', ?, 1)", [`votes-${key}-${stamp}@example.com`, name, key === 'english' ? 1 : 5]);
        await ins('INSERT INTO `Persons` (`UserID`, `Name`, `Surname`, `BirthDate`) VALUES (?, ?, ?, ?)', [u[key], name, 'Glas', birth]);
        return u[key];
    };
    const personOf = (userID: number): Promise<unknown> => one('SELECT `PersonID` FROM `Persons` WHERE `UserID` = ?', [userID]);
    const member = async (o: { name: string; birth: string | null; category?: string; person?: unknown; joined?: string | null; left?: string | null }): Promise<number> =>
        ins('INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `Surname`, `BirthDate`, `JoinedDate`, `LeftDate`, `Category`, `PersonID`) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [clubID, ++memberNo, o.name, 'Glas', o.birth, o.joined === undefined ? '2020-09-01' : o.joined, o.left ?? null, o.category ?? 'active', o.person ?? null]);
    const child = async (name: string, birth: string, guardians: [number, 'full' | 'helper'][]): Promise<number> => {
        const person = await ins('INSERT INTO `Persons` (`UserID`, `Name`, `Surname`, `BirthDate`) VALUES (NULL, ?, ?, ?)', [name, 'Glas', birth]);
        for (const [g, level] of guardians) {
            await conn.query("INSERT INTO `Guardians` (`ChildPersonID`, `AdultUserID`, `Relation`, `Level`) VALUES (?, ?, ?, ?)", [person, g, level === 'full' ? 'mother' : 'grandmother', level]);
        }
        return member({ name, birth, person });
    };
    const consent = (memberID: number, given: 0 | 1): Promise<unknown> =>
        conn.query("INSERT INTO `MemberConsents` (`MemberID`, `ClubID`, `Purpose`, `Given`, `TextVersion`, `SignedByUserID`, `SignedByName`, `SignedAs`) VALUES (?, ?, 'minor_vote', ?, '2026-12-27', ?, 'Majka Glas', 'guardian')",
            [memberID, clubID, given, u.mama]);
    let period = 0;
    const charge = (memberID: number, o: { type: 'membership' | 'training'; due: string; status: 'open' | 'partly' | 'paid' }): Promise<number> =>
        ins("INSERT INTO `Charges` (`ClubID`, `MemberID`, `Kind`, `PlanNo`, `PlanName`, `IncomeType`, `Period`, `AmountCents`, `PaidCents`, `DueDate`, `EntryDate`, `Status`) VALUES (?, ?, 'fee', 1, 'Članarina', ?, ?, 1000, ?, ?, ?, ?)",
            [clubID, memberID, o.type, String(202000 + (++period % 100) + Math.floor(period / 100) * 100), o.status === 'paid' ? 1000 : (o.status === 'partly' ? 500 : 0), o.due, o.due, o.status]);

    interface Draft {
        cats?: string[]; fee?: FeeRule; minors?: 0 | 1; parent?: 0 | 1; secret?: 0 | 1; evote?: 0 | 1;
        bodies?: { Body: string; Article: string; Quorum: string; QuorumArticle: string; EVote: number; EVoteArticle: string }[];
        types?: { TypeCode: string; Body: string; Majority: string; Secret: number; Article: string }[];
    }
    const draftArgs = (by: number, d: Draft): unknown[] => [by, clubID, '2024-03-28', 'Statut udruge Glas, 28. 3. 2024.', (d.cats ?? ['active', 'executive']).join(','), '12',
        d.fee ?? 'none', (d.fee ?? 'none') === 'none' ? '' : '13', d.minors ?? 0, d.minors ? '14' : '', d.parent ?? 0, d.parent ? '15' : '', 0, 0, '', d.secret ?? 1, (d.secret ?? 1) ? '21' : '',
        JSON.stringify(d.bodies ?? [{ Body: 'assembly', Article: '18', Quorum: 'half', QuorumArticle: '19', EVote: d.evote ?? 1, EVoteArticle: (d.evote ?? 1) ? '20' : '' }]),
        JSON.stringify(d.types ?? DEFAULT_DECISION_TYPES.map(({ source: _s, ...t }) => ({ ...t, Secret: (d.secret ?? 1) ? t.Secret : 0 })))];
    /** The president types, the treasurer confirms: the club's rules now. */
    const statute = async (d: Draft): Promise<number> => {
        const saved = await call('ClubStatuteDraftSave', draftArgs(u.pres, d));
        expect(saved.exit).toBe(0);
        const id = Number(saved['statute']?.[0]?.['StatuteID']);
        expect((await call('ClubStatuteConfirm', [u.treas, id])).exit).toBe(0);
        return id;
    };
    const startsAt = async (days: number): Promise<string> => String(await one(`SELECT DATE_FORMAT(UTC_TIMESTAMP() + INTERVAL ${String(days)} DAY, '%Y-%m-%d %H:%i:%s')`));
    const preview = (type = 'annual_report', by = u.pres): Promise<Sets> => call('ClubVoteCreate', [by, clubID, '', type, null, null, null, 0]);
    /** task 81: a call carries its end and its proposals */
    const PROPOSALS = JSON.stringify([{ Title: 'Godišnje izvješće', Text: '', Kind: 'yes_no', Seats: 1, Options: [] }]);
    const callVote = async (title: string, type = 'annual_report', by = u.pres, c: Connection = conn): Promise<Sets> =>
        callOn(c, 'ClubVoteCreate', [by, clubID, title, type, await startsAt(7), await startsAt(8), PROPOSALS, 1]);
    const alerted = (got: Sets, type?: string): number[] =>
        [...new Set((got['alerts'] ?? []).filter((r) => !type || r['Type'] === type).map((r) => Number(r['UserID'])))].sort((a, b) => a - b);

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({ ...server().connectOptions, dateStrings: true, multipleStatements: false, charset: 'utf8mb4' });
        today = String(await one("SELECT DATE_FORMAT(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'), '%Y-%m-%d')"));
        stamp = String(Date.now());
        clubID = await ins('INSERT INTO `Clubs` (`Oib`, `LegalName`, `ShortName`, `Slug`, `Status`) VALUES (?, ?, ?, ?, ?)',
            [stamp.slice(-11).padStart(11, '7'), `Udruga Glas ${stamp}`, 'Udruga Glas', `glas-spec-${stamp}`, 'active']);
        for (const [k, n] of [['pres', 'Predsjednica'], ['treas', 'Blagajnik'], ['sec', 'Tajnica'], ['coach', 'Trener'], ['mama', 'Majka'], ['baka', 'Baka'],
            ['stranger', 'Stranac'], ['english', 'Adult']] as const) await user(k, n);
        await user('dino', 'Dino', yearsAgo(16, 10));
        await conn.query("INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`) VALUES (?, ?, 'president', CURDATE()), (?, ?, 'treasurer', CURDATE()), (?, ?, 'secretary', CURDATE()), (?, ?, 'coach', CURDATE())",
            [clubID, u.pres, clubID, u.treas, clubID, u.sec, clubID, u.coach]);
        m.pres = await member({ name: 'Predsjednica', birth: '1975-05-05', category: 'executive', person: await personOf(u.pres) });
        m.treas = await member({ name: 'Blagajnik', birth: '1980-02-02', category: 'executive', person: await personOf(u.treas) });
        m.mama = await member({ name: 'Majka', birth: '1985-03-03', category: 'supporting', person: await personOf(u.mama) });
        m.adult = await member({ name: 'Adult', birth: null, person: await personOf(u.english) });                // an own account, no date
        m.ana = await child('Ana', yearsAgo(9), [[u.mama, 'full'], [u.baka, 'helper']]);
        m.teo = await child('Teo', yearsAgo(15, 3), [[u.mama, 'full'], [u.baka, 'helper']]);
        m.lea = await child('Lea', yearsAgo(21), [[u.mama, 'full']]);
        m.dino = await member({ name: 'Dino', birth: yearsAgo(16, 10), person: await personOf(u.dino) });
        await conn.query("INSERT INTO `Guardians` (`ChildPersonID`, `AdultUserID`, `Relation`, `Level`) VALUES (?, ?, 'mother', 'full')", [await personOf(u.dino), u.mama]);
        m.honorary = await member({ name: 'Počasni', birth: '1950-01-01', category: 'honorary' });
        m.nodate = await member({ name: 'Bezdatuma', birth: null });
        m.gone = await member({ name: 'Otišao', birth: '1990-01-01', left: '2025-06-30' });
    }, 600_000);

    afterAll(async () => {
        await conn?.end();
        await mysqlServer?.stop();
    }, 60_000);

    it('0. THE DEMO (demoVotes.sql): NK Primjer\'s rules confirmed by another board member, vote 1 called with its roll, one objection open', async () => {
        const nk = Number(await one("SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer'"));
        const st = (await rows('SELECT s.`Status`, tu.`Email` AS `Typed`, cu.`Email` AS `Confirmed` FROM `ClubStatutes` s LEFT JOIN `Users` tu ON tu.`UserID` = s.`TypedByUserID` LEFT JOIN `Users` cu ON cu.`UserID` = s.`ConfirmedByUserID` WHERE s.`ClubID` = ?', [nk]));
        expect(st).toEqual([{ Status: 'confirmed', Typed: 'predsjednik@naterenu.test', Confirmed: 'blagajnik@naterenu.test' }]);
        // task 82's demo session (demoAssemblies.sql, 2/<year>) is a Votes row of its own Mode
        const v = (await rows("SELECT `VoteID`, `No`, `Binding`, `RollSize`, `RollEligible` FROM `Votes` WHERE `ClubID` = ? AND `Mode` = 'vote'", [nk]));
        expect(v).toHaveLength(1);
        expect(v[0]).toMatchObject({ No: 1, Binding: 1 });
        expect(Number(v[0]['RollEligible'])).toBeGreaterThan(0);
        const dino = await one("SELECT r.`Reason` FROM `VoteRoll` r INNER JOIN `ClubMembers` m ON m.`MemberID` = r.`MemberID` WHERE r.`VoteID` = ? AND m.`Name` = 'Dino'", [v[0]['VoteID']]);
        expect(dino).toBe('minor_no_consent');
        expect(await one("SELECT COUNT(*) FROM `VoteObjections` WHERE `VoteID` = ? AND `Status` = 'open'", [v[0]['VoteID']])).toBe(1);
    });

    let first = 0;
    it('1. THE STATUTE: the president types, another board member confirms or sends it back; a confirmed version is replaced, never edited', async () => {
        expect((await call('ClubStatuteDraftSave', draftArgs(u.sec, {}))).exit).toBe(118222);
        expect((await call('ClubStatuteDraftSave', draftArgs(u.coach, {}))).exit).toBe(118225);
        expect((await call('ClubStatuteDraftSave', draftArgs(u.stranger, {}))).exit).toBe(117001);
        expect((await call('ClubStatuteGet', [u.coach, clubID])).exit).toBe(118225);
        // the structure is the proc's too: a kind of a body the statute lacks, a secret kind without secret ballots
        expect((await call('ClubStatuteDraftSave', draftArgs(u.pres, { types: DEFAULT_DECISION_TYPES.map(({ source: _s, ...t }) => ({ ...t, Body: t.TypeCode === 'fee' ? 'board' : t.Body })) }))).exit).toBe(118228);
        expect((await call('ClubStatuteDraftSave', draftArgs(u.pres, { secret: 0, types: DEFAULT_DECISION_TYPES.map(({ source: _s, ...t }) => ({ ...t })) }))).exit).toBe(118243);
        // nothing confirmed yet: no vote can be called
        expect((await preview()).exit).toBe(118227);
        const saved = await call('ClubStatuteDraftSave', draftArgs(u.pres, { evote: 0 }));
        expect(saved.exit).toBe(0);
        first = Number(saved['statute']?.[0]?.['StatuteID']);
        expect((await call('ClubStatuteConfirm', [u.pres, first])).exit).toBe(118223);
        expect((await call('ClubStatuteReturn', [u.coach, first, 'Ne valja.'])).exit).toBe(118225);
        expect((await call('ClubStatuteReturn', [u.treas, first, 'Čl. 20 ipak predviđa e-glasanje.'])).exit).toBe(0);
        let got = await call('ClubStatuteGet', [u.pres, clubID]);
        expect(got['draft']?.[0]).toMatchObject({ StatuteID: first, Status: 'draft', ReturnNote: 'Čl. 20 ipak predviđa e-glasanje.' });
        expect(got['current'] ?? []).toEqual([]);
        // the president corrects it (the same draft, the note gone); the secretary confirms
        const again = await call('ClubStatuteDraftSave', draftArgs(u.pres, { evote: 1 }));
        expect(Number(again['statute']?.[0]?.['StatuteID'])).toBe(first);
        expect((await call('ClubStatuteConfirm', [u.sec, first])).exit).toBe(0);
        expect((await call('ClubStatuteConfirm', [u.sec, first])).exit).toBe(118224);
        got = await call('ClubStatuteGet', [u.treas, clubID]);
        expect(got['current']?.[0]).toMatchObject({ StatuteID: first, Version: 1, Status: 'confirmed', ReturnNote: '' });
        expect(got['currentBodies']?.[0]).toMatchObject({ Body: 'assembly', EVote: 1, EVoteArticle: '20' });
        expect(got['currentTypes']?.length).toBe(6);
        // version 2 replaces it; version 1's rows stay as they were
        const before = await rows('SELECT * FROM `StatuteBodies` WHERE `StatuteID` = ?', [first]);
        const v2 = await statute({ fee: 'membership' });
        expect(v2).not.toBe(first);
        expect(await one('SELECT `Status` FROM `ClubStatutes` WHERE `StatuteID` = ?', [first])).toBe('replaced');
        expect(await rows('SELECT * FROM `StatuteBodies` WHERE `StatuteID` = ?', [first])).toEqual(before);
        expect(await one('SELECT COUNT(*) FROM `ClubStatutes` WHERE `ClubID` = ? AND `Status` = \'confirmed\'', [clubID])).toBe(1);
        // a confirmed one is never a draft again: a new save makes version 3
        const v3 = await call('ClubStatuteDraftSave', draftArgs(u.pres, {}));
        expect(Number(v3['statute']?.[0]?.['Version'])).toBe(3);
        expect((await call('ClubStatuteReturn', [u.sec, Number(v3['statute']?.[0]?.['StatuteID']), 'Još ne.'])).exit).toBe(0);
    });

    it('2. THE ROLL\'S TWIN: VoteRollFill = rollEntry on random members and random statutes -- every reason, in its order', async () => {
        const extra: number[] = [];
        for (let i = 0; i < 40; i++) {
            const age = rand() < 0.15 ? null : Math.floor(rand() * 40) + 5;
            const own = rand() < 0.25;
            const person = own ? await personOf(await user(`r${String(i)}`, `R${String(i)}`)) : null;
            const id = await member({ name: `R${String(i)}`, birth: age === null ? null : yearsAgo(age, Math.floor(rand() * 300)), category: pick(CATEGORIES), person,
                joined: rand() < 0.1 ? null : (rand() < 0.05 ? yearsAgo(-1) : '2021-09-01'), left: rand() < 0.08 ? (rand() < 0.5 ? '2024-01-01' : yearsAgo(-1)) : null });
            extra.push(id);
            if (rand() < 0.4) await consent(id, rand() < 0.8 ? 1 : 0);
            if (rand() < 0.4) await charge(id, { type: pick(['membership', 'training'] as const), due: rand() < 0.7 ? yearsAgo(0, 20) : yearsAgo(-1), status: pick(['open', 'partly', 'paid'] as const) });
        }
        for (let round = 0; round < 6; round++) {
            const cats = CATEGORIES.filter(() => rand() < 0.6);
            const d: Draft = { cats: cats.length ? cats : ['active'], fee: pick(FEE_RULES), minors: rand() < 0.5 ? 1 : 0, parent: rand() < 0.4 ? 1 : 0 };
            await statute(d);
            const got = await preview();
            expect(got.exit).toBe(0);
            const roll = new Map((got['roll'] ?? []).map((r) => [Number(r['MemberID']), r]));
            const members = await rows('SELECT m.`MemberID`, m.`Category`, DATE_FORMAT(m.`BirthDate`, \'%Y-%m-%d\') AS `Birth`, DATE_FORMAT(m.`JoinedDate`, \'%Y-%m-%d\') AS `Joined`, DATE_FORMAT(m.`LeftDate`, \'%Y-%m-%d\') AS `LeftOn`, IF(p.`UserID` IS NULL, 0, 1) AS `Own`, IFNULL(f.`FeeState`, \'ok\') AS `FeeState` FROM `ClubMembers` m LEFT JOIN `Persons` p ON p.`PersonID` = m.`PersonID` LEFT JOIN `MemberFeeState` f ON f.`MemberID` = m.`MemberID` WHERE m.`ClubID` = ?', [clubID]);
            let compared = 0;
            for (const x of members) {
                const id = Number(x['MemberID']);
                const on = (!x['Joined'] || String(x['Joined']) <= today) && (!x['LeftOn'] || String(x['LeftOn']) > today);
                expect({ id, on: roll.has(id) }).toEqual({ id, on });
                if (!on) continue;
                const consentNow = Number(await one("SELECT IFNULL((SELECT `Given` FROM `MemberConsents` WHERE `MemberID` = ? AND `Purpose` = 'minor_vote' ORDER BY `ConsentID` DESC LIMIT 1), 0)", [id])) === 1;
                const owesMembership = Number(await one("SELECT COUNT(*) FROM `Charges` WHERE `MemberID` = ? AND `Kind` = 'fee' AND `IncomeType` = 'membership' AND `Status` IN ('open', 'partly') AND `DueDate` < ?", [id, today])) > 0;
                const want = rollEntry({
                    Category: String(x['Category']), Age: ageOn(x['Birth'] ? String(x['Birth']) : null, today), OwnAccount: Number(x['Own']) === 1, Consent: consentNow,
                    FeeOwed: d.fee === 'membership' ? owesMembership : d.fee === 'any' ? x['FeeState'] !== 'ok' : false,
                }, { Body: 'assembly', VoterCategories: d.cats ?? [], FeeRule: d.fee ?? 'none', MinorsVote: d.minors === 1, ParentVotes: d.parent === 1 });
                const r = roll.get(id) ?? {};
                expect({ id, round, Eligible: Number(r['Eligible']), Reason: r['Reason'], Casts: r['Casts'] }).toEqual({ id, round, ...want });
                compared++;
            }
            expect(compared).toBeGreaterThan(30);
            // the counts are the roll's
            expect(Number(got['preview']?.[0]?.['RollSize'])).toBe(roll.size);
            expect(Number(got['preview']?.[0]?.['Eligible'])).toBe([...roll.values()].filter((r) => Number(r['Eligible']) === 1).length);
        }
        // the extra members leave again (the next tests count the club's named people)
        await conn.query(`UPDATE \`ClubMembers\` SET \`LeftDate\` = '2024-01-02' WHERE \`MemberID\` IN (${extra.join(',')})`);
    });

    let voteID = 0;
    it('3. THE CALL FREEZES THE ROLL: the number of the year, the rules copied, the alerts; a later payment, a new member, a consent change nothing', async () => {
        await statute({ fee: 'membership', minors: 1, evote: 1 });
        const lateFee = await charge(m.dino, { type: 'membership', due: yearsAgo(0, 30), status: 'open' });
        // the treasurer and the coach do not call (118226 / 118225); a missing start is the DTO's, a past one the proc's
        expect((await callVote('Skupština', 'annual_report', u.treas)).exit).toBe(118226);
        expect((await callVote('Skupština', 'annual_report', u.coach)).exit).toBe(118225);
        expect((await call('ClubVoteCreate', [u.pres, clubID, 'Skupština', 'annual_report', await startsAt(-1), await startsAt(1), PROPOSALS, 1])).exit).toBe(118230);
        expect((await call('ClubVoteCreate', [u.pres, clubID, 'Skupština', 'annual_report', await startsAt(181), await startsAt(182), PROPOSALS, 1])).exit).toBe(118230);
        const year = Number(today.slice(0, 4));
        const got = await callVote('Godišnja skupština');
        expect(got.exit).toBe(0);
        voteID = Number(got['vote']?.[0]?.['VoteID']);
        expect(got['vote']?.[0]).toMatchObject({ Year: year, No: 1, Binding: 1 });
        const vote = (await rows('SELECT * FROM `Votes` WHERE `VoteID` = ?', [voteID]))[0];
        expect(vote).toMatchObject({ Body: 'assembly', Majority: 'present_half', Quorum: 'half', QuorumArticle: '19', EVoteArticle: '20', Status: 'called', CalledByRole: 'president' });
        const roll = new Map((await rows('SELECT * FROM `VoteRoll` WHERE `VoteID` = ?', [voteID])).map((r) => [Number(r['MemberID']), r]));
        expect(roll.get(m.pres)).toMatchObject({ Eligible: 1, Reason: '', FrozenEligible: 1 });
        expect(roll.get(m.mama)).toMatchObject({ Eligible: 0, Reason: 'category' });            // supporting
        expect(roll.get(m.honorary)).toMatchObject({ Eligible: 0, Reason: 'category' });
        expect(roll.get(m.nodate)).toMatchObject({ Eligible: 0, Reason: 'no_birth_date' });
        expect(roll.get(m.adult)).toMatchObject({ Eligible: 1, Reason: '' });                    // an own account and no date
        expect(roll.get(m.ana)).toMatchObject({ Eligible: 0, Reason: 'minor_under14', Casts: 'self' });
        expect(roll.get(m.teo)).toMatchObject({ Eligible: 0, Reason: 'minor_no_consent' });
        expect(roll.get(m.dino)).toMatchObject({ Eligible: 0, Reason: 'minor_no_consent' });
        expect(roll.get(m.lea)).toMatchObject({ Eligible: 1, Reason: '' });
        expect(roll.has(m.gone)).toBe(false);
        // THE ALERTS: the roll's own accounts, the full guardians of its minors (never a helper), never the caller
        expect(alerted(got, 'vote_called')).toEqual([u.treas, u.mama, u.english, u.dino].sort((a, b) => a - b));
        const msg = (await rows("SELECT `UserID`, `Message` FROM `Notifications` WHERE `Type` = 'vote_called' AND `RefID` = ?", [voteID]));
        expect(String(msg.find((r) => Number(r['UserID']) === u.mama)?.['Message'])).toBe(`Glasanje 1/${String(year)} · Udruga Glas: Godišnja skupština`);
        expect(String(msg.find((r) => Number(r['UserID']) === u.english)?.['Message'])).toBe(`Vote 1/${String(year)} · Udruga Glas: Godišnja skupština`);
        // AFTER THE CALL: Teo's consent, Dino's fee paid, a new member -- the vote's roll stays; the next preview sees them
        await consent(m.teo, 1);
        await conn.query("UPDATE `Charges` SET `Status` = 'paid', `PaidCents` = `AmountCents` WHERE `ChargeID` = ?", [lateFee]);
        const late = await member({ name: 'Novi', birth: '1999-09-09', joined: today });
        const after = await call('VoteGet', [u.sec, voteID]);
        expect(after.exit).toBe(0);
        const frozen = new Map((after['roll'] ?? []).map((r) => [Number(r['MemberID']), r]));
        expect(frozen.get(m.teo)).toMatchObject({ Eligible: 0, Reason: 'minor_no_consent' });
        expect(frozen.has(late)).toBe(false);
        expect(Number(after['vote']?.[0]?.['RollSize'])).toBe(roll.size);
        const next = new Map(((await preview())['roll'] ?? []).map((r) => [Number(r['MemberID']), r]));
        expect(next.get(m.teo)).toMatchObject({ Eligible: 1, Reason: '' });
        expect(next.get(late)).toMatchObject({ Eligible: 1 });
        // THE NUMBER OF THE YEAR WITH NO GAP: five connections at once, a refusal takes no number
        const conns = await Promise.all(Array.from({ length: 5 }, () => createConnection({ ...server().connectOptions, dateStrings: true, charset: 'utf8mb4' })));
        try {
            const many = await Promise.all(conns.map((c, i) => callVote(`Savjetovanje ${String(i)}`, 'other', u.pres, c)));
            expect(many.map((r) => r.exit)).toEqual([0, 0, 0, 0, 0]);
            expect(many.map((r) => Number(r['vote']?.[0]?.['No'])).sort((a, b) => a - b)).toEqual([2, 3, 4, 5, 6]);
        } finally {
            await Promise.all(conns.map((c) => c.end()));
        }
        expect((await callVote('Skupština', 'annual_report', u.treas)).exit).toBe(118226);
        expect(Number((await callVote('Još jedno'))['vote']?.[0]?.['No'])).toBe(7);
    });

    it('4. CORRECTIONS AND OBJECTIONS: a reason in the log, only while open; a helper never; one open at a time; accepted = corrected', async () => {
        expect((await call('VoteRollCorrect', [u.treas, voteID, m.honorary, 1, 'Počasni član po čl. 9 glasa.'])).exit).toBe(118226);
        expect((await call('VoteRollCorrect', [u.stranger, voteID, m.honorary, 1, 'Počasni član po čl. 9 glasa.'])).exit).toBe(118231);
        expect((await call('VoteRollCorrect', [u.sec, voteID, m.honorary, 1, 'x'])).exit).toBe(118233);
        const fixed = await call('VoteRollCorrect', [u.sec, voteID, m.honorary, 1, 'Počasni član po čl. 9 glasa.']);
        expect(fixed['row']?.[0]).toMatchObject({ MemberID: m.honorary, Eligible: 1, Reason: '', AddedLater: 0 });
        expect((await call('VoteRollCorrect', [u.sec, voteID, m.honorary, 1, 'Opet isto.'])).exit).toBe(118235);
        // a member who joins after the roll's day never comes onto it; one who was a member that day (left off by mistake) may
        const tomorrow = await member({ name: 'Sutra', birth: '1998-08-08', joined: yearsAgo(0, -1) });
        expect((await call('VoteRollCorrect', [u.sec, voteID, tomorrow, 1, 'Učlanjen poslije.'])).exit).toBe(118234);
        expect((await call('VoteRollCorrect', [u.sec, voteID, m.gone, 1, 'Otišao prije.'])).exit).toBe(118234);
        const log = await rows('SELECT * FROM `VoteRollChanges` WHERE `VoteID` = ?', [voteID]);
        expect(log).toHaveLength(1);
        expect(log[0]).toMatchObject({ MemberID: m.honorary, FromEligible: 0, FromReason: 'category', ToEligible: 1, Note: 'Počasni član po čl. 9 glasa.', ByRole: 'secretary' });
        expect(await one('SELECT `FrozenReason` FROM `VoteRoll` WHERE `VoteID` = ? AND `MemberID` = ?', [voteID, m.honorary])).toBe('category');
        // objections: the grandmother (a helper) never; the mother for Teo; Dino for himself; Lea is of full age (her own say)
        expect((await call('VoteObjectionAdd', [u.baka, voteID, m.teo, 'Teo ima privolu.'])).exit).toBe(118236);
        expect((await call('VoteObjectionAdd', [u.mama, voteID, m.lea, 'Lea je punoljetna.'])).exit).toBe(118236);
        expect((await call('VoteObjectionAdd', [u.stranger, voteID, m.teo, 'Teo ima privolu.'])).exit).toBe(118231);
        expect((await call('VoteObjectionAdd', [u.mama, voteID, m.teo, 'Ne'])).exit).toBe(118233);
        const obj = await call('VoteObjectionAdd', [u.mama, voteID, m.teo, 'Dala sam privolu prije raspisivanja, na papiru.']);
        expect(obj.exit).toBe(0);
        const objID = Number(obj['objection']?.[0]?.['ObjectionID']);
        expect(alerted(obj, 'vote_objection')).toEqual([u.pres, u.sec].sort((a, b) => a - b));
        expect((await call('VoteObjectionAdd', [u.mama, voteID, m.teo, 'Još jednom, molim.'])).exit).toBe(118238);
        const dinoObj = await call('VoteObjectionAdd', [u.dino, voteID, m.dino, 'Imam 16 godina i statut dopušta.']);
        expect(dinoObj.exit).toBe(0);
        expect((await call('VoteObjectionWithdraw', [u.mama, Number(dinoObj['objection']?.[0]?.['ObjectionID'])])).exit).toBe(118239);
        expect((await call('VoteObjectionWithdraw', [u.dino, Number(dinoObj['objection']?.[0]?.['ObjectionID'])])).exit).toBe(0);
        // the board accepts the mother's: the roll corrected in the same call, the log names the objection, the mother is told
        expect((await call('VoteObjectionDecide', [u.treas, objID, 1, 'Privola je predana.'])).exit).toBe(118226);
        const dec = await call('VoteObjectionDecide', [u.pres, objID, 1, 'Privola je predana na papiru 1. 3.']);
        expect(dec.exit).toBe(0);
        expect(dec['row']?.[0]).toMatchObject({ MemberID: m.teo, Eligible: 1 });
        expect(alerted(dec, 'vote_objection_decided')).toEqual([u.mama]);
        expect(await one('SELECT `ObjectionID` FROM `VoteRollChanges` WHERE `VoteID` = ? AND `MemberID` = ?', [voteID, m.teo])).toBe(objID);
        expect((await call('VoteObjectionDecide', [u.pres, objID, 0, 'Ipak ne.'])).exit).toBe(118240);
        // once the vote has opened nothing changes any more
        await conn.query('UPDATE `Votes` SET `StartsAt` = UTC_TIMESTAMP() - INTERVAL 1 MINUTE WHERE `VoteID` = ?', [voteID]);
        expect((await call('VoteRollCorrect', [u.sec, voteID, m.ana, 1, 'Prekasno.'])).exit).toBe(118232);
        expect((await call('VoteObjectionAdd', [u.mama, voteID, m.ana, 'Ana bi glasala.'])).exit).toBe(118237);
        await conn.query('UPDATE `Votes` SET `StartsAt` = UTC_TIMESTAMP() + INTERVAL 7 DAY WHERE `VoteID` = ?', [voteID]);
    });

    it('5. A MEMBER\'S SIDE: "Imaš pravo glasa" or why not, for me and my minors (never a helper, never an adult child); the written consent for 14-17 only', async () => {
        const mine = await call('VotesMine', [u.mama]);
        const ofVote = (mine['votes'] ?? []).filter((r) => Number(r['VoteID']) === voteID);
        expect(ofVote.map((r) => [Number(r['MemberID']), r['Level'], Number(r['Eligible']), r['Reason']]).sort()).toEqual([
            [m.mama, 'own', 0, 'category'], [m.ana, 'full', 0, 'minor_under14'], [m.teo, 'full', 1, ''], [m.dino, 'full', 0, 'minor_no_consent'],
        ].sort());
        // the consents a parent may give: the 14-17 under a statute that lets minors vote
        expect((mine['consents'] ?? []).map((r) => [Number(r['MemberID']), Number(r['Has'])]).sort()).toEqual([[m.teo, 1], [m.dino, 0]].sort());
        expect((await call('VotesMine', [u.baka]))['votes'] ?? []).toEqual([]);
        expect((await call('VoteMineGet', [u.baka, voteID])).exit).toBe(118231);
        expect((await call('VoteMineGet', [u.stranger, voteID])).exit).toBe(118231);
        const dino = await call('VoteMineGet', [u.dino, voteID]);
        expect(dino['mine']?.map((r) => Number(r['MemberID']))).toEqual([m.dino]);
        expect(dino['objections']?.[0]).toMatchObject({ Status: 'withdrawn', Mine: 1 });
        const teo = await call('VoteMineGet', [u.mama, voteID]);
        const change = (teo['changes'] ?? []).find((r) => Number(r['MemberID']) === m.teo);
        expect(change).toMatchObject({ ToEligible: 1, Note: 'Privola je predana na papiru 1. 3.', ByRole: 'president' });
        expect(Object.keys(change ?? {})).not.toContain('ByName');
        // THE WRITTEN CONSENT: the mother for Dino (16): yes; for Ana (9) and Lea (21) no; Dino himself not (117573); the grandmother not
        const items = JSON.stringify([{ Purpose: 'minor_vote', Given: 1, Version: '2026-12-27' }]);
        expect((await call('MemberConsentSet', [u.mama, m.ana, items, 'dev-1', 'app', 'hr'])).exit).toBe(118241);
        expect((await call('MemberConsentSet', [u.mama, m.lea, items, 'dev-1', 'app', 'hr'])).exit).toBe(117574);
        expect((await call('MemberConsentSet', [u.dino, m.dino, items, 'dev-2', 'app', 'hr'])).exit).toBe(117573);
        expect((await call('MemberConsentSet', [u.baka, m.teo, items, 'dev-3', 'app', 'hr'])).exit).toBe(117302);
        expect((await call('MemberConsentSet', [u.mama, m.dino, items, 'dev-1', 'app', 'hr'])).exit).toBe(0);
        expect(await one("SELECT `SignedAs` FROM `MemberConsents` WHERE `MemberID` = ? AND `Purpose` = 'minor_vote' ORDER BY `ConsentID` DESC LIMIT 1", [m.dino])).toBe('guardian');
        // the frozen roll still says no; the next vote's preview says yes
        expect(await one('SELECT `Reason` FROM `VoteRoll` WHERE `VoteID` = ? AND `MemberID` = ?', [voteID, m.dino])).toBe('minor_no_consent');
        expect(((await preview())['roll'] ?? []).find((r) => Number(r['MemberID']) === m.dino)).toMatchObject({ Eligible: 1 });
        // a parent votes for a child under 14 only where the statute says so
        await statute({ parent: 1 });
        expect(((await preview())['roll'] ?? []).find((r) => Number(r['MemberID']) === m.ana)).toMatchObject({ Eligible: 1, Casts: 'guardian' });
    });

    it('6. A BODY\'S VOTE: the board\'s members only; without the statute\'s clause A CONSULTATION; cancelling tells the same people once', async () => {
        expect((await call('ClubBodyMembersSet', [u.treas, clubID, 'board', JSON.stringify([m.pres, m.treas])])).exit).toBe(118226);
        expect((await call('ClubBodyMembersSet', [u.sec, clubID, 'board', JSON.stringify([m.pres, m.gone])])).exit).toBe(118242);
        const set = await call('ClubBodyMembersSet', [u.sec, clubID, 'board', JSON.stringify([m.pres, m.treas, m.mama])]);
        expect(set['result']?.[0]).toMatchObject({ Added: 3, Ended: 0, Now: 3 });
        expect((await call('ClubBodyMembersSet', [u.sec, clubID, 'board', JSON.stringify([m.pres, m.treas])]))['result']?.[0]).toMatchObject({ Added: 0, Ended: 1, Now: 2 });
        const types = DEFAULT_DECISION_TYPES.map(({ source: _s, ...t }) => ({ ...t, Body: t.TypeCode === 'other' ? 'board' : t.Body }));
        await statute({ types, bodies: [
            { Body: 'assembly', Article: '18', Quorum: 'half', QuorumArticle: '19', EVote: 1, EVoteArticle: '20' },
            { Body: 'board', Article: '25', Quorum: 'half', QuorumArticle: '26', EVote: 0, EVoteArticle: '' },
        ] });
        const pre = await preview('other');
        expect(pre['preview']?.[0]).toMatchObject({ Body: 'board', Binding: 0, EVoteArticle: '' });
        expect((pre['roll'] ?? []).map((r) => Number(r['MemberID'])).sort()).toEqual([m.pres, m.treas].sort());
        const got = await callVote('Nabava opreme', 'other', u.sec);
        expect(got.exit).toBe(0);
        const id = Number(got['vote']?.[0]?.['VoteID']);
        expect(got['vote']?.[0]).toMatchObject({ Binding: 0, RollSize: 2, RollEligible: 2 });
        expect(alerted(got, 'vote_called')).toEqual([u.pres, u.treas].sort((a, b) => a - b));
        const no = Number(got['vote']?.[0]?.['No']);
        expect(String(got['alerts']?.[0]?.['Message'])).toBe(`Savjetovanje, nije odluka kluba ${String(no)}/${today.slice(0, 4)} · Udruga Glas: Nabava opreme`);
        // the board reads it, nobody else; cancelling tells the same people, twice is refused
        expect((await call('VoteGet', [u.coach, id])).exit).toBe(118231);
        expect((await call('VoteGet', [u.mama, id])).exit).toBe(118231);
        expect((await call('VoteCancel', [u.treas, id, 'Greška.'])).exit).toBe(118226);
        const cancelled = await call('VoteCancel', [u.sec, id, 'Odluka ide na sjednicu uprave.']);
        expect(cancelled.exit).toBe(0);
        expect(alerted(cancelled, 'vote_cancelled')).toEqual([u.pres, u.treas].sort((a, b) => a - b));
        expect((await call('VoteCancel', [u.sec, id, 'Opet.'])).exit).toBe(118245);
        expect((await call('VoteRollCorrect', [u.sec, id, m.mama, 1, 'Članica uprave.'])).exit).toBe(118232);
        // the list: every vote of the club, the open objections counted
        const list = await call('ClubVotesList', [u.treas, clubID]);
        expect(list['access']?.[0]).toMatchObject({ HasStatute: 1 });
        expect((list['votes'] ?? []).find((r) => Number(r['VoteID']) === id)).toMatchObject({ Status: 'cancelled', Binding: 0 });
    });
});
