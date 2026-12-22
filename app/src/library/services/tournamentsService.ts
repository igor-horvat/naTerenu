import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';
import type { BookingClash } from './bookingsService';
import type { MatchResultInput, MatchResultKind, MatchResultStatus } from './ladderService';

/**
 * CLUB TOURNAMENTS (Turniri; api/src/modules/core/tournaments/; PLAN §4.21; task 74):
 *   * the members' side: `mine()` -- my clubs' tournaments (the feature `tournaments` on), my people's matches of the next 14 days,
 *     the doubles entries waiting for my answer, the results waiting for my confirmation; `get(id)` -- a tournament (its events, the
 *     order of play, my entries); `event(id)` -- an event's page (the entries, the draw, the matches, the groups' tables, whom I may
 *     enter); `enter` (Prijavi se / Prijavi dijete; doubles names the partner, who confirms with `answer`), `withdraw`.
 *   * a match: `match(id)` (what I may do: `my.Sides`, `my.Referee`), `result` (task 73's form: sets, walkover, retired), `confirm`,
 *     `dispute`. A side's result waits 48 hours for the other side; the board's or a coach's ("Klub" › Turniri) holds at once.
 *   * the board's (the console, "Klub" › Turniri): `club(clubID)`, `save`, `eventSave`, `eventStatus`, `seeds`, `draw`, `knockout`,
 *     `schedule` (a court and a time, or "ne prije"; members' bookings in the way come back as `bookingClashes`), the PDFs' paths.
 * THE API DECIDES who may do what; a screen offers what arrived and shows the API's code. THE NAMES are the club's members' only (no
 * public route). No type here carries a phone, an e-mail or an OIB. Days are Zagreb's ('YYYY-MM-DD'), times its wall clock
 * ('YYYY-MM-DD HH:MM'); `ConfirmBy` is ISO UTC.
 */
export type TournamentStatus = 'draft' | 'published' | 'finished' | 'cancelled';
export type TournamentEventKind = 'singles' | 'doubles';
export type TournamentJoinScope = 'all' | 'groups';
export type TournamentFormat = 'knockout' | 'roundrobin' | 'groups_knockout';
export type TournamentEventStatus = 'open' | 'closed' | 'drawn' | 'finished' | 'cancelled';
export type TournamentEntryStatus = 'partner' | 'entered' | 'declined' | 'withdrawn';
export type TournamentMatchStatus = 'waiting' | 'ready' | 'played' | 'bye' | 'void';
export type TournamentStage = 'group' | 'knockout';

export const TOURNAMENT_FORMATS: readonly TournamentFormat[] = ['knockout', 'roundrobin', 'groups_knockout'];
export const TOURNAMENT_EVENT_KINDS: readonly TournamentEventKind[] = ['singles', 'doubles'];

export interface TournamentListRow {
    TournamentID: number; ClubID: number; ClubName: string; Name: string; Sport: string; StartDate: string; EndDate: string; Status: TournamentStatus;
    Events: number; OpenEvents: number; MyEntries: number;
}
/** A match of mine (my person or my child plays it) in the next 14 days; `MySides` 1 | 2 | 3 (both: two of my people). */
export interface TournamentMyMatch {
    MatchID: number; TournamentID: number; TournamentName: string; TournamentEventID: number; EventName: string; ClubID: number; ClubName: string;
    Stage: TournamentStage; GroupNo: number; Round: number; StartLocal: string | null; Day: string | null; NotBefore: number; Court: string;
    Name1: string; Name2: string; Status: TournamentMatchStatus; MySides: number; PersonIDs: string | null;
}
export interface TournamentPartnerAsk {
    EntryID: number; TournamentEventID: number; EventName: string; TournamentID: number; TournamentName: string; Name: string; PartnerName: string;
    PartnerMemberID: number;
}
export interface TournamentToConfirm {
    MatchID: number; TournamentEventID: number; EventName: string; Name1: string; Name2: string; ScoreText: string; ConfirmBy: string | null; MySides: number;
}
export interface TournamentsMineAnswer {
    tournaments: TournamentListRow[]; matches: TournamentMyMatch[]; partner: TournamentPartnerAsk[]; toConfirm: TournamentToConfirm[];
}

