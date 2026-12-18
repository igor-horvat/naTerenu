import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { execFileSync, spawnSync } from 'child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import { MedicalCheckDto, MedicalListQuery, SensitiveLogQuery } from './dto';
import { medicalGrid } from './medicalExport';
import {
    MEDICAL_DEFAULT_MONTHS, MEDICAL_EXPIRING_DAYS, addDays, addMonths, daysBetween, digestText, dueByFor, examDateAllowed, fitUntilAllowed,
    fitUntilFor, intervalFor, logSubjects, medicalStaffRole, medicalStatus, memberMedicalAccess, minorAt, mondayOf, parentMayEdit, reminderStepFor,
} from './medicalRules';

/**
 * MEDICAL CERTIFICATES AND THE SENSITIVE-DATA LOG (task 20; PLAN §4.11, §5.8): the rules as pure functions -- THE INTERVAL
 * AND THE GRACE MONTH, THE STATUSES ON BOUNDARY DAYS, WHO MAY SEE WHAT, A LOG ROW FOR EVERY STAFF READ AND NONE FOR A
 * GUARDIAN'S OWN CHILD -- and the procs HELD TO THEM by reading their SQL (no database here: medical.db.spec.ts runs the
 * procs against the twins on the local database; bin/e2eTask20.sh the whole flow through the API). It also RUNS
 * bin/CheckSensitiveProcs.sh, and once more on a copy with one proc broken on purpose.
 */
const API = join(__dirname, '../../../..');
const strip = (sql: string): string => sql.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
const raw = (dir: string, name: string): string => readFileSync(join(API, 'mysql/proc', dir, `${name}.sql`), 'utf8');
const proc = (dir: string, name: string): string => strip(raw(dir, name));
const med = (name: string): string => proc('Medical', name);
const medicalProcs = (): string[] => readdirSync(join(API, 'mysql/proc/Medical')).filter((f) => f.endsWith('.sql')).map((f) => f.replace(/\.sql$/, ''));
interface VErr { constraints?: Record<string, string>; children?: VErr[] }
const flat = (e: VErr): string[] => [...Object.values(e.constraints ?? {}), ...(e.children ?? []).flatMap(flat)];
const codes = (o: object): string[] => (validateSync(o) as VErr[]).flatMap(flat);

