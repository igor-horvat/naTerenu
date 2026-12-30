import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { formatEur, parseEurToCents, type Charge } from '@library/services/feesService';
import type { CashAnswer } from '@library/services/statementsService';
import {
    CASH_WHAT_IS, cashAmountRow, cashAnswer, cashBody, cashCents, cashChargeLine, cashConfirmationNo, cashDoneAnswer, cashFileName, cashLeft,
    cashMemberLine, cashOpenCharges, cashPayerValue, cashPickedSum, cashSendLabel, cashSendReason, cashValid, type CashFmt,
} from '../cashView';

/**
 * Task 62 (docs/LAYOUT-ONE-HAND.md §2 "The board's money", §4, §6 9 and 24, Appendix A.29 items 268–270): Naplata u gotovini as
 * utils/cashView.ts works it out, held against THE OLD SCREEN (screens/KlubCashScreen before task 62, its rules copied below):
 * the charges it offered, the amount it recorded, THE BODY IT SENT (on 3 000 random forms), the sentence it said when there was
 * nothing to record, the done card's words, the file's name; and the sources: one page, the club bar, switch rows, the typed
 * rows' pages, the bottom button, the one `svc.cash` call, the testIDs `api/bin/e2eTask14ui.sh` drives.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${lang}.json`), 'utf8'));
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const HR = locale('HR');
const EN = locale('EN');
const trOf = (set: Record<string, unknown>) => (key: string, vars?: Record<string, unknown>): string => {
    const v = lookup(set, key.replace(/^app:/, ''));
    return typeof v === 'string' ? v.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(vars?.[n] ?? `{{${n}}}`)) : key;
};
const tr = trOf(HR);
const f: CashFmt = { money: (c) => formatEur(c, 'hr'), day: (v) => (v ? `${Number(v.slice(8, 10))}. ${Number(v.slice(5, 7))}. ${v.slice(0, 4)}.` : '') };

const charge = (over: Partial<Charge> = {}): Charge => ({
    ChargeID: 1, Kind: 'fee', PlanName: 'Članarina', Period: '202611', BaseCents: 3000, DiscountCents: 0, AmountCents: 3000, PaidCents: 0,
    DueDate: '2026-11-15', EntryDate: '2026-11-01', Model: 'HR00', Reference: '1-1', Status: 'open', Overdue: 0, ...over,
} as Charge);

// ── THE OLD SCREEN's rules (2026-12-09, before task 62), copied as they were ──────────────────────────────────────────────────
const oldOpen = (charges: Charge[]): Charge[] => charges.filter((c) => (c.Status === 'open' || c.Status === 'partly') && c.Kind !== 'opening_credit');
const oldRecord = (charges: Charge[], picked: Record<number, boolean>, amount: string, payer: string) => {
    const open = oldOpen(charges);
    const rest = (c: Charge): number => Number(c.AmountCents) - Number(c.PaidCents);
    const pickedSum = open.filter((c) => picked[c.ChargeID]).reduce((s, c) => s + rest(c), 0);
    const cents = amount.trim() === '' ? (pickedSum > 0 ? pickedSum : null) : parseEurToCents(amount);
    if (cents === null || cents <= 0) return { error: 'app:cash.amountWrong' };
    let left = cents;
    const allocations: Array<{ ChargeID: number; AmountCents: number }> = [];
    for (const c of open.filter((x) => picked[x.ChargeID])) {
        const part = Math.min(left, rest(c));
        if (part > 0) { allocations.push({ ChargeID: c.ChargeID, AmountCents: part }); left -= part; }
    }
    return { body: { AmountCents: cents, Allocations: allocations, PayerName: payer.trim() } };
};

/** A small seeded random, so a failure can be run again. */
const rng = (seed: number) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const AMOUNTS = ['', '  ', '12', '12,5', '12,50', '1.234,56', '1234.56', 'abc', '0', '0,00', '-5', '3.5', ' 7 € ', '45,999', '100000', '0,01', ',5'];
const PAYERS = ['', '  ', 'Tomo Horvatić', '  Marta  ', 'x'.repeat(140)];
const STATUSES = ['open', 'partly', 'paid', 'cancelled', 'written_off'] as const;
const KINDS = ['fee', 'opening', 'opening_credit', 'other'] as const;
const randomForm = (r: () => number) => {
    const n = Math.floor(r() * 6);
    const charges = Array.from({ length: n }, (_, i) => {
        const amount = 100 + Math.floor(r() * 9000);
        return charge({
            ChargeID: 10 + i, AmountCents: amount, PaidCents: Math.floor(r() * amount),
            Status: STATUSES[Math.floor(r() * STATUSES.length)], Kind: KINDS[Math.floor(r() * KINDS.length)] as Charge['Kind'],
        });
    });
    const picked: Record<number, boolean> = {};
    for (const c of charges) if (r() < 0.5) picked[c.ChargeID] = r() < 0.85;
    return { charges, picked, amount: AMOUNTS[Math.floor(r() * AMOUNTS.length)], payer: PAYERS[Math.floor(r() * PAYERS.length)] };
};

