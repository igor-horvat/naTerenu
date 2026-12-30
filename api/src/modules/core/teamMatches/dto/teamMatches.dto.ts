import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateIf, ValidateNested } from 'class-validator';

import { EVENT_KINDS, LIMITS, LINEUP_SHOW, PERIOD_LIMITS, STATS_MIN_AGE_DEFAULT, STATS_MIN_AGE_MAX, VENUES } from '../teamMatchRules';

/**
 * A team's matches' DTOs (task 79). Codes 42247-42254 (errorCode.service.ts). No id here reaches another club's data: the procs check
 * the event, the match and the members against their club with the token's user (TeamMatchAccessGet). The ranges are the procs' too
 * (118197-118216): the DTO only keeps out what is not a value. Days 'YYYY-MM-DD'; a tap's time an instant in UTC.
 */
const DAY = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const INSTANT = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d{1,3})?Z$/;
const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const bit = ({ value }: { value: unknown }): unknown => (value === true || value === 'true' || value === 1 || value === '1' ? 1 : value === false || value === 'false' || value === 0 || value === '0' ? 0 : value);

export class TeamMatchIdParam {
    @Type(() => Number) @IsInt({ message: '42253' }) @Min(1, { message: '42253' })
    TeamMatchID!: number;
}

/** ?Date= the occurrence's ORIGINAL day (its RSVP's and its sheet's key). */
export class TeamMatchDayQuery {
    @Matches(DAY, { message: '42253' })
    Date!: string;
}

export class TeamMatchReportQuery {
    @Matches(DAY, { message: '42253' })
    Date!: string;

    @IsOptional() @IsIn(['hr', 'en'], { message: '42253' })
    Lang?: 'hr' | 'en';
}

export class TeamMatchesQuery {
    @Matches(DAY, { message: '42253' })
    From!: string;

    @Matches(DAY, { message: '42253' })
    To!: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42253' }) @Min(0, { message: '42253' })
    GroupID?: number;
}

export class TeamMatchStatsQuery {
    @Type(() => Number) @IsInt({ message: '42253' }) @Min(1, { message: '42253' })
    GroupID!: number;

    @IsOptional() @IsIn(['hr', 'en'], { message: '42253' })
    Lang?: 'hr' | 'en';
}

/** The match's own details: the venue, the competition, how it is played. */
export class TeamMatchSaveDto {
    @Matches(DAY, { message: '42247' })
    Date!: string;

    @IsOptional() @IsIn(VENUES as unknown as string[], { message: '42247' })
    Venue?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42247' }) @MaxLength(LIMITS.competitionMax, { message: '42247' })
    Competition?: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42247' }) @Min(PERIOD_LIMITS.countMin, { message: '42247' }) @Max(5, { message: '42247' })
    Periods?: number;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42247' }) @Min(0, { message: '42247' }) @Max(PERIOD_LIMITS.minutesMax, { message: '42247' })
    PeriodMinutes?: number;
}

/** The whole squad: the members picked (a member left out is taken off it). */
export class TeamMatchSquadDto {
    @Matches(DAY, { message: '42248' })
    Date!: string;

    @IsArray({ message: '42248' }) @ArrayMaxSize(LIMITS.squadMax, { message: '42248' })
    @Type(() => Number) @IsInt({ each: true, message: '42248' }) @Min(1, { each: true, message: '42248' })
    MemberIDs!: number[];
}

export class TeamMatchDayDto {
    @Matches(DAY, { message: '42248' })
    Date!: string;
}

export class TeamMatchLineLine {
    @Type(() => Number) @IsInt({ message: '42249' }) @Min(1, { message: '42249' })
    MemberID!: number;

    @Transform(bit) @IsIn([0, 1], { message: '42249' })
    Starter!: number;

    @IsOptional() @Transform(trim) @IsString({ message: '42249' }) @MaxLength(4, { message: '42249' })
    Position?: string;

    @IsOptional() @ValidateIf((o: TeamMatchLineLine) => o.ShirtNo !== null) @Type(() => Number) @IsInt({ message: '42249' }) @Min(0, { message: '42249' }) @Max(99, { message: '42249' })
    ShirtNo?: number | null;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42249' })
    Captain?: number;
}

/** The whole lineup and when the players see it. */
export class TeamMatchLineupDto {
    @Matches(DAY, { message: '42249' })
    Date!: string;

