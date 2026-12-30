import { createHash } from 'crypto';

import { REFERENCE_MODEL, isPeriod, isValidHr01, MAX_MEMBER_NO, MAX_PLAN_NO } from '../fees/feeReference';

/**
 * WHAT A BANK STATEMENT'S LINE IS, BEFORE THE DATABASE SEES IT (PLAN §4.5 steps 1-2, §5.12; task 14) -- pure functions,
 * shared by the camt.053 reader (camt053.ts) and the CSV reader (statementCsv.ts):
 *   - the amount and the day as Croatian banks print them (parseCents, parseDay);
 *   - OUR HR01 REFERENCE, FOUND in the structured creditor reference OR TYPED INTO THE DESCRIPTION, hyphens and spaces
 *     ignored, with its control digit checked (findFeeReference) -- the matching proc (BankLineMatch) then looks the
 *     charge up by it, or the member by its P1 alone;
 *   - THE LINE'S KEY that makes the same line twice add nothing (lineKey): the bank's own reference when the file gives
 *     one that is unique in it, else a hash of the day, in / out, the amount, the other party, the reference or the
 *     description and the line's n-th place among identical lines of the file;
 *   - the payer's name folded for PayerHints (nameKey);
 *   - the rows the import proc takes (lineRows).
 * Nothing here talks to the database; statements.spec.ts holds it to its cases.
 */

/** A statement file: at most 5 MB and 5000 lines (PLAN §5.12 "parsed in memory with limits"). */
export const MAX_STATEMENT_BYTES = 5 * 1024 * 1024;
export const MAX_STATEMENT_LINES = 5000;

/** The income types a line that is NOT A FEE keeps for task 22's treasury entry (PLAN §4.14 step 2's income types). */
/** Not a fee: an income type of the treasury (task 22), or 'transfer' = a deposit from the club's own cash box. */
export const NOT_FEE_TYPES = ['ticket', 'bar', 'rental', 'sponsorship', 'donation', 'grant', 'other', 'transfer'] as const;
export type NotFeeType = (typeof NOT_FEE_TYPES)[number];

export const LINE_STATUSES = ['matched', 'suggested', 'unmatched', 'not_fee', 'ignored', 'outgoing'] as const;
export type LineStatus = (typeof LINE_STATUSES)[number];

/** Why a line was suggested (BankLineMatch's `Why`), worded by the screens. */
export const SUGGEST_WHY = ['amountDiffers', 'chargePaid', 'chargeClosed', 'manualOnly', 'wrongDigit', 'noCharge', 'hintIban', 'hintName', 'nameInText',
    'payerContact', 'several',
    // task 77: a family slip's reference (BankLineFamilyMatch): less than the slip, more, a charge on it paid or changed since
    'familyShort', 'familyOver', 'familyChanged'] as const;

/** One line as read from a file, before it gets its key and its reference. Amounts are euro cents, always > 0. */
export interface RawLine {
    bankRef: string;
    bookingDate: string;          // YYYY-MM-DD
    valueDate: string | null;
    direction: 'in' | 'out';
    amountCents: number;
    partyName: string;
    partyIban: string;
    model: string;
    reference: string;
    description: string;
}

/** The whole file, whichever format it came in. */
export interface ParsedStatement {
    format: 'camt053' | 'csv';
    iban: string;                 // '' = the file does not say (a CSV): the account picked counts
    statementNo: string;
    seqNo: number | null;
    fromDate: string | null;
    toDate: string | null;
    openingCents: number | null;
    closingCents: number | null;
    lines: RawLine[];
    /** Lines in the file that are not booked (PDNG) or not in EUR: not imported, counted. */
    skipped: number;
}

/** Why a file was refused: the API's error code and, for a CSV, the row. */
export class StatementFileError extends Error {
    constructor(public readonly code: string, public readonly row: number | null = null) { super(code); }
}

// ---- small things ------------------------------------------------------------------------------------------------------

/** An IBAN as one word in capitals ("HR12 1001 0051 8630 0016 0" -> "HR1210010051863000160"). */
export const normalizeIban = (s: unknown): string => (typeof s === 'string' ? s : '').replace(/\s+/g, '').toUpperCase();
/** Looks like an IBAN (two letters, two digits, 11-30 more). */
export const looksLikeIban = (s: string): boolean => /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(normalizeIban(s));

/** Lowercase, no diacritics (č ć đ š ž), one space between words. */
export function fold(s: string): string {
    return s.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]+/g, ' ').trim();
}

/** The payer's name as a key for PayerHints: folded, the words SORTED ("HORVAT ANA" = "Ana Horvat" -> "ana horvat"). */
export function nameKey(name: string): string {
    return fold(name).split(' ').filter((w) => w.length > 0).sort().join(' ').slice(0, 140);
}

