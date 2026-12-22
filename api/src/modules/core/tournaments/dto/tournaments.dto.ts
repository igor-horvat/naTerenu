import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';

import { DRAW_FORMATS, EVENT_KINDS, LIMITS, TOURNAMENT_STATUSES } from '../tournamentRules';

/**
 * The tournaments' DTOs (task 74). Codes 42230-42236 (errorCode.service.ts). No id here reaches another club's data: a tournament, an
 * event, an entry and a match are checked against their club by the procs, and every proc asks TournamentAccessGet / MemberAccessCheck
 * with the token's user. The values' ranges are the procs' too (118126, 118129, 118141, 118149): the DTO only keeps out what is not a
 * value. Times are ZAGREB'S WALL CLOCK, 'YYYY-MM-DD HH:MM'; days 'YYYY-MM-DD'.
 */
const DAY = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const LOCAL = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])[ T]([01]\d|2[0-3]):[0-5]\d(:00)?$/;
const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const bit = ({ value }: { value: unknown }): unknown => (value === true || value === 'true' || value === 1 || value === '1' ? 1 : value === false || value === 'false' || value === 0 || value === '0' ? 0 : value);
const emptyNull = ({ value }: { value: unknown }): unknown => (value === '' ? null : value);

export class TournamentIdParam {
    @Type(() => Number) @IsInt({ message: '42230' }) @Min(1, { message: '42230' })
    TournamentID!: number;
}

export class TournamentEventIdParam {
    @Type(() => Number) @IsInt({ message: '42230' }) @Min(1, { message: '42230' })
    TournamentEventID!: number;
}

export class TournamentEntryIdParam {
    @Type(() => Number) @IsInt({ message: '42230' }) @Min(1, { message: '42230' })
    EntryID!: number;
}

export class TournamentMatchIdParam {
    @Type(() => Number) @IsInt({ message: '42230' }) @Min(1, { message: '42230' })
    MatchID!: number;
}

export class ClubTournamentParams {
    @Type(() => Number) @IsInt({ message: '42230' }) @Min(1, { message: '42230' })
    ClubID!: number;

    @Type(() => Number) @IsInt({ message: '42230' }) @Min(1, { message: '42230' })
    TournamentID!: number;
}

export class TournamentEventParams {
    @Type(() => Number) @IsInt({ message: '42230' }) @Min(1, { message: '42230' })
    TournamentID!: number;

    @Type(() => Number) @IsInt({ message: '42230' }) @Min(1, { message: '42230' })
    TournamentEventID!: number;
}

/** A tournament, new (POST) or changed (PUT): the president or the secretary. */
export class TournamentSaveDto {
    @Type(() => Number) @IsInt({ message: '42231' }) @Min(1, { message: '42231' })
    SectionID!: number;

    @Transform(trim) @IsString({ message: '42231' }) @MaxLength(LIMITS.nameMax, { message: '42231' })
    Name!: string;

    @IsString({ message: '42231' }) @Matches(DAY, { message: '42231' })
    StartDate!: string;

    @IsString({ message: '42231' }) @Matches(DAY, { message: '42231' })
    EndDate!: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42231' }) @Min(0, { message: '42231' }) @Max(1000, { message: '42231' })
    MatchMinutes?: number;

    @IsOptional() @Transform(trim) @IsString({ message: '42231' }) @MaxLength(LIMITS.noteMax, { message: '42231' })
    Note?: string;

    @IsOptional() @IsIn([...TOURNAMENT_STATUSES], { message: '42231' })
    Status?: string;
}

/** An event of a tournament, new (POST) or changed (PUT). */
export class TournamentEventSaveDto {
    @Transform(trim) @IsString({ message: '42232' }) @MaxLength(LIMITS.eventNameMax, { message: '42232' })
    Name!: string;

    @IsIn([...EVENT_KINDS], { message: '42232' })
    Kind!: string;

    @IsIn(['all', 'groups'], { message: '42232' })
    JoinScope!: string;

    @IsOptional() @IsArray({ message: '42232' }) @ArrayMaxSize(LIMITS.groupIDsMax, { message: '42232' })
    @Type(() => Number) @IsInt({ each: true, message: '42232' }) @Min(1, { each: true, message: '42232' })
    GroupIDs?: number[];

    @IsOptional() @Transform(emptyNull) @IsString({ message: '42232' }) @Matches(DAY, { message: '42232' })
    BornFrom?: string | null;

