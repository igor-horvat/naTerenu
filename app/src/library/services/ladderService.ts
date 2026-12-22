import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

/**
 * THE LADDER AND CHALLENGES (Rang-lista; api/src/modules/core/ladder/; PLAN §4.20; task 73):
 *   * the members' side: `mine()` -- the ladders of my clubs (the feature `ladder` on), my people's places, whom I may put on one, our
 *     live challenges; `get(id)` -- a ladder's page (names, places, results; my place, whom I may challenge, the safe days);
 *     `join(id, memberID)` -- at the bottom (my own record, or my child's as a FULL guardian: never a helper); `leave(playerID)`;
 *     `player(playerID)` -- a player's results and moves.
 *   * a challenge: `challenge(mine, theirs)`, `challengeGet(id)` (what I may do: `my.Can*`), `answer` (Prihvaćam with 1-3 times, or
 *     Odbijam), `pick`, `withdraw`, `booking` (the court booked from it: task 70's booking with both players), `result`, `confirm`,
 *     `dispute`; the board's `decide`.
 *   * the board's (the console, "Klub" › Rang-liste): `club(clubID)`, `save(clubID, …)`, `moves(id)`, `move(playerID, to, reason)`.
 * A CHALLENGE HAS NO CHAT: its times and answers are its fields (PLAN §4.9 rule 1). THE API DECIDES who may do what and when; a screen
 * offers what arrived and shows the API's code. No type here carries a phone, an e-mail or an OIB: names, places and results only.
 * Days are Zagreb's ('YYYY-MM-DD'), times its wall clock ('YYYY-MM-DD HH:MM'); `…At` are ISO UTC.
 */
export type LadderStatus = 'open' | 'closed';
export type LadderJoinScope = 'all' | 'groups';
export type LadderUnanswered = 'loss' | 'nothing';
export type ChallengeStatus = 'open' | 'accepted' | 'declined' | 'expired' | 'played' | 'lapsed' | 'withdrawn' | 'void';
export type MatchResultStatus = 'pending' | 'confirmed' | 'disputed' | 'replaced' | 'void';
export type MatchResultKind = 'sets' | 'walkover' | 'retired';
export type LadderMoveReason = 'join' | 'challenge' | 'no_answer' | 'declined' | 'hand' | 'inactive' | 'leave' | 'erase';
export type DisputeDecision = 'upheld' | 'replaced' | 'void';

export interface LadderRulesRow {
    RangeUp: number; AnswerDays: number; PlayDays: number; Unanswered: LadderUnanswered; SafeDays: number; DropPlaces: number; DropDays: number;
}
export interface LadderListRow extends Partial<LadderRulesRow> {
    LadderID: number; ClubID: number; ClubName: string; Name: string; Sport: string; Status: LadderStatus; RangeUp: number; Players: number;
}
export interface LadderMyPlayer { LadderPlayerID: number; LadderID?: number; MemberID: number; Name: string; Position: number | null; Level: 'own' | 'full'; Busy?: number }
export interface LadderLiveChallenge {
    ChallengeID: number; LadderID?: number; Status: ChallengeStatus; ChallengerID: number; ChallengedID: number; ChallengerName: string; ChallengedName: string;
    ChallengerPos: number | null; ChallengedPos: number | null; AnswerBy: string; PlayBy: string | null; Times: number; PickedTime: number | null;
    ResultStatus: MatchResultStatus | null; EnteredSide: number | null;
    /** bit 1 the challenger's side is mine, bit 2 the challenged's */
    MySides: number;
}
export interface LaddersMineAnswer {
    ladders: LadderListRow[];
    mine: LadderMyPlayer[];
    members: Array<{ ClubID: number; MemberID: number; Name: string; Level: 'own' | 'full' }>;
    challenges: LadderLiveChallenge[];
}

export interface LadderPlayerRow {
    LadderPlayerID: number; Position: number; Name: string; Mine: number; Busy: number; Played: number; Won: number; LastPlayed: string | null;
}
export interface LadderResultRow {
    ChallengeID: number; Status: ChallengeStatus; ChallengerName: string; ChallengedName: string; Outcome: '' | 'challenger' | 'challenged'; Moved: number;
    ScoreText: string; Kind: MatchResultKind | null; ClosedDay: string | null;
}
export interface LadderDetail {
    ladder: LadderRulesRow & {
        LadderID: number; ClubID: number; ClubName: string; ClubStatus: string; Name: string; SectionID: number; Sport: string; Status: LadderStatus;
        JoinScope: LadderJoinScope; Players: number; CanEdit: number; Staff: number; Today: string;
    };
    groups: Array<{ GroupID: number; Name: string }>;
    players: LadderPlayerRow[];
    mine: LadderMyPlayer[];
    /** a challenger of mine is safe-blocked from this challenged until the day (they defended) */
    safe: Array<{ ChallengerID: number; ChallengedID: number; SafeUntil: string }>;
    /** whom I may put on it: my own record, my children (full) */
    joinable: Array<{ MemberID: number; Name: string; Level: 'own' | 'full' }>;
    challenges: LadderLiveChallenge[];
    results: LadderResultRow[];
}

