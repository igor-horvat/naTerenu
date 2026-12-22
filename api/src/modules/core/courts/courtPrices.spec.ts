import { describe, expect, it } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { readFileSync } from 'fs';
import { join } from 'path';

import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import { ErrorCodeService } from '../../../common/errors/errorCode.service';
import {
    ALL_DAYS, COURT_PLAN_MAX, COURT_PLAN_NO, DEFAULT_PRICE_SETTINGS, FEE_PLAN_MAX, MAX_DUE_DAYS, MAX_HOUR_CENTS, MAX_STOP_CENTS, bookingChargeName, cancelBill,
    courtPrice, hoursWord, lateCancelCents, monthlyChargeName, noShowChargeName, overdueStops, priceRuleClash, priceRuleRefusal, ruleWord, settingsRefusal,
    type PriceRule,
} from './courtPriceRules';
import { COURT_PROCS } from './courts.service';
import { BookingCancelDto, BookingNoShowDto, CourtPriceRuleDto, CourtPriceSettingsDto } from './dto';

/**
 * TASK 71 WITHOUT A DATABASE (PLAN §4.18 steps 11-16): the prices' pure rules (courtPriceRules.ts; courtPrices.db.spec.ts runs
 * courtPrice against CourtPriceFill on random input), the defaults and limits written once in each place, the charge's names as
 * the procs build them, the DTOs, and the procs' shape: every writer asks ClubWriteCheck after its role check, a charge is made
 * in ONE place (CourtChargeMake), the transform is the tables.
 */
const API_ROOT = join(__dirname, '../../../..');
const read = (rel: string): string => readFileSync(join(API_ROOT, rel), 'utf8');
const proc = (name: string): string => read(`mysql/proc/CourtPrices/${name}.sql`);
const courtProc = (name: string): string => read(`mysql/proc/Courts/${name}.sql`);
const codes = (o: object): string[] => validateSync(o).flatMap(function walk(e): string[] {
    return [...Object.values(e.constraints ?? {}), ...(e.children ?? []).flatMap(walk)];
});
const rule = (over: Partial<PriceRule>): PriceRule => ({
    RuleID: 1, PlaceID: null, Label: '', Days: ALL_DAYS, FromTime: '18:00', ToTime: '24:00', FromDate: null, ToDate: null,
    MemberCents: 800, GuestCents: 1200, LightsCents: 0, ...over,
});
// 2027-01-12 is a Tuesday (weekday 1)
const ask = { placeID: 5, lights: false, day: '2027-01-12', start: 19 * 60, end: 20 * 60, guest: false };