export interface TournamentEventRow {
    TournamentEventID: number; Name: string; Kind: TournamentEventKind; JoinScope: TournamentJoinScope; BornFrom: string | null; BornTo: string | null;
    MaxEntries: number; EntryDeadline: string; FeeCents: number; Format: TournamentFormat; GroupCount: number; Advance: number; Status: TournamentEventStatus;
    DrawSize: number; Entries: number; Waiting: number; CanEnter: number; WinnerName: string; GroupIDs: string;
}
/** A match on the order of play (it has a time). */
export interface TournamentScheduleRow {
    MatchID: number; TournamentEventID: number; EventName: string; Stage: TournamentStage; GroupNo: number; Round: number; Slot: number;
    PlaceID: number | null; Court: string; StartLocal: string; Day: string; NotBefore: number; Status: TournamentMatchStatus; Name1: string; Name2: string;
    Seed1: number | null; Seed2: number | null; Label1: string; Label2: string; ScoreText: string; WinnerSide: number | null; ResultStatus: MatchResultStatus | null;
}
export interface TournamentDetail {
    my: { Staff: number; CanEdit: number; Referee: number };
    tournament: {
        TournamentID: number; ClubID: number; ClubName: string; Name: string; SectionID: number; Sport: string; StartDate: string; EndDate: string;
        MatchMinutes: number; Note: string; Status: TournamentStatus;
    };
    events: TournamentEventRow[];
    schedule: TournamentScheduleRow[];
    /** my people's entries: `AsPartner` 1 = named as the partner */
    mine: Array<{ EntryID: number; TournamentEventID: number; Status: TournamentEntryStatus; MemberID: number; Name: string; PartnerName: string; AsPartner: number }>;
}

export interface TournamentEntryRow {
    EntryID: number; MemberID: number | null; Name: string; Guest: number; PartnerMemberID: number | null; PartnerName: string; PartnerGuest: number;
    Status: TournamentEntryStatus; Seed: number | null; Mine: number;
    // the board's only
    FeeCents?: number; ChargeID?: number | null; PartnerChargeID?: number | null; Source?: string; EnteredByName?: string; EnteredAt?: string;
    PartnerAnsweredAt?: string | null; WithdrawnAt?: string | null; WithdrawnByName?: string; WithdrawnReason?: string;
}
export interface TournamentMatchRow {
    MatchID: number; Stage: TournamentStage; GroupNo: number; Round: number; Slot: number; Entry1ID: number | null; Entry2ID: number | null;
    Name1: string; Name2: string; Seed1: number | null; Seed2: number | null; Label1: string; Label2: string; NextMatchID: number | null; NextSide: number | null;
    Status: TournamentMatchStatus; WinnerEntryID: number | null; PlaceID: number | null; Court: string; StartLocal: string | null; NotBefore: number;
    ResultID: number | null; ResultStatus: MatchResultStatus | null; Kind: MatchResultKind | null; Sets: number[][] | null; ScoreText: string;
    WinnerSide: number | null; RetiredSide: number | null; EnteredSide: number | null; ConfirmBy: string | null; MySides: number;
}
export interface TournamentTableRow {
    entryId: number; place: number; played: number; wins: number; losses: number; setsWon: number; setsLost: number; gamesWon: number; gamesLost: number; Name: string;
}
export interface TournamentEventDetail {
    my: { Staff: number; CanEdit: number; Referee: number; CanEnter: number; SeeList: number };
    event: {
        TournamentEventID: number; TournamentID: number; TournamentName: string; TournamentStatus: TournamentStatus; ClubID: number; Name: string;
        Kind: TournamentEventKind; JoinScope: TournamentJoinScope; BornFrom: string | null; BornTo: string | null; MaxEntries: number; EntryDeadline: string;
        FeeCents: number; Format: TournamentFormat; GroupCount: number; Advance: number; Status: TournamentEventStatus; WinnerEntryID: number | null;
        MatchMinutes: number; StartDate: string; EndDate: string; GroupIDs: string;
    };
    entries: TournamentEntryRow[];
    draw: {
        DrawID: number; Version: number; Format: TournamentFormat; Size: number; GroupCount: number; Advance: number; RandomSeed: number;
        Entries: Array<{ e: number; s: number | null }> | null; GroupEntries: number[][] | null; MadeAt: string; MadeByName: string; KnockoutAt: string | null;
        Versions: number;
    } | null;
    matches: TournamentMatchRow[];
    /** whom I may enter (mine first: `Mine` 1), a partner I may name (doubles), everybody for the board; `Entered` 1 = already in */
    eligible: Array<{ MemberID: number; Name: string; Adult: number; Mine: number; Entered: number }>;
    tables: Array<{ GroupNo: number; rows: TournamentTableRow[] }>;
    /** the knockout's rounds (the draw's size as a power of two), 0 before the draw */
    rounds: number;
}

