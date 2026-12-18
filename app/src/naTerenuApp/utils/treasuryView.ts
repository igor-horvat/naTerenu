/**
 * Blagajna for one hand (task 62; docs/LAYOUT-ONE-HAND.md §2 "The board's money", §4 "Money and the law", §6 9 and 24, Appendix
 * A.29 items 274–278), worked out here so screens/KlubTreasuryScreen only draws it:
 *   * THE ANSWER "73,80 €" with "Stanje blagajne danas" as its line (the cash box; 32 pt); the below-zero sentence (bad) and
 *     "Isplata s izvoda koje čekaju vrstu: 2 (u konzoli)." (warn) in their tones; **the fiscal notice word for word** where the
 *     API says the club has it (`club.FiscalNotice`, the tax profile's `taxSwitches`);
 *   * **Brzi unos gotovine** ON THE PAGE (the page's one everyday question with its parts; with `club.CanWrite` only, as before):
 *     Izdatak · Primitak a `Segment` (switching clears the kind, as before), Iznos (€) a 50 pt field, **Vrsta** the codebook's
 *     active kinds for the direction as half-width `Choice`s, two to a line, Opis and Od koga je račun / Tko je uplatio rows →
 *     typed on their pages, **Fotografija računa** a row → its page (Fotografirajte račun · Odaberite sliku · Ukloni: a picked
 *     photo could not be taken back); **Spremite unos** the bottom button, unasked as before (§6 24), off with the old sentence
 *     above it while the amount or the kind is missing;
 *   * THE DONE STATE as the page's notice: "Spremljeno: I-2/2026 · 18,00 €", the photo's line, the below-zero warning, and
 *     **Podijelite isplatnicu (PDF)** / **Podijelite uplatnicu (PDF)** a row that says it is busy (it had no busy state);
 *   * **Više › Zadnji unosi blagajne**: the ten newest, each a row ("I-2/2026 · Pranje dresova", "11. 11. 2026. · Ostali izdaci ·
 *     storno", the movement in its tone with "iz blagajne" / "u blagajnu" in words) that shares its PDF, as before.
 * THE BODY SENT IS THE OLD SCREEN'S (`treasuryBody`: the cash box, today's day in Zagreb, the direction, the amount, the kind,
 * the description and the partner trimmed), and the photo goes after it to the entry, as before. Who sees Blagajna is the API's
 * (the Uprava plan, 117401) and KLUB_MENU's (the president, the treasurer); the form is `club.CanWrite`'s. Tested in
 * utils/__tests__/treasuryView.test.ts.
 */
import { parseEurToCents } from '@library/services/feesService';
import type {
    TreasuryAccount, TreasuryAnswer, TreasuryEntry, TreasuryEntryInput, TreasuryType, TreasuryWriteAnswer,
} from '@library/services/treasuryService';
import type { ToneKind } from './tone';

/** i18next's `t`, as far as this file uses it. */
type Tr = (key: string, vars?: Record<string, unknown>) => string;
/** The screen's formatting: money in the app's language, a calendar day. */
export interface TreasuryFmt {
    money: (cents: number | null | undefined) => string;
    day: (iso: string | null | undefined) => string;
}
/** The quick entry's direction. */
export type CashKind = 'out' | 'in';

/** The cash box among the accounts (the quick entry and the answer are its). */
export const cashBoxOf = (head: Pick<TreasuryAnswer, 'accounts'> | null | undefined): TreasuryAccount | null =>
    head?.accounts.find((a) => a.Kind === 'cash') ?? null;

/** The quick entry shows where it showed: a cash box and the API's `CanWrite`. */
export const quickEntryShown = (head: Pick<TreasuryAnswer, 'accounts' | 'club'> | null | undefined): boolean =>
    !!cashBoxOf(head) && !!head?.club?.CanWrite;

/** The fiscal notice shows where the API says the club has it (`club.FiscalNotice`: not the plain case). */
export const fiscalNoticeShown = (head: Pick<TreasuryAnswer, 'club'> | null | undefined): boolean => !!head?.club?.FiscalNotice;

/** The kinds offered for a direction: the codebook's ACTIVE ones, in the API's order (as the old chips). */
export const quickTypes = (types: readonly TreasuryType[] | null | undefined, kind: CashKind): TreasuryType[] =>
    (types ?? []).filter((x) => x.Active && x.Direction === kind);

/** Two to a line (half-width Choices); an odd last one keeps its half (the screen puts a spacer beside it). */
export const inPairs = <T>(list: readonly T[]): T[][] => {
    const out: T[][] = [];
    for (let i = 0; i < list.length; i += 2) out.push(list.slice(i, i + 2));
    return out;
};

/** A kind's name in the app's language; '' for one the codebook does not have (an entry's `Kind` 'in' = in, else out). */
export const treasuryTypeName = (types: readonly TreasuryType[] | null | undefined, code: string, kind: string, lang: string): string => {
    const x = (types ?? []).find((y) => y.Code === code && y.Direction === (kind === 'in' ? 'in' : 'out'));
    return x ? (lang.startsWith('en') ? x.NameEn : x.NameHr) : '';
};

/** Today's calendar day in Zagreb, 'YYYY-MM-DD' (the entry's day: today only, as before). */
export const zagrebDay = (now: Date): string =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zagreb', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

/** Why Spremite unos is off: the amount first, then the kind (the old screen's two sentences, in its order). */
export const treasuryReason = (amount: string, type: string): string | null => {
    const cents = parseEurToCents(amount);
    if (!cents || cents <= 0) return 'app:treasury.amountWrong';
    if (!type) return 'app:treasury.pickType';
    return null;
};

