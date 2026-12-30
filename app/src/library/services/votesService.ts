import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

/**
 * VOTES 1: THE CLUB'S RULES FROM ITS STATUTE, THE KINDS OF DECISION AND THE VOTER ROLL (api/src/modules/core/votes/; PLAN §4.25;
 * task 80). The existing simple polls (glasService) stay as they are: this is the statute's side of a vote.
 *   * the member's and the parent's (the app's Moje › Glasanja): `mine` (every called vote of me and my children, one row per
 *     (vote, member): "Imaš pravo glasa" or the reason; the minors 14-17 a parent may give the written consent for), `mineGet`
 *     (one vote: the rules with their articles, my rows, the log of my rows, my objections), `objectionAdd` / `objectionWithdraw`
 *     (before the vote opens), `consent` (a parent's written consent to a minor's vote: a new MemberConsents row, never an edit);
 *   * the board's (the console's Glas kluba › Statut / Glasanja): `statute` (the confirmed rules, the draft, the versions, the
 *     board's members, the app's DEFAULTS -- proposals with their source, not law), `statuteSave` (the president types), `statuteConfirm`
 *     / `statuteReturn` (ANOTHER board member), `bodies` (the board / the supervisory board), `list`, `preview` (the roll as it would
 *     freeze; nothing written), `create` (THE CALL: the number, the rules copied, the roll frozen, the alerts), `get`, `correct`
 *     (a roll row, with a reason, in the log), `decide` (an objection), `cancel`, `voteRollPdfPath`.
 * VOTES 2 (task 81; PLAN §4.26): THE BALLOT. The call carries its proposals (yes / no, one of several, an election of N) and its
 * end; the member's `cast` answers every proposal once and gets a receipt (it proves the vote was counted, never what was chosen); a
 * vote's answer (`get`, `mineGet`) carries `ballot` (the phase, the end, the content's fingerprint, the small-group warning; the casts
 * and the last hash ONLY ONCE COUNTED), the proposals with their options, the files, and ONLY ONCE COUNTED the `result` (turnout,
 * quorum, majority by the frozen rules, both ways of counting, the lines in words) and every `receipts`; a member also gets their own
 * `casts` and, in a public vote, their own `myBallots`; the board the `voters` and, in a public vote, who chose what (`named`). The
 * board's `chain` (the check of the hash chain), `remind` (to those who have not voted), `decision` (into the register).
 * EVERY ANSWER ABOUT A VOTE CARRIES `Notice` -- the sentence its screen starts with: a vote of a body whose electronic voting the
 * statute does not provide for is ONLY A CONSULTATION and never called a decision. THE API DECIDES who may do what; a screen offers
 * what arrived and shows the API's code. No type here carries a phone, an e-mail, an OIB or an address. Days are 'YYYY-MM-DD',
 * instants ISO UTC.
 */
export type VoteBody = 'assembly' | 'board' | 'supervisory';
export type VoteTypeCode = 'annual_report' | 'financial_report' | 'election' | 'statute_change' | 'fee' | 'other';
export type VoteMajority = 'votes_cast' | 'present_half' | 'all_half' | 'present_two_thirds' | 'all_two_thirds';
export type VoteQuorum = 'none' | 'third' | 'half' | 'two_thirds';
export type VoteCategory = 'active' | 'supporting' | 'honorary' | 'executive';
export type VoteFeeRule = 'none' | 'membership' | 'any';
export type VoteStatus = 'called' | 'cancelled' | 'postponed';
export type VoteRollReason = '' | 'category' | 'no_birth_date' | 'minor_under14' | 'minor_not_allowed' | 'minor_no_consent' | 'fee_unpaid' | 'corrected';
export type VoteCasts = 'self' | 'guardian';
export type ObjectionStatus = 'open' | 'accepted' | 'refused' | 'withdrawn';
/** task 81 */
export type VoteProposalKind = 'yes_no' | 'choice' | 'election';
export type VoteAnswer = 'for' | 'against' | 'abstain' | 'option';
/** task 82: a vote, a session of a body (in the room, online too where the statute allows), a round of a session's item */
export type VoteMode = 'vote' | 'session' | 'round';
/** task 82: the statute's rule for a tie, and the lower quorum after its wait */
export type TieRule = 'not_adopted' | 'repeat' | 'chair';
export type WaitQuorum = 'none' | 'third' | 'half';
export const TIE_RULES: readonly TieRule[] = ['not_adopted', 'repeat', 'chair'];
export const WAIT_QUORUMS: readonly WaitQuorum[] = ['none', 'third', 'half'];
/** roll = a vote of task 80 (no end, no proposals: no ballots) */
export type VotePhase = 'roll' | 'called' | 'open' | 'finished' | 'cancelled';

