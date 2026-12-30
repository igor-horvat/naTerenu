import { cellText } from '../../../common/database/resultSets';
import { isPeriod, mod11ini } from '../fees/feeReference';
import { type Hub3Fields, HUB3_MAX, hub3Text } from '../slips/hub3';
import { SLIP_PURPOSE_CODE, memberShort, periodSlash } from '../slips/slipRules';
import { FAMILY_NO_MAX, FAMILY_NO_MIN } from '../statements/statementRules';

/**
 * ONE PAYMENT FOR SEVERAL CHILDREN, INSTALMENTS AND CREDITS (task 77, PLAN §4.22): THE PURE TWINS of the procs in
 * mysql/proc/FamilyFees/ (familyFees.spec.ts reads the SQL against them, familyFees.db.spec.ts runs both). No card payments:
 * slips, the bank and cash only. The app prepares the data; it never sends money.
 */

export { FAMILY_NO_MAX, FAMILY_NO_MIN };

/** A family slip carries 2-30 open charges of members of ONE club (FamilyPickCheck, 118161). */
export const FAMILY_SLIP_MIN = 2;
export const FAMILY_SLIP_MAX = 30;
/** A charge splits into 2-12 instalments (ClubChargeInstalmentsSet, 118168), none more than two years on. */
export const INSTALMENTS_MIN = 2;
export const INSTALMENTS_MAX = 12;
export const INSTALMENT_YEARS = 2;
/** How a payer agreed to move a credit (CreditTransfers.AgreedHow; 118180). */
export const CREDIT_AGREED_HOW = ['in_person', 'phone', 'email', 'message'] as const;
export type CreditAgreedHow = (typeof CREDIT_AGREED_HOW)[number];
/** The kinds of charge task 77 added: no slip, no reminder, no reference (CreditPlanNoNext's 10001+). */
export const CREDIT_CHARGE_KINDS = ['refund', 'transfer_out', 'transfer_in'] as const;
/** A refund by bank is a payment order with no reference of ours: model HR99. */
export const REFUND_MODEL = 'HR99';

/**
 * A FAMILY SLIP'S REFERENCE (FamilyReference in SQL): HR01 `0-<YYYYMM>-<No><K>`, K = MOD11INI over all the digits -- P1 = 0 is
 * never a member number (they start at 1), the number is 10000 up (never a plan's, which stop at 9999). Null when it does
 * not fit.
 */
export function familyReference(no: number, period: string): string | null {
    if (!Number.isInteger(no) || no < FAMILY_NO_MIN || no > FAMILY_NO_MAX || !isPeriod(period)) return null;
    return `0-${period}-${String(no)}${String(mod11ini(`0${period}${String(no)}`))}`;
}

export interface FamilySplitCharge { memberID: number; chargeID: number; openCents: number; dueDate: string }
export interface FamilySplit {
    allocations: Array<{ memberID: number; chargeID: number; amountCents: number }>;
    creditCents: number;
    creditMemberID: number;
}

/**
 * HOW A FAMILY PAYMENT IS SPLIT (FamilySplitFill's twin; PLAN §4.22 step 2): THE WRITTEN ORDER -- the slip's charges still
 * open, THE OLDEST DUE FIRST (due date, then the charge's id), each up to what is open on it now; what is left is ONE member's
 * credit: the one picked when they are on the slip, else the member of the slip's oldest charge (`slipCharges` = every charge
 * the slip was made with, open or not, for that default).
 */
export function splitFamily(open: readonly FamilySplitCharge[], amountCents: number, creditMemberID = 0,
    slipCharges: readonly FamilySplitCharge[] = open): FamilySplit {
    const order = (a: FamilySplitCharge, b: FamilySplitCharge): number => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : a.chargeID - b.chargeID);
    let left = Math.max(0, Math.trunc(amountCents));
    const allocations: FamilySplit['allocations'] = [];
    for (const c of [...open].filter((x) => x.openCents > 0).sort(order)) {
        if (left <= 0) break;
        const take = Math.min(c.openCents, left);
        allocations.push({ memberID: c.memberID, chargeID: c.chargeID, amountCents: take });
        left -= take;
    }
    const onSlip = slipCharges.some((c) => c.memberID === creditMemberID);
    const oldest = [...slipCharges].sort(order)[0];
    return { allocations, creditCents: left, creditMemberID: creditMemberID > 0 && onSlip ? creditMemberID : (oldest?.memberID ?? 0) };
}

