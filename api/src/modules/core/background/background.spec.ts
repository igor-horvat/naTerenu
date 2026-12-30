import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import {
    BAN_STEP_DAYS, addMonths, backgroundDigestText, changesOf, backgroundRole, backgroundStatus, banStepDefaults, banSteps, checkDatesCode, coachWarnings,
    groupMinors, mayBan, nextCheckFor, profileValuesCode, stepReminderFor, type CoachProfileFacts, type WarningGroup,
} from './backgroundRules';
import { BackgroundCheckDto, BanLiftDto, BanStepDto, ChildWorkBanDto, CoachProfileDto } from './dto';

/**
 * THE COACH REGISTER AND CRIMINAL-RECORD CERTIFICATES (task 21; PLAN §4.12, §4.13, §5.8): the rules as pure functions --
 * EACH WARNING'S CONDITION, WHO NEEDS A CHECK AND ITS STATUS, THE DAYS OF A CHECK, THE BAN'S THREE DATES, WHO MAY READ --
 * and the procs HELD TO THEM by reading their SQL (no database here: background.db.spec.ts runs them on the local database,
 * bin/e2eTask21.sh the whole flow through the API): THE BAN'S REMOVALS IN ONE TRANSACTION, A LOG ROW PER LOOK, no free text.
 */
const API = join(__dirname, '../../../..');
const strip = (sql: string): string => sql.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
const raw = (dir: string, name: string): string => readFileSync(join(API, 'mysql/proc', dir, `${name}.sql`), 'utf8');
const proc = (dir: string, name: string): string => strip(raw(dir, name));
const bg = (name: string): string => proc('Background', name);
const coach = (name: string): string => proc('Coaches', name);
const procsOf = (dir: string): string[] => readdirSync(join(API, 'mysql/proc', dir)).filter((f) => f.endsWith('.sql')).map((f) => f.replace(/\.sql$/, ''));
interface VErr { constraints?: Record<string, string>; children?: VErr[] }
const flat = (e: VErr): string[] => [...Object.values(e.constraints ?? {}), ...(e.children ?? []).flatMap(flat)];
const codes = (o: object): string[] => (validateSync(o) as VErr[]).flatMap(flat);
const TODAY = '2026-11-13';

describe('GROUPS WITH MINORS (ClubMinorGroupsFill): a member under 18 now -- no birth date counts -- or limits that admit one', () => {
    it('by the members', () => {
        expect(groupMinors({ bornFrom: null, bornTo: null, memberBirths: ['2015-03-01'] }, TODAY)).toEqual({ minors: true, under16: true });
        expect(groupMinors({ bornFrom: null, bornTo: null, memberBirths: ['2009-01-01'] }, TODAY)).toEqual({ minors: true, under16: false });
        expect(groupMinors({ bornFrom: null, bornTo: null, memberBirths: ['2008-11-13'] }, TODAY)).toEqual({ minors: false, under16: false }); // 18 today
        expect(groupMinors({ bornFrom: null, bornTo: null, memberBirths: ['2008-11-14'] }, TODAY).minors).toBe(true);                     // 18 tomorrow
        expect(groupMinors({ bornFrom: null, bornTo: null, memberBirths: [null] }, TODAY)).toEqual({ minors: true, under16: true });
        expect(groupMinors({ bornFrom: null, bornTo: null, memberBirths: [] }, TODAY)).toEqual({ minors: false, under16: false });
    });
    it('by the limits: a U11 with nobody in it yet has minors; a seniors\' group does not; only "born from" admits the young', () => {
        expect(groupMinors({ bornFrom: '2016-01-01', bornTo: '2017-12-31', memberBirths: [] }, TODAY)).toEqual({ minors: true, under16: true });
        expect(groupMinors({ bornFrom: null, bornTo: '2005-12-31', memberBirths: [] }, TODAY)).toEqual({ minors: false, under16: false });
        expect(groupMinors({ bornFrom: '1990-01-01', bornTo: null, memberBirths: [] }, TODAY)).toEqual({ minors: true, under16: true });
    });
    it('the SQL says the same, for the current season\'s active groups', () => {
        const f = coach('ClubMinorGroupsFill');
        expect(f).toMatch(/\(\(g\.`BornFrom` IS NOT NULL OR g\.`BornTo` IS NOT NULL\) AND \(g\.`BornTo` IS NULL OR g\.`BornTo` > myasof - INTERVAL 18 YEAR\)\)/);
        expect(f).toMatch(/\(m\.`BirthDate` IS NULL OR m\.`BirthDate` > myasof - INTERVAL 18 YEAR\)/);
        expect(f).toMatch(/\(m\.`BirthDate` IS NULL OR m\.`BirthDate` > myasof - INTERVAL 16 YEAR\)/);
        expect(f).toMatch(/mg\.`ToDate` IS NULL AND \(m\.`LeftDate` IS NULL OR m\.`LeftDate` > myasof\)/);
        expect(f).toMatch(/`IsCurrent` = 1\s+WHERE g\.`ClubID` = _ClubID AND g\.`Active` = 1/);
    });
});

