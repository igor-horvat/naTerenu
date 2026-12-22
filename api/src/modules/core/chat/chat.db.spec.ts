import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';

import { decryptField, encryptField, isEncryptedField, loadFieldKeys } from '../../../common/crypto/fieldCrypto';
import { type RosterGuardian, type RosterInput, type RosterMember, type RosterRole, chatContext, rosterWant } from './chatRules';
import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';

const API_ROOT = join(__dirname, '../../../..');

/**
 * THE CHAT ON THE REAL DATABASE (task 18): the procs against their twins, on a throw-away club made INSIDE ONE TRANSACTION
 * that is rolled back (nothing stays; the procs used here -- ChatRosterSync, ConversationAccessCheck, MessageInsert -- open
 * no transaction of their own):
 *   * ChatRosterSync against rosterWant on RANDOM ROSTERS: groups (one switched off), members of every age (some without a
 *     birth date, some left), 16+ players with their own accounts, guardians full / helper / ended, coaches, team managers,
 *     the board, a person kept out (task 21), a parents' conversation switched on;
 *   * THE ROSTER SYNC ON JOIN, MOVE, LEAVE, A NEW AND AN ENDED GUARDIAN LINK -- each step, the database against the twin;
 *   * RULE 2 / RULE 1 in a conversation people made: a 16-year-old's guardian comes in as 'auto'; the link ended, the minor
 *     goes ('noGuardian');
 *   * RULE 9: the president reads no conversation they are not in (117801);
 *   * THE BODY IS CIPHERTEXT IN THE DATABASE: a message written the API's way is 'v<key>:…' in Messages.Body, not the text.
 *
 *   npx jest chat.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo (common/testing/throwawayMysql.helperspec.ts); CHAT_DB_SEED=n repeats a run
 */
function rng(seed: number): () => number {
    let s = seed >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}
type Row = Record<string, unknown>;