export const VOTE_BODIES: readonly VoteBody[] = ['assembly', 'board', 'supervisory'];
export const VOTE_TYPES: readonly VoteTypeCode[] = ['annual_report', 'financial_report', 'election', 'statute_change', 'fee', 'other'];
export const VOTE_MAJORITIES: readonly VoteMajority[] = ['votes_cast', 'present_half', 'all_half', 'present_two_thirds', 'all_two_thirds'];
export const VOTE_QUORUMS: readonly VoteQuorum[] = ['none', 'third', 'half', 'two_thirds'];
export const VOTE_CATEGORIES: readonly VoteCategory[] = ['active', 'supporting', 'honorary', 'executive'];
export const VOTE_FEE_RULES: readonly VoteFeeRule[] = ['none', 'membership', 'any'];
/** voteRules.ts's limits (the DTOs refuse the rest). */
export const VOTE_LIMITS = { titleMin: 3, titleMax: 200, articleMax: 30, referenceMax: 120, noteMin: 3, noteMax: 300, objectionMin: 5, objectionMax: 500, bodyMembersMax: 30, proxyLimitMax: 20, startMaxDays: 180,
    // task 81
    noticeDaysMax: 90, endMinHours: 1, endMaxDays: 30, proposalsMax: 10, proposalTitleMin: 3, proposalTitleMax: 200, proposalTextMax: 5000,
    optionsMax: 30, optionLabelMax: 120, minSecret: 5, filesMax: 10, remindGapHours: 6,
    // task 82 (voteSession.ts, assemblies.dto.ts)
    waitMinutesMax: 240, agendaMax: 30, roundMinutesMin: 1, roundMinutesMax: 30, roundMinutesDefault: 3, maxRounds: 3, minutesMin: 10, minutesMax: 60000,
    placeMin: 2, placeMax: 200, paperMax: 9999, filingDays: 60 } as const;
export const VOTE_PROPOSAL_KINDS: readonly VoteProposalKind[] = ['yes_no', 'choice', 'election'];

// ---------------------------------------------------------------------------------------------------------------------
// The member's side
// ---------------------------------------------------------------------------------------------------------------------

/** One row per (vote, member of mine) on its frozen roll. */
export interface MyVoteRow {
    VoteID: number; ClubID: number; ClubName: string; Year: number; No: number; Title: string; TypeCode: VoteTypeCode; Body: VoteBody;
    Binding: number; Notice: string; Secret: number; Status: VoteStatus; StartsAt: string; RollDate: string; Open: number;
    MemberID: number; Name: string; Surname: string; Level: 'own' | 'full'; Eligible: number; Reason: VoteRollReason; Casts: VoteCasts;
    OpenObjectionID: number | null;
    /** task 81 (absent from an older API) */
    EndsAt?: string | null; Phase?: VotePhase; Voted?: number;
    /** task 82: 'session' = a session in the room (its page shows the session); absent = a vote */
    Mode?: VoteMode; OpenedAt?: string | null; FinishedAt?: string | null;
}
export interface MinorVoteConsentText { Purpose: 'minor_vote'; Version: string; Title: string; Body: string }
/** A minor (14-17) of a club whose statute lets minors vote: the parent's written consent. */
export interface MinorVoteConsentRow {
    MemberID: number; Name: string; Surname: string; ClubID: number; ClubName: string; Age: number; Has: number; MinorsArticle: string;
    text: MinorVoteConsentText;
}
export interface VotesMine { votes: MyVoteRow[]; consents: MinorVoteConsentRow[]; Draft: number }
export interface VoteConsentAnswer extends VotesMine { Written: number }

/** A vote's rules as they were copied when it was called (with their articles). */
export interface VoteRules {
    VoteID: number; ClubID: number; ClubName: string; Year: number; No: number; Title: string; TypeCode: VoteTypeCode; Body: VoteBody;
    Binding: number; Notice: string; EVoteArticle: string; Majority: VoteMajority; Quorum: VoteQuorum; QuorumArticle: string; Secret: number;
    TypeArticle: string; StatuteReference: string; VotersArticle: string; FeeRule: VoteFeeRule; FeeArticle: string; MinorsVote: number;
    MinorsArticle: string; ParentVotes: number; ParentVotesArticle: string; StartsAt: string; RollDate: string; Status: VoteStatus;
    CancelReason: string | null; Open: number;
    /** task 82 (absent from an older API): a session, or a round of one (its session, its item, its number) */
    Mode?: VoteMode; ParentVoteID?: number | null; ItemSeq?: number | null; RoundNo?: number | null; OpenedAt?: string | null; FinishedAt?: string | null;
}
export interface MyVoteRollRow {
    /** task 82: 'proxy' in a session's round (the member whose proxy I hold) */
    MemberID: number; Name: string; Surname: string; Level: 'own' | 'full' | 'proxy'; Category: string; Age: number | null; Eligible: number;
    Reason: VoteRollReason; Casts: VoteCasts; AddedLater: number; CorrectedAt: string | null;
}
export interface VoteRollChangeRow {
    ChangeID: number; MemberID: number; Name?: string; Surname?: string; FromEligible: number | null; FromReason?: string; ToEligible: number;
    ToReason: VoteRollReason; Note: string; ObjectionID?: number | null; ByName?: string; ByRole: string; At: string;
}
export interface VoteObjectionRow {
    ObjectionID: number; MemberID: number; Name?: string; Surname?: string; ByName?: string; Text: string; Status: ObjectionStatus;
    CreatedAt: string; DecidedByName?: string | null; DecidedAt: string | null; Note: string | null; Mine?: number;
}
// ---------------------------------------------------------------------------------------------------------------------
// The ballot (task 81)
// ---------------------------------------------------------------------------------------------------------------------

