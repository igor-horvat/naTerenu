/**
 * ZAJEDNIČKA UPLATNICA, one slip for several children (task 77; PLAN §4.22 steps 1-2), worked out here so the screen only draws it:
 *   * THE PICK: the open charges of the members I pay for, per club (`familyClubs`: only a club with two or more); one question per
 *     page -- "Za koji klub?" when there are several, then "Što plaćate?" with each charge a switch row ("Luka H. · Trenarina
 *     01/2027", the amount left, its due day); the bottom button says the sum ("Napravite uplatnicu · 135,00 €") and is off with its
 *     reason while fewer than two are picked;
 *   * THE SLIP: one amount, one reference (HR01 0-<YYYYMM>-<No><K>), one barcode; the charges it pays as lines; its state as the
 *     answer when it is not open -- CHANGED (a charge was paid separately, partly, cancelled: "Uplatnica više ne vrijedi kako je
 *     napravljena" and the button Napravite novu uplatnicu), paid, replaced, unavailable;
 *   * the row on Članarine i uplate (`familyRowShown`): two or more open charges in one club.
 * Nothing here decides who pays for whom: the API sends only the members I pay for and refuses the rest (118162). The formatting
 * comes in as `Fmt`; tested in utils/__tests__/familySlipView.test.ts.
 */
import type { MyFeesMember } from '@library/services/feesService';
import {
    FAMILY_SLIP_MAX, FAMILY_SLIP_MIN, type FamilyOption, type FamilySlip, type FamilySlipCharge, type FamilySlipRow, type FamilySlipState,
} from '@library/services/familyFeesService';
import type { Fmt } from './feesView';
import type { ToneKind } from './tone';

type Tr = (key: string, vars?: Record<string, unknown>) => string;

/** "Luka H." -- a child as the slip names it (the API's FamilyDescription the same). */
export const shortName = (name: string | null | undefined, surname: string | null | undefined): string => {
    const n = String(name ?? '').trim();
    const s = String(surname ?? '').trim();
    return s ? `${n} ${s.slice(0, 1)}.`.trim() : n;
};

export interface FamilyClub { clubID: number; clubName: string; charges: FamilyOption[] }

/** The clubs with at least two open charges to put together, in the order the API sent them (by club, oldest due first). */
export function familyClubs(options: readonly FamilyOption[]): FamilyClub[] {
    const out: FamilyClub[] = [];
    for (const c of options) {
        if (!(Number(c.OpenCents) > 0) || !c.Reference) continue;
        let club = out.find((x) => x.clubID === c.ClubID);
        if (!club) { club = { clubID: c.ClubID, clubName: c.ClubName, charges: [] }; out.push(club); }
        club.charges.push(c);
    }
    return out.filter((x) => x.charges.length >= FAMILY_SLIP_MIN);
}

/** Članarine i uplate's row "Zajednička uplatnica": two or more open charges in one club (the list's own counts, no extra read). */
export function familyRowShown(members: readonly Pick<MyFeesMember, 'ClubID' | 'OpenCount'>[]): boolean {
    const per = new Map<number, number>();
    for (const m of members) per.set(m.ClubID, (per.get(m.ClubID) ?? 0) + Math.max(0, Number(m.OpenCount) || 0));
    return [...per.values()].some((n) => n >= FAMILY_SLIP_MIN);
}

/** What the pick's first page is: none to pick from, one club (straight to the charges), or the club's question. */
export const pickStart = (clubs: readonly FamilyClub[]): 'none' | 'charges' | 'club' => (clubs.length === 0 ? 'none' : clubs.length === 1 ? 'charges' : 'club');

/** The picked charges' ids in the club's order, and their sum. */
export function pickedOf(club: FamilyClub | null, picked: Readonly<Record<number, boolean>>): { ids: number[]; cents: number } {
    const chosen = (club?.charges ?? []).filter((c) => picked[c.ChargeID]);
    return { ids: chosen.map((c) => c.ChargeID), cents: chosen.reduce((s, c) => s + Number(c.OpenCents), 0) };
}

/** Why Napravite uplatnicu is off (null = on): fewer than two, more than thirty. */
export function makeReason(count: number): string | null {
    if (count < FAMILY_SLIP_MIN) return 'app:familySlip.pickTwo';
    if (count > FAMILY_SLIP_MAX) return 'app:familySlip.pickMax';
    return null;
}

/** The bottom button's words: "Napravite uplatnicu · 135,00 €" once there is a sum. */
export const makeLabel = (cents: number, t: Tr, f: Fmt): string =>
    (cents > 0 ? t('app:familySlip.makeSum', { amount: f.money(cents) }) : t('app:familySlip.make'));

