import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { formatEur } from '@library/services/feesService';
import type { FamilyAnswer, FamilyCashAnswer, FamilyCharge, FamilyMember } from '@library/services/familyFeesService';
import { splitFamily } from '../../../../../api/src/modules/core/familyFees/familyFeesRules';
import type { CashFmt } from '../cashView';
import {
    FAMILY_CASH_WHAT_IS, creditMemberName, familyCashBody, familyCashCents, familyCashFileName, familyDoneAnswer, familyGroups, familyMemberLine,
    familyPickedSum, familySendReason, familySplit, hasSiblings,
} from '../familyCashView';

/**
 * Task 77 (PLAN §4.22 step 7): Naplata za cijelu obitelj as utils/familyCashView.ts works it out -- one cash entry for brothers
 * and sisters, one confirmation. THE SPLIT IS THE API'S (`splitFamily`, FamilySplitFill's twin, imported) on 3 000 random forms:
 * the picked charges oldest due first, each up to what is open, the rest a credit; the body sent, why Upiši uplatu is off, the
 * done state's words; and the sources: one `svc.cashFamily` call from the bottom button, unasked, the blocks, the testIDs.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${lang}.json`), 'utf8')) as Record<string, unknown>;
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const HR = locale('HR');
const EN = locale('EN');
const trOf = (set: Record<string, unknown>) => (key: string, vars?: Record<string, unknown>): string => {
    const v = lookup(set, key.replace(/^app:/, ''));
    return typeof v === 'string' ? v.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(vars?.[n] ?? `{{${n}}}`)) : key;
};
const tr = trOf(HR);
const f: CashFmt = { money: (c) => formatEur(c, 'hr'), day: (v) => String(v ?? '') };

const member = (over: Partial<FamilyMember> = {}): FamilyMember => ({
    MemberID: 1, MemberNo: 11, Name: 'Luka', Surname: 'Horvat', LeftDate: null, IsAnchor: 0, CreditCents: 0, OpenCents: 0, ...over,
});
const charge = (over: Partial<FamilyCharge> = {}): FamilyCharge => ({
    ChargeID: 1, MemberID: 1, Kind: 'fee', PlanName: 'Članarina', Period: '202701', DueDate: '2027-01-15', OpenCents: 3000, Reference: '1-1', ...over,
});

// The task's family of three: Luka (this card), Ana and Ivo, each with charges; Ivo's is the oldest.
const FAMILY: FamilyAnswer = {
    members: [member({ MemberID: 1, IsAnchor: 1 }), member({ MemberID: 2, MemberNo: 12, Name: 'Ana' }), member({ MemberID: 3, MemberNo: 13, Name: 'Ivo' }),
        member({ MemberID: 4, MemberNo: 14, Name: 'Marko' })],
    charges: [
        charge({ ChargeID: 10, MemberID: 1, DueDate: '2027-01-15', OpenCents: 4500 }),
        charge({ ChargeID: 20, MemberID: 2, DueDate: '2027-01-15', OpenCents: 4500 }),
        charge({ ChargeID: 30, MemberID: 3, DueDate: '2026-12-15', OpenCents: 4500 }),
        charge({ ChargeID: 31, MemberID: 3, DueDate: '2027-01-15', OpenCents: 0 }),
    ],
    payers: [{ MemberID: 1, UserID: 7, Name: 'Ivana Horvat' }],
};

describe('familyCashView: the family on the page', () => {
    it('this member first and always; a brother or sister only with something open; a paid charge is not offered', () => {
        const g = familyGroups(FAMILY);
        assert.deepEqual(g.map((x) => x.member.MemberID), [1, 2, 3]);
        assert.deepEqual(g.find((x) => x.member.MemberID === 3)?.charges.map((c) => c.ChargeID), [30]);
        assert.equal(hasSiblings(g), true);
        assert.equal(hasSiblings(familyGroups({ ...FAMILY, members: [FAMILY.members[0]], charges: [FAMILY.charges[0]] })), false);
        assert.deepEqual(familyGroups(null), []);
        // a member alone with nothing open is still the page's own (the anchor), with no charge
        assert.deepEqual(familyGroups({ members: [member({ IsAnchor: 1 })], charges: [], payers: [] }).map((x) => x.charges.length), [0]);
    });
    it('a member\'s line, the credit\'s member (this one by default)', () => {
        assert.equal(familyMemberLine(FAMILY.members[1], tr), `Ana Horvat · ${tr('app:cash.memberNo', { no: 12 })}`);
        const g = familyGroups(FAMILY);
        assert.equal(creditMemberName(g, 0), 'Luka Horvat');
        assert.equal(creditMemberName(g, 3), 'Ivo Horvat');
        assert.equal(creditMemberName([], 3), '');
    });
});

describe('familyCashView: the split and the body', () => {
    const all = { 10: true, 20: true, 30: true };
    it('THE TASK\'S PARTIAL PAYMENT: 100,00 € for 135,00 € -- the oldest first (Ivo), then by the charge; nothing left over', () => {
        const s = familySplit(FAMILY.charges, all, 10000);
        assert.deepEqual(s.allocations, [{ ChargeID: 30, AmountCents: 4500 }, { ChargeID: 10, AmountCents: 4500 }, { ChargeID: 20, AmountCents: 1000 }]);
        assert.equal(s.creditCents, 0);
    });
    it('more than the picked charges: the rest is the credit of the member picked (sent only when there is one)', () => {
        const b = familyCashBody(FAMILY.charges, all, '150', 'Ivana Horvat', 2);
        assert.ok(b.ok);
        if (!b.ok) return;
        assert.equal(b.creditCents, 1500);
        assert.deepEqual(b.body, {
            AmountCents: 15000, PayerName: 'Ivana Horvat', CreditMemberID: 2,
            Allocations: [{ ChargeID: 30, AmountCents: 4500 }, { ChargeID: 10, AmountCents: 4500 }, { ChargeID: 20, AmountCents: 4500 }],
        });
        const exact = familyCashBody(FAMILY.charges, all, '', ' Ivana ', 2);
        assert.ok(exact.ok && exact.body.CreditMemberID === undefined && exact.body.AmountCents === 13500 && exact.body.PayerName === 'Ivana');
    });
    it('nothing picked, a word for an amount, zero: refused with their sentences, and Upiši uplatu off with the same', () => {
        assert.deepEqual(familyCashBody(FAMILY.charges, {}, '50', '', 1), { ok: false, reason: 'app:cashFamily.pickOne' });
        assert.deepEqual(familyCashBody(FAMILY.charges, { 10: true }, 'pedeset', '', 1), { ok: false, reason: 'app:cash.amountWrong' });
        assert.deepEqual(familyCashBody(FAMILY.charges, { 10: true }, '0', '', 1), { ok: false, reason: 'app:cash.amountWrong' });
        assert.equal(familySendReason(FAMILY.charges, {}, ''), 'app:cashFamily.pickOne');
        assert.equal(familySendReason(FAMILY.charges, { 10: true }, ''), null);
        assert.equal(familyPickedSum(FAMILY.charges, { 10: true, 31: true }), 4500);
        assert.equal(familyCashCents('', 4500), 4500);
        assert.equal(familyCashCents('12,50', 4500), 1250);
        assert.equal(familyCashCents('', 0), null);
    });
    it('THE SPLIT IS THE API\'S (splitFamily) on 3 000 random forms', () => {
        let seed = 77;
        const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
        for (let i = 0; i < 3000; i++) {
            const n = 1 + rnd(8);
            const charges = Array.from({ length: n }, (_, k) => charge({
                ChargeID: 100 + rnd(900) * 10 + k, MemberID: 1 + rnd(4), OpenCents: 1 + rnd(9000), DueDate: `2027-0${String(1 + rnd(3))}-1${String(rnd(9))}`,
            }));
            const picked: Record<number, boolean> = {};
            for (const c of charges) if (rnd(3) > 0) picked[c.ChargeID] = true;
            const cents = 1 + rnd(30000);
            const ours = familySplit(charges, picked, cents);
            const theirs = splitFamily(charges.filter((c) => picked[c.ChargeID]).map((c) => ({ memberID: c.MemberID, chargeID: c.ChargeID, openCents: c.OpenCents, dueDate: c.DueDate })), cents);
            assert.deepEqual(ours.allocations, theirs.allocations.map((a) => ({ ChargeID: a.chargeID, AmountCents: a.amountCents })), `form ${String(i)}`);
            assert.equal(ours.creditCents, theirs.creditCents);
            const sum = ours.allocations.reduce((s, a) => s + a.AmountCents, 0) + ours.creditCents;
            assert.equal(sum, cents, 'to the cent');
        }
    });
});

describe('familyCashView: done', () => {
    const done: FamilyCashAnswer = {
        GroupID: 5, ClubID: 1, AmountCents: 13500, PaidOn: '2027-01-10', ConfirmationNo: 13, ConfirmationYear: 2027, CreditMemberID: null, PaymentID: 41,
        payments: [{ PaymentID: 41, MemberID: 1, AmountCents: 4500, AllocatedCents: 4500 }, { PaymentID: 42, MemberID: 2, AmountCents: 4500, AllocatedCents: 4500 },
            { PaymentID: 43, MemberID: 3, AmountCents: 4500, AllocatedCents: 4500 }],
        Mailed: 1,
    };
    it('ONE confirmation\'s number, the members it was for, mailed or not; the file named by it', () => {
        const a = familyDoneAnswer(done, tr, f);
        assert.equal(a.word, tr('app:cash.done', { no: '13/2027', amount: formatEur(13500, 'hr') }));
        assert.equal(a.line, `${tr('app:cashFamily.members', { count: 3 })} · ${tr('app:cash.mailed', { n: 1 })}`);
        assert.ok(familyDoneAnswer({ ...done, Mailed: 0 }, tr, f).line.endsWith(tr('app:cash.notMailed')));
        assert.equal(familyCashFileName(done), 'Potvrda-o-uplati-13-2027.pdf');
    });
    it('every key it names is in HR and EN', () => {
        const keys = ['cashFamily.title', 'cashFamily.rowLine', 'cashFamily.line', 'cashFamily.members', 'cashFamily.pickOne', 'cashFamily.creditTo',
            'cashFamily.creditLine', 'cashFamily.creditQuestion', 'cashFamily.aloneTitle', 'cashFamily.aloneLine', 'cashFamily.hint',
            ...FAMILY_CASH_WHAT_IS.map((k) => k.replace(/^app:/, ''))];
        for (const k of keys) for (const set of [HR, EN]) assert.equal(typeof lookup(set, k), 'string', k);
    });
});

describe('familyCashView: the sources', () => {
    const src = code('screens/KlubCashFamilyScreen/index.tsx');
    it('one svc.cashFamily call, with the body worked out here, from the bottom button (unasked); no appAlert but the share\'s', () => {
        assert.equal(src.match(/svc\.cashFamily\(/g)?.length, 1);
        assert.match(src, /familyCashBody\(/);
        assert.ok(!/<Ask\b/.test(src), 'recording cash stays unasked, as Naplata u gotovini');
        for (const call of src.match(/appAlert\([^;]*\);/g) ?? []) assert.match(call, /appAlert\(t\('cashFamily\.title'\), t\('cash\.share(Unavailable|Failed)'\)\)/);
        for (const gone of ['TouchableOpacity', 'Switch', 'ScrollView', 'fontSize', 'height:', 'Alert.alert']) assert.ok(!src.includes(gone), gone);
    });
    it('the testIDs, and Naplata u gotovini\'s row to it (its own call and page unchanged)', () => {
        for (const id of ['klub-cash-family-send', 'klub-cash-family-what-is', 'klub-cash-family-answer']) assert.ok(src.includes(id), id);
        const cash = code('screens/KlubCashScreen/index.tsx');
        assert.match(cash, /onPress=\{\(\) => onOpenFamily\(memberID\)\} testID="klub-cash-family"/);
        assert.equal(cash.match(/svc\.cash\(/g)?.length, 1);
        const app = code('App.tsx');
        assert.match(app, /onOpenFamily=\{\(memberID\) => pushScreen\(\{ screen: 'klubCashFamily', memberID \}\)\}/);
    });
});
