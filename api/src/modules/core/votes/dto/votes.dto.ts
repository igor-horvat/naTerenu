import { Transform, Type } from 'class-transformer';
import {
    ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested,
} from 'class-validator';

import {
    ANSWERS, ARTICLE_MAX, ARTICLE_RE, BODIES, BODY_MEMBERS_MAX, CATEGORIES, DECISION_TYPES, FEE_RULES, LIST_BODIES, MAJORITIES, NOTE_MAX,
    NOTE_MIN, NOTICE_DAYS_MAX, OBJECTION_MAX, OBJECTION_MIN, OPTION_LABEL_MAX, OPTIONS_MAX, PROPOSAL_KINDS, PROPOSAL_TEXT_MAX,
    PROPOSAL_TITLE_MAX, PROPOSAL_TITLE_MIN, PROPOSALS_MAX, PROXY_LIMIT_MAX, QUORUMS, REFERENCE_MAX, TIE_RULES, TITLE_MAX, TITLE_MIN,
    WAIT_MINUTES_MAX, WAIT_QUORUMS,
} from '../voteRules';

/**
 * Votes 1's DTOs (task 80; PLAN §4.25): the statute's rules, the bodies' members, a vote's call, the roll's corrections, objections
 * and the minors' consent. Codes 42255-42265 (errorCode.service.ts). Task 81 (binding votes): the call's end and proposals (42266),
 * a ballot (42267), a file's id (42268). No id here lets anybody in: every proc asks VoteBoardAccess or
 * MemberAccessCheck with the token's user. Nothing in a DTO is ever logged -- an objection's text least of all.
 */
const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const bit = ({ value }: { value: unknown }): unknown => (value === true || value === 'true' || value === 1 || value === '1' ? 1
    : value === false || value === 'false' || value === 0 || value === '0' || value === undefined ? 0 : value);
const DAY = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const ONE_LINE = /^[^\r\n]*$/;

export class VoteClubParam {
    @Type(() => Number) @IsInt({ message: '42261' }) @Min(1, { message: '42261' })
    ClubID!: number;
}
export class VoteIdParam {
    @Type(() => Number) @IsInt({ message: '42261' }) @Min(1, { message: '42261' })
    VoteID!: number;
}
export class StatuteIdParam {
    @Type(() => Number) @IsInt({ message: '42261' }) @Min(1, { message: '42261' })
    StatuteID!: number;
}
export class ObjectionIdParam {
    @Type(() => Number) @IsInt({ message: '42261' }) @Min(1, { message: '42261' })
    ObjectionID!: number;
}
export class VoteMemberParam {
    @Type(() => Number) @IsInt({ message: '42261' }) @Min(1, { message: '42261' })
    VoteID!: number;

    @Type(() => Number) @IsInt({ message: '42261' }) @Min(1, { message: '42261' })
    MemberID!: number;
}
export class VoteConsentParam {
    @Type(() => Number) @IsInt({ message: '42261' }) @Min(1, { message: '42261' })
    MemberID!: number;
}
export class BodyParam {
    @Type(() => Number) @IsInt({ message: '42261' }) @Min(1, { message: '42261' })
    ClubID!: number;

    @IsIn(LIST_BODIES, { message: '42262' })
    Body!: string;
}
export class VoteLangQuery {
    @IsOptional() @IsIn(['hr', 'en'], { message: '42261' })
    Lang?: string;
}

// ---- the statute's rules --------------------------------------------------------------------------------------------------

const ARTICLE = (): PropertyDecorator => (target: object, key: string | symbol): void => {
    IsOptional()(target, key);
    Transform(trim)(target, key);
    IsString({ message: '42255' })(target, key);
    MaxLength(ARTICLE_MAX, { message: '42255' })(target, key);
    Matches(ARTICLE_RE, { message: '42255' })(target, key);
};

export class StatuteBodyDto {
    @IsIn(BODIES, { message: '42255' })
    Body!: string;

    @ARTICLE()
    Article?: string;

    @IsIn(QUORUMS, { message: '42255' })
    Quorum!: string;

    @ARTICLE()
    QuorumArticle?: string;

    @Transform(bit) @IsIn([0, 1], { message: '42255' })
    EVote!: number;

    @ARTICLE()
    EVoteArticle?: string;

    /** task 81: the statute's notice period between the call and the start, in days (0..90); an older console sends none = 0 */
    @IsOptional() @Type(() => Number) @IsInt({ message: '42255' }) @Min(0, { message: '42255' }) @Max(NOTICE_DAYS_MAX, { message: '42255' })
    NoticeDays?: number;

    @ARTICLE()
    NoticeArticle?: string;

    /** task 82: members may take part online (the statute's article needed); an older console sends none = 0 */
    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42255' })
    Remote?: number;

    @ARTICLE()
    RemoteArticle?: string;

    /** task 82: a tie by the statute: not adopted (default) | a repeated round | the chair decides */
    @IsOptional() @IsIn(TIE_RULES, { message: '42255' })
    TieRule?: string;

    @ARTICLE()
    TieArticle?: string;

