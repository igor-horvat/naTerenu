import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';
import type { AnnouncementAudience, AnnouncementVia } from './clubAnnouncementsService';

/**
 * GLAS KLUBA, FIRST STEP (api/src/modules/core/glas/; PLAN §4.15; task 24): POLLS and THE REGISTER OF DECISIONS.
 *
 * POLLS -- ALWAYS ADVISORY: every screen that shows a poll, its alert or its results says `POLL_NOTICE` ("Anketa: savjetodavno,
 * nije odluka kluba"; the API sends it as `notice` too). One answer per account (a guardian of two children answers once, as
 * themself), final; named or anonymous (an anonymous poll stores no link from an account to its choice: not even the person's
 * own choice comes back -- `MyOptionIDs` ''); results after answering or after closing (a manager sees the counts all along).
 *   * `mine(clubID?)` -- asked of me and asked by me (Poruke › Ankete, Početna), `unread.Open`;
 *   * `get(id)` -- one: the options (Votes null until the results are visible), `my` (CanAnswer + AnswerCode, ResultsVisible,
 *     MyOptionIDs, Via), counts, and for a MANAGER of a NAMED poll `people` (who chose what: names only); opening it reads its alert;
 *   * `answer(id, optionIDs)`; `close(id)`; `pollExportPath(id)` (the Excel; each front end downloads it);
 *   * the club's side: `clubList`, `options` (what I may pick), `preview` (who it would reach: one per account, never a helper),
 *     `create`.
 * DECISIONS -- the register (knjiga odluka): entered by the president or the secretary, numbered per year ("7/2027") from a locked
 * counter, NEVER EDITED (a correction or a repeal is a new decision naming the old one: `ReplacesDecisionID` + `ReplaceKind`).
 *   * `mine()` -- every club where I may read decisions (☰ › Odluke), `clubList(club, year?, q?)`, `get(id)` (both links:
 *     `replaces`, `replacedBy`; the advising `poll`); the ENTRY is each front end's multipart upload (`decisionsCreatePath` +
 *     `decisionFormFields`), a later scan `decisionFilesPath`; files `decisionFilePath`; the register `decisionsExportPath`.
 * THE API DECIDES EVERYTHING; a screen shows what arrived and the API's sentence on a refusal.
 */
export const POLL_NOTICE = {
    hr: 'Anketa: savjetodavno, nije odluka kluba',
    en: 'Poll: advisory, not a decision of the club',
} as const;
/** The limits the API checks again (pollRules.ts, decisionRules.ts). */
export const POLL_LIMITS = { questionMin: 3, questionMax: 300, optionsMin: 2, optionsMax: 10, optionMax: 120, closesMaxDays: 90 } as const;
export const DECISION_LIMITS = { titleMin: 3, titleMax: 200, textMax: 20000, sessionMax: 120, files: 10, fileMB: 20 } as const;
export const DECISION_BODIES = ['assembly', 'board', 'president'] as const;
export type DecisionBody = (typeof DECISION_BODIES)[number];
export const DECISION_VISIBILITIES = ['board', 'members'] as const;
export type DecisionVisibility = (typeof DECISION_VISIBILITIES)[number];
export type ReplaceKind = '' | 'correction' | 'repeal';
export type ResultsWhen = 'answered' | 'closed';

export interface PollRow {
    PollID: number; ClubID: number; ClubName: string; Question: string; Multiple: number; Anonymous: number; ResultsWhen: ResultsWhen;
    ClosesAt: string; ClosedAt: string | null; IsClosed: number; CreatedAt: string; AuthorName: string; AuthorRole: string;
    IsRecipient: number; IsMine: number; AnsweredAt: string | null; Kinds: string; Via: AnnouncementVia[];
    Recipients: number | null; Answered: number | null;
}
export interface PollOptionRow { OptionID: number; Sort: number; Label: string; Votes: number | null }
export interface PollPerson { RecipientID: number; Name: string; Kinds: string; Via: AnnouncementVia[]; AnsweredAt: string | null; OptionIDs: string }
export interface PollDetail {
    notice: { hr: string; en: string };
    poll: {
        PollID: number; ClubID: number; ClubName: string; Question: string; Scope: string; ToParents: number; ToPlayers: number; ToCoaches: number;
        ToBoard: number; Multiple: number; Anonymous: number; ResultsWhen: ResultsWhen; ClosesAt: string; ClosedAt: string | null; ClosedByName: string;
        IsClosed: number; CreatedAt: string; AuthorName: string; AuthorRole: string; RecipientCount: number; Decisions: number;
    } | null;
    targets: Array<{ Kind: 'section' | 'group'; RefID: number; Name: string | null }>;
    options: PollOptionRow[];
    my: {
        IsRecipient: number; IsManager: number; AnsweredAt: string | null; CanAnswer: number; AnswerCode: number; ResultsVisible: number;
        /** '3,5' for a named poll; '' for an anonymous one (not stored, not even for the person). */
        MyOptionIDs: string; Kinds: string; Via: AnnouncementVia[];
    };
    counts: { Recipients: number; Answered: number };
    /** A manager of a NAMED poll only; null otherwise (never for an anonymous poll). */
    people: PollPerson[] | null;
}
export interface ClubPollRow {
    PollID: number; Question: string; Scope: string; Targets: string; ToParents: number; ToPlayers: number; ToCoaches: number; ToBoard: number;
    Multiple: number; Anonymous: number; ResultsWhen: ResultsWhen; ClosesAt: string; ClosedAt: string | null; IsClosed: number; CreatedAt: string;
    AuthorName: string; AuthorRole: string; IsMine: number; Recipients: number; Answered: number;
}
export interface PollOptionsAccess {
    access: { Role: string; Scopes: string; MayBoard: number; ClubStatus: string; CanSend: number };
    sections: Array<{ SectionID: number; Sport: string }>;
    groups: Array<{ GroupID: number; Name: string; SectionID: number; Members: number }>;
}
export interface PollPreview {
    People: number; Parents: number; Players: number; Coaches: number; Board: number; HelpersLeftOut: number; Push: number;
    /** 0 = it can be asked now; else the API's code (117009 setup, 117004 paused, 117003 closed). */
    SendCode: number;
}
export interface PollCreateInput {
    Question: string; Options: string[]; Multiple: number; Anonymous: number; ResultsWhen: ResultsWhen;
    /** An ISO instant with its zone. */
    ClosesAt: string;
}

