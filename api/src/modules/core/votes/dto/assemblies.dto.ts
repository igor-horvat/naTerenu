import { Transform, Type } from 'class-transformer';
import {
    ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested,
} from 'class-validator';

import { BODIES, DECISION_TYPES, OPTION_LABEL_MAX, OPTIONS_MAX, PROPOSAL_KINDS, PROPOSAL_TEXT_MAX } from '../voteRules';
import { ROUND_MINUTES, ROUND_REASONS } from '../voteSession';

/**
 * Votes 3's DTOs (task 82; PLAN §4.27): a session's call with its agenda, the officers, presence (by hand, by the card's code, a
 * member joining online), a round, a secret round's paper totals, a proxy, the minutes, a filing done, a postponement. Codes
 * 42269-42277 (errorCode.service.ts). No id here lets anybody in: every proc asks AssemblyAccess (the board and the desk) or
 * VoteMineFill / MemberAccessCheck (the member) with the token's user. Nothing in a DTO is ever logged -- the minutes' text least.
 */
const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const bit = ({ value }: { value: unknown }): unknown => (value === true || value === 'true' || value === 1 || value === '1' ? 1
    : value === false || value === 'false' || value === 0 || value === '0' || value === undefined ? 0 : value);
const DAY = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const ONE_LINE = /^[^\r\n]*$/;
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

export const AGENDA_MAX = 30;
export const MINUTES_TEXT = { min: 10, max: 60_000 } as const;
export const PAPER_MAX = 9999;

export class SessionIdParam {
    @Type(() => Number) @IsInt({ message: '42261' }) @Min(1, { message: '42261' })
    VoteID!: number;
}
export class SessionProxyParam {
    @Type(() => Number) @IsInt({ message: '42261' }) @Min(1, { message: '42261' })
    ProxyID!: number;
}
export class SessionEntryParam {
    @Type(() => Number) @IsInt({ message: '42261' }) @Min(1, { message: '42261' })
    EntryID!: number;
}
export class SessionFilingParam {
    @Type(() => Number) @IsInt({ message: '42261' }) @Min(1, { message: '42261' })
    FilingID!: number;
}

/** One item of the agenda: a report or a discussion (Decides 0), or a decision with its kind and its shape as a vote's proposal. */
export class SessionItemDto {
    @Transform(trim) @IsString({ message: '42269' }) @MinLength(3, { message: '42269' }) @MaxLength(200, { message: '42269' }) @Matches(ONE_LINE, { message: '42269' })
    Title!: string;

    @IsOptional() @IsString({ message: '42269' }) @MaxLength(PROPOSAL_TEXT_MAX, { message: '42269' })
    Text?: string;

    @Transform(bit) @IsIn([0, 1], { message: '42269' })
    Decides!: number;

    @IsOptional() @IsIn(DECISION_TYPES, { message: '42269' })
    TypeCode?: string;

    @IsOptional() @IsIn(PROPOSAL_KINDS, { message: '42269' })
    Kind?: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42269' }) @Min(1, { message: '42269' }) @Max(OPTIONS_MAX, { message: '42269' })
    Seats?: number;

    @IsOptional() @IsArray({ message: '42269' }) @ArrayMaxSize(OPTIONS_MAX, { message: '42269' })
    @IsString({ each: true, message: '42269' }) @MinLength(1, { each: true, message: '42269' }) @MaxLength(OPTION_LABEL_MAX, { each: true, message: '42269' })
    @Matches(ONE_LINE, { each: true, message: '42269' })
    Options?: string[];

    /** an election of the persons authorised to represent the association (Zakon o udrugama čl. 27: a filing within 60 days) */
    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42269' })
    Represents?: number;
}

/** What calling a session of this body would be (the preview): nothing is written. */
export class SessionPreviewDto {
    @IsIn(BODIES, { message: '42269' })
    Body!: string;
}

/** Calling a session (the invitation): the body, the title, regular or not, the place, the start, online or not, the agenda. */
export class SessionCreateDto {
    @IsIn(BODIES, { message: '42269' })
    Body!: string;

    @Transform(trim) @IsString({ message: '42269' }) @MinLength(3, { message: '42269' }) @MaxLength(200, { message: '42269' }) @Matches(ONE_LINE, { message: '42269' })
    Title!: string;

    @Transform(bit) @IsIn([0, 1], { message: '42269' })
    Regular!: number;

    @Transform(trim) @IsString({ message: '42269' }) @MinLength(2, { message: '42269' }) @MaxLength(200, { message: '42269' }) @Matches(ONE_LINE, { message: '42269' })
    Place!: string;

    @Matches(INSTANT, { message: '42269' })
    StartsAt!: string;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42269' })
    Remote?: number;

    @IsOptional() @Transform(trim) @IsString({ message: '42269' }) @MaxLength(300, { message: '42269' }) @Matches(/^(https:\/\/[^\s]{4,}|)$/, { message: '42269' })
    OnlineUrl?: string;

    @IsArray({ message: '42269' }) @ArrayMinSize(1, { message: '42269' }) @ArrayMaxSize(AGENDA_MAX, { message: '42269' })
    @ValidateNested({ each: true }) @Type(() => SessionItemDto)
    Items!: SessionItemDto[];

    /** a postponed session this one repeats (118297 otherwise) */
    @IsOptional() @Type(() => Number) @IsInt({ message: '42269' }) @Min(0, { message: '42269' })
    RepeatOf?: number;
}

export class SessionOfficerDto {
    @IsOptional() @Type(() => Number) @IsInt({ message: '42270' }) @Min(1, { message: '42270' })
    MemberID?: number;