    /** task 82: no quorum at the start -> wait this many minutes (0..240), then the lower quorum */
    @IsOptional() @Type(() => Number) @IsInt({ message: '42255' }) @Min(0, { message: '42255' }) @Max(WAIT_MINUTES_MAX, { message: '42255' })
    WaitMinutes?: number;

    @IsOptional() @IsIn(WAIT_QUORUMS, { message: '42255' })
    WaitQuorum?: string;

    @ARTICLE()
    WaitArticle?: string;
}

export class StatuteTypeDto {
    @IsIn(DECISION_TYPES, { message: '42255' })
    TypeCode!: string;

    @IsIn(BODIES, { message: '42255' })
    Body!: string;

    @IsIn(MAJORITIES, { message: '42255' })
    Majority!: string;

    @Transform(bit) @IsIn([0, 1], { message: '42255' })
    Secret!: number;

    @ARTICLE()
    Article?: string;
}

/** The president's draft: every rule, each with its article (statuteRefusal: 42255 / 42256). */
export class StatuteDraftDto {
    @IsOptional() @Matches(DAY, { message: '42255' })
    AdoptedOn?: string | null;

    @IsOptional() @Transform(trim) @IsString({ message: '42255' }) @MaxLength(REFERENCE_MAX, { message: '42255' }) @Matches(ONE_LINE, { message: '42255' })
    Reference?: string;

    @IsArray({ message: '42255' }) @ArrayMinSize(1, { message: '42255' }) @ArrayMaxSize(4, { message: '42255' })
    @IsIn(CATEGORIES, { each: true, message: '42255' })
    VoterCategories!: string[];

    @ARTICLE()
    VotersArticle?: string;

    @IsIn(FEE_RULES, { message: '42255' })
    FeeRule!: string;

    @ARTICLE()
    FeeArticle?: string;

    @Transform(bit) @IsIn([0, 1], { message: '42255' })
    MinorsVote!: number;

    @ARTICLE()
    MinorsArticle?: string;

    @Transform(bit) @IsIn([0, 1], { message: '42255' })
    ParentVotes!: number;

    @ARTICLE()
    ParentVotesArticle?: string;

    @Transform(bit) @IsIn([0, 1], { message: '42255' })
    ProxiesAllowed!: number;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42255' }) @Min(0, { message: '42255' }) @Max(PROXY_LIMIT_MAX, { message: '42255' })
    ProxyLimit?: number;

    @ARTICLE()
    ProxiesArticle?: string;

    @Transform(bit) @IsIn([0, 1], { message: '42255' })
    SecretAllowed!: number;

    @ARTICLE()
    SecretArticle?: string;

    @IsArray({ message: '42255' }) @ArrayMinSize(1, { message: '42255' }) @ArrayMaxSize(3, { message: '42255' })
    @ValidateNested({ each: true }) @Type(() => StatuteBodyDto)
    Bodies!: StatuteBodyDto[];

    @IsArray({ message: '42255' }) @ArrayMinSize(DECISION_TYPES.length, { message: '42255' }) @ArrayMaxSize(DECISION_TYPES.length, { message: '42255' })
    @ValidateNested({ each: true }) @Type(() => StatuteTypeDto)
    Types!: StatuteTypeDto[];
}

/** The second board member sends the draft back: what does not match the statute. */
export class StatuteReturnDto {
    @Transform(trim) @IsString({ message: '42265' }) @MinLength(NOTE_MIN, { message: '42265' }) @MaxLength(NOTE_MAX, { message: '42265' })
    Note!: string;
}

/** Who sits on the board / the supervisory board from today. */
export class BodyMembersDto {
    @IsArray({ message: '42262' }) @ArrayMaxSize(BODY_MEMBERS_MAX, { message: '42262' })
    @Type(() => Number) @IsInt({ each: true, message: '42262' }) @Min(1, { each: true, message: '42262' })
    MemberIDs!: number[];
}

// ---- a vote -------------------------------------------------------------------------------------------------------------

/** The preview of a call: the kind is enough (the statute decides the rest). */
export class VotePreviewDto {
    @IsIn(DECISION_TYPES, { message: '42257' })
    TypeCode!: string;
}

const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

/** Task 81: one proposal of a call -- its text, its kind, the seats of an election, the options or candidates (never edited later). */
export class VoteProposalDto {
    @Transform(trim) @IsString({ message: '42266' }) @MinLength(PROPOSAL_TITLE_MIN, { message: '42266' }) @MaxLength(PROPOSAL_TITLE_MAX, { message: '42266' })
    @Matches(ONE_LINE, { message: '42266' })
    Title!: string;

    @IsOptional() @IsString({ message: '42266' }) @MaxLength(PROPOSAL_TEXT_MAX, { message: '42266' })
    Text?: string;

    @IsIn(PROPOSAL_KINDS, { message: '42266' })
    Kind!: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42266' }) @Min(1, { message: '42266' }) @Max(OPTIONS_MAX, { message: '42266' })
    Seats?: number;

