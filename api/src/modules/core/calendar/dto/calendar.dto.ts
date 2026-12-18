import { Transform, Type } from 'class-transformer';
import {
    ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateIf,
} from 'class-validator';

import { EVENT_KINDS, EVENT_SCOPES, MAX_DEADLINE_HOURS, MAX_MEET_MINUTES } from '../calendarRules';

/**
 * The calendar's DTOs (task 16). Codes 42131-42135 (errorCode.service.ts). No id here reaches another club's data: an
 * event names its club in its own row, a group and a place are checked against the event's club by the procs
 * (EventDataCheck), and every proc asks EventWriteCheck / ClubAccessGet / MemberAccessCheck with the token's user.
 * The times are ZAGREB'S WALL CLOCK, 'YYYY-MM-DD HH:MM' (no zone): calendarRules.ts checkEventTimes checks them in the
 * controller first (117705 / 117706), the procs again.
 */
const DAY = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const LOCAL = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])[ T]([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const blankToUndefined = ({ value }: { value: unknown }): unknown => (typeof value === 'string' && value.trim() === '' ? undefined : value);
const bit = ({ value }: { value: unknown }): unknown => (value === true || value === 'true' || value === 1 || value === '1' ? 1 : value === false || value === 'false' || value === 0 || value === '0' ? 0 : value);

/** One event or series, as the form sends it (a new one; a change with scope 'following' or 'all'). */
export class EventDataDto {
    @IsIn(EVENT_KINDS as unknown as string[], { message: '42131' })
    Kind!: string;

    /** '' = the kind's word and the groups ("Trening U11"). */
    @IsOptional() @Transform(trim) @IsString({ message: '42131' }) @MaxLength(120, { message: '42131' })
    Title?: string;

    @IsArray({ message: '42131' }) @ArrayMinSize(1, { message: '42131' }) @ArrayMaxSize(20, { message: '42131' })
    @Type(() => Number) @IsInt({ each: true, message: '42131' }) @Min(1, { each: true, message: '42131' })
    GroupIDs!: number[];

    /** A place of the club's list; null / absent = typed (PlaceText) or none. */
    @IsOptional() @Type(() => Number) @IsInt({ message: '42131' }) @Min(0, { message: '42131' })
    PlaceID?: number | null;

    @IsOptional() @Transform(trim) @IsString({ message: '42131' }) @MaxLength(120, { message: '42131' })
    PlaceText?: string;

    /** Zagreb's wall clock of the first occurrence: 'YYYY-MM-DD HH:MM'. */
    @Matches(LOCAL, { message: '42131' })
    StartLocal!: string;

    @Matches(LOCAL, { message: '42131' })
    EndLocal!: string;

    /** Okupljanje: minutes before the start (0 / absent = none). */
    @IsOptional() @Type(() => Number) @IsInt({ message: '42131' }) @Min(0, { message: '42131' }) @Max(MAX_MEET_MINUTES, { message: '42131' })
    MeetMinutes?: number | null;

    /** 0 = once; else weekly on these days: bit 0 Monday ... bit 6 Sunday. */
    @IsOptional() @Type(() => Number) @IsInt({ message: '42131' }) @Min(0, { message: '42131' }) @Max(127, { message: '42131' })
    RepeatDays?: number;

    @ValidateIf((o: EventDataDto) => !!o.RepeatDays) @Matches(DAY, { message: '42131' })
    RepeatUntil?: string | null;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42131' })
    RsvpOn?: number;

    /** Hours before the start that answers close (0 = at the start). */
    @IsOptional() @Type(() => Number) @IsInt({ message: '42131' }) @Min(0, { message: '42131' }) @Max(MAX_DEADLINE_HOURS, { message: '42131' })
    RsvpDeadlineHours?: number;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42131' })
    RsvpReasonNeeded?: number;

    @IsOptional() @Transform(trim) @IsString({ message: '42131' }) @MaxLength(1000, { message: '42131' })
    Note?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42131' }) @MaxLength(120, { message: '42131' })
    Opponent?: string;
}

/** A change: the scope, the occurrence it starts from, and the data (for 'one' only the time, place and note count). */
export class EventUpdateDto extends EventDataDto {
    @IsIn(EVENT_SCOPES as unknown as string[], { message: '42133' })
    Scope!: string;

    /** The occurrence's ORIGINAL day, for 'one' and 'following'. */
    @ValidateIf((o: EventUpdateDto) => o.Scope !== 'all') @Matches(DAY, { message: '42133' })
    Date?: string;
}

export class EventCancelDto {
    @IsIn(EVENT_SCOPES as unknown as string[], { message: '42133' })
    Scope!: string;

    @ValidateIf((o: EventCancelDto) => o.Scope !== 'all') @Matches(DAY, { message: '42133' })
    Date?: string;

    /** "Teren pod vodom" -- what the group reads. */
    @Transform(trim) @IsString({ message: '42135' }) @MinLength(2, { message: '42135' }) @MaxLength(200, { message: '42135' })
    Reason!: string;
}

export class EventRestoreDto {
    @IsIn(['one', 'all'], { message: '42133' })
    Scope!: string;

    @ValidateIf((o: EventRestoreDto) => o.Scope === 'one') @Matches(DAY, { message: '42133' })
    Date?: string;
}

export class EventReplyDto {
    /** The occurrence's ORIGINAL day. */
    @Matches(DAY, { message: '42134' })
    Date!: string;

    @Type(() => Number) @IsInt({ message: '42134' }) @Min(1, { message: '42134' })
    MemberID!: number;

    @IsIn(['yes', 'no'], { message: '42134' })
    Answer!: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42134' }) @MaxLength(300, { message: '42134' })
    Reason?: string;
}

export class EventIdParam {
    @Type(() => Number) @IsInt({ message: '42132' }) @Min(1, { message: '42132' })
    EventID!: number;
}

export class GroupIdParamEvents {
    @Type(() => Number) @IsInt({ message: '42132' }) @Min(1, { message: '42132' })
    GroupID!: number;
}

export class EventDayQuery {
    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42132' })
    Date?: string;
}

export class EventsRangeQuery {
    @Matches(DAY, { message: '42132' })
    From!: string;

    @Matches(DAY, { message: '42132' })
    To!: string;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42132' })
    Mine?: number;

    @IsOptional() @Transform(blankToUndefined) @Type(() => Number) @IsInt({ message: '42132' }) @Min(0, { message: '42132' })
    GroupID?: number;

    @IsOptional() @Transform(blankToUndefined) @Type(() => Number) @IsInt({ message: '42132' }) @Min(0, { message: '42132' })
    PlaceID?: number;
}

export class EventsMineQuery {
    @Matches(DAY, { message: '42132' })
    From!: string;

    @Matches(DAY, { message: '42132' })
    To!: string;
}
