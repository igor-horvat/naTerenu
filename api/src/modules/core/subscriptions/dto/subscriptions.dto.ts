import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { Transform, Type } from 'class-transformer';

import { IsHrIban, normaliseIban } from '../../../../common/validation/iban';

/**
 * THE CLUB'S SUBSCRIPTION: DTOs (task 84). 42290 an id in the path, 42291 the club's plan, add-on, pilot or period, 42292 a day, 42293 an amount,
 * 42294 a note, 42295 the number of periods, 42296 why it is cancelled, 42297 the price list, 42298 the settings, 42299 our IBAN,
 * 42300 how a club was told, or which clubs.
 */
const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const AMOUNT_MAX = 10_000_000;
const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const nullable = ({ value }: { value: unknown }): unknown => (value === '' || value === undefined ? null : value);

export class SubscriptionClubParam {
    @Type(() => Number) @IsInt({ message: '42290' }) @Min(1, { message: '42290' })
    ClubID!: number;
}
export class SubscriptionPaymentParam extends SubscriptionClubParam {
    @Type(() => Number) @IsInt({ message: '42290' }) @Min(1, { message: '42290' })
    PaymentID!: number;
}

/** What a club agreed to. AgreedCents null = the price list; FreeUntil null = no free days of its own. */
export class SubscriptionSaveDto {
    @IsIn([1, 2], { message: '42291' })
    PlanID!: 1 | 2;

    @IsIn([0, 1], { message: '42291' })
    Courts!: 0 | 1;

    @IsIn([0, 1], { message: '42291' })
    Pilot!: 0 | 1;

    @Transform(nullable) @ValidateIf((o: SubscriptionSaveDto) => o.FreeUntil !== null) @Matches(DAY, { message: '42292' })
    FreeUntil!: string | null;

    @IsIn(['month', 'year'], { message: '42291' })
    Period!: 'month' | 'year';

    @Transform(nullable) @ValidateIf((o: SubscriptionSaveDto) => o.AgreedCents !== null)
    @IsInt({ message: '42293' }) @Min(1, { message: '42293' }) @Max(AMOUNT_MAX, { message: '42293' })
    AgreedCents!: number | null;

    @IsOptional() @Transform(trim) @IsString({ message: '42294' }) @MaxLength(500, { message: '42294' })
    Note?: string;
}

/** A payment by hand. From = the first unpaid day the console showed. */
export class SubscriptionPaymentDto {
    @Matches(DAY, { message: '42292' })
    From!: string;

    @IsInt({ message: '42295' }) @Min(1, { message: '42295' }) @Max(36, { message: '42295' })
    Periods!: number;

    @Matches(DAY, { message: '42292' })
    PaidOn!: string;

    @IsInt({ message: '42293' }) @Min(1, { message: '42293' }) @Max(AMOUNT_MAX, { message: '42293' })
    AmountCents!: number;

    @IsOptional() @Transform(trim) @IsString({ message: '42294' }) @MaxLength(40, { message: '42294' })
    InvoiceNo?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42294' }) @MaxLength(300, { message: '42294' })
    Note?: string;
}
export class SubscriptionPaymentCancelDto {
    @Transform(trim) @IsString({ message: '42296' }) @Length(3, 300, { message: '42296' })
    Reason!: string;
}
export class SubscriptionsDueQuery {
    @IsOptional() @Type(() => Number) @IsInt({ message: '42295' }) @Min(0, { message: '42295' }) @Max(366, { message: '42295' })
    Days?: number;
}

export class SubscriptionPricesDto {
    @Matches(DAY, { message: '42292' })
    ValidFrom!: string;

    @IsInt({ message: '42297' }) @Min(1, { message: '42297' }) @Max(60000, { message: '42297' })
    Tier1Max!: number;

    @IsInt({ message: '42297' }) @Min(0, { message: '42297' }) @Max(AMOUNT_MAX, { message: '42297' })
    Tier1Cents!: number;

    @IsInt({ message: '42297' }) @Min(2, { message: '42297' }) @Max(60000, { message: '42297' })
    Tier2Max!: number;

    @IsInt({ message: '42297' }) @Min(0, { message: '42297' }) @Max(AMOUNT_MAX, { message: '42297' })
    Tier2Cents!: number;

    @IsInt({ message: '42297' }) @Min(0, { message: '42297' }) @Max(AMOUNT_MAX, { message: '42297' })
    Tier3Cents!: number;

    @IsInt({ message: '42297' }) @Min(0, { message: '42297' }) @Max(AMOUNT_MAX, { message: '42297' })
    CourtCents!: number;

    @IsInt({ message: '42297' }) @Min(1, { message: '42297' }) @Max(12, { message: '42297' })
    YearMonths!: number;
}

export class SubscriptionSettingsDto {
    @IsInt({ message: '42298' }) @Min(0, { message: '42298' }) @Max(366, { message: '42298' })
    TrialDays!: number;

    @Matches(DAY, { message: '42292' })
    StartsOn!: string;

    @IsInt({ message: '42298' }) @Min(0, { message: '42298' }) @Max(90, { message: '42298' })
    GraceDays!: number;

    @IsInt({ message: '42298' }) @Min(0, { message: '42298' }) @Max(60, { message: '42298' })
    RemindBeforeDays!: number;

    @IsInt({ message: '42298' }) @Min(0, { message: '42298' }) @Max(60, { message: '42298' })
    RemindAfterDays!: number;

    /** '' = no slip */
    @Transform(({ value }: { value: unknown }) => normaliseIban(value)) @ValidateIf((o: SubscriptionSettingsDto) => o.Iban !== '') @IsHrIban({ message: '42299' })
    Iban!: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42298' }) @MaxLength(100, { message: '42298' })
    Holder?: string;

    /** "street and number, postcode place" */
    @IsOptional() @Transform(trim) @IsString({ message: '42298' }) @MaxLength(150, { message: '42298' })
    Address?: string;
}

/** GET plan-loss: the day the free beta is planned to end. */
export class PlanLossQuery {
    @IsOptional() @Matches(DAY, { message: '42292' })
    Day?: string;
}
/** Clubs told that from FromDay what is outside their plan is read-only. No ClubIDs = every one that would lose something. */
export class PlanNoticeDto {
    @IsOptional() @IsArray({ message: '42300' }) @ArrayMaxSize(1000, { message: '42300' }) @IsInt({ each: true, message: '42300' }) @Min(1, { each: true, message: '42300' })
    ClubIDs?: number[];

    @Matches(DAY, { message: '42292' })
    FromDay!: string;

    @IsIn(['mail', 'other'], { message: '42300' })
    How!: 'mail' | 'other';

    /** other: the day the club was told */
    @IsOptional() @Matches(DAY, { message: '42292' })
    ToldOn?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42294' }) @MaxLength(300, { message: '42294' })
    Note?: string;
}
export class SubscriptionLangQuery {
    @IsOptional() @IsString({ message: '42291' }) @MaxLength(5, { message: '42291' })
    Lang?: string;
}
