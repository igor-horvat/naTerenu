import { cellText } from '../../../common/database/resultSets';
import { inviteTokenHash, newInviteToken } from '../clubs/inviteToken';
import { periodOf } from '../fees/feeRules';
import { HUB3_MAX, SLIP_PURPOSE_CODE, hub3Amount, hub3FieldValues, hub3Text, type Hub3Fields } from './hub3';

/**
 * THE SLIPS' RULES AS PURE FUNCTIONS (task 13; PLAN §4.4). The procedures decide who gets a slip and when
 * (SlipsMakeForCharge, MemberPayersFill, ClubSendCheck, ClubSlipAccountCheck) and the view SlipCharges says what a slip
 * prints and whether it may be paid; these are the TypeScript halves: what the barcode carries, the description, the
 * copy buttons' values, the alert's words, and slipState() -- the view's CASE as a function (slips.spec.ts holds the two
 * together).
 */

/** Model HR01 (task 12's references), and the purpose code (hub3.ts: OTHR, and why). */
export const SLIP_MODEL = 'HR01';
export { SLIP_PURPOSE_CODE };
/** The batch PDF's limit (one page per slip): a bigger one is refused (117628) -- narrow it by period, group or run. */
export const SLIP_BATCH_MAX = 1000;
/** The worker: mails per run (a run a minute, plus a kick right after an issue). */
export const SLIP_MAILS_PER_RUN = 60;

/**
 * THE SLIP'S STATE (the view SlipCharges' SlipState; a slip row's ReplacedAt overrides it with 'replaced'):
 *   open         it may be paid: the barcode, the PDF, the copy buttons
 *   replaced     the charge was cancelled and issued again (or its amount changed), or split into instalments (task 77):
 *                "Zamijenjeno"
 *   cancelled | paid | written_off   nothing to pay: the link is dead and says so
 *   unavailable  the club is neither active nor paused
 *   noAccount    the club has no default account now ("a club with no default IBAN cannot issue slips")
 *   none         not a charge a slip is for (an opening credit, a refund, a transfer: task 77; no reference)
 */
export const SLIP_STATES = ['open', 'replaced', 'cancelled', 'paid', 'written_off', 'unavailable', 'noAccount', 'none'] as const;
export type SlipState = (typeof SLIP_STATES)[number];

export interface SlipStateInput {
    kind: 'fee' | 'opening' | 'opening_credit' | 'refund' | 'transfer_out' | 'transfer_in';
    reference: string;
    status: 'open' | 'partly' | 'paid' | 'cancelled' | 'written_off';
    amountCents: number;
    paidCents: number;
    clubStatus: 'requested' | 'setup' | 'active' | 'paused' | 'closed';
    hasAccount: boolean;
    /** A newer live charge of the same member, plan and period (any period for a season plan or an opening). */
    hasNewerLiveSibling: boolean;
    /** This slip row was replaced (Slips.ReplacedAt). */
    slipReplaced?: boolean;
    /** Task 77: the charge was split into instalments (Instalments > 0, InstalmentNo 0: the parent). */
    splitParent?: boolean;
}

/** The view's CASE, in the same order. */
export function slipState(c: SlipStateInput): SlipState {
    if (c.slipReplaced) return 'replaced';
    if ((c.kind !== 'fee' && c.kind !== 'opening') || c.reference === '') return 'none';
    if (c.status === 'cancelled' && c.splitParent) return 'replaced';
    if (c.status === 'cancelled') return c.hasNewerLiveSibling ? 'replaced' : 'cancelled';
    if (c.status === 'written_off') return 'written_off';
    if (c.status === 'paid' || c.paidCents >= c.amountCents) return 'paid';
    if (c.clubStatus !== 'active' && c.clubStatus !== 'paused') return 'unavailable';
    if (!c.hasAccount) return 'noAccount';
    return 'open';
}

/** "Luka H." -- how a child is named on a slip, in a mail subject and in an alert (the full surname is on the PDF). */
export const memberShort = (name: unknown, surname: unknown): string => {
    const n = cellText(name).trim();
    const s = cellText(surname).trim();
    return s ? `${n} ${[...s][0]}.`.trim() : n;
};

/** '202703' -> '03/2027'. */
export const periodSlash = (period: string): string => (/^\d{6}$/.test(period) ? `${period.slice(4, 6)}/${period.slice(0, 4)}` : period);

/**
 * THE DESCRIPTION (opis plaćanja, 35 characters; PLAN §4.4 step 2: "Članarina 03/2027 Luka H."): the plan's name (an
 * opening debt: "Početno stanje"), the period and the child. ALWAYS CROATIAN: it travels with the payment to the club's
 * bank statement, where the treasurer reads it (task 14). When it does not fit, THE PLAN'S NAME IS CUT, never the period
 * or the child; only the allowed characters (hub3Text).
 */
export function slipDescription(r: { kind: unknown; planName: unknown; period: unknown; memberName: unknown; memberSurname: unknown }): string {
    const tail = hub3Text(`${periodSlash(cellText(r.period))} ${memberShort(r.memberName, r.memberSurname)}`, HUB3_MAX.description);
    const head = hub3Text(cellText(r.kind) === 'opening' ? 'Početno stanje' : cellText(r.planName) || 'Članarina', HUB3_MAX.description);
    const room = HUB3_MAX.description - [...tail].length - 1;
    if (room <= 0) return [...tail].slice(0, HUB3_MAX.description).join('');
    const cut = [...head].slice(0, room).join('').trimEnd();
    return hub3Text(`${cut} ${tail}`, HUB3_MAX.description);
}