export interface DecisionRow {
    DecisionID: number; ClubID?: number; ClubName?: string; Year: number; Number: number; Label: string; Body: DecisionBody; SessionDate: string;
    Session: string; Title: string; Text: string; Visibility: DecisionVisibility; PollID?: number | null; PollQuestion?: string;
    ReplacesDecisionID?: number | null; ReplaceKind: ReplaceKind; ReplacesLabel: string; ReplacedByID?: number | null; ReplacedByLabel: string;
    ReplacedByKind: ReplaceKind; ReplacedByVisible?: number; Files: number; EnteredByName?: string; EnteredByRole?: string; EnteredAt?: string;
}
export interface DecisionsList {
    access: { Board: number; CanEnter: number; ClubName: string; ClubStatus: string };
    years: Array<{ Year: number; Count: number }>;
    decisions: DecisionRow[];
}
export interface DecisionDetail {
    decision: {
        DecisionID: number; ClubID: number; ClubName: string; Year: number; Number: number; Label: string; Body: DecisionBody; SessionDate: string;
        Session: string; Title: string; Text: string; Visibility: DecisionVisibility; ReplaceKind: ReplaceKind; EnteredByName: string;
        EnteredByRole: string; EnteredAt: string;
    } | null;
    files: Array<{ FileID: number; FileName: string; MimeType: string; SizeBytes: number; AddedByName: string; AddedAt: string }>;
    replaces: { DecisionID: number; Label: string; Title: string; Visible: number } | null;
    replacedBy: { DecisionID: number; Label: string; ReplaceKind: ReplaceKind; Title: string; Visible: number } | null;
    poll: { PollID: number; Question: string; IsClosed: number; Recipients: number; Answered: number; CanOpen: number } | null;
    my: { Board: number; CanEnter: number };
}
export interface DecisionInput {
    Body: DecisionBody; SessionDate: string; Session: string; Title: string; Text: string; Visibility: DecisionVisibility;
    PollID?: number; ReplacesDecisionID?: number; ReplaceKind?: ReplaceKind;
}
export interface DecisionEntered {
    decision: { DecisionID: number; ClubID: number; Year: number; Number: number; Label: string; Visibility: DecisionVisibility; ReplacesDecisionID: number | null; ReplacesLabel: string; ReplaceKind: ReplaceKind; Files: number };
}

/** POST, multipart: files (0..10) + decisionFormFields(...). */
export const decisionsCreatePath = (clubID: number): string => `/api/v1/clubs/${clubID}/decisions`;
/** POST, multipart: files (1..10) -- a scan added to a decision in the register (append-only). */
export const decisionFilesPath = (decisionID: number): string => `/api/v1/decisions/${decisionID}/files`;
export const decisionFilePath = (decisionID: number, fileID: number): string => `/api/v1/decisions/${decisionID}/files/${fileID}`;
export const decisionsExportPath = (clubID: number, format: 'pdf' | 'xlsx', year = 0, lang: 'hr' | 'en' = 'hr'): string =>
    `/api/v1/clubs/${clubID}/decisions/export?Format=${format}&Year=${year}&Lang=${lang}`;