export interface ChallengeDetail {
    challenge: {
        ChallengeID: number; LadderID: number; LadderName: string; ClubID: number; ClubName: string; SectionID: number; Sport: string; Status: ChallengeStatus;
        Live: number; Outcome: '' | 'challenger' | 'challenged'; Moved: number; Unanswered: LadderUnanswered; PlayDays: number;
        ChallengerID: number; ChallengedID: number; ChallengerName: string; ChallengedName: string; ChallengerPos: number; ChallengedPos: number;
        ChallengerNow: number | null; ChallengedNow: number | null; ChallengerMemberID: number | null; ChallengedMemberID: number | null;
        AnswerBy: string; PlayBy: string | null; Time1: string | null; Time2: string | null; Time3: string | null; PickedTime: number | null; BookingID: number | null;
        CreatedByName: string; CreatedAt: string; AnsweredByName: string; AnsweredAt: string | null; ClosedAt: string | null; Today: string;
    };
    my: {
        Sides: number; Board: number; Staff: number; CanAnswer: number; CanPick: number; CanWithdraw: number; CanBook: number; CanEnter: number;
        CanConfirm: number; CanDispute: number; CanDecide: number;
    };
    result: {
        ResultID: number; Kind: MatchResultKind; Sets: number[][] | null; ScoreText: string; WinnerSide: number; RetiredSide: number | null; Status: MatchResultStatus;
        EnteredSide: number; EnteredByName: string; EnteredAt: string; ConfirmBy: string | null; ConfirmedHow: 'player' | 'timeout' | 'board' | null; ConfirmedAt: string | null;
        DisputedByName: string; DisputeReason: string; Decision: DisputeDecision | null; DecisionNote: string; DecidedByName: string;
    } | null;
    booking: { BookingID: number; PlaceID: number; CourtName: string; StartLocal: string; EndLocal: string; Status: string } | null;
}

export interface LadderPlayerDetail {
    player: {
        LadderPlayerID: number; LadderID: number; LadderName: string; Name: string; Position: number | null; Status: 'active' | 'left'; JoinedDay: string;
        LastPlayed: string | null; Mine: number; Played: number; Won: number;
    };
    results: Array<{
        ChallengeID: number; Side: 1 | 2; OpponentName: string; Won: number; Kind: MatchResultKind | null; Sets: number[][] | null; ScoreText: string;
        Status: ChallengeStatus; Moved: number; ClosedDay: string | null;
    }>;
    moves: LadderMoveRow[];
}
export interface LadderMoveRow {
    MoveID: number; LadderPlayerID?: number; Name?: string; FromPos: number | null; ToPos: number | null; Reason: LadderMoveReason; Main: number;
    ChallengeID: number | null; ByName: string; Note: string; At: string;
}

export interface ClubLaddersAnswer {
    my: { CanEdit: number; Staff: number };
    ladders: Array<LadderRulesRow & {
        LadderID: number; Name: string; SectionID: number; Sport: string; Status: LadderStatus; JoinScope: LadderJoinScope; Players: number; Live: number;
        Disputes: number; GroupIDs: string;
    }>;
    disputes: Array<{
        ChallengeID: number; LadderID: number; LadderName: string; ChallengerName: string; ChallengedName: string; ScoreText: string; EnteredByName: string;
        DisputedByName: string; DisputeReason: string; DisputedAt: string;
    }>;
    sections: Array<{ SectionID: number; Sport: string }>;
    groups: Array<{ GroupID: number; Name: string; SectionID: number | null }>;
}

export interface LadderSaveInput extends LadderRulesRow {
    LadderID?: number; SectionID: number; Name: string; JoinScope: LadderJoinScope; GroupIDs?: number[]; Status?: LadderStatus;
}
export interface MatchResultInput {
    Kind: MatchResultKind;
    /** [[6,4],[6,3]] from the CHALLENGER'S side */
    Sets?: number[][];
    /** a walkover's winner: 1 the challenger, 2 the challenged */
    WinnerSide?: number;
    /** 'retired': who gave up */
    RetiredSide?: number;
}
export interface ResultAnswer { ResultID: number; ChallengeID: number; ClubID: number; Status: MatchResultStatus; WinnerSide: number; ScoreText: string; ConfirmBy?: string | null; Moved: number }

