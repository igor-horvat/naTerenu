/**
 * Članarine i uplate and Uplatnica for one hand (task 58; docs/LAYOUT-ONE-HAND.md §2 "Članarine, Uplatnica, Privole", §4 "Money and
 * the law", §6 21, Appendix A.20 items 196–207), worked out here so the screens only draw it:
 *   * THE LIST (A 197): each member whose fees the API sends (own, a guardian's children, a helper only as the named payer) a row:
 *     the name, "NK Primjer · vi ste platitelj", "Otvoreno: 45,00 €" with "dospjelo 20,00 €" (its tone) or "Sve je podmireno.";
 *   * THE MEMBER'S PAGE (A 198–202): the answer "Ukupno za platiti: …" and the state's word ("duguje dugo: 30,00 €"); EACH OPEN
 *     CHARGE A ROW (the amount left its value, "dospjelo 15.11." its word) that opens the Uplatnica where it has a reference (today's
 *     "Plati") or its Podaci za uplatu page where it has none (§6 21: the pay box's data, each a Kopiraj row); Više: Ostala terećenja,
 *     Uplate, Kartica (n), each where today's section showed;
 *   * THE UPLATNICA (A 203–207): the answer (the amount left, "Rok plaćanja: …"), a dead slip's state in its words, the five values
 *     of "Podaci za plaćanje" as Kopiraj rows (exactly what the barcode carries; the IBAN shown in groups, copied raw), the file's
 *     name.
 * Nothing here decides who sees a fee or a slip: the API sends only what the person may see (117302 otherwise). The formatting the
 * screens own (money in the app's language, a day) comes in as `Fmt`; tested in utils/__tests__/feesView.test.ts.
 */
import type { Charge, FeeState, FeeStateAmounts, LedgerLine, MemberPayment, MyFeesMember, MyMemberFees } from '@library/services/feesService';
import type { SlipCopy, SlipShown, SlipState } from '@library/services/slipsService';
import type { ToneKind } from './tone';

/** i18next's `t`, as far as this file uses it. */
type Tr = (key: string, vars?: Record<string, unknown>) => string;
/** The screens' formatting: money in the app's language ("35,00 €"), a calendar day ("15. 11. 2026."). */
export interface Fmt {
    money: (cents: number | null | undefined) => string;
    day: (iso: string | null | undefined) => string;
}

/** A Row's words (components/Row): title, second line, value and its word under it, the value's tone. */
export interface RowWords {
    title: string;
    line: string | null;
    value: string | null;
    valueLine: string | null;
    valueTone: ToneKind | null;
}

/** A fee state's tone, as the roster's dot (utils/rosterView.ts): "duguje" amber, "duguje dugo" red; "u redu" none. */
export const FEE_TONE: Record<FeeState, ToneKind | null> = { ok: null, warn: 'warn', bad: 'bad' };
/** The state's word (spelled out so the code scan sees every key). */
export const FEE_STATE_WORD: Record<FeeState, string> = { ok: 'app:fees.state.ok', warn: 'app:fees.state.warn', bad: 'app:fees.state.bad' };

// ── Članarine i uplate: the list ─────────────────────────────────────────────────────────────────────────────────────────

/** "NK Primjer · ja" / "NK Primjer · vi ste platitelj" / "NK Primjer" (a guardian's child). */
export const memberLine = (m: Pick<MyFeesMember, 'ClubName' | 'Level'>, t: Tr): string =>
    `${m.ClubName}${m.Level === 'own' ? ` · ${t('app:fees.me')}` : m.Level === 'helper' ? ` · ${t('app:fees.asPayer')}` : ''}`;

/**
 * A member's row on the list (A 197), the old card's words: something open = "Otvoreno: 45,00 €" with "dospjelo 20,00 €" (in
 * the state's tone) or "sljedeće dospijeće 15.12."; nothing open = "Sve je podmireno." / "U pretplati: 10,00 €" (good).
 */