    @IsOptional() @Transform(trim) @IsString({ message: '42270' }) @MinLength(2, { message: '42270' }) @MaxLength(100, { message: '42270' }) @Matches(ONE_LINE, { message: '42270' })
    Name?: string;
}
export class SessionOfficersDto {
    @ValidateNested() @Type(() => SessionOfficerDto)
    Chair!: SessionOfficerDto;

    @ValidateNested() @Type(() => SessionOfficerDto)
    Recorder!: SessionOfficerDto;

    @IsOptional() @ValidateNested() @Type(() => SessionOfficerDto)
    Verifier1?: SessionOfficerDto;

    @IsOptional() @ValidateNested() @Type(() => SessionOfficerDto)
    Verifier2?: SessionOfficerDto;
}

/** The desk marks a member in or out by hand (a card goes through SessionCardDto). */
export class SessionAttendDto {
    @Type(() => Number) @IsInt({ message: '42271' }) @Min(1, { message: '42271' })
    MemberID!: number;

    @IsOptional() @IsIn(['room', 'online'], { message: '42271' })
    Via?: string;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42271' })
    Paper?: number;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42271' })
    In?: number;
}

/** A member's card read at the door (task 78's code: the app's changing one or a printed card's). */
export class SessionCardDto {
    @Transform(trim) @IsString({ message: '42272' }) @MinLength(10, { message: '42272' }) @MaxLength(300, { message: '42272' })
    Code!: string;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42271' })
    Paper?: number;
}

/** The member (or a full guardian) joining online, or leaving. */
export class SessionJoinDto {
    @Type(() => Number) @IsInt({ message: '42271' }) @Min(1, { message: '42271' })
    MemberID!: number;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42271' })
    In?: number;
}

/** A round: the item, its minutes, why (the first, a tie repeated, a round with no result put again) and a repeat's candidates. */
export class SessionRoundDto {
    @Type(() => Number) @IsInt({ message: '42273' }) @Min(1, { message: '42273' })
    ItemID!: number;

    @Type(() => Number) @IsInt({ message: '42273' }) @Min(ROUND_MINUTES.min, { message: '42273' }) @Max(ROUND_MINUTES.max, { message: '42273' })
    Minutes!: number;

    @IsOptional() @IsIn(ROUND_REASONS, { message: '42273' })
    Reason?: string;

    @IsOptional() @IsArray({ message: '42273' }) @ArrayMaxSize(OPTIONS_MAX, { message: '42273' })
    @IsString({ each: true, message: '42273' }) @MaxLength(OPTION_LABEL_MAX, { each: true, message: '42273' })
    Options?: string[];

    @IsOptional() @Type(() => Number) @IsInt({ message: '42273' }) @Min(1, { message: '42273' }) @Max(OPTIONS_MAX, { message: '42273' })
    Seats?: number;
}

export class PaperPickDto {
    @Type(() => Number) @IsInt({ message: '42274' }) @Min(1, { message: '42274' })
    OptionID!: number;

    @Type(() => Number) @IsInt({ message: '42274' }) @Min(0, { message: '42274' }) @Max(PAPER_MAX, { message: '42274' })
    Votes!: number;
}
/** A SECRET round's paper: the box counted at the desk, typed by one person and again by another (the proc compares them). */
export class SessionPaperTotalsDto {
    @IsIn(PROPOSAL_KINDS, { message: '42274' })
    Kind!: string;

    @Type(() => Number) @IsInt({ message: '42274' }) @Min(1, { message: '42274' })
    ProposalID!: number;

    @Type(() => Number) @IsInt({ message: '42274' }) @Min(0, { message: '42274' }) @Max(PAPER_MAX, { message: '42274' })
    Ballots!: number;

    @Type(() => Number) @IsInt({ message: '42274' }) @Min(0, { message: '42274' }) @Max(PAPER_MAX, { message: '42274' })
    Invalid!: number;

    @Type(() => Number) @IsInt({ message: '42274' }) @Min(0, { message: '42274' }) @Max(PAPER_MAX, { message: '42274' })
    Abstain!: number;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42274' }) @Min(0, { message: '42274' }) @Max(PAPER_MAX, { message: '42274' })
    For?: number;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42274' }) @Min(0, { message: '42274' }) @Max(PAPER_MAX, { message: '42274' })
    Against?: number;

    @IsOptional() @IsArray({ message: '42274' }) @ArrayMaxSize(OPTIONS_MAX, { message: '42274' })
    @ValidateNested({ each: true }) @Type(() => PaperPickDto)
    Picks?: PaperPickDto[];
}

/** A proxy (multipart: these fields beside the file of the signed paper). */
export class SessionProxyDto {
    @Type(() => Number) @IsInt({ message: '42275' }) @Min(1, { message: '42275' })
    Principal!: number;

    @Type(() => Number) @IsInt({ message: '42275' }) @Min(1, { message: '42275' })
    Holder!: number;
}

export class SessionMinutesDto {
    @IsString({ message: '42276' }) @MinLength(MINUTES_TEXT.min, { message: '42276' }) @MaxLength(MINUTES_TEXT.max, { message: '42276' })
    Text!: string;
}

export class SessionFilingDoneDto {
    @IsOptional() @Matches(DAY, { message: '42277' })
    DoneOn?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42277' }) @MaxLength(300, { message: '42277' })
    Note?: string;
}

export class SessionPostponeDto {
    @Transform(trim) @IsString({ message: '42277' }) @MinLength(3, { message: '42277' }) @MaxLength(300, { message: '42277' })
    Reason!: string;
}
