import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';
import type { SlipBarcode, SlipCopy } from './slipsService';

/**
 * ONE PAYMENT FOR SEVERAL CHILDREN, INSTALMENTS AND CREDITS (api/src/modules/core/familyFees/; PLAN §4.22; task 77). No card
 * payments: slips, the bank and cash only. THE APP PREPARES THE DATA; IT NEVER SENDS MONEY. THE API DECIDES everything (who
 * pays for whom, what may be split, whose credit may move); this file only names the routes and the shapes.
 *   * THE PAYER (the app's Članarine): `slipOptions` (the open charges of the members I pay for, per club, and my family slips),
 *     `slipMake` (2-30 charges of one club -> one amount, one reference HR01 0-<YYYYMM>-<No><K>, one barcode), `slipGet`,
 *     `slipRemake` (a charge was paid separately: the slip made again from what is still open), the files `familySlipPdfPath` /
 *     `familySlipPngPath`; `instalmentAsk` / `instalmentWithdraw` (the club decides); a family cash payment's confirmation
 *     `paymentGroupMineConfirmationPath`.
 *   * THE CLUB (the treasurer and the president): `instalments` (split a charge into parts adding up to the cent; with a
 *     RequestID the payer's request is approved), `cancelToCredit`, `requests` / `requestRefuse`, `family` (a member's brothers
 *     and sisters by a common payer, their open charges, the payers), `cashFamily` (one entry, one confirmation), `group`,
 *     `acceptFamily` (a family bank line's split), `refund` / `refundGet` / `refundCancel` / `refundLink`, `transfer` (only with a
 *     common payer's word: who, how, when), `credits`.
 */

export type FamilySlipState = 'open' | 'changed' | 'paid' | 'replaced' | 'unavailable';
export const FAMILY_SLIP_MIN = 2;
export const FAMILY_SLIP_MAX = 30;
export const INSTALMENTS_MIN = 2;
export const INSTALMENTS_MAX = 12;
export const CREDIT_AGREED_HOW = ['in_person', 'phone', 'email', 'message'] as const;
export type CreditAgreedHow = (typeof CREDIT_AGREED_HOW)[number];
export type InstalmentRequestStatus = 'open' | 'approved' | 'refused' | 'withdrawn';
export type RefundMethod = 'cash' | 'bank';
export type RefundStatus = 'prepared' | 'paid' | 'cancelled';

/** A charge that can go on a family slip (GET /fees/mine/family-slips). */
export interface FamilyOption {
    ChargeID: number; ClubID: number; ClubName: string; MemberID: number; Name: string; Surname: string; Kind: 'fee' | 'opening';
    PlanName: string; Period: string; DueDate: string; OpenCents: number; Reference: string;
}
export interface FamilySlipRow {
    FamilySlipID: number; ClubID: number; ClubName: string; Reference: string; AmountCents: number; OpenCents: number; Changed: number; Charges: number;
    State: FamilySlipState; CreatedAt: string;
}
export interface FamilySlipOptions { charges: FamilyOption[]; slips: FamilySlipRow[] }
/** The slip as made (`AmountCents`) and now (`OpenCents`, `Changed` = how many charges are not as they were). */
export interface FamilySlip {
    FamilySlipID: number; ClubID: number; ClubName: string; ClubStatus: string; No: number; Period: string; Model: string; Reference: string;
    AmountCents: number; OpenCents: number; Changed: number; State: FamilySlipState; ReplacedByID: number | null; UsedAt: string | null; CreatedAt: string;
    RecipientName?: string; RecipientStreet?: string; RecipientCity?: string; Iban?: string | null; PayerName?: string; Purpose?: string;
}
/** A charge on the slip: what it was when the slip was made (`SlipCents`), what is open on it now (`OpenCents`). */
export interface FamilySlipCharge {
    ChargeID: number; MemberID: number; Name: string; Surname: string; Kind: 'fee' | 'opening'; PlanName: string; Period: string; DueDate: string;
    Reference: string; SlipCents: number; OpenCents: number; Status: string;
    /** 1 = not as it was when the slip was made (paid separately, partly, cancelled) */
    Changed: number;
}
export interface FamilySlipView { slip: FamilySlip | null; charges: FamilySlipCharge[]; copy: SlipCopy | null; barcode: SlipBarcode | null }

