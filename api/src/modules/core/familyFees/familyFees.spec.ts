import { describe, expect, it } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import { ErrorCodeService } from '../../../common/errors/errorCode.service';
import { mod11ini } from '../fees/feeReference';
import { CHARGE_KINDS } from '../fees/feeRules';
import { hub3FieldValues } from '../slips/hub3';
import { findFeeReference, lineRows, SUGGEST_WHY } from '../statements/statementRules';
import { CashFamilyDto, CreditRefundDto, CreditTransferDto, FamilySlipDto, InstalmentsDto } from './dto';
import {
    CREDIT_AGREED_HOW, CREDIT_CHARGE_KINDS, FAMILY_NO_MAX, FAMILY_NO_MIN, FAMILY_SLIP_MAX, FAMILY_SLIP_MIN, INSTALMENTS_MAX, INSTALMENTS_MIN,
    addMonths, agreementRefusal, evenParts, familyDescription, familyReference, familySlipState, mayAskInstalments, partsRefusal, refundOrderFields,
    refundRefusal, splitFamily,
} from './familyFeesRules';

/**
 * TASK 77 WITHOUT A DATABASE (PLAN §4.22): one slip for several children, the family payment's split, instalments, credits paid back
 * or moved to a brother or sister. The twins of the procs (the reference, the written order of the split, the slip's state, the
 * parts' rule), the DTOs, and the procs' shape: every Club* writer asks who, then ClubWriteCheck before its transaction; a payer's
 * proc asks the fee access of every member; the transform is the tables. familyFees.db.spec.ts runs the procs with these functions.
 */
const API_ROOT = join(__dirname, '../../../..');
const read = (rel: string): string => readFileSync(join(API_ROOT, rel), 'utf8');
const proc = (name: string): string => read(`mysql/proc/FamilyFees/${name}.sql`);
const FILES = readdirSync(join(API_ROOT, 'mysql/proc/FamilyFees')).map((f) => f.replace(/\.sql$/, ''));
const TABLES = ['346_FamilySlips', '347_FamilySlipCharges', '348_PaymentGroups', '349_InstalmentRequests', '350_CreditRefunds', '351_CreditTransfers'];
const VIEWS = ['237_SlipCharges', '245_MemberCredits', '246_MemberLedger'];
const codes = (o: object): string[] => validateSync(o).flatMap(function walk(e): string[] {
    return [...Object.values(e.constraints ?? {}), ...(e.children ?? []).flatMap(walk)];
});
/** A random generator with a seed (mulberry32): a failure repeats. */
const rnd = (seed: number): (() => number) => {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
};

describe('THE FAMILY REFERENCE (familyReference = FamilyReference)', () => {
    it('HR01 0-<YYYYMM>-<No><K>, K over all the digits; never a member\'s (P1 0), never a plan\'s (No from 10000)', () => {
        expect(familyReference(10000, '202612')).toBe(`0-202612-10000${String(mod11ini('020261210000'))}`);
        expect(familyReference(9999, '202612')).toBeNull();
        expect(familyReference(FAMILY_NO_MAX + 1, '202612')).toBeNull();
        expect(familyReference(12345, '202613')).toBeNull();
        expect(familyReference(12345.5, '202612')).toBeNull();
        const r = rnd(77);
        for (let i = 0; i < 300; i++) {
            const no = FAMILY_NO_MIN + Math.floor(r() * (FAMILY_NO_MAX - FAMILY_NO_MIN));
            const period = `20${String(26 + Math.floor(r() * 10))}${String(1 + Math.floor(r() * 12)).padStart(2, '0')}`;
            const ref = familyReference(no, period) ?? '';
            expect(ref.length).toBeLessThanOrEqual(22);
            // the reader finds it back: structured, run together, in the description; a wrong digit is no family reference
            const f = findFeeReference({ model: 'HR01', reference: ref, description: '' });
            expect({ no, period, familyNo: f?.familyNo, valid: f?.valid, member: f?.memberNo }).toEqual({ no, period, familyNo: no, valid: false, member: null });
            expect(findFeeReference({ model: 'HR01', reference: ref.replace(/-/g, ''), description: '' })?.familyNo).toBe(no);
            expect(findFeeReference({ model: '', reference: '', description: `Uplata clanarine ${ref} hvala` })?.familyNo).toBe(no);
            const k = Number(ref.slice(-1));
            const wrong = `${ref.slice(0, -1)}${String((k + 1) % 10)}`;
            expect(findFeeReference({ model: 'HR01', reference: wrong, description: '' })?.familyNo ?? null).toBeNull();
        }
        // the SQL is the same formula
        const sql = proc('FamilyReference');
        expect(sql).toContain("CALL `FeeMod11Ini`(CONCAT('0', _Period, _FamilyNo), myk);");
        expect(sql).toContain("SET _Reference = CONCAT('0-', _Period, '-', _FamilyNo, myk);");
        expect(proc('FamilySlipCreate')).toContain('GREATEST(10000, IFNULL((SELECT MAX(f.`No`) FROM `FamilySlips` f WHERE f.`ClubID` = _ClubID), 9999) + 1)');
    });

    it('the statement\'s line carries ff (the family number); the matcher\'s why knows the family cases', () => {
        const ref = familyReference(10042, '202701') ?? '';
        const base = { bankRef: 'x', bookingDate: '2027-01-10', valueDate: null, direction: 'in' as const, amountCents: 100, partyName: '', partyIban: '', description: '' };
        expect(lineRows([{ ...base, model: 'HR01', reference: ref }], () => '')[0]['ff']).toBe(10042);
        expect(lineRows([{ ...base, model: 'HR01', reference: '7-202701-12' }], () => '')[0]['ff']).toBeNull();
        for (const w of ['familyShort', 'familyOver', 'familyChanged']) expect(SUGGEST_WHY as readonly string[]).toContain(w);
        expect(read('mysql/proc/Statements/ClubStatementImport.sql')).toContain('ff');
        expect(read('mysql/proc/Statements/BankLineMatch.sql')).toContain('CALL `BankLineFamilyMatch`(');
    });
});