describe('THE INTERVAL AND THE GRACE MONTH (PLAN §4.11 steps 1-3)', () => {
    it('the interval: the shortest of the member\'s current sections, else the club\'s shortest, else 12 months', () => {
        expect(intervalFor([24], [])).toBe(24);
        expect(intervalFor([24, 12], [24])).toBe(12);
        expect(intervalFor([], [24, 6])).toBe(6);
        expect(intervalFor([], [])).toBe(MEDICAL_DEFAULT_MONTHS);
        expect(MEDICAL_DEFAULT_MONTHS).toBe(12);
        const fill = med('MedicalStatusFill');
        expect(fill).toMatch(/SELECT MIN\(s\.`MedicalMonths`\) FROM `MemberGroups` mg[\s\S]+?`IsCurrent` = 1[\s\S]+?mg\.`ToDate` IS NULL\),\s+IFNULL\(\(SELECT MIN\(s\.`MedicalMonths`\) FROM `Sections` s WHERE s\.`ClubID` = t\.`ClubID` AND s\.`Active` = 1\), 12\)\)/);
    });
    it('"fit until" = the exam day + the interval - 1 day (MySQL\'s month arithmetic: the last day of a shorter month)', () => {
        expect(fitUntilFor('2026-03-15', 12)).toBe('2027-03-14');
        expect(fitUntilFor('2026-03-15', 24)).toBe('2028-03-14');
        expect(fitUntilFor('2026-01-01', 12)).toBe('2026-12-31');
        expect(fitUntilFor('2027-02-28', 12)).toBe('2028-02-27');
        expect(fitUntilFor('2028-02-29', 12)).toBe('2029-02-27'); // 2029-02-28 (no 29th) - 1 day
        expect(fitUntilFor('2026-01-31', 1)).toBe('2026-02-27');
        expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
        expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
        expect(addMonths('2026-03-15', -14)).toBe('2025-01-15');
        expect(med('MedicalCheckSave')).toMatch(/SET myauto = DATE_SUB\(DATE_ADD\(_ExamDate, INTERVAL mymonths MONTH\), INTERVAL 1 DAY\)/);
    });
    it('it may be SHORTENED, never lengthened; the exam not in the future, at most 5 years back', () => {
        expect(fitUntilAllowed('2026-03-15', '2027-03-14', 12)).toBe(true);
        expect(fitUntilAllowed('2026-03-15', '2026-09-30', 12)).toBe(true);
        expect(fitUntilAllowed('2026-03-15', '2027-03-15', 12)).toBe(false);
        expect(fitUntilAllowed('2026-03-15', '2026-03-14', 12)).toBe(false);
        expect(examDateAllowed('2026-11-13', '2026-11-13')).toBe(true);
        expect(examDateAllowed('2026-11-14', '2026-11-13')).toBe(false);
        expect(examDateAllowed('2021-11-13', '2026-11-13')).toBe(true);
        expect(examDateAllowed('2021-11-12', '2026-11-13')).toBe(false);
        const save = med('MedicalCheckSave');
        expect(save).toMatch(/IF myfit < _ExamDate OR myfit > myauto THEN\s+SELECT 117874/);
        expect(save).toMatch(/_ExamDate > mytoday OR _ExamDate < DATE_SUB\(mytoday, INTERVAL 5 YEAR\) THEN\s+SELECT 117873/);
    });
    it('A NEW MEMBER has one month from the joining day ("potrebna do ..."); no joining day = no grace', () => {
        expect(dueByFor('2026-11-13')).toBe('2026-12-13');
        expect(dueByFor('2026-01-31')).toBe('2026-02-28');
        expect(dueByFor(null)).toBeNull();
        expect(med('MedicalStatusFill')).toMatch(/SET t\.`DueBy` = DATE_ADD\(m\.`JoinedDate`, INTERVAL 1 MONTH\)\s+WHERE t\.`CheckID` IS NULL AND m\.`JoinedDate` IS NOT NULL/);
    });
    it('the guardian\'s consent tick is a minor\'s (at the exam; no birth date = a minor), NULL for an adult', () => {
        expect(minorAt('2010-05-05', '2028-05-04')).toBe(true);
        expect(minorAt('2010-05-05', '2028-05-05')).toBe(false);
        expect(minorAt(null, '2026-11-13')).toBe(true);
        expect(med('MedicalCheckSave')).toMatch(/SET myminor = IF\(mybirth IS NULL OR DATE_ADD\(mybirth, INTERVAL 18 YEAR\) > _ExamDate, 1, 0\)/);
        expect(med('MedicalCheckSave')).toMatch(/IF\(myminor = 1, myconsent, NULL\)/);
    });
});

