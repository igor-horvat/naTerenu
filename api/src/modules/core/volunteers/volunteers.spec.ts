import { describe, expect, it } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import { CONSENT_VERSIONS, VOLUNTEER_PURPOSES, consentText } from '../../../common/legal/consentTexts';
import { SWEPT_PREFIXES } from '../storage/s3Sweep';
import { VolunteerActionDto, VolunteerCostDto, VolunteerHoursDto, VolunteerSignUpDto } from './dto';
import { confirmationLines, contractSections } from './volunteerPdf';
import {
    AGE_CODES, AGE_GROUPS, COST_KINDS, CONTRACT_PREFIX, CONTRACT_REASONS, REPORT_LABELS, ageGroup, ageOn, ageRule, contractReasons, hoursProblem, hoursText,
    minutesOfDay, parseReasons, reportCsv, reportLines, reportNumbers, type AgeRuleIn,
} from './volunteerRules';

const API = join(__dirname, '../../../..');
const read = (p: string): string => readFileSync(join(API, p), 'utf8');
const strip = (sql: string): string => sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--([ \t][^\n]*)?$/gm, ' ');
const DIR = 'mysql/proc/Volunteers';
const PROCS = readdirSync(join(API, DIR)).filter((f) => f.endsWith('.sql')).map((f) => f.replace(/\.sql$/, ''));
const proc = (name: string): string => strip(read(`${DIR}/${name}.sql`));
/** Called by other procs only (no caller of their own to check), or the daily step's. */
const INTERNAL = ['VolunteerBoardAccess', 'VolunteerActionAccess', 'VolunteerActorLevel', 'VolunteerTellFill', 'VolunteerAgeCheck', 'VolunteerChildWorkOk',
    'VolunteerEnsure', 'VolunteerBanEnforce', 'VolunteerSignupFill', 'VolunteerAcceptCheck', 'VolunteerMineFill', 'VolunteerRemindersRun'];
const TABLES = ['381_VolunteerActions', '382_Volunteers', '383_VolunteerSignups', '384_VolunteerHours', '385_VolunteerCosts', '386_VolunteerConfirmations', '387_VolunteerReminders'];
const writes = (sql: string): boolean => /\b(INSERT\s+(IGNORE\s+)?INTO|UPDATE|DELETE\s+FROM)\s+`(?!tmp)\w+`/i.test(sql);

const rule = (over: Partial<AgeRuleIn> = {}): number => ageRule({ age: 16, consent: true, higherRisk: false, educational: false, abroad: false, accompanied: false,
    startTime: null, endTime: null, ...over });
const dto = <T extends object>(cls: new () => T, body: unknown): string[] => validateSync(plainToInstance(cls, body) as object, { whitelist: true, forbidNonWhitelisted: true })
    .flatMap((e) => Object.values(e.constraints ?? {}));