export const useLadderService = () => {
    const api = useApiClient();

    const mine = (): Promise<ApiResponse<LaddersMineAnswer>> => api.get<LaddersMineAnswer>('/api/v1/ladders/mine');
    const get = (ladderID: number): Promise<ApiResponse<LadderDetail>> => api.get<LadderDetail>(`/api/v1/ladders/${ladderID}`);
    const join = (ladderID: number, memberID: number): Promise<ApiResponse<{ LadderPlayerID: number; LadderID: number; ClubID: number; Position: number }>> =>
        api.post(`/api/v1/ladders/${ladderID}/join`, { MemberID: memberID });
    const leave = (playerID: number, reason = ''): Promise<ApiResponse<{ LadderPlayerID: number; Status: string }>> =>
        api.post(`/api/v1/ladder-players/${playerID}/leave`, reason ? { Reason: reason } : {});
    const player = (playerID: number): Promise<ApiResponse<LadderPlayerDetail>> => api.get<LadderPlayerDetail>(`/api/v1/ladder-players/${playerID}`);

    const challenge = (challengerID: number, challengedID: number): Promise<ApiResponse<{ ChallengeID: number; LadderID: number; ClubID: number; AnswerBy: string }>> =>
        api.post('/api/v1/ladder/challenges', { ChallengerID: challengerID, ChallengedID: challengedID });
    const challengeGet = (challengeID: number): Promise<ApiResponse<ChallengeDetail>> => api.get<ChallengeDetail>(`/api/v1/ladder/challenges/${challengeID}`);
    /** Prihvaćam with 1-3 times ('YYYY-MM-DD HH:MM', Zagreb), or Odbijam (it counts as the ladder's rule for no answer). */
    const answer = (challengeID: number, accept: boolean, times: string[] = []): Promise<ApiResponse<{ ChallengeID: number; Status: ChallengeStatus; PlayBy: string | null; Moved: number }>> =>
        api.post(`/api/v1/ladder/challenges/${challengeID}/answer`, accept ? { Accept: 1, Times: times } : { Accept: 0 });
    const pick = (challengeID: number, n: number): Promise<ApiResponse<{ ChallengeID: number; PickedTime: number; PickedLocal: string }>> =>
        api.post(`/api/v1/ladder/challenges/${challengeID}/pick`, { Pick: n });
    const withdraw = (challengeID: number): Promise<ApiResponse<{ ChallengeID: number; Status: ChallengeStatus }>> => api.post(`/api/v1/ladder/challenges/${challengeID}/withdraw`, {});
    const booking = (challengeID: number, bookingID: number): Promise<ApiResponse<{ ChallengeID: number; BookingID: number; StartLocal: string }>> =>
        api.post(`/api/v1/ladder/challenges/${challengeID}/booking`, { BookingID: bookingID });
    const result = (challengeID: number, data: MatchResultInput): Promise<ApiResponse<ResultAnswer>> => api.post(`/api/v1/ladder/challenges/${challengeID}/result`, data);
    const confirm = (challengeID: number): Promise<ApiResponse<ResultAnswer>> => api.post(`/api/v1/ladder/challenges/${challengeID}/confirm`, {});
    const dispute = (challengeID: number, reason: string): Promise<ApiResponse<{ ResultID: number; Status: MatchResultStatus }>> =>
        api.post(`/api/v1/ladder/challenges/${challengeID}/dispute`, { Reason: reason });
    const decide = (challengeID: number, decision: DisputeDecision, note: string, replaced?: MatchResultInput): Promise<ApiResponse<ResultAnswer & { Decision: DisputeDecision }>> =>
        api.post(`/api/v1/ladder/challenges/${challengeID}/decide`, { Kind: 'sets', ...(replaced ?? {}), Decision: decision, Note: note });

    const club = (clubID: number): Promise<ApiResponse<ClubLaddersAnswer>> => api.get<ClubLaddersAnswer>(`/api/v1/clubs/${clubID}/ladders`);
    const save = (clubID: number, data: LadderSaveInput): Promise<ApiResponse<{ LadderID: number; ClubID: number; Created: number }>> =>
        api.post(`/api/v1/clubs/${clubID}/ladders`, data);
    const moves = (ladderID: number): Promise<ApiResponse<{ moves: LadderMoveRow[] }>> => api.get(`/api/v1/ladders/${ladderID}/moves`);
    const move = (playerID: number, toPos: number, reason: string): Promise<ApiResponse<{ LadderID: number; LadderPlayerID: number; FromPos: number; ToPos: number }>> =>
        api.post(`/api/v1/ladder-players/${playerID}/move`, { ToPos: toPos, Reason: reason });

    return { mine, get, join, leave, player, challenge, challengeGet, answer, pick, withdraw, booking, result, confirm, dispute, decide, club, save, moves, move };
};
