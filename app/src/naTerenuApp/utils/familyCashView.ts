/**
 * NAPLATA ZA OBITELJ, cash in the hand for brothers and sisters in ONE entry with ONE confirmation (task 77; PLAN §4.22 step 7), worked
 * out here so screens/KlubCashFamilyScreen only draws it. As Naplata u gotovini (utils/cashView.ts), one page: the answer "Upisujete:
 * 75,00 €"; the members a common payer ties to this one (the API's `family`: never a half-brother's other parent's children), each
 * with their open charges as switch rows; **Iznos** (blank = the picked sum) and **Tko je uplatio** rows → typed; when the amount is
 * more than the picked charges, **Pretplata ide** a row → "Kome ide pretplata?" (one of them); **Upiši uplatu · 75,00 €** the bottom
 * button, unasked; then the done state as the answer with the ONE confirmation's number.
 * THE BODY: the picked charges IN THE WRITTEN ORDER (oldest due first, then the charge), each paid what is left on it until the
 * amount runs out; the rest the credit of the member picked (the one whose card it came from by default). The API checks it all
 * again (118182: a charge not of the family, not open, more than is open, more than the amount). Tested in
 * utils/__tests__/familyCashView.test.ts.
 */
import { parseEurToCents } from '@library/services/feesService';
import { familyAllocations, type FamilyAnswer, type FamilyCashAnswer, type FamilyCashInput, type FamilyCharge, type FamilyMember } from '@library/services/familyFeesService';
import type { CashFmt } from './cashView';

type Tr = (key: string, vars?: Record<string, unknown>) => string;

export interface FamilyGroup { member: FamilyMember; charges: FamilyCharge[] }

/** The members in the API's order (this one first), each with their open charges; a brother or sister with nothing open is left out. */
export function familyGroups(a: FamilyAnswer | null | undefined): FamilyGroup[] {
    if (!a) return [];
    return a.members
        .map((member) => ({ member, charges: a.charges.filter((c) => c.MemberID === member.MemberID && Number(c.OpenCents) > 0) }))
        .filter((g) => g.member.IsAnchor === 1 || g.charges.length > 0);
}

/** Whether there is a family at all: someone besides this member with something open. */
export const hasSiblings = (groups: readonly FamilyGroup[]): boolean => groups.some((g) => g.member.IsAnchor !== 1 && g.charges.length > 0);

/** The picked charges' sum (what a blank amount records). */
export const familyPickedSum = (charges: readonly FamilyCharge[], picked: Readonly<Record<number, boolean>>): number =>
    charges.filter((c) => picked[c.ChargeID]).reduce((s, c) => s + Number(c.OpenCents), 0);

/** The amount recorded: the typed one, else the picked sum; null when there is none above zero (or a typed word that is no amount). */
export function familyCashCents(amount: string, pickedSum: number): number | null {
    const cents = amount.trim() === '' ? pickedSum : parseEurToCents(amount);
    return cents !== null && cents > 0 ? cents : null;
}

/** The split: the picked charges oldest due first, each up to what is open, until the amount runs out; the rest a credit. */
export const familySplit = (charges: readonly FamilyCharge[], picked: Readonly<Record<number, boolean>>, cents: number):
    { allocations: Array<{ ChargeID: number; AmountCents: number }>; creditCents: number } => familyAllocations(charges, picked, cents);

export type FamilyCashBody = { ok: true; body: FamilyCashInput; creditCents: number } | { ok: false; reason: string };

/** THE BODY of POST /fees/members/:id/cash-family; a refusal's sentence when there is nothing to record. */
export function familyCashBody(charges: readonly FamilyCharge[], picked: Readonly<Record<number, boolean>>, amount: string, payer: string,
    creditMemberID: number): FamilyCashBody {
    const sum = familyPickedSum(charges, picked);
    if (sum === 0) return { ok: false, reason: 'app:cashFamily.pickOne' };
    const cents = familyCashCents(amount, sum);
    if (cents === null) return { ok: false, reason: 'app:cash.amountWrong' };
    const s = familySplit(charges, picked, cents);
    return {
        ok: true, creditCents: s.creditCents,
        body: { AmountCents: cents, Allocations: s.allocations, CreditMemberID: s.creditCents > 0 && creditMemberID > 0 ? creditMemberID : undefined, PayerName: payer.trim() },
    };
}

/** Why Upiši uplatu is off (null = on). */
export function familySendReason(charges: readonly FamilyCharge[], picked: Readonly<Record<number, boolean>>, amount: string): string | null {
    const b = familyCashBody(charges, picked, amount, '', 0);
    return b.ok ? null : b.reason;
}

/** A member's heading: "Luka Horvat · članski broj 12". */
export const familyMemberLine = (m: FamilyMember, t: Tr): string => `${m.Name} ${m.Surname}`.trim() + ` · ${t('app:cash.memberNo', { no: m.MemberNo })}`;

/** The Pretplata ide row's value: the member the rest goes to (this one by default). */
export const creditMemberName = (groups: readonly FamilyGroup[], creditMemberID: number): string => {
    const m = groups.find((g) => g.member.MemberID === creditMemberID)?.member ?? groups.find((g) => g.member.IsAnchor === 1)?.member;
    return m ? `${m.Name} ${m.Surname}`.trim() : '';
};

/** The done state: "Upisano 75,00 €, potvrda br. 13/2026." and whether it was mailed. */
export const familyDoneAnswer = (done: FamilyCashAnswer, t: Tr, f: CashFmt): { word: string; line: string } => ({
    word: t('app:cash.done', { no: `${String(done.ConfirmationNo)}/${String(done.ConfirmationYear)}`, amount: f.money(done.AmountCents) }),
    line: [t('app:cashFamily.members', { count: done.payments.length }), done.Mailed > 0 ? t('app:cash.mailed', { n: done.Mailed }) : t('app:cash.notMailed')].join(' · '),
});

/** The confirmation's file (the group's one confirmation). */
export const familyCashFileName = (done: Pick<FamilyCashAnswer, 'ConfirmationNo' | 'ConfirmationYear'>): string =>
    `Potvrda-o-uplati-${String(done.ConfirmationNo)}-${String(done.ConfirmationYear)}.pdf`;

/** Što je ovo?: one entry, one confirmation, the payers of all of them told; the oldest first. */
export const FAMILY_CASH_WHAT_IS: readonly string[] = ['app:cashFamily.hint', 'app:cash.hint'];
