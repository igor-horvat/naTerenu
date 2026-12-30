import { describe, expect, it } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import { ErrorCodeService } from '../../../common/errors/errorCode.service';
import { LessonBookDto, LessonSettingsDto, LessonSlotsDto, LessonTypeDto } from './dto';
import {
    DEFAULT_LESSON_SETTINGS, HOURS_COLUMNS, SETTINGS_RANGES, TYPE_RANGES, bookBill, cancelOwes, hoursCsv, isMinorOn, lessonChargeName, markOwes,
    noShowChargeName, packChargeName, packUsable, packValidUntil, settingsRefusal, slotPieces, typeRefusal,
} from './lessonRules';
import { LESSON_PROCS } from './lessons.service';

/**
 * TASK 72 WITHOUT A DATABASE (PLAN §4.19): the lessons' pure rules (lessonRules.ts; lessons.db.spec.ts runs the procs), the defaults
 * and the limits written once in each place, the charge names the procs build, the DTOs, and the procs' shape: every writer asks its
 * role, then ClubWriteCheck, then the feature; what reaches a parent asks ClubSendCheck; a charge is made in ONE place
 * (LessonChargeMake); a slot holds its court in the two places that read the court (CourtBusyFill, BookingCreate's lock); the
 * transform is the tables.
 */
const API_ROOT = join(__dirname, '../../../..');
const read = (rel: string): string => readFileSync(join(API_ROOT, rel), 'utf8');
const proc = (name: string): string => read(`mysql/proc/Lessons/${name}.sql`);
const codes = (o: object): string[] => validateSync(o).flatMap(function walk(e): string[] {
    return [...Object.values(e.constraints ?? {}), ...(e.children ?? []).flatMap(walk)];
});
const TABLES = ['325_LessonCoaches', '326_LessonTypes', '327_LessonPackOffers', '328_LessonPacks', '329_LessonSlots', '330_Lessons', '331_LessonPlayers', '332_LessonSettings'];

