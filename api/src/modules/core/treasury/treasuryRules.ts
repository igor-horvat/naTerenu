/**
 * THE TREASURY'S RULES AS PURE FUNCTIONS (Blagajna; PLAN §4.0, §4.14 steps 1-5 and 7, §5.9, §5.12; task 22) -- the twins of the
 * procs in mysql/proc/Treasury/ (treasury.spec.ts reads the SQL and holds them together; treasury.db.spec.ts runs both), and
 * the words the exports print. Amounts are integer euro cents. Days are 'YYYY-MM-DD' (Zagreb's), months 'YYYYMM'.
 *
 *   an entry        in (a receipt) | out (an expenditure) | transfer (between the cash box and a bank account: NEITHER a
 *                   receipt NOR an expenditure, in neither total); a storno is the same kind with the amount negative
 *   its movement    on account A: + in, - out, a transfer - out of A and + into A
 *   a cash document every entry that moves the cash box: UPLATNICA when cash comes in, ISPLATNICA when it goes out (a storno:
 *                   the same kind, the next number); "U-3/2026", "I-1/2026"
 *   a closed month  never changes: what arrives for it is dated the first open day
 *   a payment       one entry per income type of what it paid; the rest (the member's credit) with the largest part
 */

export const ENTRY_KINDS = ['in', 'out', 'transfer'] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];
export const ENTRY_STATUSES = ['booked', 'suggested'] as const;
export const ENTRY_SOURCES = ['hand', 'payment', 'bank_line'] as const;
export type CashDocKind = 'uplatnica' | 'isplatnica';

/** What the API takes and the screens offer (the DTOs and the procs check the same). */
export const TREASURY_LIMITS = {
    MaxAmountCents: 100_000_000,
    MaxFiles: 10,
    MaxFileBytes: 10 * 1024 * 1024,
    Description: 300,
    Partner: 140,
    DocumentNo: 60,
    ExportDays: 1100,
    ListRows: 3000,
} as const;

/** The attachments a bill may be: a PDF or a picture (sniffed, never trusted from the name). */
export const TREASURY_FILE_MIMES: ReadonlySet<string> = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic']);

/** treasury/<ClubID>/<uuid>.<ext> -- under the club's own prefix (swept when no row points at it: s3Sweep.ts SWEPT_PREFIXES). */
export const treasuryFileKey = (clubID: number, uuid: string, ext: string): string => `treasury/${String(clubID)}/${uuid}.${ext}`;

/** The field key's context and hash scope of a bill partner's OIB (PLAN §5.7: never stored in the clear). */
export const treasuryOibScope = (clubID: number): string => `treasury-oib:${String(clubID)}`;

export interface MovingEntry {
    AccountID: number;
    ToAccountID?: number | null;
    Kind: EntryKind | string;
    AmountCents: number;
    EntryDate: string;
}

/** The entry's movement on one account: + in, - out; a transfer - out of it, + into it; 0 when it does not touch it. */
export function movement(e: MovingEntry, accountID: number): number {
    if (e.AccountID === accountID) return e.Kind === 'in' ? e.AmountCents : -e.AmountCents;
    if (e.Kind === 'transfer' && e.ToAccountID === accountID) return e.AmountCents;
    return 0;
}

/** Receipts and expenditures of a set of entries -- TRANSFERS IN NEITHER (PLAN §4.14 step 2); a storno nets its original. */
export function periodTotals(entries: Array<Pick<MovingEntry, 'Kind' | 'AmountCents'>>): { inCents: number; outCents: number; transferCents: number } {
    let inCents = 0; let outCents = 0; let transferCents = 0;
    for (const e of entries) {
        if (e.Kind === 'in') inCents += e.AmountCents;
        else if (e.Kind === 'out') outCents += e.AmountCents;
        else if (e.Kind === 'transfer') transferCents += e.AmountCents;
    }
    return { inCents, outCents, transferCents };
}

