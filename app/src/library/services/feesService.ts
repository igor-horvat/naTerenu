import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';
import type { CardInstalmentRequest, CardRefund, CardTransfer, MyInstalmentRequest, MyRefund } from './familyFeesService';

/**
 * FEE PLANS AND CHARGES (članarine; api/src/modules/core/fees/fees.controller.ts; PLAN §4.3, §4.4 step 1; task 12).
 *   * the club's side (the TREASURER and the PRESIDENT): plans with income types, a member's discounts and exemptions,
 *     the charge run (draft -> corrected -> issued), charges (cancel and write-off with a reason), opening balances;
 *   * `memberFees`: a member's fees AS FAR AS MY CLUB ROLE SEES THEM -- the card | "owes / doesn't" (the secretary) |
 *     one icon (a coach); the API sends each role only its own answer, a screen shows what arrived;
 *   * "Članarine" in the app: `mine` and `mineGet`, for the member, a guardian, or a helper who is the named payer.
 * AMOUNTS ARE INTEGER EURO CENTS. THE API DECIDES everything (who may, the amounts, the references); the helpers here
 * only format. NO INVOICE IS ISSUED by this version. Issuing makes the slips (task 13: services/slipsService.ts).
 */

export const INCOME_TYPES = ['membership', 'training', 'camp', 'event_fee', 'other'] as const;
export type IncomeType = (typeof INCOME_TYPES)[number];
export const RHYTHMS = ['monthly', 'season', 'term', 'one_off'] as const;
export type Rhythm = (typeof RHYTHMS)[number];
export const RULE_KINDS = ['discount', 'exempt', 'other_plan'] as const;
export type FeeRuleKind = (typeof RULE_KINDS)[number];
export const RULE_REASONS = ['sibling', 'social', 'scholarship', 'other'] as const;
export type FeeRuleReason = (typeof RULE_REASONS)[number];
/** task 77 added the credit's own kinds: refund (paid back), transfer_out / transfer_in (moved to a brother or sister). */
export type ChargeKind = 'fee' | 'opening' | 'opening_credit' | 'refund' | 'transfer_out' | 'transfer_in';
export type ChargeStatus = 'open' | 'partly' | 'paid' | 'cancelled' | 'written_off';
export const CHARGE_FILTERS = ['unpaid', 'overdue', 'paid', 'cancelled', 'written_off'] as const;
export type ChargeFilter = (typeof CHARGE_FILTERS)[number];
/** ok = nothing overdue | warn = owes | bad = owes long (the oldest overdue charge is more than 30 days old). */
export type FeeState = 'ok' | 'warn' | 'bad';

// ---- formatting (no rule lives here) ----------------------------------------------------------------------------------

/** 3500 -> '35,00' (hr) / '35.00' (en); the caller adds the €. */
export function formatCents(cents: number | null | undefined, lang: 'hr' | 'en' = 'hr'): string {
    const n = Math.round(Number(cents ?? 0));
    const abs = Math.abs(n);
    const whole = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'hr' ? '.' : ',');
    return `${n < 0 ? '-' : ''}${whole}${lang === 'hr' ? ',' : '.'}${String(abs % 100).padStart(2, '0')}`;
}
export const formatEur = (cents: number | null | undefined, lang: 'hr' | 'en' = 'hr'): string => `${formatCents(cents, lang)} €`;
/** '35,00', '35', '35.5' -> 3500 / 3500 / 3550; null = not an amount. */
export function parseEurToCents(raw: string): number | null {
    let s = raw.replace(/[\s €]/g, '');
    if (s === '') return null;
    if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.');
    if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
    const [whole, frac = ''] = s.split('.');
    const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
    return Number.isSafeInteger(cents) ? cents : null;
}
export const isPeriod = (p: string): boolean => /^20\d{2}(0[1-9]|1[0-2])$/.test(p);
/** '202611' -> '11/2026'. */
export const periodLabel = (period: string): string => (isPeriod(period) ? `${period.slice(4, 6)}/${period.slice(0, 4)}` : period);
/**
 * A COURT'S CHARGE (task 71; IncomeType 'court') names its own day or month -- 'Teren 1, 12.11. 19:00-20:00' (+ ', kasno otkazano'),
 * 'Tereni, studeni 2026: 6 h', 'Nedolazak: Teren 1, 12.11. 19:00' (the API's courtPriceRules.ts builds them; always Croatian, as
 * the slips): shown by that name alone, without the period after it. A PRIVATE LESSON'S (task 72; IncomeType 'training', the API's
 * lessonRules.ts) the same way: 'Privatni sat 60 min, 22.12. 17:00-18:00', 'Nedolazak: Privatni sat 60 min, 22.12. 17:00' and a pack's
 * 'Paket 5 × Privatni sat 60 min' (bought once, no period of its own).
 */
