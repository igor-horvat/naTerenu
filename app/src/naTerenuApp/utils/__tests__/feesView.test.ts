import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { formatIban } from '@library/services/clubsService';
import { formatCents, formatEur, formatReference, type Charge, type LedgerLine, type MemberPayment, type MyFeesMember, type MyMemberFees } from '@library/services/feesService';
import type { SlipCopy, SlipShown, SlipState } from '@library/services/slipsService';
import {
    COPIED_MS, FEES_MEMBER_WHAT_IS, FEES_WHAT_IS, FEE_STATE_WORD, FEE_TONE, SLIP_STATE_KEY, SLIP_WHAT_IS, chargeOpens, chargeRow, feesMore, leftCents, ledgerLineView,
    memberAnswer, memberRowView, openCharges, otherChargeLine, otherCharges, payDataRows, paymentView, slipAnswer, slipCopyRows, slipDeadAnswer, slipFileName,
    slipShownState, type Fmt,
} from '../feesView';

/**
 * Task 58 (docs/LAYOUT-ONE-HAND.md §2 "Članarine, Uplatnica, Privole", §4, §6 21, Appendix A.20 items 196–207): Članarine i uplate and
 * Uplatnica as utils/feesView.ts works them out, held against THE OLD SCREENS (2026-12-09, copied below where they had a rule): the
 * list's words, the member's answer and state, what is open and what is not, where a charge goes (a reference = its Uplatnica, as
 * "Plati" was; none = its pay data), Više where today's sections showed, the pay box's values and THE SLIP'S FIVE VALUES EXACTLY,
 * the dead slip's words, the file's name. And the sources: the testIDs the UI scripts drive, the reads as before, the blocks only.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const raw = (rel: string) => readFileSync(join(root, rel), 'utf8');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${lang}.json`), 'utf8'));
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const HR = locale('HR');
const EN = locale('EN');
const trOf = (set: Record<string, unknown>) => (key: string, vars?: Record<string, unknown>): string => {
    const v = lookup(set, key.replace(/^app:/, ''));
    return typeof v === 'string' ? v.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(vars?.[n] ?? `{{${n}}}`)) : key;
};
const tr = trOf(HR);
const f: Fmt = { money: (c) => formatEur(c, 'hr'), day: (v) => (v ? `${Number(v.slice(8, 10))}. ${Number(v.slice(5, 7))}. ${v.slice(0, 4)}.` : '') };

const member = (over: Partial<MyFeesMember> = {}): MyFeesMember => ({
    MemberID: 5, ClubID: 1, ClubName: 'NK Primjer', Name: 'Luka', Surname: 'Horvat', Level: 'full', OpenCount: 2, OpenCents: 5500, NextDue: '2026-12-15',
    BalanceCents: 5500, OverdueCents: 2000, FeeState: 'bad', ...over,
});
const charge = (over: Partial<Charge> = {}): Charge => ({
    ChargeID: 7, Kind: 'fee', PlanName: 'Trenarina U11', Period: '202612', BaseCents: 3500, DiscountCents: 0, AmountCents: 3500, PaidCents: 0, DueDate: '2026-12-15',
    EntryDate: '2026-12-01', Model: 'HR01', Reference: '5-202612-11', Status: 'open', Overdue: 0, ...over,
});

// ── the old screens' rules, copied (screens/FeesScreen and screens/SlipScreen before task 58) ────────────────────────────
const oldListLine = (m: MyFeesMember, t: typeof tr) => `${m.ClubName}${m.Level === 'own' ? ` · ${t('fees.me')}` : m.Level === 'helper' ? ` · ${t('fees.asPayer')}` : ''}`;
const oldListWords = (m: MyFeesMember, t: typeof tr): string[] => (Number(m.OpenCount) > 0
    ? [t('fees.openLine', { amount: f.money(m.OpenCents) }), m.FeeState !== 'ok' ? t('fees.overdueLine', { amount: f.money(m.OverdueCents) }) : t('fees.nextDue', { date: f.day(m.NextDue) })]
    : [Number(m.BalanceCents) < 0 ? t('fees.inCredit', { amount: f.money(-Number(m.BalanceCents)) }) : t('fees.settled')]);
const oldBalance = (b: number, t: typeof tr) => (b > 0 ? t('fees.balanceOwes', { amount: f.money(b) }) : b < 0 ? t('fees.inCredit', { amount: f.money(-b) }) : t('fees.settled'));
const oldOpen = (cs: Charge[]) => cs.filter((c) => (c.Status === 'open' || c.Status === 'partly') && c.Kind !== 'opening_credit');
const oldCopy = (copy: SlipCopy, t: typeof tr) => ([
    ['recipient', t('slip.recipient'), copy.Recipient, copy.Recipient],
    ['iban', 'IBAN', copy.Iban, formatIban(copy.Iban)],
    ['reference', t('slip.reference'), copy.ModelReference, copy.ModelReference],
    ['amount', t('slip.amount'), copy.Amount, `${copy.Amount} €`],
    ['description', t('slip.description'), copy.Description, copy.Description],
] as const);
const oldDead = (slip: { State: SlipState }, copy: unknown, barcode: unknown): SlipState | null =>
    (slip.State !== 'open' || !copy || !barcode ? (slip.State === 'open' ? 'none' : slip.State) : null);
const oldName = (slip: Pick<SlipShown, 'Member' | 'Period'>, kind: string) =>
    `Uplatnica-${String(slip.Member ?? '').replace(/[^A-Za-z0-9]+/g, '-').replace(/-+$/, '')}-${String(slip.Period ?? '').slice(4, 6)}-${String(slip.Period ?? '').slice(0, 4)}.${kind}`;

describe('Članarine i uplate: the list (A 196, 197)', () => {
    it('each member a row with the old card\'s words: open and overdue, open and on time, settled, in credit', () => {
        const cases = [
            member(), member({ FeeState: 'warn', OverdueCents: 1500 }), member({ FeeState: 'ok', OverdueCents: 0 }),
            member({ OpenCount: 0, OpenCents: 0, BalanceCents: 0, FeeState: 'ok' }), member({ OpenCount: 0, OpenCents: 0, BalanceCents: -1000, FeeState: 'ok' }),
            member({ Level: 'own' }), member({ Level: 'helper' }),
        ];
        for (const t of [tr, trOf(EN)]) {
            for (const m of cases) {
                const r = memberRowView(m, t, f);
                assert.equal(r.title, 'Luka Horvat');
                assert.equal(r.line, oldListLine(m, t));
                assert.deepEqual([r.value, r.valueLine].filter(Boolean), oldListWords(m, t));
            }
        }
        assert.equal(memberRowView(member({ Level: 'helper' }), tr, f).line, 'NK Primjer · vi ste platitelj');
        assert.equal(memberRowView(member(), tr, f).value, 'Otvoreno: 55,00 €');
        assert.equal(memberRowView(member(), tr, f).valueLine, 'dospjelo 20,00 €');
    });

    it('colour with a word: overdue in the state\'s tone (the word "dospjelo" says it), settled good, on time none', () => {
        assert.equal(memberRowView(member(), tr, f).valueTone, 'bad');
        assert.equal(memberRowView(member({ FeeState: 'warn' }), tr, f).valueTone, 'warn');
        assert.equal(memberRowView(member({ FeeState: 'ok' }), tr, f).valueTone, null);
        assert.equal(memberRowView(member({ OpenCount: 0, BalanceCents: 0, FeeState: 'ok' }), tr, f).valueTone, 'good');
        assert.deepEqual(FEE_TONE, { ok: null, warn: 'warn', bad: 'bad' });
    });

    it('the lead goes to Što je ovo?; the footnote "Novac ide izravno na račun kluba" stays on the page (§4)', () => {
        assert.deepEqual([...FEES_WHAT_IS], ['app:fees.lead']);
        const screen = code('screens/FeesScreen/index.tsx');
        assert.match(screen, /<Text style=\{styles\.line\} testID="fees-footnote">\{t\('fees\.footnote'\)\}<\/Text>/);
        assert.match(tr('fees.footnote'), /^Novac ide izravno na račun kluba\./);
    });
});

describe('the member\'s page (A 198–202)', () => {
    it('the answer and the state\'s word, as the old card\'s', () => {
        for (const b of [5500, 0, -1000]) assert.equal(memberAnswer({ BalanceCents: b, OverdueCents: 0, FeeState: 'ok' }, tr, f).value, oldBalance(b, tr));
        assert.deepEqual(memberAnswer({ BalanceCents: 5500, OverdueCents: 2000, FeeState: 'bad' }, tr, f).state, { kind: 'bad', word: 'duguje dugo: 20,00 €' });
        assert.deepEqual(memberAnswer({ BalanceCents: 3500, OverdueCents: 3500, FeeState: 'warn' }, tr, f).state, { kind: 'warn', word: 'duguje: 35,00 €' });
        assert.equal(memberAnswer({ BalanceCents: 3500, OverdueCents: 0, FeeState: 'ok' }, tr, f).state, null);
        assert.equal(FEE_STATE_WORD.bad, 'app:fees.state.bad');
    });

    it('what is open and what is not, as before (an opening credit is never open)', () => {
        const cs = [
            charge({ ChargeID: 1 }), charge({ ChargeID: 2, Status: 'partly', PaidCents: 1000 }), charge({ ChargeID: 3, Status: 'paid' }),
            charge({ ChargeID: 4, Status: 'cancelled' }), charge({ ChargeID: 5, Kind: 'opening_credit', Status: 'open' }), charge({ ChargeID: 6, Status: 'written_off' }),
            charge({ ChargeID: 8, Kind: 'opening', Status: 'open' }),
        ];
        assert.deepEqual(openCharges(cs).map((c) => c.ChargeID), oldOpen(cs).map((c) => c.ChargeID));
        assert.deepEqual(otherCharges(cs).map((c) => c.ChargeID), cs.filter((c) => !oldOpen(cs).includes(c)).map((c) => c.ChargeID));
        assert.equal(leftCents(charge({ AmountCents: 3500, PaidCents: 1000 })), 2500);
    });

    it('an open charge is a row: the amount left its value, the due day its word (red when overdue), paid and discount its line', () => {
        const r = chargeRow(charge({ PaidCents: 1000, DiscountCents: 500, Overdue: 1 }), 'Trenarina U11 12/2026', tr, f);
        assert.deepEqual(r, {
            title: 'Trenarina U11 12/2026', line: 'plaćeno 10,00 € od 35,00 € · uračunat popust 5,00 €', value: '25,00 €', valueLine: 'dospjelo 15. 12. 2026.', valueTone: 'bad',
        });
        const on = chargeRow(charge(), 'X', tr, f);
        assert.equal(on.line, null);
        assert.equal(on.valueLine, 'dospijeva 15. 12. 2026.');
        assert.equal(on.valueTone, null);
    });

    it('a charge with a reference opens its Uplatnica (it was "Plati"); one without, its Podaci za uplatu (§6 21)', () => {
        assert.equal(chargeOpens(charge()), 'slip');
        assert.equal(chargeOpens(charge({ Reference: '' })), 'payData');
    });

    it('Više: Ostala terećenja and Uplate where their sections showed, Kartica always (its toggle always showed)', () => {
        const one = (cs: Charge[], payments: MemberPayment[] = []) => ({ charges: cs, payments });
        assert.deepEqual(feesMore(one([charge()])), ['card']);
        assert.deepEqual(feesMore(one([charge(), charge({ ChargeID: 9, Status: 'paid' })])), ['earlier', 'card']);
        const pay = { PaymentID: 1, Method: 'cash', AmountCents: 500, PaidOn: '2026-12-02', Status: 'active', ConfirmationNo: 2, ConfirmationYear: 2026, AllocatedCents: 500 } as MemberPayment;
        assert.deepEqual(feesMore(one([charge()], [pay])), ['payments', 'card']);
        assert.deepEqual(feesMore({ charges: [], payments: undefined } as unknown as Pick<MyMemberFees, 'charges' | 'payments'>), ['card']);
    });

    it('Podaci za uplatu: the pay box\'s values, each a copy row with the box\'s testIDs (IBAN shown in groups, copied raw)', () => {
        const fmt = { iban: formatIban, reference: formatReference, amount: (c: number) => formatCents(c, 'hr') };
        const rows = payDataRows({ Name: 'NOGOMETNI KLUB PRIMJER', Iban: 'HR2923600001102345678' }, charge({ Reference: '' }), tr, f, fmt);
        assert.deepEqual(rows.map((r) => [r.key, r.label, r.shown, r.value, r.testID]), [
            ['payee', 'Primatelj', 'NOGOMETNI KLUB PRIMJER', 'NOGOMETNI KLUB PRIMJER', 'fees-payee-7'],
            ['iban', 'IBAN', 'HR29 2360 0001 1023 4567 8', 'HR2923600001102345678', 'fees-iban-7'],
            ['amount', 'Iznos', '35,00 €', '35,00', 'fees-amount-7'],
        ]);
        const withRef = payDataRows(null, charge(), tr, f, fmt);
        assert.deepEqual(withRef.map((r) => [r.key, r.shown, r.testID]), [['reference', 'HR01 5-202612-11', 'fees-reference-7'], ['amount', '35,00 €', 'fees-amount-7']]);
        // the box's values as it showed them
        assert.equal(withRef[0].shown, formatReference('HR01', '5-202612-11'));
    });

    it('Ostala terećenja, Uplate and Kartica in words: a cancelled or undone line says so, the cash confirmation is a row', () => {
        assert.deepEqual(otherChargeLine(charge({ Status: 'cancelled' }), tr('fees.status.cancelled'), f), { line: 'stornirano · 15. 12. 2026.', amount: '35,00 €', cancelled: true });
        assert.equal(otherChargeLine(charge({ Kind: 'opening_credit', AmountCents: 1000 }), 'x', f).amount, '-10,00 €');
        const cash = { PaymentID: 3, Method: 'cash', AmountCents: 500, PaidOn: '2026-12-02', Status: 'active', ConfirmationNo: 2, ConfirmationYear: 2026, AllocatedCents: 500 } as MemberPayment;
        assert.deepEqual(paymentView(cash, '2/2026', tr, f), { title: 'Uplata u gotovini', line: '2. 12. 2026. · potvrda 2/2026', amount: '5,00 €', undone: false, pdf: true });
        const bank = { ...cash, Method: 'bank', ConfirmationNo: null, Status: 'undone' } as MemberPayment;
        assert.deepEqual(paymentView(bank, '', tr, f), { title: 'Uplata na račun', line: '2. 12. 2026. · poništeno', amount: '5,00 €', undone: true, pdf: false });
        const l = { EntryDate: '2026-11-15', EntryKind: 'charge', RefID: 1, PlanName: 'X', Period: '202611', DueDate: null, Status: 'cancelled', DebitCents: 3500, CreditCents: 0, BalanceCents: 0 } as LedgerLine;
        assert.deepEqual(ledgerLineView(l, tr, f), { line: '15. 11. 2026. · stornirano', amount: '35,00 €', balance: 'saldo 0,00 €', struck: true });
        assert.equal(ledgerLineView({ ...l, Status: 'open', CreditCents: 500, DebitCents: 0 }, tr, f).amount, '-5,00 €');
    });

    it('the hints go to Što je ovo?, the card\'s stale one corrected (payments show since task 14) and "Plati" no longer named', () => {
        assert.deepEqual([...FEES_MEMBER_WHAT_IS], ['app:fees.payHint', 'app:fees.payments.hint', 'app:fees.cardHint']);
        for (const set of [HR, EN]) {
            for (const k of [...FEES_WHAT_IS, ...FEES_MEMBER_WHAT_IS, ...SLIP_WHAT_IS]) assert.equal(typeof lookup(set, k.replace('app:', '')), 'string', k);
        }
        assert.match(HR.fees.cardHint, /Uplate s izvatka banke i u gotovini vide se ovdje/);
        assert.doesNotMatch(HR.fees.cardHint, /kad klub počne uvoziti/);
        assert.match(EN.fees.cardHint, /from the bank statement and in cash show here/);
        assert.doesNotMatch(`${HR.fees.payHint} ${EN.fees.payHint}`, /„Plati”|"Pay"/);
        assert.equal(HR.fees.plati, undefined);
    });
});

describe('Uplatnica (A 203–207)', () => {
    const copy: SlipCopy = {
        Iban: 'HR1210010051863000160', Model: 'HR01', Reference: '5-202612-11', ModelReference: 'HR01 5-202612-11', Amount: '35,00', Description: 'Trenarina U11 12/2026 Luka H.',
        Recipient: 'NOGOMETNI KLUB PRIMJER',
    };

    it('THE FIVE VALUES EXACTLY AS THE BARCODE CARRIES THEM, as the old copy buttons had them (IBAN shown in groups, copied raw)', () => {
        for (const t of [tr, trOf(EN)]) {
            assert.deepEqual(slipCopyRows(copy, t, formatIban).map((r) => [r.key, r.label, r.value, r.shown]), oldCopy(copy, t).map((x) => [...x]));
        }
        assert.deepEqual(slipCopyRows(copy, tr, formatIban).map((r) => r.testID), ['slip-copy-recipient', 'slip-copy-iban', 'slip-copy-reference', 'slip-copy-amount', 'slip-copy-description']);
        assert.equal(COPIED_MS, 2000);
    });

    it('a dead slip shows its state as the answer, in its words, as before', () => {
        const states: SlipState[] = ['open', 'replaced', 'cancelled', 'paid', 'written_off', 'unavailable', 'noAccount', 'none'];
        for (const st of states) {
            for (const [c, b] of [[copy, {}], [null, {}], [copy, null]] as const) {
                const now = slipShownState({ slip: { State: st }, copy: c, barcode: b });
                assert.equal(now === 'open' ? null : now, oldDead({ State: st }, c, b), `${st}`);
            }
        }
        for (const st of Object.keys(SLIP_STATE_KEY) as Array<keyof typeof SLIP_STATE_KEY>) {
            const d = slipDeadAnswer(st, 'NK Primjer', tr);
            assert.equal(d.word, tr(SLIP_STATE_KEY[st].title));
            assert.equal(d.body, tr(SLIP_STATE_KEY[st].body, { club: 'NK Primjer' }));
            assert.ok(!d.body.includes('{{'), st);
        }
        assert.equal(slipDeadAnswer('paid', 'X', tr).kind, 'good');
        assert.equal(slipDeadAnswer('noAccount', 'X', tr).kind, 'bad');
    });

    it('the answer: the amount left (32) and "Rok plaćanja: …" under it', () => {
        assert.deepEqual(slipAnswer({ OpenCents: 3000, DueDate: '2026-12-15' }, tr, f), { value: '30,00 €', line: 'Rok plaćanja: 15. 12. 2026.' });
        assert.equal(slipAnswer({ OpenCents: 3000 }, tr, f).line, null);
    });

    it('the shared file keeps its name', () => {
        for (const s of [{ Member: 'Luka H.', Period: '202612' }, { Member: 'Ana-Marija K.', Period: '202601' }, {}]) {
            assert.equal(slipFileName(s, 'pdf'), oldName(s, 'pdf'));
            assert.equal(slipFileName(s, 'png'), oldName(s, 'png'));
        }
        assert.equal(slipFileName({ Member: 'Luka H.', Period: '202612' }, 'pdf'), 'Uplatnica-Luka-H-12-2026.pdf');
    });
});

describe('the sources', () => {
    const fees = code('screens/FeesScreen/index.tsx');
    const slip = code('screens/SlipScreen/index.tsx');
    const app = code('App.tsx');

    it('Članarine: the same reads as before (on opening, a pull, club:changed fees, my own fees:changed), nothing else', () => {
        assert.equal((fees.match(/svc\.mineGet\(/g) ?? []).length, 1);
        assert.equal((fees.match(/svc\.mine\(\)/g) ?? []).length, 1);
        assert.match(fees, /realtime\.on\('club:changed', \(p\) => \{\s*if \(\(p as \{ What\?: string \} \| null\)\?\.What === 'fees'\) void load\(\);/);
        assert.match(fees, /realtime\.on\('fees:changed', \(\) => \{ void load\(\); \}\)/);
        assert.doesNotMatch(fees, /useOnTopAgain|setInterval/);
    });

    it('Uplatnica: the same read, the barcode drawn by SlipBarcode as wide as the app, the copies through the clipboard, both files shared', () => {
        assert.equal((slip.match(/svc\.mine\(chargeID\)/g) ?? []).length, 1);
        assert.match(slip, /<SlipBarcode barcode=\{view\.barcode\} width=\{barcodeWidth\} testID="slip-barcode" \/>/);
        assert.match(slip, /await Clipboard\.setStringAsync\(value\);/);
        assert.match(slip, /onCopy=\{\(\) => \{ void copy\(r\.key, r\.value\); \}\}/);
        assert.match(slip, /slipMinePdfPath\(chargeID, feesLang\(\)\) : slipMinePngPath\(chargeID\)/);
        assert.match(slip, /\{t\('slip\.footnote', \{ club: slip\.ClubName \}\)\}/);
        assert.match(slip, /\{t\('slip\.purpose', \{ code: slip\.Purpose \?\? 'OTHR' \}\)\}/);
    });

    it('the blocks only: no TouchableOpacity, Switch or literal font size; colour by its tone', () => {
        for (const [name, s] of [['fees', fees], ['slip', slip]] as const) {
            assert.doesNotMatch(s, /TouchableOpacity|\bSwitch\b|fontSize:/, name);
            assert.match(s, /<Page\b/, name);
        }
        assert.doesNotMatch(code('screens/FeesScreen/styles.ts'), /height:|minHeight/);
        assert.doesNotMatch(code('screens/SlipScreen/styles.ts'), /height:|minHeight/);
    });

    it('Podijeli PDF is the bottom button, Podijeli sliku barkoda a row under Više; the copy rows are rows', () => {
        assert.match(slip, /bottom=\{open \? \(\s*<BottomButton label=\{t\('slip\.sharePdf'\)\}[^\n]*testID="slip-share-pdf" \/>/);
        assert.match(slip, /<MoreGroup>\s*<Row title=\{t\('slip\.sharePng'\)\}[^]*?testID="slip-share-png" \/>\s*<\/MoreGroup>/);
        assert.match(slip, /<CopyRow key=\{r\.key\}[^]*?testID=\{r\.testID\} valueTestID=\{`\$\{r\.testID\}-value`\} \/>/);
        const row = code('components/CopyRow/index.tsx');
        assert.match(row, /<Row\b/);
        assert.match(row, /chevron=\{false\}/);
        assert.match(row, /valueTone=\{copied \? 'good' : null\}/);
    });

    it('the testIDs the UI scripts drive (e2eTask12ui, 13ui, 14ui) and the scripts\' new steps', () => {
        for (const id of ['fees-screen', 'fees-member-screen', 'fees-empty', 'fees-error', 'fees-balance', 'fees-state', 'fees-earlier-open', 'fees-payments-open', 'fees-card-toggle',
            'fees-earlier', 'fees-payments', 'fees-card', 'fees-none-open']) assert.ok(fees.includes(`"${id}"`), id);
        for (const id of ['fees-member-${', 'fees-charge-${', 'fees-plati-${', 'fees-earlier-${', 'fees-payment-${', 'fees-payment-pdf-${', 'fees-pay-${']) assert.ok(fees.includes(id), id);
        for (const id of ['slip-screen', 'slip-amount', 'slip-head', 'slip-barcode', 'slip-error', 'slip-share-pdf', 'slip-share-png']) assert.ok(slip.includes(`"${id}"`), id);
        assert.ok(slip.includes('`slip-state-${state}`'));
        assert.match(raw('../../../api/bin/e2eTask12ui.sh'), /\$\(c fees-plati-\$CLUKA\),\$\(w slip-copy-reference-value 20000\)/);
        assert.match(raw('../../../api/bin/e2eTask13ui.sh'), /\$\(tx slip-amount due\)/);
        assert.match(raw('../../../api/bin/e2eTask14ui.sh'), /\$\(c fees-earlier-open\),.*\$\(c fees-payments-open\)/);
    });

    it('the member\'s levels nest (Back, the swipe, Esc and VoiceOver\'s Z one level at a time); App hands both pages Što je ovo?', () => {
        assert.match(fees, /<SwipeBackWrapper parent=\{mainLevel\} onBack=\{back\}>\s*\{steps\.length > 0 \? nest\(0\) : null\}/);
        assert.match(app, /<FeesScreen[^]*?onOpenWhatIs=\{screenProps\.onOpenWhatIs\}\s*onOpenHelp=\{onOpenHelp\}/);
        assert.match(app, /<SlipScreen chargeID=\{s\.chargeID\} onClose=\{popScreen\} onOpenWhatIs=\{screenProps\.onOpenWhatIs\} onOpenHelp=\{onOpenHelp\} \/>/);
    });
});