/**
 * The account's balance at the end of every day with a movement, from its opening day on (TreasuryCashDaysFill): the
 * balance changes only on such a day, so a day below zero is one of these. Entries before the opening day do not count.
 */
export function balanceDays(openingCents: number, openingDate: string | null, entries: MovingEntry[], accountID: number): Array<{ day: string; net: number; balance: number }> {
    const net = new Map<string, number>();
    for (const e of entries) {
        if (openingDate && e.EntryDate < openingDate) continue;
        const m = movement(e, accountID);
        if (e.AccountID !== accountID && e.ToAccountID !== accountID) continue;
        net.set(e.EntryDate, (net.get(e.EntryDate) ?? 0) + m);
    }
    let balance = openingCents;
    return [...net.keys()].sort().map((day) => {
        balance += net.get(day) ?? 0;
        return { day, net: net.get(day) ?? 0, balance };
    });
}

/** "The cash balance may never go below zero on any day: the app warns" (PLAN §4.14 step 5): those days. */
export function negativeDays(openingCents: number, openingDate: string | null, entries: MovingEntry[], accountID: number): Array<{ day: string; balance: number }> {
    return balanceDays(openingCents, openingDate, entries, accountID).filter((d) => d.balance < 0).map(({ day, balance }) => ({ day, balance }));
}

/** 'YYYY-MM-DD' -> 'YYYYMM'. */
export const monthOf = (day: string): string => day.slice(0, 4) + day.slice(5, 7);

/** 'YYYYMM' + n months. */
export function addMonths(month: string, n: number): string {
    const y = Number(month.slice(0, 4)); const m = Number(month.slice(4, 6)) - 1 + n;
    const yy = y + Math.floor(m / 12); const mm = ((m % 12) + 12) % 12 + 1;
    return `${String(yy)}${String(mm).padStart(2, '0')}`;
}

/** The last day of 'YYYYMM' as 'YYYY-MM-DD'. */
export function lastDayOf(month: string): string {
    const y = Number(month.slice(0, 4)); const m = Number(month.slice(4, 6));
    const d = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return `${month.slice(0, 4)}-${month.slice(4, 6)}-${String(d).padStart(2, '0')}`;
}

/**
 * A CLOSED MONTH NEVER CHANGES (TreasuryOpenDayGet): a day inside the account's closed months (closing a month closes every
 * earlier one, so "closed" = up to the latest) becomes the first day after them.
 */
export function openDayFor(lastClosedMonth: string | null, day: string): string {
    if (!lastClosedMonth || monthOf(day) > lastClosedMonth) return day;
    const next = addMonths(lastClosedMonth, 1);
    return `${next.slice(0, 4)}-${next.slice(4, 6)}-01`;
}

/** May a month be closed? Only one that has ENDED (117933), not one already closed (117935), with no suggested expense left (117934). */
export function closeRefusal(month: string, todayDay: string, lastClosedMonth: string | null, suggestedUpToMonth: number): number {
    if (!/^\d{4}(0[1-9]|1[0-2])$/.test(month) || month >= monthOf(todayDay)) return 117933;
    if (lastClosedMonth && lastClosedMonth >= month) return 117935;
    if (suggestedUpToMonth > 0) return 117934;
    return 0;
}

/** Which cash document an entry is (TreasuryEntryInsert): it moves the cash box in -> uplatnica, out -> isplatnica; else none. */
export function cashDocKind(e: Pick<MovingEntry, 'AccountID' | 'ToAccountID' | 'Kind'>, cashAccountID: number): CashDocKind | null {
    if (!cashAccountID) return null;
    if (e.AccountID === cashAccountID) return e.Kind === 'in' ? 'uplatnica' : 'isplatnica';
    if (e.Kind === 'transfer' && e.ToAccountID === cashAccountID) return 'uplatnica';
    return null;
}