describe('the court prices (courtPriceRules.ts; PLAN §4.18 step 11)', () => {
    it('THE TASK\'S PRICES: members free in the day and 8 EUR an hour after 18:00, guests 12 EUR; a member with a guest 19-20 = 12 EUR', () => {
        const rules = [rule({ RuleID: 1, Label: 'Dan', FromTime: '07:00', ToTime: '18:00', MemberCents: 0, GuestCents: 1200 }), rule({ RuleID: 2, Label: 'Večer' })];
        expect(courtPrice(rules, { ...ask, guest: true }).cents).toBe(1200);
        expect(courtPrice(rules, ask).cents).toBe(800);
        expect(courtPrice(rules, { ...ask, start: 10 * 60, end: 11 * 60 }).cents).toBe(0);
        const across = courtPrice(rules, { ...ask, start: 17 * 60, end: 19 * 60 });
        expect(across).toEqual({ cents: 800, lines: [
            { From: 1020, To: 1080, Minutes: 60, PerHour: 0, LightsPerHour: 0, RuleID: 1, Label: 'Dan' },
            { From: 1080, To: 1140, Minutes: 60, PerHour: 800, LightsPerHour: 0, RuleID: 2, Label: 'Večer' },
        ] });
        // before 07:00 no rule: free, a line without a rule
        expect(courtPrice(rules, { ...ask, start: 6 * 60, end: 7 * 60 })).toEqual({ cents: 0, lines: [{ From: 360, To: 420, Minutes: 60, PerHour: 0, LightsPerHour: 0, RuleID: null, Label: '' }] });
    });

    it('lights on a court with lights only; a court\'s own rule wins over the club\'s; the weekday and the period; half-hour sums rounded once', () => {
        const club = rule({ RuleID: 1, LightsCents: 300 });
        expect(courtPrice([club], { ...ask, lights: true }).cents).toBe(1100);
        expect(courtPrice([club], ask).cents).toBe(800);
        const own = rule({ RuleID: 9, PlaceID: 5, FromTime: '19:30', ToTime: '21:00', MemberCents: 1000 });
        expect(courtPrice([club, own], ask).lines.map((l) => [l.From, l.RuleID, l.PerHour])).toEqual([[1140, 1, 800], [1170, 9, 1000]]);
        expect(courtPrice([club, own], { ...ask, placeID: 6 }).cents).toBe(800);              // another court: the club's
        expect(courtPrice([rule({ Days: 1 })], ask).cents).toBe(0);                           // Mondays only
        expect(courtPrice([rule({ Days: 2 })], ask).cents).toBe(800);                         // Tuesdays
        expect(courtPrice([rule({ FromDate: '2027-04-01', ToDate: '2027-10-31' })], ask).cents).toBe(0);   // summer only
        expect(courtPrice([rule({ FromDate: null, ToDate: '2027-01-12' })], ask).cents).toBe(800);        // open on one side
        // 30 minutes at 7,25 EUR an hour = 3,625 -> 3,63 (half up, once at the end)
        expect(courtPrice([rule({ MemberCents: 725 })], { ...ask, end: 19 * 60 + 30 }).cents).toBe(363);
        // the end of the day: 23:00-24:00
        expect(courtPrice([rule({})], { ...ask, start: 23 * 60, end: 1440 }).cents).toBe(800);
        expect(courtPrice([rule({})], { ...ask, end: ask.start })).toEqual({ cents: 0, lines: [] });
    });

    it('a rule\'s checks (118077) and the overlap (118078) in one scope only; ruleWord names it', () => {
        const ok = { PlaceID: null, Label: 'Večer', Days: 31, FromTime: '18:00', ToTime: '24:00', FromDate: null, ToDate: null, MemberCents: 0, GuestCents: 100000, LightsCents: 0 };
        expect(priceRuleRefusal(ok)).toBeNull();
        for (const bad of [{ Days: 0 }, { Days: 128 }, { FromTime: '18:15' }, { ToTime: '24:30' }, { ToTime: '18:00' }, { FromDate: '2027-02-30' },
            { FromDate: '2027-05-01', ToDate: '2027-04-01' }, { MemberCents: -1 }, { GuestCents: MAX_HOUR_CENTS + 1 }, { LightsCents: 1.5 }, { Label: 'x'.repeat(61) }]) {
            expect({ bad, code: priceRuleRefusal({ ...ok, ...bad }) }).toEqual({ bad, code: 118077 });
        }
        const have = [rule({ RuleID: 4, Days: 31, Label: 'Večer' }), rule({ RuleID: 2, PlaceID: 5, Label: '', FromTime: '07:00', ToTime: '09:00' })];
        expect(priceRuleClash(have, rule({ RuleID: 0, Days: 16, FromTime: '20:00', ToTime: '22:00' }))?.RuleID).toBe(4);
        expect(priceRuleClash(have, rule({ RuleID: 0, Days: 96 }))).toBeNull();                              // the weekend
        expect(priceRuleClash(have, rule({ RuleID: 0, FromTime: '07:00', ToTime: '18:00' }))).toBeNull();     // touching
        expect(priceRuleClash(have, rule({ RuleID: 0, PlaceID: 5 }))).toBeNull();                            // a court's own over the club's
        expect(priceRuleClash(have, rule({ RuleID: 0, PlaceID: 5, FromTime: '08:00', ToTime: '10:00' }))?.RuleID).toBe(2);
        expect(priceRuleClash(have, rule({ RuleID: 4, Days: 31 }))).toBeNull();                              // itself, changed
        expect(priceRuleClash(have, rule({ RuleID: 0, FromDate: '2027-04-01', ToDate: '2027-10-31' }))?.RuleID).toBe(4);   // all year meets the summer
        expect(priceRuleClash([rule({ RuleID: 3, FromDate: '2027-04-01', ToDate: '2027-10-31' })], rule({ RuleID: 0, FromDate: '2027-11-01', ToDate: null }))).toBeNull();
        expect(ruleWord(have[0])).toBe('Večer');
        expect(ruleWord(have[1])).toBe('07:00-09:00');
    });

    it('billing: the settings\' checks (118079), the late rule, a cancel, the overdue stop', () => {
        expect(settingsRefusal(DEFAULT_PRICE_SETTINGS)).toBeNull();
        for (const bad of [{ Billing: 'weekly' }, { LateCancel: 'most' }, { DueDays: -1 }, { DueDays: MAX_DUE_DAYS + 1 }, { NoShowCents: MAX_HOUR_CENTS + 1 }, { StopOverdueCents: MAX_STOP_CENTS + 1 }]) {
            expect(settingsRefusal({ ...DEFAULT_PRICE_SETTINGS, ...bad } as typeof DEFAULT_PRICE_SETTINGS)).toBe(118079);
        }
        expect([lateCancelCents(1200, 'none'), lateCancelCents(1200, 'half'), lateCancelCents(1201, 'half'), lateCancelCents(1200, 'all')]).toEqual([0, 600, 601, 1200]);
        expect(cancelBill({ price: 1200, late: false, waive: false, rule: 'all' })).toBe(0);
        expect(cancelBill({ price: 1200, late: true, waive: false, rule: 'all' })).toBe(1200);
        expect(cancelBill({ price: 1200, late: true, waive: true, rule: 'all' })).toBe(0);
        expect(cancelBill({ price: 1200, late: true, waive: false, rule: 'half' })).toBe(600);
        expect(overdueStops({ stopCents: 0, overdueCents: 99999, staff: false })).toBe(false);   // off by default
        expect(overdueStops({ stopCents: 2000, overdueCents: 3000, staff: false })).toBe(true);
        expect(overdueStops({ stopCents: 2000, overdueCents: 2000, staff: false })).toBe(false);
        expect(overdueStops({ stopCents: 2000, overdueCents: 3000, staff: true })).toBe(false);
    });

    it('the charge\'s names (always Croatian, as the slips): the month, a booking, a late cancel, a no-show', () => {
        expect(monthlyChargeName('202611', 360)).toBe('Tereni, studeni 2026: 6 h');
        expect(monthlyChargeName('202701', 450)).toBe('Tereni, siječanj 2027: 7,5 h');
        expect([hoursWord(60), hoursWord(90), hoursWord(425)]).toEqual(['1', '1,5', '7,08']);
        expect(bookingChargeName('Teren 1', '2026-11-12 19:00', '2026-11-12 20:00')).toBe('Teren 1, 12.11. 19:00-20:00');
        expect(bookingChargeName('Teren 1', '2026-11-02 23:00', '2026-11-03 00:00', true)).toBe('Teren 1, 2.11. 23:00-24:00, kasno otkazano');
        expect(noShowChargeName('Teren 2', '2026-11-12 19:00')).toBe('Nedolazak: Teren 2, 12.11. 19:00');
    });
});

