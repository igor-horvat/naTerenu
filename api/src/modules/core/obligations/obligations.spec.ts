import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'fs';
import { join } from 'path';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import { ObligationDecideDto, ObligationsListQuery } from './dto';
import {
    AED_DUE, OBLIGATION_KINDS, OBLIGATION_REASONS, STATEMENT_MAX_AGE_DAYS, addDays, annualReportDue, decideRefusal, easterSunday, isDueSoon,
    isHrHoliday, isOverdue, kindVisible, registryChangeDue, rnoChangeDue, volunteersReportDue, workdayShift, yearlyRaised,
} from './obligationRules';

/**
 * THE OBLIGATIONS LIST (task 25; PLAN §4.16, §5.10, §5.11): the twins (obligationRules.ts) on their cases, and THE PROCS AND THE
 * CODEBOOK'S SEED HELD TO THEM BY READING THE SQL (no database here: obligations.db.spec.ts runs every condition, two runs of the
 * fill and the roles on the local database; bin/e2eTask25.sh the flow through the API). One describe per thing the task names.
 */
const API = join(__dirname, '../../../..');
const strip = (sql: string): string => sql.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
const proc = (dir: string, name: string): string => strip(readFileSync(join(API, 'mysql/proc', dir, `${name}.sql`), 'utf8'));
const raw = (rel: string): string => readFileSync(join(API, rel), 'utf8');
const seedBlock = (s: string): string => {
    const m = s.match(/-- OBLIGATION-KINDS-SEED-BEGIN[\s\S]*?-- OBLIGATION-KINDS-SEED-END/);
    return m ? m[0] : '';
};
/** The seed's rows: (Code, Source, Roles, Sensitive, LegalForms, LeadDays, ...). */
const seedRows = (): Array<{ code: string; source: string; roles: string; sensitive: string; forms: string; lead: string }> =>
    [...seedBlock(raw('mysql/tables/309_ObligationKinds.sql')).matchAll(/\('(\w+)', '(\w+)', '([\w,]+)', '(\w*)', '([\w,]*)', (NULL|\d+),/g)]
        .map((m) => ({ code: m[1], source: m[2], roles: m[3], sensitive: m[4], forms: m[5], lead: m[6] }));

describe('the codebook: the table file and the transform carry ONE seed, and obligationRules.ts is its twin', () => {
    it('the seed block is the same in tables/309_ObligationKinds.sql and transform/ver18_to_ver19.sql', () => {
        const a = seedBlock(raw('mysql/tables/309_ObligationKinds.sql'));
        expect(a.length).toBeGreaterThan(500);
        expect(seedBlock(raw('mysql/transform/ver18_to_ver19.sql'))).toBe(a);
    });
    it('OBLIGATION_KINDS = the seed (code, source, roles, sensitive, legal forms, lead days), in its order', () => {
        const rows = seedRows();
        expect(rows.map((r) => r.code)).toEqual(OBLIGATION_KINDS.map((k) => k.code));
        for (const k of OBLIGATION_KINDS) {
            const r = rows.find((x) => x.code === k.code)!;
            expect(r.source).toBe(k.source);
            expect(r.roles.split(',').sort()).toEqual([...k.roles].sort());
            expect(r.sensitive).toBe(k.sensitive);
            expect(r.forms === '' ? [] : r.forms.split(',')).toEqual([...k.legalForms]);
            expect(r.lead === 'NULL' ? null : Number(r.lead)).toBe(k.leadDays);
        }
    });
    it('the task\'s list: every kind of PLAN §4.16 is in the codebook, from the data and from the calendar', () => {
        const data = OBLIGATION_KINDS.filter((k) => k.source === 'data').map((k) => k.code);
        const cal = OBLIGATION_KINDS.filter((k) => k.source === 'calendar').map((k) => k.code);
        expect(data).toEqual(['medical_missing', 'medical_expired', 'coach_register', 'coach_licence', 'background_check', 'ban_step', 'member_data', 'statement_old']);
        expect(cal).toEqual(['annual_report', 'volunteers_report', 'assembly_minutes', 'registry_change', 'rno_change', 'aed_first_aid']);
    });
    it('every kind has a regulation; the dates the research could not pin down are marked "za potvrdu" (Confirmed 0)', () => {
        const seed = seedBlock(raw('mysql/tables/309_ObligationKinds.sql'));
        for (const k of OBLIGATION_KINDS) expect(seed).toMatch(new RegExp(`\\('${k.code}',[^\\n]*'[^']{20,}'`));
        expect(seed).toMatch(/\('aed_first_aid',[^\n]*, 0, 'Datum je procjena/);
        expect(seed).toMatch(/\('assembly_minutes',[^\n]*Zakon ne propisuje rok/);
    });
});

describe('who sees which kind (ObligationKindsVisibleFill = kindVisible)', () => {
    const P = { president: true }, T = { treasurer: true }, S = { secretary: true };
    it('the president sees every kind', () => {
        for (const k of OBLIGATION_KINDS) expect(kindVisible(k.code, P)).toBe(true);
    });
    it('CRIMINAL-RECORD LINES ARE THE PRESIDENT\'S ONLY: never the secretary, never the treasurer', () => {
        for (const k of OBLIGATION_KINDS.filter((x) => x.sensitive === 'background')) {
            expect(kindVisible(k.code, S)).toBe(false);
            expect(kindVisible(k.code, T)).toBe(false);
        }
    });
    it('the treasurer sees no health data and no member\'s data; the secretary no money line', () => {
        for (const k of OBLIGATION_KINDS.filter((x) => x.sensitive === 'medical' || x.code === 'member_data')) expect(kindVisible(k.code, T)).toBe(false);
        expect(kindVisible('statement_old', S)).toBe(false);
        expect(kindVisible('annual_report', S)).toBe(false);
        expect(kindVisible('statement_old', T)).toBe(true);
        expect(kindVisible('medical_expired', S)).toBe(true);
    });
    it('a role outside the board (or no role) sees nothing', () => {
        for (const k of OBLIGATION_KINDS) expect(kindVisible(k.code, {})).toBe(false);
    });
    it('the proc reads the codebook\'s Roles per board role, and every list / decision / count asks it', () => {
        const fill = proc('Obligations', 'ObligationKindsVisibleFill');
        for (const r of ['president', 'treasurer', 'secretary']) expect(fill).toMatch(new RegExp(`FIND_IN_SET\\('${r}', k\\.\`Roles\`\\)`));
        for (const p of ['ClubObligationsList', 'ClubObligationDecide', 'ClubTodayGet']) expect(proc('Obligations', p)).toMatch(/CALL `ObligationKindsVisibleFill`/);
        expect(proc('Obligations', 'ClubObligationsList')).toMatch(/SELECT 117991 AS exit_code/);
        expect(FORBIDDEN_EXIT_CODES.has(117991)).toBe(true);
        expect(FORBIDDEN_EXIT_CODES.has(117992)).toBe(true);
    });
});

describe('Croatian working days (HrWorkdayShift = workdayShift)', () => {
    it('Easter Sunday of known years', () => {
        expect(easterSunday(2024)).toBe('2024-03-31');
        expect(easterSunday(2025)).toBe('2025-04-20');
        expect(easterSunday(2026)).toBe('2026-04-05');
        expect(easterSunday(2027)).toBe('2027-03-28');
        expect(easterSunday(2028)).toBe('2028-04-16');
        expect(easterSunday(2038)).toBe('2038-04-25');
    });
    it('holidays: the fixed ones, Easter Monday, Corpus Christi, weekends', () => {
        for (const d of ['2026-01-01', '2026-01-06', '2026-05-01', '2026-05-30', '2026-06-22', '2026-08-05', '2026-08-15', '2026-11-01', '2026-11-18', '2026-12-25', '2026-12-26']) {
            expect(isHrHoliday(d)).toBe(true);
        }
        expect(isHrHoliday('2026-04-06')).toBe(true);   // Easter Monday
        expect(isHrHoliday('2026-06-04')).toBe(true);   // Corpus Christi (Easter + 60)
        expect(isHrHoliday('2026-11-14')).toBe(true);   // a Saturday
        expect(isHrHoliday('2026-11-13')).toBe(false);  // a Friday
        expect(isHrHoliday('2026-04-07')).toBe(false);
    });
    it('n = 0: the day or the next working one; n > 0: the n-th working day after', () => {
        expect(workdayShift('2026-03-01', 0)).toBe('2026-03-02');
        expect(workdayShift('2026-03-02', 0)).toBe('2026-03-02');
        expect(workdayShift('2026-04-03', 1)).toBe('2026-04-07');
        expect(workdayShift('2026-11-13', 7)).toBe('2026-11-25');  // skips the weekends and 18.11.
        expect(workdayShift('2026-12-24', 1)).toBe('2026-12-28');
    });
    it('the SQL holds the same holidays and the same algorithm', () => {
        const s = proc('Obligations', 'HrWorkdayShift');
        for (const d of ['01-01', '01-06', '05-01', '05-30', '06-22', '08-05', '08-15', '11-01', '11-18', '12-25', '12-26']) expect(s).toContain(`'${d}'`);
        expect(s).toMatch(/myeaster \+ INTERVAL 1 DAY/);
        expect(s).toMatch(/myeaster \+ INTERVAL 60 DAY/);
        expect(s).toMatch(/WEEKDAY\(myd\) >= 5/);
    });
});

describe('THE CALENDAR OF THE LAW: the due days (RESEARCH §4.1, §4.2, §4.6; Zakon o udrugama čl. 19, 27)', () => {
    it('the annual financial report: 31.12. + 60 days on a working day (2025\'s was 2.3.2026, a Monday after a Sunday)', () => {
        expect(annualReportDue(2025)).toBe('2026-03-02');
        expect(annualReportDue(2026)).toBe('2027-03-01');
        expect(annualReportDue(2027)).toBe('2028-02-29');  // a leap year
    });
    it('the volunteers\' report: 31 March of the next year', () => {
        expect(volunteersReportDue(2026)).toBe('2027-03-31');
        expect(volunteersReportDue(2027)).toBe('2028-03-31');
        expect(volunteersReportDue(2029)).toBe('2030-04-01');  // 31.3.2030 is a Sunday
    });
    it('the Registar udruga: 60 days from the change; the RNO: the 7th working day', () => {
        expect(registryChangeDue('2026-11-13')).toBe('2027-01-12');
        expect(rnoChangeDue('2026-11-13')).toBe('2026-11-25');
    });
    it('the AED and first aid: about 26.3.2028, raised 540 days before', () => {
        expect(AED_DUE).toBe('2028-03-26');
        expect(yearlyRaised('2026-10-02', AED_DUE, 540, '2026-01-01')).toBe(false);
        expect(yearlyRaised(addDays(AED_DUE, -540), AED_DUE, 540, '2026-01-01')).toBe(true);
    });
    it('a yearly duty is raised LeadDays before, and never one that fell due before the club was on the platform', () => {
        expect(yearlyRaised('2026-11-13', annualReportDue(2026), 120, '2026-11-11')).toBe(true);
        expect(yearlyRaised('2026-11-13', annualReportDue(2025), 120, '2026-11-11')).toBe(false);
        expect(yearlyRaised('2026-10-31', annualReportDue(2026), 120, '2026-01-01')).toBe(false);
        expect(yearlyRaised('2026-11-13', volunteersReportDue(2026), 120, '2026-01-01')).toBe(false);
        expect(yearlyRaised('2026-12-01', volunteersReportDue(2026), 120, '2026-01-01')).toBe(true);
    });
    it('the fill works the same days out: 31.12. + 60 (MAKEDATE + 59), 31.3., + 60 days, 7 working days, the AED day', () => {
        const s = proc('Obligations', 'ObligationsFill');
        expect(s).toMatch(/MAKEDATE\(myy \+ 1, 1\) \+ INTERVAL 59 DAY, 0, mydue/);
        expect(s).toMatch(/MAKEDATE\(myy \+ 1, 1\) \+ INTERVAL 2 MONTH \+ INTERVAL 30 DAY, 0, mydue/);
        expect(s).toMatch(/HrWorkdayShift`\(mychday \+ INTERVAL 60 DAY, 0, mydue\)/);
        expect(s).toMatch(/HrWorkdayShift`\(mychday, 7, mydue\)/);
        expect(s).toContain(`DATE('${AED_DUE}')`);
        expect(s).toMatch(/mydue >= mycreated/);
    });
});

describe('THE FILL: every condition from the data, idempotent, one writer (ObligationsFill)', () => {
    const s = proc('Obligations', 'ObligationsFill');
    it('raises every kind of the codebook', () => {
        for (const k of OBLIGATION_KINDS) expect(s).toContain(`'${k.code}'`);
    });
    it('reads THE ONE PLACE of each rule: MedicalStatusFill, CoachWarningsFill, BackgroundStatusFill, task 15\'s statement stop', () => {
        expect(s).toMatch(/CALL `MedicalStatusFill`\(_ClubID, myday\)/);
        expect(s).toMatch(/CALL `CoachWarningsFill`\(_ClubID, myday\)/);
        expect(s).toMatch(/CALL `BackgroundStatusFill`\(_ClubID, myday\)/);
        expect(s).toMatch(new RegExp(`DATEDIFF\\(myday, mylast\\) > ${String(STATEMENT_MAX_AGE_DAYS)}`));
        expect(s).toMatch(/t\.`Why` <> 'former' AND t\.`Status` IN \('missing', 'expired', 'due'\)/);
        expect(s).toMatch(/w\.`Kind` = 'notInRegister'/);
        expect(s).toMatch(/w\.`Kind` = 'licence'/);
    });
    it('only an ACTIVE club (nothing in setup: PLAN §5.11)', () => {
        expect(s).toMatch(/IF IFNULL\(mystatus, ''\) <> 'active' THEN\s+LEAVE MyProc;/);
        expect(proc('Obligations', 'ObligationsRun')).toMatch(/c\.`Status` = 'active'/);
    });
    it('the merge: new rows only where (Kind, ObKey) is new; a decided row keeps its Status; only DATA rows resolve by themselves', () => {
        expect(s).toMatch(/WHERE NOT EXISTS \(SELECT 1 FROM `Obligations` o WHERE o\.`ClubID` = _ClubID AND o\.`Kind` = w\.`Kind` AND o\.`ObKey` = w\.`ObKey`\)/);
        expect(s).toMatch(/o\.`Source` = 'data' AND o\.`Status` = 'open'/);
        expect(s).toMatch(/SET o\.`Status` = 'open', o\.`ResolvedOn` = NULL\s+WHERE o\.`ClubID` = _ClubID AND o\.`Status` = 'resolved'/);
        expect(raw('mysql/tables/310_Obligations.sql')).toMatch(/UNIQUE KEY `UK_Obligations_Key` \(`ClubID`, `Kind`, `ObKey`\)/);
    });
    it('THE ONE WRITER of new rows: no other proc inserts into Obligations', () => {
        const all = require('fs').readdirSync(join(API, 'mysql/proc'), { withFileTypes: true })
            .filter((d: { isDirectory(): boolean }) => d.isDirectory())
            .flatMap((d: { name: string }) => require('fs').readdirSync(join(API, 'mysql/proc', d.name)).filter((f: string) => f.endsWith('.sql'))
                .map((f: string) => ({ name: f.replace(/\.sql$/, ''), sql: proc(d.name, f.replace(/\.sql$/, '')) }))) as Array<{ name: string; sql: string }>;
        const writers = all.filter((p) => /INSERT\s+(IGNORE\s+)?INTO\s+`?Obligations`?/i.test(p.sql)).map((p) => p.name);
        expect(writers).toEqual(['ObligationsFill']);
        const changeWriters = all.filter((p) => /INSERT\s+(IGNORE\s+)?INTO\s+`?ClubRegisterChanges`?/i.test(p.sql)).map((p) => p.name);
        expect(changeWriters).toEqual(['ClubRegisterChangeNote']);
    });
    it('the medical lines are for members WHO TRAIN (an open stay in a current, active group)', () => {
        expect(s).toMatch(/INNER JOIN `MemberGroups` mg ON mg\.`MemberID` = m\.`MemberID` AND mg\.`ToDate` IS NULL/);
        expect(s).toMatch(/s\.`IsCurrent` = 1/);
    });
    it('the daily step is registered, runs ObligationsRun, and sends nothing', () => {
        const step = raw('src/modules/core/obligations/obligations.step.ts');
        expect(step).toMatch(/name: OBLIGATIONS_STEP/);
        expect(step).toMatch(/svc\.run\(requestID, day\)/);
        expect(step).not.toMatch(/sendThatMail|fanOut|push/i);
        expect(raw('src/modules/core/obligations/obligations.service.ts')).toMatch(/'ObligationsRun', \[day, 0\]/);
    });
});

describe('THE REGISTERS\' CHANGES: the president, the address or the name, noted IN THE SAME CALL', () => {
    it('ClubUpdate notes the name and the address; ClubRoleAdd / ClubRoleRemove a president', () => {
        const u = proc('Clubs', 'ClubUpdate');
        expect(u).toMatch(/CALL `ClubRegisterChangeNote`\(_ClubID, 'name', myoldname, mynewname, _UserID\)/);
        expect(u).toMatch(/CALL `ClubRegisterChangeNote`\(_ClubID, 'address', myoldaddr, mynewaddr, _UserID\)/);
        expect(proc('Clubs', 'ClubRoleAdd')).toMatch(/IF _Role = 'president' AND _New = 1 THEN\s+CALL `ClubRegisterChangeNote`/);
        expect(proc('Clubs', 'ClubRoleRemove')).toMatch(/IF myrolename = 'president' THEN\s+CALL `ClubRegisterChangeNote`/);
    });
    it('the note is written only for an active or paused club, and only for a real change', () => {
        const n = proc('Obligations', 'ClubRegisterChangeNote');
        expect(n).toMatch(/NOT IN \('active', 'paused'\)/);
        expect(n).toMatch(/BINARY IFNULL\(_Old, ''\) = BINARY IFNULL\(_New, ''\)/);
    });
});

describe('DONE OR DISMISSED, WITH A NOTE -- never a note on health or criminal-record data (ClubObligationDecide = decideRefusal)', () => {
    const open = { sensitive: '' as const, statusNow: 'open' as const };
    const med = { sensitive: 'medical' as const, statusNow: 'open' as const };
    it('an open row: done (a note optional), dismissed (a reason or a note)', () => {
        expect(decideRefusal(open, 'done', '', '')).toBe(0);
        expect(decideRefusal(open, 'done', '', 'Predano 1. 3.')).toBe(0);
        expect(decideRefusal(open, 'dismissed', '', '')).toBe(117995);
        expect(decideRefusal(open, 'dismissed', 'not_needed', '')).toBe(0);
        expect(decideRefusal(open, 'dismissed', '', 'Nismo imali volontere')).toBe(0);
    });
    it('a sensitive kind: a reason from the list, NO note', () => {
        expect(decideRefusal(med, 'done', 'on_paper', '')).toBe(0);
        expect(decideRefusal(med, 'done', '', '')).toBe(117993);
        expect(decideRefusal(med, 'dismissed', 'left_club', 'ozljeda koljena')).toBe(117993);
        expect(decideRefusal({ sensitive: 'background', statusNow: 'open' }, 'dismissed', 'other', '')).toBe(0);
    });
    it('a state that does not allow it: 117994 (open again only a decided one; a resolved one is the data\'s)', () => {
        expect(decideRefusal({ sensitive: '', statusNow: 'done' }, 'done', '', '')).toBe(117994);
        expect(decideRefusal({ sensitive: '', statusNow: 'resolved' }, 'dismissed', 'other', '')).toBe(117994);
        expect(decideRefusal({ sensitive: '', statusNow: 'resolved' }, 'open', '', '')).toBe(117994);
        expect(decideRefusal({ sensitive: 'medical', statusNow: 'dismissed' }, 'open', '', '')).toBe(0);
        expect(decideRefusal(open, 'gone', '', '')).toBe(117994);
        expect(decideRefusal(open, 'done', 'because', '')).toBe(117994);
    });
    it('the proc refuses in the same order, empties the note of a sensitive kind and logs the change', () => {
        const d = proc('Obligations', 'ClubObligationDecide');
        const at = (c: number): number => d.indexOf(`SELECT ${String(c)} AS exit_code`);
        expect(at(117992)).toBeGreaterThan(0);
        expect(at(117994)).toBeGreaterThan(at(117992));
        expect(at(117993)).toBeGreaterThan(at(117994));
        expect(at(117995)).toBeGreaterThan(at(117993));
        for (const r of OBLIGATION_REASONS) expect(d).toContain(`'${r}'`);
        expect(d).toMatch(/`Note` = IF\(mysens <> '', '', mynote\)/);
        expect(d).toMatch(/'medical', 'change', 'obligations'/);
        expect(d).toMatch(/'background', 'change', 'obligations'/);
    });
    it('the DTOs: the status, the reason from the list, a note of at most 300', () => {
        const ok = (o: object) => validateSync(plainToInstance(ObligationDecideDto, o)).length === 0;
        expect(ok({ Status: 'done' })).toBe(true);
        expect(ok({ Status: 'dismissed', Reason: 'not_needed', Note: 'x' })).toBe(true);
        expect(ok({ Status: 'resolved' })).toBe(false);
        expect(ok({ Status: 'done', Reason: 'whatever' })).toBe(false);
        expect(ok({ Status: 'done', Note: 'x'.repeat(301) })).toBe(false);
        expect(validateSync(plainToInstance(ObligationsListQuery, { Status: 'everything' })).length).toBe(1);
    });
});

describe('THE LOOK IS LOGGED (PLAN §5.8): the list names members\' certificates and people\'s checks; Danas counts only', () => {
    it('ClubObligationsList logs one medical row with the members and one background row with the persons', () => {
        const l = proc('Obligations', 'ClubObligationsList');
        expect(l).toMatch(/INSERT IGNORE INTO `tmpSensSubjects` \(`MemberID`\)/);
        expect(l).toMatch(/'medical', 'list', 'obligations'/);
        expect(l).toMatch(/INSERT IGNORE INTO `tmpSensPersons` \(`PersonID`\)/);
        expect(l).toMatch(/'president', 'background', 'list', 'obligations'/);
    });
    it('ClubTodayGet returns no name, no member, no person -- counts per kind', () => {
        const t = proc('Obligations', 'ClubTodayGet');
        const obl = t.slice(t.indexOf("'obligations' AS _set"));
        expect(obl).not.toMatch(/SubjectName|MemberID|PersonID|UserID/);
        expect(t).toMatch(/IF\(mypres = 1 OR mytreas = 1, CAST\(IFNULL\(SUM\(fs\.`OverdueCents`\), 0\) AS SIGNED\), NULL\) AS `OverdueCents`/);
    });
    it('the log\'s Context knows "obligations" (the table and the transform)', () => {
        expect(raw('mysql/tables/286_SensitiveAccessLog.sql')).toMatch(/'ban','obligations'(,'lesson')?(,'squad')?\)/);   // task 72 added 'lesson', task 79 'squad'
        expect(raw('mysql/transform/ver18_to_ver19.sql')).toMatch(/MODIFY COLUMN `Context` ENUM\([^)]*'ban','obligations'\)/);
    });
    it('the due helpers say what the lists say', () => {
        expect(isOverdue('open', '2026-11-01', '2026-11-13')).toBe(true);
        expect(isOverdue('open', null, '2026-11-13')).toBe(false);
        expect(isOverdue('done', '2026-11-01', '2026-11-13')).toBe(false);
        expect(isDueSoon('open', null, '2026-11-13')).toBe(true);
        expect(isDueSoon('open', '2026-12-13', '2026-11-13')).toBe(true);
        expect(isDueSoon('open', '2026-12-14', '2026-11-13')).toBe(false);
    });
});