export type FamilySlipState = 'open' | 'changed' | 'paid' | 'replaced' | 'unavailable';

/**
 * A FAMILY SLIP'S STATE (FamilySlipSets' twin): replaced (a newer slip took one of its charges) | paid (nothing open on it) |
 * changed (a charge was paid separately, partly, cancelled: "the family slip says so and is made again") | unavailable (the
 * club takes no payments, or has no account) | open.
 */
export function familySlipState(s: { replaced: boolean; openCents: number; changed: number; clubStatus: string; iban: string | null }): FamilySlipState {
    if (s.replaced) return 'replaced';
    if (s.openCents === 0) return 'paid';
    if (s.changed > 0) return 'changed';
    if (!['active', 'paused'].includes(s.clubStatus) || !s.iban) return 'unavailable';
    return 'open';
}

/**
 * THE FAMILY SLIP'S DESCRIPTION (the HUB-3A field, 35 characters, always Croatian): "Članarine 01/2027 Luka H., Ana H." -- the
 * period is the oldest charge's; children shown as "Luka H.", once each, cut at the field's end (the reference carries the rest).
 */
export function familyDescription(period: string, members: ReadonlyArray<{ name: unknown; surname: unknown }>): string {
    const names: string[] = [];
    for (const m of members) {
        const s = memberShort(m.name, m.surname);
        if (s && !names.includes(s)) names.push(s);
    }
    return hub3Text(`Članarine ${periodSlash(period)} ${names.join(', ')}`.trim(), HUB3_MAX.description);
}

/** The family slip's HUB-3A row (slipHub3Fields reads it): the slip's amount, the maker as payer, its own description. */
export function familySlipRow(slip: Record<string, unknown>, charges: ReadonlyArray<Record<string, unknown>>): Record<string, unknown> {
    const oldest = charges[0];
    return {
        ...slip,
        OpenCents: Number(slip['AmountCents'] ?? 0),
        Kind: 'fee', PlanName: 'Zajednička uplatnica',
        MemberName: charges.map((c) => memberShort(c['Name'], c['Surname'])).filter((v, i, a) => v && a.indexOf(v) === i).join(', '),
        MemberSurname: '',
        DueDate: cellText(oldest?.['DueDate']).slice(0, 10),
        Description: familyDescription(cellText(slip['Period']), charges.map((c) => ({ name: c['Name'], surname: c['Surname'] }))),
    };
}

export interface InstalmentPart { DueDate: string; AmountCents: number }

/**
 * THE PARTS' RULE (ClubChargeInstalmentsSet's twin, 118168): 2-12 parts, each a day and a positive whole amount, THE SUM EXACTLY
 * THE CHARGE'S AMOUNT, the days strictly up, none before today, none more than two years on. Null = the parts hold.
 */
export function partsRefusal(parts: readonly InstalmentPart[], amountCents: number, today: string): string | null {
    const list: readonly InstalmentPart[] = Array.isArray(parts) ? parts : [];
    if (list.length < INSTALMENTS_MIN || list.length > INSTALMENTS_MAX) return '118168';
    const last = addYears(today, INSTALMENT_YEARS);
    let sum = 0; let prev = '';
    for (const p of list) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(p?.DueDate ?? '')) || !Number.isInteger(p?.AmountCents) || p.AmountCents <= 0) return '118168';
        if (p.DueDate < today || p.DueDate > last || (prev !== '' && p.DueDate <= prev)) return '118168';
        sum += p.AmountCents; prev = p.DueDate;
    }
    return sum === amountCents ? null : '118168';
}