describe('THE SPLIT (splitFamily = FamilySplitFill): the written order, oldest due first; the rest one member\'s credit', () => {
    it('the task\'s family of three: a smaller amount closes the oldest first, a larger one leaves a credit', () => {
        const open = [
            { memberID: 3, chargeID: 30, openCents: 3000, dueDate: '2027-01-15' },
            { memberID: 1, chargeID: 10, openCents: 3000, dueDate: '2027-01-15' },
            { memberID: 2, chargeID: 20, openCents: 12000, dueDate: '2026-12-20' },
        ];
        expect(splitFamily(open, 13500)).toEqual({
            allocations: [{ memberID: 2, chargeID: 20, amountCents: 12000 }, { memberID: 1, chargeID: 10, amountCents: 1500 }], creditCents: 0, creditMemberID: 2,
        });
        expect(splitFamily(open, 20000, 3)).toEqual({
            allocations: [{ memberID: 2, chargeID: 20, amountCents: 12000 }, { memberID: 1, chargeID: 10, amountCents: 3000 }, { memberID: 3, chargeID: 30, amountCents: 3000 }],
            creditCents: 2000, creditMemberID: 3,
        });
        // a member not on the slip is never the credit's: the oldest charge's member is
        expect(splitFamily(open, 20000, 99).creditMemberID).toBe(2);
    });

    it('on random slips: nothing above what is open, the sum is the amount, the order is kept, at most one charge partly paid', () => {
        const r = rnd(4242);
        for (let i = 0; i < 500; i++) {
            const n = 2 + Math.floor(r() * 6);
            const open = Array.from({ length: n }, (_, j) => ({
                memberID: 1 + Math.floor(r() * 3), chargeID: 100 + j * 7 + Math.floor(r() * 5),
                openCents: Math.floor(r() * 4) === 0 ? 0 : 100 + Math.floor(r() * 20000), dueDate: `2027-0${String(1 + Math.floor(r() * 3))}-1${String(Math.floor(r() * 9))}`,
            }));
            const total = open.reduce((s, c) => s + c.openCents, 0);
            const amount = Math.floor(r() * (total + 5000));
            const s = splitFamily(open, amount);
            const alloc = s.allocations.reduce((x, a) => x + a.amountCents, 0);
            expect({ i, sum: alloc + s.creditCents }).toEqual({ i, sum: amount });
            expect(s.creditCents === 0 || alloc === total).toBe(true);
            for (const a of s.allocations) {
                const c = open.find((x) => x.chargeID === a.chargeID);
                expect(a.amountCents > 0 && a.amountCents <= (c?.openCents ?? 0)).toBe(true);
            }
            const keys = s.allocations.map((a) => { const c = open.find((x) => x.chargeID === a.chargeID); return `${c?.dueDate ?? ''}|${String(1e6 + a.chargeID)}`; });
            expect(keys).toEqual([...keys].sort());
            const partly = s.allocations.filter((a) => a.amountCents < (open.find((x) => x.chargeID === a.chargeID)?.openCents ?? 0));
            expect(partly.length).toBeLessThanOrEqual(1);
        }
    });

    it('the SQL keeps the same order and the same credit member', () => {
        const sql = proc('FamilySplitFill');
        expect(sql).toContain('ROW_NUMBER() OVER (ORDER BY ch.`DueDate`, ch.`ChargeID`)');
        expect(sql).toContain('ORDER BY ch.`DueDate`, ch.`ChargeID` LIMIT 1');
    });
});