describe('the procs say the same (mysql/proc/CourtPrices/)', () => {
    it('THE DEFAULTS are written once in each place: DEFAULT_PRICE_SETTINGS = CourtPriceSettingsRead = the table\'s defaults', () => {
        const block = /PRICE-DEFAULTS-BEGIN([\s\S]*?)PRICE-DEFAULTS-END/.exec(proc('CourtPriceSettingsRead'))?.[1] ?? '';
        const set = Object.fromEntries([...block.matchAll(/_(\w+) = ('?)(\w+)\2/g)].map((m) => [m[1], m[2] ? m[3] : Number(m[3])]));
        expect(set).toEqual(DEFAULT_PRICE_SETTINGS);
        const table = read('mysql/tables/324_CourtPriceSettings.sql');
        expect(table).toMatch(/`Billing`\s+enum\('booking','monthly'\)[^\n]*DEFAULT 'booking'/);
        expect(table).toMatch(/`DueDays`[^\n]*DEFAULT '8'/);
        expect(table).toMatch(/`LateCancel`\s+enum\('none','half','all'\)[^\n]*DEFAULT 'all'/);
        expect(table).toMatch(/`StopOverdueCents`[^\n]*DEFAULT '0'/);
    });

    it('THE LIMITS: the settings\' and the rule\'s checks are the TS limits; fee plans stop at 8999, the courts take 9000-9999', () => {
        const s = proc('ClubCourtPriceSettingsSave');
        expect(s).toContain(`_DueDays > ${String(MAX_DUE_DAYS)}`);
        expect(s).toContain(`IFNULL(_NoShowCents, 0) > ${String(MAX_HOUR_CENTS)}`);
        expect(s).toContain(`IFNULL(_StopOverdueCents, 0) > ${String(MAX_STOP_CENTS)}`);
        const r = proc('ClubCourtPriceRuleSave');
        expect(r).toContain(`IFNULL(_MemberCents, 0) > ${String(MAX_HOUR_CENTS)}`);
        expect(r).toContain("NOT REGEXP '^([01][0-9]|2[0-3]):(00|30)$'");
        expect(r).toContain("NOT REGEXP '^(([01][0-9]|2[0-3]):(00|30)|24:00)$'");
        // the overlap: the same scope (<=>), a shared weekday bit, minute and day
        expect(r).toMatch(/r\.`PlaceID` <=> myplace AND \(r\.`Days` & _Days\) <> 0\s+AND r\.`FromTime` < myto AND myfrom < r\.`ToTime`/);
        expect(r).toMatch(/SELECT c\.`ClubID` INTO myclash FROM `Clubs` c WHERE c\.`ClubID` = _ClubID FOR UPDATE;/);
        const next = proc('CourtPlanNoNext');
        expect(next).toContain(String(COURT_PLAN_NO));
        expect(next).toContain(String(COURT_PLAN_MAX));
        expect(read('mysql/proc/Fees/ClubFeePlanSave.sql')).toContain(`IF myno > ${String(FEE_PLAN_MAX)} THEN`);
    });

    it('THE CHARGE IS MADE IN ONE PLACE (CourtChargeMake: a fee of IncomeType court, no plan, its reference, the credit first, its slips)', () => {
        const make = proc('CourtChargeMake');
        expect(make).toMatch(/VALUES \(myclub, _MemberID, 'fee', NULL, myplanno, LEFT\(IFNULL\(_Name, ''\), 80\), 'court'/);
        expect(make).toContain('CALL `FeeReference`(mymemberno, _Period, myplanno, myref);');
        expect(make).toMatch(/CALL `MemberCreditApply`[\s\S]*CALL `SlipsMakeForCharge`\(_ChargeID, 0, _Slips, mywhy\);/);
        // every court charge goes through it: no other proc inserts into Charges with 'court'
        for (const name of ['CourtBookingBill', 'CourtChargesRun', 'BookingNoShowSet']) {
            expect(proc(name)).toContain('CALL `CourtChargeMake`(');
            expect(proc(name)).not.toMatch(/INSERT INTO `Charges`/);
        }
        expect(courtProc('BookingCreate')).not.toMatch(/INSERT INTO `Charges`/);
        expect(courtProc('BookingCreate')).toContain('CALL `CourtBookingBill`(mybooking,');
        expect(courtProc('BookingCancel')).toContain('CALL `CourtBookingBill`(_BookingID,');
        // a charge goes with its reason, what was paid released (never deleted)
        const drop = proc('CourtChargeDrop');
        expect(drop).toMatch(/UPDATE `PaymentAllocations` SET `Status` = 'undone'/);
        expect(drop).not.toMatch(/DELETE FROM `Charges`|DELETE FROM `PaymentAllocations`/);
    });

    it('THE NAMES the procs build are the TS ones (the month\'s words, the booking\'s, the no-show\'s)', () => {
        const run = proc('CourtChargesRun');
        expect(run).toContain("'siječanj', 'veljača', 'ožujak', 'travanj', 'svibanj',\n                    'lipanj', 'srpanj', 'kolovoz', 'rujan', 'listopad', 'studeni', 'prosinac'");
        expect(run).toContain("CONCAT('Tereni, ', ELT(");
        expect(proc('CourtBookingBill')).toContain("IF(DATE(myend) > DATE(mystart), '24:00', DATE_FORMAT(myend, '%H:%i')), IF(mylate = 1, ', kasno otkazano', '')");
        expect(proc('BookingNoShowSet')).toContain("CONCAT('Nedolazak: ', mycourt, ', ', DAY(mystart), '.', MONTH(mystart), '. ', DATE_FORMAT(mystart, '%H:%i'))");
    });

    it('EVERY WRITER asks its role, then ClubWriteCheck, then the feature; the late rule is BookingCancel\'s, only staff waive', () => {
        for (const name of ['ClubCourtPriceRuleSave', 'ClubCourtPriceRuleDelete', 'ClubCourtPriceSettingsSave', 'ClubCourtChargesRun']) {
            const sql = proc(name);
            const role = sql.indexOf('IF mypres = 0 AND mytreas = 0 THEN');
            const write = sql.indexOf('CALL `ClubWriteCheck`(_ClubID, mycode);');
            const feature = sql.indexOf("CALL `ClubFeatureCheck`(_ClubID, 'courtPrices', mycode);");
            expect({ name, ok: role > 0 && write > role && feature > write }).toEqual({ name, ok: true });
        }
        const ns = proc('BookingNoShowSet');
        expect(ns.indexOf('IF mystaff = 0 THEN')).toBeLessThan(ns.indexOf('CALL `ClubWriteCheck`(myclub, mycode);'));
        const cancel = courtProc('BookingCancel');
        expect(cancel).toContain('SET mywaive = IF(mystaff = 1 AND IFNULL(_Waive, 0) = 1, 1, 0);');
        expect(cancel).toContain("IF(mylaterule = 'none', 0, IF(mylaterule = 'half', (myprice + 1) DIV 2, myprice))");
        // the overdue stop: a member only, before anything is locked
        const create = courtProc('BookingCreate');
        expect(create).toMatch(/IF mystaff = 0 AND mystop > 0 AND myfor > 0 THEN\s+CALL `MemberOverdueGet`\(myfor, myoverdue\);\s+IF myoverdue > mystop THEN\s+SELECT 118080/);
        expect(create.indexOf('SELECT 118080')).toBeLessThan(create.indexOf('START TRANSACTION'));
        // the daily step: each club its own transaction under its row's lock
        expect(proc('CourtChargesDaily')).toMatch(/START TRANSACTION;\s+SELECT c\.`ClubID` INTO mylock FROM `Clubs` c WHERE c\.`ClubID` = myclub FOR UPDATE;\s+CALL `CourtChargesRun`/);
        for (const name of ['ClubCourtPricesGet', 'ClubCourtPriceRuleSave', 'ClubCourtPriceRuleDelete', 'ClubCourtPriceSettingsSave', 'ClubCourtChargesRun', 'BookingNoShowSet']) {
            expect(COURT_PROCS).toContain(name);
        }
    });

    it('the codes: in the registry, the no-such-rule a 403; the DTOs\' codes', () => {
        const reg = new ErrorCodeService();
        for (const c of [42216, 42217, 42218, 118077, 118078, 118079, 118080, 118081, 118082]) expect({ c, has: reg.giveMeMessage(String(c)).length > 0 }).toEqual({ c, has: true });
        expect(reg.giveMeMessage('118078')).toContain('{{rule}}');
        expect(FORBIDDEN_EXIT_CODES.has(118081)).toBe(true);
        expect(FORBIDDEN_EXIT_CODES.has(118080)).toBe(false);
        const good = { PlaceID: 0, Label: 'Večer', Days: 31, FromTime: '18:00', ToTime: '24:00', FromDate: null, ToDate: '', MemberCents: 800, GuestCents: 1200 };
        expect(codes(plainToInstance(CourtPriceRuleDto, good))).toEqual([]);
        expect(codes(plainToInstance(CourtPriceRuleDto, { ...good, FromTime: '18:15' }))).toContain('42216');
        expect(codes(plainToInstance(CourtPriceRuleDto, { ...good, ToTime: '24:30' }))).toContain('42216');
        expect(codes(plainToInstance(CourtPriceRuleDto, { ...good, Days: 0 }))).toContain('42216');
        expect(codes(plainToInstance(CourtPriceRuleDto, { ...good, FromDate: '2027-13-01' }))).toContain('42216');
        expect(codes(plainToInstance(CourtPriceRuleDto, { ...good, MemberCents: MAX_HOUR_CENTS + 1 }))).toContain('42216');
        expect(codes(plainToInstance(CourtPriceSettingsDto, DEFAULT_PRICE_SETTINGS))).toEqual([]);
        expect(codes(plainToInstance(CourtPriceSettingsDto, { ...DEFAULT_PRICE_SETTINGS, Billing: 'weekly' }))).toContain('42217');
        expect(codes(plainToInstance(CourtPriceSettingsDto, { ...DEFAULT_PRICE_SETTINGS, DueDays: 91 }))).toContain('42217');
        expect(codes(plainToInstance(BookingNoShowDto, { On: true }))).toEqual([]);
        expect(codes(plainToInstance(BookingNoShowDto, { On: 2 }))).toContain('42218');
        expect(codes(plainToInstance(BookingCancelDto, { Reason: 'Kiša', Waive: 1 }))).toEqual([]);
        expect(codes(plainToInstance(BookingCancelDto, { Waive: 'yes' }))).toContain('42218');
    });

    it('the transform v22 -> v23 is the tables: the two new tables word for word, every new column of Bookings, the enum, the type, the version', () => {
        const tr = read('mysql/transform/ver22_to_ver23.sql');
        const create = (sql: string, t: string): string => new RegExp(`CREATE TABLE IF NOT EXISTS \`${t}\` \\([\\s\\S]*?\\) ENGINE=InnoDB[^;]*;`).exec(sql)?.[0] ?? `missing ${t}`;
        expect(create(tr, 'CourtPriceRules')).toBe(create(read('mysql/tables/323_CourtPriceRules.sql'), 'CourtPriceRules'));
        expect(create(tr, 'CourtPriceSettings')).toBe(create(read('mysql/tables/324_CourtPriceSettings.sql'), 'CourtPriceSettings'));
        const bookings = read('mysql/tables/321_Bookings.sql');
        for (const c of ['CancelLate', 'Priced', 'PriceCents', 'PriceGuest', 'PriceLines', 'BillCents', 'ChargeID', 'NoShow', 'NoShowAt', 'NoShowByUserID', 'NoShowByName', 'FeeChargeID']) {
            expect(tr).toContain(`COLUMN_NAME = '${c}'`);
            expect(bookings).toMatch(new RegExp(`\`${c}\`\\s`));
        }
        for (const k of ['IX_Bookings_Bill', 'IX_Bookings_Charge', 'IX_Bookings_FeeCharge', 'FK_Bookings_Charges', 'FK_Bookings_FeeCharges']) {
            expect(tr).toContain(k);
            expect(bookings).toContain(k);
        }
        const enumOf = (s: string): string => /`IncomeType`\s+(enum\([^)]*\))/.exec(s)?.[1] ?? '';
        expect(enumOf(tr)).toBe(enumOf(read('mysql/tables/233_Charges.sql')));
        expect(enumOf(tr)).toContain("'court'");
        expect(tr).toContain("VALUES ('in', 'court', 'Najam terena', 'Court rental', 'plan', 75, 1)");
        expect(read('mysql/defaultData/treasuryTypes.sql')).toMatch(/\('in',\s+'court',\s+'Najam terena',\s+'Court rental',\s+'plan', 75\)/);
        expect(tr).toMatch(/INSERT INTO `VersionDB` \(`Version`\) SELECT 23 FROM DUAL WHERE NOT EXISTS/);
        expect(Number(read('mysql/currentDBversion.txt').trim())).toBeGreaterThanOrEqual(23);   // 24 since task 72
        expect(read('mysql/defaultData/exportDefaultData.sql')).toMatch(/\(22\),\s*\(23\)/);
    });

    it('the erase and the export know the booking\'s new person columns; the data-rights page names the two tables', () => {
        const erase = read('mysql/proc/Users/AdminUserErase.sql');
        expect(erase).toContain('UPDATE `Bookings` SET `NoShowByName` = myformer WHERE `NoShowByUserID` = _TargetUserID;');
        expect(erase).toContain('UPDATE `Bookings` SET `NoShowByUserID` = NULL WHERE `NoShowByUserID` = _TargetUserID;');
        expect(read('mysql/proc/Users/UserDataExportGet.sql')).toContain("SELECT 'bookingsNoShowByYou' AS _set");
        const rights = read('docs/DATA-rights.md');
        for (const t of ['CourtPriceRules', 'CourtPriceSettings', 'bookingsNoShowByYou']) expect(rights).toContain(t);
    });
});
