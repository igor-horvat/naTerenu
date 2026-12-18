import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

/**
 * THE TREASURY (Blagajna; api/src/modules/core/treasury/; PLAN §4.14 steps 1-5 and 7; task 22), for the TREASURER and the
 * PRESIDENT:
 *   * `get` (the accounts with today's balance, the cash box's days below zero, the types, what waits, the closed months, the
 *     tax profile's FiscalNotice), `entries` (with filters; one account = a running balance), `entry` (one, with its files,
 *     its storno pair, the line / payment it came from, and for a suggested bank expense the hand-typed transfers it may be);
 *   * `add` (cash in / out on the cash box with a type, or a transfer between the cash box and a bank account: the answer
 *     carries the cash document's number and `cash.NegativeDays` -- THE WARNING, the entry is saved), `correct` (only what is
 *     sent; Type 'transfer' on a suggested bank expense = a withdrawal into the cash box), `storno` (a reason), `fileRemove`,
 *     `opening` (an account's opening balance), `close` (Apply 0 = the check, 1 = close);
 *   * the files each front end fetches / sends its own way: `treasuryFileUploadPath` (multipart `file`), `treasuryFilePath`,
 *     `treasuryDocumentPath` (the uplatnica / isplatnica PDF), `treasuryExportPath` (CSV / Excel / ZIP for the accountant);
 *   * task 23: `books` (knjiga blagajne, knjiga primitaka i izdataka: the sums, the confirmation, the checks) and `treasuryBookPath`.
 * AMOUNTS ARE INTEGER EURO CENTS; a storno's amount is NEGATIVE. THE API DECIDES everything: this file names routes and shapes.
 */

export const ENTRY_KINDS = ['in', 'out', 'transfer'] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];
export type EntryStatus = 'booked' | 'suggested';
export type EntrySource = 'hand' | 'payment' | 'bank_line';
export type CashDocKind = 'uplatnica' | 'isplatnica';

export interface TreasuryAccount {
    AccountID: number; Kind: 'cash' | 'bank'; BankAccountID: number | null; Iban: string | null; BankName: string | null; Active: number; IsDefault: number;
    OpeningCents: number; OpeningDate: string | null; BalanceCents: number; LastClosedMonth: string | null; Entries: number; Suggested: number;
    /** the cash box only: days with the balance below zero (a warning) */
    NegativeDays: number; FirstNegativeDay: string | null; LowestCents: number | null;
}
export interface TreasuryType { Direction: 'in' | 'out'; Code: string; NameHr: string; NameEn: string; Source: 'plan' | 'line' | 'list'; Sort: number; Active: number }
export interface TreasuryAnswer {
    club: { ClubID: number; Status: string; ShortName: string; LegalName: string; PlainCase: number; OffersBooks: number; FiscalNotice: number; CanWrite: number;
        Today: string; LastEndedMonth: string } | null;
    accounts: TreasuryAccount[];
    types: TreasuryType[];
    counts: { Suggested: number; TransfersOpen: number; LinesWaiting: number; LinesIgnored: number; Entries: number };
    closings: Array<{ AccountID: number; Month: string; BalanceCents: number; ClosedByName: string; ClosedAt: string }>;
    limits: { MaxAmountCents: number; MaxFiles: number; MaxFileBytes: number; Description: number; Partner: number; DocumentNo: number; ExportDays: number; FileMimes: string[] };
}
export interface TreasuryEntry {
    EntryID: number; AccountID: number; ToAccountID: number | null; EntryDate: string; Kind: EntryKind; AmountCents: number; Type: string;
    TypeNameHr: string | null; TypeNameEn: string | null; Status: EntryStatus; Source: EntrySource; Description: string; PartnerName: string; HasOib: number;
    DocumentNo: string; MemberID: number | null; MemberNo: number | null; MemberName: string; PaymentID: number | null; TransactionID: number | null;
    CashDocKind: CashDocKind | null; CashDocYear: number | null; CashDocNo: number | null; CashDoc: string; StornoOfEntryID: number | null;
    StornoByEntryID: number | null; StornoReason: string; CreatedByName: string; CreatedAt: string; Files: number; Locked: number;
    /** with one account picked: the movement on it and its balance after the entry */
    MovementCents: number | null; BalanceCents: number | null;
}
export interface TreasuryEntriesAnswer {
    entries: TreasuryEntry[];
    totals: { Count: number; InCents: number; OutCents: number; TransferCents: number; TransferInCents: number; TransferOutCents: number; Suggested: number;
        OpeningCents: number | null; ClosingCents: number | null };
}
export interface TreasuryEntriesQuery { AccountID?: number; Kind?: EntryKind | ''; Type?: string; Status?: EntryStatus | ''; From?: string; To?: string; Search?: string }
export interface TreasuryEntryDetail {
    entry: TreasuryEntry & { ClubID: number; PartnerOib: string | null; OibUnreadable?: number; AccountKind: 'cash' | 'bank'; AccountIban: string | null; AccountBank: string | null;
        ToAccountKind: 'cash' | 'bank' | null; ToAccountIban: string | null; CanStorno: number; UpdatedByName: string; UpdatedAt: string | null };
    files: Array<{ FileID: number; EntryID: number; FileName: string; MimeType: string; Bytes: number; UploadedByName: string; CreatedAt: string }>;
    pair: Array<{ EntryID: number; EntryDate: string; AmountCents: number; CashDoc: string; StornoReason: string; CreatedByName: string; Role: 'original' | 'storno' }>;
    line: { TransactionID: number; StatementID: number; BookingDate: string; Direction: 'in' | 'out'; AmountCents: number; PartyName: string; Description: string;
        Reference: string; Status: string; NotFeeType: string } | null;
    payment: { PaymentID: number; Method: 'bank' | 'cash'; Status: string; AmountCents: number; PaidOn: string; ConfirmationNo: number | null; ConfirmationYear: number | null } | null;
    transfers: Array<{ EntryID: number; EntryDate: string; AmountCents: number; Description: string; CashDoc: string }>;
}
export interface TreasuryEntryInput {
    AccountID: number; ToAccountID?: number; EntryDate: string; Kind: EntryKind; AmountCents: number; Type?: string; Description?: string; PartnerName?: string;
    /** checked by the API (the check digit) and stored encrypted */
    PartnerOib?: string; DocumentNo?: string; MemberID?: number;
}
export interface TreasuryCorrection {
    Type?: string; Description?: string; PartnerName?: string; PartnerOib?: string | null; DocumentNo?: string; MemberID?: number | null; LinkEntryID?: number;
}
/** What a save answers: the entry (its cash document) and THE WARNING when the cash box goes below zero on a day. */
export interface TreasuryWriteAnswer {
    entry: { EntryID: number; ClubID: number; AccountID: number; ToAccountID: number | null; EntryDate: string; Kind: EntryKind; AmountCents: number; Type: string;
        Status: EntryStatus; Source: EntrySource; CashDocKind: CashDocKind | null; CashDocYear: number | null; CashDocNo: number | null; CashDoc: string };
    cash: { NegativeDays?: number; FirstNegativeDay?: string | null; LowestCents?: number | null };
}
export interface TreasuryCloseAnswer {
    accounts: Array<{ AccountID: number; Kind: 'cash' | 'bank'; Iban: string | null; LastClosedMonth: string | null; FromMonth: string; ToMonth: string; Already: number;
        Suggested: number; NegativeDays: number; StatementMissing: number; TransfersOpen: number; BalanceCents: number }>;
    result: { Month: string; Applied: number; Blocked: number; Closed: number };
}