/**
 * EVEN PARTS (what the console offers before the treasurer changes anything): n parts a month apart from the first day, the
 * cents left over by the division on the FIRST parts, one each -- so they add up to the cent. A day past the month's end
 * falls on its last day (31 January + 1 month = 28 / 29 February).
 */
export function evenParts(amountCents: number, n: number, firstDue: string): InstalmentPart[] {
    const count = Math.max(INSTALMENTS_MIN, Math.min(INSTALMENTS_MAX, Math.trunc(n)));
    const base = Math.floor(amountCents / count);
    const extra = amountCents - base * count;
    return Array.from({ length: count }, (_, i) => ({ DueDate: addMonths(firstDue, i), AmountCents: base + (i < extra ? 1 : 0) }));
}

/** 'YYYY-MM-DD' + n months, kept in the month (MySQL's DATE_ADD … INTERVAL n MONTH). */
export function addMonths(day: string, n: number): string {
    const [y, m, d] = day.split('-').map(Number);
    const t = y * 12 + (m - 1) + n;
    const ny = Math.floor(t / 12); const nm = (t % 12) + 1;
    const lastDay = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
    return `${String(ny).padStart(4, '0')}-${String(nm).padStart(2, '0')}-${String(Math.min(d, lastDay)).padStart(2, '0')}`;
}
const addYears = (day: string, n: number): string => addMonths(day, 12 * n);

/** Whether the parent may ask for instalments for a charge (InstalmentRequestAdd's 118167): an open plan charge or debt, not split. */
export function mayAskInstalments(c: { kind: string; feePlanID: number | null; status: string; instalments: number; instalmentNo: number }): boolean {
    return ((c.kind === 'fee' && (c.feePlanID ?? 0) > 0) || c.kind === 'opening') && ['open', 'partly'].includes(c.status) && c.instalments === 0 && c.instalmentNo === 0;
}

/** A refund's own check before the proc (ClubCreditRefund's 118174 / 118175): the method, the payee, a bank's IBAN, the credit. */
export function refundRefusal(r: { method: string; amountCents: number; creditCents: number; payeeName: string; payeeIban: string }): string | null {
    const iban = r.payeeIban.replace(/\s/g, '').toUpperCase();
    if (!['cash', 'bank'].includes(r.method) || r.payeeName.trim().length < 2 || (r.method === 'bank' && !/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban))) return '118175';
    if (!Number.isInteger(r.amountCents) || r.amountCents <= 0 || r.amountCents > r.creditCents) return '118174';
    return null;
}

/**
 * A REFUND BY BANK AS A PAYMENT ORDER (PLAN §4.22 step 5: "the app prepares the data; it never sends money"): THE CLUB PAYS,
 * the payee receives, model HR99 (no reference of ours), purpose OTHR -- the HUB-3A fields the treasurer copies (or scans
 * from the barcode) into the club's internet banking. CreditRefundSets gives the row.
 */
export function refundOrderFields(row: Record<string, unknown>): Hub3Fields {
    return {
        amountCents: Number(row['AmountCents'] ?? 0),
        payerName: cellText(row['ClubHolder']), payerStreet: cellText(row['ClubStreet']), payerCity: cellText(row['ClubCity']),
        recipientName: cellText(row['PayeeName']), recipientStreet: '', recipientCity: '',
        iban: cellText(row['PayeeIban']).replace(/\s/g, '').toUpperCase(),
        model: REFUND_MODEL, reference: '', purpose: SLIP_PURPOSE_CODE,
        description: hub3Text(cellText(row['Description']) || 'Povrat preplate', HUB3_MAX.description),
    };
}

/** Whether a transfer's agreement holds (ClubCreditTransfer's 118180): how, and a day in the last year, not in the future. */
export function agreementRefusal(how: string, on: string, today: string): string | null {
    if (!(CREDIT_AGREED_HOW as readonly string[]).includes(how) || !/^\d{4}-\d{2}-\d{2}$/.test(on) || on > today) return '118180';
    const yearAgo = new Date(Date.parse(`${today}T00:00:00Z`) - 366 * 86400000).toISOString().slice(0, 10);
    return on < yearAgo ? '118180' : null;
}
