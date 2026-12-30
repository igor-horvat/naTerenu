import { normHeader } from '../members/import/importColumns';
import { isPeriod } from './feeReference';

/**
 * FEES in one readable place (PLAN §4.3, §4.4 step 1, §5.5, §5.12; task 12). THE PROCEDURES DECIDE (mysql/proc/Fees/);
 * these constants and pure functions say the same thing for the DTOs, the screens and the specs -- fees.spec.ts holds
 * the procs to this file by reading their SQL, fees.db.spec.ts runs both against the local database.
 */

/** FeePlans.IncomeType: the type decides the tax treatment (RESEARCH §4.3). NO INVOICE IS ISSUED for any of them. */
export const INCOME_TYPES = ['membership', 'training', 'camp', 'event_fee', 'other'] as const;
export type IncomeType = (typeof INCOME_TYPES)[number];
/** The types whose plan form warns "Za kotizaciju je potreban račun za svakog platitelja: izdajte ga izvan aplikacije". */
export const INVOICE_WARNING_TYPES: readonly IncomeType[] = ['camp', 'event_fee'];
/** Whether a plain-case udruga owes an invoice for a training fee is NOT RESEARCHED: the accountant answers (PLAN §9 q. 15). */
export const ACCOUNTANT_QUESTION_TYPES: readonly IncomeType[] = ['training'];
/** The two opinions of Porezna uprava the plan form links (RESEARCH §4.3). */
export const TAX_OPINIONS = [
    { date: '2026-05-20', about: 'membership', url: 'https://porezna-uprava.gov.hr/Misljenja/Detaljno/2720' },
    { date: '2026-06-19', about: 'event_fee', url: 'https://porezna-uprava.gov.hr/Misljenja/Detaljno/2741' },
] as const;

export const RHYTHMS = ['monthly', 'season', 'term', 'one_off'] as const;
export type Rhythm = (typeof RHYTHMS)[number];
export const RULE_KINDS = ['discount', 'exempt', 'other_plan'] as const;
export const RULE_REASONS = ['sibling', 'social', 'scholarship', 'other'] as const;
export const CHARGE_KINDS = ['fee', 'opening', 'opening_credit', 'refund', 'transfer_out', 'transfer_in'] as const;
export const CHARGE_STATUSES = ['open', 'partly', 'paid', 'cancelled', 'written_off'] as const;
export const CHARGE_FILTERS = ['unpaid', 'overdue', 'paid', 'cancelled', 'written_off'] as const;
export const RUN_STATUSES = ['draft', 'issued'] as const;
export const OPENING_KINDS = ['debt', 'credit'] as const;
export const MAX_AMOUNT_CENTS = 100_000_000;
/**
 * "Owes long": the oldest overdue charge was due this many days ago or more (the view MemberFeeState). Since task 15 it
 * is THE CLUB'S "OPOMENA" STEP (DunningSteps 'warning'.Days, MemberFeeState.OwesLongDays): this is its default (21, the
 * plan's) -- dunningRules.ts DUNNING_DEFAULTS.warning.Days, held equal by dunning.spec.ts.
 */
export const OWES_LONG_DAYS = 21;

// ---- periods ---------------------------------------------------------------------------------------------------------

/** 'YYYY-MM-DD' -> 'YYYYMM'. */
export const periodOf = (day: string): string => `${day.slice(0, 4)}${day.slice(5, 7)}`;
export const nextPeriod = (period: string): string => {
    const y = Number(period.slice(0, 4)); const m = Number(period.slice(4, 6));
    return m === 12 ? `${String(y + 1)}01` : `${String(y)}${String(m + 1).padStart(2, '0')}`;
};
/** '202611' -> '11/2026' (how a charge names its period). */
export const periodLabel = (period: string): string => (isPeriod(period) ? `${period.slice(4, 6)}/${period.slice(0, 4)}` : period);

/**
 * THE PERIOD THE DAILY JOB DRAFTS (ChargeRunsDaily applies the same rule in SQL): from the club's day on -- the club's
 * day up to the 15th: THIS month (day 1: on 1 March, March); after the 15th: NEXT month (day 25: on 25 February,
 * March). Before the club's day in a month: nothing (null).
 */
export function runPeriodFor(day: string, runDay: number): string | null {
    if (Number(day.slice(8, 10)) < runDay) return null;
    const now = periodOf(day);
    return runDay <= 15 ? now : nextPeriod(now);
}

// ---- which plans run, whom they reach ---------------------------------------------------------------------------------