/** A payer's own request (MemberFeesMineGet's `instalmentRequests`; another guardian's are not sent). */
export interface MyInstalmentRequest {
    RequestID: number; ChargeID: number; Parts: number; Note: string; Status: InstalmentRequestStatus; DecisionNote: string; DecidedAt: string | null; CreatedAt: string;
}
export interface MyRefund { RefundID: number; Method: RefundMethod; AmountCents: number; Status: RefundStatus; PaidOn: string | null; CreatedAt: string }

export interface InstalmentPart { DueDate: string; AmountCents: number }
export interface ClubInstalmentRequest {
    RequestID: number; MemberID: number; MemberNo: number; Name: string; Surname: string; ChargeID: number; PlanName: string; Kind: string; Period: string;
    AmountCents: number; PaidCents: number; DueDate: string; ChargeStatus: string; Parts: number; Note: string; Status: InstalmentRequestStatus;
    AskedByName: string; DecidedByName: string; DecidedAt: string | null; DecisionNote: string; CreatedAt: string;
}
/** A member's request on the club's card (ClubMemberFeesGet's `instalmentRequests`). */
export interface CardInstalmentRequest {
    RequestID: number; ChargeID: number; Parts: number; Note: string; Status: InstalmentRequestStatus; AskedByName: string; DecidedByName: string;
    DecidedAt: string | null; DecisionNote?: string; CreatedAt: string;
}
export interface CardRefund {
    RefundID: number; ChargeID: number; Method: RefundMethod; AmountCents: number; PayeeName: string; PayeeIban: string; Description: string; Status: RefundStatus;
    PaidOn: string | null; TreasuryEntryID?: number | null; TransactionID?: number | null; CreatedByName?: string; CreatedAt: string;
    CancelledByName?: string; CancelReason?: string;
}
export interface CardTransfer {
    TransferID: number; FromMemberID: number; FromName: string; FromSurname: string; ToMemberID: number; ToName: string; ToSurname: string; AmountCents: number;
    AgreedByName: string; AgreedHow: CreditAgreedHow; AgreedOn: string; ByName: string; CreatedAt: string;
}

/** The member asked about (IsAnchor 1) first, then the brothers and sisters: a common payer of the club's. */
export interface FamilyMember {
    MemberID: number; MemberNo: number; Name: string; Surname: string; LeftDate: string | null; IsAnchor: number; CreditCents: number; OpenCents: number;
}
export interface FamilyCharge { ChargeID: number; MemberID: number; Kind: 'fee' | 'opening'; PlanName: string; Period: string; DueDate: string; OpenCents: number; Reference: string }
export interface FamilyPayer { MemberID: number; UserID: number; Name: string }
export interface FamilyAnswer { members: FamilyMember[]; charges: FamilyCharge[]; payers: FamilyPayer[] }
export interface FamilyCashInput {
    AmountCents: number; Allocations: Array<{ ChargeID: number; AmountCents: number }>; CreditMemberID?: number; PayerName?: string; PaidOn?: string; Note?: string;
}
export interface FamilyCashAnswer {
    GroupID: number; ClubID: number; AmountCents: number; PaidOn: string; ConfirmationNo: number; ConfirmationYear: number; CreditMemberID: number | null;
    /** the group's first payment (its confirmation is the group's) */
    PaymentID: number;
    payments: Array<{ PaymentID: number; MemberID: number; AmountCents: number; AllocatedCents: number }>;
    /** how many payers got the confirmation by mail (0 in setup, or with no payer) */
    Mailed: number;
}