export interface VoteOptionRow { OptionID: number; ProposalID: number; Seq: number; Label: string }
export interface VoteProposalRow { ProposalID: number; Seq: number; Kind: VoteProposalKind; Title: string; Text: string; Seats: number; Options: VoteOptionRow[] }
export interface VoteFileRow { FileID: number; FileName: string; MimeType: string; SizeBytes: number; Sha256: string; AddedAt: string }
export interface VoteBallotState {
    Ballots: number; Phase: VotePhase; EndsAt: string | null; NoticeDays: number; NoticeArticle: string; OpenedAt: string | null; FinishedAt: string | null;
    ContentHash: string | null; Eligible: number; SmallGroup: number;
    /** ONLY ONCE COUNTED OR CANCELLED (null before: no partial results, for anybody) */
    Casts: number | null; LastHash: string | null;
    DecisionID: number | null; DecisionYear: number | null; DecisionNumber: number | null; RemindedAt: string | null;
}
export interface VoteCountBase { Base: number; Needed: number; Met: boolean }
export interface VoteOptionResult { OptionID: number; Seq: number; Label: string; Votes: number; Present: VoteCountBase; All: VoteCountBase; Won: boolean }
export interface VoteProposalResult {
    ProposalID: number; Seq: number; Kind: VoteProposalKind; Title: string; Seats: number; For: number; Against: number; Abstain: number; Picked: number;
    Adopted: boolean; Needed: number; Present: VoteCountBase; All: VoteCountBase; Options: VoteOptionResult[]; Elected: number[]; Tie: boolean;
}
/** voteCount.ts' result with its words: Head (turnout, quorum, the rule) and Lines per proposal. */
export interface VoteResultView {
    Casts: number; Eligible: number; TurnoutPermille: number; Quorum: VoteQuorum; QuorumMet: boolean; Majority: VoteMajority; Binding: boolean;
    SmallGroup: boolean; Proposals: VoteProposalResult[]; Head: string[]; Lines: string[][];
}
export interface VoteCastRow { MemberID: number; Receipt: string; CastAs: VoteCasts; CastByName: string; CastAt: string; ChainHash: string | null }
export interface VoteBallotRow { MemberID: number; ProposalID: number; Answer: VoteAnswer; Picks: number[] | null }
export interface VoteVoterRow { MemberID: number; MemberNo: number; Name: string; Surname: string; CastAs: VoteCasts; CastByName: string; CastAt: string }
export interface VoteNamedRow extends VoteBallotRow { Name: string; Surname: string }
/** What task 81 adds to a vote's answer (absent from an older API: every field optional). */
export interface VoteBallotView {
    ballot?: VoteBallotState | null; proposals?: VoteProposalRow[]; files?: VoteFileRow[]; result?: VoteResultView | null; receipts?: string[];
}
export interface VoteChoiceInput { ProposalID: number; Answer: VoteAnswer; Picks?: number[] }
export interface VoteProposalInput { Title: string; Text?: string; Kind: VoteProposalKind; Seats?: number; Options?: string[] }
export interface VoteCastAnswer { cast: { VoteID: number; MemberID: number; Receipt: string; CastAt: string; ChainSeq: number; ChainHash: string } }
export interface VoteChainFinding { Seq: number; Code: string; Detail: string; Text: string }
export interface VoteChainCheck {
    check: { Ok: number; Events: number; LastHash: string; ContentHash: string; Findings: VoteChainFinding[]; Chain: Array<{ Seq: number; Kind: string; At: string; Hash: string }> };
}

export interface VoteMineDetail extends VoteBallotView {
    vote: VoteRules; mine: MyVoteRollRow[]; changes: VoteRollChangeRow[]; objections: VoteObjectionRow[];
    casts?: VoteCastRow[]; myBallots?: VoteBallotRow[];
}

// ---------------------------------------------------------------------------------------------------------------------
// The board's side
// ---------------------------------------------------------------------------------------------------------------------

export interface StatuteBodyRow {
    Body: VoteBody; Article: string; Quorum: VoteQuorum; QuorumArticle: string; EVote: number; EVoteArticle: string;
    /** task 81: the notice period the statute sets for calling that body (days, 0 = none) and its article */
    NoticeDays?: number; NoticeArticle?: string;
    /** task 82: members may take part online (and its article), the rule for a tie, the wait for the quorum (0..240 min) and the lower one after it */
    Remote?: number; RemoteArticle?: string; TieRule?: TieRule; TieArticle?: string; WaitMinutes?: number; WaitQuorum?: WaitQuorum; WaitArticle?: string;
}
export interface StatuteTypeRow { TypeCode: VoteTypeCode; Body: VoteBody; Majority: VoteMajority; Secret: number; Article: string; Source?: string }
export interface StatuteVersion {
    StatuteID: number; Version: number; Status: 'draft' | 'confirmed' | 'replaced'; AdoptedOn: string | null; Reference: string;
    VoterCategories: VoteCategory[]; VotersArticle: string; FeeRule: VoteFeeRule; FeeArticle: string; MinorsVote: number; MinorsArticle: string;
    ParentVotes: number; ParentVotesArticle: string; ProxiesAllowed: number; ProxyLimit: number; ProxiesArticle: string; SecretAllowed: number;
    SecretArticle: string; TypedByName: string; TypedAt: string; UpdatedAt: string; ConfirmedByName: string | null; ConfirmedByRole: string | null;
    ConfirmedAt: string | null; ReturnedByName: string | null; ReturnedAt: string | null; ReturnNote: string | null; Mine: number;
    Bodies: StatuteBodyRow[]; Types: StatuteTypeRow[];
}
export interface StatuteVersionRow { StatuteID: number; Version: number; Status: string; TypedByName: string; TypedAt: string; ConfirmedByName: string | null; ConfirmedAt: string | null }
export interface BodyMemberRow { BodyMemberID: number; Body: 'board' | 'supervisory'; MemberID: number; MemberNo: number; Name: string; Surname: string; FromDate: string }
export interface StatuteAccess { ClubID: number; ClubStatus: string; Role: string; CanType: number; CanEnter: number; CanConfirm: number }
export interface StatuteAnswer {
    access: StatuteAccess; current: StatuteVersion | null; draft: StatuteVersion | null; versions: StatuteVersionRow[]; bodyMembers: BodyMemberRow[];
    defaults: { Bodies: StatuteBodyRow[]; Types: StatuteTypeRow[] };
}
/** What the president types (each rule that says something names its article: 42256). */
export interface StatuteDraftInput {
    AdoptedOn?: string | null; Reference?: string; VoterCategories: VoteCategory[]; VotersArticle?: string; FeeRule: VoteFeeRule; FeeArticle?: string;
    MinorsVote: number; MinorsArticle?: string; ParentVotes: number; ParentVotesArticle?: string; ProxiesAllowed: number; ProxyLimit?: number;
    ProxiesArticle?: string; SecretAllowed: number; SecretArticle?: string;
    Bodies: StatuteBodyRow[]; Types: Array<Omit<StatuteTypeRow, 'Source'>>;
}