describe('Naplata u gotovini: what it pays and what it sends (A 270)', () => {
    it('offers the charges the old screen offered: open or partly paid, never the opening credit, in the API\'s order', () => {
        const all = [
            charge({ ChargeID: 1 }), charge({ ChargeID: 2, Status: 'partly', PaidCents: 1000 }), charge({ ChargeID: 3, Status: 'paid' }),
            charge({ ChargeID: 4, Kind: 'opening_credit' as Charge['Kind'] }), charge({ ChargeID: 5, Kind: 'opening' as Charge['Kind'] }),
            charge({ ChargeID: 6, Status: 'cancelled' }),
        ];
        assert.deepEqual(cashOpenCharges(all).map((c) => c.ChargeID), [1, 2, 5]);
        assert.deepEqual(cashOpenCharges(all), oldOpen(all));
        assert.deepEqual(cashOpenCharges(null), []);
        assert.equal(cashLeft(all[1]), 2000);
    });

    it('THE BODY SENT = the old screen\'s, byte for byte, on 3 000 random forms (and refused exactly where it refused)', () => {
        const r = rng(62);
        let sent = 0;
        for (let i = 0; i < 3000; i++) {
            const x = randomForm(r);
            const open = cashOpenCharges(x.charges);
            const mine = cashBody(open, x.picked, x.amount, x.payer);
            const old = oldRecord(x.charges, x.picked, x.amount, x.payer);
            if ('error' in old) {
                assert.deepEqual(mine, { ok: false, reason: old.error }, JSON.stringify(x));
            } else {
                assert.equal(mine.ok, true, JSON.stringify(x));
                if (mine.ok) assert.equal(JSON.stringify(mine.body), JSON.stringify(old.body), JSON.stringify(x));
                sent++;
            }
            // The bottom button is off exactly when nothing would be sent, with the old sentence.
            const sum = cashPickedSum(open, x.picked);
            assert.equal(cashSendReason(x.amount, sum), 'error' in old ? 'app:cash.amountWrong' : null);
            assert.equal(cashValid(x.amount, sum), 'error' in old ? null : (old as { body: { AmountCents: number } }).body.AmountCents);
        }
        assert.ok(sent > 500 && sent < 2900, `both ways were tried (${String(sent)} sent)`);
    });

    it('a blank amount records the picked sum; a typed one wins; nothing picked and nothing typed records nothing', () => {
        const open = [charge({ ChargeID: 1, AmountCents: 3000 }), charge({ ChargeID: 2, AmountCents: 2000, PaidCents: 500 })];
        assert.equal(cashCents('', cashPickedSum(open, { 1: true, 2: true })), 4500);
        assert.equal(cashCents('10,00', 4500), 1000);
        assert.equal(cashCents('', 0), null);
        const b = cashBody(open, { 1: true, 2: true }, '40,00', ' Tomo ');
        assert.deepEqual(b, { ok: true, body: { AmountCents: 4000, Allocations: [{ ChargeID: 1, AmountCents: 3000 }, { ChargeID: 2, AmountCents: 1000 }], PayerName: 'Tomo' } });
        // a typed amount with nothing picked: no allocations (the API pays the oldest first, the rest a credit)
        assert.deepEqual(cashBody(open, {}, '5', ''), { ok: true, body: { AmountCents: 500, Allocations: [], PayerName: '' } });
    });
});