export const COURT_CHARGE_NAME = /^(Tereni, \S+ \d{4}: [\d,]+ h|Paket \d+ × .+|Nedolazak: .+, \d{1,2}\.\d{1,2}\. \d{2}:\d{2}|.+, \d{1,2}\.\d{1,2}\. \d{2}:\d{2}-\d{2}:\d{2}(, kasno otkazano)?)$/;
/** "Trenarina U11 11/2026"; a court's charge by its own name. */
export const chargeName = (planName: string, period: string): string =>
    (COURT_CHARGE_NAME.test(planName) ? planName : `${planName} ${periodLabel(period)}`.trim());
/** 'YYYY-MM' (an <input type="month">) <-> 'YYYYMM'. */
export const periodFromMonthInput = (v: string): string => v.replace('-', '');
export const periodToMonthInput = (p: string): string => (isPeriod(p) ? `${p.slice(0, 4)}-${p.slice(4, 6)}` : '');
/** "HR01 1042-202703-36": how a person reads and types it. */
export const formatReference = (model: string, reference: string): string => (reference ? `${model} ${reference}`.trim() : '');
/** '9,10,11' -> [9, 10, 11]. */
export const parseMonths = (csv: string | null | undefined): number[] =>
    String(csv ?? '').split(',').map((x) => Number(x)).filter((n) => Number.isInteger(n) && n >= 1 && n <= 12);
/** What a charge is called in a list: the plan's name with its period; an opening balance has no plan. */
export const chargeIsOpening = (kind: string): boolean => kind === 'opening' || kind === 'opening_credit';

// ---- plans --------------------------------------------------------------------------------------------------------------

export interface FeePlan {
    FeePlanID: number; SeasonID: number; SeasonName: string; IsCurrent: number;
    /** The plan's number in the club: P3 of every reference. Never changes. */
    PlanNo: number;
    Name: string; IncomeType: IncomeType; AmountCents: number; Rhythm: Rhythm;
    /** '9,10,11'; '' = every month of the season (monthly), the season's start (season). */
    Months: string;
    DueDay: number; OneOffDate: string | null;
    /** 'active,supporting' or ''. */
    Categories: string;
    Active: number; Note: string;
    GroupIDs: string; Groups: string;
    /** How many current members the plan reaches now; how many charges it has. */
    Members: number; Charges: number;
}
export interface FeePlanInput {
    SeasonID?: number; Name: string; IncomeType: IncomeType; AmountCents: number; Rhythm: Rhythm; Months?: number[]; DueDay?: number; OneOffDate?: string;
    GroupIDs?: number[]; Categories?: string[]; Active?: 0 | 1; Note?: string;
}
export interface FeePlansAnswer {
    plans: FeePlan[];
    seasons: Array<{ SeasonID: number; Name: string; StartDate: string; EndDate: string; IsCurrent: number }>;
    groups: Array<{ GroupID: number; SeasonID: number; Name: string; Active: number }>;
    club: { ClubID: number; Status: string; ChargeRunDay: number; AutoIssueCharges: number; PlainCase: number; FiscalNotice: number };
    /** What the plan's form must say (the API's, so no screen carries its own copy of the rule). */
    notes: {
        IncomeTypes: IncomeType[];
        /** The types that warn "Za kotizaciju je potreban račun za svakog platitelja: izdajte ga izvan aplikacije". */
        InvoiceWarningTypes: IncomeType[];
        /** Whether an invoice is owed for these is the accountant's question (not researched). */
        AccountantQuestionTypes: IncomeType[];
        Opinions: Array<{ date: string; about: string; url: string }>;
        NoInvoice: number; FiscalNotice: string; MaxPlanNo: number; Model: string;
    };
}

