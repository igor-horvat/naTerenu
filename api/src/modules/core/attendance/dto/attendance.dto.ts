import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

import { ATTENDANCE_STATUSES, MAX_MARKS } from '../attendanceRules';

/**
 * Attendance's DTOs (task 17). Codes 42136-42139 (errorCode.service.ts). No id here reaches another club's data: the
 * event names its club, every proc asks AttendanceAccessCheck / ClubAccessGet / MemberAccessCheck with the token's user,
 * and a member or a coach is checked against the occurrence's list and the club's roles in the proc.
 */
const DAY = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
/** A tap's instant on the phone, UTC: '2026-11-12T17:05:03.123Z'. */
const INSTANT = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d{1,3})?Z$/;
const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const blankToUndefined = ({ value }: { value: unknown }): unknown => (typeof value === 'string' && value.trim() === '' ? undefined : value);
const bit = ({ value }: { value: unknown }): unknown => (value === true || value === 'true' || value === 1 || value === '1' ? 1 : value === false || value === 'false' || value === 0 || value === '0' ? 0 : value);

/** One tap: a player (MemberID) or a coach (CoachUserID), the status, and when it was tapped. */
export class AttendanceMarkDto {
    @IsOptional() @Type(() => Number) @IsInt({ message: '42136' }) @Min(1, { message: '42136' })
    MemberID?: number;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42136' }) @Min(1, { message: '42136' })
    CoachUserID?: number;

    @IsIn(ATTENDANCE_STATUSES as unknown as string[], { message: '42136' })
    Status!: string;

    /** Excused: why (pre-filled from "Ne dolazim"). */
    @IsOptional() @Transform(trim) @IsString({ message: '42136' }) @MaxLength(300, { message: '42136' })
    Reason?: string;

    /** 1 = a player from another group of the club, added to this sheet. */
    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42136' })
    Guest?: number;

    /** When the tap happened, on the phone (UTC, ISO with Z): a tap sent late from a phone that was offline keeps its time. */
    @IsOptional() @Matches(INSTANT, { message: '42136' })
    TappedAt?: string;

    /** How the mark was made (task 78; PLAN §4.23): 'tap' (the default: the coach's finger) or 'scan' (a member's card at
     *  check-in). "Svi prisutni" is the API's own 'all'. An older app sends neither. */
    @IsOptional() @IsIn(['tap', 'scan'], { message: '42136' })
    Via?: string;

    /** A scan of a card shown FROM THE PHONE'S COPY with no signal ('offline'; the code's F = O): kept with the mark. */
    @IsOptional() @IsIn(['', 'offline'], { message: '42136' })
    ScanMark?: string;
}

/** What a phone sends: one tap at once, or every tap it kept while offline, in the order they were tapped. */
export class AttendanceSaveDto {
    /** The occurrence's ORIGINAL day. */
    @Matches(DAY, { message: '42136' })
    Date!: string;

    /** "Svi prisutni" was tapped at this instant: every listed member without a mark becomes present (or excused from RSVP). */
    @IsOptional() @Matches(INSTANT, { message: '42136' })
    AllPresentAt?: string;

    @IsArray({ message: '42136' }) @ArrayMaxSize(MAX_MARKS, { message: '42136' })
    @ValidateNested({ each: true }) @Type(() => AttendanceMarkDto)
    Marks!: AttendanceMarkDto[];
}

export class AttendanceDayQuery {
    @Matches(DAY, { message: '42139' })
    Date!: string;
}

export class AttendanceGuestsQuery {
    @Matches(DAY, { message: '42138' })
    Date!: string;

    @Transform(trim) @IsString({ message: '42138' }) @MinLength(2, { message: '42138' }) @MaxLength(60, { message: '42138' })
    Q!: string;
}

export class AttendanceStatsQuery {
    @Matches(DAY, { message: '42137' })
    From!: string;

    @Matches(DAY, { message: '42137' })
    To!: string;

    @IsOptional() @Transform(blankToUndefined) @Type(() => Number) @IsInt({ message: '42137' }) @Min(0, { message: '42137' })
    GroupID?: number;
}

export class AttendanceExportQuery {
    @Type(() => Number) @IsInt({ message: '42137' }) @Min(1, { message: '42137' })
    GroupID!: number;

    @Matches(DAY, { message: '42137' })
    From!: string;

    @Matches(DAY, { message: '42137' })
    To!: string;
}
