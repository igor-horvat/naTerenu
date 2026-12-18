import { useApiClient } from '@library/providers';
import type { ApiResponse } from '@library/types';

export type LegalDoc = 'privacy' | 'terms';

/** What the API says this account owes (DB 22). `required` is the API's, not this build's. */
export interface ConsentState {
    required: Record<LegalDoc, string>;
    accepted: Partial<Record<LegalDoc, string>>;
    outstanding: LegalDoc[];
}

export const useConsentsService = () => {
    const { get, post } = useApiClient();

    const getConsents = (): Promise<ApiResponse<ConsentState>> => get<ConsentState>('/api/v1/user/consents');

    /** Accept the PUBLISHED version of one document; the API stamps which. */
    const acceptConsent = (docType: LegalDoc, locale: string) =>
        post<{ DocType: LegalDoc; DocVersion: string; outstanding: LegalDoc[] }>(
            '/api/v1/user/consents', { DocType: docType, Locale: locale.slice(0, 5), AppName: 'naterenu' },
        );

    return { getConsents, acceptConsent };
};