export interface RefundInput { Method: RefundMethod; AmountCents: number; PayeeName: string; PayeeIban?: string; Description?: string; PaidOn?: string; Note?: string }
export interface RefundRow {
    RefundID: number; ClubID: number; MemberID: number; MemberNo: number; Name: string; Surname: string; LeftDate: string | null; ChargeID: number;
    Method: RefundMethod; AmountCents: number; PayeeName: string; PayeeIban: string; Description: string; Note: string; Status: RefundStatus; PaidOn: string | null;
    TransactionID: number | null; TreasuryEntryID: number | null; CashDocKind: string | null; CashDocNo: number | null; CashDocYear: number | null;
    CreatedByName: string; CreatedAt: string; CancelledByName: string; CancelledAt: string | null; CancelReason: string;
    ClubName: string; ClubIban: string | null;
    /** the member's credit left after it */
    CreditLeftCents: number;
}
/** A bank refund's payment order: THE CLUB PAYS the payee; model HR99, no reference; the values to copy into the club's bank. */
export interface RefundOrder { FromIban: string; Payer: string; ToIban: string; Recipient: string; Model: string; Reference: string; Purpose: string; Description: string; Amount: string }
export interface RefundView { refund: RefundRow; order: RefundOrder | null; barcode: SlipBarcode | null }
export interface TransferInput { ToMemberID: number; AmountCents: number; AgreedByUserID: number; AgreedHow: CreditAgreedHow; AgreedOn: string; Note?: string }
export interface TransferAnswer {
    TransferID: number; ClubID: number; FromMemberID: number; ToMemberID: number; AmountCents: number; OutChargeID: number; InChargeID: number;
    AgreedByName: string; AgreedHow: CreditAgreedHow; AgreedOn: string; UsedCents: number;
}
export interface ClubCreditRow {
    MemberID: number; MemberNo: number; Name: string; Surname: string; LeftDate: string | null; CreditCents: number; LastPayerName: string | null; LastPayerIban: string | null;
}
export interface ClubRefundRow {
    RefundID: number; MemberID: number; MemberNo: number; Name: string; Surname: string; Method: RefundMethod; AmountCents: number; PayeeName: string;
    Status: RefundStatus; PaidOn: string | null; CreatedAt: string;
}
export interface ClubTransferRow {
    TransferID: number; FromMemberID: number; FromName: string; FromSurname: string; ToMemberID: number; ToName: string; ToSurname: string; AmountCents: number;
    AgreedByName: string; AgreedHow: CreditAgreedHow; AgreedOn: string; CreatedAt: string;
}
export interface ClubCredits { credits: ClubCreditRow[]; refunds: ClubRefundRow[]; transfers: ClubTransferRow[] }

// ---- instalments: the console's split (the API's familyFeesRules.ts twins; ../naTerenuApp/utils/__tests__/instalmentRequestView.test.ts) ----
/** 'YYYY-MM-DD' + n months, kept in the month (31 January + 1 month = the end of February). */
export function addMonths(day: string, n: number): string {
    const [y, m, d] = day.split('-').map(Number);
    const t = y * 12 + (m - 1) + n;
    const ny = Math.floor(t / 12); const nm = (t % 12) + 1;
    const lastDay = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
    return `${String(ny).padStart(4, '0')}-${String(nm).padStart(2, '0')}-${String(Math.min(d, lastDay)).padStart(2, '0')}`;
}
/** Even parts a month apart from the first day; the cents the division leaves go one each on the first parts (adds up to the cent). */
export function evenParts(amountCents: number, n: number, firstDue: string): InstalmentPart[] {
    const count = Math.max(INSTALMENTS_MIN, Math.min(INSTALMENTS_MAX, Math.trunc(n)));
    const base = Math.floor(amountCents / count);
    const extra = amountCents - base * count;
    return Array.from({ length: count }, (_, i) => ({ DueDate: addMonths(firstDue, i), AmountCents: base + (i < extra ? 1 : 0) }));
}
/** The parts' check before the call (the API's 118168): 2-12, each a day and a positive amount, the sum THE CHARGE'S AMOUNT, the days
 *  strictly up, none before today, none more than two years on. Null = they hold. */
