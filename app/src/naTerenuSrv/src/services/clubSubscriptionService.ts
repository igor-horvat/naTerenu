import i18n from 'i18next';
import { useApiClient } from '@library/providers/ApiClientProvider';
import type { ApiResponse } from '@library/types';
import type { SlipBarcode, SlipCopy } from '@library/services/slipsService';
import { config } from '@/environment';
import { fileNameOf, saveBlob } from './membersFileService';

/**
 * Paket kluba (task 84, PLAN §4.29): the club's own page, for the president and the treasurer (117002 for anybody else). IN THE CONSOLE'S FOLDER
 * AND NOT IN THE SHARED LIBRARY ON PURPOSE: the phone app shows no price and no way to buy (naTerenuApp's neutralPlan.test.ts).
 */
export interface ClubSubscription {
    ClubID: number; PlanID: number; Courts: number; Pilot: number; Period: 'month' | 'year'; State: 'none' | 'free' | 'paid' | 'soon' | 'late' | 'core';
    Covered: 'free' | 'paid' | ''; Due: number; Beta: number; Agreed: number; CoveredUntil: string | null; PaidUntil: string | null; OpenUntil: string | null;
    NextFrom: string | null; NextUntil: string | null; NextCents: number | null; Members: number | null; CourtCount: number | null; Estimate: number | null;
    UpravaReadOnly: number; TereniReadOnly: number;
}
export interface ClubPlanFeature { Feature: string; Need: 'free' | 'uprava' | 'tereni'; IsReadOnly: number }
export interface ClubSubscriptionPage {
    subscription: ClubSubscription | null;
    features: ClubPlanFeature[];
    payments: Array<{ PaidOn: string; AmountCents: number; PeriodFrom: string; PeriodUntil: string; InvoiceNo: string }>;
    slip: { PeriodFrom: string; PeriodUntil: string; Periods: number; AmountCents: number; copy: SlipCopy; barcode: SlipBarcode } | null;
}

export const useClubSubscriptionService = () => {
    const api = useApiClient();
    const get = (clubID: number): Promise<ApiResponse<ClubSubscriptionPage>> => api.get(`/api/v1/clubs/${clubID}/subscription`);
    const slipPdf = async (clubID: number, lang: 'hr' | 'en'): Promise<ApiResponse<{ FileName: string }>> => {
        try {
            const res = await fetch(`${config.api.baseUrl}/api/v1/clubs/${clubID}/subscription/slip.pdf?Lang=${lang}`, { headers: api.authHeaders() });
            if (!res.ok) {
                const data = await res.json().catch(() => null) as Record<string, unknown> | null;
                const code = String(data?.message ?? res.status);
                const key = `errorcode.${code}`;
                return { success: false, errorCode: code, error: i18n.exists(key) ? String(i18n.t(key)) : code };
            }
            const name = fileNameOf(res.headers.get('Content-Disposition')) ?? 'Uplatnica-Na-Terenu.pdf';
            saveBlob(await res.blob(), name);
            return { success: true, data: { FileName: name } };
        } catch (err) {
            return { success: false, error: err instanceof Error ? err.message : String(err) };
        }
    };
    return { get, slipPdf };
};
