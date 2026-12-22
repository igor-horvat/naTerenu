import { Transform, Type } from 'class-transformer';
import {
    ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateIf, ValidateNested,
} from 'class-validator';

import { SURFACES } from '../bookingRules';
import { BILLINGS, LATE_CANCELS, MAX_DUE_DAYS, MAX_HOUR_CENTS, MAX_LABEL, MAX_STOP_CENTS } from '../courtPriceRules';

/**
 * Courts and booking's DTOs (task 70; the prices task 71). Codes 42210-42218 (errorCode.service.ts). No id here reaches another club's data: a
 * court, a period, a block and a booking are checked against their club by the procs, and every proc asks ClubAccessGet /
 * MemberAccessCheck with the token's user. Times are ZAGREB'S WALL CLOCK, 'YYYY-MM-DD HH:MM'.
 */
const DAY = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const LOCAL = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])[ T]([01]\d|2[0-3]):[0-5]\d(:00)?$/;
const CLOCK = /^([01]\d|2[0-4]):[0-5]\d$/;
const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const bit = ({ value }: { value: unknown }): unknown => (value === true || value === 'true' || value === 1 || value === '1' ? 1 : value === false || value === 'false' || value === 0 || value === '0' ? 0 : value);

export class CourtIdParam {
    @Type(() => Number) @IsInt({ message: '42001' }) @Min(1, { message: '42001' })
    ClubID!: number;

    @Type(() => Number) @IsInt({ message: '42210' }) @Min(1, { message: '42210' })
    PlaceID!: number;
}

export class ClubPeriodIdParam {
    @Type(() => Number) @IsInt({ message: '42001' }) @Min(1, { message: '42001' })
    ClubID!: number;

    @Type(() => Number) @IsInt({ message: '42210' }) @Min(1, { message: '42210' })
    PeriodID!: number;
}

export class PeriodIdParam {
    @Type(() => Number) @IsInt({ message: '42210' }) @Min(1, { message: '42210' })
    PeriodID!: number;
}

export class BlockIdParam {
    @Type(() => Number) @IsInt({ message: '42210' }) @Min(1, { message: '42210' })
    BlockID!: number;
}

export class BookingIdParam {
    @Type(() => Number) @IsInt({ message: '42210' }) @Min(1, { message: '42210' })
    BookingID!: number;
}

/** A court: its name, surface, indoor, lights, bookable, active, the sections it serves. */
export class CourtSaveDto {
    @Transform(trim) @IsString({ message: '42212' }) @MinLength(1, { message: '42212' }) @MaxLength(100, { message: '42212' })
    Name!: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42212' }) @MaxLength(200, { message: '42212' })
    Address?: string;

    @IsOptional() @IsIn(['', ...SURFACES], { message: '42212' })
    Surface?: string;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42212' })
    Indoor?: number;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42212' })
    Lights?: number;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42212' })
    Bookable?: number;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42212' })
    Active?: number;

    @IsOptional() @IsArray({ message: '42212' }) @ArrayMaxSize(20, { message: '42212' })
    @Type(() => Number) @IsInt({ each: true, message: '42212' }) @Min(1, { each: true, message: '42212' })
    SectionIDs?: number[];
}

/** The club's booking rules (ranges: bookingRules.ts RULE_RANGES, the proc again: 118070). */
export class CourtRulesDto {
    @Type(() => Number) @IsInt({ message: '42213' }) @IsIn([30, 60], { message: '42213' })
    SlotMinutes!: number;

    @Type(() => Number) @IsInt({ message: '42213' }) @Min(30, { message: '42213' }) @Max(240, { message: '42213' })
    MinMinutes!: number;

    @Type(() => Number) @IsInt({ message: '42213' }) @Min(30, { message: '42213' }) @Max(480, { message: '42213' })
    MaxMinutes!: number;

    @Type(() => Number) @IsInt({ message: '42213' }) @Min(1, { message: '42213' }) @Max(90, { message: '42213' })
    DaysAhead!: number;

    @Type(() => Number) @IsInt({ message: '42213' }) @Min(1, { message: '42213' }) @Max(20, { message: '42213' })
    MaxOpen!: number;

    @Type(() => Number) @IsInt({ message: '42213' }) @Min(0, { message: '42213' }) @Max(168, { message: '42213' })
    CancelHours!: number;

