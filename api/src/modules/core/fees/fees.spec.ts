import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import { CHECKLIST_LINES } from '../clubs/onboardingRules';
import { MEMBER_LIST_FIELDS } from '../members/memberRules';
import { ChargeIssueDto, ChargeReasonDto, FeePlanDto, FeeRuleDto, OpeningDto, RunDraftDto, RunLineDto } from './dto';
import { MAX_MEMBER_NO, MAX_PLAN_NO, REFERENCE_MODEL, feeReference, formatReference, isPeriod, isValidHr01, mod11ini, parseFeeReference } from './feeReference';
import {
    AMOUNT_FIELDS, CHARGE_STATUSES, FEE_STATE_FIELDS, type FeeRule, INCOME_TYPES, INVOICE_WARNING_TYPES, OWES_LONG_DAYS, type OpeningMember, type PlanShape, RHYTHMS,
    RULE_KINDS, RULE_REASONS, TAX_OPINIONS, chargeAmount, checkOpeningRows, dueDateFor, feeState, feeView, lineIssues, mayManageFees, maySeeFeesAsParent,
    parseAmountCents, periodLabel, planReaches, planRunsIn, ruleHolds, runPeriodFor, runTotals,
} from './feeRules';

/**
 * FEE PLANS AND CHARGES (task 12; PLAN §4.3, §4.4 step 1, §5.5, §5.12): the rules as pure functions, and the stored
 * procedures HELD TO THEM by reading their SQL (no database here: fees.db.spec.ts runs the reference and the amounts
 * against the local one, bin/e2eTask12.sh the whole flow through the API).
 */
const API = join(__dirname, '../../../..');
const strip = (sql: string): string => sql.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
const proc = (dir: string, name: string): string => strip(readFileSync(join(API, 'mysql/proc', dir, `${name}.sql`), 'utf8'));
const fee = (name: string): string => proc('Fees', name);
const table = (f: string): string => strip(readFileSync(join(API, 'mysql/tables', f), 'utf8'));
const feeProcs = (): Array<{ name: string; sql: string }> => readdirSync(join(API, 'mysql/proc/Fees')).filter((f) => f.endsWith('.sql'))
    .map((f) => ({ name: f.replace(/\.sql$/, ''), sql: fee(f.replace(/\.sql$/, '')) }));
const allProcs = (): Array<{ dir: string; name: string; sql: string }> => readdirSync(join(API, 'mysql/proc'))
    .filter((d) => !d.includes('.'))
    .flatMap((d) => readdirSync(join(API, 'mysql/proc', d)).filter((f) => f.endsWith('.sql')).map((f) => ({ dir: d, name: f.replace(/\.sql$/, ''), sql: proc(d, f.replace(/\.sql$/, '')) })));
interface VErr { constraints?: Record<string, string>; children?: VErr[] }
const flat = (e: VErr): string[] => [...Object.values(e.constraints ?? {}), ...(e.children ?? []).flatMap(flat)];
const codes = (o: object): string[] => (validateSync(o) as VErr[]).flatMap(flat);
/** The column names of the SELECT that follows `marker` in a proc (aliases win; `t`.`Col` -> Col). */
const setColumns = (sql: string, marker: string): string[] => {
    const from = sql.indexOf(marker);
    if (from < 0) return [];
    const body = sql.slice(from + marker.length, sql.indexOf(';', from));
    const cols: string[] = [];
    let depth = 0; let cur = '';
    for (const ch of body) {
        if (ch === '(') depth++;
        if (ch === ')') depth--;
        if (ch === ',' && depth === 0) { cols.push(cur); cur = ''; } else cur += ch;
        if (depth === 0 && /\sFROM\s$/.test(cur)) { cur = cur.replace(/\sFROM\s$/, ''); break; }
    }
    cols.push(cur);
    return cols.map((c) => c.trim()).filter(Boolean).map((c) => {
        const alias = /AS\s+`(\w+)`\s*$/.exec(c);
        if (alias) return alias[1];
        const plain = /`(\w+)`\s*$/.exec(c);
        return plain ? plain[1] : c;
    });
};

