import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

/**
 * BANK STATEMENTS, MATCHING AND CASH (izvadci i uplate; api/src/modules/core/statements/; PLAN §4.5; task 14), for the
 * TREASURER and the PRESIDENT:
 *   * `list` (accounts, statements with their balance check and counts, the remembered CSV mappings), `get` (one
 *     statement's lines with their status, what a suggestion would pay, an unmatched line's candidates), `rematch`;
 *   * one line's decision: `accept` (the suggestion), `assign` (a member and charges by hand), `notFee` (with its income
 *     type), `ignore` (a reason), `reopen`;
 *   * payments: `payments`, `payment`, `undo` (a reason), `cash` (cash for a fee: the confirmation's number comes back,
 *     the PDF is mailed to the payers by the API).
 * THE IMPORT is a multipart upload each front end sends its own way (`statementsImportPath`: `file`, `BankAccountID`,
 * `Mapping` = JSON { field: column }, `HeaderRow`): its answer is `StatementImportAnswer`. The files (the statement as the
 * bank gave it, a cash confirmation's PDF) are fetched with the session's token (`statementFilePath`,
 * `paymentConfirmationPath`, and the parents' `paymentMineConfirmationPath`). AMOUNTS ARE INTEGER EURO CENTS; THE API
 * DECIDES everything -- this file only names the routes and the shapes.
 */

export const LINE_STATUSES = ['matched', 'suggested', 'unmatched', 'not_fee', 'ignored', 'outgoing'] as const;
export type LineStatus = (typeof LINE_STATUSES)[number];
/** Not a fee: an income type of the treasury, or 'transfer' = a deposit from the club's own cash box (task 22). */
export const NOT_FEE_TYPES = ['ticket', 'bar', 'rental', 'sponsorship', 'donation', 'grant', 'other', 'transfer'] as const;
export type NotFeeType = (typeof NOT_FEE_TYPES)[number];
/** Why the API suggested a line (or listed candidates): each has its sentence on the screen. */
export const SUGGEST_WHY = ['amountDiffers', 'chargePaid', 'chargeClosed', 'manualOnly', 'wrongDigit', 'noCharge', 'hintIban', 'hintName', 'nameInText',
    'payerContact', 'several', 'familyShort', 'familyOver', 'familyChanged'] as const;
export type SuggestWhy = (typeof SUGGEST_WHY)[number];
/** The columns a bank's CSV can be mapped to. */
export const CSV_FIELDS = ['date', 'valueDate', 'amount', 'credit', 'debit', 'partyName', 'partyIban', 'model', 'reference', 'description', 'bankRef',
    'currency'] as const;
export type CsvField = (typeof CSV_FIELDS)[number];
export type CsvMapping = Partial<Record<CsvField, number>>;

