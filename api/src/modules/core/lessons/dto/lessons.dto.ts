import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';

import { BILL_ATS, LESSON_LATE_CANCELS, OUTCOMES, SETTINGS_RANGES, TYPE_RANGES } from '../lessonRules';

/**
 * Private lessons' DTOs (task 72). Codes 42219-42224 (errorCode.service.ts). No id here reaches another club's data: a slot, a lesson, a
 * type and a pack are checked against their club by the procs, and every proc asks ClubAccessGet / MemberAccessCheck with the token's
 * user. Times are ZAGREB'S WALL CLOCK, 'YYYY-MM-DD HH:MM'.
 */
const DAY = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const LOCAL = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])[ T]([01]\d|2[0-3]):[0-5]\d(:00)?$/;
const MONTH = /^(19|20)\d{2}(0[1-9]|1[0-2])$/;
const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const bit = ({ value }: { value: unknown }): unknown => (value === true || value === 'true' || value === 1 || value === '1' ? 1 : value === false || value === 'false' || value === 0 || value === '0' ? 0 : value);

export class LessonIdParam {
    @Type(() => Number) @IsInt({ message: '42219' }) @Min(1, { message: '42219' })
    LessonID!: number;
}

export class SlotIdParam {
    @Type(() => Number) @IsInt({ message: '42219' }) @Min(1, { message: '42219' })
    SlotID!: number;
}

export class PackIdParam {
    @Type(() => Number) @IsInt({ message: '42219' }) @Min(1, { message: '42219' })
    PackID!: number;
}

export class ClubTypeIdParam {
    @Type(() => Number) @IsInt({ message: '42001' }) @Min(1, { message: '42001' })
    ClubID!: number;

    @Type(() => Number) @IsInt({ message: '42219' }) @Min(1, { message: '42219' })
    TypeID!: number;
}

/** A window of days (the procs: at most 62, the club's list 93). */
export class LessonsRangeQuery {
    @Matches(DAY, { message: '42221' })
    From!: string;

    @Matches(DAY, { message: '42221' })
    To!: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42219' }) @Min(0, { message: '42219' })
    CoachUserID?: number;
}

/** Kada?: a coach's free times for one type (and, once chosen, for whom: a minor's coach is checked here already). */
export class LessonFreeQuery {
    @Type(() => Number) @IsInt({ message: '42219' }) @Min(1, { message: '42219' })
    CoachUserID!: number;

    @Type(() => Number) @IsInt({ message: '42219' }) @Min(1, { message: '42219' })
    TypeID!: number;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42219' }) @Min(0, { message: '42219' })
    ForMemberID?: number;

    @Matches(DAY, { message: '42221' })
    From!: string;

    @Matches(DAY, { message: '42221' })
    To!: string;
}

export class LessonHoursQuery {
    @Matches(MONTH, { message: '42221' })
    Month!: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42219' }) @Min(0, { message: '42219' })
    CoachUserID?: number;
}

/** Daje privatne sate: the president or the secretary. */
export class LessonCoachDto {
    @Type(() => Number) @IsInt({ message: '42219' }) @Min(1, { message: '42219' })
    CoachUserID!: number;

    @Transform(bit) @IsIn([0, 1], { message: '42218' })
    Gives!: number;
}

export class LessonOfferItem {
    @IsOptional() @Type(() => Number) @IsInt({ message: '42220' }) @Min(0, { message: '42220' })
    OfferID?: number;

    @Type(() => Number) @IsInt({ message: '42220' }) @Min(TYPE_RANGES.packLessonsMin, { message: '42220' }) @Max(TYPE_RANGES.packLessonsMax, { message: '42220' })
    Lessons!: number;

    @Type(() => Number) @IsInt({ message: '42220' }) @Min(0, { message: '42220' }) @Max(TYPE_RANGES.packPriceMax, { message: '42220' })
    PriceCents!: number;

    @Type(() => Number) @IsInt({ message: '42220' }) @Min(TYPE_RANGES.weeksMin, { message: '42220' }) @Max(TYPE_RANGES.weeksMax, { message: '42220' })
    ValidWeeks!: number;
}

/** A lesson type and its packs (the coach's own, or the board's for a coach or the club). */
export class LessonTypeDto {
    @IsOptional() @Type(() => Number) @IsInt({ message: '42219' }) @Min(0, { message: '42219' })
    CoachUserID?: number;

