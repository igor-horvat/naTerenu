import { Transform, Type } from 'class-transformer';
import {
    ArrayMaxSize, ArrayMinSize, IsArray, IsEmail, IsIn, IsInt, IsOptional, IsString, Matches, MaxLength, Min, MinLength, ValidateNested,
} from 'class-validator';

import { CLAIM_AS, CLAIM_RELATIONS, CORRECTION_FIELDS, INVITE_RELATIONS, REQUEST_KINDS } from '../claimRules';

/**
 * The DTOs of guardians, invitations and claims (task 10). Codes 42092-42099 (errorCode.service.ts). None carries an
 * id the caller could use to reach a member that is not theirs: every id is checked by the proc (ClubAccessGet for
 * the club's people, MemberAccessCheck for a parent or a member).
 */
const DAY = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const lower = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim().toLowerCase() : value);
const flag = ({ value }: { value: unknown }): unknown =>
    value === true || value === 1 || value === '1' || value === 'true' ? 1
        : value === false || value === 0 || value === '0' || value === 'false' ? 0 : value;

/** The members picked for a batch of invitations, or of letters. */
export class MemberIdsDto {
    @IsArray({ message: '42092' }) @ArrayMinSize(1, { message: '42092' }) @ArrayMaxSize(500, { message: '42092' })
    @Type(() => Number) @IsInt({ each: true, message: '42092' }) @Min(1, { each: true, message: '42092' })
    MemberIDs!: number[];
}

/** One invitation from a member's page: the second parent, an address the record did not have, or the member's own. */
export class MemberInviteOneDto {
    @Transform(lower) @IsEmail({}, { message: '42095' }) @MaxLength(100, { message: '42095' })
    Email!: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42095' }) @MaxLength(100, { message: '42095' })
    Name?: string;

    @IsIn(INVITE_RELATIONS as unknown as string[], { message: '42095' })
    Relation!: string;
}

export class MemberInviteIdParam {
    @Type(() => Number) @IsInt({ message: '42099' }) @Min(1, { message: '42099' })
    InviteID!: number;
}
export class MemberRequestIdParam {
    @Type(() => Number) @IsInt({ message: '42099' }) @Min(1, { message: '42099' })
    RequestID!: number;
}
export class MemberGuardianParam {
    @Type(() => Number) @IsInt({ message: '42071' }) @Min(1, { message: '42071' })
    MemberID!: number;

    @Type(() => Number) @IsInt({ message: '42099' }) @Min(1, { message: '42099' })
    GuardianID!: number;
}

/** "An existing account confirms": yes or no; who they are; and, for a record nobody claimed, "it is my child X". */
export class MemberInviteDecideDto {
    @Transform(flag) @IsIn([0, 1], { message: '42099' })
    Accept!: number;

    @IsOptional() @IsIn(CLAIM_RELATIONS as unknown as string[], { message: '42094' })
    Relation?: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42094' }) @Min(1, { message: '42094' })
    PersonID?: number;
}

/** POST /invites/:Token/accept: the same two answers, when the invitation is a club's claim invitation. */
export class InviteAcceptDto {
    @IsOptional() @IsIn(CLAIM_RELATIONS as unknown as string[], { message: '42094' })
    Relation?: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42094' }) @Min(1, { message: '42094' })
    PersonID?: number;
}

/** The code as typed or scanned: its shape is checked in the controller, so a malformed one counts as a wrong try. */
export class ClaimCodeDto {
    @IsString({ message: '42093' }) @MinLength(1, { message: '42093' }) @MaxLength(40, { message: '42093' })
    Code!: string;
}
export class ClaimDto extends ClaimCodeDto {
    @IsIn(CLAIM_AS as unknown as string[], { message: '42094' })
    As!: string;

    @IsOptional() @IsIn(CLAIM_RELATIONS as unknown as string[], { message: '42094' })
    Relation?: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42094' }) @Min(1, { message: '42094' })
    PersonID?: number;
}

export class GuardianEndDto {
    @Transform(trim) @IsString({ message: '42096' }) @MinLength(3, { message: '117549' }) @MaxLength(200, { message: '42096' })
    Reason!: string;
}

export class MemberPayerDto {
    /** The link of the adult who pays; 0 = every guardian. */
    @Type(() => Number) @IsInt({ message: '42099' }) @Min(0, { message: '42099' })
    GuardianID!: number;
}

/** My own contact for this member and the member's address: each absent field is kept. */
export class MemberContactMineDto {
    @IsOptional() @Transform(trim) @IsString({ message: '42097' }) @MaxLength(20, { message: '42097' }) @Matches(/^$|^\+?[0-9 ()\-/]{5,20}$/, { message: '42097' })
    Phone?: string;

    @IsOptional() @Transform(lower) @IsEmail({}, { message: '42097' }) @MaxLength(100, { message: '42097' })
    Email?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42097' }) @MaxLength(200, { message: '42097' })
    Address?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42097' }) @MaxLength(10, { message: '42097' })
    PostalCode?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42097' }) @MaxLength(80, { message: '42097' })
    City?: string;
}

export class CorrectionDto {
    @IsIn(CORRECTION_FIELDS as unknown as string[], { message: '42098' })
    Field!: string;

    @Transform(trim) @IsString({ message: '42098' }) @MaxLength(100, { message: '42098' })
    Value!: string;
}
/** A guardian's request: corrections of statutory fields (one or several), or leaving the club. */
export class MemberRequestDto {
    @IsIn(REQUEST_KINDS as unknown as string[], { message: '42098' })
    Kind!: string;

    @IsOptional() @IsArray({ message: '42098' }) @ArrayMaxSize(4, { message: '42098' }) @ValidateNested({ each: true }) @Type(() => CorrectionDto)
    Corrections?: CorrectionDto[];

    @IsOptional() @Transform(trim) @IsString({ message: '42098' }) @MaxLength(500, { message: '42098' })
    Note?: string;
}

export class MemberRequestDecideDto {
    @Transform(flag) @IsIn([0, 1], { message: '42099' })
    Accept!: number;

    @IsOptional() @Transform(trim) @IsString({ message: '42096' }) @MaxLength(200, { message: '42096' })
    Reason?: string;

    /** Accepting a "leave": the end date the club sets (absent = today). */
    @IsOptional() @Matches(DAY, { message: '42074' })
    LeftDate?: string;
}

export class MemberRequestsQuery {
    @IsOptional() @IsIn(['open', 'all'], { message: '42098' })
    Status?: string;
}
export class InvitePreviewQuery {
    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42099' })
    Seen?: number;
}
export class KeepGuardiansDto {
    @Transform(flag) @IsIn([0, 1], { message: '42099' })
    Keep!: number;
}