export function memberRowView(m: MyFeesMember, t: Tr, f: Fmt): RowWords {
    const title = `${m.Name} ${m.Surname ?? ''}`.trim();
    const line = memberLine(m, t);
    if (Number(m.OpenCount) > 0) {
        const late = m.FeeState !== 'ok';
        return {
            title, line,
            value: t('app:fees.openLine', { amount: f.money(m.OpenCents) }),
            valueLine: late ? t('app:fees.overdueLine', { amount: f.money(m.OverdueCents) }) : t('app:fees.nextDue', { date: f.day(m.NextDue) }),
            valueTone: late ? FEE_TONE[m.FeeState] ?? 'bad' : null,
        };
    }
    return {
        title, line,
        value: Number(m.BalanceCents) < 0 ? t('app:fees.inCredit', { amount: f.money(-Number(m.BalanceCents)) }) : t('app:fees.settled'),
        valueLine: null, valueTone: 'good',
    };
}

// ── the member's page ────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The page's answer (A 198): "Ukupno za platiti: 55,00 €" / "U pretplati: 10,00 €" / "Sve je podmireno.", and the state's word
 * and tone when something is overdue ("duguje dugo: 20,00 €"; it was red on pale red for both).
 */
export function memberAnswer(state: FeeStateAmounts, t: Tr, f: Fmt): { value: string; state: { kind: ToneKind; word: string } | null } {
    const b = Number(state.BalanceCents);
    const value = b > 0 ? t('app:fees.balanceOwes', { amount: f.money(b) }) : b < 0 ? t('app:fees.inCredit', { amount: f.money(-b) }) : t('app:fees.settled');
    const kind = FEE_TONE[state.FeeState];
    return { value, state: state.FeeState !== 'ok' && kind ? { kind, word: `${t(FEE_STATE_WORD[state.FeeState])}: ${f.money(state.OverdueCents)}` } : null };
}

/** What is open (as before: open or partly paid, never an opening credit) and everything else ("Ostala terećenja"). */
export const openCharges = (charges: readonly Charge[]): Charge[] => charges.filter((c) => (c.Status === 'open' || c.Status === 'partly') && c.Kind !== 'opening_credit');
export const otherCharges = (charges: readonly Charge[]): Charge[] => {
    const open = new Set(openCharges(charges).map((c) => c.ChargeID));
    return charges.filter((c) => !open.has(c.ChargeID));
};
/** The amount still to pay. */
export const leftCents = (c: Pick<Charge, 'AmountCents' | 'PaidCents'>): number => Number(c.AmountCents) - Number(c.PaidCents);

/** Where an open charge's row goes: its Uplatnica (it has a reference: today's "Plati"), else its Podaci za uplatu page. */
export const chargeOpens = (c: Pick<Charge, 'Reference'>): 'slip' | 'payData' => (c.Reference ? 'slip' : 'payData');

/**
 * An open charge's row (A 199): its title (the screen's `chargeTitle`), "plaćeno 10,00 € od 35,00 € · uračunat popust 5,00 €"
 * as its line, the amount left its value with "dospjelo 15.11." (red: the word says it) or "dospijeva 15.12." under it.
 */
export function chargeRow(c: Charge, title: string, t: Tr, f: Fmt): RowWords {
    const parts = [
        Number(c.PaidCents) > 0 ? t('app:fees.paidOf', { paid: f.money(c.PaidCents), amount: f.money(c.AmountCents) }) : null,
        Number(c.DiscountCents) > 0 ? t('app:fees.discount', { off: f.money(c.DiscountCents) }) : null,
    ].filter((x): x is string => !!x);
    const late = Number(c.Overdue) === 1;
    return {
        title,
        line: parts.length ? parts.join(' · ') : null,
        value: f.money(leftCents(c)),
        valueLine: late ? t('app:fees.wasDue', { date: f.day(c.DueDate) }) : t('app:fees.dueOn', { date: f.day(c.DueDate) }),
        valueTone: late ? 'bad' : null,
    };
}

/** "Više" on the member's page (A 201, 202): each where today's section showed -- the card's toggle always did. */
export type FeesMore = 'earlier' | 'payments' | 'card';
export function feesMore(one: Pick<MyMemberFees, 'charges' | 'payments'>): FeesMore[] {
    return [
        otherCharges(one.charges ?? []).length > 0 ? 'earlier' : null,
        (one.payments ?? []).length > 0 ? 'payments' : null,
        'card',
    ].filter((x): x is FeesMore => !!x);
}

/** A copy row (components/CopyRow): its label, what it shows, what it copies, its testIDs. */
export interface CopyRowView {
    key: string;
    label: string;
    shown: string;
    value: string;
    testID: string;
}