describe('THE FAMILY SLIP: its state, its description, the pick', () => {
    it('familySlipState = FamilySlipSets\' expression, in its order', () => {
        const base = { replaced: false, openCents: 100, changed: 0, clubStatus: 'active', iban: 'HR1210010051863000160' };
        expect(familySlipState(base)).toBe('open');
        expect(familySlipState({ ...base, replaced: true, openCents: 0 })).toBe('replaced');
        expect(familySlipState({ ...base, openCents: 0, changed: 2 })).toBe('paid');
        expect(familySlipState({ ...base, changed: 1, clubStatus: 'setup' })).toBe('changed');
        expect(familySlipState({ ...base, clubStatus: 'closed' })).toBe('unavailable');
        expect(familySlipState({ ...base, iban: null })).toBe('unavailable');
        expect(proc('FamilySlipSets')).toContain("IF(f.`ReplacedByID` IS NOT NULL, 'replaced', IF(myopen = 0, 'paid', IF(mychanged > 0, 'changed',");
        expect(proc('FamilySlipSets')).toContain("IF(c.`Status` NOT IN ('active', 'paused') OR b.`Iban` IS NULL, 'unavailable', 'open')");
    });

    it('the description: "Članarine MM/YYYY" and the children once each, cut to the field', () => {
        expect(familyDescription('202701', [{ name: 'Luka', surname: 'Horvat' }, { name: 'Ana', surname: 'Horvat' }, { name: 'Luka', surname: 'Horvat' }]))
            .toBe('Članarine 01/2027 Luka H., Ana H.');
        expect(familyDescription('202701', Array.from({ length: 6 }, (_, i) => ({ name: `Dijete${String(i)}`, surname: 'Horvat' }))).length).toBeLessThanOrEqual(35);
    });

    it('the pick: 2-30 charges, one club, each through the fee access (a helper only as the named payer)', () => {
        expect([FAMILY_SLIP_MIN, FAMILY_SLIP_MAX]).toEqual([2, 30]);
        const pick = proc('FamilyPickCheck');
        expect(pick).toContain('IF myn < 2 OR myn > 30 OR myok <> myn OR myclubs <> 1 THEN');
        expect(pick).toContain('CALL `MemberFeesAccessCheck`(_UserID, mymember, mycan, mylevel);');
        for (const name of ['FamilySlipMake', 'FamilySlipRemake']) expect({ name, pick: proc(name).includes('CALL `FamilyPickCheck`(') }).toEqual({ name, pick: true });
        // only the maker reads a family slip: the other guardian sees the child's charges, never this slip
        for (const name of ['FamilySlipGet', 'FamilySlipRemake']) expect({ name, own: proc(name).includes('f.`ByUserID` = _UserID') }).toEqual({ name, own: true });
        expect(proc('FamilySlipOptions')).toContain("x.`Level` IN ('own', 'full') OR (x.`Level` = 'helper' AND m.`PayerUserID` = _UserID)");
        expect(proc('PaymentGroupMineGet')).toContain('CALL `MemberFeesAccessCheck`(');
        expect(proc('InstalmentRequestAdd')).toContain('CALL `MemberFeesAccessCheck`(');
        expect(proc('InstalmentRequestWithdraw')).toMatch(/`AskedByUserID` = _UserID/);
    });

    it('the slip\'s DTO: 2-30 whole ids, nothing else', () => {
        expect(codes(plainToInstance(FamilySlipDto, { Charges: [1, 2] }))).toEqual([]);
        expect(codes(plainToInstance(FamilySlipDto, { Charges: [1] })).length).toBeGreaterThan(0);
        expect(codes(plainToInstance(FamilySlipDto, { Charges: Array.from({ length: 31 }, (_, i) => i + 1) })).length).toBeGreaterThan(0);
        expect(codes(plainToInstance(FamilySlipDto, { Charges: [1, 'x'] })).length).toBeGreaterThan(0);
    });
});