export type TreasuryBody = { ok: true; body: TreasuryEntryInput } | { ok: false; reason: string };

/** THE BODY of the quick entry, exactly the old screen's: the cash box, today, the direction, the cents, the kind, the trimmed words. */
export function treasuryBody(accountID: number, today: string, kind: CashKind, amount: string, type: string, desc: string, partner: string): TreasuryBody {
    const reason = treasuryReason(amount, type);
    if (reason) return { ok: false, reason };
    const cents = parseEurToCents(amount) as number;
    return {
        ok: true,
        body: { AccountID: accountID, EntryDate: today, Kind: kind, AmountCents: cents, Type: type, Description: desc.trim(), PartnerName: partner.trim() },
    };
}

/** The partner row's title by the direction: "Od koga je račun" (out) / "Tko je uplatio" (in). */
export const partnerKey = (kind: CashKind): string => (kind === 'out' ? 'app:treasury.partner' : 'app:treasury.payer');

/** A typed row's value: what was typed, or "neobavezno". */
export const typedValue = (text: string, t: Tr): string => text.trim() || t('app:treasury.optional');

/** The answer: the cash box's balance, "Stanje blagajne danas" its line. */
export const treasuryAnswer = (cash: Pick<TreasuryAccount, 'BalanceCents'>, t: Tr, f: TreasuryFmt): { value: string; line: string } => ({
    value: f.money(cash.BalanceCents), line: t('app:treasury.cashBalance'),
});

/** The below-zero sentence (bad), only when the cash box went below zero on a day. */
export const negativeLine = (cash: Pick<TreasuryAccount, 'NegativeDays' | 'FirstNegativeDay' | 'LowestCents'>, t: Tr, f: TreasuryFmt): string | null =>
    (cash.NegativeDays > 0 ? t('app:treasury.negative', { day: f.day(cash.FirstNegativeDay ?? ''), amount: f.money(cash.LowestCents ?? 0) }) : null);

/** "Isplata s izvoda koje čekaju vrstu: 2 (u konzoli)." (warn), only while some wait. */
export const suggestedLine = (head: Pick<TreasuryAnswer, 'counts'>, t: Tr): string | null =>
    (head.counts.Suggested > 0 ? t('app:treasury.suggested', { n: head.counts.Suggested }) : null);

/** The photo row's line: the picked bill's name ("Račun spreman: …"), or "neobavezno". */
export const photoLine = (name: string | null, t: Tr): string => (name ? t('app:treasury.photoReady', { name }) : t('app:treasury.optional'));

/** The done notice (A 276): "Spremljeno: I-2/2026 · 18,00 €", the photo's line, the below-zero warning, the share's words. */
export interface TreasuryDone {
    saved: string;
    photo: string | null;
    negative: string | null;
    shareKey: string;
}
export const treasuryDone = (answer: TreasuryWriteAnswer, photoSaved: boolean, t: Tr, f: TreasuryFmt): TreasuryDone => ({
    saved: t('app:treasury.saved', { doc: answer.entry.CashDoc, amount: f.money(answer.entry.AmountCents) }),
    photo: photoSaved ? t('app:treasury.photoSaved') : null,
    negative: Number(answer.cash.NegativeDays ?? 0) > 0 ? t('app:treasury.negativeNow') : null,
    shareKey: answer.entry.CashDocKind === 'uplatnica' ? 'app:treasury.shareIn' : 'app:treasury.shareOut',
});

/** The PDF's file name: the document's number with '-' for its first '/' (the old name), 'blagajna' without one. */
export const treasuryFileName = (label: string): string => `${label.replace('/', '-') || 'blagajna'}.pdf`;

/** The last ten entries, newest first (the API sends them oldest first). */
export const lastEntries = (entries: readonly TreasuryEntry[]): TreasuryEntry[] => entries.slice(-10).reverse();

/**
 * An entry's row (A 278): the old two lines, the movement on the cash box in its tone (green in, red out) and in words under it,
 * "u blagajnu" / "iz blagajne" -- the movement's, not the entry's kind: a storno of an expense comes back into the box (green),
 * a deposit to the bank goes out of it (red), and the word must say what the colour says (R10).
 */
export function entryRow(e: TreasuryEntry, types: readonly TreasuryType[] | null | undefined, lang: string, t: Tr, f: TreasuryFmt): {
    title: string; line: string; value: string; valueLine: string; valueTone: ToneKind; shares: boolean;
} {
    const name = treasuryTypeName(types, e.Type, e.Kind, lang);
    const movement = e.MovementCents ?? 0;
    return {
        title: `${e.CashDoc} · ${e.Description || name || t(e.Kind === 'transfer' ? 'app:treasury.transfer' : 'app:treasury.entry')}`,
        line: `${f.day(e.EntryDate)}${e.Kind !== 'transfer' ? ` · ${name}` : ''}${e.StornoOfEntryID ? ` · ${t('app:treasury.storno')}` : ''}`,
        value: f.money(movement),
        valueLine: t(movement < 0 ? 'app:treasury.moveOut' : 'app:treasury.moveIn'),
        valueTone: movement < 0 ? 'bad' : 'good',
        shares: !!e.CashDoc,
    };
}

/** Što je ovo?: the old footnotes (the numbers, the console's corrections; a tap on an entry is its PDF). */
export const TREASURY_WHAT_IS: readonly string[] = ['app:treasury.hint', 'app:treasury.console'];
