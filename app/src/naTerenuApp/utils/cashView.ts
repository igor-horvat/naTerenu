/**
 * Naplata u gotovini for one hand (task 62; docs/LAYOUT-ONE-HAND.md §2 "The board's money", §4 "Money and the law", §6 9 and 24,
 * Appendix A.29 items 268–270), worked out here so screens/KlubCashScreen only draws it:
 *   * ONE PAGE (the treasurer's money step, so no steps): the answer "Upisujete: 45,00 €" (the picked sum, or the typed amount),
 *     the member as its line ("Luka Horvat · članski broj 12 · pretplata 5,00 €"); **Što se plaća**: each open charge a switch
 *     row ("Članarina studeni" · "30,00 € · 15. 11. 2026."); **Iznos** a row (blank = the picked sum) → typed on its page;
 *     **Tko je uplatio** a row → typed; **Upiši uplatu · 45,00 €** the bottom button, unasked as before (the money is in the
 *     treasurer's hand; §6 24), off with the old sentence above it while there is nothing to record;
 *   * THE DONE STATE as the answer: "Upisano 45,00 €, potvrda br. 12/2026." (good) with "Potvrda je poslana platiteljima: 2." /
 *     "Potvrda nije poslana e-poštom (…)." as its line, **Podijeli potvrdu (PDF)** at the bottom.
 * THE BODY SENT IS THE OLD SCREEN'S, byte for byte (`cashBody`: the typed amount or the picked sum, the picked charges paid in the
 * order shown, each at most what is left on it, the payer trimmed; utils/__tests__/cashView.test.ts holds it against the old code
 * on random forms). Who may record cash is the API's (`View` card: the treasurer and the president; the POST refuses the rest).
 */
import { parseEurToCents, type Charge } from '@library/services/feesService';
import type { CashAnswer, CashInput } from '@library/services/statementsService';

/** i18next's `t`, as far as this file uses it. */
type Tr = (key: string, vars?: Record<string, unknown>) => string;
/** The screen's formatting: money in the app's language ("35,00 €"), a calendar day. */
export interface CashFmt {
    money: (cents: number | null | undefined) => string;
    day: (iso: string | null | undefined) => string;
}

/** What can be paid in cash: an open or partly paid charge, never the opening credit (the old screen's filter). */
export const cashOpenCharges = (charges: readonly Charge[] | null | undefined): Charge[] =>
    (charges ?? []).filter((c) => (c.Status === 'open' || c.Status === 'partly') && c.Kind !== 'opening_credit');

/** What is left on a charge. */
export const cashLeft = (c: Pick<Charge, 'AmountCents' | 'PaidCents'>): number => Number(c.AmountCents) - Number(c.PaidCents);

/** The picked charges' sum (what a blank amount records). */
export const cashPickedSum = (open: readonly Charge[], picked: Readonly<Record<number, boolean>>): number =>
    open.filter((c) => picked[c.ChargeID]).reduce((s, c) => s + cashLeft(c), 0);

/** The amount recorded: the typed one, else the picked sum; null when there is nothing (or a typed word that is no amount). */
export const cashCents = (amount: string, pickedSum: number): number | null =>
    (amount.trim() === '' ? (pickedSum > 0 ? pickedSum : null) : parseEurToCents(amount));

/** The amount, when it can be recorded (above zero). */
export const cashValid = (amount: string, pickedSum: number): number | null => {
    const cents = cashCents(amount, pickedSum);
    return cents !== null && cents > 0 ? cents : null;
};

export type CashBody = { ok: true; body: CashInput } | { ok: false; reason: string };

/**
 * THE BODY of POST /fees/members/:id/cash, exactly as the old screen built it: AmountCents (typed, or the picked sum), the picked
 * charges in the order shown, each paid what is left on it until the amount runs out (a typed amount above the sum leaves the
 * rest a credit; one below pays the first ones), PayerName trimmed. Nothing to record = the old sentence.
 */