export interface ClubVoteRow {
    VoteID: number; Year: number; No: number; Title: string; TypeCode: VoteTypeCode; Body: VoteBody; Binding: number; Notice: string; Secret: number;
    Status: VoteStatus; StartsAt: string; RollDate: string; RollSize: number; RollEligible: number; EligibleNow: number; OpenObjections: number;
    CalledByName: string; CalledAt: string; CancelledAt: string | null;
    /** task 81 */
    EndsAt?: string | null; Phase?: VotePhase;
    /** task 82: 'session' = a session of a body in the room (its page is the session's); absent from an older API = a vote */
    Mode?: VoteMode; OpenedAt?: string | null; FinishedAt?: string | null;
}
export interface ClubVotesAnswer { access: { ClubID: number; ClubStatus: string; Role: string; CanEnter: number; HasStatute: number }; votes: ClubVoteRow[] }
export interface VoteRollRow {
    MemberID: number; MemberNo: number; Name: string; Surname: string; Category: string; Age: number | null; Eligible: number; Reason: VoteRollReason;
    Casts: VoteCasts; FrozenEligible?: number; FrozenReason?: string; AddedLater?: number; CorrectedAt?: string | null;
}
export interface VotePreviewAnswer {
    preview: {
        StatuteID: number; Version: number; Reference: string; TypeCode: VoteTypeCode; Body: VoteBody; Binding: number; Notice: string; EVoteArticle: string;
        Majority: VoteMajority; Quorum: VoteQuorum; QuorumArticle: string; Secret: number; TypeArticle: string; RollDate: string; RollSize: number;
        Eligible: number; SendCode: number;
        /** task 81 */
        NoticeDays?: number; NoticeArticle?: string; EarliestStart?: string; SmallGroup?: number;
    };
    reasons: Array<{ Reason: VoteRollReason; People: number }>;
    roll: VoteRollRow[];
}
export interface VoteCreated {
    vote: { VoteID: number; ClubID: number; Year: number; No: number; Title: string; Binding: number; StartsAt: string; EndsAt?: string; RollSize: number; RollEligible: number };
    counts: { People: number; Push: number } | null;
}
export interface VoteDetail extends VoteBallotView {
    vote: VoteRules & {
        StatuteID: number; StatuteVersion: number; AdoptedOn: string | null; RollSize: number; RollEligible: number; CalledByName: string; CalledByRole: string;
        CalledAt: string; CancelledByName: string | null; CancelledAt: string | null;
    };
    access: { Role: string; CanEnter: number };
    roll: VoteRollRow[]; changes: VoteRollChangeRow[]; objections: VoteObjectionRow[];
    voters?: VoteVoterRow[]; named?: VoteNamedRow[];
}

/** The roll as a PDF (GET with the session's token: each front end downloads it its own way; audited). */
export const voteRollPdfPath = (voteID: number, lang: 'hr' | 'en' = 'hr'): string => `/api/v1/votes/${voteID}/roll/pdf?Lang=${lang}`;
/** A vote's file (task 81; the board or a member on its roll; X-Sha256 = the fingerprint the opening locked). */
export const voteFilePath = (voteID: number, fileID: number): string => `/api/v1/votes/${voteID}/files/${fileID}`;
/** The files are added with a multipart POST (field `files`) before the vote opens: the console's own upload. */
export const voteFilesUploadPath = (voteID: number): string => `/api/v1/votes/${voteID}/files`;

// ---------------------------------------------------------------------------------------------------------------------
// Task 82: a session in the room and online (api/src/modules/core/votes/assemblies.controller.ts; PLAN §4.27)
// ---------------------------------------------------------------------------------------------------------------------
/**
 * A SESSION (sjednica skupštine, upravnog odbora): the agenda and its call with the statute's notice period; who is present (in the
 * room by the card's code or by hand, online, represented by a proxy); ROUNDS of a few minutes on each item that decides, voted on
 * the phones (`cast` on the round's VoteID, for oneself, a child or the member whose proxy one holds) and on paper at the desk (a
 * public ballot typed by two people, a secret round's totals only); a tie or no quorum by the statute; the minutes drafted by the
 * app, edited by the recorder, printed, signed, scanned and locked; the county office's list (the app sends nothing). THE API
 * DECIDES who works the desk (the president, the secretary, the session's chair and recorder) and counts ONE VOTE PER MEMBER PER
 * ITEM whatever the way. No type here carries a phone, an e-mail, an OIB or an address.
 */