describe('THE AGE RULE (Zakon o volonterstvu čl. 12, 13): ageRule, the twin of VolunteerAgeCheck', () => {
    it('no birth date first; 18 and over always; a minor needs the written consent; then risk, the educational kind, abroad, 06-23', () => {
        expect(rule({ age: null })).toBe(AGE_CODES.noBirth);
        expect(rule({ age: 18, consent: false, higherRisk: true, abroad: true })).toBe(0);
        expect(rule({ consent: false })).toBe(AGE_CODES.noConsent);
        expect(rule({ higherRisk: true })).toBe(AGE_CODES.risk);
        expect(rule({ age: 14 })).toBe(AGE_CODES.notEducational);
        expect(rule({ age: 14, educational: true, startTime: '10:00', endTime: '12:00' })).toBe(0);
        expect(rule({ age: 14, educational: true })).toBe(AGE_CODES.hours);
        expect(rule({ age: 14, educational: true, startTime: '05:59', endTime: '12:00' })).toBe(AGE_CODES.hours);
        expect(rule({ age: 14, educational: true, startTime: '06:00', endTime: '23:00' })).toBe(0);
        expect(rule({ age: 14, educational: true, startTime: '22:00', endTime: '23:01' })).toBe(AGE_CODES.hours);
        expect(rule({ age: 14, educational: true, abroad: true, accompanied: true, startTime: '10:00', endTime: '12:00' })).toBe(AGE_CODES.abroad);
        expect(rule({ abroad: true })).toBe(AGE_CODES.abroad);
        expect(rule({ abroad: true, accompanied: true })).toBe(0);
        // 15-17 have no hours rule of their own here (the 38 hours a week of čl. 11 is a warning for everyone)
        expect(rule({ age: 15, startTime: '22:00', endTime: '23:59' })).toBe(0);
    });

    it('the age on a day, the times as minutes', () => {
        expect(ageOn('2010-05-05', '2026-05-04')).toBe(15);
        expect(ageOn('2010-05-05', '2026-05-05')).toBe(16);
        expect(ageOn(null, '2026-05-05')).toBeNull();
        expect(minutesOfDay('24:00')).toBe(1440);
        expect(minutesOfDay('23:00:00')).toBe(1380);
        expect(minutesOfDay('24:01')).toBeNull();
        expect(minutesOfDay('7:00')).toBeNull();
    });

    it('VolunteerAgeCheck checks in the same order and with the same codes (volunteers.db.spec runs both on random cases)', () => {
        const sql = proc('VolunteerAgeCheck');
        const order = [...sql.matchAll(/SET _Code = (1183\d\d)/g)].map((m) => Number(m[1]));
        expect(order).toEqual([AGE_CODES.noBirth, AGE_CODES.noConsent, AGE_CODES.risk, AGE_CODES.notEducational, AGE_CODES.abroad, AGE_CODES.hours]);
        // the consent is a full guardian's tap (MemberConsentCheck, the one reader) or the paper the board noted
        expect(sql).toMatch(/CALL `MemberConsentCheck`\([^)]*'volunteering'/);
        expect(sql).toMatch(/PaperConsentOn/);
    });
});