export function cashBody(open: readonly Charge[], picked: Readonly<Record<number, boolean>>, amount: string, payer: string): CashBody {
    const cents = cashValid(amount, cashPickedSum(open, picked));
    if (cents === null) return { ok: false, reason: 'app:cash.amountWrong' };
    let left = cents;
    const allocations: Array<{ ChargeID: number; AmountCents: number }> = [];
    for (const c of open.filter((x) => picked[x.ChargeID])) {
        const part = Math.min(left, cashLeft(c));
        if (part > 0) { allocations.push({ ChargeID: c.ChargeID, AmountCents: part }); left -= part; }
    }
    return { ok: true, body: { AmountCents: cents, Allocations: allocations, PayerName: payer.trim() } };
}

/** The page's answer: "Upisujete: 45,00 €" (0,00 € while there is nothing to record). */
export const cashAnswer = (amount: string, pickedSum: number, t: Tr, f: CashFmt): string =>
    t('app:cash.answer', { amount: f.money(cashValid(amount, pickedSum) ?? 0) });

/** The answer's line: the member, "članski broj 12", and "pretplata 5,00 €" when there is a credit (the old card's lines). */
export const cashMemberLine = (name: string, memberNo: number | string, creditCents: number | null | undefined, t: Tr, f: CashFmt): string =>
    [name, t('app:cash.memberNo', { no: memberNo }), Number(creditCents ?? 0) > 0 ? t('app:cash.credit', { amount: f.money(creditCents) }) : null]
        .filter(Boolean).join(' · ');

/** A charge's switch row: its title (the screen's `chargeTitle`) and "30,00 € · 15. 11. 2026." (what is left, the due day). */
export const cashChargeLine = (c: Charge, f: CashFmt): string => `${f.money(cashLeft(c))} · ${f.day(c.DueDate)}`;

/** The Iznos row: the typed amount as money (or the typed words when they are no amount), else the picked sum, "zbroj odabranih". */
export function cashAmountRow(amount: string, pickedSum: number, t: Tr, f: CashFmt): { value: string | null; line: string | null } {
    const typed = amount.trim();
    if (typed === '') return { value: pickedSum > 0 ? f.money(pickedSum) : null, line: t('app:cash.amountBlank') };
    const cents = parseEurToCents(typed);
    return { value: cents !== null ? f.money(cents) : typed, line: null };
}

/** The Tko je uplatio row's value: the name typed, or "neobavezno". */
export const cashPayerValue = (payer: string, t: Tr): string => payer.trim() || t('app:cash.optional');

/** The bottom button: "Upiši uplatu · 45,00 €" (the amount that will be recorded), "Upiši uplatu" while there is none. */
export const cashSendLabel = (amount: string, pickedSum: number, t: Tr, f: CashFmt): string => {
    const cents = cashValid(amount, pickedSum);
    return cents !== null ? t('app:cash.sendAmount', { amount: f.money(cents) }) : t('app:cash.send');
};

/** Why the bottom button is off: nothing to record (the sentence the old screen said after the tap). */
export const cashSendReason = (amount: string, pickedSum: number): string | null =>
    (cashValid(amount, pickedSum) === null ? 'app:cash.amountWrong' : null);

/** "12/2026": the confirmation's number as the API counts it (gapless, per year). */
export const cashConfirmationNo = (done: Pick<CashAnswer, 'ConfirmationNo' | 'ConfirmationYear'>): string =>
    `${String(done.ConfirmationNo)}/${String(done.ConfirmationYear)}`;

/** The done state, the page's answer: "Upisano 45,00 €, potvrda br. 12/2026." (good) and whether it was mailed (A 269). */
export const cashDoneAnswer = (done: CashAnswer, t: Tr, f: CashFmt): { word: string; line: string } => ({
    word: t('app:cash.done', { no: cashConfirmationNo(done), amount: f.money(done.AmountCents) }),
    line: done.Mailed > 0 ? t('app:cash.mailed', { n: done.Mailed }) : t('app:cash.notMailed'),
});

/** The file the confirmation is shared as (the old name). */
export const cashFileName = (done: Pick<CashAnswer, 'ConfirmationNo' | 'ConfirmationYear'>): string =>
    `Potvrda-o-uplati-${String(done.ConfirmationNo)}-${String(done.ConfirmationYear)}.pdf`;

/** Što je ovo? on the page: the old footnote (who records cash, the number, the mail, the oldest first). */
export const CASH_WHAT_IS: readonly string[] = ['app:cash.hint'];