// ---- a member's discount, exemption, other plan -------------------------------------------------------------------------

export interface FeeRule {
    RuleID: number; Kind: FeeRuleKind; FeePlanID: number | null; PlanName: string | null; Percent: number; AmountCents: number;
    Reason: FeeRuleReason; ReasonText: string; FromDate: string | null; ToDate: string | null; OtherPlanID: number | null; OtherPlanName: string | null;
    ByName: string; CreatedAt: string; EndedAt: string | null;
}
export interface ClubFeeRule extends FeeRule { MemberID: number; MemberNo: number; Name: string; Surname: string; HasLeft: number; PlanNo: number | null }
export interface FeeRuleInput {
    Kind: FeeRuleKind; FeePlanID?: number; Percent?: number; AmountCents?: number; Reason: FeeRuleReason; ReasonText?: string; FromDate?: string; ToDate?: string;
    OtherPlanID?: number;
}

// ---- the charge run -----------------------------------------------------------------------------------------------------

export interface ChargeRun {
    RunID: number; Period: string; Status: 'draft' | 'issued'; DraftedAt: string; DraftedByName: string;
    /** 1 = drafted by the daily job. */
    ByJob: number;
    RefreshedAt: string | null; IssuedAt: string | null; IssuedByName: string;
    /** 1 = issued by the job ("issue automatically"). */
    Auto: number;
    Lines: number; TotalCents: number;
}
export interface ChargeRunsAnswer {
    runs: ChargeRun[];
    club: { ClubID: number; Status: string; ChargeRunDay: number; AutoIssueCharges: number; Plans: number };
    /** `Period`: this month; `JobPeriod`: what the daily job drafts next. */
    next: { Period: string; JobPeriod: string };
}
export interface ChargeRunLine {
    LineID: number; MemberID: number; MemberNo: number; Name: string; Surname: string; HasLeft: number; Groups: string;
    FeePlanID: number; PlanNo: number; PlanName: string; IncomeType: IncomeType;
    BaseCents: number; DiscountCents: number; AmountCents: number; DueDate: string;
    /** The rules behind the discount. */
    Rules: Array<{ Kind: FeeRuleKind; Reason: FeeRuleReason; Percent: number; AmountCents: number }>;
    Exempt: number; IsNew: number; Skip: number; Edited: number;
    /** An issued run: the charge the line became. */
    ChargeID: number | null; Reference: string | null; ChargeStatus: ChargeStatus | null;
}
export interface ChargeRunDetail {
    run: ChargeRun & { ClubID: number; ClubStatus: string };
    lines: ChargeRunLine[];
    /** Who had a charge last time and has no line now. */
    gone: Array<{ MemberID: number; MemberNo: number; Name: string; Surname: string; PlanName: string; LastPeriod: string; Why: 'left' | 'moved' }>;
    totals: { Lines: number; ToIssue: number; TotalCents: number; DiscountCents: number; New: number; Exempt: number; Skipped: number; Edited: number };
}
export interface RunLineInput { AmountCents?: number; DueDate?: string; Skip?: 0 | 1; Reset?: 0 | 1 }

// ---- charges ------------------------------------------------------------------------------------------------------------

export interface Charge {
    ChargeID: number; Kind: ChargeKind; PlanName: string; Period: string; BaseCents: number; DiscountCents: number; AmountCents: number; PaidCents: number;
    DueDate: string; EntryDate: string; Model: string; Reference: string; Status: ChargeStatus; Overdue: number;
    /** The club's side only (never sent to a parent). */
    FeePlanID?: number | null; PlanNo?: number; IncomeType?: IncomeType; RunID?: number | null; Reason?: string; StatusByName?: string; StatusAt?: string | null;
    IssuedByName?: string; IssuedAt?: string;
    /** task 77: a charge split into instalments (Instalments = N on the parent, cancelled) and its parts (InstalmentNo 1..N) */
    Instalments?: number; InstalmentNo?: number; InstalmentOfChargeID?: number | null;
    /** task 77, the payer's read: whether I may ask to pay it in instalments (the club decides) */
    MayAskInstalments?: number;
}
export interface ClubCharge extends Charge { MemberID: number; MemberNo: number; Name: string; Surname: string; HasLeft: number }
export interface ChargesAnswer {
    charges: ClubCharge[];
    totals: { Charges: number; AmountCents: number; PaidCents: number; OpenCents: number; OverdueCents: number };
}
export interface ChargesQuery { Period?: string; Status?: ChargeFilter | ''; GroupID?: number; Search?: string }