export type SessionStatus = 'called' | 'cancelled' | 'postponed';
export type AttendVia = 'room' | 'online' | 'proxy';
export type RoundReason = 'first' | 'tie' | 'again';
export type FilingKind = 'minutes' | 'statute' | 'representatives';
export interface SessionAccess { Board: number; Enter: number; Desk: number; Role: string }
export interface SessionRow {
    VoteID: number; ClubID: number; ClubName: string; ClubLegalName: string; Year: number; No: number; Title: string; Body: VoteBody;
    Status: SessionStatus; StartsAt: string; OpenedAt: string | null; FinishedAt: string | null; CalledAt: string; CalledByName: string; RollDate: string;
    RollSize: number; RollEligible: number; Quorum: VoteQuorum; QuorumArticle: string; NoticeDays: number; NoticeArticle: string; StatuteReference: string;
    ContentHash: string | null; CancelReason: string | null; Regular: number; Place: string; Remote: number; RemoteArticle: string; OnlineUrl: string;
    ProxiesAllowed: number; ProxyLimit: number; ProxiesArticle: string; TieRule: TieRule; TieArticle: string; WaitMinutes: number; WaitQuorum: WaitQuorum;
    WaitArticle: string; ChairMemberID: number | null; ChairName: string; RecorderMemberID: number | null; RecorderName: string;
    Verifier1MemberID: number | null; Verifier1Name: string; Verifier2MemberID: number | null; Verifier2Name: string;
    WaitStartedAt: string | null; WaitEndsAt: string | null; WaitOver: number; PostponeReason: string | null; RepeatOfVoteID: number | null; Now: string;
}
export interface SessionLive {
    Present: number; Room: number; Online: number; Proxies: number; PaperVoters: number; Eligible: number; EligibleNow: number; Quorum: VoteQuorum;
    Reduced: number; QuorumMet: number;
}
export interface SessionRoundView {
    VoteID: number; RoundNo: number; Reason: RoundReason; Secret: number; Finished: number; StartsAt: string | null; EndsAt: string | null; FinishedAt: string | null;
    Present: number | null; Room: number | null; Online: number | null; Proxies: number | null; PaperVoters: number | null; PaperDoneAt: string | null;
    PaperDoneByName: string | null; Quorum: VoteQuorum | null; Reduced: number; ClosedHash: string | null; Proposals: VoteProposalRow[];
    Result: (VoteResultView & { Round: boolean; Present: number | null; PaperBallots: number }) | null;
}
export interface SessionItemView {
    ItemID: number; Seq: number; Title: string; Text: string; Decides: number; TypeCode: VoteTypeCode | ''; Kind: VoteProposalKind; Represents: number;
    Majority: VoteMajority | ''; Secret: number; TypeArticle: string; Seats: number; Options: string[]; Adopted: number; ByChair: number; Voted: number;
    /** the statute's rule after the last round: none (not a tie) | not_adopted | repeat (with the tied) | chair */
    Tie: { Outcome: 'none' | 'not_adopted' | 'repeat' | 'chair'; Options: string[]; Seats: number } | null;
    /** a choice or an election with no result may be put again (at most MaxRounds) */
    Again: number; MaxRounds: number; Rounds: SessionRoundView[];
}
export interface SessionRollRow { MemberID: number; MemberNo: number; Name: string; Surname: string; Category: string; Age: number | null; Eligible: number; Reason: VoteRollReason; Casts: VoteCasts }
export interface SessionAttendanceRow { MemberID: number; Via: 'room' | 'online'; Paper: number; Method: 'card' | 'hand' | 'self'; InAt: string; OutAt: string | null; ByName: string }
export interface SessionProxyRow {
    ProxyID: number; PrincipalMemberID: number; HolderMemberID: number; FileName: string; MimeType: string; SizeBytes: number; Sha256: string;
    Status: 'active' | 'withdrawn'; AddedByName: string; AddedAt: string; WithdrawnByName: string | null; WithdrawnAt: string | null; WithdrawnHow: string | null;
}
export interface SessionPaperVoterRow { RoundID: number; MemberID: number; Via: AttendVia; HolderMemberID: number | null; Entry: 'none' | 'pending' | 'cast'; EntryID: number | null; EnteredByName: string | null; Mine: number | null }
export interface SessionPaperTotalsRow { EntryID: number; RoundID: number; Status: 'pending' | 'confirmed'; EnteredByName: string; Mine: number; ConfirmedByName: string | null; Ballots: number | null; Invalid: number | null; Counts: string | null }
export interface SessionMinutesRow {
    Text: string; SavedByName: string; SavedAt: string; ScanFileName: string | null; ScanMimeType: string | null; ScanSizeBytes: number | null; ScanSha256: string | null;
    ScanByName: string | null; ScanAt: string | null; TextSha256: string | null; LockedByName: string | null; LockedAt: string | null; LockedHash: string | null;
}
export interface SessionFilingRow { FilingID?: number; Kind: FilingKind; ItemID: number | null; Article: string; DueOn: string | null; DoneOn?: string | null; DoneByName?: string | null; Note?: string | null; Text: string }
export interface SessionDetail {
    access: SessionAccess | null; session: SessionRow; live: SessionLive | null; items: SessionItemView[]; openRound: number; roll: SessionRollRow[];
    attendance: SessionAttendanceRow[]; proxies: SessionProxyRow[]; paperVoters: SessionPaperVoterRow[]; paperTotals: SessionPaperTotalsRow[];
    files: VoteFileRow[]; minutes: SessionMinutesRow | null; draft: string; filings: SessionFilingRow[]; suggestedFilings: SessionFilingRow[];
    roundMinutes: { min: number; max: number; default: number };
}
export interface SessionItemInput { Title: string; Text?: string; Decides: number; TypeCode?: VoteTypeCode; Kind?: VoteProposalKind; Seats?: number; Options?: string[]; Represents?: number }
export interface SessionCreateInput {
    Body: VoteBody; Title: string; Regular: number; Place: string; StartsAt: string; Remote?: number; OnlineUrl?: string; Items: SessionItemInput[]; RepeatOf?: number;
}
export interface SessionPreviewAnswer {
    preview: {
        StatuteID: number; Version: number; Reference: string; Body: VoteBody; Quorum: VoteQuorum; QuorumArticle: string; NoticeDays: number; NoticeArticle: string;
        EarliestStart: string; Remote: number; RemoteArticle: string; ProxiesAllowed: number; ProxyLimit: number; ProxiesArticle: string; TieRule: TieRule;
        TieArticle: string; WaitMinutes: number; WaitQuorum: WaitQuorum; WaitArticle: string; RollDate: string; RollSize: number; Eligible: number; SendCode: number;
    } | null;
    types: Array<{ TypeCode: VoteTypeCode; Majority: VoteMajority; Secret: number; Article: string }>;
    reasons: Array<{ Reason: VoteRollReason; People: number }>;
    roll: VoteRollRow[];
}
export interface SessionOfficerInput { MemberID?: number; Name?: string }
export interface SessionPaperTotalsInput {
    Kind: VoteProposalKind; ProposalID: number; Ballots: number; Invalid: number; Abstain: number; For?: number; Against?: number; Picks?: Array<{ OptionID: number; Votes: number }>;
}
/** The member's side of a session (AssemblyMineGet). */
export interface SessionMineRound {
    VoteID: number; ItemSeq: number; RoundNo: number; Title: string; Secret: number;
    StartsAt: string | null; EndsAt: string | null; FinishedAt: string | null;
    /** 1 while the round takes ballots. */
    Open: number;
    /** The ballots I may give in it (my own members present at its opening by phone, the members whose proxy one of mine holds), and how many of them are given. */
    Mine: number; Done: number;
}
export interface SessionMine {
    session: (Pick<SessionRow, 'VoteID' | 'ClubID' | 'ClubName' | 'Year' | 'No' | 'Title' | 'Body' | 'Status' | 'StartsAt' | 'OpenedAt' | 'FinishedAt' | 'Place' | 'Remote' | 'ProxiesAllowed'> & {
        OnlineUrl?: string | null; RemoteArticle?: string | null; ProxyLimit?: number; ProxiesArticle?: string | null; Regular?: number;
        RollDate?: string; RollEligible?: number; Quorum?: string; QuorumArticle?: string | null; NoticeDays?: number; NoticeArticle?: string | null;
        CancelReason?: string | null; ChairName?: string | null; RecorderName?: string | null; PostponeReason?: string | null; Now?: string;
    }) | null;
    items: Array<{ ItemID: number; Seq: number; Title: string; Text: string; Decides: number; Kind: VoteProposalKind; Secret: number }>;
    mine: Array<{ MemberID: number; Name: string; Surname: string; Level: 'own' | 'full'; Eligible: number; Reason: string | null; Casts: VoteCasts; Via: 'room' | 'online' | null; Paper: number | null; InAt: string | null; OutAt: string | null }>;
    proxiesGiven: Array<{ ProxyID: number; PrincipalMemberID: number; HolderMemberID: number; HolderName: string; Status: 'active' | 'withdrawn'; AddedAt: string; WithdrawnAt: string | null; WithdrawnHow: string | null }>;
    proxiesHeld: Array<{ ProxyID: number; PrincipalMemberID: number; HolderMemberID: number; PrincipalName: string; Status: 'active' | 'withdrawn' }>;
    rounds: SessionMineRound[];
}
/** The minutes' PDF, the signed scan and a proxy's paper (GET with the session's token: each front end downloads it its own way). */
export const sessionMinutesPdfPath = (voteID: number): string => `/api/v1/sessions/${voteID}/minutes/pdf`;
export const sessionMinutesScanPath = (voteID: number): string => `/api/v1/sessions/${voteID}/minutes/scan`;
export const sessionProxyFilePath = (proxyID: number): string => `/api/v1/sessions/proxies/${proxyID}/file`;
/** Multipart POSTs (field `files`, one file): a proxy (with Principal, Holder) and the signed minutes' scan. */
export const sessionProxiesUploadPath = (voteID: number): string => `/api/v1/sessions/${voteID}/proxies`;

