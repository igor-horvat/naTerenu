import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { formatEur, type Charge } from '@library/services/feesService';
import { INSTALMENTS_MAX, INSTALMENTS_MIN, addMonths, evenParts, partsProblem, splittable, type MyInstalmentRequest } from '@library/services/familyFeesService';
import * as api from '../../../../../api/src/modules/core/familyFees/familyFeesRules';
import type { Fmt } from '../feesView';
import {
    INSTALMENTS_WHAT_IS, NOTE_MAX, PARTS_DEFAULT, PARTS_RANGE, REQUEST_STATE_KEY, REQUEST_TONE, askBody, askableCharges, instalmentsShown, partHint, partsWord,
    requestAnswer, requestRow,
} from '../instalmentRequestView';

/**
 * Task 77 (PLAN §4.22 step 3, "A parent can ask for instalments; the club decides"): Plaćanje na rate on the payer's side as
 * utils/instalmentRequestView.ts works it out -- what may be asked for (the API's `MayAskInstalments`, its rule `mayAskInstalments`
 * imported), the Stepper's range = the API's, the body sent, a request's row and page in words; and the sources: FeesScreen's
 * Više row, one question a page, one ask and one withdraw call, the withdrawal asked on the page.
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
const f: Fmt = { money: (c) => formatEur(Number(c), 'hr'), day: (v) => (typeof v === 'string' && v ? `${Number(v.slice(8, 10))}. ${Number(v.slice(5, 7))}. ${v.slice(0, 4)}.` : '') };

const charge = (over: Partial<Charge> = {}): Charge => ({
    ChargeID: 1, Kind: 'fee', PlanName: 'Članarina', Period: '202701', BaseCents: 12000, DiscountCents: 0, AmountCents: 12000, PaidCents: 0,
    DueDate: '2027-01-15', EntryDate: '2027-01-01', Model: 'HR00', Reference: '1-1', Status: 'open', Overdue: 0, MayAskInstalments: 1, ...over,
} as Charge);
const request = (over: Partial<MyInstalmentRequest> = {}): MyInstalmentRequest => ({
    RequestID: 5, ChargeID: 1, Parts: 3, Note: '', Status: 'open', DecisionNote: '', DecidedAt: null, CreatedAt: '2027-01-02 10:00:00', ...over,
});

describe('instalmentRequestView: what may be asked for', () => {
    it('the API\'s flag, and no request of mine already open for it', () => {
        const cs = [charge({ ChargeID: 1 }), charge({ ChargeID: 2 }), charge({ ChargeID: 3, MayAskInstalments: 0 })];
        assert.deepEqual(askableCharges(cs, []).map((c) => c.ChargeID), [1, 2]);
        assert.deepEqual(askableCharges(cs, [request({ ChargeID: 1 })]).map((c) => c.ChargeID), [2]);
        assert.deepEqual(askableCharges(cs, [request({ ChargeID: 1, Status: 'refused' })]).map((c) => c.ChargeID), [1, 2], 'a refused one may be asked again');
        assert.equal(instalmentsShown([charge({ MayAskInstalments: 0 })], []), false);
        assert.equal(instalmentsShown([charge({ MayAskInstalments: 0 })], [request({ Status: 'approved' })]), true, 'a request to look at');
        assert.equal(instalmentsShown([charge()], []), true);
    });
    it('the API\'s rule behind the flag (mayAskInstalments): an open plan charge or debt, not split, not a part', () => {
        const ok = { kind: 'fee', feePlanID: 3, status: 'open', instalments: 0, instalmentNo: 0 };
        assert.equal(api.mayAskInstalments(ok), true);
        assert.equal(api.mayAskInstalments({ ...ok, status: 'partly' }), true);
        assert.equal(api.mayAskInstalments({ ...ok, kind: 'opening', feePlanID: null }), true);
        assert.equal(api.mayAskInstalments({ ...ok, feePlanID: null }), false, 'a court or a lesson charge: no');
        assert.equal(api.mayAskInstalments({ ...ok, status: 'paid' }), false);
        assert.equal(api.mayAskInstalments({ ...ok, instalments: 3 }), false, 'already split');
        assert.equal(api.mayAskInstalments({ ...ok, instalmentNo: 2 }), false, 'a part');
        assert.equal(api.mayAskInstalments({ ...ok, kind: 'refund' }), false);
    });
});

describe('instalmentRequestView: the ask', () => {
    it('the Stepper\'s range and the default are the API\'s', () => {
        assert.deepEqual(PARTS_RANGE, { min: api.INSTALMENTS_MIN, max: api.INSTALMENTS_MAX });
        assert.equal(INSTALMENTS_MIN, api.INSTALMENTS_MIN);
        assert.equal(INSTALMENTS_MAX, api.INSTALMENTS_MAX);
        assert.ok(PARTS_DEFAULT >= PARTS_RANGE.min && PARTS_DEFAULT <= PARTS_RANGE.max);
    });
    it('the body: the parts kept in 2-12, the note trimmed and cut at 300', () => {
        assert.deepEqual(askBody(3, '  do lipnja '), { Parts: 3, Note: 'do lipnja' });
        assert.deepEqual(askBody(1, ''), { Parts: 2, Note: '' });
        assert.deepEqual(askBody(40, ''), { Parts: 12, Note: '' });
        assert.deepEqual(askBody(Number.NaN, ''), { Parts: PARTS_DEFAULT, Note: '' });
        assert.equal(askBody(4, 'x'.repeat(400)).Note.length, NOTE_MAX);
    });
    it('the hint per part rounds up; the club sets the real parts (evenParts adds up to the cent)', () => {
        assert.equal(partHint(charge({ AmountCents: 10000, PaidCents: 0 }), 3, tr, f), tr('app:instalments.partHint', { amount: formatEur(3334, 'hr') }));
        assert.equal(partHint(charge({ AmountCents: 12000, PaidCents: 2000 }), 4, tr, f), tr('app:instalments.partHint', { amount: formatEur(2500, 'hr') }));
        for (let n = INSTALMENTS_MIN; n <= INSTALMENTS_MAX; n++) {
            const parts = api.evenParts(10001, n, '2027-01-31');
            assert.equal(parts.reduce((s, p) => s + p.AmountCents, 0), 10001);
            assert.equal(api.partsRefusal(parts, 10001, '2027-01-01'), null);
        }
    });
});

describe('the console\'s split (the library\'s twins of the API\'s evenParts, addMonths, partsRefusal, mayAskInstalments)', () => {
    it('evenParts and addMonths are the API\'s on every count and 400 random amounts and days', () => {
        let seed = 7;
        const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
        for (let i = 0; i < 400; i++) {
            const amount = 200 + rnd(500000);
            const first = `202${String(6 + rnd(3))}-${String(1 + rnd(12)).padStart(2, '0')}-${String(1 + rnd(31)).padStart(2, '0')}`.replace(/-(3[01]|29)$/, '-28');
            for (let n = INSTALMENTS_MIN - 1; n <= INSTALMENTS_MAX + 1; n++) assert.deepEqual(evenParts(amount, n, first), api.evenParts(amount, n, first));
            assert.equal(addMonths('2027-01-31', i % 30), api.addMonths('2027-01-31', i % 30));
        }
    });
    it('partsProblem refuses exactly where partsRefusal does (3 000 random splits)', () => {
        let seed = 11;
        const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
        const today = '2027-01-10';
        for (let i = 0; i < 3000; i++) {
            const amount = 1000 + rnd(20000);
            const parts = evenParts(amount, 2 + rnd(11), addMonths(today, rnd(3)));
            const k = rnd(8);
            if (k === 1 && parts.length > 0) parts[0] = { ...parts[0], AmountCents: parts[0].AmountCents + 1 };
            if (k === 2 && parts.length > 1) parts[1] = { ...parts[1], DueDate: parts[0].DueDate };
            if (k === 3) parts[0] = { ...parts[0], DueDate: '2027-01-09' };
            if (k === 4) parts.push({ DueDate: '2029-02-11', AmountCents: 1 });
            if (k === 5) parts.splice(1);
            if (k === 6) parts[0] = { ...parts[0], AmountCents: 0 };
            assert.equal(partsProblem(parts, amount, today) === null, api.partsRefusal(parts, amount, today) === null, `split ${String(i)} (${String(k)})`);
        }
    });
    it('splittable is mayAskInstalments on the card\'s charge', () => {
        for (const kind of ['fee', 'opening', 'court', 'refund']) for (const plan of [null, 0, 4]) for (const status of ['open', 'partly', 'paid', 'cancelled'])
            for (const inst of [0, 3]) for (const no of [0, 1]) {
                assert.equal(splittable({ Kind: kind, FeePlanID: plan, Status: status, Instalments: inst, InstalmentNo: no }),
                    api.mayAskInstalments({ kind, feePlanID: plan, status, instalments: inst, instalmentNo: no }), `${kind} ${String(plan)} ${status} ${String(inst)} ${String(no)}`);
            }
    });
});

describe('instalmentRequestView: a request', () => {
    it('its row: the charge, the parts and the day, the state\'s word in its tone', () => {
        assert.deepEqual(requestRow(request(), 'Članarina 01/2027', tr, f), { title: 'Članarina 01/2027', line: 'Rata: 3 · 2. 1. 2027.', value: 'Čeka odluku kluba', tone: 'warn' });
        assert.equal(requestRow(request({ Status: 'approved' }), null, tr, f).title, 'Zaduženje');
        assert.equal(requestRow(request({ Status: 'withdrawn' }), null, tr, f).tone, null);
        assert.equal(partsWord(5, tr), 'Rata: 5');
    });
    it('its page: the state as the answer, the club\'s note when it said no', () => {
        assert.deepEqual(requestAnswer(request(), tr), { word: 'Čeka odluku kluba', line: tr('app:instalments.openLine'), kind: 'warn' });
        assert.equal(requestAnswer(request({ Status: 'approved' }), tr).kind, 'good');
        assert.equal(requestAnswer(request({ Status: 'refused', DecisionNote: 'Prvo dug' }), tr).line, 'Klub nije odobrio rate: Prvo dug');
        assert.equal(requestAnswer(request({ Status: 'refused' }), tr).line, tr('app:instalments.refusedLine'));
        assert.equal(requestAnswer(request({ Status: 'withdrawn' }), tr).kind, 'notice');
    });
    it('every state and key in HR and EN', () => {
        assert.deepEqual(Object.keys(REQUEST_STATE_KEY).sort(), ['approved', 'open', 'refused', 'withdrawn']);
        assert.deepEqual(Object.keys(REQUEST_TONE).sort(), Object.keys(REQUEST_STATE_KEY).sort());
        const keys = [...Object.values(REQUEST_STATE_KEY), ...INSTALMENTS_WHAT_IS, 'app:instalments.title', 'app:instalments.answerLine', 'app:instalments.mine',
            'app:instalments.askTitle', 'app:instalments.partsQuestion', 'app:instalments.next', 'app:instalments.noteQuestion', 'app:instalments.notePlaceholder',
            'app:instalments.send', 'app:instalments.failed', 'app:instalments.withdraw', 'app:instalments.withdrawQuestion', 'app:instalments.withdrawBody',
            'app:instalments.withdrawYes', 'app:instalments.yourNote', 'app:instalments.approvedLine', 'app:instalments.withdrawnLine'];
        for (const k of keys) for (const set of [HR, EN]) assert.equal(typeof lookup(set, k.replace(/^app:/, '')), 'string', k);
    });
});

describe('instalmentRequestView: the sources', () => {
    const src = code('screens/FeesScreen/index.tsx');
    it('Više › Plaćanje na rate where instalmentsShown; one question a page: the Stepper, then the note, then Pošaljite zahtjev', () => {
        assert.match(src, /instalmentsShown\(one\.charges, requests\) \? \([^]*?testID="fees-instalments-open"/);
        assert.match(src, /<Stepper value=\{parts\}[^]*?min=\{PARTS_RANGE\.min\} max=\{PARTS_RANGE\.max\}/);
        assert.match(src, /push\(\{ kind: 'askNote', chargeID: c\.ChargeID \}\)/);
        assert.match(src, /maxLength=\{NOTE_MAX\}/);
    });
    it('ONE ask call with askBody, ONE withdraw call, from its asking page (no appAlert asks)', () => {
        assert.equal(src.match(/family\.instalmentAsk\(/g)?.length, 1);
        assert.match(src, /const body = askBody\(parts, note\);\s*const r = await family\.instalmentAsk\(chargeID, body\.Parts, body\.Note\)/);
        assert.equal(src.match(/family\.instalmentWithdraw\(/g)?.length, 1);
        assert.match(src, /<Ask header=[^]*?question=\{t\('instalments\.withdrawQuestion'\)\}[^]*?look: 'danger'[^]*?withdraw\(s\.requestID\)/);
        assert.ok(!src.includes('Alert.alert'));
        for (const id of ['fees-instalment-send', 'fees-instalment-withdraw', 'fees-instalment-withdraw-ask', 'fees-instalment-parts-stepper']) assert.ok(src.includes(id), id);
    });
});
