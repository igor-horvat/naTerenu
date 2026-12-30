import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

/**
 * A TEAM'S MATCHES (Utakmice; api/src/modules/core/teamMatches/; PLAN §4.24; task 79). A match is an event of the calendar of kind
 * 'match' of a team sport's group, keyed like its RSVP and its attendance sheet by (EventID, OccurDate):
 *   * `get(eventID, date)` / `byID(teamMatchID)` -- one match as the caller may see it: `my` (Staff, Picker = the squad, the lineup, the
 *     call and the result; Scorer = the taps; IsScorer = I hold the scorer's place), `match`, the squad `players` (positions and numbers
 *     only once the lineup is shown), the coach's `candidates` (those who answered), the `events` (a goal of a child under the club's age
 *     limit comes `Hidden` with no MemberID to everybody but the staff and the child's own adults);
 *   * the coach's: `save` (home / away, the competition, the periods), `squad`, `call` (the gathering time to the squad's families),
 *     `lineup` (by sport; `LineupShow` when the players see it), `result` (by hand), `report` (the text to share outside: names only with
 *     the consent, else the shirt number);
 *   * the scorer's `taps` (every tap with its ClientID and its instant: the same batch twice changes nothing; the app keeps them with
 *     no signal: utils/teamMatchOutbox.ts);
 *   * "Klub" › Utakmice: `club` (a window of the club's matches, the groups), `stats` (a team's season: the record, every player, the
 *     scorers at or over the age limit); the console's: `importFixtures`, `settings`, `statsCsvPath`.
 * THE API DECIDES who may do what; a screen offers what arrived and shows the API's code. No type here carries a phone, an e-mail, an
 * OIB or an address. Days are Zagreb's ('YYYY-MM-DD'), times its wall clock ('YYYY-MM-DD HH:MM'); `TappedAt` ISO UTC.
 */
export type TeamMatchStatus = 'planned' | 'live' | 'finished';
export type TeamMatchVenue = 'home' | 'away' | 'neutral';
export type TeamMatchLineupShow = 'manual' | 'now' | 'meet' | 'start';
export type TeamMatchTapKind = 'goal' | 'point' | 'yellow' | 'red' | 'suspension' | 'foul' | 'sub' | 'period_start' | 'period_end' | 'end' | 'undo';
export type TeamMatchSide = 'us' | 'them';

export const TEAM_MATCH_VENUES: readonly TeamMatchVenue[] = ['home', 'away', 'neutral'];
export const TEAM_MATCH_LINEUP_SHOW: readonly TeamMatchLineupShow[] = ['manual', 'now', 'meet', 'start'];

export interface TeamMatchMy { Staff: number; Picker: number; Scorer: number; IsScorer: number; Mine: number }
export interface TeamMatchRow {
    TeamMatchID: number; EventID: number; OccurDate: string; ClubID: number; ClubName: string; SportCode: string; Title: string; Opponent: string;
    Venue: TeamMatchVenue; Competition: string; Periods: number; PeriodMinutes: number; Status: TeamMatchStatus; OurScore: number | null;
    TheirScore: number | null; ScoreText: string; ScoreSource: '' | 'live' | 'hand'; SquadSentAt: string | null; LineupShow: TeamMatchLineupShow;
    LineupVisible: number; SquadVisible: number; ScorerName: string; StartedAt: string | null; FinishedAt: string | null; StartLocal: string;
    EndLocal: string; MeetMinutes: number | null; Place: string; Cancelled: number; CancelReason: string | null; RsvpOn: number;
    StatsMinAge: number; DayCome: number; Groups: string | null;
}
/** A player of the squad (`Starter`, `Position`, `ShirtNo`, `Captain` only once the lineup is shown to the caller). */
export interface TeamMatchPlayer {
    MemberID: number; Name: string; Surname: string; Starter: number; Position: string; ShirtNo: number | null; Captain: number; Young: number;
    Mine: number; Told: number;
}
export interface TeamMatchCandidate { MemberID: number; Name: string; Surname: string; GroupName: string; Answer: 'yes' | 'no' | null; InSquad: number }
export interface TeamMatchEventRow {
    TeamMatchEventID: number; ClientID: string; Kind: TeamMatchTapKind; Side: TeamMatchSide; Period: number; Minute: number | null;
    MemberID: number | null; Hidden: number; InMemberID: number | null; Points: number; OwnGoal: number; UndoesClientID: string | null;
    Undone: number; TappedAt: string; ByName: string;
}
export interface TeamMatchDetail {
    my: TeamMatchMy; match: TeamMatchRow; players: TeamMatchPlayer[]; candidates: TeamMatchCandidate[]; events: TeamMatchEventRow[];
}