export interface PlanShape {
    Active: number; Rhythm: string; Months: string; OneOffDate: string | null;
    SeasonStart: string; SeasonEnd: string;
    GroupIDs: readonly number[]; Categories: readonly string[];
}
const months = (csv: string): number[] => csv.split(',').map((x) => Number(x)).filter((n) => Number.isInteger(n) && n >= 1 && n <= 12);

/** Does a plan make charges in a period (FeeRunCandidates, step 1)? */
export function planRunsIn(p: PlanShape, period: string): boolean {
    if (!p.Active || !isPeriod(period)) return false;
    if (period < periodOf(p.SeasonStart) || period > periodOf(p.SeasonEnd)) return false;
    const month = Number(period.slice(4, 6));
    const list = months(p.Months);
    switch (p.Rhythm) {
        case 'monthly': return list.length === 0 || list.includes(month);
        case 'term': return list.includes(month);
        case 'season': {
            if (list.length === 0) return true;                  // from the season's start on
            const startYear = Number(p.SeasonStart.slice(0, 4)); const startMonth = Number(p.SeasonStart.slice(5, 7));
            const from = `${String(startYear + (list[0] >= startMonth ? 0 : 1))}${String(list[0]).padStart(2, '0')}`;
            return period >= from;
        }
        case 'one_off': return !!p.OneOffDate && periodOf(p.OneOffDate) === period;
        default: return false;
    }
}

export interface MemberShape { LeftDate: string | null; JoinedDate: string | null; Category: string; GroupIDs: readonly number[] }
/** Does a plan reach a member in a period (FeeRunCandidates, step 2)? A MEMBER WHO LEFT GETS NO NEW CHARGES. */
export function planReaches(p: Pick<PlanShape, 'GroupIDs' | 'Categories'>, m: MemberShape, period: string): boolean {
    if (m.LeftDate) return false;
    if (m.JoinedDate && periodOf(m.JoinedDate) > period) return false;
    if (p.GroupIDs.length === 0 && p.Categories.length === 0) return false;
    if (p.Categories.length > 0 && !p.Categories.includes(m.Category)) return false;
    if (p.GroupIDs.length > 0 && !p.GroupIDs.some((g) => m.GroupIDs.includes(g))) return false;
    return true;
}

// ---- the amount -------------------------------------------------------------------------------------------------------

export interface FeeRule {
    Kind: string; FeePlanID: number | null; Percent: number; AmountCents: number;
    FromDate: string | null; ToDate: string | null; EndedAt?: string | null; OtherPlanID?: number | null;
}
/** Does a rule hold for a plan in a period: not ended, about this plan or every plan, the month within from - to. */
export function ruleHolds(r: FeeRule, planID: number, period: string): boolean {
    if (r.EndedAt) return false;
    if (r.FeePlanID !== null && r.FeePlanID !== planID) return false;
    if (r.FromDate && periodOf(r.FromDate) > period) return false;
    if (r.ToDate && periodOf(r.ToDate) < period) return false;
    return true;
}
/**
 * WHAT ONE MEMBER PAYS FOR ONE PLAN IN ONE PERIOD (FeeMemberPlanAmount is the same in SQL): an exemption wins; else the
 * percents are ADDED (at most 100) and taken off the plan's amount rounded half up to a cent, then the amounts in
 * cents; never below zero.
 */
export function chargeAmount(baseCents: number, rules: readonly FeeRule[], planID: number, period: string): { discount: number; amount: number; exempt: boolean } {
    const held = rules.filter((r) => (r.Kind === 'discount' || r.Kind === 'exempt') && ruleHolds(r, planID, period));
    if (held.some((r) => r.Kind === 'exempt')) return { discount: baseCents, amount: 0, exempt: true };
    const percent = Math.min(100, held.reduce((s, r) => s + r.Percent, 0));
    const off = Math.floor((baseCents * percent + 50) / 100) + held.reduce((s, r) => s + r.AmountCents, 0);
    const discount = Math.min(baseCents, off);
    return { discount, amount: baseCents - discount, exempt: false };
}

/** A plan's due date in a period: its due day in that month (1..28); a one-off: its date. */
export function dueDateFor(p: { Rhythm: string; DueDay: number; OneOffDate: string | null }, period: string): string {
    if (p.Rhythm === 'one_off' && p.OneOffDate) return p.OneOffDate;
    return `${period.slice(0, 4)}-${period.slice(4, 6)}-${String(Math.min(Math.max(p.DueDay, 1), 28)).padStart(2, '0')}`;
}