export interface BankAccountRow {
    BankAccountID: number; Iban: string; BankName: string; HolderName: string; IsDefault: number; Active: number;
    Statements: number; LastDay: string | null; LastImportAt: string | null;
}
export interface StatementRow {
    StatementID: number; BankAccountID: number; Iban: string; Format: 'camt053' | 'csv'; FileName: string; StatementNo: string; SeqNo: number | null;
    FromDate: string | null; ToDate: string | null; FirstDay: string | null; LastDay: string | null;
    OpeningCents: number | null; ClosingCents: number | null; CreditCents: number; DebitCents: number;
    LinesInFile: number; LinesNew: number; LinesKnown: number; LinesSkipped: number;
    Matched: number; Suggested: number; Unmatched: number; NotFee: number; Ignored: number; Outgoing: number;
    ImportedByName: string; ImportedAt: string;
    /** Opening + the file's credits - debits = Closing (1 / 0); null = no balances in the file (a CSV). */
    BalanceOk: number | null;
    PrevStatementID: number | null; PrevClosingCents: number | null; PrevToDate: string | null; PrevSeqNo: number | null;
    /** 1 = a statement seems to be missing before this one (the balances or the bank's numbers do not follow on). */
    GapBefore: number;
}
export interface StatementsAnswer {
    club: { ClubID: number; Status: string } | null;
    accounts: BankAccountRow[];
    statements: StatementRow[];
    totals: { Suggested: number; Unmatched: number; Outgoing: number; NotFee: number; Matched: number };
    mappings: Array<{ MappingID: number; BankName: string; Headers: string[]; Columns: CsvMapping; HeaderRow: number; UpdatedByName: string; UpdatedAt: string }>;
    fields: { Csv: CsvField[]; NotFeeTypes: NotFeeType[]; Statuses: LineStatus[]; Why: SuggestWhy[] };
    limits: { Bytes: number; Lines: number };
}
export interface LineAllocation {
    Source: 'suggested' | 'paid'; ChargeID: number; AmountCents: number; Kind: 'fee' | 'opening'; PlanName: string; Period: string; Reference: string; ChargeStatus: string;
    /** task 77: whose charge (a family line pays several members) */
    MemberID?: number; MemberName?: string; MemberSurname?: string;
}
export interface StatementLine {
    TransactionID: number; BookingDate: string; ValueDate: string | null; Direction: 'in' | 'out'; AmountCents: number;
    PartyName: string; PartyIban: string; Model: string; Reference: string; Description: string; BankRef: string;
    /** our HR01 reference as found ('' = none), where, and whether its control digit holds */
    RefFound: string; RefSource: '' | 'structured' | 'description'; RefValid: number;
    Status: LineStatus; MatchKind: '' | 'exact' | 'member' | 'hint' | 'name' | 'manual' | 'family'; AutoOff: number;
    SuggestMemberID: number | null; SuggestMemberNo: number | null; SuggestName: string | null; SuggestSurname: string | null; SuggestChargeID: number | null;
    Why: SuggestWhy | null; SuggestCreditCents: number | null;
    PaymentID: number | null; PaidMemberID: number | null; PaidMemberNo: number | null; PaidName: string | null; PaidSurname: string | null;
    NotFeeType: '' | NotFeeType; Note: string; DecidedByName: string; DecidedAt: string | null; TreasuryEntryID: number | null;
    allocations: LineAllocation[];
    candidates: Array<{ MemberID: number; MemberNo: number; Name: string; Surname: string }>;
    /** task 77: a family slip's line -- the slip, the split's group once paid, whose credit the rest goes to, the slip's members */
    FamilySlipID?: number | null; PaymentGroupID?: number | null; SuggestCreditMemberID?: number | null; RefundID?: number | null;
    familyMembers?: Array<{ MemberID: number; MemberNo: number; Name: string; Surname: string }>;
}
export interface StatementDetail {
    statement: StatementRow & { ClubID: number; ClubStatus: string; BankName: string; FileKept: number } | null;
    lines: StatementLine[];
}
/** The upload's answer: imported, the same file again, or a CSV whose columns are to be confirmed. */
export interface StatementImportAnswer {
    Known?: number; StatementID?: number; LinesNew?: number; LinesKnown?: number; LinesSkipped?: number; LinesInFile?: number;
    Matched?: number; Suggested?: number; Unmatched?: number; Outgoing?: number; MatchedCents?: number; BalanceOk?: number | null;
    NeedsMapping?: number; HeaderRow?: number; headers?: string[]; rows?: string[][]; sample?: string[][]; mapping?: CsvMapping; remembered?: number;
    fields?: CsvField[]; Problem?: { Code: number; Row: number | null } | null; BankAccountID?: number;
}
export interface PaymentRow {
    PaymentID: number; MemberID: number | null; MemberNo: number | null; Name: string | null; Surname: string | null; Method: 'bank' | 'cash';
    AmountCents: number; PaidOn: string; PayerName: string; Note: string; TakenByName: string; Status: 'active' | 'undone';
    UndoneAt: string | null; UndoneByName: string; UndoReason: string; ConfirmationNo: number | null; ConfirmationYear: number | null;
    ConfirmationMailedAt: string | null; ConfirmationMails: number; TransactionID: number | null; StatementID: number | null;
    CreatedByName: string; CreatedAt: string; AllocatedCents: number;
    /** What it paid: "Trenarina U11 202611, ..." (an opening debt is "#opening 202610"). */
    Paid: string;
}
export interface PaymentsQuery { Method?: 'bank' | 'cash' | ''; Status?: 'active' | 'undone' | ''; From?: string; To?: string; Search?: string }
export interface AllocationInput { ChargeID: number; AmountCents: number }
export interface CashInput { AmountCents: number; Allocations?: AllocationInput[]; PayerName?: string; PaidOn?: string; Note?: string }
export interface CashAnswer {
    PaymentID: number; ClubID: number; MemberID: number; AmountCents: number; PaidOn: string; ConfirmationNo: number; ConfirmationYear: number;
    AllocatedCents: number;
    /** how many payers got the confirmation by mail (0 in setup, or with no payer) */
    Mailed: number;
}
export interface LineAnswer {
    TransactionID: number; StatementID: number; ClubID: number; Status: LineStatus; MatchKind: string; PaymentID: number | null; SuggestMemberID: number | null;
    AmountCents: number; NotFeeType: string; Note: string; PaidMemberID: number | null;
    /** the line's treasury entry (task 22) */
    TreasuryEntryID?: number | null;
}

