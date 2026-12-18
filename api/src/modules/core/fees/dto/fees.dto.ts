import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayUnique, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

import { MEMBER_CATEGORIES } from '../../members/memberRules';
import { MAX_PLAN_NO } from '../feeReference';
import { CHARGE_FILTERS, INCOME_TYPES, MAX_AMOUNT_CENTS, OPENING_KINDS, RHYTHMS, RULE_KINDS, RULE_REASONS } from '../feeRules';

/**
 * The DTOs of fee plans and charges (task 12). Codes 42111-42118 (errorCode.service.ts). None carries an id the caller
 * could use to reach another club's data: a plan, a run, a line, a charge and a member each name their club in their
 * own row, and the procs ask ClubAccessGet (or MemberFeesAccessCheck on the parents' side) with the token's user.
 * AMOUNTS ARE INTEGER EURO CENTS.
 */
const DAY = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const PERIOD = /^20\d{2}(0[1-9]|1[0-2])$/;
const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const blankToUndefined = ({ value }: { value: unknown }): unknown => (typeof value === 'string' && value.trim() === '' ? undefined : value);
const flag = ({ value }: { value: unknown }): unknown =>
    value === true || value === 1 || value === '1' || value === 'true' ? 1
        : value === false || value === 0 || value === '0' || value === 'false' ? 0 : value;

export class FeePlanIdParam {
    @Type(() => Number) @IsInt({ message: '42117' }) @Min(1, { message: '42117' })
    FeePlanID!: number;
}
export class ClubFeePlanParam {
    @Type(() => Number) @IsInt({ message: '42001' }) @Min(1, { message: '42001' })
    ClubID!: number;

    @Type(() => Number) @IsInt({ message: '42117' }) @Min(1, { message: '42117' })
    FeePlanID!: number;
}
export class RunIdParam {
    @Type(() => Number) @IsInt({ message: '42117' }) @Min(1, { message: '42117' })
    RunID!: number;
}
export class RunLineIdParam {
    @Type(() => Number) @IsInt({ message: '42117' }) @Min(1, { message: '42117' })
    LineID!: number;
}
export class ChargeIdParam {
    @Type(() => Number) @IsInt({ message: '42117' }) @Min(1, { message: '42117' })
    ChargeID!: number;
}
export class FeeRuleIdParam {
    @Type(() => Number) @IsInt({ message: '42117' }) @Min(1, { message: '42117' })
    RuleID!: number;
}
export class FeeMemberIdParam {
    @Type(() => Number) @IsInt({ message: '42071' }) @Min(1, { message: '42071' })
    MemberID!: number;
}

// ---- plans -------------------------------------------------------------------------------------------------------------

export class FeePlansQuery {
    @IsOptional() @Type(() => Number) @IsInt({ message: '42117' }) @Min(0, { message: '42117' })
    SeasonID?: number;
}

export class FeePlanDto {
    /** A new plan's season; ignored on a change (a plan never moves to another season). */
    @IsOptional() @Type(() => Number) @IsInt({ message: '42111' }) @Min(1, { message: '42111' })
    SeasonID?: number;

    @Transform(trim) @IsString({ message: '42111' }) @MinLength(1, { message: '42111' }) @MaxLength(80, { message: '42111' })
    Name!: string;

    @IsIn(INCOME_TYPES, { message: '42111' })
    IncomeType!: string;

    @Type(() => Number) @IsInt({ message: '42111' }) @Min(1, { message: '42111' }) @Max(MAX_AMOUNT_CENTS, { message: '42111' })
    AmountCents!: number;

    @IsIn(RHYTHMS, { message: '42111' })
    Rhythm!: string;

    /** monthly: the months it runs (none = every month of the season); term: the months a term starts; season: the month it is charged. */
    @IsOptional() @IsArray({ message: '42111' }) @ArrayMaxSize(12, { message: '42111' }) @ArrayUnique({ message: '42111' })
    @Type(() => Number) @IsInt({ each: true, message: '42111' }) @Min(1, { each: true, message: '42111' }) @Max(12, { each: true, message: '42111' })
    Months?: number[];

    @IsOptional() @Type(() => Number) @IsInt({ message: '42111' }) @Min(1, { message: '42111' }) @Max(28, { message: '42111' })
    DueDay?: number;

    /** A one-off's due date. */
    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42111' })
    OneOffDate?: string;

    @IsOptional() @IsArray({ message: '42111' }) @ArrayMaxSize(200, { message: '42111' }) @ArrayUnique({ message: '42111' })
    @Type(() => Number) @IsInt({ each: true, message: '42111' }) @Min(1, { each: true, message: '42111' })
    GroupIDs?: number[];

