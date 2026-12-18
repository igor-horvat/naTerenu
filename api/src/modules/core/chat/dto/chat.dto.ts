import { Transform, Type } from 'class-transformer';
import {
    ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, MaxLength, Min, MinLength,
} from 'class-validator';

import {
    CONCERN_MAX, CONCERN_MIN, HANDLE_NOTE_MAX, HANDLE_NOTE_MIN, KEPT_REASON_MAX, KEPT_REASON_MIN, MAX_BODY, MAX_PICKED, POLL_MAX_OPTIONS,
    POLL_OPTION_MAX, REACTIONS, REPORT_NOTE_MAX, REPORT_REASONS, TITLE_MAX, TITLE_MIN,
} from '../chatRules';

/**
 * The chat's DTOs (task 18). Codes 42141-42149 (errorCode.service.ts). No id here lets anybody in: every proc asks
 * ConversationAccessCheck (or ChatStandingGet / ChatSafeguardingWho) with the token's user. A text is checked here as
 * PLAIN TEXT and then encrypted by the controller; nothing in a DTO is ever logged.
 */
const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const blankToUndefined = ({ value }: { value: unknown }): unknown => (typeof value === 'string' && value.trim() === '' ? undefined : value);
const bit = ({ value }: { value: unknown }): unknown => (value === true || value === 'true' || value === 1 || value === '1' ? 1 : value === false || value === 'false' || value === 0 || value === '0' ? 0 : value);
const INSTANT = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,3})?)?Z$/;
/** "1,2,3" or [1, 2, 3] -> [1, 2, 3] (a multipart form sends a string). */
const ids = ({ value }: { value: unknown }): unknown => {
    if (Array.isArray(value)) return value.map(Number);
    if (typeof value === 'string') return value.split(',').map((x) => x.trim()).filter((x) => x !== '').map(Number);
    return value;
};

export class ConversationIdParam {
    @Type(() => Number) @IsInt({ message: '42148' }) @Min(1, { message: '42148' })
    ConversationID!: number;
}
export class MessageIdParam {
    @Type(() => Number) @IsInt({ message: '42148' }) @Min(1, { message: '42148' })
    MessageID!: number;
}
export class PhotoIdParam {
    @Type(() => Number) @IsInt({ message: '42148' }) @Min(1, { message: '42148' })
    PhotoID!: number;
}
export class PollIdParam {
    @Type(() => Number) @IsInt({ message: '42148' }) @Min(1, { message: '42148' })
    PollID!: number;
}
export class ReportIdParam {
    @Type(() => Number) @IsInt({ message: '42148' }) @Min(1, { message: '42148' })
    ReportID!: number;
}
export class ReportPhotoParam {
    @Type(() => Number) @IsInt({ message: '42148' }) @Min(1, { message: '42148' })
    ReportID!: number;

    @Type(() => Number) @IsInt({ message: '42148' }) @Min(1, { message: '42148' })
    PhotoID!: number;
}
export class KeptIdParam {
    @Type(() => Number) @IsInt({ message: '42148' }) @Min(1, { message: '42148' })
    KeptID!: number;
}
export class KeptPhotoParam {
    @Type(() => Number) @IsInt({ message: '42148' }) @Min(1, { message: '42148' })
    KeptID!: number;

    @Type(() => Number) @IsInt({ message: '42148' }) @Min(1, { message: '42148' })
    PhotoID!: number;
}
export class ConcernIdParam {
    @Type(() => Number) @IsInt({ message: '42148' }) @Min(1, { message: '42148' })
    ConcernID!: number;
}
export class GroupIdParam {
    @Type(() => Number) @IsInt({ message: '42148' }) @Min(1, { message: '42148' })
    GroupID!: number;
}

/** GET /chat/conversations?ClubID= : one club's ("Klub" mode, the filter) or every club's. */
export class ConversationsQuery {
    @IsOptional() @Transform(blankToUndefined) @Type(() => Number) @IsInt({ message: '42148' }) @Min(0, { message: '42148' })
    ClubID?: number;
}

/** A page of a conversation: newest first, before a message id (0 / none = the newest). */
export class MessagePageQuery {
    @IsOptional() @Transform(blankToUndefined) @Type(() => Number) @IsInt({ message: '42148' }) @Min(0, { message: '42148' })
    BeforeID?: number;

    @IsOptional() @Transform(blankToUndefined) @Type(() => Number) @IsInt({ message: '42148' }) @Min(1, { message: '42148' })
    Limit?: number;
}

export class SendMessageDto {
    @Transform(trim) @IsString({ message: '42141' }) @MinLength(1, { message: '42141' }) @MaxLength(MAX_BODY, { message: '42141' })
    Body!: string;

    @IsOptional() @Transform(blankToUndefined) @Type(() => Number) @IsInt({ message: '42141' }) @Min(0, { message: '42141' })
    ReplyToMessageID?: number;
}

/** The fields of the multipart form beside `files`. */
export class SendPhotosDto {
    @IsOptional() @Transform(trim) @IsString({ message: '42141' }) @MaxLength(MAX_BODY, { message: '42141' })
    Caption?: string;

    @IsOptional() @Transform(blankToUndefined) @Type(() => Number) @IsInt({ message: '42141' }) @Min(0, { message: '42141' })
    ReplyToMessageID?: number;
}

export class CreatePollDto {
    @Transform(trim) @IsString({ message: '42142' }) @MinLength(1, { message: '42142' }) @MaxLength(300, { message: '42142' })
    Question!: string;