    @Transform(bit) @IsIn([0, 1], { message: '42213' })
    MembersSeeNames!: number;
}

export class CourtHoursItem {
    @Type(() => Number) @IsInt({ message: '42211' }) @Min(0, { message: '42211' }) @Max(6, { message: '42211' })
    Weekday!: number;

    @Matches(CLOCK, { message: '42211' })
    OpensAt!: string;

    @Matches(CLOCK, { message: '42211' })
    ClosesAt!: string;
}

/** A period of opening hours: the club's (no PlaceID) or one court's own; the days not listed are closed. */
export class CourtPeriodDto {
    @IsOptional() @Type(() => Number) @IsInt({ message: '42210' }) @Min(0, { message: '42210' })
    PlaceID?: number;

    @Transform(trim) @IsString({ message: '42215' }) @MinLength(2, { message: '42215' }) @MaxLength(60, { message: '42215' })
    Name!: string;

    @Matches(DAY, { message: '42211' })
    FromDate!: string;

    @Matches(DAY, { message: '42211' })
    ToDate!: string;

    @IsArray({ message: '42211' }) @ArrayMaxSize(7, { message: '42211' })
    @ValidateNested({ each: true }) @Type(() => CourtHoursItem)
    Hours!: CourtHoursItem[];
}

/** The board's block: one court or every court (no PlaceID), once or weekly. */
export class CourtBlockDto {
    @IsOptional() @Type(() => Number) @IsInt({ message: '42210' }) @Min(0, { message: '42210' })
    PlaceID?: number;

    @Transform(trim) @IsString({ message: '42215' }) @MinLength(2, { message: '42215' }) @MaxLength(120, { message: '42215' })
    Reason!: string;

    @Matches(LOCAL, { message: '42211' })
    StartLocal!: string;

    @Matches(LOCAL, { message: '42211' })
    EndLocal!: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42211' }) @Min(0, { message: '42211' }) @Max(127, { message: '42211' })
    RepeatDays?: number;

    @ValidateIf((o: CourtBlockDto) => !!o.RepeatDays) @Matches(DAY, { message: '42211' })
    RepeatUntil?: string | null;
}

export class CourtDayQuery {
    @IsOptional() @Matches(DAY, { message: '42211' })
    Date?: string;
}

export class BookingsRangeQuery {
    @Matches(DAY, { message: '42211' })
    From!: string;

    @Matches(DAY, { message: '42211' })
    To!: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42210' }) @Min(0, { message: '42210' })
    PlaceID?: number;
}

export class BookingsMineQuery {
    @Matches(DAY, { message: '42211' })
    From!: string;

    @Matches(DAY, { message: '42211' })
    To!: string;
}

export class BookingPlayerItem {
    @IsOptional() @Type(() => Number) @IsInt({ message: '42214' }) @Min(1, { message: '42214' })
    MemberID?: number;

    @IsOptional() @Transform(trim) @IsString({ message: '42214' }) @MaxLength(100, { message: '42214' })
    Name?: string;
}

/** A booking: the court, from-to, for whom (a member record; staff may type a name), the other players. */
export class BookingCreateDto {
    @Type(() => Number) @IsInt({ message: '42210' }) @Min(1, { message: '42210' })
    PlaceID!: number;

    @Matches(LOCAL, { message: '42211' })
    StartLocal!: string;

    @Matches(LOCAL, { message: '42211' })
    EndLocal!: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42214' }) @Min(0, { message: '42214' })
    ForMemberID?: number;

    @IsOptional() @Transform(trim) @IsString({ message: '42214' }) @MaxLength(100, { message: '42214' })
    ForName?: string;

    @IsOptional() @IsArray({ message: '42214' }) @ArrayMaxSize(3, { message: '42214' })
    @ValidateNested({ each: true }) @Type(() => BookingPlayerItem)
    Players?: BookingPlayerItem[];
}

export class BookingCancelDto {
    @IsOptional() @Transform(trim) @IsString({ message: '42215' }) @MaxLength(200, { message: '42215' })
    Reason?: string;

    /** Task 71, staff only: a late cancel owes nothing (the proc ignores it from anybody else). */
    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42218' })
    Waive?: number;
}