/**
 * THE BOOKS (task 23; api/src/modules/core/books/): knjiga blagajne ('cash') and knjiga primitaka i izdataka ('receipts') of a
 * SINGLE-ENTRY club for a period within one calendar year. `books` = what the screen shows before printing: the header, whether
 * each book's columns are CONFIRMED by the accountant ("Nacrt" otherwise), the sums and THE CHECKS (a list, never blocking).
 * A double-entry club gets 117951 (offer the export instead: `TreasuryAnswer.club.OffersBooks` says so before asking).
 */
export type BookId = 'cash' | 'receipts';
export type BookCheckCode = 'header' | 'month_open' | 'cash_negative' | 'untyped' | 'statement_gap' | 'statement_missing' | 'before_opening';
export interface BookCheck { Code: BookCheckCode; Books: BookId[]; Count: number; Items: Array<Record<string, unknown>> }
export interface BooksAnswer {
    club: { ClubID: number; Status: string; LegalName: string; ShortName: string; Oib: string; RnoNumber: string; ActivityCode: string; Address: string;
        PostalCode: string; City: string; Bookkeeping: string; OffersBooks: number; FiscalNotice: number; Today: string };
    period: { From: string; To: string };
    books: Array<{ Book: BookId; TitleHr: string; TitleEn: string; Version: string; Confirmed: number; ConfirmedSince: string | null; BasisHr: string; BasisEn: string;
        Columns: Array<{ Field: string; Hr: string; En: string; Law: string }>; Header: Array<{ Field: string; Hr: string; En: string; Law: string }> }>;
    cash: { AccountID: number; OpeningCents: number; OpeningDate: string | null; CarryInCents: number; Rows: number; InCents: number; OutCents: number; ClosingCents: number;
        FirstNo: number | null; LastNo: number | null };
    receipts: { Rows: number; InCents: number; OutCents: number; ResultCents: number; Untyped: number; TransfersCount: number; TransfersCents: number;
        FirstNo: number | null; LastNo: number | null; ByType: Array<{ Direction: 'in' | 'out'; Code: string; Name: string; CashCents: number; BankCents: number; TotalCents: number }> };
    checks: BookCheck[];
}
/** One book as a file (each front end downloads it with the session's token; audited by the API). */
export const treasuryBookPath = (clubID: number, book: BookId, format: 'pdf' | 'xlsx', from: string, to: string, lang: 'hr' | 'en' = 'hr'): string =>
    `/api/v1/clubs/${clubID}/treasury/books/${book}?Format=${format}&From=${from}&To=${to}&Lang=${lang}`;