/** A slip row (MemberSlipGet / SlipPublicGet / ClubSlipsBatchGet / SlipMailClaim: the view's printed columns + the payer). */
export type SlipRow = Record<string, unknown>;

/** The payer's name as the row carries it (PayerName, or PayerName + PayerSurname from the worker's claim). */
const payerNameOf = (row: SlipRow): string =>
    [cellText(row['PayerName']), cellText(row['PayerSurname'])].filter(Boolean).join(' ').trim();

/** THE 14 HUB3 FIELDS OF A SLIP ROW: the open rest, the payer, the recipient exactly as the bank has it, HR01, OTHR. */
export function slipHub3Fields(row: SlipRow): Hub3Fields {
    return {
        amountCents: Number(row['OpenCents'] ?? 0),
        payerName: payerNameOf(row),
        payerStreet: cellText(row['PayerStreet']),
        payerCity: cellText(row['PayerCity']),
        recipientName: cellText(row['RecipientName']),
        recipientStreet: cellText(row['RecipientStreet']),
        recipientCity: cellText(row['RecipientCity']),
        iban: cellText(row['Iban']),
        model: cellText(row['Model']) || SLIP_MODEL,
        reference: cellText(row['Reference']),
        purpose: SLIP_PURPOSE_CODE,
        // task 77: a family slip carries its own description (familyFeesRules.ts familyDescription: "Članarine 01/2027 Luka H., Ana H.")
        description: cellText(row['Description'])
            ? hub3Text(cellText(row['Description']), HUB3_MAX.description)
            : slipDescription({ kind: row['Kind'], planName: row['PlanName'], period: row['Period'], memberName: row['MemberName'], memberSurname: row['MemberSurname'] }),
    };
}

/** "HR29 2360 0001 1023 4567 8" */
export const ibanGroups = (iban: string): string => iban.replace(/\s/g, '').replace(/(.{4})/g, '$1 ').trim();

/** 3600 -> "36,00" (hr) / "36.00" (en); no sign (a slip is never below zero). */
export function centsText(cents: number, lang: 'hr' | 'en' = 'hr'): string {
    const n = Math.max(0, Math.round(Number(cents) || 0));
    const whole = String(Math.floor(n / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'hr' ? '.' : ',');
    return `${whole}${lang === 'hr' ? ',' : '.'}${String(n % 100).padStart(2, '0')}`;
}

/**
 * WHAT THE COPY BUTTONS COPY (PLAN §4.4 step 5: the IBAN, the model and reference, the amount, the description) --
 * exactly what the barcode carries, so a payer who types instead of scanning types the same thing. The amount is
 * Croatian ("36,00"): what a Croatian banking app takes.
 */
export function slipCopyValues(row: SlipRow): { Iban: string; Model: string; Reference: string; ModelReference: string; Amount: string; Description: string; Recipient: string } {
    const f = hub3FieldValues(slipHub3Fields(row));
    return {
        Iban: f[9], Model: f[10], Reference: f[11], ModelReference: `${f[10]} ${f[11]}`.trim(),
        Amount: centsText(Number(row['OpenCents'] ?? 0), 'hr'), Description: f[13], Recipient: f[6],
    };
}

/** The alert (and the push's message) of one mail: "NK Primjer: Luka H., 36,00 €" (two slips: their sum). */
export const slipAlertMessage = (clubName: string, member: string, totalCents: number, lang: 'hr' | 'en'): string =>
    `${clubName.replace(/[\r\n]+/g, ' ').trim()}: ${member}, ${centsText(totalCents, lang)} €`.slice(0, 255);

/** A slip link's token: a random UUIDv4 the worker makes and mails ONCE (<web>/u/<token>); only its SHA-256 is stored. */
export const newSlipToken = newInviteToken;
export const slipTokenHash = inviteTokenHash;
/** Does this look like a link's token at all (anything else is a 404 without asking the database)? */
export const isSlipToken = (t: unknown): boolean => typeof t === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(t);

/** The sample slip (ClubSlipSampleGet): a MADE-UP member ("Luka H.", member number 0: its reference matches nobody). */
export function sampleSlipRow(s: Record<string, unknown>, lang: 'hr' | 'en', today: string, reference: string | null): SlipRow {
    const period = periodOf(today);
    const due = `${period.slice(0, 4)}-${period.slice(4, 6)}-${String(Math.min(Math.max(Number(s['DueDay'] ?? 15), 1), 28)).padStart(2, '0')}`;
    return {
        State: 'open', Sample: 1, ChargeID: 0, Kind: 'fee', PlanName: cellText(s['PlanName']) || (lang === 'hr' ? 'Članarina' : 'Članarina'), Period: period,
        AmountCents: Number(s['AmountCents'] ?? 3500), PaidCents: 0, OpenCents: Number(s['AmountCents'] ?? 3500), DueDate: due, Model: SLIP_MODEL,
        Reference: reference ?? '', MemberNo: 0, MemberName: 'Luka', MemberSurname: 'Horvat', ClubName: s['ClubName'],
        RecipientName: s['RecipientName'], RecipientStreet: s['RecipientStreet'], RecipientCity: s['RecipientCity'], Iban: s['Iban'] ?? '',
        PayerName: lang === 'hr' ? 'Ana Horvat' : 'Ana Horvat', PayerStreet: 'Ilica 1', PayerCity: '10000 Zagreb',
    };
}

/** The amount field as the barcode carries it (for a test or a log line that must not hold a name). */
export const slipAmountField = (row: SlipRow): string => hub3Amount(Number(row['OpenCents'] ?? 0));