/** The board cancels the bookings an event or a block came over (the clash warning's "Otkaži rezervacije"). */
export class BookingsCancelDto {
    @IsArray({ message: '42210' }) @ArrayMinSize(1, { message: '42210' }) @ArrayMaxSize(100, { message: '42210' })
    @Type(() => Number) @IsInt({ each: true, message: '42210' }) @Min(1, { each: true, message: '42210' })
    BookingIDs!: number[];

    @Transform(trim) @IsString({ message: '42215' }) @MinLength(3, { message: '42215' }) @MaxLength(200, { message: '42215' })
    Reason!: string;
}

export class BookingPlayersQuery {
    @Transform(trim) @IsString({ message: '42214' }) @MinLength(2, { message: '42214' }) @MaxLength(60, { message: '42214' })
    Q!: string;
}

// ================================================================================================================
// THE PRICES (task 71, PLAN §4.18 steps 11-16): the shape here, the rules in the procs (courtPriceRules.ts the twin)
// ================================================================================================================

const HALF_HOUR = /^([01]\d|2[0-3]):(00|30)$/;
const HALF_HOUR_END = /^(([01]\d|2[0-3]):(00|30)|24:00)$/;

export class PriceRuleIdParam {
    @Type(() => Number) @IsInt({ message: '42001' }) @Min(1, { message: '42001' })
    ClubID!: number;

    @Type(() => Number) @IsInt({ message: '42210' }) @Min(1, { message: '42210' })
    RuleID!: number;
}

/** A price rule: every court (PlaceID 0) or one; the weekdays' bits; a window on the half hour; an optional period; per hour. */
export class CourtPriceRuleDto {
    @IsOptional() @Type(() => Number) @IsInt({ message: '42216' }) @Min(0, { message: '42216' })
    PlaceID?: number;

    @IsOptional() @Transform(trim) @IsString({ message: '42216' }) @MaxLength(MAX_LABEL, { message: '42216' })
    Label?: string;

    @Type(() => Number) @IsInt({ message: '42216' }) @Min(1, { message: '42216' }) @Max(127, { message: '42216' })
    Days!: number;

    @Matches(HALF_HOUR, { message: '42216' })
    FromTime!: string;

    @Matches(HALF_HOUR_END, { message: '42216' })
    ToTime!: string;

    @IsOptional() @ValidateIf((o: CourtPriceRuleDto) => o.FromDate !== null && o.FromDate !== '') @Matches(DAY, { message: '42216' })
    FromDate?: string | null;

    @IsOptional() @ValidateIf((o: CourtPriceRuleDto) => o.ToDate !== null && o.ToDate !== '') @Matches(DAY, { message: '42216' })
    ToDate?: string | null;

    @Type(() => Number) @IsInt({ message: '42216' }) @Min(0, { message: '42216' }) @Max(MAX_HOUR_CENTS, { message: '42216' })
    MemberCents!: number;

    @Type(() => Number) @IsInt({ message: '42216' }) @Min(0, { message: '42216' }) @Max(MAX_HOUR_CENTS, { message: '42216' })
    GuestCents!: number;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42216' }) @Min(0, { message: '42216' }) @Max(MAX_HOUR_CENTS, { message: '42216' })
    LightsCents?: number;
}

/** How the club bills its courts. */
export class CourtPriceSettingsDto {
    @IsIn([...BILLINGS], { message: '42217' })
    Billing!: string;

    @Type(() => Number) @IsInt({ message: '42217' }) @Min(0, { message: '42217' }) @Max(MAX_DUE_DAYS, { message: '42217' })
    DueDays!: number;

    @IsIn([...LATE_CANCELS], { message: '42217' })
    LateCancel!: string;

    @Type(() => Number) @IsInt({ message: '42217' }) @Min(0, { message: '42217' }) @Max(MAX_HOUR_CENTS, { message: '42217' })
    NoShowCents!: number;

    @Type(() => Number) @IsInt({ message: '42217' }) @Min(0, { message: '42217' }) @Max(MAX_STOP_CENTS, { message: '42217' })
    StopOverdueCents!: number;
}

/** The staff's no-show mark: 1 nobody came, 0 taken back. */
export class BookingNoShowDto {
    @Transform(bit) @IsIn([0, 1], { message: '42218' })
    On!: number;
}