describe('Naplata u gotovini: its words (A 268–270)', () => {
    it('the answer "Upisujete: 45,00 €" (0,00 € with nothing to record), the member\'s line with the number and the credit', () => {
        assert.equal(cashAnswer('', 4500, tr, f), 'Upisujete: 45,00 €');
        assert.equal(cashAnswer('12,5', 4500, tr, f), 'Upisujete: 12,50 €');
        assert.equal(cashAnswer('abc', 4500, tr, f), 'Upisujete: 0,00 €');
        assert.equal(cashMemberLine('Luka Horvat', 5, 0, tr, f), 'Luka Horvat · članski broj 5');
        assert.equal(cashMemberLine('Luka Horvat', 5, 500, tr, f), 'Luka Horvat · članski broj 5 · pretplata 5,00 €');
    });

    it('a charge\'s line is the old one: what is left and the due day', () => {
        assert.equal(cashChargeLine(charge({ AmountCents: 3500, PaidCents: 500, DueDate: '2026-11-15' }), f), '30,00 € · 15. 11. 2026.');
    });

    it('the Iznos row: the picked sum with "zbroj odabranih" while blank, the typed amount as money, typed words as typed', () => {
        assert.deepEqual(cashAmountRow('', 4500, tr, f), { value: '45,00 €', line: 'zbroj odabranih' });
        assert.deepEqual(cashAmountRow('', 0, tr, f), { value: null, line: 'zbroj odabranih' });
        assert.deepEqual(cashAmountRow(' 12,5 ', 4500, tr, f), { value: '12,50 €', line: null });
        assert.deepEqual(cashAmountRow('abc', 4500, tr, f), { value: 'abc', line: null });
        assert.equal(cashPayerValue('  ', tr), 'neobavezno');
        assert.equal(cashPayerValue(' Tomo ', tr), 'Tomo');
    });

    it('the bottom button says the amount it records ("Upiši uplatu · 45,00 €"), the old words while there is none', () => {
        assert.equal(cashSendLabel('', 4500, tr, f), 'Upiši uplatu · 45,00 €');
        assert.equal(cashSendLabel('', 0, tr, f), 'Upiši uplatu');
        assert.equal(tr(cashSendReason('', 0) ?? ''), 'Upišite iznos veći od nule (ili odaberite terećenja).');
    });

    it('the done state: the confirmation\'s number and amount, mailed or not, in the old words; the old file name', () => {
        const done: CashAnswer = { PaymentID: 9, ClubID: 1, MemberID: 5, AmountCents: 4500, PaidOn: '2026-12-09', ConfirmationNo: 12, ConfirmationYear: 2026, AllocatedCents: 4500, Mailed: 2 };
        assert.deepEqual(cashDoneAnswer(done, tr, f), { word: 'Upisano 45,00 €, potvrda br. 12/2026.', line: 'Potvrda je poslana platiteljima: 2.' });
        assert.equal(cashDoneAnswer({ ...done, Mailed: 0 }, tr, f).line, 'Potvrda nije poslana e-poštom (klub u pripremi ili član nema platitelja).');
        assert.equal(cashConfirmationNo(done), '12/2026');
        assert.equal(cashFileName(done), 'Potvrda-o-uplati-12-2026.pdf');
    });

    it('the old footnote is Što je ovo?\'s text; every key here is in HR and EN', () => {
        assert.deepEqual(CASH_WHAT_IS, ['app:cash.hint']);
        for (const k of ['answer', 'amountRow', 'amountBlank', 'amountQuestion', 'optional', 'sendAmount', 'again', 'hint', 'done', 'mailed', 'notMailed',
            'share', 'send', 'sending', 'amount', 'payer', 'payerPlaceholder', 'charges', 'nothingOpen', 'notYours', 'memberNo', 'credit', 'amountWrong']) {
            assert.equal(typeof lookup(HR, `cash.${k}`), 'string', `HR cash.${k}`);
            assert.equal(typeof lookup(EN, `cash.${k}`), 'string', `EN cash.${k}`);
        }
    });
});

