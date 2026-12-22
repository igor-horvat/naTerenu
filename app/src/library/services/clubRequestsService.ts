import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';
import type { Bookkeeping, ClubRole, ClubStatus, LegalForm, SportPick } from './clubsService';

/**
 * THE CLUB REQUEST (api/src/modules/core/clubs/clubRequests.controller.ts; PLAN §3.1 steps 1-3; task 07): how a club
 * gets into Na Terenu. Any signed-in account looks its club up by OIB in our copy of the RNO register, sends the
 * request (the looked-up or typed data, the tax profile, the role it holds) and reads its status. Our admin approves
 * or refuses in the console. Pure fetch: the app (and its web build) use it.
 */

/** GET /club-requests/lookup/:oib. Found 0 = not in the register: the fields are typed by hand. */
export interface RnoLookup {
    Oib: string;
    Found: number;
    Name: string;
    RnoNumber: string;
    Address: string;
    PostalCode: string;
    City: string;
    /** The register's own text ("Udruga"). */
    LegalForm: string;
    /** Our legal form when the register's text says one we know; null = the asker picks. */
    LegalFormKey: LegalForm | null;
    LoadedAt: string | null;
}

export interface ClubRequestInput {
    Oib: string;
    LegalName: string;
    ShortName?: string;
    Address?: string;
    PostalCode?: string;
    City?: string;
    RnoNumber?: string;
    LegalForm: LegalForm;
    InVat: 0 | 1;
    ProfitTaxPayer: 0 | 1;
    Bookkeeping: Bookkeeping;
    FoundedYear: number;
    /** president | treasurer | secretary */
    RoleClaimed: ClubRole;
    /** Required when the asker is not the president: the approval invites them. */
    PresidentEmail?: string;
    PresidentName?: string;
    Note?: string;
    /** Task 69, "Koji sport?": the sports of the list (Ostalo with its typed name); the approval makes a section of each. */
    Sports?: SportPick[];
}

export type ClubRequestStatus = 'open' | 'approved' | 'refused' | 'withdrawn';

export interface MyClubRequest {
    RequestID: number;
    Oib: string;
    LegalName: string;
    ShortName: string;
    RoleClaimed: ClubRole;
    Status: ClubRequestStatus;
    RefuseReason: string;
    CreatedAt: string;
    DecidedAt: string | null;
    /** Set once approved. */
    ClubID: number | null;
    ClubStatus: ClubStatus | null;
}

/** The OIB's check digit (ISO 7064, MOD 11,10), as the API's common/validation/oib.ts: a typo is caught before the call. */
export const isValidOib = (raw: string): boolean => {
    if (!/^\d{11}$/.test(raw)) return false;
    let a = 10;
    for (let i = 0; i < 10; i++) {
        a = (a + Number(raw[i])) % 10;
        if (a === 0) a = 10;
        a = (a * 2) % 11;
    }
    return (11 - a) % 10 === Number(raw[10]);
};

export const useClubRequestsService = () => {
    const api = useApiClient();

    /** Limited per account (10 a minute; 117032). 117021: the club is in already; 117022: a request waits. */
    const lookup = (oib: string): Promise<ApiResponse<RnoLookup>> => api.get<RnoLookup>(`/api/v1/club-requests/lookup/${encodeURIComponent(oib)}`);
    const create = (body: ClubRequestInput): Promise<ApiResponse<{ RequestID: number; Status: ClubRequestStatus; InRegistry: number }>> =>
        api.post('/api/v1/club-requests', body);
    const mine = (): Promise<ApiResponse<{ requests: MyClubRequest[] }>> => api.get('/api/v1/club-requests');

    return { lookup, create, mine };
};
