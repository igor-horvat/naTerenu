/**
 * PLAĆANJE NA RATE, the payer's side (task 77; PLAN §4.22 step 3: "A parent can ask for instalments; the club decides"), worked out
 * here so the screen only draws it. On a member's Članarine i uplate › Više › Plaćanje na rate:
 *   * my requests (only mine: the API never sends another guardian's words), each a row with its state's word -- Čeka odluku kluba,
 *     Odobreno (the parts are now the charges on the page), Odbijeno with the club's note, Povučeno -- and an open one's page with
 *     Povucite zahtjev (asked on the page);
 *   * the charges I may ask for (`MayAskInstalments` from the API: an open plan charge or debt, not split, no request open), each a
 *     row; then ONE QUESTION A PAGE: "Na koliko rata?" (a Stepper 2-12), "Poruka klubu" (typed, may stay empty), Pošaljite zahtjev.
 * Nothing is split here: the treasurer splits the charge in the console, the parts adding up to the cent. Tested in
 * utils/__tests__/instalmentRequestView.test.ts.
 */
import type { Charge } from '@library/services/feesService';
import { INSTALMENTS_MAX, INSTALMENTS_MIN, type InstalmentRequestStatus, type MyInstalmentRequest } from '@library/services/familyFeesService';
import type { Fmt } from './feesView';
import type { ToneKind } from './tone';

type Tr = (key: string, vars?: Record<string, unknown>) => string;

export const PARTS_DEFAULT = 3;
/** The Stepper's ends. */
export const PARTS_RANGE = { min: INSTALMENTS_MIN, max: INSTALMENTS_MAX } as const;
/** The note's length (the API cuts at 300). */
export const NOTE_MAX = 300;

/** The charges I may ask for now: the API's flag, and no request of mine open for it. */
export const askableCharges = (charges: readonly Charge[], requests: readonly MyInstalmentRequest[]): Charge[] =>
    charges.filter((c) => Number(c.MayAskInstalments) === 1 && !requests.some((r) => r.ChargeID === c.ChargeID && r.Status === 'open'));

/** Whether Više shows Plaćanje na rate: something to ask for, or a request to look at. */
export const instalmentsShown = (charges: readonly Charge[], requests: readonly MyInstalmentRequest[]): boolean =>
    askableCharges(charges, requests).length > 0 || requests.length > 0;

/** Each state's word and tone (spelled out so the code scan sees every key). */
export const REQUEST_STATE_KEY: Record<InstalmentRequestStatus, string> = {
    open: 'app:instalments.state.open', approved: 'app:instalments.state.approved', refused: 'app:instalments.state.refused', withdrawn: 'app:instalments.state.withdrawn',
};
export const REQUEST_TONE: Record<InstalmentRequestStatus, ToneKind | null> = { open: 'warn', approved: 'good', refused: 'bad', withdrawn: null };

/** "3 rate" / "3 instalments". */
export const partsWord = (n: number, t: Tr): string => t('app:instalments.parts', { count: n });

/** A request's row: the charge's name (or "Zaduženje" when it is not on the page any more), "3 rate · 2. 1. 2027.", the state's word. */
export function requestRow(r: MyInstalmentRequest, title: string | null, t: Tr, f: Fmt): { title: string; line: string; value: string; tone: ToneKind | null } {
    return {
        title: title ?? t('app:instalments.charge'),
        line: [partsWord(r.Parts, t), f.day(r.CreatedAt)].filter(Boolean).join(' · '),
        value: t(REQUEST_STATE_KEY[r.Status]),
        tone: REQUEST_TONE[r.Status],
    };
}

/** A request's page: the state as the answer, the club's note under it when it said no (or wrote one when it approved). */
export function requestAnswer(r: MyInstalmentRequest, t: Tr): { word: string; line: string; kind: ToneKind } {
    const kind = REQUEST_TONE[r.Status] ?? 'notice';
    const line = r.Status === 'open' ? t('app:instalments.openLine')
        : r.Status === 'approved' ? t('app:instalments.approvedLine')
        : r.Status === 'refused' ? (r.DecisionNote ? t('app:instalments.refusedNote', { note: r.DecisionNote }) : t('app:instalments.refusedLine'))
        : t('app:instalments.withdrawnLine');
    return { word: t(REQUEST_STATE_KEY[r.Status]), line, kind };
}

/** What Pošaljite zahtjev sends: the parts kept in 2-12, the note trimmed (empty = none). */
export function askBody(parts: number, note: string): { Parts: number; Note: string } {
    const n = Math.max(INSTALMENTS_MIN, Math.min(INSTALMENTS_MAX, Math.trunc(Number(parts) || PARTS_DEFAULT)));
    return { Parts: n, Note: note.trim().slice(0, NOTE_MAX) };
}

/** The part a month would roughly be (a hint only: the club sets the parts to the cent). "oko 33,34 € mjesečno". */
export const partHint = (c: Pick<Charge, 'AmountCents' | 'PaidCents'>, parts: number, t: Tr, f: Fmt): string =>
    t('app:instalments.partHint', { amount: f.money(Math.ceil((Number(c.AmountCents) - Number(c.PaidCents)) / Math.max(1, parts))) });

/** Plaćanje na rate's Što je ovo?: the club decides; reminders follow the parts once it splits. */
export const INSTALMENTS_WHAT_IS: readonly string[] = ['app:instalments.lead', 'app:instalments.reminders'];