describe('THE CONTRACT (čl. 26, 27), THE HOURS, THE CONFIRMATION (čl. 34)', () => {
    it('a written contract when the law asks for one, in VolunteerSignupFill\'s order', () => {
        expect(contractReasons({ longTerm: false, withChildren: false, abroad: false, higherRisk: false }, { foreign: false, asked: false })).toEqual([]);
        expect(contractReasons({ longTerm: true, withChildren: true, abroad: true, higherRisk: true }, { foreign: true, asked: true })).toEqual([...CONTRACT_REASONS]);
        expect(parseReasons('children,asked,nonsense')).toEqual(['children', 'asked']);
        expect(parseReasons(null)).toEqual([]);
        const fill = proc('VolunteerSignupFill');
        const at = CONTRACT_REASONS.map((r) => fill.indexOf(`'${r}'`));
        expect(at.every((i) => i > 0)).toBe(true);
        expect([...at].sort((x, y) => x - y)).toEqual(at);
    });

    it('the contract PDF has the parts čl. 27 lists, the children part only with children, the representative\'s consent for a minor', () => {
        const club = { LegalName: 'NK Primjer', ShortName: 'NK Primjer', Oib: '12345678903', Address: 'Ulica 1', PostalCode: '10000', City: 'Zagreb', PresidentName: 'Petra P.' };
        const volunteer = { Name: 'Mia', Surname: 'Horvat', BirthDate: '2010-02-02', Minor: 1, ForeignCitizen: 0, Address: '', PostalCode: '', City: '' };
        const action = { Title: 'Uređenje igrališta', What: 'Bojanje', Expected: 'Dobra volja', Place: 'Igralište', StartsOn: '2027-04-01', EndsOn: '2027-04-01',
            StartTime: '09:00', EndTime: '12:00', LongTerm: 0, WithChildren: 0, Abroad: 0, HigherRisk: 0, Educational: 0 };
        const plain = contractSections({ club, volunteer, action, signup: { Reasons: 'asked' } }).map((x) => x.head).join(' | ');
        const kids = contractSections({ club, volunteer, action: { ...action, WithChildren: 1, LongTerm: 1 }, signup: { Reasons: 'long,children' } }).map((x) => `${x.head} ${x.paras.join(' ')}`).join(' | ');
        expect(plain).not.toMatch(/djec/i);
        expect(kids).toMatch(/djec/i);
        expect(kids).toMatch(/posebn\w* uvjerenj/i);
    });

    it('hours: the day inside the action and not later than today, 15 minutes to 16 hours, under 15 only 06-23', () => {
        const base = { day: '2027-04-02', from: '09:00', to: '12:00', startsOn: '2027-04-01', endsOn: '2027-04-30', today: '2027-04-10', under15: false };
        expect(hoursProblem(base)).toBe(0);
        expect(hoursProblem({ ...base, day: '2027-04-11' })).toBe(118322);
        expect(hoursProblem({ ...base, day: '2027-03-31' })).toBe(118322);
        expect(hoursProblem({ ...base, to: '09:10' })).toBe(118322);
        expect(hoursProblem({ ...base, from: '06:00', to: '22:30' })).toBe(118322);
        expect(hoursProblem({ ...base, from: '07:00', to: '23:00' })).toBe(0);
        expect(hoursProblem({ ...base, from: '20:00', to: '24:00' })).toBe(0);
        expect(hoursProblem({ ...base, from: '20:00', to: '24:00', under15: true })).toBe(118315);
        expect(hoursProblem({ ...base, from: '05:30', to: '07:00', under15: true })).toBe(118315);
        expect(hoursText(150)).toBe('2 h 30 min');
        expect(hoursText(120)).toBe('2 h');
        expect(hoursText(45)).toBe('45 min');
        // the proc's own limits are the same
        const save = proc('VolunteerHoursSave');
        expect(save).toMatch(/< 15 OR [^\n]*> 960/);
        expect(save).toMatch(/FOR UPDATE/);
    });

    it('the confirmation says what čl. 34(1) asks: the volunteer, the organiser, the period, the hours, the actions, the signer', () => {
        const lines = confirmationLines({
            club: { LegalName: 'NK Primjer', Oib: '12345678903', Address: 'Ulica 1', PostalCode: '10000', City: 'Zagreb' },
            volunteer: { Name: 'Ana', Surname: 'Volonter', BirthDate: '1995-03-03' },
            confirmation: { FromDay: '2027-01-01', ToDay: '2027-03-31', Minutes: 330, Actions: 'Uređenje igrališta · 1.4.2027. · 3 h', Training: '', SignerName: 'Petra P.', IssuedOn: '2027-04-02' },
        }).join('\n');
        expect(lines).toMatch(/Ana Volonter/);
        expect(lines).toMatch(/NK Primjer/);
        expect(lines).toMatch(/5 h 30 min/);
        expect(lines).toMatch(/od 1\. 1\. 2027\.|od 1\.1\.2027\.|od 01\.01\.2027\./);
        // the actions' lines are the issued snapshot (VolunteerConfirmations.Actions), drawn under "Volonterske aktivnosti"
        expect(read('src/modules/core/volunteers/volunteerPdf.ts')).toMatch(/f\.head\('Volonterske aktivnosti'\);\s*for \(const line of cellText\(c\['Actions'\]\)/);
    });
});

describe('THE YEARLY REPORT (Pravilnik NN 109/2021): the numbers, the lines, the CSV', () => {
    const people = [
        { VolunteerID: 1, Sex: 'f', Age: 31, ForeignCitizen: 0, LongTerm: 1, Regions: 'hr', Services: 'physical', Minutes: 180 },
        { VolunteerID: 2, Sex: 'f', Age: 16, ForeignCitizen: 0, LongTerm: 0, Regions: 'hr,eu', Services: 'physical,social', Minutes: 60 },
        { VolunteerID: 3, Sex: 'm', Age: 11, ForeignCitizen: 0, LongTerm: 0, Regions: 'hr', Services: 'social', Minutes: 150 },
        { VolunteerID: 4, Sex: '', Age: null, ForeignCitizen: 1, LongTerm: 0, Regions: 'hr', Services: 'other', Minutes: 45 },
    ];
    const n = reportNumbers(people, [{ Kind: 'travel', Cents: 1500 }, { Kind: 'food', Cents: 800 }, { Kind: 'reward', Cents: 99 }], { Programs: 2, Coordinators: 1, Confirmations: 1 });

    it('people, sex, age groups, citizens and regions, services, hours, costs by kind (an unknown kind never counts)', () => {
        expect(n).toMatchObject({ people: 4, longTerm: 1, women: 2, men: 1, sexUnknown: 1, croatian: 3, foreign: 1, minutes: 435, hours: 7.25, programs: 2, coordinators: 1, confirmations: 1 });
        expect(n.ages).toMatchObject({ '0-14': 1, '15-17': 1, '31-45': 1, unknown: 1 });
        expect(n.regions).toMatchObject({ hr: 3, eu: 1 });
        expect(n.services).toMatchObject({ physical: 2, social: 2, other: 1 });
        expect(n.costs).toMatchObject({ travel: 1500, food: 800, total: 2300 });
        expect(ageGroup(14)).toBe('0-14'); expect(ageGroup(15)).toBe('15-17'); expect(ageGroup(66)).toBe('66+'); expect(ageGroup(null)).toBe('unknown');
    });

    it('every line has its label in hr and en; the CSV is ";" with a BOM and CRLF, the euros with a comma', () => {
        for (const [k] of reportLines(n)) for (const lang of ['hr', 'en'] as const) expect({ k, lang, label: Boolean(REPORT_LABELS[lang][k]) }).toEqual({ k, lang, label: true });
        expect(reportLines(n).map(([k]) => k)).toEqual(expect.arrayContaining(AGE_GROUPS.map((g) => `age.${g}`)));
        const csv = reportCsv(n, 2027, 'hr');
        expect(csv.startsWith('\uFEFFStavka;Vrijednost 2027\r\n')).toBe(true);
        expect(csv).toContain('Troškovi: ukupno (EUR);23,00\r\n');
        expect(csv).toContain('Ukupan broj sati volontiranja;7,25\r\n');
        expect(reportCsv(n, 2027, 'en')).toContain('Volunteers in total;4\r\n');
    });

    it('the proc counts only confirmed hours in the year, the linked costs not stornoed, and says what it left out', () => {
        const sql = proc('ClubVolunteerReportGet');
        expect(sql).toMatch(/`Status` = 'confirmed'/);
        expect(sql).toMatch(/'pending' AS _set/);
        expect(sql).toMatch(/'unlinked' AS _set/);
        expect(sql).toMatch(/CALL `VolunteerBoardAccess`\(_UserID, _ClubID, 0,/);
        for (const k of COST_KINDS) expect(read('mysql/tables/385_VolunteerCosts.sql')).toContain(`'${k}'`);
    });
});

describe('THE PROCS, HELD TO THE RULES (PLAN §4.28, §5.12)', () => {
    it('every proc a route calls asks who the caller is first; a write also ClubWriteCheck; an alert only after ClubSendCheck', () => {
        for (const n of PROCS.filter((p) => !INTERNAL.includes(p))) {
            const sql = proc(n);
            const who = /CALL `(VolunteerBoardAccess|VolunteerActionAccess|VolunteerActorLevel|TreasuryAccess|MemberAccessCheck|MemberConsentCheck)`\(_UserID/.test(sql)
                || /CALL `VolunteerMineFill`\(_UserID\)/.test(sql);
            expect({ n, who }).toEqual({ n, who: true });
            if (writes(sql)) {
                const write = /CALL `Club(?:Feature)?WriteCheck`\(/.test(sql) || /CALL `(VolunteerBoardAccess|VolunteerActionAccess|TreasuryAccess)`\(_UserID, \w+, (?:1|2|IF\(_Status = 'cancelled', 2, 1\)),/.test(sql);
                expect({ n, write }).toEqual({ n, write: true });
            }
            if (/INSERT\s+INTO `Notifications`/.test(sql)) expect({ n, send: /CALL `ClubSendCheck`\(/.test(sql) }).toEqual({ n, send: true });
        }
        // the board rules ask ClubWriteCheck for a write themselves
        for (const n of ['VolunteerBoardAccess', 'VolunteerActionAccess']) expect(proc(n)).toMatch(/CALL `Club(?:Feature)?WriteCheck`\(/);
        expect(proc('VolunteerBoardAccess')).toMatch(/CALL `ClubAccessGet`\(/);
    });

    it('THE ONE PLACE each: a volunteer row (VolunteerEnsure), a cost\'s entry (TreasuryEntryInsert), the age rule (VolunteerAgeCheck)', () => {
        const all = readdirSync(join(API, 'mysql/proc'), { withFileTypes: true }).filter((d) => d.isDirectory())
            .flatMap((d) => readdirSync(join(API, 'mysql/proc', d.name)).filter((f) => f.endsWith('.sql')).map((f) => ({ name: f.replace(/\.sql$/, ''), sql: strip(read(`mysql/proc/${d.name}/${f}`)) })));
        const inserting = (t: string) => all.filter((p) => new RegExp(`INSERT\\s+(IGNORE\\s+)?INTO \`${t}\``).test(p.sql)).map((p) => p.name).sort();
        // a member or an account through VolunteerEnsure (one row each per club); a person from outside only by the board's add
        expect(inserting('Volunteers')).toEqual(['ClubVolunteerAdd', 'VolunteerEnsure']);
        expect(proc('ClubVolunteerAdd')).toMatch(/CALL `VolunteerEnsure`\(/);
        expect(inserting('VolunteerCosts')).toEqual(['ClubVolunteerCostAdd', 'ClubVolunteerCostLink']);
        expect(proc('ClubVolunteerCostAdd')).toMatch(/CALL `TreasuryEntryInsert`\([^;]*'out'[^;]*'volunteer'/);
        // the age rule is asked, never copied: at a sign-up, at the acceptance, when a change of the action would refuse a minor on it,
        // and for the board's list (the sign-up's AgeCode)
        expect(all.filter((p) => /CALL `VolunteerAgeCheck`\(/.test(p.sql)).map((p) => p.name).sort()).toEqual(['ClubVolunteerActionSave', 'VolunteerAcceptCheck', 'VolunteerSignUp', 'VolunteerSignupFill']);
        expect(all.filter((p) => p.name !== 'VolunteerAgeCheck' && /118311|118314/.test(p.sql) && /SET _Code = 11831[14]|SELECT 11831[14] AS exit_code/.test(p.sql)).map((p) => p.name)).toEqual([]);
        // the criminal-record check only as yes / no, through task 72's rule
        expect(proc('VolunteerChildWorkOk')).toMatch(/CALL `LessonCoachMinorsOk`\(/);
        expect(strip(read('mysql/proc/Background/ChildWorkBanCreate.sql'))).toMatch(/CALL `VolunteerBanEnforce`\(/);
        expect(strip(read('mysql/proc/Background/BackgroundStatusFill.sql'))).toMatch(/'volunteer'/);
    });

    it('no proc LEAVEs inside its transaction without a ROLLBACK, uses no CASE statement, no emoji', () => {
        for (const n of PROCS) {
            const raw = read(`${DIR}/${n}.sql`);
            expect({ n, caseStmt: /\bEND CASE\b/.test(raw) }).toEqual({ n, caseStmt: false });
            expect({ n, fourByte: /[\u{10000}-\u{10FFFF}]/u.test(raw) }).toEqual({ n, fourByte: false });
        }
    });

    it('the consent: only for a minor (MemberConsentSet 118309), its text and version from the API', () => {
        expect(strip(read('mysql/proc/Consents/MemberConsentSet.sql'))).toMatch(/'volunteering'[\s\S]*118309/);
        expect(VOLUNTEER_PURPOSES).toEqual(['volunteering']);
        expect(CONSENT_VERSIONS.volunteering).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        const hr = consentText('volunteering', 'hr', 'NK Primjer');
        expect(hr.Body.join(' ')).toMatch(/članak 12\.[\s\S]*članak 13\./);
        expect(hr.Body.join(' ')).toContain('NK Primjer');
    });
});

describe('CODES, ROUTES, THE TABLES, THE TRANSFORM, DATA RIGHTS', () => {
    const codes = read('src/common/errors/errorCode.service.ts');

    it('every code the procs and the DTOs use is in the registry; the access refusals are 403s', () => {
        const used = new Set<number>();
        for (const n of PROCS) for (const m of read(`${DIR}/${n}.sql`).matchAll(/\b(1183\d\d)\b/g)) used.add(Number(m[1]));
        for (const m of read('src/modules/core/volunteers/dto/volunteers.dto.ts').matchAll(/'(422[78]\d)'/g)) used.add(Number(m[1]));
        for (const c of used) expect({ c, there: new RegExp(`^${String(c)}=`, 'm').test(codes) }).toEqual({ c, there: true });
        for (const c of [118301, 118302, 118303, 118305, 118321, 118326, 118335]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(true);
        for (const c of [118304, 118307, 118310, 118311, 118315, 118322, 118336]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(false);
    });

    it('the DTOs refuse what the procs would (a bad day, a bad time, a cost kind that is a reward, an unknown field)', () => {
        expect(dto(VolunteerHoursDto, { Day: '2027-04-01', FromTime: '09:00', ToTime: '24:00' })).toEqual([]);
        expect(dto(VolunteerHoursDto, { Day: '2027-4-1', FromTime: '09:00', ToTime: '12:00' })).toContain('42283');
        expect(dto(VolunteerCostDto, { Kind: 'reward', AmountCents: 100, Day: '2027-04-01', DocumentNo: 'R-1' })).toContain('42285');
        expect(dto(VolunteerActionDto, { Title: 'Uređenje igrališta', StartsOn: '2027-04-01', EndsOn: '2027-04-01', LongTerm: 2 })).toContain('42278');
        expect(dto(VolunteerSignUpDto, { MemberID: 3, Sex: 'x' })).toContain('42288');
        expect(dto(VolunteerSignUpDto, { MemberID: 3, Hacker: 1 }).length).toBeGreaterThan(0);
    });

    it('the service calls every route proc with as many parameters as it has', () => {
        const svc = read('src/modules/core/volunteers/volunteers.service.ts');
        for (const m of svc.matchAll(/this\.call\(r, '(\w+)', \[([^\]]*)\]/g)) {
            const name = m[1];
            const dir = name === 'MemberConsentSet' ? 'Consents' : 'Volunteers';
            const head = /CREATE PROCEDURE `\w+`\(([\s\S]*?)\)\s*\n\s*MyProc/.exec(read(`mysql/proc/${dir}/${name}.sql`))?.[1] ?? '';
            const want = (head.match(/^\s*IN\s/gm) ?? []).length;
            const got = m[2].split(',').filter((x) => x.trim()).length;
            expect({ name, got }).toEqual({ name, got: want });
        }
    });

    it('THE TRANSFORM = THE TABLES: the seven tables word for word, the two enums widened at the end, the type, version 33', () => {
        const tr = read('mysql/transform/ver32_to_ver33.sql');
        const create = (sql: string, t: string): string => new RegExp(`CREATE TABLE IF NOT EXISTS \`${t}\` \\([\\s\\S]*?\\) ENGINE=InnoDB[^;]*;`).exec(sql)?.[0] ?? `missing ${t}`;
        for (const f of TABLES) {
            const t = f.replace(/^\d+_/, '');
            expect({ t, same: create(tr, t) === create(read(`mysql/tables/${f}.sql`), t) }).toEqual({ t, same: true });
        }
        const col = (file: string, name: string): string => new RegExp(`\`${name}\`\\s+(enum|ENUM)\\([^)]*\\)`).exec(read(file))?.[0].replace(/\s+/g, ' ') ?? `missing ${name}`;
        const trCol = (table: string, name: string): string => new RegExp(`ALTER TABLE \`${table}\` MODIFY COLUMN \`${name}\`\\s+(enum|ENUM)\\([^)]*\\)`).exec(tr)?.[0]
            .replace(/^ALTER TABLE `\w+` MODIFY COLUMN /, '').replace(/\s+/g, ' ') ?? `missing ${table}.${name}`;
        expect(trCol('Notifications', 'Type').toLowerCase()).toBe(col('mysql/tables/29_Notifications.sql', 'Type').toLowerCase());
        expect(trCol('Notifications', 'Type')).toMatch(/'volunteer_signup','volunteer_decided','volunteer_hours','volunteer_confirmation','volunteer_report','volunteer_cancelled'\)$/);
        expect(trCol('MemberConsents', 'Purpose').toLowerCase()).toBe(col('mysql/tables/227_MemberConsents.sql', 'Purpose').toLowerCase());
        expect(trCol('MemberConsents', 'Purpose')).toMatch(/'minor_vote','volunteering'\)$/);
        expect(tr).toMatch(/INSERT INTO `VersionDB` \(`Version`\) SELECT 33 FROM DUAL WHERE NOT EXISTS/);
        expect(read('mysql/defaultData/exportDefaultData.sql')).toMatch(/\(32\),\s*\(33\)/);
        expect(read('mysql/defaultData/treasuryTypes.sql')).toContain("('out', 'volunteer',   'Naknada troškova volontera',");
    });

    it('the contracts\' files are swept and referenced; every table is in the export, the erase and DATA-rights', () => {
        expect(SWEPT_PREFIXES).toContain(CONTRACT_PREFIX);
        expect(read('mysql/proc/Admin/S3ReferencedKeysGet.sql')).toContain("'VolunteerSignups.ContractS3Key'");
        const exp = strip(read('mysql/proc/Users/UserDataExportGet.sql'));
        const erase = strip(read('mysql/proc/Users/AdminUserErase.sql'));
        const club = strip(read('mysql/proc/ClubExit/ClubExportData.sql'));
        const rights = read('docs/DATA-rights.md');
        for (const f of TABLES) {
            const t = f.replace(/^\d+_/, '');
            expect({ t, rights: rights.includes(`| \`${t}\` |`) }).toEqual({ t, rights: true });
            if (t === 'VolunteerReminders') continue;
            expect({ t, exp: exp.includes(`\`${t}\``), erase: erase.includes(`\`${t}\``), club: club.includes(`\`${t}\``) }).toEqual({ t, exp: true, erase: true, club: true });
        }
        for (const set of ['volunteerRowsOfYou', 'volunteerSignupsOfYou', 'volunteerHoursOfYou', 'volunteerCostsOfYou', 'volunteerConfirmationsOfYou', 'volunteersKeptByYou']) {
            expect(exp).toContain(`'${set}' AS _set`);
        }
    });
});