    @IsArray({ message: '42142' }) @ArrayMinSize(2, { message: '42142' }) @ArrayMaxSize(POLL_MAX_OPTIONS, { message: '42142' })
    @IsString({ each: true, message: '42142' }) @MaxLength(POLL_OPTION_MAX, { each: true, message: '42142' })
    Options!: string[];

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42142' })
    IsMultiple?: number;

    /** UTC instant ('…Z'); none = open until its maker closes it. */
    @IsOptional() @Transform(blankToUndefined) @Matches(INSTANT, { message: '42142' })
    CloseAt?: string;
}

export class PollVoteDto {
    @IsArray({ message: '42142' }) @ArrayMaxSize(POLL_MAX_OPTIONS, { message: '42142' })
    @Type(() => Number) @IsInt({ each: true, message: '42142' }) @Min(1, { each: true, message: '42142' })
    OptionIDs!: number[];
}

export class ReactionDto {
    /** One of the offered reactions; '' takes mine back. */
    @IsString({ message: '42143' }) @IsIn(['', ...REACTIONS], { message: '42143' })
    Emoji!: string;
}

export class DeleteMessageQuery {
    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42148' })
    ForEveryone?: number;
}

export class ReadMarkDto {
    @Type(() => Number) @IsInt({ message: '42148' }) @Min(1, { message: '42148' })
    MessageID!: number;
}

export class MuteDto {
    @Transform(bit) @IsIn([0, 1], { message: '42148' })
    Muted!: number;
}

/** "Nova poruka": a private chat with one person of a club. */
export class DirectDto {
    @Type(() => Number) @IsInt({ message: '42144' }) @Min(1, { message: '42144' })
    ClubID!: number;

    @Type(() => Number) @IsInt({ message: '42144' }) @Min(1, { message: '42144' })
    UserID!: number;
}

/** "Novi razgovor" (staff): a name and the people picked. */
export class CustomConversationDto {
    @Type(() => Number) @IsInt({ message: '42144' }) @Min(1, { message: '42144' })
    ClubID!: number;

    @Transform(trim) @IsString({ message: '42144' }) @MinLength(TITLE_MIN, { message: '42144' }) @MaxLength(TITLE_MAX, { message: '42144' })
    Title!: string;

    @Transform(ids) @IsArray({ message: '42144' }) @ArrayMinSize(1, { message: '42144' }) @ArrayMaxSize(MAX_PICKED, { message: '42144' })
    @IsInt({ each: true, message: '42144' }) @Min(1, { each: true, message: '42144' })
    MemberIDs!: number[];
}

export class ConversationMembersDto {
    @IsOptional() @Transform(ids) @IsArray({ message: '42144' }) @ArrayMaxSize(MAX_PICKED, { message: '42144' })
    @IsInt({ each: true, message: '42144' }) @Min(1, { each: true, message: '42144' })
    Add?: number[];

    @IsOptional() @Transform(ids) @IsArray({ message: '42144' }) @ArrayMaxSize(MAX_PICKED, { message: '42144' })
    @IsInt({ each: true, message: '42144' }) @Min(1, { each: true, message: '42144' })
    Remove?: number[];
}

export class RenameDto {
    @Transform(trim) @IsString({ message: '42144' }) @MinLength(TITLE_MIN, { message: '42144' }) @MaxLength(TITLE_MAX, { message: '42144' })
    Title!: string;
}

/** "Poruka igraču i roditeljima". */
export class ForMemberDto {
    @Type(() => Number) @IsInt({ message: '42144' }) @Min(1, { message: '42144' })
    MemberID!: number;
}

export class PeopleQuery {
    @Type(() => Number) @IsInt({ message: '42144' }) @Min(1, { message: '42144' })
    ClubID!: number;
}

/** RULE 7: report a message. */
export class ReportDto {
    @IsIn(REPORT_REASONS as unknown as string[], { message: '42145' })
    Reason!: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42145' }) @MaxLength(REPORT_NOTE_MAX, { message: '42145' })
    Note?: string;
}

/** Handling a report or a concern: what was done. */
export class HandleDto {
    @Transform(trim) @IsString({ message: '42145' }) @MinLength(HANDLE_NOTE_MIN, { message: '42145' }) @MaxLength(HANDLE_NOTE_MAX, { message: '42145' })
    Note!: string;
}

/** RULE 8: why the safeguarding contact opens a kept copy (logged with it). */
export class KeptOpenDto {
    @Transform(trim) @IsString({ message: '42147' }) @MinLength(KEPT_REASON_MIN, { message: '42147' }) @MaxLength(KEPT_REASON_MAX, { message: '42147' })
    Reason!: string;
}

/** RULE 10: a concern. */
export class ConcernDto {
    @Type(() => Number) @IsInt({ message: '42146' }) @Min(1, { message: '42146' })
    ClubID!: number;

    @Transform(trim) @IsString({ message: '42146' }) @MinLength(CONCERN_MIN, { message: '42146' }) @MaxLength(CONCERN_MAX, { message: '42146' })
    Text!: string;
}

export class SafeguardingQuery {
    @Type(() => Number) @IsInt({ message: '42148' }) @Min(1, { message: '42148' })
    ClubID!: number;
}

export class ParentsChatDto {
    @Transform(bit) @IsIn([0, 1], { message: '42149' })
    On!: number;
}
