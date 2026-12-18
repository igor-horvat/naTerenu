import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

import { NOT_FEE_TYPES } from '../statementRules';

/**
 * The DTOs of bank statements, matching and cash payments (task 14). Codes 42120-42126 (errorCode.service.ts). None carries
 * an id the caller could use to reach another club's data: a statement, a line and a payment name their club in their own
 * row, and the procs ask ClubAccessGet with the token's user. AMOUNTS ARE INTEGER EURO CENTS.
 */
const DAY = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const blankToUndefined = ({ value }: { value: unknown }): unknown => (typeof value === 'string' && value.trim() === '' ? undefined : value);

export class StatementIdParam {
    @Type(() => Number) @IsInt({ message: '42126' }) @Min(1, { message: '42126' })
    StatementID!: number;
}
export class BankLineIdParam {
    @Type(() => Number) @IsInt({ message: '42126' }) @Min(1, { message: '42126' })
    TransactionID!: number;
}
export class PaymentIdParam {
    @Type(() => Number) @IsInt({ message: '42126' }) @Min(1, { message: '42126' })
    PaymentID!: number;
}

/**
 * The multipart fields beside the file. A camt.053 names its account; a CSV needs the account picked (BankAccountID) and,
 * the first time its header is seen, the treasurer's mapping (Mapping: JSON of { field: column }; HeaderRow: 0-based).
 */
export class StatementImportDto {
    @IsOptional() @Transform(blankToUndefined) @Type(() => Number) @IsInt({ message: '42120' }) @Min(1, { message: '42120' })
    BankAccountID?: number;

    @IsOptional() @Transform(blankToUndefined) @IsString({ message: '42120' }) @MaxLength(2000, { message: '42120' })
    Mapping?: string;

    @IsOptional() @Transform(blankToUndefined) @Type(() => Number) @IsInt({ message: '42120' }) @Min(0, { message: '42120' }) @Max(200, { message: '42120' })
    HeaderRow?: number;
}

export class AllocationDto {
    @Type(() => Number) @IsInt({ message: '42122' }) @Min(1, { message: '42122' })
    ChargeID!: number;

    @Type(() => Number) @IsInt({ message: '42122' }) @Min(1, { message: '42122' }) @Max(100_000_000, { message: '42122' })
    AmountCents!: number;
}

/** "Pick a member and charges by hand": no Allocations (or []) = the default rule (the oldest open charges, the rest a credit). */
export class BankLineAssignDto {
    @Type(() => Number) @IsInt({ message: '42121' }) @Min(1, { message: '42121' })
    MemberID!: number;

    @IsOptional() @IsArray({ message: '42122' }) @ArrayMaxSize(60, { message: '42122' }) @ValidateNested({ each: true }) @Type(() => AllocationDto)
    Allocations?: AllocationDto[];
}

export class BankLineNotFeeDto {
    @IsIn(NOT_FEE_TYPES, { message: '42121' })
    Type!: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42121' }) @MaxLength(300, { message: '42121' })
    Note?: string;

    /** 'transfer' (task 22): the hand-typed deposit in Blagajna this line is (absent = the only one that fits, else one is made). */
    @IsOptional() @Type(() => Number) @IsInt({ message: '42121' }) @Min(0, { message: '42121' })
    LinkEntryID?: number;
}

export class ReasonDto {
    @Transform(trim) @IsString({ message: '42124' }) @MinLength(3, { message: '42124' }) @MaxLength(300, { message: '42124' })
    Reason!: string;
}

/** Cash for a fee (the treasurer or the president). No Allocations (or []) = the default rule. */
export class CashPaymentDto {
    @Type(() => Number) @IsInt({ message: '42123' }) @Min(1, { message: '42123' }) @Max(100_000_000, { message: '42123' })
    AmountCents!: number;

    @IsOptional() @IsArray({ message: '42122' }) @ArrayMaxSize(60, { message: '42122' }) @ValidateNested({ each: true }) @Type(() => AllocationDto)
    Allocations?: AllocationDto[];

    @IsOptional() @Transform(trim) @IsString({ message: '42123' }) @MaxLength(140, { message: '42123' })
    PayerName?: string;

    @IsOptional() @Transform(blankToUndefined) @IsString({ message: '42123' }) @Matches(DAY, { message: '42123' })
    PaidOn?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42123' }) @MaxLength(300, { message: '42123' })
    Note?: string;
}

export class PaymentsQuery {
    @IsOptional() @Transform(blankToUndefined) @IsIn(['bank', 'cash'], { message: '42125' })
    Method?: string;

    @IsOptional() @Transform(blankToUndefined) @IsIn(['active', 'undone'], { message: '42125' })
    Status?: string;

    @IsOptional() @Transform(blankToUndefined) @IsString({ message: '42125' }) @Matches(DAY, { message: '42125' })
    From?: string;

    @IsOptional() @Transform(blankToUndefined) @IsString({ message: '42125' }) @Matches(DAY, { message: '42125' })
    To?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42125' }) @MaxLength(100, { message: '42125' })
    Search?: string;
}

export class ConfirmationQuery {
    @IsOptional() @Transform(blankToUndefined) @IsIn(['hr', 'en'], { message: '42125' })
    Lang?: string;
}