describe('THE REFERENCE: HR01 with the MOD11INI check digit (PLAN §4.4 step 1, question 21)', () => {
    it('FINA\'s examples', () => {
        expect(mod11ini('10230578901')).toBe(6);           // "HR01 102 - 3057 - 89016"
        expect(mod11ini('33444555666')).toBe(9);
        expect(isValidHr01('102-3057-89016')).toBe(true);
        expect(isValidHr01('102 - 3057 - 89016')).toBe(true);
        expect(isValidHr01('102-3057-89017')).toBe(false);
        expect(isValidHr01('334445556669')).toBe(true);
        // remainder 0 or 1 -> 0
        expect(mod11ini('0')).toBe(0);
        expect(() => mod11ini('12a')).toThrow();
        expect(() => mod11ini('')).toThrow();
    });

    it('ours: <member>-<YYYYMM>-<plan><K>; the plan\'s own example; the parts read back', () => {
        expect(REFERENCE_MODEL).toBe('HR01');
        expect(feeReference(1042, '202703', 3)).toBe('1042-202703-36');      // PLAN §4.4: "HR01 1042-202703-3K"
        expect(formatReference('1042-202703-36')).toBe('HR01 1042-202703-36');
        expect(feeReference(7, '202611', 1)).toBe('7-202611-12');
        expect(feeReference(5, '202610', 0)).toBe('5-202610-03');            // plan number 0 = the opening balance
        for (const r of ['1042-202703-36', '7-202611-12', '5-202610-03']) expect(isValidHr01(r)).toBe(true);
        expect(parseFeeReference('HR01 1042-202703-36')).toEqual({ memberNo: 1042, period: '202703', planNo: 3 });
        expect(parseFeeReference('hr01 1042 - 202703 - 36')).toEqual({ memberNo: 1042, period: '202703', planNo: 3 });
        expect(parseFeeReference('5-202610-03')).toEqual({ memberNo: 5, period: '202610', planNo: 0 });
        expect(parseFeeReference('1042-202703-37')).toBeNull();              // a wrong check digit is nobody's
        expect(parseFeeReference('1042-202713-36')).toBeNull();              // month 13
        expect(parseFeeReference('HR00 1042-202703')).toBeNull();
    });

    it('the limits: at most 22 characters with the hyphens, a part at most 12 digits; what does not fit is refused, not cut', () => {
        const longest = feeReference(MAX_MEMBER_NO, '209912', MAX_PLAN_NO);
        expect(longest).toHaveLength(22);
        expect(isValidHr01(longest ?? '')).toBe(true);
        expect(feeReference(MAX_MEMBER_NO + 1, '202611', 1)).toBeNull();
        expect(feeReference(1, '202611', MAX_PLAN_NO + 1)).toBeNull();
        expect(feeReference(0, '202611', 1)).toBeNull();
        expect(feeReference(1, '202613', 1)).toBeNull();
        expect(feeReference(1, '2026-11', 1)).toBeNull();
        expect(isPeriod('202611')).toBe(true);
        expect(isPeriod('199912')).toBe(false);
    });

    it('a thousand random references are valid HR01, read back to their parts, and differ when one part differs', () => {
        let seed = 20261112;
        const rnd = (n: number): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
        for (let i = 0; i < 1000; i++) {
            const memberNo = 1 + rnd(i % 3 === 0 ? MAX_MEMBER_NO : 5000);
            const planNo = rnd(i % 5 === 0 ? MAX_PLAN_NO + 1 : 30);
            const period = `${String(2024 + rnd(20))}${String(1 + rnd(12)).padStart(2, '0')}`;
            const ref = feeReference(memberNo, period, planNo);
            expect(ref).not.toBeNull();
            expect((ref ?? '').length).toBeLessThanOrEqual(22);
            expect(isValidHr01(ref ?? '')).toBe(true);
            expect(parseFeeReference(`HR01 ${ref ?? ''}`)).toEqual({ memberNo, period, planNo });
            expect(feeReference(memberNo + 1, period, planNo)).not.toBe(ref);
        }
    });

    it('THE PROC IS THE SAME ALGORITHM: weights from 2 growing from the right, mod 11, remainder 0 or 1 -> 0; the same limits', () => {
        const k = fee('FeeMod11Ini');
        expect(k).toMatch(/DECLARE myw INT DEFAULT 2;/);
        expect(k).toMatch(/SET myi = CHAR_LENGTH\(_Digits\);\s+WHILE myi > 0 DO\s+SET mysum = mysum \+ CAST\(SUBSTRING\(_Digits, myi, 1\) AS UNSIGNED\) \* myw;\s+SET myw = myw \+ 1;\s+SET myi = myi - 1;/);
        expect(k).toMatch(/SET myrem = mysum MOD 11;\s+SET _K = IF\(myrem <= 1, 0, 11 - myrem\);/);
        const sql = fee('FeeReference');
        expect(sql).toMatch(/CALL `FeeMod11Ini`\(CONCAT\(_MemberNo, _Period, _PlanNo\), myk\);/);
        expect(sql).toMatch(/SET _Reference = CONCAT\(_MemberNo, '-', _Period, '-', _PlanNo, myk\);/);
        expect(sql).toContain(`_MemberNo > ${String(MAX_MEMBER_NO)}`);
        expect(sql).toContain(`_PlanNo > ${String(MAX_PLAN_NO)}`);
        expect(sql).toContain("NOT REGEXP '^20[0-9]{2}(0[1-9]|1[0-2])$'");
        // a plan number never passes the limit either: the club's 10000th plan is refused
        expect(fee('ClubFeePlanSave')).toMatch(/IF myno > 8999 THEN\s+ROLLBACK;\s+SELECT 117604 AS exit_code;/);
    });

    it('every charge is made with FeeReference, and nothing else builds one', () => {
        const writers = allProcs().filter((p) => /INSERT (IGNORE )?INTO `Charges`/.test(p.sql)).map((p) => p.name).sort();
        // task 71: a court's charge (CourtPrices/CourtChargeMake: a booking's, the month's, a no-show's); task 72: a lesson's
        // (Lessons/LessonChargeMake: a single lesson's, a pack's, a no-show's; Tournaments/TournamentChargeMake: an entry fee, task 74)
        // task 77: an instalment (FamilyFees/ClubChargeInstalmentsSet: each part its own reference), and the credit's own debits and
        // credits -- a refund (ClubCreditRefund) and a transfer (ClubCreditTransfer) -- which carry NO reference: nobody pays them
        expect(writers).toEqual(['ChargeRunIssueDo', 'ClubChargeInstalmentsSet', 'ClubChargeIssueOne', 'ClubCreditRefund', 'ClubCreditTransfer', 'CourtChargeMake',
            'FeeOpeningInsert', 'LessonChargeMake', 'TournamentChargeMake']);
        const noReference = ['ClubCreditRefund', 'ClubCreditTransfer'];
        for (const p of allProcs().filter((x) => writers.includes(x.name) && !noReference.includes(x.name))) expect({ p: p.name, ref: /CALL `FeeReference`\(/.test(p.sql) }).toEqual({ p: p.name, ref: true });
        for (const p of allProcs().filter((x) => noReference.includes(x.name))) {
            expect(p.sql).not.toMatch(/CALL `FeeReference`\(/);
            expect(p.sql).toMatch(/VALUES \(myclub, _(Member|From|To)\w*ID, '(refund|transfer_out|transfer_in)'/);
        }
        expect(allProcs().filter((p) => /MOD 11\b/.test(p.sql) && p.dir === 'Fees').map((p) => p.name)).toEqual(['FeeMod11Ini']);
        // no proc changes a reference after the charge exists
        for (const p of allProcs()) expect({ proc: p.name, rewrites: /UPDATE `Charges`[^;]*`Reference` =/.test(p.sql) }).toEqual({ proc: p.name, rewrites: false });
    });
});

describe('ONE CHARGE PER (MEMBER, PLAN, PERIOD), also under a repeated run', () => {
    it('the table refuses a second live charge; a cancelled one frees the slot', () => {
        const t = table('233_Charges.sql');
        expect(t).toMatch(/`Live`\s+tinyint\(1\) GENERATED ALWAYS AS \(IF\(`Status` = 'cancelled', NULL, 1\)\) STORED/);
        expect(t).toMatch(/UNIQUE KEY `UK_Charges_Live` \(`MemberID`, `PlanNo`, `Period`, `Live`\)/);
        expect(t).toContain("enum('open','partly','paid','cancelled','written_off')");
        expect([...CHARGE_STATUSES]).toEqual(['open', 'partly', 'paid', 'cancelled', 'written_off']);
    });

    it('the draft leaves out a pair that has a live charge for the period (a season plan: in any period)', () => {
        const c = fee('FeeRunCandidates');
        expect(c).toMatch(/DELETE c FROM tmp_fee_cand c\s+INNER JOIN tmp_fee_plans tp ON tp\.`FeePlanID` = c\.`FeePlanID`\s+WHERE EXISTS \(SELECT 1 FROM `Charges` ch\s+WHERE ch\.`MemberID` = c\.`MemberID` AND ch\.`Kind` = 'fee' AND ch\.`PlanNo` = tp\.`PlanNo`\s+AND \(ch\.`Live` = 1 OR \(ch\.`Instalments` > 0 AND ch\.`InstalmentNo` = 0\)\)\s+AND \(tp\.`Season` = 1 OR ch\.`Period` = _Period\)\);/);
        // task 77: a charge split into instalments counts as issued (its parts are the live charges)
    });

    it('the issue checks again, inserts with INSERT IGNORE and counts only what was written', () => {
        const i = fee('ChargeRunIssueDo');
        expect(i).toMatch(/AND NOT EXISTS \(SELECT 1 FROM `Charges` ch\s+WHERE ch\.`MemberID` = l\.`MemberID` AND ch\.`Kind` = 'fee' AND ch\.`PlanNo` = p\.`PlanNo` AND ch\.`Live` = 1\s+AND \(p\.`Rhythm` = 'season' OR ch\.`Period` = myperiod\)\)/);
        expect(i).toMatch(/INSERT IGNORE INTO `Charges`/);
        expect(i).toMatch(/IF ROW_COUNT\(\) > 0 THEN\s+SET _Issued = _Issued \+ 1, _Total = _Total \+ myamount;/);
        // an issued run is final: only a draft is issued, and the issue marks it
        expect(i).toMatch(/FROM `ChargeRuns` r WHERE r\.`RunID` = _RunID AND r\.`Status` = 'draft'/);
        expect(i).toMatch(/UPDATE `ChargeRuns` SET `Status` = 'issued'/);
        expect(fee('ClubChargeRunIssue')).toMatch(/IF myrunstatus <> 'draft' THEN\s+SELECT 117607 AS exit_code;/);
        expect(fee('ClubChargeIssueOne')).toMatch(/SELECT 117610 AS exit_code;/);
    });

    it('a second draft for a period with nothing new keeps no draft; the job leaves a period that has a run alone', () => {
        expect(fee('ChargeRunDraftDo')).toMatch(/IF NOT EXISTS \(SELECT 1 FROM `ChargeRunLines` l WHERE l\.`RunID` = _RunID AND \(\(l\.`Exempt` = 0 AND l\.`AmountCents` > 0\) OR l\.`Edited` = 1\)\) THEN\s+SET _Lines = 0;\s+DELETE FROM `ChargeRuns` WHERE `RunID` = _RunID AND `Status` = 'draft';\s+SET _RunID = 0;/);
        expect(fee('ChargeRunsDaily')).toMatch(/IF NOT EXISTS \(SELECT 1 FROM `ChargeRuns` r WHERE r\.`ClubID` = myclub AND r\.`Period` = myperiod\) THEN/);
    });

    it('only issued charges are owed: a draft is ChargeRunLines, and no parent-side proc reads it', () => {
        for (const name of ['MemberFeesMine', 'MemberFeesMineGet']) expect(fee(name)).not.toMatch(/ChargeRunLines|ChargeRuns/);
        expect(table('246_MemberLedger.sql')).not.toMatch(/ChargeRunLines/);
        expect(fee('ChargeRunDraftDo')).not.toMatch(/INTO `Charges`/);
    });
});

describe('THE RUN\'S AMOUNTS: discounts and exemptions (PLAN §4.3 step 2)', () => {
    const rule = (r: Partial<FeeRule>): FeeRule => ({ Kind: 'discount', FeePlanID: null, Percent: 0, AmountCents: 0, FromDate: null, ToDate: null, EndedAt: null, ...r });
    const P = '202611';

    it('no rule: the plan\'s amount', () => {
        expect(chargeAmount(3500, [], 2, P)).toEqual({ discount: 0, amount: 3500, exempt: false });
    });

    it('a sibling discount of 20 %: 30,00 -> 24,00; a percent rounds half up to a cent', () => {
        expect(chargeAmount(3000, [rule({ Percent: 20 })], 1, P)).toEqual({ discount: 600, amount: 2400, exempt: false });
        expect(chargeAmount(3333, [rule({ Percent: 10 })], 1, P)).toEqual({ discount: 333, amount: 3000, exempt: false });      // 333,3 -> 333
        expect(chargeAmount(3335, [rule({ Percent: 10 })], 1, P)).toEqual({ discount: 334, amount: 3001, exempt: false });      // 333,5 -> 334
        expect(chargeAmount(1, [rule({ Percent: 50 })], 1, P)).toEqual({ discount: 1, amount: 0, exempt: false });              // 0,5 -> 1
    });

    it('an amount off; percents are added (at most 100) and taken off first, then the amounts; never below zero', () => {
        expect(chargeAmount(4000, [rule({ AmountCents: 1000 })], 3, P)).toEqual({ discount: 1000, amount: 3000, exempt: false });
        expect(chargeAmount(4000, [rule({ Percent: 20 }), rule({ Percent: 10 }), rule({ AmountCents: 500 })], 3, P)).toEqual({ discount: 1700, amount: 2300, exempt: false });
        expect(chargeAmount(4000, [rule({ Percent: 70 }), rule({ Percent: 60 })], 3, P)).toEqual({ discount: 4000, amount: 0, exempt: false });
        expect(chargeAmount(4000, [rule({ AmountCents: 9000 })], 3, P)).toEqual({ discount: 4000, amount: 0, exempt: false });
    });

    it('an exemption wins over every discount: nothing is charged', () => {
        expect(chargeAmount(4000, [rule({ Percent: 20 }), rule({ Kind: 'exempt' })], 3, P)).toEqual({ discount: 4000, amount: 0, exempt: true });
    });

    it('a rule holds from the month of From to the month of To, for its plan or for every plan, until it is ended', () => {
        const ex = rule({ Kind: 'exempt', FeePlanID: 3, FromDate: '2026-11-01', ToDate: '2027-01-31' });
        expect(ruleHolds(ex, 3, '202610')).toBe(false);
        expect(ruleHolds(ex, 3, '202611')).toBe(true);
        expect(ruleHolds(ex, 3, '202701')).toBe(true);
        expect(ruleHolds(ex, 3, '202702')).toBe(false);
        expect(ruleHolds(ex, 4, '202611')).toBe(false);                          // another plan
        expect(ruleHolds(rule({ FromDate: '2026-11-20' }), 1, '202611')).toBe(true);     // the month counts, not the day
        expect(ruleHolds(rule({ EndedAt: '2026-11-05 10:00:00' }), 1, '202611')).toBe(false);
        expect(chargeAmount(4000, [ex], 3, '202702')).toEqual({ discount: 0, amount: 4000, exempt: false });
        expect(chargeAmount(4000, [ex], 4, '202611')).toEqual({ discount: 0, amount: 4000, exempt: false });
    });

    it('FeeMemberPlanAmount is that rule in SQL', () => {
        const a = fee('FeeMemberPlanAmount');
        expect(a).toMatch(/WHERE r\.`MemberID` = _MemberID AND r\.`EndedAt` IS NULL AND r\.`Kind` IN \('discount', 'exempt'\)\s+AND \(r\.`FeePlanID` IS NULL OR r\.`FeePlanID` = _FeePlanID\)\s+AND \(r\.`FromDate` IS NULL OR EXTRACT\(YEAR_MONTH FROM r\.`FromDate`\) <= myp\)\s+AND \(r\.`ToDate` IS NULL OR EXTRACT\(YEAR_MONTH FROM r\.`ToDate`\) >= myp\);/);
        expect(a).toMatch(/LEAST\(100, IFNULL\(SUM\(IF\(r\.`Kind` = 'discount', r\.`Percent`, 0\)\), 0\)\)/);
        expect(a).toMatch(/SET _Discount = IF\(myex > 0, _Base, LEAST\(_Base, \(_Base \* mypct \+ 50\) DIV 100 \+ myoff\)\);\s+SET _Amount = _Base - _Discount;/);
        // the draft and a charge by hand both ask it; nothing else works an amount out
        for (const name of ['ChargeRunDraftDo', 'ClubChargeIssueOne', 'ClubChargeRunLineSet']) expect(fee(name)).toMatch(/CALL `FeeMemberPlanAmount`\(/);
    });

    it('an exempt line and a line of zero are shown in the draft and never issued', () => {
        expect(lineIssues({ AmountCents: 2400, DiscountCents: 600, Exempt: 0, Skip: 0, IsNew: 0, Edited: 0 })).toBe(true);
        expect(lineIssues({ AmountCents: 0, DiscountCents: 4000, Exempt: 1, Skip: 0, IsNew: 0, Edited: 0 })).toBe(false);
        expect(lineIssues({ AmountCents: 0, DiscountCents: 3000, Exempt: 0, Skip: 0, IsNew: 0, Edited: 0 })).toBe(false);
        expect(lineIssues({ AmountCents: 3000, DiscountCents: 0, Exempt: 0, Skip: 1, IsNew: 0, Edited: 1 })).toBe(false);
        expect(lineIssues({ AmountCents: 3000, DiscountCents: 0, Exempt: 0, Skip: 0, IsNew: 0, Edited: 0, HasLeft: 1 })).toBe(false);
        expect(fee('ChargeRunIssueDo')).toMatch(/WHERE l\.`RunID` = _RunID AND l\.`Skip` = 0 AND l\.`Exempt` = 0 AND l\.`AmountCents` > 0 AND m\.`LeftDate` IS NULL/);
        expect(runTotals([
            { AmountCents: 2400, DiscountCents: 600, Exempt: 0, Skip: 0, IsNew: 1, Edited: 0 },
            { AmountCents: 3500, DiscountCents: 0, Exempt: 0, Skip: 0, IsNew: 0, Edited: 0 },
            { AmountCents: 0, DiscountCents: 4000, Exempt: 1, Skip: 0, IsNew: 0, Edited: 0 },
            { AmountCents: 3000, DiscountCents: 0, Exempt: 0, Skip: 1, IsNew: 0, Edited: 1 },
        ])).toEqual({ Lines: 4, ToIssue: 2, TotalCents: 5900, DiscountCents: 600, New: 1, Exempt: 1, Skipped: 1, Edited: 1 });
    });
});

describe('WHICH PLANS RUN IN A PERIOD, AND WHOM THEY REACH (PLAN §4.3 steps 1 and 3)', () => {
    const plan = (p: Partial<PlanShape>): PlanShape => ({
        Active: 1, Rhythm: 'monthly', Months: '', OneOffDate: null, SeasonStart: '2026-08-01', SeasonEnd: '2027-07-31', GroupIDs: [2], Categories: [], ...p,
    });

    it('monthly with its months; per term; per season from its month on; a one-off in the month it is due; never outside the season', () => {
        const monthly = plan({ Months: '9,10,11,12,1,2,3,4,5,6' });
        expect(planRunsIn(monthly, '202608')).toBe(false);
        expect(planRunsIn(monthly, '202609')).toBe(true);
        expect(planRunsIn(monthly, '202706')).toBe(true);
        expect(planRunsIn(monthly, '202707')).toBe(false);
        expect(planRunsIn(plan({}), '202608')).toBe(true);                       // no months = every month of the season
        expect(planRunsIn(plan({}), '202708')).toBe(false);                      // outside the season
        const term = plan({ Rhythm: 'term', Months: '9,2' });
        expect([planRunsIn(term, '202609'), planRunsIn(term, '202610'), planRunsIn(term, '202702')]).toEqual([true, false, true]);
        const season = plan({ Rhythm: 'season', Months: '11' });
        expect([planRunsIn(season, '202610'), planRunsIn(season, '202611'), planRunsIn(season, '202703')]).toEqual([false, true, true]);
        expect(planRunsIn(plan({ Rhythm: 'season', Months: '2' }), '202612')).toBe(false);     // February is next year's
        expect(planRunsIn(plan({ Rhythm: 'season', Months: '2' }), '202702')).toBe(true);
        const camp = plan({ Rhythm: 'one_off', OneOffDate: '2027-01-10' });
        expect([planRunsIn(camp, '202612'), planRunsIn(camp, '202701'), planRunsIn(camp, '202702')]).toEqual([false, true, false]);
        expect(planRunsIn(plan({ Active: 0 }), '202611')).toBe(false);
        expect(dueDateFor({ Rhythm: 'monthly', DueDay: 15, OneOffDate: null }, '202611')).toBe('2026-11-15');
        expect(dueDateFor({ Rhythm: 'one_off', DueDay: 10, OneOffDate: '2027-01-10' }, '202701')).toBe('2027-01-10');
        expect(periodLabel('202611')).toBe('11/2026');
    });

    it('FeeRunCandidates picks the plans the same way', () => {
        const c = fee('FeeRunCandidates');
        expect(c).toMatch(/WHERE p\.`ClubID` = _ClubID AND p\.`Active` = 1\s+AND myp BETWEEN EXTRACT\(YEAR_MONTH FROM s\.`StartDate`\) AND EXTRACT\(YEAR_MONTH FROM s\.`EndDate`\)/);
        expect(c).toMatch(/\(p\.`Rhythm` = 'monthly' AND \(p\.`Months` = '' OR FIND_IN_SET\(mymonth, p\.`Months`\) > 0\)\)/);
        expect(c).toMatch(/OR \(p\.`Rhythm` = 'term' AND FIND_IN_SET\(mymonth, p\.`Months`\) > 0\)/);
        expect(c).toMatch(/OR \(p\.`Rhythm` = 'one_off' AND p\.`OneOffDate` IS NOT NULL AND EXTRACT\(YEAR_MONTH FROM p\.`OneOffDate`\) = myp\)/);
        expect([...RHYTHMS]).toEqual(['monthly', 'season', 'term', 'one_off']);
        expect(table('228_FeePlans.sql')).toContain("enum('monthly','season','term','one_off')");
    });

    it('a plan reaches the members NOW in its groups and of its categories; one that names neither reaches nobody', () => {
        const m = { LeftDate: null, JoinedDate: '2024-09-01', Category: 'active', GroupIDs: [2] };
        expect(planReaches({ GroupIDs: [2], Categories: [] }, m, '202611')).toBe(true);
        expect(planReaches({ GroupIDs: [3], Categories: [] }, m, '202611')).toBe(false);
        expect(planReaches({ GroupIDs: [], Categories: ['active', 'supporting'] }, m, '202611')).toBe(true);
        expect(planReaches({ GroupIDs: [], Categories: ['honorary'] }, m, '202611')).toBe(false);
        expect(planReaches({ GroupIDs: [2], Categories: ['honorary'] }, m, '202611')).toBe(false);        // both must hold
        expect(planReaches({ GroupIDs: [], Categories: [] }, m, '202611')).toBe(false);
        expect(planReaches({ GroupIDs: [2], Categories: [] }, { ...m, JoinedDate: '2026-12-03' }, '202611')).toBe(false);   // joined later
        expect(planReaches({ GroupIDs: [2], Categories: [] }, { ...m, JoinedDate: null }, '202611')).toBe(true);            // missing data blocks nothing
    });

    it('A MEMBER WHO LEAVES GETS NO NEW CHARGES: not a candidate, not issued, not charged by hand, out of every draft', () => {
        expect(planReaches({ GroupIDs: [2], Categories: [] }, { LeftDate: '2026-10-15', JoinedDate: null, Category: 'active', GroupIDs: [2] }, '202611')).toBe(false);
        const c = fee('FeeRunCandidates');
        expect(c.match(/m\.`LeftDate` IS NULL AND \(m\.`JoinedDate` IS NULL OR m\.`JoinedDate` <= mylast\)/g)).toHaveLength(2);
        expect(fee('ChargeRunIssueDo')).toMatch(/AND m\.`LeftDate` IS NULL/);
        expect(fee('ClubChargeIssueOne')).toMatch(/IF myleft IS NOT NULL THEN\s+SELECT 117614 AS exit_code;/);
        expect(fee('FeeOpeningInsert')).toMatch(/IF myleft IS NOT NULL THEN\s+SET _Code = 117614;/);
        expect(proc('Members', 'ClubMemberLeftSet')).toMatch(/DELETE l FROM `ChargeRunLines` l INNER JOIN `ChargeRuns` r ON r\.`RunID` = l\.`RunID`\s+WHERE l\.`MemberID` = _MemberID AND r\.`Status` = 'draft';/);
    });

    it('"another plan": the member loses the plan the rule names (every plan when it names none) and gets the other one', () => {
        const c = fee('FeeRunCandidates');
        expect(c).toMatch(/DELETE c FROM tmp_fee_cand c\s+INNER JOIN `MemberFeeRules` r ON r\.`MemberID` = c\.`MemberID`\s+WHERE r\.`ClubID` = _ClubID AND r\.`Kind` = 'other_plan' AND r\.`EndedAt` IS NULL\s+AND \(r\.`FeePlanID` IS NULL OR r\.`FeePlanID` = c\.`FeePlanID`\)/);
        expect(c).toMatch(/SELECT r\.`MemberID`, r\.`OtherPlanID`\s+FROM `MemberFeeRules` r\s+INNER JOIN tmp_fee_plans tp ON tp\.`FeePlanID` = r\.`OtherPlanID`/);
        expect([...RULE_KINDS]).toEqual(['discount', 'exempt', 'other_plan']);
        expect([...RULE_REASONS]).toEqual(['sibling', 'social', 'scholarship', 'other']);
        // a rule always has a reason, and is ended, never edited or deleted
        expect(fee('ClubMemberFeeRuleAdd')).toMatch(/OR \(_Reason = 'other' AND mytext = ''\)/);
        for (const p of allProcs()) expect({ proc: p.name, deletes: /DELETE\s+(\w+\s+)?FROM\s+`MemberFeeRules`/i.test(p.sql) }).toEqual({ proc: p.name, deletes: false });
    });
});

describe('THE DAILY STEP: on the club\'s day, the next period; a draft, or issued at once (PLAN §4.3 step 3, §5.11)', () => {
    it('the period: the club\'s day up to the 15th = this month, later = next month; nothing before the day', () => {
        expect(runPeriodFor('2027-03-01', 1)).toBe('202703');
        expect(runPeriodFor('2027-03-17', 1)).toBe('202703');                    // the job catches up after the day
        expect(runPeriodFor('2027-03-04', 5)).toBeNull();
        expect(runPeriodFor('2027-03-05', 5)).toBe('202703');
        expect(runPeriodFor('2027-02-25', 25)).toBe('202703');
        expect(runPeriodFor('2027-02-24', 25)).toBeNull();
        expect(runPeriodFor('2026-12-28', 28)).toBe('202701');                   // over the year's end
        expect(runPeriodFor('2026-12-15', 15)).toBe('202612');
        expect(runPeriodFor('2026-12-16', 16)).toBe('202701');
    });

    it('ChargeRunsDaily applies it, to ACTIVE clubs only, once per period, and issues only with "issue automatically"', () => {
        const d = fee('ChargeRunsDaily');
        expect(d).toMatch(/WHERE c\.`Status` = 'active' AND DAY\(_Day\) >= c\.`ChargeRunDay`/);
        expect(d).toMatch(/SET myperiod = DATE_FORMAT\(IF\(myrunday <= 15, _Day, _Day \+ INTERVAL 1 MONTH\), '%Y%m'\);/);
        expect(d).toMatch(/CALL `ChargeRunDraftDo`\(myclub, myperiod, NULL, '', myrun, mylines\);\s+IF myerror = 0 AND myrun > 0 AND myauto = 1 THEN\s+CALL `ChargeRunIssueDo`\(myrun, NULL, '', 1, myissued, mytotal\);/);
        // one club's error rolls that club back and the loop goes on
        expect(d).toMatch(/DECLARE CONTINUE HANDLER FOR SQLEXCEPTION\s+BEGIN[\s\S]*?ROLLBACK;\s+SET myerror = 1;/);
    });

    it('BY HAND, drafting and issuing work in a club in setup too (only closed and paused refuse); nothing in the fee procs sends', () => {
        for (const name of ['ClubChargeRunDraft', 'ClubChargeRunIssue']) {
            const sql = fee(name);
            expect(sql).toMatch(/CALL `ClubWriteCheck`\(/);
            // task 13: the issue ASKS ClubSendCheck only AFTER its commit, to say why no slip went out (SlipsHeld) -- it never refuses
            const beforeCommit = sql.slice(0, sql.indexOf('COMMIT;'));
            expect(beforeCommit).not.toMatch(/ClubSendCheck|mystatus\s*(<>|=)\s*'(setup|active)'/);
        }
        expect(fee('ClubChargeRunIssue').slice(fee('ClubChargeRunIssue').indexOf('COMMIT;'))).toMatch(/CALL `ClubSendCheck`\(myclub, 'parents', mycode\);\s+IF mycode <> 0 THEN\s+SET myheld = 'setup';/);
        for (const p of feeProcs()) {
            expect({ proc: p.name, sends: /`Notifications`|`ReminderQueue`|`MailLog`|ReminderQueueAdd|'alerts' AS _set/.test(p.sql) }).toEqual({ proc: p.name, sends: false });
        }
        const controller = readFileSync(join(__dirname, 'fees.controller.ts'), 'utf8');
        expect(controller).not.toMatch(/MailService|sendThatMail|PushService|fanOut\(/);
    });
});

describe('CHARGES: cancel and write-off need a reason; an issued charge with a payment is never edited (PLAN §4.3 step 4, §5.12)', () => {
    it('a reason of at least three characters, in the DTO and in the proc', () => {
        expect(codes(plainToInstance(ChargeReasonDto, { Reason: '  ' }))).toContain('42115');
        expect(codes(plainToInstance(ChargeReasonDto, { Reason: 'ab' }))).toContain('42115');
        expect(codes(plainToInstance(ChargeReasonDto, {}))).toContain('42115');
        expect(codes(plainToInstance(ChargeReasonDto, { Reason: 'Pogrešan iznos' }))).toEqual([]);
        expect(fee('ClubChargeStatusSet')).toMatch(/IF CHAR_LENGTH\(myreason\) < 3 THEN\s+SELECT 117612 AS exit_code;/);
    });

    it('cancel: only an open charge with nothing paid; write off: the unpaid rest of an open or partly paid one; the row says who, when and why', () => {
        const s = fee('ClubChargeStatusSet');
        expect(s).toMatch(/IF mypaid > 0 OR mychargestatus <> 'open' THEN\s+SELECT 117621 AS exit_code;/);
        expect(s).toMatch(/IF mychargestatus NOT IN \('open', 'partly'\) OR mykind = 'opening_credit' THEN\s+SELECT 117613 AS exit_code;/);
        expect(s).toMatch(/UPDATE `Charges` SET `Status` = mynew, `Reason` = myreason, `StatusByUserID` = _UserID, `StatusByName` = IFNULL\(mybyname, ''\), `StatusAt` = NOW\(\)/);
    });

    it('editing: refused once anything was paid (117611); the WHERE repeats it, so a payment that lands in between still wins', () => {
        const e = fee('ClubChargeEdit');
        expect(e).toMatch(/IF mypaid > 0 OR mychargestatus <> 'open' THEN\s+SELECT 117611 AS exit_code;/);
        expect(e).toMatch(/WHERE `ChargeID` = _ChargeID AND `Status` = 'open' AND `PaidCents` = 0;/);
        // nothing else changes an issued charge's amount
        const touching = allProcs().filter((p) => /UPDATE `Charges`[^;]*`AmountCents` =/.test(p.sql)).map((p) => p.name);
        expect(touching).toEqual(['ClubChargeEdit']);
    });

    it('no proc deletes a charge; every proc that changes one is one transaction and writes who did it', () => {
        for (const p of allProcs()) expect({ proc: p.name, deletes: /DELETE\s+(\w+\s+)?FROM\s+`Charges`/i.test(p.sql) }).toEqual({ proc: p.name, deletes: false });
        for (const name of ['ClubChargeEdit', 'ClubChargeStatusSet', 'ClubChargeIssueOne', 'ClubChargeRunIssue', 'ClubOpeningSet', 'ClubOpeningsApply']) {
            const sql = fee(name);
            expect(sql).toMatch(/START TRANSACTION;[\s\S]*COMMIT;/);
            expect(sql).toMatch(/DECLARE EXIT HANDLER FOR SQLEXCEPTION\s+BEGIN[\s\S]*?ROLLBACK;/);
        }
        expect(fee('ClubChargeIssueOne')).toMatch(/`IssuedByUserID`, `IssuedByName`\)/);
        expect(fee('ChargeRunIssueDo')).toMatch(/`IssuedByUserID`, `IssuedByName`\)/);
    });

    it('the controller audits issuing, a charge by hand, a change, cancel, write-off and the opening balances -- the whole action, refusals too', () => {
        const c = readFileSync(join(__dirname, 'fees.controller.ts'), 'utf8');
        for (const action of ['fees.run-issue', 'fees.charge-issue', 'fees.charge-edit', 'fees.charge-cancel', 'fees.charge-write-off', 'fees.opening', 'fees.openings-import']) {
            expect(c).toContain(`'${action}'`);
        }
        expect(c.match(/this\.audit\.runAudited\(/g)).toHaveLength(6);
        // the proc call is INSIDE runAudited (a refusal thrown by procedureExecute is then a row too)
        expect(c).toMatch(/runAudited\(requestID,\s+\{ actorUserID: actor, action: action === 'cancel' \? 'fees\.charge-cancel' : 'fees\.charge-write-off', targetType: 'charge', targetID: chargeID \},\s+async \(\) => pickRow\(\(await this\.fees\.chargeStatus\(/);
    });

    it('opening balances: one per member, a debt with plan number 0 in its reference, a credit with none', () => {
        const o = fee('FeeOpeningInsert');
        expect(o).toMatch(/IF EXISTS \(SELECT 1 FROM `Charges` ch WHERE ch\.`MemberID` = _MemberID AND ch\.`Kind` IN \('opening', 'opening_credit'\) AND ch\.`Live` = 1\) THEN\s+SET _Code = 117617;/);
        expect(o).toMatch(/CALL `FeeReference`\(mymemberno, myperiod, 0, myref\);/);
        for (const name of ['ClubOpeningSet', 'ClubOpeningsApply']) expect(fee(name)).toMatch(/CALL `FeeOpeningInsert`\(/);
    });
});

describe('THE OPENING BALANCES\' SMALL EXCEL (PLAN §4.3 step 5)', () => {
    const members: OpeningMember[] = [
        { MemberID: 11, MemberNo: 5, Name: 'Luka', Surname: 'Horvat', HasLeft: 0, HasOpening: 0 },
        { MemberID: 12, MemberNo: 6, Name: 'Ema', Surname: 'Kovač', HasLeft: 0, HasOpening: 0 },
        { MemberID: 13, MemberNo: 7, Name: 'Filip', Surname: 'Kovač', HasLeft: 0, HasOpening: 1 },
        { MemberID: 14, MemberNo: 19, Name: 'Karlo', Surname: 'Pavlović', HasLeft: 1, HasOpening: 0 },
    ];

    it('an amount as people type it', () => {
        expect(parseAmountCents('35,00')).toBe(3500);
        expect(parseAmountCents('35')).toBe(3500);
        expect(parseAmountCents('35.5')).toBe(3550);
        expect(parseAmountCents('1.250,50')).toBe(125050);
        expect(parseAmountCents('1,250.50')).toBe(125050);
        expect(parseAmountCents('-15,00')).toBe(-1500);
        expect(parseAmountCents('15,00 €')).toBe(1500);
        expect(parseAmountCents('0,1')).toBe(10);
        expect(parseAmountCents('')).toBeNull();
        expect(parseAmountCents('dvadeset')).toBeNull();
        expect(parseAmountCents('12,345')).toBeNull();
        expect(parseAmountCents('=1+1')).toBeNull();
    });

    it('the columns by their headers; per row the member and the amount; a credit below zero', () => {
        const check = checkOpeningRows(['Članski broj', 'Ime i prezime', 'Iznos (EUR)'], [
            ['5', 'Luka Horvat', '35,00'],
            ['6', 'Ema Kovač', '-15,00'],
            ['7', 'Filip Kovač', '10'],
            ['19', 'Karlo Pavlović', '20'],
            ['77', 'Nepoznat', '20'],
            ['5', 'Luka opet', '5'],
            ['6x', '', '5'],
        ], members);
        expect(check.ok).toBe(true);
        expect(check.rows.map((r) => [r.Row, r.State, r.Reason])).toEqual([
            [2, 'ok', ''], [3, 'ok', ''], [4, 'wrong', 'hasOpening'], [5, 'wrong', 'left'], [6, 'wrong', 'noMember'], [7, 'wrong', 'twice'], [8, 'wrong', 'noMember'],
        ]);
        expect(check.counts).toEqual({ Rows: 7, Ok: 2, Wrong: 5, DebtCents: 3500, CreditCents: 1500 });
        expect(check.rows[0].Name).toBe('Luka Horvat');
    });

    it('a zero or an empty amount is not a balance; a file without the two columns is refused', () => {
        const check = checkOpeningRows(['Broj člana', 'Dug'], [['5', '0'], ['6', '']], members);
        expect(check.rows.map((r) => r.Reason)).toEqual(['zero', 'noAmount']);
        expect(checkOpeningRows(['Ime', 'Prezime'], [['Luka', 'Horvat']], members)).toMatchObject({ ok: false, problem: 'columns' });
    });

    it('the proc checks every row again and writes them in one transaction', () => {
        const a = fee('ClubOpeningsApply');
        expect(a).toMatch(/SET mymember = IFNULL\(\(SELECT m\.`MemberID` FROM `ClubMembers` m WHERE m\.`ClubID` = _ClubID AND m\.`MemberNo` = myno LIMIT 1\), 0\);/);
        expect(a).toMatch(/CALL `FeeOpeningInsert`\(mymember, IF\(mycents > 0, 'debt', 'credit'\), ABS\(mycents\)/);
    });
});

describe('WHO SEES WHAT (PLAN §2.1, §4.3 steps 7 and 8, §5.12)', () => {
    const roles = (r: Partial<Record<'isPresident' | 'isTreasurer' | 'isSecretary' | 'isCoach' | 'isTeamManager', boolean>>) =>
        ({ isPresident: false, isTreasurer: false, isSecretary: false, isCoach: false, isTeamManager: false, ...r });

    it('the president and the treasurer the card; the secretary only "owes / doesn\'t"; a coach and a team manager one icon; nobody else anything', () => {
        expect(feeView(roles({ isPresident: true }))).toBe('card');
        expect(feeView(roles({ isTreasurer: true }))).toBe('card');
        expect(feeView(roles({ isSecretary: true }))).toBe('owes');
        expect(feeView(roles({ isSecretary: true, isTreasurer: true }))).toBe('card');
        expect(feeView(roles({ isCoach: true }))).toBe('icon');
        expect(feeView(roles({ isTeamManager: true }))).toBe('icon');
        expect(feeView(roles({ isCoach: true, isSecretary: true }))).toBe('owes');
        expect(feeView(roles({}))).toBeNull();
        expect(mayManageFees(roles({ isSecretary: true, isCoach: true }))).toBe(false);
        expect(mayManageFees(roles({ isTreasurer: true }))).toBe(true);
    });

    it('ClubMemberFeesGet sends each view exactly its state columns: the secretary and a coach never an amount', () => {
        const g = fee('ClubMemberFeesGet');
        const [card, rest] = [g.slice(0, g.indexOf('ELSEIF mysec = 1 THEN')), g.slice(g.indexOf('ELSEIF mysec = 1 THEN'))];
        const [owes, icon] = [rest.slice(0, rest.indexOf('ELSE\n')), rest.slice(rest.indexOf('ELSE\n'))];
        expect(setColumns(card, "SELECT 'state' AS _set,")).toEqual([...FEE_STATE_FIELDS.card]);
        expect(setColumns(owes, "SELECT 'state' AS _set,")).toEqual([...FEE_STATE_FIELDS.owes]);
        expect(setColumns(icon, "SELECT 'state' AS _set,")).toEqual([...FEE_STATE_FIELDS.icon]);
        for (const part of [owes, icon]) {
            for (const f of AMOUNT_FIELDS) expect({ field: f, sent: part.includes(`\`${f}\``) }).toEqual({ field: f, sent: false });
            expect(part).not.toMatch(/'ledger' AS _set|'charges' AS _set|'rules' AS _set/);
        }
        expect(owes).toMatch(/IF\(mystate <> 'ok', 1, 0\) AS `Owes`/);
        // a coach only for a member NOW in one of their groups
        expect(g).toMatch(/IF mypres = 0 AND mytreas = 0 AND mysec = 0 AND NOT EXISTS \(\s+SELECT 1 FROM `MemberGroups` mg\s+INNER JOIN `GroupCoaches` gc ON gc\.`GroupID` = mg\.`GroupID`\s+INNER JOIN `ClubRoles` r ON r\.`ClubRoleID` = gc\.`ClubRoleID`\s+WHERE mg\.`MemberID` = _MemberID AND mg\.`ToDate` IS NULL AND r\.`UserID` = _UserID AND r\.`ClubID` = myclub AND r\.`Active` = 1\) THEN\s+SELECT 117501 AS exit_code;/);
    });

    it('THE ROSTER: a coach\'s row has an icon and no amount; the secretary\'s "Owes"; the treasurer\'s the balance', () => {
        const list = proc('Members', 'ClubMembersList');
        const wide = list.slice(list.indexOf('IF mywide = 1 THEN'), list.indexOf('ELSEIF mytreas = 1 THEN'));
        const treasurer = list.slice(list.indexOf('ELSEIF mytreas = 1 THEN'), list.lastIndexOf('    ELSE\n'));
        const coach = list.slice(list.lastIndexOf('    ELSE\n'), list.indexOf('DROP TEMPORARY TABLE IF EXISTS tmp_member_ids;', list.lastIndexOf('    ELSE\n')));
        expect(coach).toMatch(/IFNULL\(fs\.`FeeState`, 'ok'\) AS `FeeState`/);
        for (const f of AMOUNT_FIELDS) expect({ field: f, inCoachRow: coach.includes(`\`${f}\``) }).toEqual({ field: f, inCoachRow: false });
        expect(coach).not.toMatch(/`Owes`/);
        expect(wide).toMatch(/IF\(IFNULL\(fs\.`FeeState`, 'ok'\) <> 'ok', 1, 0\) AS `Owes`/);
        for (const f of AMOUNT_FIELDS) expect({ field: f, inWideRow: wide.includes(`\`${f}\``) }).toEqual({ field: f, inWideRow: false });
        expect(treasurer).toMatch(/IFNULL\(fs\.`FeeState`, 'ok'\) AS `FeeState`, IFNULL\(fs\.`BalanceCents`, 0\) AS `BalanceCents`/);
        expect(MEMBER_LIST_FIELDS.coach).toContain('FeeState');
        expect(MEMBER_LIST_FIELDS.coach.filter((f) => (AMOUNT_FIELDS as readonly string[]).includes(f))).toEqual([]);
        expect(MEMBER_LIST_FIELDS.wide).toContain('Owes');
        expect(MEMBER_LIST_FIELDS.treasurer).toEqual(expect.arrayContaining(['FeeState', 'BalanceCents']));
    });

    it('everything else of the club\'s side is the treasurer\'s and the president\'s: each proc asks ClubAccessGet and refuses the rest with 117002', () => {
        const clubSide = feeProcs().filter((p) => p.name.startsWith('Club') && p.name !== 'ClubMemberFeesGet');
        expect(clubSide.map((p) => p.name).sort()).toEqual(['ClubChargeEdit', 'ClubChargeIssueOne', 'ClubChargeRunDiscard', 'ClubChargeRunDraft', 'ClubChargeRunGet',
            'ClubChargeRunIssue', 'ClubChargeRunLineSet', 'ClubChargeRunsList', 'ClubChargeStatusSet', 'ClubChargesList', 'ClubFeePlanSave', 'ClubFeePlansGet',
            'ClubFeeRulesList', 'ClubMemberFeeRuleAdd', 'ClubMemberFeeRuleEnd', 'ClubOpeningSet', 'ClubOpeningsApply', 'ClubOpeningsContextGet']);
        for (const p of clubSide) {
            expect({ proc: p.name, asks: /CALL `ClubAccessGet`\(/.test(p.sql) }).toEqual({ proc: p.name, asks: true });
            expect({ proc: p.name, refuses: /IF mypres = 0 AND mytreas = 0 THEN\s+SELECT 117002 AS exit_code;/.test(p.sql) }).toEqual({ proc: p.name, refuses: true });
        }
        // and every one that writes asks the status guard
        const writers = clubSide.filter((p) => /\b(INSERT INTO|INSERT IGNORE INTO|UPDATE|DELETE FROM|CALL `ChargeRunDraftDo`|CALL `ChargeRunIssueDo`|CALL `FeeOpeningInsert`)\b/.test(p.sql) && !/ClubChargesList/.test(p.name));
        for (const p of writers) expect({ proc: p.name, guarded: /CALL `ClubWriteCheck`\(/.test(p.sql) }).toEqual({ proc: p.name, guarded: true });
        expect(writers.map((p) => p.name)).toEqual(expect.arrayContaining(['ClubFeePlanSave', 'ClubChargeRunDraft', 'ClubChargeRunIssue', 'ClubChargeStatusSet', 'ClubOpeningSet']));
    });

    it('THE PARENTS\' SIDE goes through MemberFeesAccessCheck: a guardian and the member; a helper ONLY as the named payer', () => {
        expect(maySeeFeesAsParent('own', false)).toBe(true);
        expect(maySeeFeesAsParent('full', false)).toBe(true);
        expect(maySeeFeesAsParent('helper', false)).toBe(false);
        expect(maySeeFeesAsParent('helper', true)).toBe(true);
        expect(maySeeFeesAsParent('', true)).toBe(false);
        const one = fee('MemberFeesMineGet');
        expect(one).toMatch(/CALL `MemberFeesAccessCheck`\(_UserID, _MemberID, mycan, mylevel\);\s+IF mylevel = '' THEN\s+SELECT 117501 AS exit_code; LEAVE MyProc;\s+END IF;\s+IF mycan = 0 THEN\s+SELECT 117302 AS exit_code;/);
        expect(proc('Claims', 'MemberFeesAccessCheck')).toMatch(/CALL `MemberAccessCheck`\(_UserID, _MemberID, _Level, myclub\);/);
        const list = fee('MemberFeesMine');
        expect(list).toMatch(/AND \(x\.`Level` IN \('own', 'full'\) OR \(x\.`Level` = 'helper' AND m\.`PayerUserID` = _UserID\)\)/);
        expect(list).toMatch(/WHERE g\.`AdultUserID` = _UserID AND g\.`EndedAt` IS NULL/);
        // a club in setup shows nothing to parents; the club's own notes never reach them
        for (const sql of [one, list]) expect(sql).toMatch(/'active', 'paused'\)/);
        for (const f of ['Reason', 'StatusByName', 'IssuedByName']) expect({ field: f, sent: one.includes(`\`${f}\``) }).toEqual({ field: f, sent: false });
        expect(FORBIDDEN_EXIT_CODES.has(117501) && FORBIDDEN_EXIT_CODES.has(117302)).toBe(true);
        for (const c of [117601, 117606, 117608, 117609, 117616]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(true);
    });

    it('"owes / owes long" is one view: overdue = owes; the oldest overdue charge as old as the club\'s opomena step (21 days by default, task 15) = owes long', () => {
        expect(OWES_LONG_DAYS).toBe(21);
        expect(feeState(0, 0, null, '2026-11-12')).toBe('ok');
        expect(feeState(5500, 0, null, '2026-11-12')).toBe('ok');                     // owed, nothing due yet
        expect(feeState(9000, 3500, '2026-10-31', '2026-11-12')).toBe('warn');
        expect(feeState(9000, 3500, '2026-10-23', '2026-11-12')).toBe('warn');        // 20 days: not yet long
        expect(feeState(13000, 8000, '2026-10-22', '2026-11-12')).toBe('bad');        // 21 days: the day the opomena goes
        expect(feeState(13000, 8000, '2026-10-22', '2026-11-12', 30)).toBe('warn');   // a club whose opomena is at 30 days
        expect(feeState(-1500, 0, null, '2026-11-12')).toBe('ok');                    // a credit
        expect(feeState(0, 3500, '2026-09-01', '2026-11-12')).toBe('ok');             // a credit covers what is overdue
        const v = table('247_MemberFeeState.sql');
        expect(v).toMatch(/CASE WHEN l\.`BalanceCents` <= 0 OR IFNULL\(o\.`OverdueCents`, 0\) = 0 THEN 'ok'\s+WHEN o\.`OldestOverdue` <= CURDATE\(\) - INTERVAL IFNULL\(ds\.`Days`, 21\) DAY THEN 'bad'\s+ELSE 'warn' END/);
        expect(v).toMatch(/LEFT JOIN `DunningSteps` ds ON ds\.`ClubID` = l\.`ClubID` AND ds\.`StepKey` = 'warning'/);
        expect(v).toMatch(/WHERE c\.`Kind` IN \('fee', 'opening'\) AND c\.`Status` IN \('open', 'partly'\) AND c\.`DueDate` < CURDATE\(\)/);
        // every list and card reads the state from the view, none works it out again
        const own = allProcs().filter((p) => /INTERVAL 30 DAY/.test(p.sql) && p.dir === 'Fees').map((p) => p.name);
        expect(own).toEqual([]);
    });

    it('THE MEMBER CARD is the view MemberLedger: a cancelled charge counts nothing, a written-off one only what was paid, an opening credit is a credit', () => {
        const l = table('246_MemberLedger.sql');
        expect(l).toMatch(/CREATE OR REPLACE VIEW `MemberLedger` AS/);
        // task 77: a credit moved to a brother or sister (transfer_in) is a credit as an opening credit is
        expect(l).toMatch(/CASE WHEN c\.`Kind` IN \('opening_credit', 'transfer_in'\) OR c\.`Status` = 'cancelled' THEN 0\s+WHEN c\.`Status` = 'written_off' THEN c\.`PaidCents`\s+ELSE c\.`AmountCents` END/);
        expect(l).toMatch(/IF\(c\.`Kind` IN \('opening_credit', 'transfer_in'\) AND c\.`Status` <> 'cancelled', c\.`AmountCents`, 0\)/);
        for (const name of ['ClubMemberFeesGet', 'MemberFeesMineGet']) {
            expect(fee(name)).toMatch(/CAST\(SUM\(l\.`DebitCents` - l\.`CreditCents`\) OVER \(ORDER BY l\.`EntryDate`, l\.`EntryKind`, l\.`RefID`\) AS SIGNED\) AS `BalanceCents`\s+FROM `MemberLedger` l WHERE l\.`MemberID` = _MemberID/);
        }
        // the transform carries both views, as the tables do
        const transform = readFileSync(join(API, 'mysql/transform/ver6_to_ver7.sql'), 'utf8');
        for (const v of ['MemberLedger', 'MemberFeeState']) expect(transform).toContain(`CREATE OR REPLACE VIEW \`${v}\``);
        for (const t of ['FeePlans', 'FeePlanGroups', 'MemberFeeRules', 'ChargeRuns', 'ChargeRunLines', 'Charges']) expect(transform).toContain(`CREATE TABLE IF NOT EXISTS \`${t}\``);
    });
});

describe('PLANS: income types and what the form must say (PLAN §4.3 step 1, "What v1 does not do")', () => {
    it('the five income types, in the table and in the DTO; a kotizacija and a camp warn about the invoice; two opinions are linked', () => {
        expect([...INCOME_TYPES]).toEqual(['membership', 'training', 'camp', 'event_fee', 'other']);
        expect(table('228_FeePlans.sql')).toContain("enum('membership','training','camp','event_fee','other')");
        expect([...INVOICE_WARNING_TYPES]).toEqual(['camp', 'event_fee']);
        expect(TAX_OPINIONS.map((o) => o.date)).toEqual(['2026-05-20', '2026-06-19']);
        for (const o of TAX_OPINIONS) expect(o.url).toMatch(/^https:\/\/porezna-uprava\.gov\.hr\/Misljenja\/Detaljno\/\d+$/);
    });

    it('NO INVOICE IS ISSUED: nothing in the fees code or procs makes one', () => {
        for (const p of feeProcs()) expect({ proc: p.name, invoice: /`Invoices?`|InvoiceNo|InvoiceNumber/i.test(p.sql) }).toEqual({ proc: p.name, invoice: false });
        const controller = readFileSync(join(__dirname, 'fees.controller.ts'), 'utf8');
        expect(controller).toMatch(/NoInvoice: 1/);
    });

    it('the plan DTO: a name, a type, an amount above zero in cents, a rhythm, months 1..12, a due day 1..28', () => {
        const ok = { SeasonID: 1, Name: 'Trenarina U11', IncomeType: 'training', AmountCents: 3500, Rhythm: 'monthly', Months: [9, 10, 11], DueDay: 15, GroupIDs: [2] };
        expect(codes(plainToInstance(FeePlanDto, ok))).toEqual([]);
        expect(codes(plainToInstance(FeePlanDto, { ...ok, AmountCents: 0 }))).toContain('42111');
        expect(codes(plainToInstance(FeePlanDto, { ...ok, AmountCents: 35.5 }))).toContain('42111');
        expect(codes(plainToInstance(FeePlanDto, { ...ok, IncomeType: 'ticket' }))).toContain('42111');
        expect(codes(plainToInstance(FeePlanDto, { ...ok, Rhythm: 'weekly' }))).toContain('42111');
        expect(codes(plainToInstance(FeePlanDto, { ...ok, Months: [0, 13] }))).toContain('42111');
        expect(codes(plainToInstance(FeePlanDto, { ...ok, DueDay: 31 }))).toContain('42111');
        expect(codes(plainToInstance(FeePlanDto, { ...ok, Name: '   ' }))).toContain('42111');
        expect(codes(plainToInstance(FeePlanDto, { ...ok, Categories: ['fan'] }))).toContain('42111');
        expect(codes(plainToInstance(RunDraftDto, { Period: '2026-11' }))).toContain('42112');
        expect(codes(plainToInstance(RunDraftDto, { Period: '202611' }))).toEqual([]);
        expect(codes(plainToInstance(RunLineDto, { AmountCents: -1 }))).toContain('42114');
        expect(codes(plainToInstance(ChargeIssueDto, { FeePlanID: 1, Period: '202611', AmountCents: 0 }))).toContain('42114');
        expect(codes(plainToInstance(FeeRuleDto, { Kind: 'discount', Reason: 'sibling', Percent: 120 }))).toContain('42113');
        expect(codes(plainToInstance(FeeRuleDto, { Kind: 'discount', Reason: 'sibling', Percent: 20 }))).toEqual([]);
        expect(codes(plainToInstance(OpeningDto, { Kind: 'debt', AmountCents: 0 }))).toContain('42116');
        expect(codes(plainToInstance(OpeningDto, { Kind: 'credit', AmountCents: 1500, OnDate: '2026-10-31' }))).toEqual([]);
    });

    it('the plan\'s number: the next one in the club under a lock, never changed by a save; the season neither', () => {
        const s = fee('ClubFeePlanSave');
        expect(s).toMatch(/SELECT c\.`ClubID` INTO mylock FROM `Clubs` c WHERE c\.`ClubID` = _ClubID FOR UPDATE;\s+SET myno = IFNULL\(\(SELECT MAX\(p\.`PlanNo`\) FROM `FeePlans` p WHERE p\.`ClubID` = _ClubID\), 0\) \+ 1;/);
        const update = s.slice(s.indexOf('UPDATE `FeePlans` SET'), s.indexOf('WHERE `FeePlanID` = myplan;'));
        expect(update).not.toMatch(/`PlanNo`|`SeasonID`/);
        expect(table('228_FeePlans.sql')).toMatch(/UNIQUE KEY `UK_FeePlans_No` \(`ClubID`, `PlanNo`\)/);
        // a group must be of the plan's own season and club
        expect(s).toMatch(/LEFT JOIN `ClubGroups` g ON g\.`GroupID` = j\.`GroupID` AND g\.`ClubID` = _ClubID AND g\.`SeasonID` = myseason\s+WHERE g\.`GroupID` IS NULL\) THEN\s+SELECT 117603 AS exit_code;/);
        for (const p of allProcs()) expect({ proc: p.name, deletes: /DELETE\s+(\w+\s+)?FROM\s+`FeePlans`/i.test(p.sql) }).toEqual({ proc: p.name, deletes: false });
    });

    it('the onboarding checklist\'s fees line is built: an active plan', () => {
        expect(CHECKLIST_LINES.find((l) => l.key === 'fees')).toEqual({ key: 'fees', required: false, task: 0 });
        const c = proc('Clubs', 'ClubChecklistState');
        expect(c).toMatch(/SET myfees = IF\(EXISTS \(SELECT 1 FROM `FeePlans` p WHERE p\.`ClubID` = _ClubID AND p\.`Active` = 1\), 1, 0\);/);
        expect(c).toMatch(/JSON_OBJECT\('Ord', 8,\s+'Key', 'fees',\s+'Required', 0, 'Task', 0,\s+'Done', myfees, 'Missing', ''\)/);
    });

    it('the account export and the erase know the new tables: the club\'s money records stay, the ids go', () => {
        const erase = proc('Users', 'AdminUserErase');
        for (const col of ['`FeePlans` SET `CreatedByUserID` = NULL', '`MemberFeeRules` SET `ByUserID` = NULL', '`ChargeRuns` SET `IssuedByUserID` = NULL',
            '`ChargeRunLines` SET `EditedByUserID` = NULL', '`Charges` SET `IssuedByUserID` = NULL', '`Charges` SET `StatusByUserID` = NULL']) expect(erase).toContain(`UPDATE ${col}`);
        expect(erase).not.toMatch(/DELETE FROM `(Charges|ChargeRuns|FeePlans|MemberFeeRules)`/);
        const exp = proc('Users', 'UserDataExportGet');
        for (const set of ['feeChargesOfYou', 'feePlansMadeByYou', 'feeRulesSetByYou', 'chargeRunsByYou', 'chargeRunLinesCorrectedByYou', 'chargesHandledByYou']) {
            expect(exp).toContain(`SELECT '${set}' AS _set`);
        }
    });
});