export interface TeamMatchSaveInput { Date: string; Venue?: TeamMatchVenue; Competition?: string; Periods?: number; PeriodMinutes?: number }
export interface TeamMatchLineupLine { MemberID: number; Starter: number; Position?: string; ShirtNo?: number | null; Captain?: number }
/** One tap as the phone sends it (utils/teamMatchOutbox.ts keeps them until the API took them). */
export interface TeamMatchTapInput {
    ClientID: string; Kind: TeamMatchTapKind; Side?: TeamMatchSide; Period?: number; Minute?: number | null; MemberID?: number | null;
    InMemberID?: number | null; Points?: number; OwnGoal?: number; UndoesClientID?: string | null; TappedAt?: string;
}
export interface TeamMatchTapsBody { Date: string; TakeOver?: number; Taps: TeamMatchTapInput[] }
export interface TeamMatchTapResult { Idx: number; Result: 'new' | 'same' | 'refused'; Code: number }
export interface TeamMatchScoreRow {
    TeamMatchID: number; ClubID: number; EventID: number; Status: TeamMatchStatus; OurScore: number | null; TheirScore: number | null; ScoreText: string;
    ScoreSource?: string; IsScorer?: number;
}
export interface TeamMatchTapsAnswer { results: TeamMatchTapResult[]; match: TeamMatchScoreRow }

export interface ClubTeamMatchRow {
    EventID: number; OccurDate: string; Title: string; Opponent: string; StartLocal: string; Cancelled: number; Place: string; Groups: string;
    TeamMatchID: number; Venue: TeamMatchVenue; Competition: string; Status: TeamMatchStatus; OurScore: number | null; TheirScore: number | null;
    ScoreText: string; ScoreSource: string; Source: 'app' | 'csv'; Called: number; Squad: number; Picker: number;
}
export interface ClubTeamMatchGroup { GroupID: number; Name: string; SeasonID: number; SportCode: string; Mine: number }
export interface ClubTeamMatchesAnswer { my: { Board: number; StatsMinAge: number; ClubName: string }; groups: ClubTeamMatchGroup[]; matches: ClubTeamMatchRow[] }

export interface TeamRecord { played: number; won: number; drawn: number; lost: number; scored: number; conceded: number }
export interface TeamStatRow {
    MemberID: number; Name: string; Surname: string; Young: number; apps: number; starts: number; minutes: number | null; goals: number; points: number;
    yellow: number; red: number; suspensions: number; fouls: number;
}
export interface TeamStatsAnswer {
    group: { GroupID: number; Name: string; SeasonName: string; From: string; To: string; SportCode: string; StatsMinAge: number; ClubName: string };
    record: TeamRecord; players: TeamStatRow[]; scorers: TeamStatRow[]; matches: Array<Record<string, unknown>>;
}
export interface TeamFixturesAnswer {
    errors: Array<{ line: number; field: string }>;
    rows: Array<{ Line: number; Result: 'new' | 'duplicate' | 'refused'; Code: number; EventID: number | null; StartLocal: string; Opponent: string }>;
    made: { New: number; Duplicates: number; Refused: number; Ready: number; Applied: number };
}