export const useVotesService = () => {
    const api = useApiClient();

    // The member's and the parent's
    const mine = (lang: 'hr' | 'en'): Promise<ApiResponse<VotesMine>> => api.get<VotesMine>(`/api/v1/votes/mine?Lang=${lang}`);
    const mineGet = (voteID: number, lang: 'hr' | 'en'): Promise<ApiResponse<VoteMineDetail>> => api.get<VoteMineDetail>(`/api/v1/votes/${voteID}/mine?Lang=${lang}`);
    const objectionAdd = (voteID: number, memberID: number, text: string): Promise<ApiResponse<{ objection: { ObjectionID: number; VoteID: number; MemberID: number; Status: ObjectionStatus } }>> =>
        api.post(`/api/v1/votes/${voteID}/objections`, { MemberID: memberID, Text: text });
    const objectionWithdraw = (objectionID: number): Promise<ApiResponse<{ objection: { ObjectionID: number; Status: ObjectionStatus } }>> =>
        api.post(`/api/v1/votes/objections/${objectionID}/withdraw`, {});
    const consent = (memberID: number, given: boolean, lang: 'hr' | 'en', appName = 'naterenu'): Promise<ApiResponse<VoteConsentAnswer>> =>
        api.put(`/api/v1/votes/consent/${memberID}?Lang=${lang}`, { Given: given ? 1 : 0, AppName: appName, Locale: lang });

    // The board's
    const statute = (clubID: number, lang: 'hr' | 'en'): Promise<ApiResponse<StatuteAnswer>> => api.get<StatuteAnswer>(`/api/v1/clubs/${clubID}/statute?Lang=${lang}`);
    const statuteSave = (clubID: number, data: StatuteDraftInput): Promise<ApiResponse<{ statute: { StatuteID: number; Version: number; Status: string } }>> =>
        api.put(`/api/v1/clubs/${clubID}/statute/draft`, data);
    const statuteConfirm = (statuteID: number): Promise<ApiResponse<{ statute: { StatuteID: number; ClubID: number; Version: number; Status: string; ConfirmedByName: string } }>> =>
        api.post(`/api/v1/statutes/${statuteID}/confirm`, {});
    const statuteReturn = (statuteID: number, note: string): Promise<ApiResponse<{ statute: { StatuteID: number; ClubID: number; Status: string } }>> =>
        api.post(`/api/v1/statutes/${statuteID}/return`, { Note: note });
    const bodies = (clubID: number, body: 'board' | 'supervisory', memberIDs: number[]): Promise<ApiResponse<{ result: { Added: number; Ended: number; Now: number } }>> =>
        api.put(`/api/v1/clubs/${clubID}/bodies/${body}`, { MemberIDs: memberIDs });
    const list = (clubID: number, lang: 'hr' | 'en'): Promise<ApiResponse<ClubVotesAnswer>> => api.get<ClubVotesAnswer>(`/api/v1/clubs/${clubID}/votes?Lang=${lang}`);
    const preview = (clubID: number, typeCode: VoteTypeCode, lang: 'hr' | 'en'): Promise<ApiResponse<VotePreviewAnswer>> =>
        api.post(`/api/v1/clubs/${clubID}/votes/preview?Lang=${lang}`, { TypeCode: typeCode });
    /** THE CALL: `StartsAt` / `EndsAt` ISO instants (the start after the statute's notice period, at most 180 days ahead; the end 1 h .. 30 days after it), the proposals. */
    const create = (clubID: number, data: { Title: string; TypeCode: VoteTypeCode; StartsAt: string; EndsAt: string; Proposals: VoteProposalInput[] }): Promise<ApiResponse<VoteCreated>> =>
        api.post(`/api/v1/clubs/${clubID}/votes`, data);
    /** THE BALLOT (task 81): every proposal once; for my own record or my child's, as the roll says. */
    const cast = (voteID: number, memberID: number, choices: VoteChoiceInput[]): Promise<ApiResponse<VoteCastAnswer>> =>
        api.post(`/api/v1/votes/${voteID}/ballot`, { MemberID: memberID, Choices: choices });
    /** The board: the chain checked once the vote is counted or cancelled (`expect`: hashes kept outside, e.g. a receipt's). */
    const chain = (voteID: number, lang: 'hr' | 'en', expect: string[] = []): Promise<ApiResponse<VoteChainCheck>> =>
        api.get<VoteChainCheck>(`/api/v1/votes/${voteID}/chain?Lang=${lang}${expect.length ? `&Expect=${expect.join(',')}` : ''}`);
    const remind = (voteID: number): Promise<ApiResponse<{ reminded: { VoteID: number; RemindedAt: string } }>> =>
        api.post(`/api/v1/votes/${voteID}/remind`, {});
    /** The result into the register of decisions (written in Croatian, as the register; with the close's hash). */
    const decision = (voteID: number): Promise<ApiResponse<{ decision: { DecisionID: number; Year: number; Number: number; Consultation: number } }>> =>
        api.post(`/api/v1/votes/${voteID}/decision`, {});
    const get = (voteID: number, lang: 'hr' | 'en'): Promise<ApiResponse<VoteDetail>> => api.get<VoteDetail>(`/api/v1/votes/${voteID}?Lang=${lang}`);
    const correct = (voteID: number, memberID: number, eligible: boolean, note: string): Promise<ApiResponse<{ row: { VoteID: number; MemberID: number; Eligible: number; Reason: string; AddedLater: number } }>> =>
        api.post(`/api/v1/votes/${voteID}/roll/${memberID}`, { Eligible: eligible ? 1 : 0, Note: note });
    const decide = (objectionID: number, accept: boolean, note: string): Promise<ApiResponse<{ objection: { ObjectionID: number; VoteID: number; MemberID: number; Status: ObjectionStatus }; row: { MemberID: number; Eligible: number; Reason: string } | null }>> =>
        api.post(`/api/v1/votes/objections/${objectionID}/decide`, { Accept: accept ? 1 : 0, Note: note });
    const cancel = (voteID: number, reason: string): Promise<ApiResponse<{ vote: { VoteID: number; ClubID: number; Status: string } }>> =>
        api.post(`/api/v1/votes/${voteID}/cancel`, { Reason: reason });

    // Task 82: a session (the board and the desk; the member's `sessionMine` / `sessionJoin`; a round's ballot is `cast`)
    const sessionPreview = (clubID: number, body: VoteBody): Promise<ApiResponse<SessionPreviewAnswer>> => api.post(`/api/v1/clubs/${clubID}/sessions/preview`, { Body: body });
    const sessionCreate = (clubID: number, data: SessionCreateInput): Promise<ApiResponse<VoteCreated>> => api.post(`/api/v1/clubs/${clubID}/sessions`, data);
    const session = (voteID: number, lang: 'hr' | 'en'): Promise<ApiResponse<SessionDetail>> => api.get<SessionDetail>(`/api/v1/sessions/${voteID}?Lang=${lang}`);
    const sessionMine = (voteID: number): Promise<ApiResponse<SessionMine>> => api.get<SessionMine>(`/api/v1/sessions/${voteID}/mine`);
    const sessionJoin = (voteID: number, memberID: number, inNow: boolean): Promise<ApiResponse<{ attendance: SessionAttendanceRow[]; live: SessionLive | null }>> =>
        api.post(`/api/v1/sessions/${voteID}/join`, { MemberID: memberID, In: inNow ? 1 : 0 });
    const sessionOfficers = (voteID: number, o: { Chair: SessionOfficerInput; Recorder: SessionOfficerInput; Verifier1?: SessionOfficerInput; Verifier2?: SessionOfficerInput }): Promise<ApiResponse<{ officers: Record<string, string> }>> =>
        api.put(`/api/v1/sessions/${voteID}/officers`, o);
    const sessionOpen = (voteID: number): Promise<ApiResponse<{ session: { VoteID: number; OpenedAt: string; ContentHash: string } }>> => api.post(`/api/v1/sessions/${voteID}/open`, {});
    const sessionAttend = (voteID: number, memberID: number, via: 'room' | 'online', paper: boolean, inNow: boolean): Promise<ApiResponse<{ attendance: SessionAttendanceRow[]; live: SessionLive | null }>> =>
        api.post(`/api/v1/sessions/${voteID}/attend`, { MemberID: memberID, Via: via, Paper: paper ? 1 : 0, In: inNow ? 1 : 0 });
    const sessionCard = (voteID: number, code: string, paper: boolean): Promise<ApiResponse<{ member: { MemberID: number }; attendance: SessionAttendanceRow[]; live: SessionLive | null }>> =>
        api.post(`/api/v1/sessions/${voteID}/card`, { Code: code, Paper: paper ? 1 : 0 });
    const sessionWait = (voteID: number): Promise<ApiResponse<{ wait: { WaitStartedAt: string; WaitEndsAt: string } }>> => api.post(`/api/v1/sessions/${voteID}/wait`, {});
    const roundOpen = (voteID: number, itemID: number, minutes: number, reason: RoundReason = 'first', options?: string[], seats?: number): Promise<ApiResponse<{ round: { VoteID: number; RoundNo: number; EndsAt: string; Present: number } }>> =>
        api.post(`/api/v1/sessions/${voteID}/rounds`, { ItemID: itemID, Minutes: minutes, Reason: reason, ...(options && options.length ? { Options: options } : {}), ...(seats ? { Seats: seats } : {}) });
    const paperTotals = (roundID: number, t: SessionPaperTotalsInput): Promise<ApiResponse<{ entry: { EntryID: number; State: 'pending' | 'confirmed' } }>> =>
        api.post(`/api/v1/sessions/rounds/${roundID}/paper/totals`, t);
    const paperDone = (roundID: number): Promise<ApiResponse<{ round: { VoteID: number; PaperDoneAt: string; Finished: number } }>> => api.post(`/api/v1/sessions/rounds/${roundID}/paper/done`, {});
    const paperWithdraw = (entryID: number): Promise<ApiResponse<{ entry: { EntryID: number; State: string } }>> => api.post(`/api/v1/sessions/paper/${entryID}/withdraw`, {});
    const proxyWithdraw = (proxyID: number): Promise<ApiResponse<{ proxy: { ProxyID: number; Status: string } }>> => api.post(`/api/v1/sessions/proxies/${proxyID}/withdraw`, {});
    const sessionPostpone = (voteID: number, reason: string): Promise<ApiResponse<{ session: { VoteID: number; Status: string } }>> => api.post(`/api/v1/sessions/${voteID}/postpone`, { Reason: reason });
    const sessionEnd = (voteID: number): Promise<ApiResponse<{ session: { VoteID: number; FinishedAt: string } }>> => api.post(`/api/v1/sessions/${voteID}/end`, {});
    const minutesSave = (voteID: number, text: string): Promise<ApiResponse<{ minutes: { VoteID: number; SavedAt: string } }>> => api.put(`/api/v1/sessions/${voteID}/minutes`, { Text: text });
    const minutesLock = (voteID: number, lang: 'hr' | 'en'): Promise<ApiResponse<{ minutes: SessionMinutesRow; filings: SessionFilingRow[] }>> => api.post(`/api/v1/sessions/${voteID}/minutes/lock?Lang=${lang}`, {});
    const filingDone = (filingID: number, doneOn: string | null, note = ''): Promise<ApiResponse<{ filing: { FilingID: number; DoneOn: string | null } }>> =>
        api.post(`/api/v1/sessions/filings/${filingID}/done`, { ...(doneOn ? { DoneOn: doneOn } : {}), Note: note });

    return {
        mine, mineGet, objectionAdd, objectionWithdraw, consent, statute, statuteSave, statuteConfirm, statuteReturn, bodies, list, preview, create, get, correct, decide, cancel, cast, chain, remind, decision,
        sessionPreview, sessionCreate, session, sessionMine, sessionJoin, sessionOfficers, sessionOpen, sessionAttend, sessionCard, sessionWait, roundOpen, paperTotals,
        paperDone, paperWithdraw, proxyWithdraw, sessionPostpone, sessionEnd, minutesSave, minutesLock, filingDone,
    };
};