describe('Naplata u gotovini: the screen\'s source', () => {
    const src = code('screens/KlubCashScreen/index.tsx');
    const styles = code('screens/KlubCashScreen/styles.ts');

    it('one page on the blocks: the club bar, switch rows, typed rows → their pages, the bottom button; no old controls or sizes', () => {
        assert.match(src, /header=\{<>\{header\(onClose\)\}<KlubBar \/><\/>\}/);
        assert.match(src, /toggle=\{\{ on: !!picked\[c\.ChargeID\]/);
        assert.match(src, /setLevels\(\['amount'\]\)/);
        assert.match(src, /setLevels\(\['payer'\]\)/);
        assert.match(src, /<SwipeBackWrapper parent=\{mainLevel\} onBack=\{back\}>/);
        assert.match(src, /keyboardType="decimal-pad"/);
        assert.match(src, /<WhatIsRow name="cash\.title" texts=\{CASH_WHAT_IS\}/);
        for (const gone of ['TouchableOpacity', 'Switch', 'ScrollView', 'ChildrenScreen/styles', 'fontSize', 'height:']) assert.ok(!src.includes(gone), gone);
        assert.ok(!/height\s*:/.test(styles), 'no height in the sheet');
        assert.match(styles, /FONTS\./);
    });

    it('sends through ONE `svc.cash` with `cashBody`, unasked (§6 24); appAlert only reports (the share)', () => {
        assert.equal(src.match(/svc\.cash\(/g)?.length, 1);
        assert.match(src, /const b = cashBody\(open, picked, amount, payer\);[^]*?svc\.cash\(memberID, b\.body\)/);
        assert.ok(!/<Ask\b/.test(src), 'recording cash stays unasked');
        for (const call of src.match(/appAlert\([^;]*\);/g) ?? []) assert.match(call, /appAlert\(t\('cash\.title'\), t\('cash\.share(Unavailable|Failed)'\)\)/);
    });

    it('the done state is the answer with Gotovo · Podijeli potvrdu (PDF) at the bottom (busy while it shares)', () => {
        assert.match(src, /<BottomButton label=\{t\('cash\.share'\)\} busy=\{sharing\}[^]*?testID="klub-cash-share"[^]*?beside=\{\{ label: t\('whatIs\.done'\), look: 'secondary', onPress: onClose/);
        assert.match(src, /<View testID="klub-cash-done">\s*<PageAnswer tone=\{\{ kind: 'good', word: a\.word \}\} line=\{a\.line\} \/>/);
    });

    it('the testIDs e2eTask14ui drives are on the screen, and the script walks the typed rows\' pages', () => {
        const script = readFileSync(join(root, '..', '..', '..', 'api', 'bin', 'e2eTask14ui.sh'), 'utf8');
        for (const id of ['klub-cash-screen', 'klub-cash-amount-row', 'klub-cash-amount', 'klub-cash-amount-done', 'klub-cash-payer-row', 'klub-cash-payer',
            'klub-cash-payer-done', 'klub-cash-send', 'klub-cash-done', 'klub-cash-share']) {
            assert.ok(src.includes(`'${id}'`) || src.includes(`"${id}"`), `screen: ${id}`);
            assert.ok(script.includes(` ${id}`) || script.includes(`(c ${id})`) || script.includes(`$(w ${id}`) || script.includes(`$(c ${id}`) || script.includes(`$(f ${id}`), `script: ${id}`);
        }
        assert.match(script, /\$\(c klub-cash-amount-row\),\$\(w klub-cash-amount 10000\),\$\(f klub-cash-amount '2,00'\),\$\(c klub-cash-amount-done\)/);
    });

    it('AppContent hands it Što je ovo? and the help', () => {
        const app = code('App.tsx');
        // task 77: and Naplata za cijelu obitelj (its row on the page)
        assert.match(app, /<KlubCashScreen memberID=\{s\.memberID\} onClose=\{popScreen\} onOpenFamily=\{\(memberID\) => pushScreen\(\{ screen: 'klubCashFamily', memberID \}\)\}\s+onOpenWhatIs=\{screenProps\.onOpenWhatIs\} onOpenHelp=\{onOpenHelp\} \/>/);
    });
});
