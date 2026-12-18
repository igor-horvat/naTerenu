import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';

import { type Audience, type AudienceWorld, type Scope, resolveAudience, viaOf } from './announcementRules';
import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';

const API_ROOT = join(__dirname, '../../../..');

/**
 * THE AUDIENCE RULE ON THE REAL DATABASE (task 19): ClubAnnouncementAudienceFill against resolveAudience() on the demo club
 * ("NK Primjer") and RANDOM AUDIENCES -- scope (club / sections / groups), which groups, parents / players / coaches / board,
 * important or not, a random author -- with random push / mail switches written INSIDE ONE TRANSACTION that is rolled back
 * (the proc opens none; nothing stays). Then ClubAnnouncementWriteCheck for every writer of the club against the same rule.
 *
 *   npx jest announcements.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo (common/testing/throwawayMysql.helperspec.ts); ANNOUNCEMENTS_DB_SEED=n repeats
 */
type Row = Record<string, unknown>;
function rng(seed: number): () => number {
    let s = seed >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

describeWithMysql('the audience on the real database', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    const seed = Number(process.env.ANNOUNCEMENTS_DB_SEED ?? Date.now() % 100000);
    const rand = rng(seed);
    const chance = (p: number): boolean => rand() < p;
    const rows = async (sql: string, p: unknown[] = []): Promise<Row[]> => (await conn.query<RowDataPacket[]>(sql, p))[0];
    let clubID = 0;

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({
            ...server().connectOptions, multipleStatements: false, dateStrings: true, charset: 'utf8mb4',
        });
        await conn.query('START TRANSACTION');
        process.stdout.write(`announcements.db.spec seed ${String(seed)} (ANNOUNCEMENTS_DB_SEED=${String(seed)} repeats it)\n`);
        clubID = Number((await rows("SELECT ClubID FROM Clubs WHERE ShortName = 'NK Primjer' LIMIT 1"))[0]?.['ClubID'] ?? 0);
        if (!clubID) throw new Error('no demo club: bash bin/seedDemo.sh');
    }, 240000);
    afterAll(async () => {
        if (conn) {
            await conn.query('ROLLBACK');
            await conn.end();
        }
        await mysqlServer?.stop();
    }, 60000);

    const loadWorld = async (): Promise<AudienceWorld> => ({
        clubID,
        members: (await rows('SELECT MemberID, PersonID, Name, Surname, IF(LeftDate IS NOT NULL AND LeftDate <= CURDATE(), 1, 0) AS L FROM ClubMembers WHERE ClubID = ?', [clubID]))
            .map((r) => ({ MemberID: Number(r['MemberID']), PersonID: r['PersonID'] === null ? null : Number(r['PersonID']), Name: String(r['Name']), Surname: String(r['Surname']), Left: Number(r['L']) === 1 })),
        groups: (await rows('SELECT g.GroupID, g.SectionID, IF(g.Active = 1 AND s.IsCurrent = 1, 1, 0) AS C FROM ClubGroups g JOIN Seasons s ON s.SeasonID = g.SeasonID WHERE g.ClubID = ?', [clubID]))
            .map((r) => ({ GroupID: Number(r['GroupID']), SectionID: Number(r['SectionID']), Current: Number(r['C']) === 1 })),
        stays: (await rows('SELECT mg.MemberID, mg.GroupID FROM MemberGroups mg JOIN ClubMembers m ON m.MemberID = mg.MemberID WHERE m.ClubID = ? AND mg.ToDate IS NULL', [clubID]))
            .map((r) => ({ MemberID: Number(r['MemberID']), GroupID: Number(r['GroupID']) })),
        guardians: (await rows('SELECT ChildPersonID, AdultUserID, Level, Relation FROM Guardians WHERE EndedAt IS NULL'))
            .map((r) => ({ ChildPersonID: Number(r['ChildPersonID']), AdultUserID: Number(r['AdultUserID']), Level: String(r['Level']) as 'full' | 'helper', Relation: String(r['Relation']) })),
        personAccounts: (await rows('SELECT PersonID, UserID FROM Persons WHERE UserID IS NOT NULL'))
            .map((r) => ({ PersonID: Number(r['PersonID']), UserID: Number(r['UserID']) })),
        contacts: (await rows('SELECT c.ContactID, c.MemberID, c.Relation, c.Email, c.UserID FROM MemberContacts c JOIN ClubMembers m ON m.MemberID = c.MemberID WHERE m.ClubID = ?', [clubID]))
            .map((r) => ({ ContactID: Number(r['ContactID']), MemberID: Number(r['MemberID']), Relation: String(r['Relation']), Email: String(r['Email']), UserID: r['UserID'] === null ? null : Number(r['UserID']) })),
        roles: (await rows('SELECT ClubRoleID, UserID, Role FROM ClubRoles WHERE ClubID = ? AND Active = 1', [clubID]))
            .map((r) => ({ ClubRoleID: Number(r['ClubRoleID']), UserID: Number(r['UserID']), Role: String(r['Role']) })),
        groupCoaches: (await rows('SELECT gc.GroupID, gc.ClubRoleID FROM GroupCoaches gc JOIN ClubGroups g ON g.GroupID = gc.GroupID WHERE g.ClubID = ?', [clubID]))
            .map((r) => ({ GroupID: Number(r['GroupID']), ClubRoleID: Number(r['ClubRoleID']) })),
        users: (await rows('SELECT UserID, IFNULL(Email, \'\') AS Email, IF(DeletedAt IS NULL AND Activity = 1, 1, 0) AS U FROM Users'))
            .map((r) => ({ UserID: Number(r['UserID']), Email: String(r['Email']), Usable: Number(r['U']) === 1 })),
        accountEmails: new Set((await rows("SELECT LOWER(TRIM(Email)) AS E FROM Users WHERE IFNULL(Email, '') <> ''")).map((r) => String(r['E']))),
        prefs: (await rows('SELECT UserID, PushOn, EmailOn FROM ClubAnnouncementPrefs WHERE ClubID = ?', [clubID]))
            .map((r) => ({ UserID: Number(r['UserID']), PushOn: Number(r['PushOn']) === 1, EmailOn: Number(r['EmailOn']) === 1 })),
    });

    it('ClubAnnouncementAudienceFill = resolveAudience on 120 random audiences, with random switches', async () => {
        // random switches for some of the club's people (rolled back)
        const people = (await rows('SELECT DISTINCT UserID FROM ClubRoles WHERE ClubID = ? UNION SELECT DISTINCT AdultUserID FROM Guardians', [clubID])).map((r) => Number(r['UserID']));
        for (const u of people) {
            if (chance(0.35)) {
                await conn.query('INSERT INTO ClubAnnouncementPrefs (UserID, ClubID, PushOn, EmailOn) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE PushOn = VALUES(PushOn), EmailOn = VALUES(EmailOn)',
                    [u, clubID, chance(0.5) ? 1 : 0, chance(0.5) ? 1 : 0]);
            }
        }
        const w = await loadWorld();
        const groups = w.groups.filter((g) => g.Current).map((g) => g.GroupID);
        const sections = [...new Set(w.groups.map((g) => g.SectionID))];
        const authors = [...new Set(w.roles.map((r) => r.UserID)), 0];
        let compared = 0;
        let nonEmpty = 0;
        for (let i = 0; i < 120; i += 1) {
            const scope: Scope = (['club', 'sections', 'groups'] as const)[Math.floor(rand() * 3)];
            const a: Audience = {
                scope,
                sectionIDs: scope === 'sections' ? sections.filter(() => chance(0.7)) : [],
                groupIDs: scope === 'groups' ? groups.filter(() => chance(0.5)) : [],
                toParents: chance(0.7), toPlayers: chance(0.4), toCoaches: chance(0.4), toBoard: chance(0.3),
            };
            if (scope === 'groups' && a.groupIDs.length === 0) a.groupIDs = [groups[0]];
            if (scope === 'sections' && a.sectionIDs.length === 0) a.sectionIDs = [sections[0]];
            const important = chance(0.3);
            const author = authors[Math.floor(rand() * authors.length)];
            await conn.query('CALL ClubAnnouncementAudienceFill(?,?,?,?,?,?,?,?,?,?)', [
                clubID, author, a.scope, JSON.stringify(a.sectionIDs), JSON.stringify(a.groupIDs),
                a.toParents ? 1 : 0, a.toPlayers ? 1 : 0, a.toCoaches ? 1 : 0, a.toBoard ? 1 : 0, important ? 1 : 0,
            ]);
            const got = (await rows('SELECT UserID, ContactID, Kinds, Via, Push, MailState FROM tmpAnnAudience ORDER BY UserID, ContactID')).map((r) => ({
                UserID: Number(r['UserID']), ContactID: Number(r['ContactID']), Kinds: String(r['Kinds']).split(',').filter(Boolean),
                Via: viaOf(r['Via']).map((v) => `${String(v.MemberID)}:${v.Relation}`).sort(), Push: Number(r['Push']) === 1, MailState: String(r['MailState']),
            }));
            const want = resolveAudience(w, author, a, important).map((r) => ({
                ...r, Via: r.Via.map((v) => `${String(v.MemberID)}:${v.Relation}`).sort(),
            }));
            expect({ i, a, important, author, got }).toEqual({ i, a, important, author, got: want });
            compared += 1;
            if (want.length > 0) nonEmpty += 1;
        }
        expect(compared).toBe(120);
        expect(nonEmpty).toBeGreaterThan(60);
    });

    it('ClubAnnouncementWriteCheck: every writer of the club, every group alone, with and without the board', async () => {
        const w = await loadWorld();
        const groups = w.groups.filter((g) => g.Current).map((g) => g.GroupID);
        const users = [...new Set(w.roles.map((r) => r.UserID))];
        for (const u of users) {
            const mine = w.roles.filter((r) => r.UserID === u);
            const coachRoleIDs = new Set(mine.filter((r) => r.Role === 'coach' || r.Role === 'team_manager').map((r) => r.ClubRoleID));
            const coachGroups = new Set(w.groupCoaches.filter((gc) => coachRoleIDs.has(gc.ClubRoleID)).map((gc) => gc.GroupID));
            const board = mine.some((r) => r.Role === 'president' || r.Role === 'secretary');
            const coach = coachRoleIDs.size > 0;
            for (const g of groups) {
                for (const toBoard of [0, 1]) {
                    await conn.query('CALL ClubAnnouncementWriteCheck(?, ?, ?, NULL, ?, ?, 0, @c, @r)', [u, clubID, 'groups', JSON.stringify([g]), toBoard]);
                    const code = Number((await rows('SELECT @c AS c'))[0]['c']);
                    const want = board ? 0 : !coach ? 117851 : (toBoard === 1 || !coachGroups.has(g)) ? 117852 : 0;
                    expect({ u, g, toBoard, code }).toEqual({ u, g, toBoard, code: want });
                }
            }
        }
    });
});