/**
 * Podaci za uplatu, a charge's pay data (A 200; §6 21: the page for a charge with no reference): the pay box's values, each a
 * Kopiraj row -- Primatelj and IBAN (shown in groups, copied raw) while the club has an account, the model and reference when
 * there is one, the amount left (copied as the number, without "€"). `fees-iban-<c>`, `fees-reference-<c>` as the box had them.
 */
export function payDataRows(
    payee: MyMemberFees['payee'], c: Charge, t: Tr, f: Fmt,
    fmt: { iban: (raw: string) => string; reference: (model: string, reference: string) => string; amount: (cents: number) => string },
): CopyRowView[] {
    const id = String(c.ChargeID);
    const ref = fmt.reference(c.Model, c.Reference);
    return [
        payee ? { key: 'payee', label: t('app:fees.payee'), shown: payee.Name, value: payee.Name, testID: `fees-payee-${id}` } : null,
        payee ? { key: 'iban', label: 'IBAN', shown: fmt.iban(payee.Iban), value: payee.Iban, testID: `fees-iban-${id}` } : null,
        ref ? { key: 'reference', label: t('app:fees.reference'), shown: ref, value: ref, testID: `fees-reference-${id}` } : null,
        { key: 'amount', label: t('app:fees.amount'), shown: f.money(leftCents(c)), value: fmt.amount(leftCents(c)), testID: `fees-amount-${id}` },
    ].filter((x): x is CopyRowView => !!x);
}

/** An other charge's words (A 201): "otvoreno · 15. 11. 2026." and the amount (an opening credit negative); cancelled says so. */
export function otherChargeLine(c: Charge, statusWord: string, f: Fmt): { line: string; amount: string; cancelled: boolean } {
    return {
        line: `${statusWord} · ${f.day(c.DueDate)}`,
        amount: c.Kind === 'opening_credit' ? `-${f.money(c.AmountCents)}` : f.money(c.AmountCents),
        cancelled: c.Status === 'cancelled',
    };
}

/**
 * A payment's words (A 201, task 14): "Uplata u gotovini" / "Uplata na račun", "12. 11. 2026. · poništeno · potvrda 2/2026",
 * the amount; a cash one with its confirmation's number has its "Potvrda o uplati (PDF)" row.
 */
export function paymentView(p: MemberPayment, number: string, t: Tr, f: Fmt): { title: string; line: string; amount: string; undone: boolean; pdf: boolean } {
    const cashNo = p.Method === 'cash' && !!p.ConfirmationNo;
    return {
        title: p.Method === 'cash' ? t('app:fees.paymentCash') : t('app:fees.paymentBank'),
        line: [f.day(p.PaidOn), p.Status === 'undone' ? t('app:fees.payments.undone') : null, cashNo ? t('app:fees.payments.confirmation', { no: number }) : null]
            .filter(Boolean).join(' · '),
        amount: f.money(p.AmountCents),
        undone: p.Status === 'undone',
        pdf: cashNo,
    };
}

/** A line of the card (A 202): the day, the amount (a credit negative), "saldo 55,00 €"; struck lines (cancelled, undone) say so. */
export function ledgerLineView(l: LedgerLine, t: Tr, f: Fmt): { line: string; amount: string; balance: string; struck: boolean } {
    const struck = l.Status === 'cancelled' || l.Status === 'undone';
    return {
        line: [f.day(l.EntryDate), struck ? (l.Status === 'undone' ? t('app:fees.payments.undone') : t('app:fees.status.cancelled')) : null].filter(Boolean).join(' · '),
        amount: Number(l.CreditCents) > 0 ? `-${f.money(l.CreditCents)}` : f.money(l.DebitCents),
        balance: t('app:fees.balanceAfter', { amount: f.money(l.BalanceCents) }),
        struck,
    };
}

/** The list's Što je ovo? (its lead; the footnote "Novac ide izravno na račun kluba…" stays on the page: §4). */
export const FEES_WHAT_IS: readonly string[] = ['app:fees.lead'];
/** The member's page's Što je ovo?: how to pay, the payments' and the card's hints (corrected: the payments show since task 14). */
export const FEES_MEMBER_WHAT_IS: readonly string[] = ['app:fees.payHint', 'app:fees.payments.hint', 'app:fees.cardHint'];