export const treasuryFileUploadPath = (entryID: number): string => `/api/v1/treasury/entries/${entryID}/files`;
export const treasuryFilePath = (fileID: number): string => `/api/v1/treasury/files/${fileID}`;
export const treasuryDocumentPath = (entryID: number, lang: 'hr' | 'en' = 'hr'): string => `/api/v1/treasury/entries/${entryID}/document?Lang=${lang}`;
export const treasuryExportPath = (clubID: number, format: 'csv' | 'xlsx' | 'zip', from: string, to: string): string =>
    `/api/v1/clubs/${clubID}/treasury/export?Format=${format}&From=${from}&To=${to}`;

/** A type's name in the reader's language ('' for a transfer or an untyped suggestion). */
export const typeName = (types: TreasuryType[], kind: string, code: string, lang: string): string => {
    if (!code || kind === 'transfer') return '';
    const t = types.find((x) => x.Direction === (kind === 'in' ? 'in' : 'out') && x.Code === code);
    return t ? (lang.startsWith('en') ? t.NameEn : t.NameHr) : code;
};
/** "YYYYMM" -> "10/2026" */
export const monthLabel = (m: string | null | undefined): string => (m && m.length === 6 ? `${m.slice(4)}/${m.slice(0, 4)}` : '');

export const useTreasuryService = () => {
    const api = useApiClient();
    const q = (o: Record<string, string | number | undefined>): string => {
        const p = Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && v !== 0).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`);
        return p.length > 0 ? `?${p.join('&')}` : '';
    };
    const get = (clubID: number): Promise<ApiResponse<TreasuryAnswer>> => api.get<TreasuryAnswer>(`/api/v1/clubs/${clubID}/treasury`);
    const entries = (clubID: number, query: TreasuryEntriesQuery = {}): Promise<ApiResponse<TreasuryEntriesAnswer>> =>
        api.get<TreasuryEntriesAnswer>(`/api/v1/clubs/${clubID}/treasury/entries${q({ ...query })}`);
    const entry = (entryID: number): Promise<ApiResponse<TreasuryEntryDetail>> => api.get<TreasuryEntryDetail>(`/api/v1/treasury/entries/${entryID}`);
    const add = (clubID: number, input: TreasuryEntryInput): Promise<ApiResponse<TreasuryWriteAnswer>> => api.post(`/api/v1/clubs/${clubID}/treasury/entries`, input);
    const correct = (clubID: number, entryID: number, input: TreasuryCorrection): Promise<ApiResponse<TreasuryWriteAnswer>> =>
        api.put(`/api/v1/clubs/${clubID}/treasury/entries/${entryID}`, input);
    const storno = (entryID: number, reason: string): Promise<ApiResponse<{ entry: unknown; storno: TreasuryWriteAnswer['entry']; cash: TreasuryWriteAnswer['cash'] }>> =>
        api.post(`/api/v1/treasury/entries/${entryID}/storno`, { Reason: reason });
    const fileRemove = (fileID: number): Promise<ApiResponse<{ FileID: number; EntryID: number }>> => api.delete(`/api/v1/treasury/files/${fileID}`);
    const opening = (clubID: number, accountID: number, cents: number, day: string): Promise<ApiResponse<{ AccountID: number; OpeningCents: number; OpeningDate: string }>> =>
        api.put(`/api/v1/clubs/${clubID}/treasury/accounts/${accountID}`, { OpeningCents: cents, OpeningDate: day });
    const close = (clubID: number, month: string, apply: boolean, accountID = 0): Promise<ApiResponse<TreasuryCloseAnswer>> =>
        api.post(`/api/v1/clubs/${clubID}/treasury/close`, { Month: month, Apply: apply ? 1 : 0, ...(accountID ? { AccountID: accountID } : {}) });
    /** The books of a period (one calendar year at most): the sums, the confirmation, the checks. */
    const books = (clubID: number, from: string, to: string): Promise<ApiResponse<BooksAnswer>> =>
        api.get<BooksAnswer>(`/api/v1/clubs/${clubID}/treasury/books?From=${from}&To=${to}`);
    return { get, entries, entry, add, correct, storno, fileRemove, opening, close, books };
};
