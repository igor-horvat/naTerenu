import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';

import { addDays, fitUntilFor, intervalFor, medicalStatus } from './medicalRules';
import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';

const API_ROOT = join(__dirname, '../../../..');

/**
 * MEDICAL CERTIFICATES ON THE REAL DATABASE (task 20): the procs against their twins, on a throw-away club made INSIDE ONE
 * TRANSACTION that is rolled back (nothing stays; the procs called here open no transaction of their own):
 *   * MedicalStatusFill against medicalStatus / intervalFor for random members (two sections of 24 and 12 months, members
 *     in one, both or no group, random joining days and exams) on random days and on every boundary day -- THE INTERVAL,
 *     THE GRACE MONTH, THE STATUSES ON BOUNDARY DAYS;
 *   * WHO MAY SEE WHAT and THE LOG: the roster's icons and one member's page as the president, a coach of the group and
 *     of another group, a team manager, the treasurer, a guardian, a helper -- a log row (with the right role and
 *     subjects) for every staff read, none for a refusal, none for a guardian's own child, and the coach-who-is-a-father's
 *     own son left out of his roster's row.
 *
 *   npx jest medical.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo (common/testing/throwawayMysql.helperspec.ts); MEDICAL_DB_SEED=n repeats
 */
function rng(seed: number): () => number {
    let s = seed >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}
type Sets = Record<string, Array<Record<string, unknown>>>;