/** "U-3/2026" | "I-1/2026" | '' -- the cash document's number as it is printed and searched. */
export function cashDocLabel(kind: unknown, no: unknown, year: unknown): string {
    if (!kind || !no) return '';
    return `${kind === 'uplatnica' ? 'U' : 'I'}-${String(no)}/${String(year ?? '')}`;
}

/**
 * A PAYMENT'S ENTRIES (TreasuryPaymentHook): its allocations by the charges' income type; the REST (the member's credit) goes
 * with the largest part, else the type of the member's last fee, else membership. Largest first (ties by the type's code).
 */
export function paymentEntryParts(amountCents: number, allocations: Array<{ type: string; cents: number }>, lastFeeType: string | null): Array<{ type: string; cents: number }> {
    const parts = new Map<string, number>();
    for (const a of allocations) parts.set(a.type, (parts.get(a.type) ?? 0) + a.cents);
    const sorted = () => [...parts.entries()].map(([type, cents]) => ({ type, cents })).sort((x, y) => y.cents - x.cents || (x.type < y.type ? -1 : x.type > y.type ? 1 : 0));
    const rest = amountCents - [...parts.values()].reduce((s, c) => s + c, 0);
    if (rest > 0) {
        const type = sorted()[0]?.type ?? lastFeeType ?? 'membership';
        parts.set(type, (parts.get(type) ?? 0) + rest);
    }
    return sorted();
}

/** A storno of an entry: the same kind, accounts and type, the amount negative. */
export function stornoOf<T extends Pick<MovingEntry, 'Kind' | 'AmountCents'>>(e: T): T {
    return { ...e, AmountCents: -e.AmountCents };
}

// ---- the accountant's export ---------------------------------------------------------------------------------------------

/** The kinds as the exports print them (Croatian: a file the club keeps). */
export const KIND_WORDS_HR: Record<string, string> = { in: 'primitak', out: 'izdatak', transfer: 'prijenos' };
export const SOURCE_WORDS_HR: Record<string, string> = { hand: 'ručno', payment: 'uplata članarine', bank_line: 'izvod' };
export const STATUS_WORDS_HR: Record<string, string> = { booked: 'proknjiženo', suggested: 'predloženo (bez vrste)' };

/** 1234 -> '12,34' (a Croatian decimal comma; a minus for a storno). */
export function eurText(cents: number): string {
    const neg = cents < 0; const abs = Math.abs(Math.round(cents));
    return `${neg ? '-' : ''}${String(Math.floor(abs / 100))},${String(abs % 100).padStart(2, '0')}`;
}

/** The export's columns, in order (the CSV's header and the Excel's). */
export const EXPORT_COLUMNS = [
    'Datum', 'Račun', 'Prema računu', 'Vrsta kretanja', 'Vrsta', 'Iznos (EUR)', 'Primitak (EUR)', 'Izdatak (EUR)', 'Opis', 'Partner', 'OIB partnera',
    'Broj računa / dokumenta', 'Blagajnički dokument', 'Član (broj)', 'Član', 'Izvor', 'Stanje', 'Storno unosa', 'Storniran unosom', 'Razlog storna',
    'Referenca banke', 'Prilozi', 'Unio', 'Uneseno', 'ID unosa',
] as const;

/**
 * A CSV cell: `;`-separated, quoted when it must be, and a cell that starts with = + - @ escaped (PLAN §5.12) -- except a plain
 * number ("-12,34", a storno's amount), which no spreadsheet runs as a formula.
 */
export function csvCell(v: string): string {
    const s = /^[=+\-@\t\r]/.test(v) && !/^-\d+(,\d+)?$/.test(v) ? `'${v}` : v;
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** A name safe inside a ZIP: no path, no odd characters, at most n characters. */
export function zipSafe(name: string, n = 80): string {
    const base = name.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').replace(/\s+/g, ' ').trim();
    return (base || 'prilog').slice(0, n);
}