// ---- owes / owes long, and who sees what ------------------------------------------------------------------------------

export type FeeState = 'ok' | 'warn' | 'bad';
const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
/** The view MemberFeeState's rule: ok = nothing overdue (or nothing owed); warn = owes; bad = owes long (the club's warning step). */
export function feeState(balanceCents: number, overdueCents: number, oldestOverdue: string | null, today: string, owesLongDays = OWES_LONG_DAYS): FeeState {
    if (balanceCents <= 0 || overdueCents <= 0 || !oldestOverdue) return 'ok';
    return daysBetween(oldestOverdue, today) >= owesLongDays ? 'bad' : 'warn';
}

export interface FeeRoleFlags { isPresident: boolean; isTreasurer: boolean; isSecretary: boolean; isCoach: boolean; isTeamManager: boolean }
/**
 * WHAT A CLUB ROLE SEES OF A MEMBER'S FEES (PLAN §2.1, §4.3 step 8; ClubMemberFeesGet): the president and the treasurer
 * the card with amounts; the secretary ONLY "owes / doesn't"; a coach and a team manager ONE ICON, never an amount.
 */
export type FeeView = 'card' | 'owes' | 'icon';
export function feeView(r: FeeRoleFlags): FeeView | null {
    if (r.isPresident || r.isTreasurer) return 'card';
    if (r.isSecretary) return 'owes';
    if (r.isCoach || r.isTeamManager) return 'icon';
    return null;
}
/** Fee plans, runs, charges, discounts, opening balances: the treasurer and the president. */
export const mayManageFees = (r: FeeRoleFlags): boolean => r.isPresident || r.isTreasurer;
/** What ClubMemberFeesGet's `state` row carries per view, and nothing else. */
export const FEE_STATE_FIELDS: Readonly<Record<FeeView, readonly string[]>> = {
    // task 14: the member's credit (the view MemberCredits) on the card; task 15: the club's "owes long" days
    card: ['BalanceCents', 'OverdueCents', 'FeeState', 'OwesLongDays', 'CreditCents'],
    owes: ['Owes'],
    icon: ['FeeState'],
};
/** What no secretary's, coach's or team manager's answer may carry. */
export const AMOUNT_FIELDS = ['BalanceCents', 'OverdueCents', 'AmountCents', 'PaidCents', 'DebitCents', 'CreditCents', 'BaseCents', 'DiscountCents', 'OpenCents', 'TotalCents'] as const;
/** Parents: the member themself or a guardian; a helper only as the named payer (MemberFeesAccessCheck). */
export const maySeeFeesAsParent = (level: string, isNamedPayer: boolean): boolean => level === 'own' || level === 'full' || (level === 'helper' && isNamedPayer);

// ---- a draft's totals ---------------------------------------------------------------------------------------------------

export interface RunLine { AmountCents: number; DiscountCents: number; Exempt: number; Skip: number; IsNew: number; Edited: number; HasLeft?: number }
/** Is a line issued when the run is: not left out, not an exemption, above zero, the member still in the club. */
export const lineIssues = (l: RunLine): boolean => !Number(l.Skip) && !Number(l.Exempt) && Number(l.AmountCents) > 0 && !Number(l.HasLeft ?? 0);
export function runTotals(lines: readonly RunLine[]): { Lines: number; ToIssue: number; TotalCents: number; DiscountCents: number; New: number; Exempt: number; Skipped: number; Edited: number } {
    const issue = lines.filter(lineIssues);
    return {
        Lines: lines.length, ToIssue: issue.length,
        TotalCents: issue.reduce((s, l) => s + Number(l.AmountCents), 0),
        DiscountCents: issue.reduce((s, l) => s + Number(l.DiscountCents), 0),
        New: issue.filter((l) => Number(l.IsNew) === 1).length,
        Exempt: lines.filter((l) => Number(l.Exempt) === 1).length,
        Skipped: lines.filter((l) => Number(l.Skip) === 1).length,
        Edited: lines.filter((l) => Number(l.Edited) === 1).length,
    };
}

// ---- the opening balances' small Excel -------------------------------------------------------------------------------------