    @IsArray({ message: '42249' }) @ArrayMaxSize(LIMITS.squadMax, { message: '42249' })
    @ValidateNested({ each: true }) @Type(() => TeamMatchLineLine)
    Lines!: TeamMatchLineLine[];

    @IsIn(LINEUP_SHOW as unknown as string[], { message: '42249' })
    LineupShow!: string;
}

export class TeamMatchTapDto {
    @IsString({ message: '42250' }) @Matches(/^[0-9A-Za-z-]{8,36}$/, { message: '42250' })
    ClientID!: string;

    @IsIn(EVENT_KINDS as unknown as string[], { message: '42250' })
    Kind!: string;

    @IsOptional() @IsIn(['us', 'them'], { message: '42250' })
    Side?: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42250' }) @Min(0, { message: '42250' }) @Max(20, { message: '42250' })
    Period?: number;

    @IsOptional() @ValidateIf((o: TeamMatchTapDto) => o.Minute !== null) @Type(() => Number) @IsInt({ message: '42250' }) @Min(0, { message: '42250' }) @Max(LIMITS.minuteMax, { message: '42250' })
    Minute?: number | null;

    @IsOptional() @ValidateIf((o: TeamMatchTapDto) => o.MemberID !== null) @Type(() => Number) @IsInt({ message: '42250' }) @Min(1, { message: '42250' })
    MemberID?: number | null;

    @IsOptional() @ValidateIf((o: TeamMatchTapDto) => o.InMemberID !== null) @Type(() => Number) @IsInt({ message: '42250' }) @Min(1, { message: '42250' })
    InMemberID?: number | null;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42250' }) @Min(1, { message: '42250' }) @Max(LIMITS.pointsMax, { message: '42250' })
    Points?: number;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42250' })
    OwnGoal?: number;

    @IsOptional() @ValidateIf((o: TeamMatchTapDto) => o.UndoesClientID !== null) @IsString({ message: '42250' }) @Matches(/^[0-9A-Za-z-]{8,36}$/, { message: '42250' })
    UndoesClientID?: string | null;

    @IsOptional() @Matches(INSTANT, { message: '42250' })
    TappedAt?: string;
}

/** Taps of the match as it is played: one, or every tap the phone kept with no signal, in tap order. */
export class TeamMatchTapsDto {
    @Matches(DAY, { message: '42250' })
    Date!: string;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42250' })
    TakeOver?: number;

    @IsArray({ message: '42250' }) @ArrayMaxSize(LIMITS.eventsMax, { message: '42250' })
    @ValidateNested({ each: true }) @Type(() => TeamMatchTapDto)
    Taps!: TeamMatchTapDto[];
}

/** A result typed by hand (or Clear: back to the taps' score). */
export class TeamMatchResultDto {
    @Matches(DAY, { message: '42251' })
    Date!: string;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42251' })
    Clear?: number;

    @ValidateIf((o: TeamMatchResultDto) => o.Clear !== 1) @Type(() => Number) @IsInt({ message: '42251' }) @Min(0, { message: '42251' }) @Max(LIMITS.scoreMax, { message: '42251' })
    Our?: number;

    @ValidateIf((o: TeamMatchResultDto) => o.Clear !== 1) @Type(() => Number) @IsInt({ message: '42251' }) @Min(0, { message: '42251' }) @Max(LIMITS.scoreMax, { message: '42251' })
    Their?: number;

    @IsOptional() @Transform(trim) @IsString({ message: '42251' }) @MaxLength(60, { message: '42251' }) @Matches(/^[0-9: ]*$/, { message: '42251' })
    Text?: string;
}

/** A season's fixtures as a CSV's text (read by parseFixturesCsv here), for one team; Apply 0 = check only. */
export class TeamMatchImportDto {
    @Type(() => Number) @IsInt({ message: '42252' }) @Min(1, { message: '42252' })
    GroupID!: number;

    @IsString({ message: '42252' }) @MaxLength(LIMITS.csvBytesMax, { message: '42252' })
    Csv!: string;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42252' })
    Apply?: number;
}

export class TeamMatchSettingsDto {
    @Type(() => Number) @IsInt({ message: '42254' }) @Min(STATS_MIN_AGE_DEFAULT, { message: '42254' }) @Max(STATS_MIN_AGE_MAX, { message: '42254' })
    StatsMinAge!: number;
}