describe('INSTALMENTS: the parts add up to the cent', () => {
    it('evenParts: n parts a month apart, the odd cents on the first ones, always the charge\'s amount', () => {
        expect(evenParts(10000, 3, '2027-01-31')).toEqual([
            { DueDate: '2027-01-31', AmountCents: 3334 }, { DueDate: '2027-02-28', AmountCents: 3333 }, { DueDate: '2027-03-31', AmountCents: 3333 },
        ]);
        expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
        expect(addMonths('2027-11-15', 3)).toBe('2028-02-15');
        const r = rnd(12);
        for (let i = 0; i < 400; i++) {
            const amount = 200 + Math.floor(r() * 500000);
            const n = INSTALMENTS_MIN + Math.floor(r() * (INSTALMENTS_MAX - INSTALMENTS_MIN + 1));
            const parts = evenParts(amount, n, '2027-02-01');
            expect(parts.length).toBe(n);
            expect(parts.reduce((s, p) => s + p.AmountCents, 0)).toBe(amount);
            expect(Math.max(...parts.map((p) => p.AmountCents)) - Math.min(...parts.map((p) => p.AmountCents))).toBeLessThanOrEqual(1);
            expect(partsRefusal(parts, amount, '2027-01-15')).toBeNull();
            expect(partsRefusal(parts, amount + 1, '2027-01-15')).toBe('118168');
        }
    });

    it('partsRefusal = ClubChargeInstalmentsSet\'s 118168: 2-12, positive, the days up, from today, two years at most', () => {
        const today = '2027-01-15';
        const ok = [{ DueDate: '2027-02-01', AmountCents: 500 }, { DueDate: '2027-03-01', AmountCents: 500 }];
        expect(partsRefusal(ok, 1000, today)).toBeNull();
        expect(partsRefusal([ok[0]], 500, today)).toBe('118168');
        expect(partsRefusal(Array.from({ length: 13 }, (_, i) => ({ DueDate: addMonths('2027-02-01', i), AmountCents: 1 })), 13, today)).toBe('118168');
        expect(partsRefusal([{ DueDate: '2027-01-14', AmountCents: 500 }, ok[1]], 1000, today)).toBe('118168');
        expect(partsRefusal([ok[1], ok[0]], 1000, today)).toBe('118168');
        expect(partsRefusal([ok[0], { DueDate: '2027-02-01', AmountCents: 500 }], 1000, today)).toBe('118168');
        expect(partsRefusal([ok[0], { DueDate: '2029-01-16', AmountCents: 500 }], 1000, today)).toBe('118168');
        expect(partsRefusal([ok[0], { DueDate: '2029-01-15', AmountCents: 500 }], 1000, today)).toBeNull();
        expect(partsRefusal([ok[0], { DueDate: '2027-03-01', AmountCents: 0 }], 500, today)).toBe('118168');
        const sql = proc('ClubChargeInstalmentsSet');
        expect(sql).toContain('IF myn < 2 OR myn > 12 OR mynull > 0 OR mysum <> myamount THEN');
        expect(sql).toContain('IF myday < CURDATE() OR myday > CURDATE() + INTERVAL 2 YEAR OR (myprev IS NOT NULL AND myday <= myprev) THEN');
        expect(proc('InstalmentRequestAdd')).toContain('IF IFNULL(_Parts, 0) < 2 OR _Parts > 12 THEN');
        expect(codes(plainToInstance(InstalmentsDto, { Parts: ok }))).toEqual([]);
        expect(codes(plainToInstance(InstalmentsDto, { Parts: [{ DueDate: '1.2.2027', AmountCents: 5 }, ok[1]] })).length).toBeGreaterThan(0);
    });

    it('who may ask (mayAskInstalments = InstalmentRequestAdd\'s 118167); reminders and debts follow the parts', () => {
        const c = { kind: 'fee', feePlanID: 3, status: 'open', instalments: 0, instalmentNo: 0 };
        expect(mayAskInstalments(c)).toBe(true);
        expect(mayAskInstalments({ ...c, kind: 'opening', feePlanID: null })).toBe(true);
        expect(mayAskInstalments({ ...c, feePlanID: null })).toBe(false);          // a court booking's charge, a lesson's: no plan
        expect(mayAskInstalments({ ...c, status: 'paid' })).toBe(false);
        expect(mayAskInstalments({ ...c, instalments: 3 })).toBe(false);
        expect(mayAskInstalments({ ...c, instalmentNo: 2 })).toBe(false);
        for (const k of CREDIT_CHARGE_KINDS) expect(mayAskInstalments({ ...c, kind: k })).toBe(false);
        // the parent's read says it per charge with the same condition (the plan's id is never sent to a parent)
        const mine = read('mysql/proc/Fees/MemberFeesMineGet.sql');
        expect(mine).toContain("IF(((ch.`Kind` = 'fee' AND IFNULL(ch.`FeePlanID`, 0) > 0) OR ch.`Kind` = 'opening') AND ch.`Status` IN ('open', 'partly')");
        expect(mine).toContain('AND ch.`Instalments` = 0 AND ch.`InstalmentNo` = 0, 1, 0) AS `MayAskInstalments`');
        expect(proc('InstalmentRequestAdd')).toContain("IF NOT ((mykind = 'fee' AND myfeeplan > 0) OR mykind = 'opening') OR mychstatus NOT IN ('open', 'partly') OR myinst > 0 OR myinstno > 0 THEN");
        // the split charge leaves the live key (Live NULL) and its parts carry the reminders: a split parent is "replaced"
        const sql = proc('ClubChargeInstalmentsSet');
        expect(sql).toContain("UPDATE `Charges` SET `Status` = 'cancelled', `Reason` = CONCAT('Podijeljeno na ', myn, ' rata'), `Instalments` = myn,");
        expect(read('mysql/tables/233_Charges.sql')).toContain("`Live`             tinyint(1) GENERATED ALWAYS AS (IF(`Status` = 'cancelled', NULL, 1)) STORED");
        expect(sql).toContain('CALL `ChargeReleaseToCredit`(');
        expect(read('mysql/proc/Fees/FeeRunCandidates.sql')).toMatch(/ch\.`Live` = 1 OR \(ch\.`Instalments` > 0 AND ch\.`InstalmentNo` = 0\)/);
    });

    it('THE CARDS CARRY WHAT THE PROCS ADDED: the parent\'s own requests and refunds, the club card\'s requests, refunds and transfers', () => {
        // found by the rehearsal (task 77): the procs answered the sets, the routes dropped them, so the app's Plaćanje na rate saw none
        const ctl = read('src/modules/core/fees/fees.controller.ts');
        const mineGet = ctl.slice(ctl.indexOf("@Get('/fees/mine/:MemberID')"));
        expect(mineGet).toContain("instalmentRequests: pickSet(d, 'instalmentRequests'), refunds: pickSet(d, 'refunds'),");
        const card = ctl.slice(ctl.indexOf("@Get('/fees/members/:MemberID')"), ctl.indexOf("@Get('/fees/mine')"));
        expect(card).toContain("instalmentRequests: pickSet(d, 'instalmentRequests'), refunds: pickSet(d, 'refunds'), transfers: pickSet(d, 'transfers'),");
        for (const set of ['instalmentRequests', 'refunds']) expect(read('mysql/proc/Fees/MemberFeesMineGet.sql')).toContain(`SELECT '${set}' AS _set`);
        for (const set of ['instalmentRequests', 'refunds', 'transfers']) expect(read('mysql/proc/Fees/ClubMemberFeesGet.sql')).toContain(`SELECT '${set}' AS _set`);
    });
});

