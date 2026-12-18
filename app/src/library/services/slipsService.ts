import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

/**
 * HUB-3A SLIPS (uplatnice; api/src/modules/core/slips/; PLAN §4.4; task 13).
 *   * "Plati" (the app and its web build): `mine(chargeID)` -- the slip of a charge for whoever pays (the API decides: the
 *     member, a guardian, a helper only as the named payer), with the copy buttons' values and THE BARCODE THE API DREW
 *     (one SVG path in module units: draw it with `slipViewBox`); the PDF and the barcode's PNG are files each front end
 *     fetches its own way (`minePdfPath`, `minePngPath`).
 *   * The slip by link (the site's /u/<token>, no account): `publicGet(token)`, `publicPdfPath`, `publicPngPath` -- plain
 *     links, no token needed.
 *   * The club's side (the treasurer and the president): `list`, `send` ("Pošaljite neposlane"), `sample` (what parents
 *     will get; the board, in any status), and the files `batchPath` (the batch PDF for printing) and `samplePdfPath`.
 * A slip that is not `open` carries its State only: nothing to pay, nothing to copy. THE API DECIDES everything; this file
 * only names the routes and the shapes.
 */

export const SLIP_STATES = ['open', 'replaced', 'cancelled', 'paid', 'written_off', 'unavailable', 'noAccount', 'none'] as const;
export type SlipState = (typeof SLIP_STATES)[number];

export interface SlipShown {
    State: SlipState;
    ClubName: string;
    /** "Luka H." */
    Member?: string;
    ChargeID?: number; MemberID?: number; MemberNo?: number; MemberName?: string; MemberSurname?: string;
    Kind?: 'fee' | 'opening'; PlanName?: string; Period?: string;
    AmountCents?: number; PaidCents?: number;
    /** What the slip asks for: the open rest. */
    OpenCents?: number;
    DueDate?: string; PayerName?: string;
    RecipientName?: string; RecipientStreet?: string; RecipientCity?: string;
    /** ISO 20022 purpose code: OTHR. */
    Purpose?: string;
    /** The board's sample (a made-up member). */
    Sample?: number;
}
/** Exactly what the barcode carries: what the copy buttons copy. */
export interface SlipCopy { Iban: string; Model: string; Reference: string; ModelReference: string; Amount: string; Description: string; Recipient: string }
/** The PDF417 symbol as one SVG path in module units (a row is RowModules tall), without its quiet zone. */
export interface SlipBarcode { Path: string; Cols: number; Rows: number; RowModules: number; Quiet: number; Payload?: string }
export interface SlipView { slip: SlipShown; copy: SlipCopy | null; barcode: SlipBarcode | null; Lang?: 'hr' | 'en' }

/** The viewBox to draw the path in, with the quiet zone (`quiet` modules; HUB's minimum is 2). */
export const slipViewBox = (b: SlipBarcode, quiet = Math.max(b.Quiet, 4)): string =>
    `${-quiet} ${-quiet} ${b.Cols + 2 * quiet} ${b.Rows * b.RowModules + 2 * quiet}`;
/** The symbol's width / height with the quiet zone (an <Svg> keeps it). */
export const slipAspect = (b: SlipBarcode, quiet = Math.max(b.Quiet, 4)): number => (b.Cols + 2 * quiet) / (b.Rows * b.RowModules + 2 * quiet);

export type SlipMailState = 'queued' | 'sending' | 'sent' | 'noEmail' | 'failed' | 'dropped';
export interface ClubSlipRow {
    SlipID: number; ChargeID: number; MemberID: number; MemberNo: number; Name: string; Surname: string; PayerName: string;
    Via: 'own' | 'named' | 'guardian'; MailState: SlipMailState; MailedAt: string | null; LinkOpenedAt: string | null; Replaced: number; CreatedAt: string;
    Period: string; PlanName: string; Kind: string; OpenCents: number; ChargeStatus: string; SlipState: SlipState; RunID: number | null;
}
export interface ClubSlipsSummary {
    ClubID: number; ClubStatus: string; CanSend: number; SendCode: number; HasAccount: number;
    Slips: number; Queued: number; Sent: number; NoEmail: number; Failed: number; Dropped: number; Opened: number; Replaced: number;
    /** Open charges with no slip yet ("Pošaljite neposlane"). */
    Unsent: number;
}
export interface ClubSlipSample extends SlipView {
    sample: { ClubID: number; ClubName: string; ClubStatus: string; CanSend: number; HasAccount: number; Payers: number; RecipientName: string; Iban: string | null };
    mail: { Subject: string; Html: string };
}
export interface SlipsBatchQuery { RunID?: number; Period?: string; GroupID?: number; ChargeID?: number; Lang?: 'hr' | 'en' }

const query = (q: Record<string, string | number | undefined>): string => {
    const parts = Object.entries(q).filter(([, v]) => v !== undefined && v !== '' && v !== 0).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`);
    return parts.length ? `?${parts.join('&')}` : '';
};

// ---- the files (each front end downloads or shares them its own way) -----------------------------------------------------
export const slipMinePdfPath = (chargeID: number, lang: 'hr' | 'en' = 'hr'): string => `/api/v1/fees/mine/charges/${chargeID}/slip/pdf?Lang=${lang}`;
export const slipMinePngPath = (chargeID: number): string => `/api/v1/fees/mine/charges/${chargeID}/slip/png`;
export const slipPublicPdfPath = (token: string, lang?: 'hr' | 'en'): string => `/api/v1/public/slips/${encodeURIComponent(token)}/pdf${lang ? `?Lang=${lang}` : ''}`;
export const slipPublicPngPath = (token: string): string => `/api/v1/public/slips/${encodeURIComponent(token)}/png`;
export const slipsBatchPath = (clubID: number, q: SlipsBatchQuery = {}): string =>
    `/api/v1/clubs/${clubID}/fees/slips/batch${query({ RunID: q.RunID, Period: q.Period, GroupID: q.GroupID, ChargeID: q.ChargeID, Lang: q.Lang })}`;
export const slipSamplePdfPath = (clubID: number, lang: 'hr' | 'en' = 'hr'): string => `/api/v1/clubs/${clubID}/fees/slips/sample/pdf?Lang=${lang}`;

export const useSlipsService = () => {
    const api = useApiClient();
    const mine = (chargeID: number): Promise<ApiResponse<SlipView>> => api.get<SlipView>(`/api/v1/fees/mine/charges/${chargeID}/slip`);
    const publicGet = (token: string): Promise<ApiResponse<SlipView>> => api.get<SlipView>(`/api/v1/public/slips/${encodeURIComponent(token)}`);
    const list = (clubID: number, q: { Period?: string; RunID?: number } = {}): Promise<ApiResponse<{ summary: ClubSlipsSummary; slips: ClubSlipRow[] }>> =>
        api.get(`/api/v1/clubs/${clubID}/fees/slips${query({ Period: q.Period, RunID: q.RunID })}`);
    const send = (clubID: number): Promise<ApiResponse<{ ClubID: number; Made: number; Requeued: number }>> => api.post(`/api/v1/clubs/${clubID}/fees/slips/send`, {});
    const sample = (clubID: number, lang: 'hr' | 'en' = 'hr'): Promise<ApiResponse<ClubSlipSample>> =>
        api.get<ClubSlipSample>(`/api/v1/clubs/${clubID}/fees/slips/sample?Lang=${lang}`);
    return { mine, publicGet, list, send, sample };
};