export const statementsImportPath = (clubID: number): string => `/api/v1/clubs/${clubID}/statements`;
export const statementFilePath = (statementID: number): string => `/api/v1/statements/${statementID}/file`;
export const paymentConfirmationPath = (paymentID: number, lang: 'hr' | 'en' = 'hr'): string => `/api/v1/payments/${paymentID}/confirmation?Lang=${lang}`;
export const paymentMineConfirmationPath = (paymentID: number, lang: 'hr' | 'en' = 'hr'): string => `/api/v1/fees/mine/payments/${paymentID}/confirmation?Lang=${lang}`;
/** "1/2026" */
export const confirmationNumber = (p: { ConfirmationNo: number | null; ConfirmationYear: number | null }): string =>
    (p.ConfirmationNo ? `${String(p.ConfirmationNo)}/${String(p.ConfirmationYear ?? '')}` : '');

export const useStatementsService = () => {
    const api = useApiClient();
    const q = (o: Record<string, string | number | undefined>): string => {
        const p = Object.entries(o).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`);
        return p.length > 0 ? `?${p.join('&')}` : '';
    };

    const list = (clubID: number): Promise<ApiResponse<StatementsAnswer>> => api.get<StatementsAnswer>(`/api/v1/clubs/${clubID}/statements`);
    const get = (statementID: number): Promise<ApiResponse<StatementDetail>> => api.get<StatementDetail>(`/api/v1/statements/${statementID}`);
    const rematch = (statementID: number): Promise<ApiResponse<{ StatementID: number; Lines: number; Matched: number; Suggested: number; Unmatched: number }>> =>
        api.post(`/api/v1/statements/${statementID}/rematch`, {});

    const accept = (id: number): Promise<ApiResponse<LineAnswer>> => api.post(`/api/v1/bank-lines/${id}/accept`, {});
    const assign = (id: number, memberID: number, allocations: AllocationInput[] = []): Promise<ApiResponse<LineAnswer>> =>
        api.post(`/api/v1/bank-lines/${id}/assign`, { MemberID: memberID, Allocations: allocations });
    const notFee = (id: number, type: NotFeeType, note = '', linkEntryID?: number): Promise<ApiResponse<LineAnswer>> =>
        api.post(`/api/v1/bank-lines/${id}/not-fee`, { Type: type, Note: note, ...(linkEntryID ? { LinkEntryID: linkEntryID } : {}) });
    const ignore = (id: number, reason: string): Promise<ApiResponse<LineAnswer>> => api.post(`/api/v1/bank-lines/${id}/ignore`, { Reason: reason });
    const reopen = (id: number): Promise<ApiResponse<LineAnswer>> => api.post(`/api/v1/bank-lines/${id}/reopen`, {});

    const payments = (clubID: number, query: PaymentsQuery = {}): Promise<ApiResponse<{ payments: PaymentRow[]; totals: { Payments: number; AmountCents: number; BankCents: number; CashCents: number } }>> =>
        api.get(`/api/v1/clubs/${clubID}/payments${q({ ...query })}`);
    const payment = (paymentID: number): Promise<ApiResponse<{ payment: PaymentRow; member: unknown; club: unknown; allocations: unknown[] }>> =>
        api.get(`/api/v1/payments/${paymentID}`);
    const undo = (paymentID: number, reason: string): Promise<ApiResponse<{ PaymentID: number; Status: string }>> =>
        api.post(`/api/v1/payments/${paymentID}/undo`, { Reason: reason });
    const cash = (memberID: number, input: CashInput): Promise<ApiResponse<CashAnswer>> => api.post(`/api/v1/fees/members/${memberID}/cash`, input);

    return { list, get, rematch, accept, assign, notFee, ignore, reopen, payments, payment, undo, cash };
};