describe('CREDITS: paid back, moved with the payer\'s word', () => {
    it('refundRefusal = ClubCreditRefund\'s 118175 / 118174', () => {
        const r = { method: 'bank', amountCents: 1500, creditCents: 2000, payeeName: 'Marija Obitelj', payeeIban: 'HR12 1001 0051 8630 0016 0' };
        expect(refundRefusal(r)).toBeNull();
        expect(refundRefusal({ ...r, method: 'card' })).toBe('118175');
        expect(refundRefusal({ ...r, payeeIban: '' })).toBe('118175');
        expect(refundRefusal({ ...r, method: 'cash', payeeIban: '' })).toBeNull();
        expect(refundRefusal({ ...r, payeeName: ' ' })).toBe('118175');
        expect(refundRefusal({ ...r, amountCents: 2001 })).toBe('118174');
        expect(refundRefusal({ ...r, amountCents: 0 })).toBe('118174');
        const sql = proc('ClubCreditRefund');
        expect(sql).toContain('118174');
        expect(sql).toContain('118175');
        expect(sql).toContain('CALL `MemberCreditSpend`(');
    });

    it('a bank refund is a payment order the treasurer copies: the club pays, model HR99, no reference; the barcode reads back', () => {
        const f = refundOrderFields({ AmountCents: 1500, ClubHolder: 'NK Proba', ClubStreet: 'Ulica 1', ClubCity: '10000 Zagreb', PayeeName: 'Marija Obitelj',
            PayeeIban: 'hr12 1001 0051 8630 0016 0', Description: '' });
        expect(f).toMatchObject({ amountCents: 1500, payerName: 'NK Proba', recipientName: 'Marija Obitelj', iban: 'HR1210010051863000160', model: 'HR99', reference: '',
            purpose: 'OTHR', description: 'Povrat preplate' });
        const values = hub3FieldValues(f);
        expect(values).toContain('HR99');
        expect(values).toContain('000000000001500');
        expect(values).toContain('HR1210010051863000160');
    });

    it('agreementRefusal = ClubCreditTransfer\'s 118180; the agreeing payer must be the two members\' common payer (118178)', () => {
        expect([...CREDIT_AGREED_HOW]).toEqual(['in_person', 'phone', 'email', 'message']);
        expect(agreementRefusal('phone', '2027-01-10', '2027-01-15')).toBeNull();
        expect(agreementRefusal('fax', '2027-01-10', '2027-01-15')).toBe('118180');
        expect(agreementRefusal('phone', '2027-01-16', '2027-01-15')).toBe('118180');
        expect(agreementRefusal('phone', '2026-01-13', '2027-01-15')).toBe('118180');
        expect(agreementRefusal('phone', '2026-01-14', '2027-01-15')).toBeNull();
        const sql = proc('ClubCreditTransfer');
        expect(sql).toContain("IN ('in_person', 'phone', 'email', 'message')");
        expect(sql).toContain('CURDATE() - INTERVAL 366 DAY');
        expect(sql).toContain('CALL `FamilySiblingsFill`(');
        expect(sql).toContain('118178');
        expect(sql).toContain('INSERT INTO `CreditTransfers`');
        expect(codes(plainToInstance(CreditTransferDto, { ToMemberID: 2, AmountCents: 100, AgreedByUserID: 5, AgreedHow: 'phone', AgreedOn: '2027-01-10' }))).toEqual([]);
        expect(codes(plainToInstance(CreditTransferDto, { ToMemberID: 2, AmountCents: 100, AgreedByUserID: 5, AgreedHow: 'fax', AgreedOn: '2027-01-10' })).length).toBeGreaterThan(0);
        expect(codes(plainToInstance(CreditRefundDto, { Method: 'cash', AmountCents: 100, PayeeName: 'Marija' }))).toEqual([]);
        expect(codes(plainToInstance(CreditRefundDto, { Method: 'card', AmountCents: 100, PayeeName: 'Marija' })).length).toBeGreaterThan(0);
        expect(codes(plainToInstance(CashFamilyDto, { AmountCents: 100, Allocations: [{ ChargeID: 1, AmountCents: 100 }] }))).toEqual([]);
    });

    it('the credit kinds: no slip, no reminder, no reference, not cancelled by hand; one INSERT of an allocation', () => {
        for (const k of CREDIT_CHARGE_KINDS) expect(CHARGE_KINDS as readonly string[]).toContain(k);
        expect(read('mysql/proc/Fees/ClubChargeStatusSet.sql')).toMatch(/SELECT 117613 AS exit_code; LEAVE MyProc; {3}-- task 77/);
        expect(read('mysql/tables/237_SlipCharges.sql')).toContain("WHEN ch.`Kind` NOT IN ('fee', 'opening') OR ch.`Reference` = '' THEN 'none'");
        for (const name of ['ClubCreditRefund', 'ClubCreditTransfer', 'ClubChargeCancelToCredit']) {
            expect({ name, ref: proc(name).includes('CALL `FeeReference`(') }).toEqual({ name, ref: false });
        }
        expect(proc('CreditPlanNoNext')).toContain('10001');
    });
});