/** The season's CSV (GET with the session's token: each front end downloads it its own way). */
export const teamStatsCsvPath = (clubID: number, groupID: number, lang: 'hr' | 'en' = 'hr'): string =>
    `/api/v1/clubs/${clubID}/matches/stats.csv?GroupID=${groupID}&Lang=${lang}`;

export const useTeamMatchesService = () => {
    const api = useApiClient();

    const get = (eventID: number, date: string): Promise<ApiResponse<TeamMatchDetail>> =>
        api.get<TeamMatchDetail>(`/api/v1/events/${eventID}/match?Date=${encodeURIComponent(date)}`);
    const byID = (teamMatchID: number): Promise<ApiResponse<TeamMatchDetail>> => api.get<TeamMatchDetail>(`/api/v1/team-matches/${teamMatchID}`);
    const save = (eventID: number, data: TeamMatchSaveInput): Promise<ApiResponse<{ TeamMatchID: number; ClubID: number }>> =>
        api.put(`/api/v1/events/${eventID}/match`, data);
    const squad = (eventID: number, date: string, memberIDs: number[]): Promise<ApiResponse<{ squad: { TeamMatchID: number; Called: number; Removed: number; Waiting: number } }>> =>
        api.put(`/api/v1/events/${eventID}/match/squad`, { Date: date, MemberIDs: memberIDs });
    const call = (eventID: number, date: string): Promise<ApiResponse<{ Called: number; Removed: number; Told: number; Mailed: number }>> =>
        api.post(`/api/v1/events/${eventID}/match/call`, { Date: date });
    const lineup = (eventID: number, date: string, lines: TeamMatchLineupLine[], show: TeamMatchLineupShow): Promise<ApiResponse<{ TeamMatchID: number; Starters: number; LineupShow: TeamMatchLineupShow }>> =>
        api.put(`/api/v1/events/${eventID}/match/lineup`, { Date: date, Lines: lines, LineupShow: show });
    const taps = (eventID: number, body: TeamMatchTapsBody): Promise<ApiResponse<TeamMatchTapsAnswer>> => api.post(`/api/v1/events/${eventID}/match/events`, body);
    /** By hand (the taps' score no longer counts); `Clear` 1 = back to the taps' score. */
    const result = (eventID: number, data: { Date: string; Our?: number; Their?: number; Text?: string; Clear?: number }): Promise<ApiResponse<{ match: TeamMatchScoreRow }>> =>
        api.put(`/api/v1/events/${eventID}/match/result`, data);
    const report = (eventID: number, date: string, lang: 'hr' | 'en'): Promise<ApiResponse<{ text: string }>> =>
        api.get<{ text: string }>(`/api/v1/events/${eventID}/match/report?Date=${encodeURIComponent(date)}&Lang=${lang}`);

    const club = (clubID: number, from: string, to: string, groupID = 0): Promise<ApiResponse<ClubTeamMatchesAnswer>> =>
        api.get<ClubTeamMatchesAnswer>(`/api/v1/clubs/${clubID}/matches?From=${from}&To=${to}${groupID ? `&GroupID=${groupID}` : ''}`);
    const stats = (clubID: number, groupID: number): Promise<ApiResponse<TeamStatsAnswer>> =>
        api.get<TeamStatsAnswer>(`/api/v1/clubs/${clubID}/matches/stats?GroupID=${groupID}`);
    /** Apply 0 = what would happen; 1 = made (audited). */
    const importFixtures = (clubID: number, groupID: number, csv: string, apply: boolean): Promise<ApiResponse<TeamFixturesAnswer>> =>
        api.post(`/api/v1/clubs/${clubID}/matches/import`, { GroupID: groupID, Csv: csv, Apply: apply ? 1 : 0 });
    const settings = (clubID: number, statsMinAge: number): Promise<ApiResponse<{ ClubID: number; StatsMinAge: number }>> =>
        api.put(`/api/v1/clubs/${clubID}/matches/settings`, { StatsMinAge: statsMinAge });

    return { get, byID, save, squad, call, lineup, taps, result, report, club, stats, importFixtures, settings };
};
