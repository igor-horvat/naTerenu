import i18n from 'i18next';
import { useApiClient } from '@library/providers/ApiClientProvider';
import type { ApiResponse } from '@library/types';
import { config } from '@/environment';
import { reauthHeaders } from '@/utils/reauth';
import { fileNameOf, saveBlob } from './membersFileService';

/**
 * Pretplate for OUR ADMIN (task 84, PLAN §4.29; the API's subscriptionsAdmin.controller.ts): a record kept by hand. Nothing is charged and no
 * invoice is issued; the periods to invoice go out as CSV. Every change wants the step-up proof and is audited (subscription.*).
 */
export type SubscriptionState = 'none' | 'free' | 'paid' | 'soon' | 'late' | 'core';
export type SubscriptionPeriod = 'month' | 'year';

export interface SubscriptionRow {
    ClubID: number; ShortName: string; LegalName: string; City: string | null; ClubStatus: string; HasRow: number; PlanID: number; Courts: number; Pilot: number;
    Period: SubscriptionPeriod; AgreedCents: number | null; Due: number; State: SubscriptionState; Covered: 'free' | 'paid' | ''; IsReadOnly: number;
    FreeUntil: string | null; PaidUntil: string | null; CoveredUntil: string | null; OpenUntil: string | null;
    NextFrom: string | null; NextUntil: string | null; NextCents: number | null; Members: number | null; CourtCount: number | null; Estimate: number | null; Note: string;
}
export interface SubscriptionPrices {
    ValidFrom: string; Tier1Max: number; Tier1Cents: number; Tier2Max: number; Tier2Cents: number; Tier3Cents: number; CourtCents: number; YearMonths: number;
}
export interface SubscriptionList { Today: string; BetaAllFree: number; subscriptions: SubscriptionRow[]; prices: SubscriptionPrices[]; settings: Record<string, string> }
export interface SubscriptionPeriodRow {
    N: number; PeriodFrom: string; PeriodUntil: string; Members: number; CourtCount: number; Estimate: number; MonthCents: number; AmountCents: number; Late: number;
}
export interface SubscriptionPaymentRow {
    PaymentID: number; PaidOn: string; AmountCents: number; ExpectedCents: number; PlanID: number; Courts: number; Period: SubscriptionPeriod; Periods: number;
    PeriodFrom: string; PeriodUntil: string; InvoiceNo: string; Note: string; RecordedAt: string; CancelledAt: string | null; CancelReason: string; IsLast: number;
}
export interface SubscriptionNoticeRow { Kind: 'before' | 'after' | 'switch'; AboutDay: string; ToldOn: string; How: 'mail' | 'other'; Mails: number; Note: string }
export interface SubscriptionOne { subscription: SubscriptionRow | null; periods: SubscriptionPeriodRow[]; payments: SubscriptionPaymentRow[]; notices: SubscriptionNoticeRow[] }
export interface SubscriptionDueRow extends SubscriptionPeriodRow {
    ClubID: number; ShortName: string; LegalName: string; Oib: string; PlanID: number; Courts: number; Period: SubscriptionPeriod; Agreed: number;
}
export interface PlanLossRow {
    ClubID: number; ShortName: string; City: string | null; ClubStatus: string; LosesUprava: number; LosesCourts: number; Uses: string | null;
    ToldOn: string | null; FromDay: string | null; IsTold: number;
}
export interface PlanLoss { loss: PlanLossRow[]; switch: { Day: string; BetaAllFree: number; Clubs: number; NotTold: number; MayTurnOff: number } | null }

export interface SubscriptionSave {
    PlanID: 1 | 2; Courts: 0 | 1; Pilot: 0 | 1; FreeUntil: string | null; Period: SubscriptionPeriod; AgreedCents: number | null; Note: string;
}
export interface SubscriptionPaymentInput { From: string; Periods: number; PaidOn: string; AmountCents: number; InvoiceNo: string; Note: string }
export interface SubscriptionSettingsInput {
    TrialDays: number; StartsOn: string; GraceDays: number; RemindBeforeDays: number; RemindAfterDays: number; Iban: string; Holder: string; Address: string;
}
export interface PlanNoticeInput { ClubIDs?: number[]; FromDay: string; How: 'mail' | 'other'; ToldOn?: string; Note?: string }

const BASE = '/api/v1/clubs/admin/subscriptions';

export const useSubscriptionsAdminService = () => {
    const api = useApiClient();
    const describe = (code: string): string => {
        const key = `errorcode.${code}`;
        return i18n.exists(key) ? String(i18n.t(key)) : code;
    };
    const list = (): Promise<ApiResponse<SubscriptionList>> => api.get(`${BASE}/list`);
    const due = (days: number): Promise<ApiResponse<{ due: SubscriptionDueRow[] }>> => api.get(`${BASE}/due?Days=${days}`);
    const one = (clubID: number): Promise<ApiResponse<SubscriptionOne>> => api.get(`${BASE}/${clubID}`);
    const save = (clubID: number, b: SubscriptionSave, proof?: string): Promise<ApiResponse<SubscriptionOne>> => api.put(`${BASE}/${clubID}`, b, reauthHeaders(proof));
    const paymentAdd = (clubID: number, b: SubscriptionPaymentInput, proof?: string): Promise<ApiResponse<SubscriptionOne>> =>
        api.post(`${BASE}/${clubID}/payments`, b, reauthHeaders(proof));
    const paymentCancel = (clubID: number, paymentID: number, Reason: string, proof?: string): Promise<ApiResponse<SubscriptionOne>> =>
        api.post(`${BASE}/${clubID}/payments/${paymentID}/cancel`, { Reason }, reauthHeaders(proof));
    const pricesSet = (b: SubscriptionPrices, proof?: string): Promise<ApiResponse<SubscriptionList>> => api.put(`${BASE}/prices`, b, reauthHeaders(proof));
    const settingsSet = (b: SubscriptionSettingsInput, proof?: string): Promise<ApiResponse<SubscriptionList>> => api.put(`${BASE}/settings`, b, reauthHeaders(proof));
    const planLoss = (day: string): Promise<ApiResponse<PlanLoss>> => api.get(`${BASE}/plan-loss${day ? `?Day=${day}` : ''}`);
    const planNotice = (b: PlanNoticeInput, proof?: string): Promise<ApiResponse<{ clubs: number; mails: number; failed: number }>> =>
        api.post(`${BASE}/plan-notice`, b, reauthHeaders(proof));
    /** The free beta for everybody (PUT /admin/flags): turning it OFF wants the proof and every club that would lose something told (117405). */
    const betaSet = (on: boolean, proof?: string): Promise<ApiResponse<{ betaAllFree: boolean }>> =>
        api.put('/api/v1/admin/flags', { BetaAllFree: on ? 1 : 0 }, reauthHeaders(proof));

    const dueCsv = async (days: number): Promise<ApiResponse<{ FileName: string }>> => {
        try {
            const res = await fetch(`${config.api.baseUrl}${BASE}/due.csv?Days=${days}`, { headers: api.authHeaders() });
            if (!res.ok) {
                const data = await res.json().catch(() => null) as Record<string, unknown> | null;
                const code = String(data?.message ?? res.status);
                return { success: false, errorCode: code, error: describe(code) };
            }
            const name = fileNameOf(res.headers.get('Content-Disposition')) ?? 'za-racune.csv';
            saveBlob(await res.blob(), name);
            return { success: true, data: { FileName: name } };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : String(err) };
        }
    };
    return { list, due, dueCsv, one, save, paymentAdd, paymentCancel, pricesSet, settingsSet, planLoss, planNotice, betaSet };
};