export interface TournamentMatchDetail {
    my: { Sides: number; Referee: number; Board: number; Staff: number };
    match: {
        MatchID: number; ClubID: number; TournamentID: number; TournamentName: string; TournamentStatus: TournamentStatus; TournamentEventID: number;
        EventName: string; EventKind: TournamentEventKind; Format: TournamentFormat; Stage: TournamentStage; GroupNo: number; Round: number; Slot: number;
        Rounds: number; Entry1ID: number | null; Entry2ID: number | null; Name1: string; Name2: string; Seed1: number | null; Seed2: number | null;
        Label1: string; Label2: string; Status: TournamentMatchStatus; WinnerEntryID: number | null; PlaceID: number | null; Court: string;
        StartLocal: string | null; NotBefore: number;
    };
    result: {
        ResultID: number; Status: MatchResultStatus; Kind: MatchResultKind; Sets: number[][] | null; ScoreText: string; WinnerSide: number;
        RetiredSide: number | null; EnteredSide: number; EnteredByName: string; ConfirmBy: string | null; ConfirmedHow: 'player' | 'timeout' | 'board' | null;
        DisputedByName: string; DisputeReason: string;
    } | null;
}

export interface ClubTournamentsAnswer {
    my: { CanEdit: number; Referee: number };
    tournaments: Array<{
        TournamentID: number; Name: string; SectionID: number; Sport: string; StartDate: string; EndDate: string; MatchMinutes: number; Note: string;
        Status: TournamentStatus; Events: number; Entries: number; Disputes: number; Today: number;
    }>;
    sections: Array<{ SectionID: number; Sport: string }>;
    groups: Array<{ GroupID: number; Name: string; SectionID: number | null }>;
    ladders: Array<{ LadderID: number; Name: string; SectionID: number }>;
    courts: Array<{ PlaceID: number; Name: string }>;
}

export interface TournamentSaveInput {
    SectionID: number; Name: string; StartDate: string; EndDate: string; MatchMinutes?: number; Note?: string; Status?: TournamentStatus;
}
export interface TournamentEventInput {
    Name: string; Kind: TournamentEventKind; JoinScope: TournamentJoinScope; GroupIDs?: number[]; BornFrom?: string | null; BornTo?: string | null;
    MaxEntries: number; EntryDeadline: string; FeeCents?: number; Format: TournamentFormat; GroupCount?: number; Advance?: number;
}
/** A member (mine, or anyone for the board), or a guest by name (the board); doubles: the partner the same way. */
export interface TournamentEnterInput { MemberID?: number; PartnerMemberID?: number; GuestName?: string; PartnerGuestName?: string }
export interface TournamentEntryAnswer {
    EntryID: number; TournamentEventID: number; ClubID: number; Status: TournamentEntryStatus; ChargeID: number | null; PartnerChargeID: number | null; Slips: number;
}
export interface TournamentScheduleInput {
    PlaceID?: number; StartLocal: string | null; NotBefore?: number;
    /** 1 = the members' bookings in the way are cancelled (they are told, the fee waived) and the match is put on */
    CancelBookings?: number;
}
export interface TournamentScheduleAnswer {
    MatchID: number; ClubID: number; Scheduled: number; PlaceID: number | null; StartLocal: string | null; BlockID: number | null;
    bookingClashes: BookingClash[]; cancelled: number[];
}
export interface TournamentResultAnswer {
    ResultID: number; MatchID: number; ClubID: number; Status: MatchResultStatus; WinnerSide: number; ScoreText: string; ConfirmBy?: string | null;
}

export const tournamentDrawPdfPath = (eventID: number): string => `/api/v1/tournament-events/${eventID}/draw/pdf`;
export const tournamentOrderPdfPath = (tournamentID: number, day?: string): string =>
    `/api/v1/tournaments/${tournamentID}/order-of-play/pdf${day ? `?Day=${encodeURIComponent(day)}` : ''}`;