export const pollExportPath = (pollID: number, lang: 'hr' | 'en' = 'hr'): string => `/api/v1/polls/${pollID}/export?Lang=${lang}`;
/** The multipart form's text fields of a new decision (each front end adds its files). */
export const decisionFormFields = (d: DecisionInput): Record<string, string> => ({
    Body: d.Body, SessionDate: d.SessionDate, Session: d.Session, Title: d.Title, Text: d.Text, Visibility: d.Visibility,
    PollID: String(d.PollID ?? 0), ReplacesDecisionID: String(d.ReplacesDecisionID ?? 0), ReplaceKind: d.ReplaceKind ?? '',
});
/** Open, not answered, asked of me. */
export const isOpenForMe = (p: Pick<PollRow, 'IsRecipient' | 'IsClosed' | 'AnsweredAt'>): boolean => p.IsRecipient === 1 && p.IsClosed === 0 && !p.AnsweredAt;
/** The option ids of my named answer ('3,5' -> [3, 5]). */
export const optionIDsOf = (s: string | null | undefined): number[] => String(s ?? '').split(',').filter(Boolean).map(Number);
/** Percent of the answers, half up; null when nobody answered (the API's optionPercent). */
export const optionPercent = (votes: number, answered: number): number | null =>
    (answered > 0 ? Math.floor((200 * votes + answered) / (2 * answered)) : null);
/** A poll's closing time a few days ahead at a round hour, as an ISO instant (a form's default). */
export const defaultClosesAt = (days = 7, now: Date = new Date()): string => {
    const d = new Date(now.getTime() + days * 86_400_000);
    d.setMinutes(0, 0, 0);
    return d.toISOString();
};
const audienceBody = (a: AnnouncementAudience) => ({
    Scope: a.Scope, ...(a.Scope === 'sections' ? { SectionIDs: a.SectionIDs ?? [] } : {}), ...(a.Scope === 'groups' ? { GroupIDs: a.GroupIDs ?? [] } : {}),
    ToParents: a.ToParents ?? 0, ToPlayers: a.ToPlayers ?? 0, ToCoaches: a.ToCoaches ?? 0, ToBoard: a.ToBoard ?? 0,
});

export const useGlasService = () => {
    const api = useApiClient();
    // ---- polls
    const mine = (clubID = 0): Promise<ApiResponse<{ notice: { hr: string; en: string }; polls: PollRow[]; unread: { Open: number } }>> =>
        api.get(`/api/v1/polls/mine${clubID ? `?ClubID=${clubID}` : ''}`);
    const get = (pollID: number): Promise<ApiResponse<PollDetail>> => api.get(`/api/v1/polls/${pollID}`);
    const answer = (pollID: number, optionIDs: number[]): Promise<ApiResponse<{ answer: { PollID: number; ClubID: number; Answered: number } }>> =>
        api.put(`/api/v1/polls/${pollID}/answer`, { OptionIDs: optionIDs });
    const close = (pollID: number): Promise<ApiResponse<{ poll: { PollID: number; ClubID: number; Already: number; ClosedAt: string } }>> =>
        api.post(`/api/v1/polls/${pollID}/close`, {});
    const clubList = (clubID: number): Promise<ApiResponse<{ notice: { hr: string; en: string }; access: { Role: string; CanAsk: number; ClubStatus: string; Board: number }; polls: ClubPollRow[] }>> =>
        api.get(`/api/v1/clubs/${clubID}/polls`);
    const options = (clubID: number): Promise<ApiResponse<PollOptionsAccess>> => api.get(`/api/v1/clubs/${clubID}/polls/options`);
    const preview = (clubID: number, a: AnnouncementAudience): Promise<ApiResponse<{ preview: PollPreview }>> =>
        api.post(`/api/v1/clubs/${clubID}/polls/preview`, audienceBody(a));
    const create = (clubID: number, p: PollCreateInput, a: AnnouncementAudience): Promise<ApiResponse<{ poll: { PollID: number; RecipientCount: number }; counts: { People: number; Push: number } }>> =>
        api.post(`/api/v1/clubs/${clubID}/polls`, { ...p, ...audienceBody(a) });
    // ---- decisions
    const decisionsMine = (): Promise<ApiResponse<{ clubs: Array<{ ClubID: number; ClubName: string; Board: number; CanEnter: number }>; decisions: DecisionRow[] }>> =>
        api.get('/api/v1/decisions/mine');
    const decisions = (clubID: number, year = 0, q = ''): Promise<ApiResponse<DecisionsList>> =>
        api.get(`/api/v1/clubs/${clubID}/decisions?Year=${year}${q.trim() ? `&Q=${encodeURIComponent(q.trim())}` : ''}`);
    const decision = (decisionID: number): Promise<ApiResponse<DecisionDetail>> => api.get(`/api/v1/decisions/${decisionID}`);
    /** A decision with no files, as JSON (the files go in each front end's multipart upload to decisionsCreatePath). */
    const decisionEnter = (clubID: number, d: DecisionInput): Promise<ApiResponse<DecisionEntered>> =>
        api.post(`/api/v1/clubs/${clubID}/decisions`, { ...d, PollID: d.PollID ?? 0, ReplacesDecisionID: d.ReplacesDecisionID ?? 0, ReplaceKind: d.ReplaceKind ?? '' });
    return { mine, get, answer, close, clubList, options, preview, create, decisionsMine, decisions, decision, decisionEnter };
};