    @Transform(trim) @IsString({ message: '42220' }) @MaxLength(TYPE_RANGES.nameMax, { message: '42220' })
    Name!: string;

    @Type(() => Number) @IsInt({ message: '42220' }) @Min(TYPE_RANGES.minutesMin, { message: '42220' }) @Max(TYPE_RANGES.minutesMax, { message: '42220' })
    Minutes!: number;

    @Type(() => Number) @IsInt({ message: '42220' }) @Min(TYPE_RANGES.playersMin, { message: '42220' }) @Max(TYPE_RANGES.playersMax, { message: '42220' })
    MaxPlayers!: number;

    @Type(() => Number) @IsInt({ message: '42220' }) @Min(0, { message: '42220' }) @Max(TYPE_RANGES.priceMax, { message: '42220' })
    PriceCents!: number;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42218' })
    Active?: number;

    @IsOptional() @IsArray({ message: '42220' }) @ArrayMaxSize(TYPE_RANGES.offersMax, { message: '42220' })
    @ValidateNested({ each: true }) @Type(() => LessonOfferItem)
    Offers?: LessonOfferItem[];
}

export class LessonSettingsDto {
    @IsIn([...BILL_ATS], { message: '42222' })
    BillAt!: string;

    @Type(() => Number) @IsInt({ message: '42222' }) @Min(0, { message: '42222' }) @Max(SETTINGS_RANGES.dueMax, { message: '42222' })
    DueDays!: number;

    @Type(() => Number) @IsInt({ message: '42222' }) @Min(0, { message: '42222' }) @Max(SETTINGS_RANGES.cancelHoursMax, { message: '42222' })
    CancelHours!: number;

    @IsIn([...LESSON_LATE_CANCELS], { message: '42222' })
    LateCancel!: string;

    @Type(() => Number) @IsInt({ message: '42222' }) @Min(0, { message: '42222' }) @Max(SETTINGS_RANGES.noShowMax, { message: '42222' })
    NoShowCents!: number;
}

/** Otvori termine: the first day's span, cut into slots, repeated weekly up to a day. */
export class LessonSlotsDto {
    @Type(() => Number) @IsInt({ message: '42219' }) @Min(1, { message: '42219' })
    CoachUserID!: number;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42219' }) @Min(0, { message: '42219' })
    PlaceID?: number;

    @Matches(LOCAL, { message: '42221' })
    StartLocal!: string;

    @Matches(LOCAL, { message: '42221' })
    EndLocal!: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42221' }) @Min(0, { message: '42221' }) @Max(240, { message: '42221' })
    SlotMinutes?: number;

    @IsOptional() @Matches(DAY, { message: '42221' })
    RepeatUntil?: string;
}

export class LessonSlotRemoveDto {
    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42218' })
    Series?: number;
}

/** Rezerviraj: a slot, a type, for whom, and how it is paid (nothing = a single lesson; a pack held; a pack bought now). */
export class LessonBookDto {
    @Type(() => Number) @IsInt({ message: '42219' }) @Min(1, { message: '42219' })
    SlotID!: number;

    @Type(() => Number) @IsInt({ message: '42219' }) @Min(1, { message: '42219' })
    TypeID!: number;

    @Type(() => Number) @IsInt({ message: '42223' }) @Min(1, { message: '42223' })
    ForMemberID!: number;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42223' }) @Min(0, { message: '42223' })
    PackID?: number;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42223' }) @Min(0, { message: '42223' })
    OfferID?: number;
}

export class LessonCancelDto {
    /** The player whose place goes; 0 / none = the whole lesson (staff), or my only player in it. */
    @IsOptional() @Type(() => Number) @IsInt({ message: '42219' }) @Min(0, { message: '42219' })
    MemberID?: number;

    @IsOptional() @Transform(trim) @IsString({ message: '42215' }) @MaxLength(200, { message: '42215' })
    Reason?: string;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42218' })
    Waive?: number;
}

export class LessonMarkDto {
    @Type(() => Number) @IsInt({ message: '42219' }) @Min(1, { message: '42219' })
    MemberID!: number;

    @IsIn([...OUTCOMES], { message: '42224' })
    Outcome!: string;
}

export class LessonPackCancelDto {
    @Transform(trim) @IsString({ message: '42215' }) @MaxLength(200, { message: '42215' })
    Reason!: string;
}