    @IsOptional() @Transform(emptyNull) @IsString({ message: '42232' }) @Matches(DAY, { message: '42232' })
    BornTo?: string | null;

    @Type(() => Number) @IsInt({ message: '42232' }) @Min(0, { message: '42232' }) @Max(255, { message: '42232' })
    MaxEntries!: number;

    @IsString({ message: '42232' }) @Matches(DAY, { message: '42232' })
    EntryDeadline!: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42232' }) @Min(0, { message: '42232' }) @Max(10000000, { message: '42232' })
    FeeCents?: number;

    @IsIn([...DRAW_FORMATS], { message: '42232' })
    Format!: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42232' }) @Min(0, { message: '42232' }) @Max(255, { message: '42232' })
    GroupCount?: number;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42232' }) @Min(0, { message: '42232' }) @Max(255, { message: '42232' })
    Advance?: number;
}

/** Entries open again, close now, or the event is cancelled (its fees go back). */
export class TournamentEventStatusDto {
    @IsIn(['open', 'closed', 'cancelled'], { message: '42236' })
    Status!: string;
}

/**
 * Prijavi se / Prijavi dijete: MemberID my own record or my child's; doubles a PartnerMemberID. The board enters any member, a guest
 * by name (GuestName with MemberID 0), a guest partner (PartnerGuestName).
 */
export class TournamentEnterDto {
    @IsOptional() @Type(() => Number) @IsInt({ message: '42233' }) @Min(0, { message: '42233' })
    MemberID?: number;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42233' }) @Min(0, { message: '42233' })
    PartnerMemberID?: number;

    @IsOptional() @Transform(trim) @IsString({ message: '42233' }) @MaxLength(101, { message: '42233' })
    GuestName?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42233' }) @MaxLength(101, { message: '42233' })
    PartnerGuestName?: string;
}

/** The doubles partner's answer: Igram (1) or Ne mogu (0). */
export class TournamentPartnerAnswerDto {
    @Transform(bit) @IsIn([0, 1], { message: '42233' })
    Accept!: number;
}

/** Povuci prijavu: a player's own adult (no reason needed), or the board with a reason and, after the deadline, Waive (the fee back). */
export class TournamentWithdrawDto {
    @IsOptional() @Transform(trim) @IsString({ message: '42233' }) @MaxLength(200, { message: '42233' })
    Reason?: string;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42233' })
    Waive?: number;
}

export class TournamentSeedDto {
    @Type(() => Number) @IsInt({ message: '42234' }) @Min(1, { message: '42234' })
    EntryID!: number;

    @Type(() => Number) @IsInt({ message: '42234' }) @Min(1, { message: '42234' }) @Max(64, { message: '42234' })
    Seed!: number;
}

/** The seeds: by hand (Seeds) or the first Count from a ladder of the club (LadderID). */
export class TournamentSeedsDto {
    @IsOptional() @IsArray({ message: '42234' }) @ArrayMaxSize(32, { message: '42234' })
    @ValidateNested({ each: true }) @Type(() => TournamentSeedDto)
    Seeds?: TournamentSeedDto[];

    @IsOptional() @Type(() => Number) @IsInt({ message: '42234' }) @Min(0, { message: '42234' })
    LadderID?: number;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42234' }) @Min(0, { message: '42234' }) @Max(32, { message: '42234' })
    Count?: number;
}

/**
 * A match on the order of play: a court (PlaceID; 0 = a time only) and its start, or StartLocal null to take it off. NotBefore 1 =
 * "ne prije 10:00". CancelBookings 1: the members' bookings on that court then are cancelled first (the board saw them in the answer).
 */
export class TournamentScheduleDto {
    @IsOptional() @Type(() => Number) @IsInt({ message: '42235' }) @Min(0, { message: '42235' })
    PlaceID?: number;

    @IsOptional() @Transform(emptyNull) @IsString({ message: '42235' }) @Matches(LOCAL, { message: '42235' })
    StartLocal?: string | null;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42235' })
    NotBefore?: number;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42235' })
    CancelBookings?: number;
}

/** The order of play's day (the PDF; none = every day of the tournament). */
export class TournamentDayQuery {
    @IsOptional() @IsString({ message: '42236' }) @Matches(DAY, { message: '42236' })
    Day?: string;
}