describeWithMysql('medical certificates on the real database: the status, who sees, the log', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    let clubID = 0;
    let g24 = 0;
    let g12 = 0;
    let today = '';
    const seed = Number(process.env.MEDICAL_DB_SEED ?? Date.now() % 100000);
    const rand = rng(seed);
    const int = (lo: number, hi: number): number => lo + Math.floor(rand() * (hi - lo + 1));
    const members: Array<{ id: number; joined: string | null; groups: number[]; fitUntil: string | null }> = [];
    const users: Record<string, number> = {};
    let childMember = 0;   // a G24 member whose person has a full guardian and a helper
    let sonMember = 0;     // a G24 member who is the G24 coach's own son

    const rows = async (sql: string, p: unknown[] = []): Promise<Array<Record<string, unknown>>> => (await conn.query<RowDataPacket[]>(sql, p))[0];
    const ins = async (sql: string, p: unknown[]): Promise<number> => ((await conn.query(sql, p))[0] as { insertId: number }).insertId;
    const callSets = async (sql: string, p: unknown[]): Promise<{ exit: number; sets: Sets }> => {
        const [res] = await conn.query(sql, p);
        const sets: Sets = {};
        let exit = -1;
        for (const part of res as unknown as unknown[]) {
            if (!Array.isArray(part)) continue;
            for (const row of part as Array<Record<string, unknown>>) {
                if ('exit_code' in row) { exit = Number(row['exit_code']); continue; }
                (sets[String(row['_set'] ?? '')] ??= []).push(row);
            }
        }
        return { exit, sets };
    };
    const logRows = async (): Promise<Array<Record<string, unknown>>> =>
        rows('SELECT l.`LogID`, l.`ByUserID`, l.`ByRole`, l.`Action`, l.`Context`, l.`GroupID`, l.`Subjects`, (SELECT GROUP_CONCAT(s.`MemberID` ORDER BY s.`MemberID`) FROM `SensitiveAccessSubjects` s WHERE s.`LogID` = l.`LogID`) AS `Ids` FROM `SensitiveAccessLog` l WHERE l.`ClubID` = ? ORDER BY l.`LogID`', [clubID]);

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({
            ...server().connectOptions, multipleStatements: false, dateStrings: true, charset: 'utf8mb4',
        });
        await conn.query('START TRANSACTION');
        process.stdout.write(`medical.db.spec seed ${String(seed)} (MEDICAL_DB_SEED=${String(seed)} repeats it)\n`);
        today = String((await rows("SELECT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb')) AS d"))[0]['d']);
        const stamp = String(Date.now());
        clubID = await ins('INSERT INTO `Clubs` (`Oib`, `LegalName`, `ShortName`, `Slug`, `Status`) VALUES (?, ?, ?, ?, ?)',
            [stamp.slice(-11).padStart(11, '8'), `Medical spec ${stamp}`, `Med spec ${stamp}`, `med-spec-${stamp}`, 'active']);
        const season = await ins('INSERT INTO `Seasons` (`ClubID`, `Name`, `StartDate`, `EndDate`, `IsCurrent`) VALUES (?, ?, ?, ?, 1)', [clubID, 'Spec', addDays(today, -200), addDays(today, 165)]);
        const s24 = await ins("INSERT INTO `Sections` (`ClubID`, `SportID`, `Sport`, `MedicalMonths`) VALUES (?, (SELECT `SportID` FROM `Sports` WHERE `Code` = 'ostalo'), 'Šah', 24)", [clubID]);
        const s12 = await ins("INSERT INTO `Sections` (`ClubID`, `SportID`, `Sport`, `MedicalMonths`) VALUES (?, (SELECT `SportID` FROM `Sports` WHERE `Code` = 'nogomet'), 'Nogomet', 12)", [clubID]);
        g24 = await ins("INSERT INTO `ClubGroups` (`ClubID`, `SeasonID`, `SectionID`, `Name`) VALUES (?, ?, ?, 'G24')", [clubID, season, s24]);
        g12 = await ins("INSERT INTO `ClubGroups` (`ClubID`, `SeasonID`, `SectionID`, `Name`) VALUES (?, ?, ?, 'G12')", [clubID, season, s12]);
        for (let i = 1; i <= 40; i++) {
            const joined = rand() < 0.1 ? null : addDays(today, -int(-20, 900));
            const groups = i <= 2 ? [g24] : i % 7 === 0 ? [] : i % 5 === 0 ? [g24, g12] : rand() < 0.5 ? [g24] : [g12];
            const id = await ins('INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `Surname`, `JoinedDate`, `BirthDate`) VALUES (?, ?, ?, ?, ?, ?)',
                [clubID, i, `M${String(i)}`, `Spec${String(i).padStart(2, '0')}`, joined, addDays(today, -int(3000, 9000))]);
            for (const g of groups) await ins('INSERT INTO `MemberGroups` (`MemberID`, `GroupID`, `FromDate`) VALUES (?, ?, ?)', [id, g, addDays(today, -300)]);
            const months = intervalFor(groups.map((g) => (g === g24 ? 24 : 12)), [24, 12]);
            let fitUntil: string | null = null;
            if (rand() < 0.75) {
                // an older exam, then (sometimes) the current one; the current = the latest exam day
                const exam = addDays(today, -int(0, 800));
                fitUntil = rand() < 0.2 ? addDays(exam, int(0, 200)) : fitUntilFor(exam, months);
                const older = addDays(exam, -int(1, 400));
                await ins("INSERT INTO `MedicalChecks` (`ClubID`, `MemberID`, `ExamDate`, `FitUntil`, `IntervalMonths`, `EnteredBy`, `EnteredRole`) VALUES (?, ?, ?, ?, ?, 'staff', 'secretary')",
                    [clubID, id, older, fitUntilFor(older, months), months]);
                await ins("INSERT INTO `MedicalChecks` (`ClubID`, `MemberID`, `ExamDate`, `FitUntil`, `IntervalMonths`, `EnteredBy`, `EnteredRole`) VALUES (?, ?, ?, ?, ?, 'staff', 'secretary')",
                    [clubID, id, exam, fitUntil, months]);
            }
            members.push({ id, joined, groups, fitUntil });
        }
        // the people: the president, a coach of G24, a coach of G12, a team manager of G24, the treasurer, a guardian, a helper
        const ids = (await rows('SELECT `UserID` FROM `Users` WHERE `DeletedAt` IS NULL ORDER BY `UserID` LIMIT 7')).map((r) => Number(r['UserID']));
        ['president', 'coach24', 'coach12', 'manager', 'treasurer', 'guardian', 'helper'].forEach((k, i) => { users[k] = ids[i]; });
        for (const [who, role, group] of [['president', 'president', 0], ['coach24', 'coach', g24], ['coach12', 'coach', g12], ['manager', 'team_manager', g24], ['treasurer', 'treasurer', 0]] as const) {
            const r = await ins('INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`) VALUES (?, ?, ?, ?)', [clubID, users[who], role, addDays(today, -100)]);
            if (group) await ins('INSERT INTO `GroupCoaches` (`ClubRoleID`, `GroupID`) VALUES (?, ?)', [r, group]);
        }
        childMember = members[0].id;
        const child = await ins("INSERT INTO `Persons` (`Name`, `Surname`) VALUES ('Dijete', 'Spec')", []);
        await conn.query('UPDATE `ClubMembers` SET `PersonID` = ? WHERE `MemberID` = ?', [child, childMember]);
        await ins("INSERT INTO `Guardians` (`ChildPersonID`, `AdultUserID`, `Relation`, `Level`) VALUES (?, ?, 'mother', 'full')", [child, users['guardian']]);
        await ins("INSERT INTO `Guardians` (`ChildPersonID`, `AdultUserID`, `Relation`, `Level`) VALUES (?, ?, 'grandmother', 'helper')", [child, users['helper']]);
        sonMember = members[1].id;
        const son = await ins("INSERT INTO `Persons` (`Name`, `Surname`) VALUES ('Sin', 'Spec')", []);
        await conn.query('UPDATE `ClubMembers` SET `PersonID` = ? WHERE `MemberID` = ?', [son, sonMember]);
        await ins("INSERT INTO `Guardians` (`ChildPersonID`, `AdultUserID`, `Relation`, `Level`) VALUES (?, ?, 'father', 'full')", [son, users['coach24']]);
    }, 240000);

    afterAll(async () => {
        if (conn) { await conn.query('ROLLBACK'); await conn.end(); }
        await mysqlServer?.stop();
    }, 60000);

    it('THE INTERVAL, THE GRACE MONTH, THE STATUSES: MedicalStatusFill = medicalStatus on random and boundary days', async () => {
        const days = new Set<string>([today]);
        for (let k = 0; k < 25; k++) days.add(addDays(today, int(-500, 500)));
        for (const m of members) {
            for (const d of [m.fitUntil, m.joined ? addDays(m.joined, 0) : null]) {
                if (!d) continue;
                for (const off of [-31, -30, -1, 0, 1, 30, 31, 33]) days.add(addDays(d, off));
            }
            if (days.size > 140) break;
        }
        await conn.query('CALL `MedicalMembersReset`()');
        for (const m of members) await conn.query('INSERT INTO `tmpMedMembers` (`MemberID`) VALUES (?)', [m.id]);
        let compared = 0;
        for (const day of days) {
            await conn.query('CALL `MedicalStatusFill`(?, ?)', [clubID, day]);
            const got = new Map((await rows('SELECT `MemberID`, `Months`, `Status`, `Icon`, `DaysLeft`, `DueBy`, `FitUntil` FROM `tmpMedStatus`')).map((r) => [Number(r['MemberID']), r]));
            for (const m of members) {
                const want = medicalStatus({ fitUntil: m.fitUntil, joined: m.joined }, day);
                const months = intervalFor(m.groups.map((g) => (g === g24 ? 24 : 12)), [24, 12]);
                const r = got.get(m.id) ?? {};
                expect(`${String(m.id)} ${day}: ${String(r['Months'])} ${String(r['Status'])} ${String(r['Icon'])} ${String(r['DaysLeft'])} ${String(r['DueBy'])} ${String(r['FitUntil'])}`)
                    .toBe(`${String(m.id)} ${day}: ${String(months)} ${want.status} ${want.icon} ${String(want.daysLeft)} ${String(want.dueBy)} ${String(m.fitUntil)}`);
                compared++;
            }
        }
        expect(compared).toBeGreaterThan(2000);
    });

    it('THE ROSTER: the president and the group\'s coach see it and are LOGGED once each; the others get CanSee 0 and leave no row', async () => {
        const before = (await logRows()).length;
        const g24Members = members.filter((m) => m.groups.includes(g24)).map((m) => m.id).sort((a, b) => a - b);
        const as = async (who: string, group: number) => callSets('CALL `MedicalGroupStatus`(?, ?, ?)', [users[who], group, 'no-session']);
        let r = await as('president', g24);
        expect([r.exit, Number(r.sets['my']?.[0]['CanSee']), (r.sets['members'] ?? []).map((x) => Number(x['MemberID'])).sort((a, b) => a - b)]).toEqual([0, 1, g24Members]);
        r = await as('coach24', g24);
        expect([r.exit, Number(r.sets['my']?.[0]['CanSee']), (r.sets['members'] ?? []).length]).toEqual([0, 1, g24Members.length]);
        for (const [who, group] of [['coach12', g24], ['manager', g24], ['treasurer', g24], ['treasurer', g12]] as const) {
            r = await as(who, group);
            expect(`${who}: ${String(r.exit)} ${String(r.sets['my']?.[0]['CanSee'])} ${String((r.sets['members'] ?? []).length)}`).toBe(`${who}: 0 0 0`);
        }
        r = await as('guardian', g24);
        expect(r.exit).toBe(117881);                    // no role in the club at all
        const log = (await logRows()).slice(before);
        expect(log.map((l) => `${String(l['ByUserID'])}:${String(l['ByRole'])}:${String(l['Action'])}:${String(l['Context'])}:${String(l['GroupID'])}`))
            .toEqual([`${String(users['president'])}:president:list:roster:${String(g24)}`, `${String(users['coach24'])}:coach:list:roster:${String(g24)}`]);
        // the president's row covers the whole roster; the coach's leaves out HIS OWN SON (a father's look at his child)
        expect(String(log[0]['Ids'])).toBe(g24Members.join(','));
        expect(String(log[1]['Ids'])).toBe(g24Members.filter((id) => id !== sonMember).join(','));
        expect(Number(log[1]['Subjects'])).toBe(g24Members.length - 1);
    });

    it('ONE MEMBER: staff read = a "view" row; a guardian\'s own child = no row; a helper 117872, the treasurer 117871, a team manager 117871', async () => {
        const before = (await logRows()).length;
        const get = async (who: string, member: number) => callSets('CALL `MemberMedicalGet`(?, ?, ?)', [users[who], member, 'no-session']);
        let r = await get('guardian', childMember);
        expect([r.exit, r.sets['my']?.[0]['View']]).toEqual([0, 'parent']);
        r = await get('helper', childMember);
        expect(r.exit).toBe(117872);
        r = await get('treasurer', childMember);
        expect(r.exit).toBe(117871);
        r = await get('manager', childMember);
        expect(r.exit).toBe(117871);
        r = await get('coach12', childMember);
        expect(r.exit).toBe(117871);                    // another group's coach
        r = await get('coach24', childMember);
        expect([r.exit, r.sets['my']?.[0]['View'], r.sets['my']?.[0]['Role']]).toEqual([0, 'staff', 'coach']);
        r = await get('coach24', sonMember);            // his own son: the parent's view, not logged
        expect([r.exit, r.sets['my']?.[0]['View']]).toEqual([0, 'parent']);
        r = await get('president', childMember);
        expect([r.exit, r.sets['my']?.[0]['View']]).toEqual([0, 'staff']);
        // only what a check holds: dates, the tick, who entered / confirmed
        for (const c of r.sets['checks'] ?? []) expect(Object.keys(c).filter((k) => !['_set'].includes(k)).sort()).toEqual(
            ['ChangedAt', 'ConfirmedAt', 'ConfirmedByName', 'EnteredAt', 'EnteredBy', 'EnteredByName', 'EnteredRole', 'ExamDate', 'FitUntil', 'GuardianConsent', 'IntervalMonths', 'MedicalCheckID', 'Mine', 'Shortened']);
        const log = (await logRows()).slice(before);
        expect(log.map((l) => `${String(l['ByUserID'])}:${String(l['ByRole'])}:${String(l['Action'])}:${String(l['Context'])}:${String(l['Ids'])}`)).toEqual([
            `${String(users['coach24'])}:coach:view:member:${String(childMember)}`,
            `${String(users['president'])}:president:view:member:${String(childMember)}`,
        ]);
    });

    it('THE LIST: the president all, a coach his groups, the treasurer 117871; the export is logged as "export"', async () => {
        const before = (await logRows()).length;
        let r = await callSets('CALL `ClubMedicalList`(?, ?, 0, \'\', 0, ?)', [users['president'], clubID, 'no-session']);
        expect([r.exit, (r.sets['members'] ?? []).length, Number(r.sets['counts']?.[0]['Total'])]).toEqual([0, members.length, members.length]);
        r = await callSets('CALL `ClubMedicalList`(?, ?, 0, \'expired\', 1, ?)', [users['coach12'], clubID, 'no-session']);
        const g12Members = members.filter((m) => m.groups.includes(g12));
        expect(r.exit).toBe(0);
        expect(Number(r.sets['counts']?.[0]['Total'])).toBe(g12Members.length);
        expect((r.sets['members'] ?? []).every((x) => x['Status'] === 'expired')).toBe(true);
        r = await callSets('CALL `ClubMedicalList`(?, ?, ?, \'\', 0, ?)', [users['coach12'], clubID, g24, 'no-session']);
        expect(r.exit).toBe(117881);
        r = await callSets('CALL `ClubMedicalList`(?, ?, 0, \'\', 0, ?)', [users['treasurer'], clubID, 'no-session']);
        expect(r.exit).toBe(117871);
        const log = (await logRows()).slice(before);
        expect(log.map((l) => `${String(l['ByRole'])}:${String(l['Action'])}:${String(l['Context'])}`)).toEqual(
            ['president:list:list', ...(g12Members.some((m) => medicalStatus({ fitUntil: m.fitUntil, joined: m.joined }, today).status === 'expired') ? ['coach:export:export'] : [])]);
    });
});