describeWithMysql('the chat on the real database: the roster, the access, the ciphertext', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    let today = '';
    const seed = Number(process.env.CHAT_DB_SEED ?? Date.now() % 100000);
    const rand = rng(seed);
    const int = (lo: number, hi: number): number => lo + Math.floor(rand() * (hi - lo + 1));
    const chance = (p: number): boolean => rand() < p;

    const rows = async (sql: string, p: unknown[] = []): Promise<Row[]> => (await conn.query<RowDataPacket[]>(sql, p))[0];
    const ins = async (sql: string, p: unknown[]): Promise<number> => ((await conn.query(sql, p))[0] as { insertId: number }).insertId;
    const yearsAgo = (y: number, d = 0): string => {
        const [a, b, c] = today.split('-').map(Number);
        const t = new Date(Date.UTC(a - y, b - 1, c - d));
        return t.toISOString().slice(0, 10);
    };

    /**
     * Forty accounts of this test's own, made inside its transaction (task 33: it used to borrow the accounts e2e runs left in
     * naTerenu_code): each has its own person with no birth date, and no club record or guardian link points at it, so only
     * this test decides about them.
     */
    const free: number[] = [];
    const personOf = new Map<number, number>();

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({
            ...server().connectOptions, multipleStatements: false, dateStrings: true, charset: 'utf8mb4',
        });
        await conn.query('START TRANSACTION');
        process.stdout.write(`chat.db.spec seed ${String(seed)} (CHAT_DB_SEED=${String(seed)} repeats it)\n`);
        today = String((await rows('SELECT CURDATE() AS d'))[0]['d']);
        for (let i = 0; i < 40; i++) {
            const userID = await ins("INSERT INTO `Users` (`Email`, `Name`, `Surname`, `PassUuid`, `Activity`, `Role`, `FirstDate`) VALUES (?, ?, 'Spec', UUID(), 1, 2, NOW())",
                [`chat-spec-${String(seed)}-${String(i)}@example.com`, `Chat${String(i)}`]);
            personOf.set(userID, await ins("INSERT INTO `Persons` (`UserID`, `Name`, `Surname`) VALUES (?, ?, 'Spec')", [userID, `Chat${String(i)}`]));
            free.push(userID);
        }
    }, 240000);

    afterAll(async () => {
        if (conn) { await conn.query('ROLLBACK'); await conn.end(); }
        await mysqlServer?.stop();
    }, 60000);

    /** A club with a current season, a section, `n` groups (the last one switched off). */
    const makeClub = async (n: number): Promise<{ clubID: number; groups: number[]; season: number; section: number }> => {
        const stamp = `${String(Date.now())}${String(int(100, 999))}`;
        const clubID = await ins('INSERT INTO `Clubs` (`Oib`, `LegalName`, `ShortName`, `Slug`, `Status`) VALUES (?, ?, ?, ?, ?)',
            [stamp.slice(-11).padStart(11, '8'), `Chat spec ${stamp}`, `Chat ${stamp}`, `chat-spec-${stamp}`, 'active']);
        const season = await ins('INSERT INTO `Seasons` (`ClubID`, `Name`, `StartDate`, `EndDate`, `IsCurrent`) VALUES (?, ?, ?, ?, 1)', [clubID, 'Spec', yearsAgo(1), yearsAgo(-1)]);
        const section = await ins("INSERT INTO `Sections` (`ClubID`, `SportID`, `Sport`) VALUES (?, (SELECT `SportID` FROM `Sports` WHERE `Code` = 'ostalo'), 'Spec')", [clubID]);
        const groups: number[] = [];
        for (let i = 0; i < n; i++) {
            groups.push(await ins('INSERT INTO `ClubGroups` (`ClubID`, `SeasonID`, `SectionID`, `Name`, `Active`, `ParentsChat`) VALUES (?, ?, ?, ?, ?, ?)',
                [clubID, season, section, `G${String(i + 1)}`, i === n - 1 ? 0 : 1, i === 0 ? 1 : 0]));
        }
        return { clubID, groups, season, section };
    };

    /**
     * After a round, the accounts it used are free again: a person is a minor by ANY club's record of it (ChatUserMinor), so
     * a 16-year-old's account of one round would be a minor as the next round's coach (and rule 2 would rightly bring in
     * their guardians). The round's records let go of the persons and its links end.
     */
    const release = async (clubID: number): Promise<void> => {
        await conn.query('UPDATE `ClubMembers` SET `PersonID` = NULL WHERE `ClubID` = ?', [clubID]);
        const persons = [...personOf.values()];
        await conn.query(`UPDATE \`Guardians\` SET \`EndedAt\` = NOW() WHERE \`EndedAt\` IS NULL AND \`ChildPersonID\` IN (${persons.map(() => '?').join(',')})`, persons);
    };

    /** The system conversations' open members, as the database has them: key -> "user:standing …". */
    const dbRoster = async (clubID: number): Promise<Map<string, string>> => {
        const out = new Map<string, string>();
        const cs = await rows("SELECT ConversationID, SystemKey FROM Conversations WHERE ClubID = ? AND Kind IN ('group','parents','staff','board') AND ClosedAt IS NULL", [clubID]);
        for (const c of cs) {
            const ms = await rows('SELECT UserID, Standing FROM ConversationMembers WHERE ConversationID = ? AND LeftAt IS NULL ORDER BY UserID', [c['ConversationID']]);
            out.set(String(c['SystemKey']), ms.map((m) => `${String(m['UserID'])}:${String(m['Standing'])}`).join(' '));
        }
        return out;
    };
    const twinRoster = (input: RosterInput): Map<string, string> => {
        const out = new Map<string, string>();
        for (const c of rosterWant(input)) {
            out.set(c.key, [...c.members.entries()].sort((a, b) => a[0] - b[0]).map(([id, w]) => `${String(id)}:${w.standing}`).join(' '));
        }
        return out;
    };
    const sync = async (clubID: number): Promise<void> => { await conn.query('CALL `ChatRosterSync`(?)', [clubID]); };
    const keyOf = async (clubID: number, key: string): Promise<number> => Number((await rows('SELECT ConversationID FROM Conversations WHERE ClubID = ? AND SystemKey = ?', [clubID, key]))[0]?.['ConversationID'] ?? 0);
    const inConv = async (conv: number): Promise<string> => (await rows('SELECT UserID, Source FROM ConversationMembers WHERE ConversationID = ? AND LeftAt IS NULL ORDER BY UserID', [conv]))
        .map((m) => `${String(m['UserID'])}:${String(m['Source'])}`).join(' ');

    it('ChatRosterSync = rosterWant on random rosters (staff, players from 16, full guardians of minors, no helpers, the board, exclusions)', async () => {
        for (let round = 0; round < 3; round++) {
            const { clubID, groups } = await makeClub(3);
            const pool = [...free];
            const take = (): number => pool.splice(int(0, pool.length - 1), 1)[0];
            const roles: RosterRole[] = [];
            // the board and two coaches / a team manager
            for (const role of ['president', 'treasurer', 'secretary'] as const) {
                const userID = take();
                await ins('INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`) VALUES (?, ?, ?, ?)', [clubID, userID, role, today]);
                roles.push({ userID, role, active: true, groupIDs: [] });
            }
            for (const role of ['coach', 'coach', 'team_manager'] as const) {
                const userID = take();
                const gs = groups.filter(() => chance(0.6));
                const roleID = await ins('INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`) VALUES (?, ?, ?, ?)', [clubID, userID, role, today]);
                for (const g of gs) await ins('INSERT INTO `GroupCoaches` (`ClubRoleID`, `GroupID`) VALUES (?, ?)', [roleID, g]);
                roles.push({ userID, role, active: true, groupIDs: gs });
            }
            const parents = [take(), take(), take(), take(), take(), take()];
            const members: RosterMember[] = [];
            const guardians: RosterGuardian[] = [];
            for (let i = 1; i <= 14; i++) {
                const age = int(5, 24);
                const birth = chance(0.1) ? null : yearsAgo(age, int(-20, 20));
                const own = age >= 15 && chance(0.6) && pool.length > 0 ? take() : null;
                const person = own !== null ? personOf.get(own)! : await ins('INSERT INTO `Persons` (`Name`, `Surname`, `BirthDate`) VALUES (?, ?, ?)', [`K${String(i)}`, 'Spec', birth]);
                const left = chance(0.1);
                const memberID = await ins('INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `Surname`, `BirthDate`, `PersonID`, `LeftDate`) VALUES (?, ?, ?, ?, ?, ?, ?)',
                    [clubID, i, `M${String(i)}`, 'Spec', birth, person, left ? today : null]);
                const gs = groups.filter(() => chance(0.45));
                for (const g of gs) await ins('INSERT INTO `MemberGroups` (`MemberID`, `GroupID`, `FromDate`) VALUES (?, ?, ?)', [memberID, g, yearsAgo(1)]);
                members.push({ memberID, birth, left, userID: own, groupIDs: gs });
                for (const pid of parents) {
                    if (!chance(0.25)) continue;
                    const level = chance(0.75) ? 'full' : 'helper';
                    const ended = chance(0.15);
                    // (an account's own person may come back in a later round: the pair is unique, so it is set again)
                    await ins('INSERT INTO `Guardians` (`ChildPersonID`, `AdultUserID`, `Relation`, `Level`, `EndedAt`) VALUES (?, ?, ?, ?, ?) '
                        + 'ON DUPLICATE KEY UPDATE `Relation` = VALUES(`Relation`), `Level` = VALUES(`Level`), `EndedAt` = VALUES(`EndedAt`)',
                        [person, pid, level === 'full' ? 'mother' : 'grandmother', level, ended ? `${today} 08:00:00` : null]);
                    guardians.push({ memberID, userID: pid, level, ended });
                }
            }
            const excluded = chance(0.5) ? [roles[3].userID] : [];
            for (const x of excluded) await ins("INSERT INTO `ChatExclusions` (`ClubID`, `UserID`, `Reason`) VALUES (?, ?, 'spec')", [clubID, x]);
            // the switched-off group is not current-active; the twin is told the same
            const input: RosterInput = {
                today, members, guardians, roles, excluded,
                groups: groups.map((g, i) => ({ groupID: g, active: i < groups.length - 1, current: true, parentsChat: i === 0 })),
            };
            await sync(clubID);
            const want = twinRoster(input);
            const got = await dbRoster(clubID);
            expect([...got.keys()].sort()).toEqual([...want.keys()].sort());
            for (const [k, v] of want) expect(`seed ${String(seed)} round ${String(round)} ${k}: ${got.get(k) ?? '-'}`).toBe(`seed ${String(seed)} round ${String(round)} ${k}: ${v}`);
            // and a second call changes nothing
            const logBefore = Number((await rows('SELECT COUNT(*) AS n FROM ConversationMemberLog WHERE ClubID = ?', [clubID]))[0]['n']);
            await sync(clubID);
            expect(Number((await rows('SELECT COUNT(*) AS n FROM ConversationMemberLog WHERE ClubID = ?', [clubID]))[0]['n'])).toBe(logBefore);
            await release(clubID);
        }
    }, 120000);

    it('THE ROSTER SYNC ON JOIN, MOVE, LEAVE, A NEW AND AN ENDED GUARDIAN LINK (each step: the database = the twin)', async () => {
        const { clubID, groups } = await makeClub(3);
        const [g1, g2] = groups;
        const [coach1, coach2, mother, father, grandma] = free.slice(0, 5);
        const r1 = await ins("INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`) VALUES (?, ?, 'coach', ?)", [clubID, coach1, today]);
        const r2 = await ins("INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`) VALUES (?, ?, 'coach', ?)", [clubID, coach2, today]);
        await ins('INSERT INTO `GroupCoaches` (`ClubRoleID`, `GroupID`) VALUES (?, ?)', [r1, g1]);
        await ins('INSERT INTO `GroupCoaches` (`ClubRoleID`, `GroupID`) VALUES (?, ?)', [r2, g2]);
        const birth = yearsAgo(10);
        const child = await ins("INSERT INTO `Persons` (`Name`, `Surname`, `BirthDate`) VALUES ('Luka', 'Spec', ?)", [birth]);
        const luka = await ins("INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `Surname`, `BirthDate`, `PersonID`) VALUES (?, 1, 'Luka', 'Spec', ?, ?)", [clubID, birth, child]);
        await ins("INSERT INTO `Guardians` (`ChildPersonID`, `AdultUserID`, `Relation`, `Level`) VALUES (?, ?, 'mother', 'full')", [child, mother]);
        await ins("INSERT INTO `Guardians` (`ChildPersonID`, `AdultUserID`, `Relation`, `Level`) VALUES (?, ?, 'grandmother', 'helper')", [child, grandma]);
        const model: RosterInput = {
            today, excluded: [],
            groups: groups.map((g, i) => ({ groupID: g, active: i < 2, current: true, parentsChat: false })),
            members: [{ memberID: luka, birth, left: false, userID: null, groupIDs: [] }],
            guardians: [{ memberID: luka, userID: mother, level: 'full', ended: false }, { memberID: luka, userID: grandma, level: 'helper', ended: false }],
            roles: [{ userID: coach1, role: 'coach', active: true, groupIDs: [g1] }, { userID: coach2, role: 'coach', active: true, groupIDs: [g2] }],
        };
        const check = async (step: string): Promise<void> => {
            await sync(clubID);
            const want = twinRoster(model);
            const got = await dbRoster(clubID);
            for (const [k, v] of want) expect(`${step} ${k}: ${got.get(k) ?? '-'}`).toBe(`${step} ${k}: ${v}`);
        };
        const g1Conv = async (): Promise<string> => inConv(await keyOf(clubID, `group:${String(g1)}`));
        const g2Conv = async (): Promise<string> => inConv(await keyOf(clubID, `group:${String(g2)}`));
        await check('start');
        expect(await g1Conv()).toBe(`${String(coach1)}:system`);

        // JOIN: Luka into G1 -- his mother comes in, the grandmother (pratnja) does not
        const stay = await ins('INSERT INTO `MemberGroups` (`MemberID`, `GroupID`, `FromDate`) VALUES (?, ?, ?)', [luka, g1, today]);
        model.members[0].groupIDs = [g1];
        await check('join');
        expect(await g1Conv()).toBe([coach1, mother].sort((a, b) => a - b).map((x) => `${String(x)}:system`).join(' '));
        expect(await g1Conv()).not.toContain(`${String(grandma)}:`);

        // A NEW GUARDIAN LINK: the father, added by the club -- he appears in the chat
        const fatherLink = await ins("INSERT INTO `Guardians` (`ChildPersonID`, `AdultUserID`, `Relation`, `Level`) VALUES (?, ?, 'father', 'full')", [child, father]);
        model.guardians.push({ memberID: luka, userID: father, level: 'full', ended: false });
        await check('new guardian link');
        expect(await g1Conv()).toContain(`${String(father)}:system`);

        // MOVE: G1 -> G2 -- the parents leave G1's conversation and come into G2's
        await conn.query('UPDATE `MemberGroups` SET `ToDate` = ? WHERE `MemberGroupID` = ?', [today, stay]);
        await ins('INSERT INTO `MemberGroups` (`MemberID`, `GroupID`, `FromDate`) VALUES (?, ?, ?)', [luka, g2, today]);
        model.members[0].groupIDs = [g2];
        await check('move');
        expect(await g1Conv()).toBe(`${String(coach1)}:system`);
        expect(await g2Conv()).toContain(`${String(mother)}:system`);

        // AN ENDED GUARDIAN LINK: the father's -- he is out at once
        await conn.query('UPDATE `Guardians` SET `EndedAt` = NOW() WHERE `GuardianID` = ?', [fatherLink]);
        model.guardians = model.guardians.map((g) => (g.userID === father ? { ...g, ended: true } : g));
        await check('ended guardian link');
        expect(await g2Conv()).not.toContain(`${String(father)}:`);
        // out of G2's conversation by the roster; out of G1's closed parents' conversation too (no standing left)
        const why = await rows("SELECT Reason FROM ConversationMemberLog WHERE ConversationID = ? AND UserID = ? AND `Change` = 'removed' ORDER BY LogID DESC LIMIT 1",
            [await keyOf(clubID, `group:${String(g2)}`), father]);
        expect(String(why[0]?.['Reason'])).toBe('roster');
        const closedParents = await keyOf(clubID, `parents:${String(g1)}`);
        expect(await inConv(closedParents)).not.toContain(`${String(father)}:`);

        // LEAVE: Luka leaves the club -- his mother leaves the group's conversation (who came and went is logged)
        await conn.query('UPDATE `ClubMembers` SET `LeftDate` = ? WHERE `MemberID` = ?', [today, luka]);
        await conn.query('UPDATE `MemberGroups` SET `ToDate` = ? WHERE `MemberID` = ? AND `ToDate` IS NULL', [today, luka]);
        model.members[0].left = true;
        model.members[0].groupIDs = [];
        await check('leave');
        expect(await g2Conv()).toBe(`${String(coach2)}:system`);
        const log = await rows("SELECT `Change`, COUNT(*) AS n FROM ConversationMemberLog WHERE ClubID = ? AND UserID = ? GROUP BY `Change` ORDER BY `Change`", [clubID, mother]);
        // in: G1's group and parents' conversations (G1 has its parents' chat on), then G2's; out: G1's on the move, G2's on
        // leaving, and G1's parents' conversation (closed since the move, kept) when no member of the club is hers any more
        expect(log.map((r) => `${String(r['Change'])}:${String(r['n'])}`).join(' ')).toBe('added:3 removed:3');
        await release(clubID);
    }, 60000);

    it('RULE 2 and RULE 1 in a conversation people made: a 16-year-old brings their guardian (auto); the link ended, the minor goes', async () => {
        const { clubID } = await makeClub(2);
        const [coach, teen, mother] = free.slice(10, 13);
        await ins("INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`) VALUES (?, ?, 'coach', ?)", [clubID, coach, today]);
        const birth = yearsAgo(16, 30);
        await ins("INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `Surname`, `BirthDate`, `PersonID`) VALUES (?, 1, 'Dino', 'Spec', ?, ?)", [clubID, birth, personOf.get(teen)]);
        const link = await ins("INSERT INTO `Guardians` (`ChildPersonID`, `AdultUserID`, `Relation`, `Level`) VALUES (?, ?, 'mother', 'full')", [personOf.get(teen), mother]);
        const conv = await ins("INSERT INTO `Conversations` (`ClubID`, `Kind`, `Title`, `CreatedByUserID`) VALUES (?, 'custom', 'Turnir', ?)", [clubID, coach]);
        await ins("INSERT INTO `ConversationMembers` (`ConversationID`, `UserID`, `Standing`, `Source`) VALUES (?, ?, 'staff', 'picked'), (?, ?, 'player', 'picked')", [conv, coach, conv, teen]);
        await sync(clubID);
        expect(await inConv(conv)).toBe([[coach, 'picked'], [teen, 'picked'], [mother, 'auto']].sort((a, b) => Number(a[0]) - Number(b[0])).map(([u, s]) => `${String(u)}:${String(s)}`).join(' '));
        expect(Number((await rows('SELECT HasMinors FROM Conversations WHERE ConversationID = ?', [conv]))[0]['HasMinors'])).toBe(1);
        // the coach and the teen alone would be a private chat with a minor: with the link ended, the teen is taken out
        await conn.query('UPDATE `Guardians` SET `EndedAt` = NOW() WHERE `GuardianID` = ?', [link]);
        await sync(clubID);
        expect(await inConv(conv)).toBe(`${String(coach)}:picked`);
        const why = await rows("SELECT Reason FROM ConversationMemberLog WHERE ConversationID = ? AND UserID = ? AND `Change` = 'removed'", [conv, teen]);
        expect(why.map((r) => String(r['Reason']))).toEqual(['noGuardian']);
        await release(clubID);
    }, 60000);

    it('RULE 9: the president reads no conversation they are not in (117801); a member reads and writes', async () => {
        const { clubID, groups } = await makeClub(2);
        const [president, coach] = free.slice(20, 22);
        await ins("INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`) VALUES (?, ?, 'president', ?)", [clubID, president, today]);
        const r = await ins("INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`) VALUES (?, ?, 'coach', ?)", [clubID, coach, today]);
        await ins('INSERT INTO `GroupCoaches` (`ClubRoleID`, `GroupID`) VALUES (?, ?)', [r, groups[0]]);
        await sync(clubID);
        const conv = await keyOf(clubID, `group:${String(groups[0])}`);
        await conn.query('CALL `ConversationAccessCheck`(?, ?, @club, @kind, @minors, @code, @wc)', [conv, president]);
        expect(Number((await rows('SELECT @code AS c'))[0]['c'])).toBe(117801);
        await conn.query('CALL `ConversationAccessCheck`(?, ?, @club, @kind, @minors, @code, @wc)', [conv, coach]);
        expect((await rows('SELECT @code AS c, @wc AS w'))[0]).toEqual({ c: 0, w: 0 });
    }, 60000);

    it('THE BODY IS CIPHERTEXT IN THE DATABASE: written the API\'s way, Messages.Body is v<key>:… and opens only for its conversation', async () => {
        const { clubID, groups } = await makeClub(2);
        const [coach] = free.slice(25, 26);
        const r = await ins("INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`) VALUES (?, ?, 'coach', ?)", [clubID, coach, today]);
        await ins('INSERT INTO `GroupCoaches` (`ClubRoleID`, `GroupID`) VALUES (?, ?)', [r, groups[0]]);
        await sync(clubID);
        const conv = await keyOf(clubID, `group:${String(groups[0])}`);
        const keys = loadFieldKeys();
        expect(keys.current).not.toBeNull();
        const text = 'Sutra trening u 17:00 -- ponesite vodu i kopačke';
        await conn.query('CALL `MessageInsert`(?, ?, ?, \'text\', ?, NULL, @id)', [conv, clubID, coach, encryptField(keys, chatContext(conv), text)]);
        const row = (await rows('SELECT m.Body FROM Messages m WHERE m.MessageID = @id'))[0];
        const stored = String(row['Body']);
        expect(isEncryptedField(stored)).toBe(true);
        expect(stored).not.toContain('trening');
        expect(stored).not.toContain('kopačke');
        expect(decryptField(keys, chatContext(conv), stored)).toBe(text);
        expect(decryptField(keys, chatContext(conv + 1), stored)).toBeNull();
        // every message body stored by the chat so far is ciphertext (system lines are the procs' own 'event:payload')
        const plain = await rows("SELECT COUNT(*) AS n FROM Messages WHERE Kind <> 'system' AND Body <> '' AND Body NOT REGEXP '^v[0-9]+:'");
        expect(Number(plain[0]['n'])).toBe(0);
    }, 60000);
});