// ── Uplatnica ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A dead slip's words (spelled out so the code scan sees every key). */
export const SLIP_STATE_KEY: Record<Exclude<SlipState, 'open'>, { title: string; body: string }> = {
    paid: { title: 'app:slip.state.paid.title', body: 'app:slip.state.paid.body' },
    cancelled: { title: 'app:slip.state.cancelled.title', body: 'app:slip.state.cancelled.body' },
    replaced: { title: 'app:slip.state.replaced.title', body: 'app:slip.state.replaced.body' },
    written_off: { title: 'app:slip.state.written_off.title', body: 'app:slip.state.written_off.body' },
    unavailable: { title: 'app:slip.state.unavailable.title', body: 'app:slip.state.unavailable.body' },
    noAccount: { title: 'app:slip.state.noAccount.title', body: 'app:slip.state.noAccount.body' },
    none: { title: 'app:slip.state.none.title', body: 'app:slip.state.none.body' },
};

/** What the page shows: the slip to pay (open, with its data and barcode), or the state (an open slip missing either is "none"). */
export const slipShownState = (v: { slip: Pick<SlipShown, 'State'>; copy: SlipCopy | null; barcode: unknown }): SlipState =>
    (v.slip.State !== 'open' ? v.slip.State : !v.copy || !v.barcode ? 'none' : 'open');

/** A dead slip's answer (A 203): its state as the page's answer, the sentence under it, in the state's tone (paid good). */
export function slipDeadAnswer(state: Exclude<SlipState, 'open'>, club: string, t: Tr): { word: string; body: string; kind: ToneKind } {
    const k = SLIP_STATE_KEY[state];
    return { word: t(k.title), body: t(k.body, { club }), kind: state === 'paid' ? 'good' : state === 'cancelled' || state === 'written_off' || state === 'replaced' ? 'notice' : 'bad' };
}

/** The answer of an open slip (A 204): the amount left (32) and "Rok plaćanja: 15. prosinca 2026." under it. */
export const slipAnswer = (slip: Pick<SlipShown, 'OpenCents' | 'DueDate'>, t: Tr, f: Fmt): { value: string; line: string | null } => ({
    value: f.money(slip.OpenCents),
    line: slip.DueDate ? t('app:slip.due', { date: f.day(slip.DueDate) }) : null,
});

/**
 * "Podaci za plaćanje" (A 206): the five values exactly as the barcode carries them -- Primatelj, IBAN (shown in groups of four,
 * copied raw), Model i poziv na broj, Iznos ("35,00", shown with "€"), Opis plaćanja -- `slip-copy-<key>` on each row.
 */
export function slipCopyRows(copy: SlipCopy, t: Tr, iban: (raw: string) => string): CopyRowView[] {
    return ([
        ['recipient', t('app:slip.recipient'), copy.Recipient, copy.Recipient],
        ['iban', 'IBAN', copy.Iban, iban(copy.Iban)],
        ['reference', t('app:slip.reference'), copy.ModelReference, copy.ModelReference],
        ['amount', t('app:slip.amount'), copy.Amount, `${copy.Amount} €`],
        ['description', t('app:slip.description'), copy.Description, copy.Description],
    ] as const).map(([key, label, value, shown]) => ({ key, label, value, shown, testID: `slip-copy-${key}` }));
}

/** How long "Kopirano" stays on a copy row (as the old button's). */
export const COPIED_MS = 2000;

/** The shared file's name, as before: "Uplatnica-Luka-H-11-2026.pdf" / ".png". */
export const slipFileName = (slip: Pick<SlipShown, 'Member' | 'Period'>, kind: 'pdf' | 'png'): string =>
    `Uplatnica-${String(slip.Member ?? '').replace(/[^A-Za-z0-9]+/g, '-').replace(/-+$/, '')}-${String(slip.Period ?? '').slice(4, 6)}-${String(slip.Period ?? '').slice(0, 4)}.${kind}`;

/** The slip's Što je ovo?: the barcode's hint (the footnote "Novac ide izravno na račun kluba …" stays on the page: §4). */
export const SLIP_WHAT_IS: readonly string[] = ['app:slip.scanHint'];