/** One line of text, no control characters, at most `max` characters. */
export function clean(s: unknown, max: number): string {
    // eslint-disable-next-line no-control-regex
    return (typeof s === 'string' ? s : s === null || s === undefined ? '' : String(s)).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

/**
 * An amount as a bank prints it -> integer cents (signed), or null. "1.234,56", "1234,56", "1 234,56", "1234.56",
 * "-35,00", "35,00 EUR", "+35", "(35,00)" (negative). At most two decimals; a lone separator followed by exactly three
 * digits is a thousands separator ("1.234" = 1234,00).
 */
export function parseCents(raw: unknown): number | null {
    let s = (typeof raw === 'number' ? String(raw) : typeof raw === 'string' ? raw : '').trim();
    if (s === '') return null;
    let negative = false;
    if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
    s = s.replace(/\s| |EUR|€|HRK|kn/gi, '');
    if (s.startsWith('-')) { negative = !negative; s = s.slice(1); } else if (s.startsWith('+')) s = s.slice(1);
    if (s.endsWith('-')) { negative = !negative; s = s.slice(0, -1); }
    if (!/^[\d.,']+$/.test(s) || !/\d/.test(s)) return null;
    s = s.replace(/'/g, '');
    const lastDot = s.lastIndexOf('.');
    const lastComma = s.lastIndexOf(',');
    let intPart = s;
    let frac = '';
    if (lastDot >= 0 && lastComma >= 0) {
        const dec = Math.max(lastDot, lastComma);
        intPart = s.slice(0, dec).replace(/[.,]/g, '');
        frac = s.slice(dec + 1);
    } else if (lastDot >= 0 || lastComma >= 0) {
        const sep = lastDot >= 0 ? '.' : ',';
        const parts = s.split(sep);
        if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && sep === '.')) {
            // "1.234.567" or "1.234": thousands
            if (!parts.slice(1).every((p) => p.length === 3)) return null;
            intPart = parts.join('');
        } else {
            intPart = parts[0];
            frac = parts[1] ?? '';
        }
    }
    if (!/^\d+$/.test(intPart || '0') || !/^\d{0,2}$/.test(frac)) return null;
    const cents = Number(intPart || '0') * 100 + Number((frac + '00').slice(0, 2));
    if (!Number.isSafeInteger(cents) || cents > 100_000_000_000) return null;
    return negative ? -cents : cents;
}

const pad2 = (n: number): string => String(n).padStart(2, '0');
const realDay = (y: number, m: number, d: number): string | null => {
    if (y < 2000 || y > 2099 || m < 1 || m > 12 || d < 1 || d > 31) return null;
    const t = new Date(Date.UTC(y, m - 1, d));
    if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
    return `${String(y)}-${pad2(m)}-${pad2(d)}`;
};

/**
 * A day as a bank prints it -> 'YYYY-MM-DD', or null: "05.11.2026", "5.11.2026.", "05.11.26", "2026-11-05",
 * "2026-11-05T10:00:00", "05/11/2026", "05-11-2026"; an Excel serial number (45966). Years 2000-2099 only.
 */
export function parseDay(raw: unknown): string | null {
    const s = (typeof raw === 'string' ? raw : typeof raw === 'number' ? String(raw) : '').trim();
    let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(s);
    if (m) return realDay(Number(m[1]), Number(m[2]), Number(m[3]));
    m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})\.?(?:\s.*)?$/.exec(s);
    if (m) {
        const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
        return realDay(y, Number(m[2]), Number(m[1]));
    }
    if (/^\d{5}$/.test(s)) {
        // Excel's day number (1900 system): 25569 = 1970-01-01
        const t = new Date((Number(s) - 25569) * 86400000);
        return realDay(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
    }
    return null;
}

// ---- our reference -------------------------------------------------------------------------------------------------------

/** OUR HR01 REFERENCE AS FOUND on a line. */
export interface FoundReference {
    /** 'P1-P2-P3K', normalised (no spaces). */
    content: string;
    source: 'structured' | 'description';
    /** the MOD11INI control digit holds (and the period is a real month) */
    valid: boolean;
    /** P1, the member number (null when it does not fit) */
    memberNo: number | null;
    /** P2 'YYYYMM' ('' when it is no month) */
    period: string;
    /** P3 without K: the plan's number (0 = the opening balance); null when it does not fit */
    planNo: number | null;
    /**
     * A FAMILY SLIP'S NUMBER (task 77, PLAN §4.22): the reference `0-<YYYYMM>-<No><K>` -- P1 0, No 10000-9999999 -- with its
     * control digit holding and a real month; null otherwise (a family reference with a wrong digit is no reference at all:
     * the line goes on to the payer's hints). `valid` stays false for it: `valid` is a MEMBER's reference.
     */
    familyNo: number | null;
}

/** The family slips' numbers (FamilyReference in SQL): 10000 up, at most 7 digits. */
export const FAMILY_NO_MIN = 10000;
export const FAMILY_NO_MAX = 9999999;

/** "HR01 1042-202703-36", "HR011042-202703-36", "HR 01 ..." -> { model 'HR01', rest }; "RF18..." -> RF; else model ''. */
export function splitModel(model: string, reference: string): { model: string; reference: string } {
    const m = clean(model, 10).replace(/\s+/g, '').toUpperCase();
    const r = clean(reference, 60);
    const prefixed = /^(HR)\s*(\d{2})\s*[:.]?\s*(.*)$/i.exec(r);
    if (prefixed && (m === '' || m === `HR${prefixed[2]}`)) return { model: `HR${prefixed[2]}`, reference: prefixed[3].trim() };
    if (/^RF\d{2}/i.test(r) && m === '') return { model: 'RF', reference: r };
    return { model: m, reference: r };
}

/**
 * Our reference's three parts from what a person typed: "5-202611-27", "5 - 202611 - 27", "520261127" (no hyphens: the
 * month finds the parts). Null when it is not three parts that could be ours.
 */
function parts(raw: string): { p1: string; p2: string; p3k: string } | null {
    const c = raw.replace(/[–—]/g, '-').replace(/\s+/g, '');
    let m = /^(\d{1,12})-(\d{1,12})-(\d{1,12})$/.exec(c);
    if (m) return { p1: m[1], p2: m[2], p3k: m[3] };
    m = /^(\d{1,12})-(\d{1,12})$/.exec(c);
    if (m && m[2].length >= 8) {
        // "5-20261127": the period and P3 run together
        return { p1: m[1], p2: m[2].slice(0, 6), p3k: m[2].slice(6) };
    }
    // a family slip's "0202612100013": P1 0, the month, the slip's number and K run together
    if (/^0\d{12,14}$/.test(c) && isPeriod(c.slice(1, 7))) return { p1: '0', p2: c.slice(1, 7), p3k: c.slice(7) };
    if (/^\d{9,20}$/.test(c)) {
        for (let i = 1; i <= 9 && i + 8 <= c.length; i++) {
            const p2 = c.slice(i, i + 6);
            const p3k = c.slice(i + 6);
            if (c[0] !== '0' && isPeriod(p2) && p3k.length >= 2 && p3k.length <= 5) return { p1: c.slice(0, i), p2, p3k };
        }
    }
    return null;
}

function asFound(raw: string, source: FoundReference['source']): FoundReference | null {
    const p = parts(raw);
    if (!p) return null;
    const content = `${p.p1}-${p.p2}-${p.p3k}`;
    const memberNo = /^[1-9]\d{0,8}$/.test(p.p1) && Number(p.p1) <= MAX_MEMBER_NO ? Number(p.p1) : null;
    const planDigits = p.p3k.slice(0, -1);
    const planNo = p.p3k.length >= 2 && (planDigits === '0' || !planDigits.startsWith('0')) && Number(planDigits) <= MAX_PLAN_NO ? Number(planDigits) : null;
    const period = isPeriod(p.p2) ? p.p2 : '';
    if (p.p1 === '0') {
        // task 77: a family slip's reference, or nothing
        const no = /^[1-9]\d{4,6}$/.test(planDigits) ? Number(planDigits) : 0;
        const ok = no >= FAMILY_NO_MIN && no <= FAMILY_NO_MAX && period !== '' && isValidHr01(content);
        return ok ? { content, source, valid: false, memberNo: null, period, planNo: null, familyNo: no } : null;
    }
    const valid = memberNo !== null && planNo !== null && period !== '' && isValidHr01(content);
    if (memberNo === null && !valid) return null;
    return { content, source, valid, memberNo, period, planNo, familyNo: null };
}

const DESC_PATTERNS: RegExp[] = [
    // "HR01 5-202611-27", "HR 01: 5 - 202611 - 27"
    /HR\s*0?1\s*[:.]?\s*(\d{1,12}\s*[-–]\s*\d{1,12}\s*[-–]\s*\d{1,12})(?![\d-])/gi,
    // "HR01 520261127" (the digits run together)
    /HR\s*0?1\s*[:.]?\s*(\d{9,20})(?!\d)/gi,
    // "5-202611-27" alone: the month in the middle makes it ours
    /(?<![\d-])(\d{1,9}\s?[-–]\s?20\d{2}(?:0[1-9]|1[0-2])\s?[-–]\s?\d{2,5})(?![\d-])/g,
    // task 77: a family slip's "0-202612-100013" alone (its number and K are 6-8 digits)
    /(?<![\d-])(0\s?[-–]\s?20\d{2}(?:0[1-9]|1[0-2])\s?[-–]\s?\d{6,8})(?![\d-])/g,
];

/**
 * OUR HR01 REFERENCE ON A LINE (PLAN §4.5 step 2: "the model and reference (hyphens and spaces ignored, the control digit
 * checked, also when typed into the description)"): the structured model + reference first (a model other than HR01 is
 * not ours), then every place the description has one. The first with a VALID control digit wins; else the first whose
 * P1 could be a member number (a mistyped reference still finds the member); else null.
 */
export function findFeeReference(line: { model: string; reference: string; description: string }): FoundReference | null {
    const found: FoundReference[] = [];
    const s = splitModel(line.model, line.reference);
    if (s.reference !== '' && (s.model === REFERENCE_MODEL || (s.model === '' && /-/.test(s.reference)))) {
        const f = asFound(s.reference, 'structured');
        if (f) found.push(f);
    }
    const text = clean(line.description, 500);
    for (const re of DESC_PATTERNS) {
        re.lastIndex = 0;
        for (let m = re.exec(text); m; m = re.exec(text)) {
            const f = asFound(m[1], 'description');
            if (f && !found.some((x) => x.content === f.content)) found.push(f);
        }
    }
    return found.find((f) => f.valid || f.familyNo !== null) ?? found.find((f) => f.memberNo !== null) ?? null;
}

// ---- the line's key ---------------------------------------------------------------------------------------------------

const sha256 = (s: string): string => createHash('sha256').update(s, 'utf8').digest('hex');

/** What makes two lines "the same line" when the bank gives no reference of its own. */
export function lineFingerprint(l: RawLine): string {
    const ref = `${l.model}${l.reference}`.replace(/[\s-]/g, '').toUpperCase();
    return [l.bookingDate, l.direction, String(l.amountCents), normalizeIban(l.partyIban) || nameKey(l.partyName), ref || fold(l.description)].join('|');
}

/**
 * Every line's key, in the file's order: 'r:<bank reference>' when the bank's reference is given and unique in the file,
 * else 'h:' + SHA-256 of the fingerprint and its n-th place among identical lines of the file. The same file again (or a
 * later file of the same account with the same lines) gives the same keys -- UK_BankTransactions_Line adds nothing.
 */
export function lineKeys(lines: readonly RawLine[]): string[] {
    const refCount = new Map<string, number>();
    for (const l of lines) if (l.bankRef) refCount.set(l.bankRef, (refCount.get(l.bankRef) ?? 0) + 1);
    const seen = new Map<string, number>();
    return lines.map((l) => {
        const ref = clean(l.bankRef, 200);
        if (ref && refCount.get(l.bankRef) === 1) return ref.length <= 78 ? `r:${ref}` : `r:${sha256(ref)}`;
        const fp = lineFingerprint(l);
        const n = (seen.get(fp) ?? 0) + 1;
        seen.set(fp, n);
        return `h:${sha256(`${fp}|${String(n)}`)}`;
    });
}

/** The import proc's rows (ClubStatementImport's _Lines): short keys, every text cut to its column. */
export function lineRows(lines: readonly RawLine[], ibanHash: (iban: string) => string): Array<Record<string, unknown>> {
    const keys = lineKeys(lines);
    return lines.map((l, i) => {
        const ref = l.direction === 'in' ? findFeeReference(l) : null;
        const iban = normalizeIban(l.partyIban);
        const split = splitModel(l.model, l.reference);
        return {
            k: keys[i], r: clean(l.bankRef, 64), d: l.bookingDate, v: l.valueDate, io: l.direction, a: l.amountCents,
            pn: clean(l.partyName, 140), pi: iban.slice(0, 34), ph: iban ? ibanHash(iban) : '', pk: nameKey(l.partyName),
            m: split.model.slice(0, 4), rf: split.reference.slice(0, 35), ds: clean(l.description, 500),
            f: ref?.content ?? '', fs: ref?.source ?? '', fv: ref?.valid ? 1 : 0, fm: ref?.memberNo ?? null, fp: ref?.period ?? '', fl: ref?.planNo ?? null,
            ff: ref?.familyNo ?? null,
        };
    });
}

/** The booked lines' sums: what the balance check adds to the opening balance. */
export function lineTotals(lines: readonly RawLine[]): { creditCents: number; debitCents: number } {
    let creditCents = 0;
    let debitCents = 0;
    for (const l of lines) {
        if (l.direction === 'in') creditCents += l.amountCents; else debitCents += l.amountCents;
    }
    return { creditCents, debitCents };
}

/** The scope of a payer IBAN's keyed hash (FieldCrypto): per club, so two clubs' hints never meet. */
export const payerIbanScope = (clubID: number): string => `payer-iban:${String(clubID)}`;