// ---- the member card ----------------------------------------------------------------------------------------------------

export interface LedgerLine {
    EntryDate: string;
    /** charge | opening | opening_credit | payment (task 14: a payment; its PlanName is the method, bank | cash; Status active | undone). */
    EntryKind: string;
    RefID: number; PlanName: string; Period: string; DueDate: string | null; Status: string; DebitCents: number; CreditCents: number;
    /** The running balance after this line (above zero = owes). */
    BalanceCents: number;
}
export interface FeeStateAmounts { BalanceCents: number; OverdueCents: number; FeeState: FeeState; CreditCents?: number }
/** A payment on the member card (task 14): bank (a matched statement line) or cash (with its confirmation's number). */
export interface MemberPayment {
    PaymentID: number; Method: 'bank' | 'cash'; AmountCents: number; PaidOn: string; Status: 'active' | 'undone';
    ConfirmationNo: number | null; ConfirmationYear: number | null;
    /** What it put on charges; the rest is the member's credit (it pays the next charge by itself). */
    AllocatedCents: number;
    // the club's side only:
    PayerName?: string; Note?: string; TakenByName?: string; UndoneAt?: string | null; UndoneByName?: string; UndoReason?: string;
    ConfirmationMailedAt?: string | null; TransactionID?: number | null; StatementID?: number | null; BankRef?: string; CreatedByName?: string; CreatedAt?: string;
    /** task 77: one payment of a family's (a family slip by bank, or cash for several children): its confirmation is the group's */
    GroupID?: number | null;
}
export interface PaymentAllocation {
    AllocationID: number; PaymentID: number | null; CreditChargeID: number | null; ChargeID: number; AmountCents: number;
    /** 1 = the credit rule put it there */
    Auto: number; Status: 'active' | 'undone'; CreatedAt: string;
}
/**
 * GET /fees/members/:id. `View` says what my role got: `card` (the president, the treasurer: everything below),
 * `owes` (the secretary: `state.Owes` only), `icon` (a coach, a team manager: `state.FeeState` only).
 */
export interface ClubMemberFees {
    View: 'card' | 'owes' | 'icon';
    member: { MemberID: number; ClubID: number; MemberNo: number; Name: string; Surname: string; Category?: string; LeftDate?: string | null; Groups?: string };
    state: Partial<FeeStateAmounts> & { Owes?: number };
    ledger?: LedgerLine[];
    charges?: Charge[];
    rules?: FeeRule[];
    plans?: Array<{ FeePlanID: number; PlanNo: number; Name: string; AmountCents: number; Rhythm: Rhythm; Active: number; SeasonID: number; IsCurrent: number }>;
    OwesLongDays?: number;
    /** task 14 (the card only) */
    payments?: MemberPayment[];
    allocations?: PaymentAllocation[];
    /** task 15 (the card only): the pause that holds (with its reason) and the reminders that went out, newest first */
    dunningPause?: { PauseID: number; FromDate: string; Until: string; Reason: string; ByName: string; CreatedAt: string } | null;
    dunningSent?: Array<{ SentID: number; RunDay: string; StepKey: 'before' | 'after' | 'warning' | 'monthly'; Round: number; ChargeID: number; OpenCents: number;
        State: string; DropReason: string; Push: number; Email: number; PayerName: string }>;
    /** task 77 (the card only): the payers' requests to pay in instalments, the credit paid back, the credit moved */
    instalmentRequests?: CardInstalmentRequest[];
    refunds?: CardRefund[];
    transfers?: CardTransfer[];
}
/** GET /fees/mine: the members whose fees I may see. */
export interface MyFeesMember extends FeeStateAmounts {
    MemberID: number; ClubID: number; ClubName: string; Name: string; Surname: string;
    /** own = me | full = I am a guardian | helper = I am the named payer. */
    Level: 'own' | 'full' | 'helper';
    OpenCount: number; OpenCents: number; NextDue: string | null;
}
/** GET /fees/mine/:id. */
export interface MyMemberFees {
    member: { MemberID: number; ClubID: number; ClubName: string; MemberNo: number; Name: string; Surname: string; Level: 'own' | 'full' | 'helper'; HasLeft: number };
    state: FeeStateAmounts;
    charges: Charge[];
    ledger: LedgerLine[];
    /** Where to pay (the club's default account, the holder's name as the bank has it); null = the club has no account yet. */
    payee: { Name: string; Iban: string } | null;
    /** task 14: the payments, a cash one with its confirmation (`paymentMineConfirmationPath`). */
    payments?: MemberPayment[];
    /** task 77: my own requests to pay in instalments (another guardian's are not sent), the credit paid back */
    instalmentRequests?: MyInstalmentRequest[];
    refunds?: MyRefund[];
}

