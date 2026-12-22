import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';
import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';

const API_ROOT = join(__dirname, '../../../..');

import {
    addDays, backgroundRole, backgroundStatus, coachWarnings, groupHasUnder, yearsBefore, type CoachProfileFacts, type WarningGroup,
} from './backgroundRules';

/**
 * THE COACH REGISTER AND CRIMINAL-RECORD CHECKS ON THE REAL DATABASE (task 21): the procs against their twins, on a throw-away
 * club made INSIDE ONE TRANSACTION that is rolled back (nothing stays; the procs called here open no transaction of their own):
 *   * ClubMinorGroupsFill against groupHasUnder -- random groups with or without age limits, members with random birth dates
 *     (none, 18 or 16 today, a day younger), some who left;
 *   * CoachWarningsFill against coachWarnings -- random coach / team-manager roles over those groups, random profiles (the
 *     level, the register, pedagogical competences, a mentor, a licence around the 60-day line) and random checks: EACH
 *     WARNING'S CONDITION on random input;
 *   * BackgroundStatusFill against backgroundStatus -- who needs a check (by the role, the president's list, a former one) and
 *     the status (issued, the next check around the 30-day line and today, requested later);
 *   * a ban: ChildWorkBanGroupsEnforce takes the person out of the groups with minors only, ChildWorkBanAssignCheck refuses
 *     putting them back (117895); BackgroundAccess against backgroundRole with the switch off and on; SensitiveAccessLogAdd
 *     writes persons as subjects and drops the caller's own person.
 *
 *   npx jest background.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo (common/testing/throwawayMysql.helperspec.ts); BACKGROUND_DB_SEED=n repeats
 */
