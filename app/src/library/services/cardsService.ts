import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

/**
 * THE MEMBERSHIP CARD (članska iskaznica; api/src/modules/core/cards/; PLAN §4.23; task 78):
 *   * `mine()` -- my card and my children's (own, a parent, a helper), EACH APP CARD WITH ITS KEY (hex): the phone makes the
 *     code every 30 seconds with no signal (the app's utils/cardCode.ts). A helper gets no member number and no category.
 *     A printed card is only named here (`printed`): its key never leaves the API.
 *   * `print(memberID)` then `pdfPath(cardID)` -- a printed card for a child without a phone (own / a parent, or the board;
 *     never a helper); printing again cancels the one before. `cancel(cardID, reason)` -- lost, renewed (a new app card: the
 *     next `mine()` makes it), left (the board).
 *   * `sheet(eventID, date)` -- a coach's CHECK-IN LIST: the keys of the sheet's members, the cancelled cards, whether the fee is
 *     paid only as the caller sees it today (`my.Fees`: 'state' a FeeState, 'owes' only owes or not).
 *   * `member(memberID)` -- the console's history of a member's cards (the board): no key, no Ref.
 * THE API DECIDES who holds, prints and checks a card; a screen shows what arrived.
 */
export type CardLevel = 'own' | 'full' | 'helper';
export interface MyCard { CardID: number; Ref: string; Key: string; IssuedAt: string }
export interface MyCardMember {
    MemberID: number; ClubID: number; ClubName: string; ClubStatus: string; Name: string; Surname: string; Level: CardLevel;
    /** null for a helper (the grandmother holds the card, not the record). */
    MemberNo: number | null; Category: 'active' | 'supporting' | 'honorary' | 'executive' | null;
    Groups: string; Season: string; CanPrint: number;
    /** The app card; null while the club is paused and none was made yet. */
    card: MyCard | null;
    printed: { CardID: number; PrintNo: number; IssuedAt: string } | null;
}
export interface CardsMine { ServerTime: string; members: MyCardMember[] }
export interface CardCancelAnswer { CardID: number; MemberID: number; Kind: 'app' | 'print'; Status: 'cancelled'; CancelledAt: string; CancelReason: string }
export interface CardPrintAnswer { CardID: number; MemberID: number; ClubID: number; Kind: 'print'; PrintNo: number; IssuedAt: string }
export type CardCancelReason = 'lost' | 'renewed' | 'left';

export interface SheetCard { CardID: number; MemberID: number; Kind: 'app' | 'print'; Ref: string; Key: string }
export interface SheetCancelledCard { MemberID: number; Kind: 'app' | 'print'; Ref: string; CancelledAt: string }
export type SheetFee = { MemberID: number; FeeState: 'ok' | 'due' | 'overdue' | 'long_overdue' | string } | { MemberID: number; Owes: number };
export interface CheckinList {
    my: { CanWrite: number; WriteCode: number; Fees: 'state' | 'owes'; ServerTime: string };
    cards: SheetCard[]; cancelled: SheetCancelledCard[]; fees: SheetFee[];
}
export interface ClubMemberCards {
    member: { MemberID: number; ClubID: number; Name: string; Surname: string; HasLeft: number } | null;
    cards: Array<{ CardID: number; Kind: 'app' | 'print'; PrintNo: number; Status: 'active' | 'cancelled'; IssuedAt: string; IssuedByName: string;
        CancelledAt: string | null; CancelledByName: string; CancelReason: '' | 'lost' | 'reprint' | 'renewed' | 'left' }>;
    my: { CanEdit: number };
}

/** The printed card's PDF (GET with the session's token: each front end downloads it its own way). */
export const cardPdfPath = (cardID: number, lang: 'hr' | 'en' = 'hr'): string => `/api/v1/cards/${cardID}/pdf?Lang=${lang}`;

export const useCardsService = () => {
    const api = useApiClient();
    const mine = (): Promise<ApiResponse<CardsMine>> => api.get<CardsMine>('/api/v1/cards/mine');
    const print = (memberID: number): Promise<ApiResponse<CardPrintAnswer>> => api.post<CardPrintAnswer>(`/api/v1/members/${memberID}/cards/print`, {});
    const cancel = (cardID: number, reason: CardCancelReason): Promise<ApiResponse<CardCancelAnswer>> =>
        api.post<CardCancelAnswer>(`/api/v1/cards/${cardID}/cancel`, { Reason: reason });
    const sheet = (eventID: number, date: string): Promise<ApiResponse<CheckinList>> => api.get<CheckinList>(`/api/v1/events/${eventID}/attendance/cards?Date=${date}`);
    const member = (memberID: number): Promise<ApiResponse<ClubMemberCards>> => api.get<ClubMemberCards>(`/api/v1/members/${memberID}/cards`);
    return { mine, print, cancel, sheet, member };
};
