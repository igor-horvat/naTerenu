import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { formatEur } from '@library/services/feesService';
import type { FamilyOption, FamilySlip, FamilySlipCharge, FamilySlipRow } from '@library/services/familyFeesService';
import { familySlipState } from '../../../../../api/src/modules/core/familyFees/familyFeesRules';
import type { Fmt } from '../feesView';
import {
    FAMILY_SLIP_WHAT_IS, FAMILY_STATE_KEY, STATE_TONE, familyAnswer, familyChargeLines, familyClubs, familyFileName, familyRowShown, familyShownState,
    makeLabel, makeReason, pickRow, pickStart, pickedOf, remakeShown, shortName, slipRowView,
} from '../familySlipView';

/**
 * Task 77 (PLAN §4.22 steps 1-2): Zajednička uplatnica as utils/familySlipView.ts works it out -- the pick (per club, two to thirty
 * open charges with a reference), the slip's states (the API's `familySlipState` names them), a charge paid separately said on
 * its line and the slip made again; and the sources: Članarine's row, the screen's one make / remake call each, the blocks.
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

const option = (over: Partial<FamilyOption> = {}): FamilyOption => ({
    ChargeID: 1, ClubID: 1, ClubName: 'NK Primjer', MemberID: 1, Name: 'Luka', Surname: 'Horvat', Kind: 'fee', PlanName: 'Članarina', Period: '202701',
    DueDate: '2027-01-15', OpenCents: 4500, Reference: '12-3-202701', ...over,
});
const slip = (over: Partial<FamilySlip> = {}): FamilySlip => ({
    FamilySlipID: 9, ClubID: 1, ClubName: 'NK Primjer', ClubStatus: 'active', No: 10004, Period: '202701', Model: 'HR01', Reference: '0-202701-100045',
    AmountCents: 13500, OpenCents: 13500, Changed: 0, State: 'open', ReplacedByID: null, UsedAt: null, CreatedAt: '2027-01-02', ...over,
});
const slipCharge = (over: Partial<FamilySlipCharge> = {}): FamilySlipCharge => ({
    ChargeID: 1, MemberID: 1, Name: 'Luka', Surname: 'Horvat', Kind: 'fee', PlanName: 'Članarina', Period: '202701', DueDate: '2027-01-15',
    Reference: '12-3-202701', SlipCents: 4500, OpenCents: 4500, Status: 'open', Changed: 0, ...over,
});

describe('familySlipView: the pick', () => {
    it('only clubs with two or more open charges with a reference; a club of one charge, a paid one, one with no reference left out', () => {
        const clubs = familyClubs([
            option({ ChargeID: 1 }), option({ ChargeID: 2, MemberID: 2, Name: 'Ana' }), option({ ChargeID: 3, MemberID: 3, Name: 'Ivo', OpenCents: 0 }),
            option({ ChargeID: 4, ClubID: 2, ClubName: 'TK Primjer' }), option({ ChargeID: 5, ClubID: 2, ClubName: 'TK Primjer', Reference: '' }),
        ]);
        assert.deepEqual(clubs.map((c) => [c.clubID, c.charges.map((x) => x.ChargeID)]), [[1, [1, 2]]]);
        assert.equal(pickStart(clubs), 'charges');
        assert.equal(pickStart([]), 'none');
        assert.equal(pickStart([...clubs, { clubID: 2, clubName: 'TK', charges: [] }]), 'club');
    });
    it('Članarine\'s row from the list\'s counts: two open in one club, never two clubs of one each', () => {
        assert.equal(familyRowShown([{ ClubID: 1, OpenCount: 1 }, { ClubID: 1, OpenCount: 1 }]), true);
        assert.equal(familyRowShown([{ ClubID: 1, OpenCount: 2 }]), true);
        assert.equal(familyRowShown([{ ClubID: 1, OpenCount: 1 }, { ClubID: 2, OpenCount: 1 }]), false);
        assert.equal(familyRowShown([]), false);
    });
    it('the picked sum, the button\'s words and why it is off (2 to 30)', () => {
        const club = familyClubs([option({ ChargeID: 1 }), option({ ChargeID: 2, OpenCents: 3000 }), option({ ChargeID: 3, OpenCents: 6000 })])[0];
        assert.deepEqual(pickedOf(club, { 1: true, 3: true }), { ids: [1, 3], cents: 10500 });
        assert.deepEqual(pickedOf(null, { 1: true }), { ids: [], cents: 0 });
        assert.equal(makeReason(0), 'app:familySlip.pickTwo');
        assert.equal(makeReason(1), 'app:familySlip.pickTwo');
        assert.equal(makeReason(2), null);
        assert.equal(makeReason(30), null);
        assert.equal(makeReason(31), 'app:familySlip.pickMax');
        assert.equal(makeLabel(10500, tr, f), `Napravi uplatnicu · ${formatEur(10500, 'hr')}`);
        assert.equal(makeLabel(0, tr, f), 'Napravi uplatnicu');
    });
    it('a charge\'s row names the child shortly ("Luka H."), its due day and the amount left', () => {
        assert.equal(shortName('Luka', 'Horvat'), 'Luka H.');
        assert.equal(shortName('Luka', ''), 'Luka');
        assert.deepEqual(pickRow(option(), 'Članarina 01/2027', tr, f), { title: 'Luka H. · Članarina 01/2027', line: 'dospijeće 15. 1. 2027.', value: formatEur(4500, 'hr') });
        const row: FamilySlipRow = { FamilySlipID: 9, ClubID: 1, ClubName: 'NK Primjer', Reference: '0-202701-100045', AmountCents: 13500, OpenCents: 9000, Changed: 1, Charges: 3, State: 'changed', CreatedAt: '' };
        assert.deepEqual(slipRowView(row, tr, f), { title: 'NK Primjer · HR01 0-202701-100045', line: 'Zaduženja: 3', value: formatEur(9000, 'hr'), tone: 'warn' });
    });
});

describe('familySlipView: the slip', () => {
    it('the states are the API\'s (familySlipState): open, changed, paid, replaced, unavailable -- each with its words in HR and EN', () => {
        const cases: Array<[Parameters<typeof familySlipState>[0], string]> = [
            [{ replaced: false, openCents: 100, changed: 0, clubStatus: 'active', iban: 'HR12' }, 'open'],
            [{ replaced: false, openCents: 100, changed: 1, clubStatus: 'active', iban: 'HR12' }, 'changed'],
            [{ replaced: false, openCents: 0, changed: 0, clubStatus: 'active', iban: 'HR12' }, 'paid'],
            [{ replaced: true, openCents: 100, changed: 0, clubStatus: 'active', iban: 'HR12' }, 'replaced'],
            [{ replaced: false, openCents: 100, changed: 0, clubStatus: 'active', iban: null }, 'unavailable'],
        ];
        for (const [input, want] of cases) assert.equal(familySlipState(input), want);
        assert.deepEqual(Object.keys(FAMILY_STATE_KEY).sort(), ['changed', 'open', 'paid', 'replaced', 'unavailable']);
        assert.deepEqual(Object.keys(STATE_TONE).sort(), Object.keys(FAMILY_STATE_KEY).sort());
        for (const k of Object.values(FAMILY_STATE_KEY)) for (const set of [HR, EN]) {
            assert.equal(typeof lookup(set, k.title.replace(/^app:/, '')), 'string', k.title);
            assert.equal(typeof lookup(set, k.body.replace(/^app:/, '')), 'string', k.body);
        }
    });
    it('an open slip without its data or barcode is shown as unavailable; none = nothing', () => {
        assert.equal(familyShownState({ slip: { State: 'open' }, copy: {}, barcode: {} }), 'open');
        assert.equal(familyShownState({ slip: { State: 'open' }, copy: null, barcode: {} }), 'unavailable');
        assert.equal(familyShownState({ slip: { State: 'paid' }, copy: null, barcode: null }), 'paid');
        assert.equal(familyShownState({ slip: null, copy: null, barcode: null }), null);
    });
    it('the answer: the amount for an open slip, else the state\'s word and sentence with the club and what is open', () => {
        const ch = [slipCharge(), slipCharge({ ChargeID: 2 }), slipCharge({ ChargeID: 3 })];
        assert.deepEqual(familyAnswer(slip(), ch, 'open', tr, f), { value: formatEur(13500, 'hr'), word: null, line: 'Zaduženja: 3 · NK Primjer', kind: null });
        const changed = familyAnswer(slip({ State: 'changed', OpenCents: 9000, Changed: 1 }), ch, 'changed', tr, f);
        assert.equal(changed.word, 'Promijenjena');
        assert.ok(changed.line.includes(formatEur(9000, 'hr')));
        assert.equal(changed.kind, 'warn');
    });
    it('A CHARGE PAID SEPARATELY is said on its line, and the slip is made again only with two still open', () => {
        const ch = [slipCharge(), slipCharge({ ChargeID: 2, Name: 'Ana', OpenCents: 0, Status: 'paid', Changed: 1 }), slipCharge({ ChargeID: 3, Name: 'Ivo', OpenCents: 2000, Changed: 1 })];
        const lines = familyChargeLines(ch, () => 'Članarina 01/2027', tr, f);
        assert.deepEqual(lines[0], ['Luka H. · Članarina 01/2027', formatEur(4500, 'hr'), false]);
        assert.deepEqual(lines[1], ['Ana H. · Članarina 01/2027', `${formatEur(4500, 'hr')} · plaćeno zasebno`, true]);
        assert.deepEqual(lines[2], ['Ivo H. · Članarina 01/2027', `${formatEur(4500, 'hr')} · promijenjeno, otvoreno ${formatEur(2000, 'hr')}`, true]);
        assert.equal(remakeShown('changed', ch), true);
        assert.equal(remakeShown('changed', [ch[0], ch[1]]), false, 'one open left: no family slip (118184)');
        assert.equal(remakeShown('open', ch), false);
    });
    it('the file\'s name keeps the reference\'s digits', () => {
        assert.equal(familyFileName(slip(), 'pdf'), 'Zajednicka-uplatnica-0-202701-100045.pdf');
        assert.equal(familyFileName(slip(), 'png'), 'Zajednicka-uplatnica-0-202701-100045.png');
    });
    it('every key it names is in HR and EN', () => {
        const keys = ['familySlip.title', 'familySlip.rowLine', 'familySlip.failed', 'familySlip.question', 'familySlip.clubQuestion', 'familySlip.openCharges',
            'familySlip.make', 'familySlip.makeSum', 'familySlip.pickTwo', 'familySlip.pickMax', 'familySlip.due', 'familySlip.charges', 'familySlip.remake',
            'familySlip.noneTitle', 'familySlip.noneLine', 'familySlip.paidAlone', 'familySlip.changedAlone', ...FAMILY_SLIP_WHAT_IS.map((k) => k.replace(/^app:/, ''))];
        for (const k of keys) for (const set of [HR, EN]) assert.equal(typeof lookup(set, k), 'string', k);
    });
});

describe('familySlipView: the sources', () => {
    const src = code('screens/FamilySlipScreen/index.tsx');
    it('one make and one remake call; no question asked by alert; the blocks', () => {
        assert.equal(src.match(/svc\.slipMake\(/g)?.length, 1);
        assert.equal(src.match(/svc\.slipRemake\(/g)?.length, 1);
        for (const call of src.match(/appAlert\([^;]*\);/g) ?? []) assert.match(call, /appAlert\(t\('familySlip\.title'\), t\('slip\.share(Unavailable|Failed)'\)\)/);
        for (const gone of ['TouchableOpacity', 'Switch', 'Alert.alert', 'fontSize', 'height:']) assert.ok(!src.includes(gone), gone);
        assert.match(src, /<WhatIsRow name="familySlip\.title" texts=\{FAMILY_SLIP_WHAT_IS\}/);
        for (const id of ['family-slip-make', 'family-slip-remake', 'family-slip-none']) assert.ok(src.includes(id), id);
    });
    it('Članarine\'s row opens it, AppContent pushes it, and its addresses come before /clanarine/:id', () => {
        const fees = code('screens/FeesScreen/index.tsx');
        assert.match(fees, /familyRowShown\(members\) \? \([^]*?onPress=\{onOpenFamilySlip\} testID="fees-family-slip"/);
        assert.match(code('App.tsx'), /onOpenFamilySlip=\{\(\) => pushScreen\(\{ screen: 'familySlip' \}\)\}/);
        const routes = code('navigation/webRoutes.ts');
        assert.ok(routes.indexOf("'/clanarine/zajednicka'") > 0 && routes.indexOf("'/clanarine/zajednicka'") < routes.indexOf("'/clanarine/:id'"));
    });
});