/** "35,00", "35.5", "1.250,50", "-15", "15,00 €" -> cents (above zero = the member owes); null = not an amount. */
export function parseAmountCents(raw: string): number | null {
    let s = raw.replace(/[\s ]/g, '').replace(/(€|eur|kn)$/i, '');
    if (s === '') return null;
    let sign = 1;
    if (s.startsWith('-') || s.startsWith('−')) { sign = -1; s = s.slice(1); } else if (s.startsWith('+')) s = s.slice(1);
    if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');          // 1.250,50
    else if (/^\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.');                                         // 35,00
    else if (/^\d{1,3}(,\d{3})+\.\d{1,2}$/.test(s)) s = s.replace(/,/g, '');                            // 1,250.50 (never a bare "12,345")
    if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
    const [whole, frac = ''] = s.split('.');
    const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
    return Number.isSafeInteger(cents) ? sign * cents : null;
}

/** The headers the opening balances' file is read by (normHeader'd): a member number and an amount; the rest is ignored. */
const OPENING_NO = ['clanski broj', 'broj clana', 'br clana', 'clanski br', 'broj', 'member no', 'member number'];
const OPENING_AMOUNT = ['iznos', 'iznos eur', 'pocetno stanje', 'pocetno stanje eur', 'stanje', 'dug', 'dugovanje', 'saldo', 'amount', 'balance'];
export const OPENING_MAX_ROWS = 2000;

export interface OpeningMember { MemberID: number; MemberNo: number; Name: string; Surname: string; HasLeft: number; HasOpening: number }
export interface OpeningRow {
    Row: number; MemberNo: number | null; Name: string; Cents: number | null;
    State: 'ok' | 'wrong'; Reason: '' | 'noMember' | 'noAmount' | 'zero' | 'left' | 'hasOpening' | 'twice' | 'tooBig';
}
export interface OpeningCheck { ok: boolean; problem: '' | 'columns'; rows: OpeningRow[]; counts: { Rows: number; Ok: number; Wrong: number; DebtCents: number; CreditCents: number } }

/**
 * THE DRY RUN OF THE OPENING BALANCES' FILE (PLAN §4.3 step 5), pure: the columns by their headers, then per row the
 * member by number (this club's, not left, with no opening balance yet, once in the file) and the amount (above zero
 * = owes, below = a credit; zero = nothing to write). ClubOpeningsApply gets only the rows that are `ok`, and checks
 * each again.
 */
export function checkOpeningRows(headers: readonly string[], rows: readonly (readonly string[])[], members: readonly OpeningMember[]): OpeningCheck {
    const norm = headers.map(normHeader);
    const noCol = norm.findIndex((h) => OPENING_NO.includes(h));
    const amountCol = norm.findIndex((h) => OPENING_AMOUNT.includes(h));
    const empty = { Rows: 0, Ok: 0, Wrong: 0, DebtCents: 0, CreditCents: 0 };
    if (noCol < 0 || amountCol < 0) return { ok: false, problem: 'columns', rows: [], counts: empty };
    const byNo = new Map(members.map((m) => [m.MemberNo, m]));
    const seen = new Set<number>();
    const out: OpeningRow[] = rows.map((r, i) => {
        const rawNo = (r[noCol] ?? '').trim();
        const no = /^\d{1,9}$/.test(rawNo) ? Number(rawNo) : null;
        const member = no === null ? undefined : byNo.get(no);
        const cents = parseAmountCents(r[amountCol] ?? '');
        const row: OpeningRow = {
            Row: i + 2, MemberNo: no, Name: member ? `${member.Name} ${member.Surname}`.trim() : '', Cents: cents, State: 'wrong', Reason: '',
        };
        if (!member || no === null) row.Reason = 'noMember';
        else if (seen.has(no)) row.Reason = 'twice';
        else if (cents === null) row.Reason = 'noAmount';
        else if (cents === 0) row.Reason = 'zero';
        else if (Math.abs(cents) > MAX_AMOUNT_CENTS) row.Reason = 'tooBig';
        else if (Number(member.HasLeft) === 1) row.Reason = 'left';
        else if (Number(member.HasOpening) === 1) row.Reason = 'hasOpening';
        else row.State = 'ok';
        if (no !== null && member) seen.add(no);
        return row;
    });
    const good = out.filter((r) => r.State === 'ok');
    return {
        ok: true, problem: '', rows: out,
        counts: {
            Rows: out.length, Ok: good.length, Wrong: out.length - good.length,
            DebtCents: good.reduce((s, r) => s + Math.max(r.Cents ?? 0, 0), 0),
            CreditCents: good.reduce((s, r) => s + Math.max(-(r.Cents ?? 0), 0), 0),
        },
    };
}