    @IsOptional() @IsArray({ message: '42266' }) @ArrayMaxSize(OPTIONS_MAX, { message: '42266' })
    @IsString({ each: true, message: '42266' }) @MinLength(1, { each: true, message: '42266' }) @MaxLength(OPTION_LABEL_MAX, { each: true, message: '42266' })
    @Matches(ONE_LINE, { each: true, message: '42266' })
    Options?: string[];
}

/** Calling a vote: what it is about, its kind, when it opens (an ISO instant; objections until then). */
export class VoteCreateDto {
    @Transform(trim) @IsString({ message: '42257' }) @MinLength(TITLE_MIN, { message: '42257' }) @MaxLength(TITLE_MAX, { message: '42257' })
    @Matches(ONE_LINE, { message: '42257' })
    Title!: string;

    @IsIn(DECISION_TYPES, { message: '42257' })
    TypeCode!: string;

    @Matches(INSTANT, { message: '42257' })
    StartsAt!: string;

    /** task 81: when it closes (an ISO instant): more than an hour after the start, at most 30 days after it (118247) */
    @Matches(INSTANT, { message: '42266' })
    EndsAt!: string;

    /** task 81: what is voted on, 1..10 (118248 when the shape does not hold) */
    @IsArray({ message: '42266' }) @ArrayMinSize(1, { message: '42266' }) @ArrayMaxSize(PROPOSALS_MAX, { message: '42266' })
    @ValidateNested({ each: true }) @Type(() => VoteProposalDto)
    Proposals!: VoteProposalDto[];
}

/** Task 81: one proposal's answer on a ballot. */
export class VoteChoiceDto {
    @Type(() => Number) @IsInt({ message: '42267' }) @Min(1, { message: '42267' })
    ProposalID!: number;

    @IsIn(ANSWERS, { message: '42267' })
    Answer!: string;

    @IsOptional() @IsArray({ message: '42267' }) @ArrayMaxSize(OPTIONS_MAX, { message: '42267' })
    @Type(() => Number) @IsInt({ each: true, message: '42267' }) @Min(1, { each: true, message: '42267' })
    Picks?: number[];
}

/** Task 81: THE BALLOT -- for whom on the roll (the caller, or a child a parent casts for) and an answer to every proposal, once. */
export class VoteCastDto {
    @Type(() => Number) @IsInt({ message: '42267' }) @Min(1, { message: '42267' })
    MemberID!: number;

    @IsArray({ message: '42267' }) @ArrayMinSize(1, { message: '42267' }) @ArrayMaxSize(PROPOSALS_MAX, { message: '42267' })
    @ValidateNested({ each: true }) @Type(() => VoteChoiceDto)
    Choices!: VoteChoiceDto[];
}

/** Task 81: a file of a vote. */
export class VoteFileParam {
    @Type(() => Number) @IsInt({ message: '42268' }) @Min(1, { message: '42268' })
    VoteID!: number;

    @Type(() => Number) @IsInt({ message: '42268' }) @Min(1, { message: '42268' })
    FileID!: number;
}

/** Task 81: hashes a member kept from their receipt (the chain must hold each). */
export class VoteChainQuery {
    @IsOptional() @IsIn(['hr', 'en'], { message: '42261' })
    Lang?: string;

    @IsOptional() @Matches(/^[0-9a-fA-F]{64}(,[0-9a-fA-F]{64}){0,9}$/, { message: '42261' })
    Expect?: string;
}

/** The board's correction of a frozen roll. */
export class RollCorrectDto {
    @Transform(bit) @IsIn([0, 1], { message: '42258' })
    Eligible!: number;

    @Transform(trim) @IsString({ message: '42258' }) @MinLength(NOTE_MIN, { message: '42258' }) @MaxLength(NOTE_MAX, { message: '42258' })
    Note!: string;
}

export class VoteCancelDto {
    @Transform(trim) @IsString({ message: '42264' }) @MinLength(NOTE_MIN, { message: '42264' }) @MaxLength(NOTE_MAX, { message: '42264' })
    Reason!: string;
}

/** A member's (or a parent's) objection to the roll, before the vote. */
export class ObjectionAddDto {
    @Type(() => Number) @IsInt({ message: '42259' }) @Min(1, { message: '42259' })
    MemberID!: number;

    @Transform(trim) @IsString({ message: '42259' }) @MinLength(OBJECTION_MIN, { message: '42259' }) @MaxLength(OBJECTION_MAX, { message: '42259' })
    Text!: string;
}

export class ObjectionDecideDto {
    @Transform(bit) @IsIn([0, 1], { message: '42260' })
    Accept!: number;

    @Transform(trim) @IsString({ message: '42260' }) @MinLength(NOTE_MIN, { message: '42260' }) @MaxLength(NOTE_MAX, { message: '42260' })
    Note!: string;
}

/** A parent's written consent to a minor's vote (14-17), or its withdrawal. */
export class VoteConsentDto {
    @Transform(bit) @IsIn([0, 1], { message: '42263' })
    Given!: number;

    @IsOptional() @IsString({ message: '42263' }) @MaxLength(10, { message: '42263' })
    AppName?: string;

    @IsOptional() @IsString({ message: '42263' }) @MaxLength(5, { message: '42263' })
    Locale?: string;
}