describe('THE STATUSES ON BOUNDARY DAYS (MedicalStatusFill\'s twin)', () => {
    const asOf = '2026-11-13';
    const at = (fitUntil: string | null, joined: string | null = null) => medicalStatus({ fitUntil, joined }, asOf);
    it('valid / expiring within 30 days / expired, counted from "fit until" (its last valid day)', () => {
        expect(MEDICAL_EXPIRING_DAYS).toBe(30);
        expect(at(addDays(asOf, 31))).toMatchObject({ status: 'valid', icon: 'ok', daysLeft: 31 });
        expect(at(addDays(asOf, 30))).toMatchObject({ status: 'expiring', icon: 'warn', daysLeft: 30 });
        expect(at(addDays(asOf, 1))).toMatchObject({ status: 'expiring', icon: 'warn', daysLeft: 1 });
        expect(at(asOf)).toMatchObject({ status: 'expiring', icon: 'warn', daysLeft: 0 });          // the last valid day
        expect(at(addDays(asOf, -1))).toMatchObject({ status: 'expired', icon: 'bad', daysLeft: -1 }); // the day after
        expect(at(addDays(asOf, -400))).toMatchObject({ status: 'expired', icon: 'bad' });
    });
    it('missing: warn while the grace month runs (the due day included), bad after it or with no joining day', () => {
        expect(at(null, '2026-10-13')).toMatchObject({ status: 'missing', icon: 'warn', dueBy: '2026-11-13', daysLeft: 0 });
        expect(at(null, '2026-10-12')).toMatchObject({ status: 'missing', icon: 'bad', dueBy: '2026-11-12', daysLeft: -1 });
        expect(at(null, '2026-11-13')).toMatchObject({ status: 'missing', icon: 'warn', dueBy: '2026-12-13' });
        expect(at(null, null)).toMatchObject({ status: 'missing', icon: 'bad', dueBy: null, daysLeft: null });
    });
    it('the SQL says the same', () => {
        const fill = med('MedicalStatusFill');
        expect(fill).toMatch(/t\.`DaysLeft` = DATEDIFF\(c\.`FitUntil`, myasof\)/);
        expect(fill).toMatch(/SET t\.`Status` = IF\(t\.`DaysLeft` < 0, 'expired', IF\(t\.`DaysLeft` <= 30, 'expiring', 'valid'\)\),\s+t\.`Icon` = IF\(t\.`DaysLeft` < 0, 'bad', IF\(t\.`DaysLeft` <= 30, 'warn', 'ok'\)\)/);
        expect(fill).toMatch(/t\.`Icon` = IF\(t\.`DueBy` IS NOT NULL AND t\.`DueBy` >= myasof, 'warn', 'bad'\)/);
        // the CURRENT check is the latest exam, then the highest id
        expect(fill).toMatch(/ORDER BY c\.`ExamDate` DESC, c\.`MedicalCheckID` DESC LIMIT 1/);
        expect(fill).toMatch(/`Unconfirmed` = IF\(c\.`EnteredBy` <> 'staff' AND c\.`ConfirmedAt` IS NULL, 1, 0\)/);
    });
});

describe('THE REMINDERS (the daily step `medical`): 30 and 7 days before and on the day, once each; the weekly digest', () => {
    it('reminderStepFor on its boundaries', () => {
        expect([31, 30, 8, 7, 1, 0, -3, -4].map(reminderStepFor)).toEqual([null, 'd30', 'd30', 'd7', 'd7', 'd0', 'd0', null]);
        expect(reminderStepFor(null)).toBeNull();
        const run = med('MedicalRemindersRun');
        expect(run).toMatch(/CASE WHEN t\.`DaysLeft` BETWEEN 8 AND 30 THEN 'd30' WHEN t\.`DaysLeft` BETWEEN 1 AND 7 THEN 'd7' ELSE 'd0' END/);
        expect(run).toMatch(/t\.`DaysLeft` BETWEEN -3 AND 30/);
    });
    it('only ACTIVE clubs (nothing in setup); the member\'s own account and FULL guardians -- never a helper; once per step', () => {
        const run = med('MedicalRemindersRun');
        expect(run).toMatch(/INNER JOIN `Clubs` c ON c\.`ClubID` = m\.`ClubID` AND c\.`Status` = 'active'/);
        expect(run).toMatch(/g\.`EndedAt` IS NULL AND g\.`Level` = 'full'/);
        expect(run).not.toMatch(/`Level` = 'helper'/);
        expect(run).toMatch(/DELETE s FROM `tmpMedSend` s INNER JOIN `MedicalReminders` r ON r\.`Kind` = s\.`Kind`/);
        expect(readFileSync(join(API, 'mysql/tables/288_MedicalReminders.sql'), 'utf8')).toMatch(/UNIQUE KEY `UK_MedicalReminders_Once` \(`Kind`, `ClubID`, `MemberID`, `UserID`, `ForDate`\)/);
    });
    it('the digest: once per ISO week, the secretaries (else the presidents) and each coach, counts only', () => {
        expect(mondayOf('2026-11-13')).toBe('2026-11-09');
        expect(mondayOf('2026-11-09')).toBe('2026-11-09');
        expect(mondayOf('2026-11-15')).toBe('2026-11-09');
        const run = med('MedicalRemindersRun');
        expect(run).toMatch(/SET mymonday = myday - INTERVAL WEEKDAY\(myday\) DAY/);
        expect(run).toMatch(/r\.`Role` = 'president'\s+AND NOT EXISTS \(SELECT 1 FROM `ClubRoles` r2 WHERE r2\.`ClubID` = r\.`ClubID` AND r2\.`Active` = 1 AND r2\.`Role` = 'secretary'\)/);
        expect(digestText({ clubName: 'NK Primjer', asCoach: true, expiring: 3, expired: 1, missing: 0, unconfirmed: 0 }, 'hr'))
            .toBe('Liječničke svjedodžbe – NK Primjer (vaše grupe): uskoro istječe 3, istekla 1.');
        expect(digestText({ clubName: 'NK Primjer', asCoach: false, expiring: 0, expired: 0, missing: 0, unconfirmed: 0 }, 'hr')).toBeNull();
        expect(run).toMatch(/CONCAT\('uskoro istječe ', d\.`Expiring`\)/);
    });
});