    @IsOptional() @IsArray({ message: '42111' }) @ArrayUnique({ message: '42111' }) @IsIn(MEMBER_CATEGORIES, { each: true, message: '42111' })
    Categories?: string[];

    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42111' })
    Active?: number;

    @IsOptional() @IsString({ message: '42111' }) @MaxLength(500, { message: '42111' })
    Note?: string;
}

// ---- a member's rules ----------------------------------------------------------------------------------------------------

export class FeeRulesQuery {
    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42113' })
    Ended?: number;
}

export class FeeRuleDto {
    @IsIn(RULE_KINDS, { message: '42113' })
    Kind!: string;

    /** The plan the rule is about; absent or 0 = every plan. */
    @IsOptional() @Type(() => Number) @IsInt({ message: '42113' }) @Min(0, { message: '42113' })
    FeePlanID?: number;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42113' }) @Min(0, { message: '42113' }) @Max(100, { message: '42113' })
    Percent?: number;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42113' }) @Min(0, { message: '42113' }) @Max(MAX_AMOUNT_CENTS, { message: '42113' })
    AmountCents?: number;

    @IsIn(RULE_REASONS, { message: '42113' })
    Reason!: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42113' }) @MaxLength(200, { message: '42113' })
    ReasonText?: string;

    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42113' })
    FromDate?: string;

    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42113' })
    ToDate?: string;

    /** `other_plan`: the plan the member pays instead. */
    @IsOptional() @Type(() => Number) @IsInt({ message: '42113' }) @Min(0, { message: '42113' })
    OtherPlanID?: number;
}

// ---- runs ----------------------------------------------------------------------------------------------------------------

export class RunDraftDto {
    @IsString({ message: '42112' }) @Matches(PERIOD, { message: '42112' })
    Period!: string;
}

export class RunLineDto {
    @IsOptional() @Type(() => Number) @IsInt({ message: '42114' }) @Min(0, { message: '42114' }) @Max(MAX_AMOUNT_CENTS, { message: '42114' })
    AmountCents?: number;

    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42114' })
    DueDate?: string;

    /** 1 = leave this line out of the issue. */
    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42114' })
    Skip?: number;

    /** 1 = forget the correction: the line is worked out again. */
    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42114' })
    Reset?: number;
}

// ---- charges -------------------------------------------------------------------------------------------------------------

export class ChargesQuery {
    @IsOptional() @Transform(blankToUndefined) @Matches(PERIOD, { message: '42112' })
    Period?: string;

    @IsOptional() @Transform(blankToUndefined) @IsIn(CHARGE_FILTERS, { message: '42118' })
    Status?: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42118' }) @Min(0, { message: '42118' })
    GroupID?: number;

    @IsOptional() @Transform(trim) @IsString({ message: '42118' }) @MaxLength(100, { message: '42118' })
    Search?: string;
}

export class ChargeIssueDto {
    @Type(() => Number) @IsInt({ message: '42117' }) @Min(1, { message: '42117' })
    FeePlanID!: number;

    @IsString({ message: '42112' }) @Matches(PERIOD, { message: '42112' })
    Period!: string;

    /** Absent = the plan's amount with the member's discounts. */
    @IsOptional() @Type(() => Number) @IsInt({ message: '42114' }) @Min(1, { message: '42114' }) @Max(MAX_AMOUNT_CENTS, { message: '42114' })
    AmountCents?: number;

    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42114' })
    DueDate?: string;
}

export class ChargeEditDto {
    @IsOptional() @Type(() => Number) @IsInt({ message: '42114' }) @Min(1, { message: '42114' }) @Max(MAX_AMOUNT_CENTS, { message: '42114' })
    AmountCents?: number;

    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42114' })
    DueDate?: string;
}

export class ChargeReasonDto {
    /** Cancelling and writing off need a reason (PLAN §4.3 step 4). */
    @Transform(trim) @IsString({ message: '42115' }) @MinLength(3, { message: '42115' }) @MaxLength(300, { message: '42115' })
    Reason!: string;
}

// ---- opening balances ----------------------------------------------------------------------------------------------------

export class OpeningDto {
    /** debt = the member owes the club; credit = the club owes the member. */
    @IsIn(OPENING_KINDS, { message: '42116' })
    Kind!: string;

    @Type(() => Number) @IsInt({ message: '42116' }) @Min(1, { message: '42116' }) @Max(MAX_AMOUNT_CENTS, { message: '42116' })
    AmountCents!: number;

    /** The day the balance is of; absent = today. */
    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42116' })
    OnDate?: string;
}

/** The multipart fields beside the file. */
export class OpeningsImportDto {
    /** 1 = write the rows that passed the check; else only the check. */
    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42116' })
    Apply?: number;

    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42116' })
    OnDate?: string;
}

export const FEE_PLAN_NO_MAX = MAX_PLAN_NO;