function rng(seed: number): () => number {
    let s = seed >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

describeWithMysql('the coach register and criminal-record checks on the real database', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    let clubID = 0;
    let today = '';
    const seed = Number(process.env.BACKGROUND_DB_SEED ?? Date.now() % 100000);
    const rand = rng(seed);
    const int = (lo: number, hi: number): number => lo + Math.floor(rand() * (hi - lo + 1));
    const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)];
    const groups: Array<{ id: number; bornFrom: string | null; bornTo: string | null; births: Array<string | null> }> = [];
    const staff: Array<{ userID: number; role: 'coach' | 'team_manager'; groupIDs: number[] }> = [];
    const profiles = new Map<number, CoachProfileFacts>();
    const checks: Array<{ id: number; userID: number; issuedOn: string | null; clear: number; nextCheckOn: string | null }> = [];
    const added = new Set<number>();
    let users: number[] = [];
    let president = 0;
    let secretary = 0;

    const rows = async (sql: string, p: unknown[] = []): Promise<Array<Record<string, unknown>>> => (await conn.query<RowDataPacket[]>(sql, p))[0];
    const ins = async (sql: string, p: unknown[]): Promise<number> => ((await conn.query(sql, p))[0] as { insertId: number }).insertId;

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({
            ...server().connectOptions, multipleStatements: false, dateStrings: true, charset: 'utf8mb4',
        });
        await conn.query('START TRANSACTION');
        process.stdout.write(`background.db.spec seed ${String(seed)} (BACKGROUND_DB_SEED=${String(seed)} repeats it)\n`);
        today = String((await rows("SELECT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb')) AS d"))[0]['d']);
        const stamp = String(Date.now());
        clubID = await ins('INSERT INTO `Clubs` (`Oib`, `LegalName`, `ShortName`, `Slug`, `Status`) VALUES (?, ?, ?, ?, ?)',
            [stamp.slice(-11).padStart(11, '7'), `Background spec ${stamp}`, `Bg spec ${stamp}`, `bg-spec-${stamp}`, 'active']);
        const season = await ins('INSERT INTO `Seasons` (`ClubID`, `Name`, `StartDate`, `EndDate`, `IsCurrent`) VALUES (?, ?, ?, ?, 1)', [clubID, 'Spec', addDays(today, -200), addDays(today, 165)]);
        const section = await ins("INSERT INTO `Sections` (`ClubID`, `SportID`, `Sport`, `MedicalMonths`) VALUES (?, (SELECT `SportID` FROM `Sports` WHERE `Code` = 'nogomet'), 'Nogomet', 12)", [clubID]);
        // the groups: no limits, a minors' band, an adults' band, only "born from"; members around the 16 / 18 lines, some left
        const edge = [yearsBefore(today, 18), addDays(yearsBefore(today, 18), 1), yearsBefore(today, 16), addDays(yearsBefore(today, 16), 1)];
        let no = 0;
        for (let g = 0; g < 9; g++) {
            const kind = pick(['none', 'minors', 'adults', 'from'] as const);
            const bornFrom = kind === 'minors' ? yearsBefore(today, 12) : kind === 'from' ? '1990-01-01' : null;
            const bornTo = kind === 'minors' ? yearsBefore(today, 10) : kind === 'adults' ? yearsBefore(today, 19) : null;
            const id = await ins('INSERT INTO `ClubGroups` (`ClubID`, `SeasonID`, `SectionID`, `Name`, `BornFrom`, `BornTo`) VALUES (?, ?, ?, ?, ?, ?)',
                [clubID, season, section, `G${String(g)}`, bornFrom, bornTo]);
            const births: Array<string | null> = [];
            for (let m = int(0, 5); m > 0; m--) {
                const birth = rand() < 0.1 ? null : rand() < 0.3 ? pick(edge) : addDays(today, -int(365 * 6, 365 * 40));
                const left = rand() < 0.1;
                const mid = await ins('INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `Surname`, `BirthDate`, `LeftDate`) VALUES (?, ?, ?, ?, ?, ?)',
                    [clubID, ++no, 'M', `Spec${String(no)}`, birth, left ? addDays(today, -3) : null]);
                await ins('INSERT INTO `MemberGroups` (`MemberID`, `GroupID`, `FromDate`) VALUES (?, ?, ?)', [mid, id, addDays(today, -100)]);
                if (!left) births.push(birth);
            }
            groups.push({ id, bornFrom, bornTo, births });
        }
        // the people: existing accounts (no other data of theirs is touched); a president and a secretary, then the staff
        users = (await rows('SELECT `UserID` FROM `Users` WHERE `DeletedAt` IS NULL ORDER BY `UserID` LIMIT 12')).map((r) => Number(r['UserID']));
        [president, secretary] = users;
        await ins("INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`) VALUES (?, ?, 'president', ?)", [clubID, president, addDays(today, -100)]);
        await ins("INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`) VALUES (?, ?, 'secretary', ?)", [clubID, secretary, addDays(today, -100)]);
        for (const userID of users.slice(2)) {
            for (const role of (rand() < 0.2 ? ['coach', 'team_manager'] : [pick(['coach', 'coach', 'team_manager'] as const)]) as Array<'coach' | 'team_manager'>) {
                const groupIDs = [...new Set(Array.from({ length: int(0, 3) }, () => pick(groups).id))];
                const r = await ins('INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`) VALUES (?, ?, ?, ?)', [clubID, userID, role, addDays(today, -100)]);
                for (const g of groupIDs) await ins('INSERT INTO `GroupCoaches` (`ClubRoleID`, `GroupID`) VALUES (?, ?)', [r, g]);
                staff.push({ userID, role, groupIDs });
            }
            if (rand() < 0.8) {
                const p: CoachProfileFacts = {
                    level: rand() < 0.15 ? null : rand() < 0.5 ? 1 : int(2, 5), inRegister: pick([null, 0, 1, 1]), pedagogical: rand() < 0.4 ? 1 : 0,
                    mentorLevel: rand() < 0.5 ? null : int(1, 5), licenceValidUntil: rand() < 0.3 ? null : addDays(today, int(-30, 120)),
                };
                if (rand() < 0.3) p.licenceValidUntil = addDays(today, pick([59, 60, 61, 0, -1]));
                await ins('INSERT INTO `CoachProfiles` (`ClubID`, `UserID`, `Level`, `InRegister`, `Pedagogical`, `MentorLevel`, `LicenceValidUntil`) VALUES (?, ?, ?, ?, ?, ?, ?)',
                    [clubID, userID, p.level, p.inRegister, p.pedagogical, p.mentorLevel, p.licenceValidUntil]);
                profiles.set(userID, p);
            }
            // checks: none, an issued one around the 30-day line or today, a later request
            const issued = rand() < 0.6;
            if (issued) {
                const nextCheckOn = rand() < 0.15 ? null : addDays(today, pick([31, 30, 1, 0, -1, int(-100, 300)]));
                const id = await ins("INSERT INTO `BackgroundChecks` (`ClubID`, `UserID`, `ConsentOn`, `RequestedOn`, `IssuedOn`, `Clear`, `NextCheckOn`, `EnteredRole`) VALUES (?, ?, ?, ?, ?, 1, ?, 'president')",
                    [clubID, userID, addDays(today, -400), addDays(today, -399), addDays(today, -int(1, 390)), nextCheckOn]);
                checks.push({ id, userID, issuedOn: 'x', clear: 1, nextCheckOn });
            }
            if (rand() < 0.3) {
                const id = await ins("INSERT INTO `BackgroundChecks` (`ClubID`, `UserID`, `ConsentOn`, `RequestedOn`, `EnteredRole`) VALUES (?, ?, ?, ?, 'president')",
                    [clubID, userID, addDays(today, -5), rand() < 0.5 ? addDays(today, -4) : null]);
                checks.push({ id, userID, issuedOn: null, clear: 0, nextCheckOn: null });
            }
        }
        // the president's list: a member's guardian-to-be account (any account will do here) and one of the staff
        for (const userID of [users[2], users[users.length - 1]]) {
            await ins("INSERT INTO `BackgroundAdded` (`ClubID`, `UserID`, `Kind`) VALUES (?, ?, 'driver')", [clubID, userID]);
            added.add(userID);
        }
    }, 240000);
    afterAll(async () => {
        if (conn) { await conn.query('ROLLBACK'); await conn.end(); }
        await mysqlServer?.stop();
    }, 60000);

    const minors = (g: typeof groups[number]) => groupHasUnder({ bornFrom: g.bornFrom, bornTo: g.bornTo, memberBirths: g.births }, today, 18);
    const under16 = (g: typeof groups[number]) => groupHasUnder({ bornFrom: g.bornFrom, bornTo: g.bornTo, memberBirths: g.births }, today, 16);

    it('ClubMinorGroupsFill = groupHasUnder (18 and 16) for every group', async () => {
        await conn.query('CALL `ClubMinorGroupsFill`(?, ?)', [clubID, today]);
        const got = (await rows('SELECT `GroupID`, `Minors`, `Under16` FROM `tmpMinorGroups` ORDER BY `GroupID`')).map((r) => `${String(r['GroupID'])}:${String(r['Minors'])}${String(r['Under16'])}`);
        expect(got).toEqual(groups.map((g) => `${g.id}:${minors(g) ? 1 : 0}${under16(g) ? 1 : 0}`));
    });

    it('CoachWarningsFill = coachWarnings: each warning\'s condition on random rosters, profiles, licences and checks', async () => {
        await conn.query('CALL `CoachWarningsFill`(?, ?)', [clubID, today]);
        const got = (await rows('SELECT `Kind`, `UserID`, `GroupID`, `DaysLeft`, `Unknown` FROM `tmpCoachWarnings`'))
            .map((r) => `${String(r['Kind'])}:${String(r['UserID'])}:${String(r['GroupID'])}:${r['DaysLeft'] === null ? '-' : String(r['DaysLeft'])}:${String(r['Unknown'])}`).sort();
        const wg: WarningGroup[] = groups.map((g) => ({
            groupID: g.id, minors: minors(g), under16: under16(g),
            staff: staff.filter((s) => s.groupIDs.includes(g.id)).map((s) => ({ userID: s.userID, role: s.role })),
        }));
        const current = (u: number) => checks.some((c) => c.userID === u && c.clear === 1 && c.issuedOn !== null && (c.nextCheckOn === null || c.nextCheckOn >= today));
        const want = coachWarnings(wg, profiles, current, today)
            .map((w) => `${w.kind}:${w.userID}:${w.groupID}:${w.daysLeft === null ? '-' : String(w.daysLeft)}:${w.unknown ? 1 : 0}`).sort();
        expect(got).toEqual(want);
        expect(want.length).toBeGreaterThan(0);
    });

    it('BackgroundStatusFill = backgroundStatus: who needs a check, and where each stands', async () => {
        await conn.query('CALL `BackgroundStatusFill`(?, ?)', [clubID, today]);
        const got = (await rows('SELECT `UserID`, `Why`, `Status` FROM `tmpBgStatus` ORDER BY `UserID`')).map((r) => `${String(r['UserID'])}:${String(r['Why'])}:${String(r['Status'])}`);
        const minorGroups = new Set(groups.filter(minors).map((g) => g.id));
        const want: string[] = [];
        for (const userID of [...new Set([...staff.map((s) => s.userID), ...added, ...checks.map((c) => c.userID)])].sort((a, b) => a - b)) {
            const onMinors = staff.filter((s) => s.userID === userID && s.groupIDs.some((g) => minorGroups.has(g)));
            const why = onMinors.length ? (onMinors.some((s) => s.role === 'coach') ? 'coach' : 'team_manager') : added.has(userID) ? 'added' : checks.some((c) => c.userID === userID) ? 'former' : null;
            if (!why) continue;
            const mine = checks.filter((c) => c.userID === userID);
            const issued = mine.filter((c) => c.issuedOn !== null).sort((a, b) => b.id - a.id)[0];
            const pending = mine.some((c) => c.issuedOn === null && c.id > (issued?.id ?? 0));
            want.push(`${userID}:${why}:${backgroundStatus({ nextCheckOn: issued?.nextCheckOn ?? null, hasIssued: Boolean(issued), pending }, today).status}`);
        }
        expect(got).toEqual(want);
    });

    it('a ban: out of the groups WITH MINORS only (the roster\'s net), and nobody puts the person back (117895)', async () => {
        const target = staff.find((s) => s.groupIDs.length > 0) ?? staff[0];
        const minorGroups = new Set(groups.filter(minors).map((g) => g.id));
        await ins("INSERT INTO `ChildWorkBans` (`ClubID`, `UserID`, `PersonName`, `Kind`, `FromDate`) VALUES (?, ?, 'Spec', 'pending', ?)", [clubID, target.userID, today]);
        await conn.query('CALL `ChildWorkBanGroupsEnforce`(?)', [clubID]);
        const left = (await rows('SELECT DISTINCT gc.`GroupID` FROM `GroupCoaches` gc INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID` WHERE r.`ClubID` = ? AND r.`UserID` = ? ORDER BY gc.`GroupID`',
            [clubID, target.userID])).map((r) => Number(r['GroupID']));
        const theirs = [...new Set(staff.filter((s) => s.userID === target.userID).flatMap((s) => s.groupIDs))].sort((a, b) => a - b);
        expect(left).toEqual(theirs.filter((g) => !minorGroups.has(g)));
        for (const g of groups) {
            await conn.query('DROP TEMPORARY TABLE IF EXISTS `tmpBanAssign`');
            await conn.query('CREATE TEMPORARY TABLE `tmpBanAssign` (`UserID` INT UNSIGNED NOT NULL, `GroupID` INT UNSIGNED NOT NULL, PRIMARY KEY (`UserID`, `GroupID`)) ENGINE=MEMORY');
            await conn.query('INSERT INTO `tmpBanAssign` VALUES (?, ?)', [target.userID, g.id]);
            await conn.query('CALL `ChildWorkBanAssignCheck`(?, @bgcode)', [clubID]);
            const code = Number((await rows('SELECT @bgcode AS c'))[0]['c']);
            expect(`${g.id}:${code}`).toBe(`${g.id}:${minorGroups.has(g.id) ? 117895 : 0}`);
        }
    });

    it('BackgroundAccess = backgroundRole: the president; the secretary only with the switch; the staff "not found"', async () => {
        const ask = async (userID: number) => {
            await conn.query('CALL `BackgroundAccess`(?, ?, @c, @r, @p, @w)', [userID, clubID]);
            const r = (await rows('SELECT @c AS c, @r AS r'))[0];
            return `${String(r['c'])}:${String(r['r'] ?? '')}`;
        };
        for (const on of [0, 1]) {
            await conn.query('UPDATE `Clubs` SET `SecretarySeesBackground` = ? WHERE `ClubID` = ?', [on, clubID]);
            for (const userID of [president, secretary, staff[0].userID]) {
                const want = backgroundRole({ hasRole: true, president: userID === president, secretary: userID === secretary, secretarySees: on === 1 });
                expect(await ask(userID)).toBe(`${want.code}:${want.role}`);
            }
        }
    });

    it('SensitiveAccessLogAdd: persons as the subjects (MemberID NULL), the caller\'s own person dropped, nothing when none is left', async () => {
        const persons = (await rows('SELECT `PersonID`, `UserID` FROM `Persons` WHERE `UserID` IN (?, ?)', [president, staff[0].userID]));
        const own = persons.find((p) => Number(p['UserID']) === president);
        const other = persons.find((p) => Number(p['UserID']) === staff[0].userID);
        expect(own && other).toBeTruthy();
        const count = async () => Number((await rows('SELECT COUNT(*) AS n FROM `SensitiveAccessLog` WHERE `ClubID` = ?', [clubID]))[0]['n']);
        await conn.query('CALL `SensitiveSubjectsReset`()');
        await conn.query('INSERT INTO `tmpSensPersons` (`PersonID`) VALUES (?)', [own?.['PersonID']]);
        await conn.query("CALL `SensitiveAccessLogAdd`(?, ?, 'president', 'background', 'view', 'person', NULL, NULL, NULL, '')", [clubID, president]);
        expect(await count()).toBe(0);
        await conn.query('CALL `SensitiveSubjectsReset`()');
        await conn.query('INSERT INTO `tmpSensPersons` (`PersonID`) VALUES (?), (?)', [own?.['PersonID'], other?.['PersonID']]);
        await conn.query("CALL `SensitiveAccessLogAdd`(?, ?, 'president', 'background', 'list', 'list', NULL, NULL, NULL, '')", [clubID, president]);
        const log = (await rows('SELECT l.`Subjects`, s.`MemberID`, s.`PersonID` FROM `SensitiveAccessLog` l INNER JOIN `SensitiveAccessSubjects` s ON s.`LogID` = l.`LogID` WHERE l.`ClubID` = ?', [clubID]));
        expect(log.map((r) => `${String(r['Subjects'])}:${String(r['MemberID'])}:${String(r['PersonID'])}`)).toEqual([`1:null:${String(other?.['PersonID'])}`]);
    });
});