describe('WHO MAY SEE WHAT (PLAN §2.1, §4.11 "Who")', () => {
    it('as staff: the president, the secretary, a coach -- never the treasurer, never a team manager', () => {
        expect(medicalStaffRole({ president: true, treasurer: true })).toBe('president');
        expect(medicalStaffRole({ secretary: true, coach: true })).toBe('secretary');
        expect(medicalStaffRole({ coach: true })).toBe('coach');
        expect(medicalStaffRole({ treasurer: true })).toBe('');
        expect(medicalStaffRole({ teamManager: true })).toBe('');
        const s = med('MedicalStaffAccess');
        expect(s).toMatch(/IF mypres = 1 THEN\s+SET _Role = 'president';\s+ELSEIF mysec = 1 THEN\s+SET _Role = 'secretary';\s+ELSEIF mycoach = 1 THEN\s+SET _Role = 'coach';/);
        expect(s).toMatch(/r\.`Role` = 'coach';/);
        expect(s).not.toMatch(/team_manager/);
        expect(med('MedicalVisibleFill')).toMatch(/WHERE mg\.`ToDate` IS NULL/);
    });
    it('one member: own / full first (not in setup), then staff; a helper 117872, a role without the right 117871, else 117501 -- all 403s', () => {
        const base = { clubStatus: 'active', staffRole: '' as const, hasRole: false, inCoachGroups: false };
        expect(memberMedicalAccess({ ...base, level: 'full' })).toEqual({ code: 0, view: 'parent', role: 'guardian' });
        expect(memberMedicalAccess({ ...base, level: 'own' })).toEqual({ code: 0, view: 'parent', role: 'self' });
        expect(memberMedicalAccess({ ...base, level: 'full', clubStatus: 'setup' }).code).toBe(117501);
        expect(memberMedicalAccess({ ...base, level: 'helper' }).code).toBe(117872);
        expect(memberMedicalAccess({ ...base, level: '', hasRole: true }).code).toBe(117871);
        expect(memberMedicalAccess({ ...base, level: '', hasRole: true, staffRole: 'coach', inCoachGroups: false }).code).toBe(117871);
        expect(memberMedicalAccess({ ...base, level: '', hasRole: true, staffRole: 'coach', inCoachGroups: true })).toEqual({ code: 0, view: 'staff', role: 'coach' });
        expect(memberMedicalAccess({ ...base, level: 'helper', hasRole: true, staffRole: 'secretary' })).toEqual({ code: 0, view: 'staff', role: 'secretary' });
        expect(memberMedicalAccess({ ...base, level: '' }).code).toBe(117501);
        const a = med('MedicalMemberAccess');
        expect(a.indexOf('CALL `MemberAccessCheck`')).toBeLessThan(a.indexOf('CALL `MedicalStaffAccess`'));
        expect(a).toMatch(/IF mylevel IN \('own', 'full'\) AND mymc = _ClubID AND mystatus IN \('active', 'paused'\) THEN/);
        expect(a).toMatch(/SET _Code = IF\(mylevel = 'helper', 117872, IF\(myhasrole = 1, 117871, 117501\)\)/);
        for (const c of [117501, 117871, 117872, 117875, 117878, 117881, 117882]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(true);
    });
    it('a parent changes / deletes only their OWN UNCONFIRMED entry; staff confirm', () => {
        expect(parentMayEdit({ enteredBy: 'guardian', enteredByUserID: 7, confirmedAt: null }, 7)).toBe(true);
        expect(parentMayEdit({ enteredBy: 'guardian', enteredByUserID: 7, confirmedAt: '2026-11-13' }, 7)).toBe(false);
        expect(parentMayEdit({ enteredBy: 'guardian', enteredByUserID: 8, confirmedAt: null }, 7)).toBe(false);
        expect(parentMayEdit({ enteredBy: 'staff', enteredByUserID: 7, confirmedAt: null }, 7)).toBe(false);
        for (const p of ['MedicalCheckSave', 'MedicalCheckDelete']) {
            expect(med(p)).toMatch(/IF myview = 'parent' AND \(myentered = 'staff' OR NOT \(myenteredby <=> _UserID\) OR myconfirmed IS NOT NULL\) THEN\s+SELECT 117876/);
        }
        expect(med('MedicalCheckConfirm')).toMatch(/IF myview <> 'staff' THEN\s+SELECT 117876/);
        // a staff save is confirmed by its writer; a parent's is not
        expect(med('MedicalCheckSave')).toMatch(/IF\(myview = 'staff', _UserID, NULL\), IF\(myview = 'staff', myname, ''\), IF\(myview = 'staff', NOW\(\), NULL\)/);
    });
    it('the roster and the occurrence: a role without medical rights gets CanSee 0 and no row (and no log)', () => {
        for (const p of ['MedicalGroupStatus', 'MedicalEventStatus']) {
            const s = med(p);
            const refuse = s.indexOf("SELECT 'my' AS _set, 0 AS `CanSee`");
            expect(refuse).toBeGreaterThan(0);
            expect(refuse).toBeLessThan(s.indexOf('CALL `SensitiveAccessLogAdd`'));
        }
    });
    it('no medical proc hands out an OIB, an e-mail, a phone or an address (the daily step reads the RECEIVER\'s own e-mail only)', () => {
        const contact = /`(OibEnc|OibHash|Email|Phone|Address|PostalCode|City)`/;
        for (const p of medicalProcs().filter((x) => x !== 'MedicalRemindersRun')) expect(`${p}: ${contact.test(med(p)) ? 'leaks' : 'clean'}`).toBe(`${p}: clean`);
        const run = med('MedicalRemindersRun');
        expect(run).not.toMatch(/`(OibEnc|OibHash|Phone|Address|PostalCode|City)`/);
        expect([...run.matchAll(/(\w+)\.`Email`/g)].map((m) => m[1])).toEqual(['u', 'u', 'u', 'u']);
        expect(run).toMatch(/INNER JOIN `Users` u ON u\.`UserID` = s\.`UserID`/);
    });
});

describe('THE SENSITIVE-DATA LOG (PLAN §5.8): written by the procs, for every staff read, never for a guardian\'s own child', () => {
    it('SensitiveAccessLogAdd drops the caller\'s own record and own children (full), and writes nothing when none is left', () => {
        expect(logSubjects([1, 2, 3, 3], [2])).toEqual([1, 3]);
        expect(logSubjects([2], [2])).toEqual([]);
        const add = med('SensitiveAccessLogAdd');
        expect(add).toMatch(/WHERE p\.`UserID` = _UserID\s+OR EXISTS \(SELECT 1 FROM `Guardians` g WHERE g\.`ChildPersonID` = p\.`PersonID` AND g\.`AdultUserID` = _UserID\s+AND g\.`EndedAt` IS NULL AND g\.`Level` = 'full'\)/);
        expect(add).toMatch(/IF mycount = 0 THEN\s+LEAVE MyProc;/);
        expect(add).toMatch(/FROM `UserSessions` us WHERE us\.`Jti` = IFNULL\(_Session, ''\)/);
        expect(add).not.toMatch(/START TRANSACTION|COMMIT/);
    });
    it('every staff read and write logs BEFORE it answers (one row per call: a list is one row)', () => {
        const order = (p: string, firstAnswer: RegExp) => {
            const s = med(p);
            const log = s.indexOf('CALL `SensitiveAccessLogAdd`');
            const answer = s.search(firstAnswer);
            return `${p}: ${log > 0 && log < answer ? 'logs first' : 'answers first'}`;
        };
        expect(order('MedicalGroupStatus', /SELECT 'my' AS _set, 1 AS `CanSee`/)).toBe('MedicalGroupStatus: logs first');
        expect(order('MedicalEventStatus', /SELECT 'my' AS _set, 1 AS `CanSee`/)).toBe('MedicalEventStatus: logs first');
        expect(order('MemberMedicalGet', /CALL `MemberMedicalSets`/)).toBe('MemberMedicalGet: logs first');
        expect(order('ClubMedicalList', /SELECT 'members' AS _set/)).toBe('ClubMedicalList: logs first');
        for (const p of ['MedicalCheckSave', 'MedicalCheckConfirm', 'MedicalCheckDelete']) expect(order(p, /COMMIT;/)).toBe(`${p}: logs first`);
        for (const p of ['MedicalGroupStatus', 'MedicalEventStatus', 'MemberMedicalGet', 'ClubMedicalList', 'MedicalCheckSave', 'MedicalCheckConfirm', 'MedicalCheckDelete']) {
            expect(med(p).match(/CALL `SensitiveAccessLogAdd`/g)?.length).toBe(1);
        }
    });
    it('the right action and context per proc; a parent\'s read or write is not logged', () => {
        expect(med('MedicalGroupStatus')).toMatch(/'medical', 'list', 'roster', _GroupID/);
        expect(med('MedicalEventStatus')).toMatch(/'medical', 'list', 'occurrence', NULL, _EventID, _OccurDate/);
        expect(med('MemberMedicalGet')).toMatch(/IF myview = 'staff' THEN[\s\S]+?'medical', 'view', 'member'/);
        expect(med('MedicalCheckSave')).toMatch(/IF myview = 'staff' THEN[\s\S]+?'medical', IF\(mycreated = 1, 'create', 'change'\), 'check'/);
        expect(med('MedicalCheckDelete')).toMatch(/IF myview = 'staff' THEN[\s\S]+?'medical', 'delete', 'check'/);
        expect(med('ClubMedicalList')).toMatch(/IF\(IFNULL\(_Export, 0\) = 1, 'export', 'list'\)/);
    });
    it('the president reads the club\'s log (117878 for anyone else), each person "who looked at mine" (own / full), our admin COUNTS only', () => {
        expect(med('ClubSensitiveLogGet')).toMatch(/IF mypres = 0 THEN\s+SELECT 117878/);
        expect(med('MemberSensitiveLogGet')).toMatch(/IF mylevel = 'helper' THEN\s+SELECT 117872[\s\S]+IF mylevel NOT IN \('own', 'full'\)/);
        // "who looked at mine" never names another member of a list
        expect(med('MemberSensitiveLogGet')).not.toMatch(/m\.`Name` AS `Member`|SensitiveAccessSubjects` s2/);
        const admin = med('AdminSensitiveLogCounts');
        expect(admin).toMatch(/mysysrole <> 0 THEN\s+SELECT 115203/);
        expect(admin).not.toMatch(/MedicalChecks|ByName|`Name`|SensitiveAccessSubjects/);
    });
    it('in the export (the person\'s own copy only; our admin\'s has none of it) and anonymised by an erase', () => {
        const exp = proc('Users', 'UserDataExportGet');
        expect(exp).toMatch(/IN _ForStaff TINYINT UNSIGNED/);
        const staff = exp.slice(exp.indexOf('IF IFNULL(_ForStaff, 0) = 1 THEN'), exp.indexOf('ELSE', exp.indexOf('IF IFNULL(_ForStaff, 0) = 1 THEN')));
        expect(staff).toMatch(/'sensitiveDataWithheld' AS _set/);
        expect(staff).not.toMatch(/MedicalChecks|SensitiveAccess/);
        for (const set of ['medicalChecksOfYours', 'medicalChecksEnteredByYou', 'medicalRemindersToYou', 'sensitiveAccessByYou', 'sensitiveAccessToYours']) {
            expect(exp).toContain(`'${set}' AS _set`);
        }
        // what they entered for OTHER members: no member, no date
        const entered = exp.slice(exp.indexOf("'medicalChecksEnteredByYou'"), exp.indexOf("'medicalRemindersToYou'"));
        expect(entered).not.toMatch(/ExamDate|FitUntil|`Member`/);
        const erase = proc('Users', 'AdminUserErase');
        expect(erase).toMatch(/UPDATE `SensitiveAccessLog` SET `ByUserID` = NULL, `ByName` = '' WHERE `ByUserID` = _TargetUserID/);
        expect(erase).toMatch(/DELETE FROM `MedicalReminders` WHERE `UserID` = _TargetUserID/);
        expect(erase).not.toMatch(/DELETE FROM `SensitiveAccess/);
        expect(readFileSync(join(API, 'src/modules/core/user/user.controller.ts'), 'utf8')).toMatch(/UserDataExportGet\(requestID, targetUserID, true\)/);
    });
});

describe('bin/CheckSensitiveProcs.sh (PLAN §5.8: a proc that touches the tables and does not call the log fails)', () => {
    const script = join(API, 'bin/CheckSensitiveProcs.sh');
    it('passes on the procs as they are', () => {
        const out = execFileSync('bash', [script], { cwd: API, encoding: 'utf8' });
        expect(out).toMatch(/CheckSensitiveProcs: OK/);
    });
    it('FAILS on a proc broken on purpose (its log call removed), on an unexplained exemption, and on a write to the log', () => {
        const dir = mkdtempSync(join(tmpdir(), 'nt-sens-'));
        try {
            cpSync(join(API, 'mysql/proc'), join(dir, 'proc'), { recursive: true });
            const f = join(dir, 'proc/Medical/MemberMedicalGet.sql');
            writeFileSync(f, readFileSync(f, 'utf8').replace(/\s+CALL `SensitiveAccessLogAdd`\([^;]*;/, ''));
            let r = spawnSync('bash', [script, '--procs', join(dir, 'proc')], { cwd: API, encoding: 'utf8' });
            expect(r.status).toBe(1);
            expect(r.stdout).toMatch(/MemberMedicalGet: FAIL \(touches sensitive data and does not call SensitiveAccessLogAdd\)/);
            cpSync(join(API, 'mysql/proc'), join(dir, 'proc'), { recursive: true });
            const m = join(dir, 'proc/Medical/MedicalMine.sql');
            writeFileSync(m, readFileSync(m, 'utf8').replace(/-- sensitive-exempt: .*/, '-- sensitive-exempt: ok'));
            r = spawnSync('bash', [script, '--procs', join(dir, 'proc')], { cwd: API, encoding: 'utf8' });
            expect(r.status).toBe(1);
            expect(r.stdout).toMatch(/MedicalMine: FAIL \(a sensitive-exempt marker without its reason\)/);
            cpSync(join(API, 'mysql/proc'), join(dir, 'proc'), { recursive: true });
            writeFileSync(join(dir, 'proc/Medical/Sneaky.sql'), 'CREATE PROCEDURE `AdminMedicalPeek`()\nBEGIN\n  SELECT * FROM `MedicalChecks`;\n  DELETE FROM `SensitiveAccessLog`;\nEND\n');
            r = spawnSync('bash', [script, '--procs', join(dir, 'proc')], { cwd: API, encoding: 'utf8' });
            expect(r.status).toBe(1);
            expect(r.stdout).toMatch(/AdminMedicalPeek: FAIL \(our admin's/);
            expect(r.stdout).toMatch(/AdminMedicalPeek: deletes from SensitiveAccessLog/);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe('NO DIAGNOSIS, NO TEXT, NO SCAN: the table has no such column, no DTO takes one', () => {
    it('MedicalChecks: dates, numbers, enums, ids and the two names of who entered / confirmed -- nothing else', () => {
        const ddl = readFileSync(join(API, 'mysql/tables/285_MedicalChecks.sql'), 'utf8');
        const cols = [...ddl.matchAll(/^\s+`(\w+)`\s+(\w+)/gm)].map((m) => `${m[1]}:${m[2]}`);
        expect(cols).toEqual([
            'MedicalCheckID:int', 'ClubID:int', 'MemberID:int', 'ExamDate:date', 'FitUntil:date', 'IntervalMonths:tinyint', 'GuardianConsent:tinyint',
            'EnteredBy:enum', 'EnteredRole:enum', 'EnteredByUserID:int', 'EnteredByName:varchar', 'EnteredAt:datetime', 'ChangedAt:datetime',
            'ConfirmedByUserID:int', 'ConfirmedByName:varchar', 'ConfirmedAt:datetime',
        ]);
        // the transform builds the same table
        expect(readFileSync(join(API, 'mysql/transform/ver14_to_ver15.sql'), 'utf8')).toContain(ddl.replace(/^USE `naTerenu`;\n\n/, '').trim());
    });
    it('MedicalCheckDto: ExamDate, FitUntil, GuardianConsent -- and the codes', () => {
        const dto = plainToInstance(MedicalCheckDto, { ExamDate: '2026-11-02', FitUntil: '', GuardianConsent: true });
        expect(codes(dto)).toEqual([]);
        expect(Object.entries(dto).filter(([, v]) => v !== undefined).map(([k]) => k).sort()).toEqual(['ExamDate', 'GuardianConsent']);
        expect(Object.keys(dto).sort()).toEqual(['ExamDate', 'FitUntil', 'GuardianConsent']);
        expect(codes(plainToInstance(MedicalCheckDto, { ExamDate: '2.11.2026.' }))).toContain('42161');
        expect(codes(plainToInstance(MedicalCheckDto, { ExamDate: '2026-11-02', FitUntil: '2027-13-01' }))).toContain('42162');
        expect(codes(plainToInstance(MedicalListQuery, { Status: 'sick' }))).toContain('42163');
        expect(codes(plainToInstance(SensitiveLogQuery, { From: '2026-11-01', To: 'x' }))).toContain('42164');
        expect(codes(plainToInstance(SensitiveLogQuery, { From: '2026-11-01', To: '2026-11-30', Kind: 'chat' }))).toContain('42164');
    });
    it('the Excel: the list\'s columns, dates only, the "=" of a name escaped', () => {
        const g = medicalGrid({ clubName: 'NK', groupName: 'U11', day: '2026-11-13', members: [
            { MemberNo: 7, Surname: '=HYPERLINK("x")', Name: 'Luka', Groups: 'U11', Status: 'expiring', ExamDate: '2025-12-01', FitUntil: '2026-11-30', DueBy: null, DaysLeft: 17, Unconfirmed: 1, ConsentMissing: 0 },
        ] });
        expect(g.header).toEqual(['Br.', 'Prezime', 'Ime', 'Grupe', 'Status', 'Pregled', 'Vrijedi do', 'Potrebna do', 'Dana', 'Unio roditelj', 'Privola roditelja']);
        expect(g.rows[0]).toEqual([7, '=HYPERLINK("x")', 'Luka', 'U11', 'uskoro istječe', '01.12.2025.', '30.11.2026.', '', 17, 'da', '']);
        expect(readFileSync(join(__dirname, 'medicalExport.ts'), 'utf8')).toMatch(/value: safeCell\(v\)/);
    });
    it('days are plain calendar arithmetic', () => {
        expect(daysBetween('2026-11-13', '2026-12-13')).toBe(30);
        expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2);   // across the change of the clocks
        expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    });
});