describe('the lessons\' rules (lessonRules.ts; PLAN §4.19)', () => {
    it('THE TASK\'S FREE TIMES: Tuesdays 17-18 for four weeks; cut into pieces; the checks of LessonSlotsOpen (118087)', () => {
        const now = '2027-01-08 10:00';
        expect(slotPieces('2027-01-12 17:00', '2027-01-12 18:00', 0, '2027-02-02', now)).toEqual([
            { start: '2027-01-12 17:00', end: '2027-01-12 18:00' }, { start: '2027-01-19 17:00', end: '2027-01-19 18:00' },
            { start: '2027-01-26 17:00', end: '2027-01-26 18:00' }, { start: '2027-02-02 17:00', end: '2027-02-02 18:00' },
        ]);
        expect(slotPieces('2027-01-12 08:00', '2027-01-12 10:00', 45, null, now)).toBe(118087);        // 120 is not cut by 45
        expect(slotPieces('2027-01-12 08:00', '2027-01-12 10:00', 60, null, now)).toEqual([
            { start: '2027-01-12 08:00', end: '2027-01-12 09:00' }, { start: '2027-01-12 09:00', end: '2027-01-12 10:00' },
        ]);
        for (const [s, e, len, until] of [
            ['2027-01-12 17:10', '2027-01-12 18:10', 0, null], ['2027-01-12 18:00', '2027-01-12 17:00', 0, null], ['2027-01-12 23:00', '2027-01-13 00:00', 0, null],
            ['2027-01-08 09:00', '2027-01-08 10:00', 0, null], ['2027-01-12 17:00', '2027-01-12 18:00', 0, '2027-01-11'], ['2027-01-12 17:00', '2027-01-12 18:00', 0, '2027-04-21'],
            ['2027-07-08 17:00', '2027-07-08 18:00', 0, null], ['2027-01-12 08:00', '2027-01-12 08:10', 0, null],
        ] as [string, string, number, string | null][]) {
            expect({ s, until, got: slotPieces(s, e, len, until, now) }).toEqual({ s, until, got: 118087 });
        }
        // 14 weeks on is the most (98 days), 200 slots at a time
        expect((slotPieces('2027-01-12 17:00', '2027-01-12 18:00', 0, '2027-04-20', now) as unknown[]).length).toBe(15);
        expect((slotPieces('2027-01-12 08:00', '2027-01-12 22:00', 15, '2027-01-26', now) as unknown[]).length).toBe(168);   // 56 a day, 3 weeks
        expect(slotPieces('2027-01-12 08:00', '2027-01-12 22:00', 15, '2027-02-02', now)).toBe(118087);                      // 224 > 200
    });

    it('a type and its packs (118086), the settings (118100)', () => {
        const ok = { Name: 'Privatni sat 60 min', Minutes: 60, MaxPlayers: 1, PriceCents: 2500, Offers: [{ Lessons: 5, PriceCents: 11000, ValidWeeks: 10 }] };
        expect(typeRefusal(ok)).toBeNull();
        for (const bad of [{ Name: 'x' }, { Minutes: 50 }, { Minutes: 255 }, { MaxPlayers: 5 }, { MaxPlayers: 0 }, { PriceCents: TYPE_RANGES.priceMax + 1 },
            { Offers: [{ Lessons: 1, PriceCents: 0, ValidWeeks: 1 }] }, { Offers: [{ Lessons: 5, PriceCents: 0, ValidWeeks: 0 }] },
            { Offers: Array.from({ length: 6 }, () => ({ Lessons: 5, PriceCents: 0, ValidWeeks: 4 })) }]) {
            expect({ bad, code: typeRefusal({ ...ok, ...bad }) }).toEqual({ bad, code: 118086 });
        }
        expect(settingsRefusal(DEFAULT_LESSON_SETTINGS)).toBeNull();
        for (const bad of [{ BillAt: 'monthly' }, { LateCancel: 'most' }, { DueDays: SETTINGS_RANGES.dueMax + 1 }, { CancelHours: 169 }, { NoShowCents: -1 }]) {
            expect(settingsRefusal({ ...DEFAULT_LESSON_SETTINGS, ...bad } as typeof DEFAULT_LESSON_SETTINGS)).toBe(118100);
        }
    });

    it('a minor on the lesson\'s day (no birth date = a minor); the money at booking, at a cancel, at the mark; a pack\'s use', () => {
        expect(isMinorOn(null, '2027-01-12')).toBe(true);
        expect(isMinorOn('2017-04-12', '2027-01-12')).toBe(true);
        expect(isMinorOn('2009-01-12', '2027-01-12')).toBe(false);          // 18 that day
        expect(isMinorOn('2009-01-13', '2027-01-12')).toBe(true);
        expect([bookBill('booking', 2500, false), bookBill('held', 2500, false), bookBill('booking', 2500, true)]).toEqual([2500, 0, 0]);
        const c = { late: false, waive: false, rule: 'all' as const, priceCents: 2500, fromPack: false };
        expect(cancelOwes(c)).toEqual({ billCents: 0, packBack: false });
        expect(cancelOwes({ ...c, fromPack: true })).toEqual({ billCents: 0, packBack: true });
        expect(cancelOwes({ ...c, late: true })).toEqual({ billCents: 2500, packBack: false });
        expect(cancelOwes({ ...c, late: true, rule: 'half', priceCents: 2501 })).toEqual({ billCents: 1251, packBack: false });
        expect(cancelOwes({ ...c, late: true, rule: 'none', fromPack: true })).toEqual({ billCents: 0, packBack: true });
        expect(cancelOwes({ ...c, late: true, fromPack: true })).toEqual({ billCents: 0, packBack: false });
        expect(cancelOwes({ ...c, late: true, waive: true, fromPack: true })).toEqual({ billCents: 0, packBack: true });
        expect([markOwes('held', 'held', 2500, false), markOwes('no_show', 'held', 2500, false), markOwes('', 'held', 2500, false), markOwes('', 'booking', 2500, false),
            markOwes('held', 'booking', 2500, true)]).toEqual([2500, 2500, 0, 2500, 0]);
        const pack = { MemberID: 3, TypeID: 7, Status: 'active', Lessons: 5, Used: 4, ValidUntil: '2027-03-01' };
        expect(packUsable(pack, 3, 7, '2027-03-01')).toBe(true);
        expect(packUsable(pack, 3, 7, '2027-03-02')).toBe(false);
        expect(packUsable({ ...pack, Used: 5 }, 3, 7, '2027-02-01')).toBe(false);
        expect(packUsable(pack, 4, 7, '2027-02-01')).toBe(false);
        expect(packUsable(pack, 3, 8, '2027-02-01')).toBe(false);
        expect(packUsable({ ...pack, Status: 'cancelled' }, 3, 7, '2027-02-01')).toBe(false);
        expect(packValidUntil('2027-01-12', 10)).toBe('2027-03-23');
    });

    it('the charge names (always Croatian, as the slips) and the coach hours\' CSV', () => {
        expect(lessonChargeName('Privatni sat 60 min', '2027-01-12 17:00', '2027-01-12 18:00', false)).toBe('Privatni sat 60 min, 12.1. 17:00-18:00');
        expect(lessonChargeName('Privatni sat 60 min', '2027-01-02 09:00', '2027-01-02 09:45', true)).toBe('Privatni sat 60 min, 2.1. 09:00-09:45, kasno otkazano');
        expect(packChargeName(5, 'Privatni sat 60 min')).toBe('Paket 5 × Privatni sat 60 min');
        expect(noShowChargeName('Privatni sat 60 min', '2027-01-12 17:00')).toBe('Nedolazak: Privatni sat 60 min, 12.1. 17:00');
        const csv = hoursCsv([{ CoachName: 'Toni Reketić', Month: '202701', Held: 6, Minutes: 330, Players: 7, NoShow: 1, Unmarked: 0, Cancelled: 2 },
            { CoachName: '=SUM(A1)', Month: '202701', Held: 0, Minutes: 0, Players: 0, NoShow: 0, Unmarked: 0, Cancelled: 0 }]).toString('utf8');
        expect(csv.startsWith('\uFEFF')).toBe(true);
        const lines = csv.slice(1).split('\r\n');
        expect(lines[0]).toBe(HOURS_COLUMNS.join(';'));
        expect(lines[1]).toBe('Toni Reketić;01/2027;6;330;5,50;7;1;0;2');
        expect(lines[2].startsWith("'=SUM(A1)")).toBe(true);
    });
});