describe('THE FOUR WARNINGS (PLAN §4.12 step 2; CoachWarningsFill) -- each condition, and they never block', () => {
    const level1: CoachProfileFacts = { level: 1, inRegister: 1, pedagogical: 0, mentorLevel: null, licenceValidUntil: null };
    const ok: CoachProfileFacts = { level: 3, inRegister: 1, pedagogical: 1, mentorLevel: null, licenceValidUntil: '2028-01-01' };
    const u11 = (staff: WarningGroup['staff'], o: Partial<WarningGroup> = {}): WarningGroup => ({ groupID: 11, minors: true, under16: true, staff, ...o });
    const run = (groups: WarningGroup[], profiles: Array<[number, CoachProfileFacts]>, checked: number[] = []) =>
        coachWarnings(groups, new Map(profiles), (u) => checked.includes(u), TODAY).map((w) => `${w.kind}:${w.userID}:${w.groupID}${w.unknown ? ':?' : ''}${w.daysLeft !== null ? `:${w.daysLeft}` : ''}`).sort();

    it('1. a COACH not in the Registar stručnih kadrova (unknown = nothing entered) -- a team manager is not a coach', () => {
        expect(run([u11([{ userID: 1, role: 'coach' }])], [[1, { ...ok, inRegister: 0 }]], [1])).toEqual(['notInRegister:1:11']);
        expect(run([u11([{ userID: 1, role: 'coach' }])], [], [1])).toEqual(['notInRegister:1:11:?']);
        expect(run([u11([{ userID: 1, role: 'coach' }])], [[1, ok]], [1])).toEqual([]);
        expect(run([u11([{ userID: 2, role: 'team_manager' }])], [], [2])).toEqual([]);
        expect(coach('CoachWarningsFill')).toMatch(/'notInRegister', cg\.`UserID`, cg\.`GroupID`, IF\(p\.`InRegister` IS NULL, 1, 0\)[\s\S]+?WHERE cg\.`Role` = 'coach' AND IFNULL\(p\.`InRegister`, 0\) <> 1/);
    });
    it('2. a LEVEL 1 coach ALONE with under-16s, with no pedagogical competences and no mentor of level 3+', () => {
        expect(run([u11([{ userID: 1, role: 'coach' }])], [[1, level1]], [1])).toEqual(['level1Alone:1:11']);
        // a second coach, pedagogical competences, a mentor of level 3, a group of over-16s, a level 2 -- no warning
        expect(run([u11([{ userID: 1, role: 'coach' }, { userID: 2, role: 'coach' }])], [[1, level1], [2, ok]], [1, 2])).toEqual([]);
        expect(run([u11([{ userID: 1, role: 'coach' }])], [[1, { ...level1, pedagogical: 1 }]], [1])).toEqual([]);
        expect(run([u11([{ userID: 1, role: 'coach' }])], [[1, { ...level1, mentorLevel: 3 }]], [1])).toEqual([]);
        expect(run([u11([{ userID: 1, role: 'coach' }])], [[1, { ...level1, mentorLevel: 2 }]], [1])).toEqual(['level1Alone:1:11']);
        expect(run([u11([{ userID: 1, role: 'coach' }], { under16: false })], [[1, level1]], [1])).toEqual([]);
        expect(run([u11([{ userID: 1, role: 'coach' }])], [[1, { ...level1, level: 2 }]], [1])).toEqual([]);
        // a team manager beside him does not make him less alone
        expect(run([u11([{ userID: 1, role: 'coach' }, { userID: 3, role: 'team_manager' }])], [[1, level1]], [1, 3])).toEqual(['level1Alone:1:11']);
        const s = coach('CoachWarningsFill');
        expect(s).toMatch(/COUNT\(DISTINCT cg\.`UserID`\), MIN\(cg\.`UserID`\) FROM `tmpCoachGroups` cg WHERE cg\.`Role` = 'coach' GROUP BY cg\.`GroupID`/);
        expect(s).toMatch(/t\.`Under16` = 1[\s\S]+?WHERE c\.`Coaches` = 1 AND p\.`Level` = 1 AND p\.`Pedagogical` = 0 AND IFNULL\(p\.`MentorLevel`, 0\) < 3/);
    });
    it('3. a licence that runs out within 60 days or has run out', () => {
        expect(run([u11([{ userID: 1, role: 'coach' }])], [[1, { ...ok, licenceValidUntil: '2027-01-12' }]], [1])).toEqual(['licence:1:11:60']);
        expect(run([u11([{ userID: 1, role: 'coach' }])], [[1, { ...ok, licenceValidUntil: '2027-01-13' }]], [1])).toEqual([]);
        expect(run([u11([{ userID: 1, role: 'coach' }])], [[1, { ...ok, licenceValidUntil: '2026-11-01' }]], [1])).toEqual(['licence:1:11:-12']);
        expect(run([u11([{ userID: 1, role: 'coach' }])], [[1, { ...ok, licenceValidUntil: null }]], [1])).toEqual([]);
        expect(coach('CoachWarningsFill')).toMatch(/p\.`LicenceValidUntil` IS NOT NULL AND DATEDIFF\(p\.`LicenceValidUntil`, myasof\) <= 60/);
    });
    it('4. no clear, current criminal-record check for a coach OR TEAM MANAGER of a group with MINORS', () => {
        expect(run([u11([{ userID: 1, role: 'coach' }, { userID: 3, role: 'team_manager' }])], [[1, ok]], [])).toEqual(['noCheck:1:11', 'noCheck:3:11']);
        expect(run([u11([{ userID: 1, role: 'coach' }], { minors: false, under16: false })], [[1, ok]], [])).toEqual([]);
        expect(coach('CoachWarningsFill')).toMatch(/t\.`Minors` = 1\s+WHERE NOT EXISTS \(SELECT 1 FROM `BackgroundChecks` b WHERE b\.`ClubID` = _ClubID AND b\.`UserID` = cg\.`UserID` AND b\.`Clear` = 1\s+AND b\.`IssuedOn` IS NOT NULL AND \(b\.`NextCheckOn` IS NULL OR b\.`NextCheckOn` >= myasof\)\)/);
    });
    it('only active coach / team-manager roles of current, active groups; the warnings BLOCK NOTHING (no proc refuses on them)', () => {
        const s = coach('CoachWarningsFill');
        expect(s).toMatch(/r\.`Active` = 1 AND r\.`Role` IN \('coach', 'team_manager'\)/);
        expect(s).toMatch(/INNER JOIN `tmpMinorGroups` t ON t\.`GroupID` = gc\.`GroupID`;/);
        // nothing that assigns a coach reads the warnings (only the ban refuses: 117895)
        for (const [dir, n] of [['Clubs', 'ClubRoleGroupsSet'], ['Structure', 'ClubGroupCoachesSet'], ['Clubs', 'ClubRoleAdd'], ['Clubs', 'ClubRoleInvite']]) {
            expect(`${n}: ${String(/CoachWarningsFill|tmpCoachWarnings/.test(proc(dir, n)))}`).toBe(`${n}: false`);
        }
        expect(coach('CoachProfileApply')).not.toMatch(/tmpCoachWarnings|GroupCoaches/);
    });
    it('the warning\'s criminal-record part is yes / no only: the fill is EXEMPT with its reason, and returns no date', () => {
        expect(raw('Coaches', 'CoachWarningsFill')).toMatch(/-- sensitive-exempt: of the criminal-record data it reads only YES \/ NO/);
        expect(coach('CoachWarningsFill')).not.toMatch(/b\.`(IssuedOn|NextCheckOn|ConsentOn|RequestedOn)` AS/);
        expect(coach('CoachProfileSets')).toMatch(/FROM `tmpCoachWarnings` w LEFT JOIN `ClubGroups` g ON g\.`GroupID` = w\.`GroupID`\s+WHERE w\.`UserID` = _CoachUserID/);
    });
});

