import { Transform, Type } from 'class-transformer';
import {
    ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested,
} from 'class-validator';

import { CREDIT_AGREED_HOW, FAMILY_SLIP_MAX, FAMILY_SLIP_MIN, INSTALMENTS_MAX, INSTALMENTS_MIN } from '../familyFeesRules';

/**
 * The DTOs of family slips, instalments and credits (task 77). Codes 42237-42243 (errorCode.service.ts). None carries an id
 * the caller could use to reach another club's data: a charge, a member, a slip, a request, a refund and a group name their
 * club in their own row, and the procs ask ClubAccessGet / MemberFeesAccessCheck with the token's user. AMOUNTS ARE INTEGER
 * EURO CENTS.
 */
const DAY = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const blankToUndefined = ({ value }: { value: unknown }): unknown => (typeof value === 'string' && value.trim() === '' ? undefined : value);

export class FamilySlipIdParam {
    @Type(() => Number) @IsInt({ message: '42237' }) @Min(1, { message: '42237' })
    FamilySlipID!: number;
}
export class InstalmentRequestIdParam {
    @Type(() => Number) @IsInt({ message: '42237' }) @Min(1, { message: '42237' })
    RequestID!: number;
}
export class RefundIdParam {
    @Type(() => Number) @IsInt({ message: '42237' }) @Min(1, { message: '42237' })
    RefundID!: number;
}
export class PaymentGroupIdParam {
    @Type(() => Number) @IsInt({ message: '42237' }) @Min(1, { message: '42237' })
    GroupID!: number;
}

/** A family slip: the open charges picked (2-30, of members the caller pays for, in one club: the proc checks). */
export class FamilySlipDto {
    @IsArray({ message: '42238' }) @ArrayMinSize(FAMILY_SLIP_MIN, { message: '42238' }) @ArrayMaxSize(FAMILY_SLIP_MAX, { message: '42238' })
    @Type(() => Number) @IsInt({ each: true, message: '42238' }) @Min(1, { each: true, message: '42238' })
    Charges!: number[];
}

export class InstalmentPartDto {
    @Matches(DAY, { message: '42239' })
    DueDate!: string;

    @Type(() => Number) @IsInt({ message: '42239' }) @Min(1, { message: '42239' }) @Max(100_000_000, { message: '42239' })
    AmountCents!: number;
}

/** The treasurer's split: the parts (2-12, adding up to the charge to the cent: the proc checks), the request it answers. */
export class InstalmentsDto {
    @IsArray({ message: '42239' }) @ArrayMinSize(INSTALMENTS_MIN, { message: '42239' }) @ArrayMaxSize(INSTALMENTS_MAX, { message: '42239' })
    @ValidateNested({ each: true }) @Type(() => InstalmentPartDto)
    Parts!: InstalmentPartDto[];

    @IsOptional() @Type(() => Number) @IsInt({ message: '42239' }) @Min(0, { message: '42239' })
    RequestID?: number;
}

/** A payer asks: how many parts, and a word for the club. */
export class InstalmentRequestDto {
    @Type(() => Number) @IsInt({ message: '42240' }) @Min(INSTALMENTS_MIN, { message: '42240' }) @Max(INSTALMENTS_MAX, { message: '42240' })
    Parts!: number;

    @IsOptional() @Transform(trim) @IsString({ message: '42240' }) @MaxLength(300, { message: '42240' })
    Note?: string;
}

/** The club refuses a request: the answer the payer reads. */
export class InstalmentRefuseDto {
    @Transform(trim) @IsString({ message: '42240' }) @MinLength(3, { message: '42240' }) @MaxLength(300, { message: '42240' })
    Note!: string;
}

/** A credit paid back. Bank: the payee's IBAN; cash: the day it was handed over (absent = today). */
export class CreditRefundDto {
    @IsIn(['cash', 'bank'], { message: '42241' })
    Method!: string;

    @Type(() => Number) @IsInt({ message: '42241' }) @Min(1, { message: '42241' }) @Max(100_000_000, { message: '42241' })
    AmountCents!: number;

    @Transform(trim) @IsString({ message: '42241' }) @MinLength(2, { message: '42241' }) @MaxLength(140, { message: '42241' })
    PayeeName!: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42241' }) @MaxLength(42, { message: '42241' })
    PayeeIban?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42241' }) @MaxLength(140, { message: '42241' })
    Description?: string;

    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42241' })
    PaidOn?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42241' }) @MaxLength(300, { message: '42241' })
    Note?: string;
}

/** A refund by bank is the outgoing line of a statement: which line. */
export class RefundLinkDto {
    @Type(() => Number) @IsInt({ message: '42241' }) @Min(1, { message: '42241' })
    TransactionID!: number;
}

/** A credit moved to a brother or sister: who agreed (one of their common payers), how, when. */
export class CreditTransferDto {
    @Type(() => Number) @IsInt({ message: '42242' }) @Min(1, { message: '42242' })
    ToMemberID!: number;

    @Type(() => Number) @IsInt({ message: '42242' }) @Min(1, { message: '42242' }) @Max(100_000_000, { message: '42242' })
    AmountCents!: number;

    @Type(() => Number) @IsInt({ message: '42242' }) @Min(1, { message: '42242' })
    AgreedByUserID!: number;

    @IsIn(CREDIT_AGREED_HOW, { message: '42242' })
    AgreedHow!: string;

    @Matches(DAY, { message: '42242' })
    AgreedOn!: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42242' }) @MaxLength(300, { message: '42242' })
    Note?: string;
}

export class FamilyAllocationDto {
    @Type(() => Number) @IsInt({ message: '42243' }) @Min(1, { message: '42243' })
    ChargeID!: number;

    @Type(() => Number) @IsInt({ message: '42243' }) @Min(1, { message: '42243' }) @Max(100_000_000, { message: '42243' })
    AmountCents!: number;
}

/** Cash for a family in one entry: the charges of the member and their brothers and sisters, the rest a credit of one of them. */
export class CashFamilyDto {
    @Type(() => Number) @IsInt({ message: '42243' }) @Min(1, { message: '42243' }) @Max(100_000_000, { message: '42243' })
    AmountCents!: number;

    @IsArray({ message: '42243' }) @ArrayMinSize(1, { message: '42243' }) @ArrayMaxSize(60, { message: '42243' })
    @ValidateNested({ each: true }) @Type(() => FamilyAllocationDto)
    Allocations!: FamilyAllocationDto[];

    @IsOptional() @Type(() => Number) @IsInt({ message: '42243' }) @Min(0, { message: '42243' })
    CreditMemberID?: number;

    @IsOptional() @Transform(trim) @IsString({ message: '42243' }) @MaxLength(140, { message: '42243' })
    PayerName?: string;

    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42243' })
    PaidOn?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42243' }) @MaxLength(300, { message: '42243' })
    Note?: string;
}

/** Accept a family line's split: whose credit the rest is (absent / 0 = the member of the slip's oldest charge). */
export class AcceptFamilyDto {
    @IsOptional() @Type(() => Number) @IsInt({ message: '42243' }) @Min(0, { message: '42243' })
    CreditMemberID?: number;
}

export class InstalmentRequestsQuery {
    @IsOptional() @IsIn(['', 'open', 'approved', 'refused', 'withdrawn'], { message: '42240' })
    Status?: string;
}

export class FamilySlipPdfQuery {
    @IsOptional() @IsIn(['hr', 'en'], { message: '42237' })
    Lang?: string;
}