describe('the procs say the same (mysql/proc/Lessons/)', () => {
    it('THE DEFAULTS are written once in each place: DEFAULT_LESSON_SETTINGS = LessonSettingsRead = the table\'s defaults', () => {
        const block = /LESSON-DEFAULTS-BEGIN([\s\S]*?)LESSON-DEFAULTS-END/.exec(proc('LessonSettingsRead'))?.[1] ?? '';
        const set = Object.fromEntries([...block.matchAll(/_(\w+) = ('?)(\w+)\2/g)].map((m) => [m[1], m[2] ? m[3] : Number(m[3])]));
        expect(set).toEqual(DEFAULT_LESSON_SETTINGS);
        const table = read('mysql/tables/332_LessonSettings.sql');
        expect(table).toMatch(/`BillAt`\s+enum\('booking','held'\)[^\n]*DEFAULT 'booking'/);
        expect(table).toMatch(/`DueDays`[^\n]*DEFAULT '8'/);
        expect(table).toMatch(/`CancelHours`[^\n]*DEFAULT '24'/);
        expect(table).toMatch(/`LateCancel`\s+enum\('none','half','all'\)[^\n]*DEFAULT 'all'/);
        expect(table).toMatch(/`NoShowCents`[^\n]*DEFAULT '0'/);
    });

    it('THE LIMITS: the type\'s and the settings\' checks are the TS ranges', () => {
        const t = proc('LessonTypeSave');
        expect(t).toContain(`_Minutes < ${String(TYPE_RANGES.minutesMin)} OR _Minutes > ${String(TYPE_RANGES.minutesMax)} OR MOD(_Minutes, ${String(TYPE_RANGES.minutesStep)}) <> 0`);
        expect(t).toContain(`_MaxPlayers < ${String(TYPE_RANGES.playersMin)} OR _MaxPlayers > ${String(TYPE_RANGES.playersMax)}`);
        expect(t).toContain(`_PriceCents > ${String(TYPE_RANGES.priceMax)}`);
        expect(t).toContain(`JSON_LENGTH(_Offers) > ${String(TYPE_RANGES.offersMax)}`);
        const s = proc('ClubLessonSettingsSave');
        expect(s).toContain(`_DueDays > ${String(SETTINGS_RANGES.dueMax)}`);
        expect(s).toContain(`_CancelHours > ${String(SETTINGS_RANGES.cancelHoursMax)}`);
        expect(s).toContain(`_NoShowCents > ${String(SETTINGS_RANGES.noShowMax)}`);
        const o = proc('LessonSlotsOpen');
        expect(o).toContain('myfirst > DATE(mynow) + INTERVAL 180 DAY');
        expect(o).toContain('myuntil > myfirst + INTERVAL 98 DAY');
        expect(o).toContain('IF myn > 200 THEN');
    });

    it('EVERY WRITER asks its role, then ClubWriteCheck, then the feature; what reaches a parent asks ClubSendCheck', () => {
        for (const name of ['ClubLessonCoachSet', 'ClubLessonSettingsSave', 'LessonTypeSave', 'LessonSlotsOpen']) {
            const sql = proc(name);
            const role = sql.indexOf('SELECT 117002 AS exit_code');
            const write = sql.search(/CALL `Club(?:Feature)?WriteCheck`\(/);
            const feature = sql.indexOf("CALL `ClubFeatureCheck`(_ClubID, 'lessons', mycode);");
            expect({ name, ok: role > 0 && write > role && feature > write }).toEqual({ name, ok: true });
        }
        for (const name of ['LessonBook', 'LessonCancel', 'LessonMark', 'LessonSlotRemove', 'LessonPackCancel']) {
            const sql = proc(name);
            expect({ name, write: /CALL `Club(?:Feature)?WriteCheck`\(/.test(sql) }).toEqual({ name, write: true });
            expect({ name, before: sql.search(/CALL `Club(?:Feature)?WriteCheck`\(/) < sql.indexOf('START TRANSACTION') }).toEqual({ name, before: true });
        }
        const book = proc('LessonBook');
        expect(book.indexOf("CALL `ClubSendCheck`(myclub, 'parents', mycode);")).toBeGreaterThan(book.search(/CALL `Club(?:Feature)?WriteCheck`\(/));
        expect(proc('LessonCancel')).toContain("CALL `ClubSendCheck`(myclub, 'parents', mysend);");
        // never as a helper: own or full only (MemberAccessCheck), the staff for any member
        expect(book).toMatch(/IF myfor = 0 OR \(mystaff = 0 AND \(mylevel NOT IN \('own', 'full'\) OR mymemberclub <> myclub\)\) THEN\s+SELECT 118103/);
        // a minor: the coach's clearance on the lesson's day, the code neutral
        expect(book).toMatch(/IF mybirth IS NULL OR mybirth > DATE\(mystartl\) - INTERVAL 18 YEAR THEN\s+CALL `LessonCoachMinorsOk`\(myclub, mycoachid, DATE\(mystartl\), myok, mywhy\);\s+IF myok = 0 THEN\s+SELECT 118094/);
        expect(proc('LessonFreeGet')).toContain('CALL `LessonCoachMinorsOk`(');
        for (const name of readdirSync(join(API_ROOT, 'mysql/proc/Lessons')).map((f) => f.replace(/\.sql$/, ''))) {
            const internal = /-- INTERNAL/.test(proc(name));
            expect({ name, listed: (LESSON_PROCS as readonly string[]).includes(name) }).toEqual({ name, listed: !internal });
        }
    });

    it('A SLOT HOLDS ITS COURT in the two places that read the court: CourtBusyFill (kind "lesson") and BookingCreate under the court\'s lock (118083)', () => {
        const view = read('mysql/tables/333_LessonSlotsHolding.sql');
        expect(view).toContain('CREATE OR REPLACE VIEW `LessonSlotsHolding`');
        expect(view).toMatch(/s\.`Status` = 'open' AND s\.`PlaceID` IS NOT NULL/);
        expect(read('mysql/proc/Courts/CourtBusyFill.sql')).toMatch(/'lesson', h\.`SlotID`/);
        const create = read('mysql/proc/Courts/BookingCreate.sql');
        const lock = create.indexOf('FOR UPDATE');
        const held = create.indexOf('FROM `LessonSlotsHolding` h');
        expect(lock).toBeGreaterThan(0);
        expect(held).toBeGreaterThan(lock);
        expect(create.slice(held, held + 400)).toMatch(/ROLLBACK;\s+SELECT 118083 AS exit_code/);
        const open = proc('LessonSlotsOpen');
        expect(open.indexOf('SELECT p.`PlaceID` INTO mylock FROM `Places` p WHERE p.`PlaceID` = myplace FOR UPDATE;')).toBeLessThan(open.indexOf('INNER JOIN `Bookings` b ON b.`PlaceID` = myplace'));
        expect(open).toContain('INNER JOIN `LessonSlotsHolding` h ON h.`PlaceID` = myplace');
        // the board's day sheet names the coach; a member sees "zauzeto"
        expect(read('mysql/proc/Courts/BookingDayGet.sql')).toContain("WHEN t.`Kind` = 'lesson' AND mystaff = 1 THEN t.`Title`");
    });

    it('THE CHARGE IS MADE IN ONE PLACE (LessonChargeMake: a fee of IncomeType training, no plan, a court-range number); the names are the TS ones', () => {
        const make = proc('LessonChargeMake');
        expect(make).toMatch(/'fee', NULL, myplanno, LEFT\(IFNULL\(_Name, ''\), 80\), 'training'/);
        expect(make).toContain('CALL `CourtPlanNoNext`(');
        expect(make).toContain('CALL `FeeReference`(');
        expect(make).toMatch(/CALL `SlipsMakeForCharge`\(_ChargeID, 0, _Slips, mywhy\);/);
        for (const name of ['LessonBook', 'LessonPlayerBill', 'LessonMark']) {
            expect({ name, make: proc(name).includes('CALL `LessonChargeMake`(') || proc(name).includes('CALL `LessonPlayerBill`(') }).toEqual({ name, make: true });
            expect(proc(name)).not.toMatch(/INSERT INTO `Charges`/);
        }
        // the court's drop takes a lesson's charge too (a training fee without a plan, numbered 9001-9999; task 74 added the entry fee)
        expect(read('mysql/proc/CourtPrices/CourtChargeDrop.sql')).toMatch(/mytype IN \('training', 'event_fee'\) AND myfeeplan IS NULL AND myplanno BETWEEN 9001 AND 9999/);
        expect(proc('LessonPlayerBill')).toContain("IF(mylate = 1, ', kasno otkazano', '')");
        expect(proc('LessonBook')).toContain("CONCAT('Paket ', myofferlessons, ' × ', mytypename)");
        expect(proc('LessonMark')).toContain("CONCAT('Nedolazak: ', LEFT(mytypename, 48), ', ', DAY(mystartl), '.', MONTH(mystartl), '. ', DATE_FORMAT(mystartl, '%H:%i'))");
    });

    it('the codes: in the registry; no such slot, lesson, pack, person a 403; the DTOs\' codes', () => {
        const reg = new ErrorCodeService();
        for (let c = 118083; c <= 118103; c++) expect({ c, has: reg.giveMeMessage(String(c)).length > 0 }).toEqual({ c, has: true });
        for (const c of [42219, 42220, 42221, 42222, 42223, 42224]) expect({ c, has: reg.giveMeMessage(String(c)).length > 0 }).toEqual({ c, has: true });
        for (const c of [118090, 118096, 118101, 118103]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(true);
        for (const c of [118094, 118095, 118097]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(false);
        // the minor's refusal names none of the reasons
        expect(reg.giveMeMessage('118094')).not.toMatch(/uvjerenj|zabran|kazn/i);
        const good = { Name: 'Privatni sat 60 min', Minutes: 60, MaxPlayers: 1, PriceCents: 2500, Offers: [{ Lessons: 5, PriceCents: 11000, ValidWeeks: 10 }] };
        expect(codes(plainToInstance(LessonTypeDto, good))).toEqual([]);
        expect(codes(plainToInstance(LessonTypeDto, { ...good, MaxPlayers: 5 }))).toContain('42220');
        expect(codes(plainToInstance(LessonTypeDto, { ...good, Offers: [{ Lessons: 1, PriceCents: 0, ValidWeeks: 1 }] }))).toContain('42220');
        expect(codes(plainToInstance(LessonSettingsDto, DEFAULT_LESSON_SETTINGS))).toEqual([]);
        expect(codes(plainToInstance(LessonSettingsDto, { ...DEFAULT_LESSON_SETTINGS, BillAt: 'monthly' }))).toContain('42222');
        expect(codes(plainToInstance(LessonSlotsDto, { CoachUserID: 4, PlaceID: 3, StartLocal: '2027-01-12 17:00', EndLocal: '2027-01-12 18:00', RepeatUntil: '2027-02-02' }))).toEqual([]);
        expect(codes(plainToInstance(LessonSlotsDto, { CoachUserID: 4, StartLocal: '2027-01-12', EndLocal: '2027-01-12 18:00' }))).toContain('42221');
        expect(codes(plainToInstance(LessonBookDto, { SlotID: 1, TypeID: 2, ForMemberID: 3, OfferID: 4 }))).toEqual([]);
        expect(codes(plainToInstance(LessonBookDto, { SlotID: 1, TypeID: 2 }))).toContain('42223');
    });

    it('the transform v23 -> v24 is the tables: every new table word for word, the view, the two enums, the version', () => {
        const tr = read('mysql/transform/ver23_to_ver24.sql');
        const create = (sql: string, t: string): string => new RegExp(`CREATE TABLE IF NOT EXISTS \`${t}\` \\([\\s\\S]*?\\) ENGINE=InnoDB[^;]*;`).exec(sql)?.[0] ?? `missing ${t}`;
        for (const f of TABLES) {
            const t = f.replace(/^\d+_/, '');
            expect({ t, same: create(tr, t) === create(read(`mysql/tables/${f}.sql`), t) }).toEqual({ t, same: true });
        }
        const view = (s: string): string => /CREATE OR REPLACE VIEW `LessonSlotsHolding`[\s\S]*?;/.exec(s)?.[0] ?? 'missing view';
        expect(view(tr)).toBe(view(read('mysql/tables/333_LessonSlotsHolding.sql')));
        const enumOf = (s: string, col: string): string => new RegExp(`\`${col}\`\\s+(?:ENUM|enum)\\(([^)]*)\\)`).exec(s)?.[1] ?? '';
        // the table's list starts with the transform's (a later task appends: task 73's ladder_* types)
        expect(enumOf(read('mysql/tables/29_Notifications.sql'), 'Type').startsWith(enumOf(tr, 'Type'))).toBe(true);
        expect(enumOf(tr, 'Type')).toContain("'lesson_booked','lesson_cancelled'");
        // the table's list starts with the transform's (a later task appends: task 79's 'squad')
        expect(enumOf(read('mysql/tables/286_SensitiveAccessLog.sql'), 'Context').startsWith(enumOf(tr, 'Context'))).toBe(true);
        expect(enumOf(tr, 'Context')).toContain("'lesson'");
        expect(tr).toMatch(/INSERT INTO `VersionDB` \(`Version`\) SELECT 24 FROM DUAL WHERE NOT EXISTS/);
        expect(Number(read('mysql/currentDBversion.txt').trim())).toBeGreaterThanOrEqual(24);
        expect(read('mysql/defaultData/exportDefaultData.sql')).toMatch(/\(23\),\s*\(24\)/);
        // no 4-byte character in the new SQL (the procs and tables are loaded as utf8mb3 by some clients)
        for (const f of [...TABLES, '333_LessonSlotsHolding'].map((x) => `mysql/tables/${x}.sql`).concat(['mysql/transform/ver23_to_ver24.sql'],
            readdirSync(join(API_ROOT, 'mysql/proc/Lessons')).map((x) => `mysql/proc/Lessons/${x}`))) {
            expect({ f, fourByte: /[\u{10000}-\u{10FFFF}]/u.test(read(f)) }).toEqual({ f, fourByte: false });
        }
    });

    it('the erase and the export know every new table with a person; the data-rights page names them', () => {
        const erase = read('mysql/proc/Users/AdminUserErase.sql');
        const exp = read('mysql/proc/Users/UserDataExportGet.sql');
        for (const t of ['LessonCoaches', 'LessonTypes', 'LessonPacks', 'LessonSlots', 'Lessons', 'LessonPlayers']) {
            expect({ t, erase: erase.includes(`\`${t}\``) }).toEqual({ t, erase: true });
            expect({ t, exp: exp.includes(`\`${t}\``) }).toEqual({ t, exp: true });
        }
        for (const s of ['lessonsByYou', 'lessonsForYou', 'lessonPacks', 'lessonSlotsYours', 'lessonsAsCoach']) expect(exp).toContain(`'${s}' AS _set`);
        const rights = read('docs/DATA-rights.md');
        for (const t of [...TABLES.map((f) => f.replace(/^\d+_/, '')), 'LessonSlotsHolding']) expect({ t, named: rights.includes(t) }).toEqual({ t, named: true });
    });
});