describe('A COACH\'S PROFILE: the board writes it, the coach sees their own and proposes; the ranges', () => {
    it('the board (president, secretary) writes; a coach reads only their own (117904); only the coach proposes for themself (117906)', () => {
        expect(coach('CoachProfileSave')).toMatch(/IF mypres = 0 AND mysec = 0 THEN\s+SELECT 117909/);
        expect(coach('ClubCoachesList')).toMatch(/IF mypres = 0 AND mysec = 0 THEN\s+SELECT 117909/);
        expect(coach('CoachProfileGet')).toMatch(/IF myboard = 0 AND mytarget <> _UserID THEN\s+SELECT 117904/);
        expect(coach('CoachProposalCreate')).toMatch(/IF mycoach = 0 AND mymgr = 0 THEN\s+SELECT 117906/);
        expect(coach('CoachProposalDecide')).toMatch(/IF mypres = 0 AND mysec = 0 THEN\s+SELECT 117909/);
        // a proposal is checked as a save would be, and written only by the one writer when accepted
        expect(coach('CoachProposalCreate')).toMatch(/CALL `CoachProfileApply`\(_ClubID, _UserID, _Changes, _UserID, 1, mycode\)/);
        expect(coach('CoachProposalDecide')).toMatch(/IF IFNULL\(_Accept, 0\) = 1 THEN\s+CALL `CoachProfileApply`\(myclub, mycoachuser, mychanges, _UserID, 0, mycode\)/);
        const writers = [...procsOf('Coaches'), ...procsOf('Background')].filter((n) => /(INSERT INTO|UPDATE) `CoachProfiles`/.test(proc(n.startsWith('Coach') || n.startsWith('ClubCoaches') || n === 'ClubMinorGroupsFill' ? 'Coaches' : 'Background', n)));
        expect(writers).toEqual(['CoachProfileApply']);
        for (const c of [117904, 117906, 117907, 117909]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(true);
    });
    it('the ranges (CoachProfileApply = profileValuesCode): level 1-5, a mentor of level 3+, hours, a date of birth', () => {
        expect(profileValuesCode({ level: 1 }, TODAY)).toBe(0);
        expect(profileValuesCode({ level: 6 }, TODAY)).toBe(117905);
        expect(profileValuesCode({ trainingHours: 2001 }, TODAY)).toBe(117905);
        expect(profileValuesCode({ mentorLevel: 2 }, TODAY)).toBe(117911);
        expect(profileValuesCode({ mentorLevel: 3 }, TODAY)).toBe(0);
        expect(profileValuesCode({ birthDate: '2013-01-01' }, TODAY)).toBe(117912);
        expect(profileValuesCode({ birthDate: '1990-05-05' }, TODAY)).toBe(0);
        expect(profileValuesCode({ trainingFrom: '2026-12-01' }, TODAY)).toBe(117905);
        const a = coach('CoachProfileApply');
        expect(a).toMatch(/\(mylevel IS NOT NULL AND \(mylevel < 1 OR mylevel > 5\)\)/);
        expect(a).toMatch(/IF mymentorlevel IS NOT NULL AND \(mymentorlevel < 3 OR mymentorlevel > 5\) THEN\s+SET _Code = 117911/);
        expect(a).toMatch(/mybirth > mytoday - INTERVAL 14 YEAR OR mybirth < mytoday - INTERVAL 100 YEAR/);
    });
    it('the DTO sends only the keys given (null empties one); the controller passes nothing else', () => {
        const dto = plainToInstance(CoachProfileDto, { Level: '1', InRegister: false, LicenceValidUntil: '', Pedagogical: 'true' });
        expect(codes(dto)).toEqual([]);
        expect(changesOf(dto)).toEqual({ Level: 1, InRegister: 0, LicenceValidUntil: null, Pedagogical: 1 });
        expect(codes(plainToInstance(CoachProfileDto, { Level: 7 }))).toContain('42167');
        expect(codes(plainToInstance(CoachProfileDto, { BirthDate: '1.1.1990.' }))).toContain('42166');
        expect(codes(plainToInstance(CoachProfileDto, { RegisterNumber: 'x'.repeat(31) }))).toContain('42167');
    });
});

describe('WHO SEES CRIMINAL-RECORD DATA (PLAN §4.13 step 4; BackgroundAccess): the president; the secretary by the switch', () => {
    it('the rule, and "not found" (117891, a 403) for everybody else', () => {
        expect(backgroundRole({ hasRole: true, president: true, secretary: false, secretarySees: false })).toEqual({ code: 0, role: 'president' });
        expect(backgroundRole({ hasRole: true, president: false, secretary: true, secretarySees: false })).toEqual({ code: 117891, role: '' });
        expect(backgroundRole({ hasRole: true, president: false, secretary: true, secretarySees: true })).toEqual({ code: 0, role: 'secretary' });
        expect(backgroundRole({ hasRole: true, president: false, secretary: false, secretarySees: true })).toEqual({ code: 117891, role: '' });
        expect(backgroundRole({ hasRole: false, president: false, secretary: false, secretarySees: true })).toEqual({ code: 117001, role: '' });
        expect(mayBan('president')).toBe(true);
        expect(mayBan('secretary')).toBe(false);
        const a = bg('BackgroundAccess');
        expect(a).toMatch(/IF mypres = 1 THEN\s+SET _Role = 'president', _IsPresident = 1;\s+ELSEIF mysec = 1 AND IFNULL\(myswitch, 0\) = 1 THEN\s+SET _Role = 'secretary';\s+ELSE\s+SET _Code = 117891; LEAVE MyProc;/);
        expect(a).toMatch(/CALL `ClubFeatureWriteCheck`\(_ClubID, 'background', _WriteCode\)/);
        expect(a).not.toMatch(/mycoach = 1|mytreas = 1|mymgr = 1/);
        for (const c of [117891, 117892, 117893, 117894]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(true);
    });
    it('every staff read and write of checks and bans asks BackgroundAccess FIRST; the bans are the president\'s (117892)', () => {
        for (const p of ['BackgroundList', 'BackgroundPersonGet', 'BackgroundCheckSave', 'BackgroundCheckDelete', 'ChildWorkBanCreate', 'ChildWorkBanStepSet',
            'ChildWorkBanLift', 'BackgroundPeopleOptions', 'BackgroundPersonAdd', 'BackgroundPersonEnd']) {
            const s = bg(p);
            const access = s.indexOf('CALL `BackgroundAccess`');
            const touch = s.search(/`(BackgroundChecks|ChildWorkBans|tmpBgStatus)`|CALL `Background(StatusFill|PersonSets)`/);
            expect(`${p}: ${access > 0 && (touch < 0 || access < touch || /SELECT [^;]*INTO myclub/.test(s.slice(0, access))) ? 'asks first' : 'reads first'}`).toBe(`${p}: asks first`);
        }
        for (const p of ['ChildWorkBanCreate', 'ChildWorkBanStepSet', 'ChildWorkBanLift', 'BackgroundPersonAdd', 'BackgroundPersonEnd', 'BackgroundPeopleOptions']) {
            expect(bg(p)).toMatch(/IF mypres = 0 THEN\s+SELECT 117892/);
        }
        // our admin has no club role: every background proc answers 117001 (never an Admin* proc on these tables)
        expect([...procsOf('Background'), ...procsOf('Coaches')].filter((n) => n.startsWith('Admin'))).toEqual([]);
    });
    it('the person sees their OWN record and who looked at it (BackgroundMine: only the caller\'s rows, exempt with its reason)', () => {
        const m = bg('BackgroundMine');
        expect(raw('Background', 'BackgroundMine')).toMatch(/-- sensitive-exempt: the caller's OWN criminal-record records only/);
        expect(m).toMatch(/WHERE b\.`UserID` = _UserID ORDER BY/);
        expect(m).toMatch(/WHERE w\.`UserID` = _UserID ORDER BY/);
        expect(m).toMatch(/WHERE s\.`PersonID` = myperson AND s\.`MemberID` IS NULL AND myperson > 0/);
    });
});

describe('A LOG ROW PER LOOK AND PER CHANGE (PLAN §5.8): written by the procs, before the answer, the person as the subject', () => {
    const order = (p: string, firstAnswer: RegExp) => {
        const s = bg(p);
        const log = s.indexOf('CALL `SensitiveAccessLogAdd`');
        const answer = s.search(firstAnswer);
        return `${p}: ${log > 0 && log < answer ? 'logs first' : 'answers first'}`;
    };
    it('each read and write calls SensitiveAccessLogAdd ONCE, before it answers (a write: inside its transaction)', () => {
        expect(order('BackgroundList', /SELECT 'my' AS _set/)).toBe('BackgroundList: logs first');
        expect(order('BackgroundPersonGet', /CALL `BackgroundPersonSets`/)).toBe('BackgroundPersonGet: logs first');
        for (const p of ['BackgroundCheckSave', 'BackgroundCheckDelete', 'ChildWorkBanCreate', 'ChildWorkBanStepSet', 'ChildWorkBanLift']) {
            expect(order(p, /COMMIT;/)).toBe(`${p}: logs first`);
        }
        for (const p of ['BackgroundList', 'BackgroundPersonGet', 'BackgroundCheckSave', 'BackgroundCheckDelete', 'ChildWorkBanCreate', 'ChildWorkBanStepSet', 'ChildWorkBanLift']) {
            expect(`${p}: ${String(bg(p).match(/CALL `SensitiveAccessLogAdd`/g)?.length)}`).toBe(`${p}: 1`);
        }
    });
    it('the kind, the action and the context per proc; the subjects are PERSONS (tmpSensPersons)', () => {
        expect(bg('BackgroundList')).toMatch(/'background', 'list', 'list'/);
        expect(bg('BackgroundPersonGet')).toMatch(/'background', 'view', 'person'/);
        expect(bg('BackgroundCheckSave')).toMatch(/'background', IF\(mycreated = 1, 'create', 'change'\), 'check'/);
        expect(bg('BackgroundCheckDelete')).toMatch(/'background', 'delete', 'check'/);
        expect(bg('ChildWorkBanCreate')).toMatch(/'background', IF\(mycreated = 1, 'create', 'change'\), 'ban'/);
        expect(bg('ChildWorkBanStepSet')).toMatch(/'background', 'change', 'ban'/);
        expect(bg('ChildWorkBanLift')).toMatch(/'background', 'change', 'ban'/);
        for (const p of ['BackgroundList', 'BackgroundPersonGet', 'BackgroundCheckSave', 'BackgroundCheckDelete', 'ChildWorkBanCreate', 'ChildWorkBanStepSet', 'ChildWorkBanLift']) {
            expect(bg(p)).toMatch(/INSERT IGNORE INTO `tmpSensPersons` \(`PersonID`\)/);
        }
        // the writer drops the caller's own person and writes the persons as subjects (MemberID NULL)
        const add = proc('Medical', 'SensitiveAccessLogAdd');
        expect(add).toMatch(/DELETE s FROM `tmpSensPersons` s LEFT JOIN `Persons` p ON p\.`PersonID` = s\.`PersonID`\s+WHERE p\.`PersonID` IS NULL OR p\.`UserID` <=> _UserID;/);
        expect(add).toMatch(/SELECT mylog, NULL, s\.`PersonID` FROM `tmpSensPersons` s;/);
        expect(readFileSync(join(API, 'mysql/tables/286_SensitiveAccessLog.sql'), 'utf8')).toMatch(/`Context`\s+enum\('roster','occurrence','list','member','check','export','person','ban','obligations','lesson','squad'\)/);   // task 25 added 'obligations', task 72 'lesson', task 79 'squad'
    });
    it('the club\'s log names a person subject; "who looked at mine" for a person is BackgroundMine\'s; our admin counts only', () => {
        expect(proc('Medical', 'ClubSensitiveLogGet')).toMatch(/LEFT JOIN `Persons` p ON p\.`PersonID` = s\.`PersonID` AND s\.`MemberID` IS NULL/);
        const admin = proc('Medical', 'AdminSensitiveLogCounts');
        expect(admin).not.toMatch(/BackgroundChecks|ChildWorkBans|SensitiveAccessSubjects|ByName/);
    });
});

describe('A CHECK: only dates and "clear: yes" (PLAN §4.13 step 2; BackgroundCheckSave)', () => {
    it('the days: not in the future, at most 10 years back; the request only with the consent; issued = clear', () => {
        expect(checkDatesCode({ consentOn: '2026-11-01', requestedOn: '2026-11-02', issuedOn: '2026-11-10', clear: true }, TODAY)).toBe(0);
        expect(checkDatesCode({ consentOn: null, requestedOn: null, issuedOn: null, clear: false }, TODAY)).toBe(117896);
        expect(checkDatesCode({ consentOn: '2026-11-14', requestedOn: null, issuedOn: null, clear: false }, TODAY)).toBe(117896);
        expect(checkDatesCode({ consentOn: null, requestedOn: '2026-11-02', issuedOn: null, clear: false }, TODAY)).toBe(117899);
        expect(checkDatesCode({ consentOn: '2026-11-03', requestedOn: '2026-11-02', issuedOn: null, clear: false }, TODAY)).toBe(117896);
        expect(checkDatesCode({ consentOn: '2026-11-01', requestedOn: '2026-11-05', issuedOn: '2026-11-04', clear: true }, TODAY)).toBe(117896);
        expect(checkDatesCode({ consentOn: '2026-11-01', requestedOn: '2026-11-02', issuedOn: '2026-11-10', clear: false }, TODAY)).toBe(117897);
        expect(checkDatesCode({ consentOn: null, requestedOn: null, issuedOn: '2026-11-10', clear: true }, TODAY)).toBe(0); // brought by the person
        const s = bg('BackgroundCheckSave');
        expect(s).toMatch(/IF _RequestedOn IS NOT NULL AND _ConsentOn IS NULL THEN\s+SELECT 117899/);
        expect(s).toMatch(/IF _IssuedOn IS NOT NULL AND IFNULL\(_Clear, 0\) <> 1 THEN\s+SELECT 117897/);
        expect(s).toMatch(/_ConsentOn < mytoday - INTERVAL 10 YEAR/);
    });
    it('the next check = issued + the club\'s interval (default 12 months), shortened only', () => {
        expect(nextCheckFor('2026-01-31', 12, null)).toBe('2027-01-31');
        expect(nextCheckFor('2026-01-31', 1, null)).toBe(addMonths('2026-01-31', 1));
        expect(nextCheckFor('2026-03-15', 12, '2026-12-01')).toBe('2026-12-01');
        expect(nextCheckFor('2026-03-15', 12, '2027-03-16')).toBeNull();
        expect(nextCheckFor('2026-03-15', 12, '2026-03-15')).toBeNull();
        const s = bg('BackgroundCheckSave');
        expect(s).toMatch(/SET myauto = DATE_ADD\(_IssuedOn, INTERVAL mymonths MONTH\)/);
        expect(s).toMatch(/IF mynext <= _IssuedOn OR mynext > myauto THEN\s+SELECT 117898/);
        expect(readFileSync(join(API, 'mysql/tables/201_Clubs.sql'), 'utf8')).toMatch(/`BackgroundMonths`\s+tinyint\(3\) UNSIGNED NOT NULL DEFAULT '12'/);
    });
    it('the status: valid (> 30 days) / due / expired / pending (asked for) / missing', () => {
        const s = (nextCheckOn: string | null, hasIssued = true, pending = false) => backgroundStatus({ nextCheckOn, hasIssued, pending }, TODAY).status;
        expect(s('2026-12-14')).toBe('valid');
        expect(s('2026-12-13')).toBe('due');
        expect(s(TODAY)).toBe('due');
        expect(s('2026-11-12')).toBe('expired');
        expect(s('2026-11-12', true, true)).toBe('pending');
        expect(s('2027-11-12', true, true)).toBe('valid');
        expect(s(null, false, true)).toBe('pending');
        expect(s(null, false, false)).toBe('missing');
        const f = bg('BackgroundStatusFill');
        expect(f).toMatch(/IF\(t\.`DaysLeft` IS NULL OR t\.`DaysLeft` > 30, 'valid', IF\(t\.`PendingID` IS NOT NULL, 'pending', IF\(t\.`DaysLeft` < 0, 'expired', 'due'\)\)\)/);
        // who needs one: a coach / team manager of a group WITH MINORS, and the president's list
        expect(f).toMatch(/INNER JOIN `tmpMinorGroups` t ON t\.`GroupID` = gc\.`GroupID` AND t\.`Minors` = 1/);
        expect(f).toMatch(/FROM `BackgroundAdded` b INNER JOIN `Users` u ON u\.`UserID` = b\.`UserID` AND u\.`DeletedAt` IS NULL\s+WHERE b\.`ClubID` = _ClubID AND b\.`EndedAt` IS NULL/);
    });
    it('the DTO takes days, "clear" and whose -- no text, no file', () => {
        const dto = plainToInstance(BackgroundCheckDto, { UserID: 5, ConsentOn: '2026-11-01', RequestedOn: '', IssuedOn: '2026-11-10', Clear: true });
        expect(codes(dto)).toEqual([]);
        expect(codes(plainToInstance(BackgroundCheckDto, { IssuedOn: '10.11.2026.' }))).toContain('42166');
        const keys = Object.keys(plainToInstance(BackgroundCheckDto, {})).concat(['UserID', 'ConsentOn', 'RequestedOn', 'IssuedOn', 'Clear', 'NextCheckOn']);
        expect([...new Set(keys)].filter((k) => /text|note|file|document|result|offen/i.test(k))).toEqual([]);
    });
});

describe('A BAN (PLAN §4.13 step 3; Zakon o sportu čl. 111): out of every group with minors and its chats IN ONE TRANSACTION; three dates', () => {
    it('the three dated steps count from the day the club learned of the conviction: + 3, + 8, + 30 days', () => {
        expect(BAN_STEP_DAYS).toEqual({ removed: 3, contract: 8, office: 30 });
        expect(banSteps('2026-11-13')).toEqual({ removedBy: '2026-11-16', contractBy: '2026-11-21', officeBy: '2026-12-13' });
        expect(banSteps('2026-12-28')).toEqual({ removedBy: '2026-12-31', contractBy: '2027-01-05', officeBy: '2027-01-27' });
        const s = bg('ChildWorkBanCreate');
        expect(s).toMatch(/IF\(_Kind = 'conviction', myconv \+ INTERVAL 3 DAY, NULL\)/);
        expect(s).toMatch(/IF\(_Kind = 'conviction', myconv \+ INTERVAL 8 DAY, NULL\)/);
        expect(s).toMatch(/IF\(_Kind = 'conviction', myconv \+ INTERVAL 30 DAY, NULL\)/);
        expect(s).toMatch(/`RemovedBy` = myconv \+ INTERVAL 3 DAY,\s+`ContractBy` = myconv \+ INTERVAL 8 DAY, `ContractStep` = mycontract, `OfficeBy` = myconv \+ INTERVAL 30 DAY/);
    });
    it('which steps apply: the contract for a coach / team manager (or a contract on the profile), the office for the board', () => {
        expect(banStepDefaults(['coach'], false)).toEqual({ contract: 'open', office: 'na' });
        expect(banStepDefaults(['president'], false)).toEqual({ contract: 'na', office: 'open' });
        expect(banStepDefaults([], true)).toEqual({ contract: 'open', office: 'na' });
        expect(banStepDefaults([], false)).toEqual({ contract: 'na', office: 'na' });
        expect(bg('ChildWorkBanCreate')).toMatch(/r\.`Role` IN \('president', 'treasurer', 'secretary'\)\), 'open', 'na'\)/);
    });
    it('THE REMOVALS, IN ONE TRANSACTION: the ban, then ChatRemoveFromMinors (-> ChatRosterSync -> ChildWorkBanGroupsEnforce), the log, COMMIT', () => {
        const s = bg('ChildWorkBanCreate');
        const start = s.indexOf('START TRANSACTION;');
        const insert = s.indexOf('INSERT INTO `ChildWorkBans`');
        const chat = s.indexOf("CALL `ChatRemoveFromMinors`(_ClubID, _SubjectUserID, 'safeguarding', _UserID)");
        const log = s.indexOf('CALL `SensitiveAccessLogAdd`');
        const commit = s.indexOf('COMMIT;');
        expect(start).toBeGreaterThan(0);
        expect([start < insert, insert < chat, chat < log, log < commit]).toEqual([true, true, true, true]);
        expect(s.match(/START TRANSACTION;/g)?.length).toBe(1);
        expect(s).toMatch(/ROLLBACK;/);   // the exit handler: a failure leaves no ban and no removal
        // the roster rule takes the person out of the groups with minors FIRST of all, every time it runs
        const sync = proc('Chat', 'ChatRosterSync');
        expect(sync.indexOf('CALL `ChildWorkBanGroupsEnforce`(_ClubID);')).toBeGreaterThan(0);
        expect(sync.indexOf('CALL `ChildWorkBanGroupsEnforce`(_ClubID);')).toBeLessThan(sync.indexOf('CREATE TEMPORARY TABLE tmpChatIn'));
        expect(proc('Chat', 'ChatRemoveFromMinors')).toMatch(/CALL `ChatRosterSync`\(_ClubID\);/);
        const e = bg('ChildWorkBanGroupsEnforce');
        expect(e).toMatch(/DELETE gc FROM `GroupCoaches` gc\s+INNER JOIN `ClubRoles` r ON r\.`ClubRoleID` = gc\.`ClubRoleID` AND r\.`ClubID` = _ClubID\s+INNER JOIN `tmpMinorGroups` t ON t\.`GroupID` = gc\.`GroupID` AND t\.`Minors` = 1\s+WHERE EXISTS \(SELECT 1 FROM `ChildWorkBans` w WHERE w\.`ClubID` = _ClubID AND w\.`UserID` = r\.`UserID` AND w\.`LiftedAt` IS NULL\)/);
        expect(e).not.toMatch(/START TRANSACTION|COMMIT/);
    });
    it('nobody puts a banned person back into a group with minors (117895); a lift gives the chats back, not the groups', () => {
        for (const [dir, n] of [['Clubs', 'ClubRoleGroupsSet'], ['Structure', 'ClubGroupCoachesSet']]) {
            const s = proc(dir, n);
            expect(s.indexOf('CALL `ChildWorkBanAssignCheck`(myclub, mycode);')).toBeGreaterThan(0);
            expect(s.indexOf('CALL `ChildWorkBanAssignCheck`(myclub, mycode);')).toBeLessThan(s.indexOf('START TRANSACTION;'));
        }
        expect(bg('ChildWorkBanAssignCheck')).toMatch(/SET _Code = 117895;/);
        const lift = bg('ChildWorkBanLift');
        expect(lift).toMatch(/CALL `ChatExclusionLift`\(myclub, mysubject, _UserID\);/);
        expect(lift).not.toMatch(/INSERT[^;]*`GroupCoaches`/);
        expect(lift).toMatch(/IF mylifted IS NOT NULL THEN\s+SELECT 117902/);
    });
    it('only the president, the step-up on every write route, audited; a second open ban is refused; the days', () => {
        const c = readFileSync(join(__dirname, 'background.controller.ts'), 'utf8');
        for (const route of ["@Post('/clubs/:ClubID/background/checks')", "@Put('/clubs/:ClubID/background/checks/:CheckID')", "@Delete('/background/checks/:CheckID')",
            "@Post('/clubs/:ClubID/background/bans')", "@Put('/background/bans/:BanID/step')", "@Post('/background/bans/:BanID/lift')"]) {
            const at = c.indexOf(route);
            expect(`${route}: ${String(at > 0 && c.slice(at, c.indexOf('async ', at)).includes('@RequireReauth('))}`).toBe(`${route}: true`);
            expect(`${route}: ${String(c.slice(at, c.indexOf('\n    }\n', at)).includes('this.audit.runAudited('))}`).toBe(`${route}: true`);
        }
        expect(bg('ChildWorkBanCreate')).toMatch(/IF IFNULL\(myopen, 0\) > 0 AND \(myopenkind = 'conviction' OR _Kind = 'pending'\) THEN\s+SELECT 117900/);
        expect(bg('ChildWorkBanCreate')).toMatch(/IF myfrom > mytoday OR myfrom < mytoday - INTERVAL 1 YEAR THEN\s+SELECT 117901/);
        expect(bg('ChildWorkBanStepSet')).toMatch(/IF mykind <> 'conviction' OR IFNULL\(_Step, ''\) NOT IN \('contract', 'office'\)/);
    });
    it('the daily step reminds the president of a step 1-2 days before and on the day (up to 3 late): COUNTS ONLY', () => {
        expect([3, 2, 1, 0, -1, -3, -4].map(stepReminderFor)).toEqual([null, 'step_before', 'step_before', 'step_due', 'step_due', 'step_due', null]);
        const run = bg('BackgroundRemindersRun');
        expect(run).toMatch(/WHERE DATEDIFF\(x\.`DueOn`, myday\) BETWEEN -3 AND 2;/);
        expect(run).toMatch(/c\.`Status` = 'active'/);
        expect(run).not.toMatch(/PersonName|u2\.`Name`|`Surname`/);
        expect(backgroundDigestText({ clubName: 'NK Primjer', missing: 2, expired: 0, due: 1, pending: 0, steps: 1 }, 'hr'))
            .toBe('Posebna uvjerenja – NK Primjer: nedostaje 2, uskoro novo 1, otvoreni koraci 1.');
        expect(backgroundDigestText({ clubName: 'NK', missing: 0, expired: 0, due: 0, pending: 0, steps: 0 }, 'en')).toBeNull();
        expect(run).toMatch(/CONCAT\('nedostaje ', s\.`Missing`\)/);
    });
    it('the DTOs: no offence, no text -- a kind, days, a step\'s state, a lift\'s reason from a list', () => {
        expect(codes(plainToInstance(ChildWorkBanDto, { UserID: 5, Kind: 'conviction', FromDate: '2026-11-13' }))).toEqual([]);
        expect(codes(plainToInstance(ChildWorkBanDto, { UserID: 5, Kind: 'suspicion' }))).toContain('42168');
        expect(codes(plainToInstance(BanStepDto, { Step: 'contract', State: 'done', DoneOn: '2026-11-20' }))).toEqual([]);
        expect(codes(plainToInstance(BanStepDto, { Step: 'removed', State: 'done' }))).toContain('42168');
        expect(codes(plainToInstance(BanLiftDto, { Reason: 'acquitted' }))).toEqual([]);
        expect(codes(plainToInstance(BanLiftDto, { Reason: 'he said sorry' }))).toContain('42168');
    });
});

describe('NO DOCUMENT, NO CONTENT, NO OFFENCE: the tables have no such column (bin/CheckSensitiveProcs.sh checks it too)', () => {
    const cols = (file: string) => [...readFileSync(join(API, 'mysql/tables', file), 'utf8').matchAll(/^\s+`(\w+)`\s+(\w+)/gm)].map((m) => `${m[1]}:${m[2]}`);
    it('BackgroundChecks: dates, "clear", the interval, ids, enums and names -- nothing else', () => {
        expect(cols('293_BackgroundChecks.sql')).toEqual([
            'BackgroundCheckID:int', 'ClubID:int', 'UserID:int', 'PersonName:varchar', 'ConsentOn:date', 'RequestedOn:date', 'IssuedOn:date', 'Clear:tinyint',
            'NextCheckOn:date', 'IntervalMonths:tinyint', 'EnteredRole:enum', 'EnteredByUserID:int', 'EnteredByName:varchar', 'EnteredAt:datetime',
            'ChangedAt:datetime', 'ChangedByUserID:int', 'ChangedByName:varchar',
        ]);
    });
    it('ChildWorkBans: a kind, the days, the steps\' states, who and when -- never the offence', () => {
        const c = cols('294_ChildWorkBans.sql');
        expect(c.filter((x) => /:(varchar|text|json|blob|char)$/.test(x))).toEqual(['PersonName:varchar', 'CreatedByName:varchar', 'LiftedByName:varchar']);
        expect(c.map((x) => x.split(':')[0]).filter((x) => /offen|reason|note|text|detail|crime|kazn/i.test(x))).toEqual(['LiftReason']);
        expect(readFileSync(join(API, 'mysql/tables/294_ChildWorkBans.sql'), 'utf8')).toMatch(/`LiftReason`\s+enum\('case_closed','acquitted','mistake','other'\)/);
    });
    it('the transform builds the same tables as tables/', () => {
        const t = readFileSync(join(API, 'mysql/transform/ver15_to_ver16.sql'), 'utf8');
        for (const f of ['290_CoachProfiles.sql', '291_CoachProposals.sql', '292_BackgroundAdded.sql', '293_BackgroundChecks.sql', '294_ChildWorkBans.sql', '295_BackgroundReminders.sql']) {
            expect(`${f}: ${String(t.includes(readFileSync(join(API, 'mysql/tables', f), 'utf8').replace(/^USE `naTerenu`;\n\n/, '').trim()))}`).toBe(`${f}: true`);
        }
    });
    it('in the export (the person\'s own copy only; our admin\'s has none of it) and kept with the name by an erase', () => {
        const exp = proc('Users', 'UserDataExportGet');
        const staff = exp.slice(exp.indexOf('IF IFNULL(_ForStaff, 0) = 1 THEN'), exp.indexOf('ELSE', exp.indexOf('IF IFNULL(_ForStaff, 0) = 1 THEN')));
        expect(staff).not.toMatch(/BackgroundChecks|ChildWorkBans/);
        for (const set of ['backgroundChecksOfYours', 'childWorkBansOfYours', 'backgroundChecksEnteredByYou', 'childWorkBansByYou', 'backgroundRemindersToYou',
            'backgroundListsOfYours', 'sensitiveAccessToYourRecord', 'coachProfilesOfYours', 'coachProposalsOfYours']) {
            expect(exp).toContain(`'${set}' AS _set`);
        }
        const entered = exp.slice(exp.indexOf("'backgroundChecksEnteredByYou'"), exp.indexOf("'childWorkBansByYou'"));
        expect(entered).not.toMatch(/IssuedOn|ConsentOn|RequestedOn|NextCheckOn|PersonName/);
        const erase = proc('Users', 'AdminUserErase');
        expect(erase).toMatch(/UPDATE `BackgroundChecks` SET `UserID` = NULL WHERE `UserID` = _TargetUserID;/);
        expect(erase).toMatch(/UPDATE `ChildWorkBans` SET `UserID` = NULL WHERE `UserID` = _TargetUserID;/);
        expect(erase).not.toMatch(/DELETE FROM `(BackgroundChecks|ChildWorkBans)`/);
        expect(erase).toMatch(/DELETE FROM `BackgroundReminders` WHERE `UserID` = _TargetUserID;/);
    });
});