export const useTournamentsService = () => {
    const api = useApiClient();

    const mine = (): Promise<ApiResponse<TournamentsMineAnswer>> => api.get<TournamentsMineAnswer>('/api/v1/tournaments/mine');
    const get = (tournamentID: number): Promise<ApiResponse<TournamentDetail>> => api.get<TournamentDetail>(`/api/v1/tournaments/${tournamentID}`);
    const event = (eventID: number): Promise<ApiResponse<TournamentEventDetail>> => api.get<TournamentEventDetail>(`/api/v1/tournament-events/${eventID}`);
    const enter = (eventID: number, data: TournamentEnterInput): Promise<ApiResponse<TournamentEntryAnswer>> =>
        api.post(`/api/v1/tournament-events/${eventID}/entries`, data);
    /** the doubles partner: 1 Igram u paru, 0 Ne mogu */
    const answer = (entryID: number, accept: boolean): Promise<ApiResponse<TournamentEntryAnswer>> =>
        api.post(`/api/v1/tournament-entries/${entryID}/answer`, { Accept: accept ? 1 : 0 });
    /** the player's adult while the entries are open (the fee back); the board with a reason until the draw */
    const withdraw = (entryID: number, reason = '', waive = 0): Promise<ApiResponse<{ EntryID: number; TournamentEventID: number; ClubID: number; Status: TournamentEntryStatus; FeeBack: number }>> =>
        api.post(`/api/v1/tournament-entries/${entryID}/withdraw`, { ...(reason ? { Reason: reason } : {}), ...(waive ? { Waive: 1 } : {}) });

    const match = (matchID: number): Promise<ApiResponse<TournamentMatchDetail>> => api.get<TournamentMatchDetail>(`/api/v1/tournament-matches/${matchID}`);
    /** the sets from the FIRST side's view (Name1) */
    const result = (matchID: number, data: MatchResultInput): Promise<ApiResponse<TournamentResultAnswer>> => api.post(`/api/v1/tournament-matches/${matchID}/result`, data);
    const confirm = (matchID: number): Promise<ApiResponse<TournamentResultAnswer>> => api.post(`/api/v1/tournament-matches/${matchID}/confirm`, {});
    const dispute = (matchID: number, reason: string): Promise<ApiResponse<{ ResultID: number; MatchID: number; ClubID: number; Status: MatchResultStatus }>> =>
        api.post(`/api/v1/tournament-matches/${matchID}/dispute`, { Reason: reason });

    const club = (clubID: number): Promise<ApiResponse<ClubTournamentsAnswer>> => api.get<ClubTournamentsAnswer>(`/api/v1/clubs/${clubID}/tournaments`);
    const save = (clubID: number, data: TournamentSaveInput, tournamentID = 0): Promise<ApiResponse<{ TournamentID: number; ClubID: number; Created: number }>> =>
        (tournamentID ? api.put(`/api/v1/clubs/${clubID}/tournaments/${tournamentID}`, data) : api.post(`/api/v1/clubs/${clubID}/tournaments`, data));
    const eventSave = (tournamentID: number, data: TournamentEventInput, eventID = 0): Promise<ApiResponse<{ TournamentEventID: number; TournamentID: number; ClubID: number; Created: number }>> =>
        (eventID ? api.put(`/api/v1/tournaments/${tournamentID}/events/${eventID}`, data) : api.post(`/api/v1/tournaments/${tournamentID}/events`, data));
    /** Zatvori prijave ('closed') / Otvori prijave ('open') / Otkaži disciplinu ('cancelled') */
    const eventStatus = (eventID: number, status: 'open' | 'closed' | 'cancelled'): Promise<ApiResponse<{ TournamentEventID: number; TournamentID: number; ClubID: number; Status: TournamentEventStatus }>> =>
        api.post(`/api/v1/tournament-events/${eventID}/status`, { Status: status });
    /** by hand (`seeds`: [] clears them), or the first `count` of a ladder (singles) */
    const seeds = (eventID: number, data: { Seeds?: Array<{ EntryID: number; Seed: number }>; LadderID?: number; Count?: number }): Promise<ApiResponse<{ seeds: Array<{ EntryID: number; Seed: number; Name?: string }> }>> =>
        api.put(`/api/v1/tournament-events/${eventID}/seeds`, data);
    const draw = (eventID: number): Promise<ApiResponse<{ DrawID: number; Version: number; TournamentEventID: number; ClubID: number; Matches: number; RandomSeed: number }>> =>
        api.post(`/api/v1/tournament-events/${eventID}/draw`, {});
    const knockout = (eventID: number): Promise<ApiResponse<{ DrawID: number; Version: number; TournamentEventID: number; ClubID: number; Matches: number }>> =>
        api.post(`/api/v1/tournament-events/${eventID}/knockout`, {});
    const schedule = (matchID: number, data: TournamentScheduleInput): Promise<ApiResponse<TournamentScheduleAnswer>> =>
        api.put(`/api/v1/tournament-matches/${matchID}/schedule`, data);

    return { mine, get, event, enter, answer, withdraw, match, result, confirm, dispute, club, save, eventSave, eventStatus, seeds, draw, knockout, schedule };
};
