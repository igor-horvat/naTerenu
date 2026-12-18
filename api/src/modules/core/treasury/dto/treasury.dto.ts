import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';

import { IsOib } from '../../../../common/validation/oib';
import { ENTRY_KINDS, ENTRY_STATUSES, TREASURY_LIMITS } from '../treasuryRules';

/**
 * The DTOs of the treasury (Blagajna; task 22). Codes 42174-42182 (errorCode.service.ts). An entry, a file and an account name
 * their club in their own row and the procs ask TreasuryAccess with the token's user: no id here reaches another club's data.
 * AMOUNTS ARE INTEGER EURO CENTS.
 */
const DAY = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const blankToUndefined = ({ value }: { value: unknown }): unknown => (typeof value === 'string' && value.trim() === '' ? undefined : value);
/** '' and null both mean "clear it" for the OIB of a correction; absent = unchanged. */
const blankToNull = ({ value }: { value: unknown }): unknown => (typeof value === 'string' && value.trim() === '' ? null : typeof value === 'string' ? value.replace(/\s+/g, '') : value);

export class TreasuryEntryIdParam {
    @Type(() => Number) @IsInt({ message: '42174' }) @Min(1, { message: '42174' })
    EntryID!: number;
}
export class TreasuryClubEntryParam {
    @Type(() => Number) @IsInt({ message: '42174' }) @Min(1, { message: '42174' })
    ClubID!: number;

    @Type(() => Number) @IsInt({ message: '42174' }) @Min(1, { message: '42174' })
    EntryID!: number;
}
export class TreasuryFileIdParam {
    @Type(() => Number) @IsInt({ message: '42174' }) @Min(1, { message: '42174' })
    FileID!: number;
}
export class TreasuryAccountParam {
    @Type(() => Number) @IsInt({ message: '42174' }) @Min(1, { message: '42174' })
    ClubID!: number;

    @Type(() => Number) @IsInt({ message: '42174' }) @Min(1, { message: '42174' })
    AccountID!: number;
}

/** Blagajna's filters: an account, a kind, a type, the state, a period, a word. */
export class TreasuryEntriesQuery {
    @IsOptional() @Transform(blankToUndefined) @Type(() => Number) @IsInt({ message: '42179' }) @Min(0, { message: '42179' })
    AccountID?: number;

    @IsOptional() @Transform(blankToUndefined) @IsIn(ENTRY_KINDS, { message: '42179' })
    Kind?: string;

    @IsOptional() @Transform(blankToUndefined) @IsString({ message: '42179' }) @Matches(/^[a-z_]{1,20}$/, { message: '42179' })
    Type?: string;

    @IsOptional() @Transform(blankToUndefined) @IsIn(ENTRY_STATUSES, { message: '42179' })
    Status?: string;

    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42175' })
    From?: string;

    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42175' })
    To?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42179' }) @MaxLength(60, { message: '42179' })
    Search?: string;
}

/** A NEW ENTRY BY HAND: cash in / out on the cash box (a type), or a transfer between the cash box and a bank account. */
export class TreasuryEntryCreateDto {
    @Type(() => Number) @IsInt({ message: '42176' }) @Min(1, { message: '42176' })
    AccountID!: number;

    @IsOptional() @Transform(blankToUndefined) @Type(() => Number) @IsInt({ message: '42176' }) @Min(1, { message: '42176' })
    ToAccountID?: number;

    @Matches(DAY, { message: '42175' })
    EntryDate!: string;

    @IsIn(ENTRY_KINDS, { message: '42176' })
    Kind!: string;

    @Type(() => Number) @IsInt({ message: '42176' }) @Min(1, { message: '42176' }) @Max(TREASURY_LIMITS.MaxAmountCents, { message: '42176' })
    AmountCents!: number;

    @IsOptional() @Transform(blankToUndefined) @IsString({ message: '42176' }) @Matches(/^[a-z_]{1,20}$/, { message: '42176' })
    Type?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42176' }) @MaxLength(TREASURY_LIMITS.Description, { message: '42176' })
    Description?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42176' }) @MaxLength(TREASURY_LIMITS.Partner, { message: '42176' })
    PartnerName?: string;

    @IsOptional() @Transform(blankToUndefined) @IsOib({ message: '42177' })
    PartnerOib?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42176' }) @MaxLength(TREASURY_LIMITS.DocumentNo, { message: '42176' })
    DocumentNo?: string;

    @IsOptional() @Transform(blankToUndefined) @Type(() => Number) @IsInt({ message: '42176' }) @Min(1, { message: '42176' })
    MemberID?: number;
}

/**
 * A CORRECTION (only what is sent changes): the type ('transfer' on a suggested bank expense = a withdrawal into the cash box,
 * LinkEntryID the hand-typed transfer it is), the description, the partner, the OIB ('' / null clears it), the bill's number,
 * the member (0 / null = none). The amount, the day, the accounts and the kind never change: that is a storno.
 */
export class TreasuryEntryUpdateDto {
    @IsOptional() @IsString({ message: '42176' }) @Matches(/^[a-z_]{1,20}$/, { message: '42176' })
    Type?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42176' }) @MaxLength(TREASURY_LIMITS.Description, { message: '42176' })
    Description?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42176' }) @MaxLength(TREASURY_LIMITS.Partner, { message: '42176' })
    PartnerName?: string;

    @IsOptional() @Transform(blankToNull) @ValidateIf((o: { PartnerOib?: unknown }) => o.PartnerOib !== null) @IsOib({ message: '42177' })
    PartnerOib?: string | null;

    @IsOptional() @Transform(trim) @IsString({ message: '42176' }) @MaxLength(TREASURY_LIMITS.DocumentNo, { message: '42176' })
    DocumentNo?: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42176' }) @Min(0, { message: '42176' })
    MemberID?: number | null;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42176' }) @Min(0, { message: '42176' })
    LinkEntryID?: number;
}

export class TreasuryStornoDto {
    @Transform(trim) @IsString({ message: '42180' }) @MinLength(3, { message: '42180' }) @MaxLength(300, { message: '42180' })
    Reason!: string;
}

export class TreasuryOpeningDto {
    @Type(() => Number) @IsInt({ message: '42182' }) @Min(-10_000_000_000, { message: '42182' }) @Max(10_000_000_000, { message: '42182' })
    OpeningCents!: number;

    @Matches(DAY, { message: '42182' })
    OpeningDate!: string;
}

/** Closing a month: the check (Apply 0) or the closing (Apply 1); AccountID 0 / absent = every account. */
export class TreasuryCloseDto {
    @Matches(/^\d{4}(0[1-9]|1[0-2])$/, { message: '42178' })
    Month!: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42178' }) @Min(0, { message: '42178' })
    AccountID?: number;

    @IsOptional() @Type(() => Number) @IsIn([0, 1], { message: '42178' })
    Apply?: number;
}

export class TreasuryExportQuery {
    @IsIn(['csv', 'xlsx', 'zip'], { message: '42181' })
    Format!: string;

    @Matches(DAY, { message: '42181' })
    From!: string;

    @Matches(DAY, { message: '42181' })
    To!: string;
}

export class TreasuryDocumentQuery {
    @IsOptional() @IsIn(['hr', 'en'], { message: '42174' })
    Lang?: string;
}