/** A charge to pick: "Luka H. · Trenarina 01/2027", "rok 15. 1. 2027.", the amount left as its value. */
export function pickRow(c: FamilyOption, chargeTitle: string, t: Tr, f: Fmt): { title: string; line: string; value: string } {
    return {
        title: `${shortName(c.Name, c.Surname)} · ${chargeTitle}`,
        line: c.DueDate ? t('app:familySlip.due', { date: f.day(c.DueDate) }) : '',
        value: f.money(c.OpenCents),
    };
}

/** A made slip's row on the pick's first page ("Vaše zajedničke uplatnice"): the reference, the charges, the state's word. */
export function slipRowView(s: FamilySlipRow, t: Tr, f: Fmt): { title: string; line: string; value: string; tone: ToneKind | null } {
    return {
        title: `${s.ClubName} · HR01 ${s.Reference}`,
        line: t('app:familySlip.charges', { count: Number(s.Charges) }),
        value: f.money(s.State === 'open' ? s.AmountCents : s.OpenCents),
        tone: STATE_TONE[s.State],
    };
}

/** Each state's words and tone (spelled out so the code scan sees every key). */
export const FAMILY_STATE_KEY: Record<FamilySlipState, { title: string; body: string }> = {
    open: { title: 'app:familySlip.state.open.title', body: 'app:familySlip.state.open.body' },
    changed: { title: 'app:familySlip.state.changed.title', body: 'app:familySlip.state.changed.body' },
    paid: { title: 'app:familySlip.state.paid.title', body: 'app:familySlip.state.paid.body' },
    replaced: { title: 'app:familySlip.state.replaced.title', body: 'app:familySlip.state.replaced.body' },
    unavailable: { title: 'app:familySlip.state.unavailable.title', body: 'app:familySlip.state.unavailable.body' },
};
export const STATE_TONE: Record<FamilySlipState, ToneKind | null> = { open: null, changed: 'warn', paid: 'good', replaced: 'notice', unavailable: 'bad' };

/** What the slip's page shows: open with its data and barcode, or its state (an open one missing either is "unavailable"). */
export const familyShownState = (v: { slip: Pick<FamilySlip, 'State'> | null; copy: unknown; barcode: unknown }): FamilySlipState | null =>
    (!v.slip ? null : v.slip.State !== 'open' ? v.slip.State : !v.copy || !v.barcode ? 'unavailable' : 'open');

/** The answer: an open slip's amount and "3 zaduženja · NK Primjer"; else the state's word and its sentence in its tone. */
export function familyAnswer(slip: FamilySlip, charges: readonly FamilySlipCharge[], state: FamilySlipState, t: Tr, f: Fmt):
    { value: string | null; word: string | null; line: string; kind: ToneKind | null } {
    if (state === 'open') {
        return { value: f.money(slip.AmountCents), word: null, line: `${t('app:familySlip.charges', { count: charges.length })} · ${slip.ClubName}`, kind: null };
    }
    const k = FAMILY_STATE_KEY[state];
    return { value: null, word: t(k.title), line: t(k.body, { club: slip.ClubName, open: f.money(slip.OpenCents) }), kind: STATE_TONE[state] };
}

/** The charges it pays, one line each (Facts): "Luka H. · Trenarina 01/2027", the amount on the slip, and "plaćeno zasebno" when changed. */
export function familyChargeLines(charges: readonly FamilySlipCharge[], chargeTitle: (c: FamilySlipCharge) => string, t: Tr, f: Fmt):
    Array<[label: string, value: string, changed: boolean]> {
    return charges.map((c) => [
        `${shortName(c.Name, c.Surname)} · ${chargeTitle(c)}`,
        Number(c.Changed) === 1 ? `${f.money(c.SlipCents)} · ${Number(c.OpenCents) === 0 ? t('app:familySlip.paidAlone') : t('app:familySlip.changedAlone', { open: f.money(c.OpenCents) })}` : f.money(c.SlipCents),
        Number(c.Changed) === 1,
    ]);
}

/** Whether "Napravite novu uplatnicu" is offered: a changed slip with at least two charges still open (118184 otherwise). */
export const remakeShown = (state: FamilySlipState | null, charges: readonly FamilySlipCharge[]): boolean =>
    state === 'changed' && charges.filter((c) => Number(c.OpenCents) > 0).length >= FAMILY_SLIP_MIN;

/** The shared file's name: "Zajednicka-uplatnica-0-202701-100427.pdf" / ".png". */
export const familyFileName = (slip: Pick<FamilySlip, 'Reference'>, kind: 'pdf' | 'png'): string =>
    `Zajednicka-uplatnica-${String(slip.Reference ?? '').replace(/[^0-9-]+/g, '')}.${kind}`;

/** The pick's and the slip's Što je ovo?: what a family slip is, and that each charge keeps its own reference. */
export const FAMILY_SLIP_WHAT_IS: readonly string[] = ['app:familySlip.lead', 'app:familySlip.ownReference', 'app:slip.scanHint'];