describe('THE PROCS\' SHAPE', () => {
    const CLUB_WRITERS = ['ClubBankLineFamilyAccept', 'ClubCashFamilyPaymentAdd', 'ClubChargeCancelToCredit', 'ClubChargeInstalmentsSet', 'ClubCreditRefund',
        'ClubCreditRefundCancel', 'ClubCreditRefundLink', 'ClubCreditTransfer', 'ClubInstalmentRequestDecide'];
    const CLUB_READERS = ['ClubCreditRefundGet', 'ClubCreditsList', 'ClubInstalmentRequestsList', 'ClubMemberFamilyGet', 'ClubPaymentGroupGet'];

    it('EVERY Club* WRITER asks who (the treasurer or the president), then ClubWriteCheck before its transaction', () => {
        for (const name of CLUB_WRITERS) {
            const sql = proc(name);
            const acc = sql.indexOf('CALL `ClubAccessGet`(');
            const role = sql.search(/IF mypres = 0 AND mytreas = 0 THEN\s*(ROLLBACK;\s*)?SELECT 117002 AS exit_code/);
            const write = sql.indexOf('CALL `ClubWriteCheck`(myclub, mycode);');
            const tx = sql.indexOf('START TRANSACTION');
            expect({ name, ok: acc > 0 && role > acc && write > role && tx > write }).toEqual({ name, ok: true });
        }
        for (const name of CLUB_READERS) {
            const sql = proc(name);
            expect({ name, who: sql.includes('CALL `ClubAccessGet`(') && /SELECT 11700[12] AS exit_code/.test(sql), write: sql.includes('START TRANSACTION') })
                .toEqual({ name, who: true, write: false });
        }
        // the cash for a family mails the payers only when the club may send (the controller asks the proc's answer)
        expect(proc('ClubCashFamilyPaymentAdd')).toContain("CALL `ClubSendCheck`(myclub, 'parents'");
        // every Club* proc of the folder is one of the two lists, every one of them a service's call
        const service = read('src/modules/core/familyFees/familyFees.service.ts');
        const clubProcs = FILES.filter((f) => f.startsWith('Club') && f !== 'ClubPaymentGroupMailed');
        expect([...clubProcs].sort()).toEqual([...CLUB_WRITERS, ...CLUB_READERS].sort());
        for (const name of [...clubProcs, 'ClubPaymentGroupMailed', 'FamilySlipOptions', 'FamilySlipMake', 'FamilySlipGet', 'FamilySlipRemake', 'InstalmentRequestAdd',
            'InstalmentRequestWithdraw', 'PaymentGroupMineGet']) {
            expect({ name, called: service.includes(`'${name}'`) }).toEqual({ name, called: true });
        }
    });

    it('a refusal after START TRANSACTION rolls back first; no 4-byte character, no CASE statement', () => {
        for (const name of FILES) {
            const sql = proc(name);
            const tx = sql.indexOf('START TRANSACTION');
            if (tx >= 0) {
                const after = sql.slice(tx);
                for (const m of after.matchAll(/SELECT (11\d{4}|mycode) AS exit_code; LEAVE MyProc;/g)) {
                    // the refusal's own branch (from its THEN) rolls back before it answers
                    const before = after.slice(0, m.index);
                    const branch = before.slice(before.lastIndexOf('THEN'));
                    expect({ name, code: m[1], rollback: branch.includes('ROLLBACK;') }).toEqual({ name, code: m[1], rollback: true });
                }
            }
        }
        for (const f of [...TABLES, ...VIEWS].map((x) => `mysql/tables/${x}.sql`).concat('mysql/transform/ver26_to_ver27.sql', ...FILES.map((x) => `mysql/proc/FamilyFees/${x}.sql`))) {
            expect({ f, fourByte: /[\u{10000}-\u{10FFFF}]/u.test(read(f)), caseStatement: /END CASE/.test(read(f)) }).toEqual({ f, fourByte: false, caseStatement: false });
        }
    });

    it('ONE PLACE EACH: a payment by PaymentMake, an allocation by MemberCreditSpend / PaymentMake, a group by PaymentGroupMake, a slip by FamilySlipCreate', () => {
        const all = readdirSync(join(API_ROOT, 'mysql/proc'), { withFileTypes: true }).filter((d) => d.isDirectory())
            .flatMap((d) => readdirSync(join(API_ROOT, 'mysql/proc', d.name)).filter((f) => f.endsWith('.sql')).map((f) => ({ name: f.replace(/\.sql$/, ''), sql: read(`mysql/proc/${d.name}/${f}`).replace(/--[^\n]*/g, '') })));
        const writers = (re: RegExp): string[] => all.filter((p) => re.test(p.sql)).map((p) => p.name).sort();
        expect(writers(/INSERT INTO `PaymentGroups`/)).toEqual(['PaymentGroupMake']);
        expect(writers(/INSERT INTO `FamilySlips`/)).toEqual(['FamilySlipCreate']);
        expect(writers(/INSERT INTO `FamilySlipCharges`/)).toEqual(['FamilySlipCreate']);
        expect(writers(/INSERT INTO `CreditRefunds`/)).toEqual(['ClubCreditRefund']);
        expect(writers(/INSERT INTO `CreditTransfers`/)).toEqual(['ClubCreditTransfer']);
        expect(writers(/INSERT INTO `InstalmentRequests`/)).toEqual(['InstalmentRequestAdd']);
        expect(writers(/INSERT INTO `PaymentAllocations`/)).toEqual(['MemberCreditSpend', 'PaymentMake']);
        expect(proc('PaymentGroupMake')).toContain('CALL `PaymentMake`(');
        expect(proc('PaymentGroupMake')).toContain('CALL `TreasuryGroupHook`(');
    });

    it('the codes: in the registry and both locales; not yours a 403, the rest a 406', () => {
        const reg = new ErrorCodeService();
        const hr = JSON.parse(read('../app/src/assets/i18n/HR.json')) as { errorcode: Record<string, string> };
        const en = JSON.parse(read('../app/src/assets/i18n/EN.json')) as { errorcode: Record<string, string> };
        const used = new Set(FILES.flatMap((f) => [...proc(f).matchAll(/SELECT (118\d{3}) AS exit_code/g)].map((m) => Number(m[1]))));
        const ours = [...Array.from({ length: 25 }, (_, i) => 118161 + i).filter((c) => c !== 118173), 42237, 42238, 42239, 42240, 42241, 42242, 42243];
        for (const c of [...ours, ...used]) {
            expect({ c, has: reg.giveMeMessage(String(c)).length > 0, hr: !!hr.errorcode[String(c)], en: !!en.errorcode[String(c)] }).toEqual({ c, has: true, hr: true, en: true });
        }
        for (const c of [118162, 118163, 118170, 118176, 118183]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(true);
        for (const c of [118161, 118164, 118168, 118174, 118179]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(false);
    });
});

describe('THE SCHEMA: the transform v26 -> v27 is the tables', () => {
    it('every new table word for word, the columns, the enums, the views, the type, the version', () => {
        const tr = read('mysql/transform/ver26_to_ver27.sql');
        const create = (sql: string, t: string): string => new RegExp(`CREATE TABLE IF NOT EXISTS \`${t}\` \\([\\s\\S]*?\\) ENGINE=InnoDB[^;]*;`).exec(sql)?.[0] ?? `missing ${t}`;
        for (const f of TABLES) {
            const t = f.replace(/^\d+_/, '');
            expect({ t, same: create(tr, t) === create(read(`mysql/tables/${f}.sql`), t) }).toEqual({ t, same: true });
        }
        const view = (sql: string, v: string): string => new RegExp(`CREATE OR REPLACE VIEW \`${v}\` AS[\\s\\S]*?;`).exec(sql)?.[0] ?? `missing ${v}`;
        for (const f of VIEWS) {
            const v = f.replace(/^\d+_/, '');
            expect({ v, same: view(tr, v) === view(read(`mysql/tables/${f}.sql`), v) }).toEqual({ v, same: true });
        }
        const col = (file: string, name: string): string => new RegExp(`\`${name}\`\\s+(enum|ENUM)\\([^)]*\\)`).exec(read(file))?.[0].replace(/\s+/g, ' ') ?? `missing ${name}`;
        const trCol = (table: string, name: string): string => new RegExp(`ALTER TABLE \`${table}\` MODIFY COLUMN \`${name}\`\\s+(enum|ENUM)\\([^)]*\\)`).exec(tr)?.[0]
            .replace(/^ALTER TABLE `\w+` MODIFY COLUMN /, '').replace(/\s+/g, ' ') ?? `missing ${table}.${name}`;
        expect(trCol('Charges', 'Kind')).toBe(col('mysql/tables/233_Charges.sql', 'Kind'));
        expect(trCol('BankTransactions', 'MatchKind')).toBe(col('mysql/tables/239_BankTransactions.sql', 'MatchKind'));
        expect(trCol('TreasuryEntries', 'Source')).toBe(col('mysql/tables/298_TreasuryEntries.sql', 'Source'));
        // the table's list starts with the transform's (a later task appends: task 79's match_called, match_result)
        expect(col('mysql/tables/29_Notifications.sql', 'Type').startsWith(trCol('Notifications', 'Type').replace(/\)$/, ''))).toBe(true);
        for (const [t, c] of [['Charges', 'InstalmentOfChargeID'], ['Charges', 'InstalmentNo'], ['Charges', 'Instalments'], ['Payments', 'GroupID'],
            ['BankTransactions', 'RefFamilyNo'], ['BankTransactions', 'PaymentGroupID']] as const) {
            expect({ t, c, tr: tr.includes(`TABLE_NAME = '${t}' AND COLUMN_NAME = '${c}'`) }).toEqual({ t, c, tr: true });
        }
        expect(read('mysql/tables/241_Payments.sql')).toMatch(/UNIQUE KEY `UK_Payments_Transaction` \(`TransactionID`, `MemberID`, `Live`\)/);
        expect(tr).toContain("ADD UNIQUE KEY `UK_Payments_Transaction` (`TransactionID`, `MemberID`, `Live`)");
        expect(read('mysql/defaultData/treasuryTypes.sql')).toMatch(/\('out', 'refund',\s+'Povrat preplate članu',\s+'Refund to a member',\s+'plan', 65\)/);
        expect(tr).toContain("('out', 'refund', 'Povrat preplate članu', 'Refund to a member', 'plan', 65, 1)");
        for (const t of ['instalment_asked', 'instalment_decided']) expect(read('src/modules/core/clubs/clubsNotify.service.ts')).toContain(`${t}:`);
        expect(tr).toMatch(/INSERT INTO `VersionDB` \(`Version`\) SELECT 27 FROM DUAL WHERE NOT EXISTS/);
        expect(Number(read('mysql/currentDBversion.txt').trim())).toBeGreaterThanOrEqual(27);
        expect(read('mysql/defaultData/exportDefaultData.sql')).toMatch(/\(26\),\s*\(27\)/);
    });

    it('the erase and the export know every new table with a person; the data-rights page names them; the club\'s export too', () => {
        const erase = read('mysql/proc/Users/AdminUserErase.sql');
        const exp = read('mysql/proc/Users/UserDataExportGet.sql');
        for (const t of ['FamilySlips', 'PaymentGroups', 'InstalmentRequests', 'CreditRefunds', 'CreditTransfers']) {
            expect({ t, erase: erase.includes(`\`${t}\``), exp: exp.includes(`\`${t}\``) }).toEqual({ t, erase: true, exp: true });
        }
        for (const s of ['familySlipsByYou', 'instalmentRequestsByYou', 'instalmentRequestsDecidedByYou', 'creditRefundsToYou', 'creditRefundsHandledByYou',
            'paymentGroupsHandledByYou', 'creditTransfersAgreedByYou', 'creditTransfersByYou']) expect(exp).toContain(`'${s}' AS _set`);
        const rights = read('docs/DATA-rights.md');
        for (const t of TABLES.map((f) => f.replace(/^\d+_/, ''))) expect({ t, named: rights.includes(`| \`${t}\` |`) }).toEqual({ t, named: true });
        const club = read('mysql/proc/ClubExit/ClubExportData.sql');
        for (const s of ['creditRefunds', 'creditTransfers']) expect(club).toContain(`'${s}' AS _set`);
    });
});