// ---- opening balances ---------------------------------------------------------------------------------------------------

export type OpeningReason = '' | 'noMember' | 'noAmount' | 'zero' | 'left' | 'hasOpening' | 'twice' | 'tooBig';
export interface OpeningsImportAnswer {
    Applied: number;
    rows: Array<{ Row: number; MemberNo: number | null; Name: string; Cents: number | null; State: 'ok' | 'wrong'; Reason: OpeningReason }>;
    counts: { Rows: number; Ok: number; Wrong: number; DebtCents: number; CreditCents: number };
    Added: number; Skipped: number;
}
/** The Excel to fill in, and the upload (multipart `file`, `Apply`, `OnDate`): each front end sends a file its own way. */
export const openingsTemplatePath = (clubID: number): string => `/api/v1/clubs/${clubID}/fees/openings/template`;
export const openingsImportPath = (clubID: number): string => `/api/v1/clubs/${clubID}/fees/openings/import`;

export const useFeesService = () => {
    const api = useApiClient();

    // ---- plans
    const plans = (clubID: number, seasonID?: number): Promise<ApiResponse<FeePlansAnswer>> =>
        api.get<FeePlansAnswer>(`/api/v1/clubs/${clubID}/fees/plans${seasonID ? `?SeasonID=${seasonID}` : ''}`);
    const planAdd = (clubID: number, plan: FeePlanInput): Promise<ApiResponse<{ FeePlanID: number; PlanNo: number }>> =>
        api.post(`/api/v1/clubs/${clubID}/fees/plans`, plan);
    const planChange = (clubID: number, feePlanID: number, plan: FeePlanInput): Promise<ApiResponse<{ FeePlanID: number; PlanNo: number }>> =>
        api.put(`/api/v1/clubs/${clubID}/fees/plans/${feePlanID}`, plan);

    // ---- a member's rules
    const rules = (clubID: number, ended = false): Promise<ApiResponse<{ rules: ClubFeeRule[] }>> =>
        api.get(`/api/v1/clubs/${clubID}/fees/rules${ended ? '?Ended=1' : ''}`);
    const ruleAdd = (memberID: number, rule: FeeRuleInput): Promise<ApiResponse<{ RuleID: number }>> => api.post(`/api/v1/fees/members/${memberID}/rules`, rule);
    const ruleEnd = (ruleID: number): Promise<ApiResponse<{ RuleID: number }>> => api.delete(`/api/v1/fees/rules/${ruleID}`);

    // ---- the charge run
    const runs = (clubID: number): Promise<ApiResponse<ChargeRunsAnswer>> => api.get<ChargeRunsAnswer>(`/api/v1/clubs/${clubID}/fees/runs`);
    /** Draft a period or refresh its draft. `RunID` 0 = nothing to charge. */
    const runDraft = (clubID: number, period: string): Promise<ApiResponse<{ RunID: number; Period: string; Lines: number }>> =>
        api.post(`/api/v1/clubs/${clubID}/fees/runs`, { Period: period });
    const runGet = (runID: number): Promise<ApiResponse<ChargeRunDetail>> => api.get<ChargeRunDetail>(`/api/v1/fees/runs/${runID}`);
    const runLineSet = (lineID: number, line: RunLineInput): Promise<ApiResponse<{ LineID: number; RunID: number }>> => api.put(`/api/v1/fees/run-lines/${lineID}`, line);
    /**
     * Only now is anything owed -- and the slips go out (task 13): `Slips` queued for the mail, or none and `SlipsHeld` says
     * why ('setup': nothing is sent in setup; 'noAccount': the club has no default account).
     */
    const runIssue = (runID: number): Promise<ApiResponse<{ RunID: number; Period: string; Issued: number; TotalCents: number; Slips: number; SlipsHeld: '' | 'setup' | 'noAccount' }>> =>
        api.post(`/api/v1/fees/runs/${runID}/issue`, {});
    const runDiscard = (runID: number): Promise<ApiResponse<{ RunID: number }>> => api.delete(`/api/v1/fees/runs/${runID}`);

    // ---- charges
    const charges = (clubID: number, q: ChargesQuery = {}): Promise<ApiResponse<ChargesAnswer>> => {
        const parts = [
            q.Period ? `Period=${q.Period}` : '', q.Status ? `Status=${q.Status}` : '', q.GroupID ? `GroupID=${q.GroupID}` : '',
            q.Search ? `Search=${encodeURIComponent(q.Search)}` : '',
        ].filter(Boolean);
        return api.get<ChargesAnswer>(`/api/v1/clubs/${clubID}/fees/charges${parts.length ? `?${parts.join('&')}` : ''}`);
    };
    const chargeIssue = (memberID: number, c: { FeePlanID: number; Period: string; AmountCents?: number; DueDate?: string }): Promise<ApiResponse<{ ChargeID: number; Reference: string; AmountCents: number; Slips: number; SlipsHeld: '' | 'setup' | 'noAccount' | 'noPayer' }>> =>
        api.post(`/api/v1/fees/members/${memberID}/charges`, c);
    /** Only while nothing was paid on it. */
    const chargeEdit = (chargeID: number, c: { AmountCents?: number; DueDate?: string }): Promise<ApiResponse<{ ChargeID: number; AmountCents: number }>> =>
        api.put(`/api/v1/fees/charges/${chargeID}`, c);
    const chargeCancel = (chargeID: number, reason: string): Promise<ApiResponse<{ ChargeID: number; Status: ChargeStatus }>> =>
        api.post(`/api/v1/fees/charges/${chargeID}/cancel`, { Reason: reason });
    const chargeWriteOff = (chargeID: number, reason: string): Promise<ApiResponse<{ ChargeID: number; Status: ChargeStatus }>> =>
        api.post(`/api/v1/fees/charges/${chargeID}/write-off`, { Reason: reason });

    // ---- opening balances (the file: openingsImportPath, each front end's own upload)
    const openingSet = (memberID: number, o: { Kind: 'debt' | 'credit'; AmountCents: number; OnDate?: string }): Promise<ApiResponse<{ ChargeID: number }>> =>
        api.post(`/api/v1/fees/members/${memberID}/opening`, o);

    // ---- the member card
    const memberFees = (memberID: number): Promise<ApiResponse<ClubMemberFees>> => api.get<ClubMemberFees>(`/api/v1/fees/members/${memberID}`);
    const mine = (): Promise<ApiResponse<{ members: MyFeesMember[] }>> => api.get('/api/v1/fees/mine');
    const mineGet = (memberID: number): Promise<ApiResponse<MyMemberFees>> => api.get<MyMemberFees>(`/api/v1/fees/mine/${memberID}`);

    return {
        plans, planAdd, planChange, rules, ruleAdd, ruleEnd, runs, runDraft, runGet, runLineSet, runIssue, runDiscard, charges, chargeIssue, chargeEdit,
        chargeCancel, chargeWriteOff, openingSet, memberFees, mine, mineGet,
    };
};