export function partsProblem(parts: readonly InstalmentPart[], amountCents: number, today: string): 'count' | 'part' | 'days' | 'sum' | null {
    if (parts.length < INSTALMENTS_MIN || parts.length > INSTALMENTS_MAX) return 'count';
    const last = addMonths(today, 24);
    let sum = 0; let prev = '';
    for (const p of parts) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(p.DueDate)) || !Number.isInteger(p.AmountCents) || p.AmountCents <= 0) return 'part';
        if (p.DueDate < today || p.DueDate > last || (prev !== '' && p.DueDate <= prev)) return 'days';
        sum += p.AmountCents; prev = p.DueDate;
    }
    return sum === amountCents ? null : 'sum';
}
/** ONE FAMILY PAYMENT'S SPLIT (FamilySplitFill's twin, the API's splitFamily): the picked charges OLDEST DUE FIRST (the due day, then the
 *  charge), each up to what is open on it, until the amount runs out; the rest is a credit. The app's cash page and the console's use it. */
export function familyAllocations(charges: ReadonlyArray<{ ChargeID: number; DueDate: string; OpenCents: number }>, picked: Readonly<Record<number, boolean>>,
    cents: number): { allocations: Array<{ ChargeID: number; AmountCents: number }>; creditCents: number } {
    const order = (a: { ChargeID: number; DueDate: string }, b: { ChargeID: number; DueDate: string }): number =>
        (a.DueDate < b.DueDate ? -1 : a.DueDate > b.DueDate ? 1 : a.ChargeID - b.ChargeID);
    let left = Math.max(0, Math.trunc(cents));
    const allocations: Array<{ ChargeID: number; AmountCents: number }> = [];
    for (const c of charges.filter((x) => picked[x.ChargeID]).sort(order)) {
        const part = Math.min(left, Number(c.OpenCents));
        if (part > 0) { allocations.push({ ChargeID: c.ChargeID, AmountCents: part }); left -= part; }
    }
    return { allocations, creditCents: left };
}
/** Whether the club may split a charge (ClubChargeInstalmentsSet's 118167): an open plan charge or debt, not split, not a part. */
export const splittable = (c: { Kind: string; FeePlanID?: number | null; Status: string; Instalments?: number; InstalmentNo?: number }): boolean =>
    ((c.Kind === 'fee' && Number(c.FeePlanID ?? 0) > 0) || c.Kind === 'opening') && (c.Status === 'open' || c.Status === 'partly')
    && Number(c.Instalments ?? 0) === 0 && Number(c.InstalmentNo ?? 0) === 0;

// ---- the files (each front end downloads or shares them its own way) -----------------------------------------------------
export const familySlipPdfPath = (id: number, lang: 'hr' | 'en' = 'hr'): string => `/api/v1/fees/mine/family-slips/${id}/pdf?Lang=${lang}`;
export const familySlipPngPath = (id: number): string => `/api/v1/fees/mine/family-slips/${id}/png`;
export const paymentGroupMineConfirmationPath = (groupID: number, lang: 'hr' | 'en' = 'hr'): string =>
    `/api/v1/fees/mine/payment-groups/${groupID}/confirmation?Lang=${lang}`;
export const paymentGroupConfirmationPath = (groupID: number, lang: 'hr' | 'en' = 'hr'): string => `/api/v1/payment-groups/${groupID}/confirmation?Lang=${lang}`;
export const refundPngPath = (refundID: number): string => `/api/v1/fees/refunds/${refundID}/png`;

export const useFamilyFeesService = () => {
    const api = useApiClient();
    // the payer
    const slipOptions = (): Promise<ApiResponse<FamilySlipOptions>> => api.get<FamilySlipOptions>('/api/v1/fees/mine/family-slips');
    const slipMake = (charges: number[]): Promise<ApiResponse<FamilySlipView>> => api.post<FamilySlipView>('/api/v1/fees/mine/family-slips', { Charges: charges });
    const slipGet = (id: number): Promise<ApiResponse<FamilySlipView>> => api.get<FamilySlipView>(`/api/v1/fees/mine/family-slips/${id}`);
    const slipRemake = (id: number): Promise<ApiResponse<FamilySlipView>> => api.post<FamilySlipView>(`/api/v1/fees/mine/family-slips/${id}/remake`, {});
    const instalmentAsk = (chargeID: number, parts: number, note: string): Promise<ApiResponse<{ RequestID: number; ChargeID: number; Status: InstalmentRequestStatus }>> =>
        api.post(`/api/v1/fees/mine/charges/${chargeID}/instalment-request`, { Parts: parts, Note: note || undefined });
    const instalmentWithdraw = (requestID: number): Promise<ApiResponse<{ RequestID: number; Status: InstalmentRequestStatus }>> =>
        api.post(`/api/v1/fees/mine/instalment-requests/${requestID}/withdraw`, {});
    // the club
    const instalments = (chargeID: number, parts: InstalmentPart[], requestID?: number): Promise<ApiResponse<{ ChargeID: number; Slips: number; parts: unknown[] }>> =>
        api.post(`/api/v1/fees/charges/${chargeID}/instalments`, { Parts: parts, RequestID: requestID || undefined });
    const cancelToCredit = (chargeID: number, reason: string): Promise<ApiResponse<{ ChargeID: number; ReleasedCents: number }>> =>
        api.post(`/api/v1/fees/charges/${chargeID}/cancel-to-credit`, { Reason: reason });
    const requests = (clubID: number, status: InstalmentRequestStatus | '' = ''): Promise<ApiResponse<{ requests: ClubInstalmentRequest[] }>> =>
        api.get(`/api/v1/clubs/${clubID}/fees/instalment-requests${status ? `?Status=${status}` : ''}`);
    const requestRefuse = (requestID: number, note: string): Promise<ApiResponse<{ RequestID: number; Status: InstalmentRequestStatus }>> =>
        api.post(`/api/v1/fees/instalment-requests/${requestID}/refuse`, { Note: note });
    const family = (memberID: number): Promise<ApiResponse<FamilyAnswer>> => api.get<FamilyAnswer>(`/api/v1/fees/members/${memberID}/family`);
    const cashFamily = (memberID: number, b: FamilyCashInput): Promise<ApiResponse<FamilyCashAnswer>> => api.post<FamilyCashAnswer>(`/api/v1/fees/members/${memberID}/cash-family`, b);
    const acceptFamily = (transactionID: number, creditMemberID?: number): Promise<ApiResponse<{ TransactionID: number; PaymentGroupID: number | null; Status: string }>> =>
        api.post(`/api/v1/bank-lines/${transactionID}/accept-family`, { CreditMemberID: creditMemberID || undefined });
    const refund = (memberID: number, b: RefundInput): Promise<ApiResponse<RefundView>> => api.post<RefundView>(`/api/v1/fees/members/${memberID}/refunds`, b);
    const refundGet = (refundID: number): Promise<ApiResponse<RefundView>> => api.get<RefundView>(`/api/v1/fees/refunds/${refundID}`);
    const refundCancel = (refundID: number, reason: string): Promise<ApiResponse<{ refund: RefundRow }>> => api.post(`/api/v1/fees/refunds/${refundID}/cancel`, { Reason: reason });
    const refundLink = (refundID: number, transactionID: number): Promise<ApiResponse<{ refund: RefundRow }>> =>
        api.post(`/api/v1/fees/refunds/${refundID}/link`, { TransactionID: transactionID });
    const transfer = (memberID: number, b: TransferInput): Promise<ApiResponse<TransferAnswer>> => api.post<TransferAnswer>(`/api/v1/fees/members/${memberID}/credit-transfer`, b);
    const credits = (clubID: number): Promise<ApiResponse<ClubCredits>> => api.get<ClubCredits>(`/api/v1/clubs/${clubID}/fees/credits`);
    return {
        slipOptions, slipMake, slipGet, slipRemake, instalmentAsk, instalmentWithdraw,
        instalments, cancelToCredit, requests, requestRefuse, family, cashFamily, acceptFamily, refund, refundGet, refundCancel, refundLink, transfer, credits,
    };
};
