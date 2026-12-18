import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Matches, Min } from 'class-validator';

import { MEDICAL_LIST_FILTERS, SENSITIVE_KINDS } from '../medicalRules';

/**
 * Medical certificates' and the sensitive-data log's DTOs (task 20). Codes 42160-42164 (errorCode.service.ts). No id
 * here reaches anybody's data by itself: every proc takes the token's user and asks MedicalMemberAccess /
 * MedicalStaffAccess (staff) or MemberAccessCheck (the member's own adults). NO DTO TAKES A TEXT: a check is dates and a
 * tick (PLAN §4.11 "no diagnosis, no restriction text, no scan").
 */
const DAY = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const blankToUndefined = ({ value }: { value: unknown }): unknown => (typeof value === 'string' && value.trim() === '' ? undefined : value);
const bit = ({ value }: { value: unknown }): unknown => (value === true || value === 'true' || value === 1 || value === '1' ? 1 : value === false || value === 'false' || value === 0 || value === '0' ? 0 : value);

export class MedicalCheckIdParam {
    @Type(() => Number) @IsInt({ message: '42160' }) @Min(1, { message: '42160' })
    CheckID!: number;
}

export class MedicalMemberCheckParam {
    @Type(() => Number) @IsInt({ message: '42160' }) @Min(1, { message: '42160' })
    MemberID!: number;

    @Type(() => Number) @IsInt({ message: '42160' }) @Min(1, { message: '42160' })
    CheckID!: number;
}

export class MedicalGroupParam {
    @Type(() => Number) @IsInt({ message: '42160' }) @Min(1, { message: '42160' })
    GroupID!: number;
}

/** One exam: its day, "fit until" only when shortened, and for a minor the guardian's consent form handed in. */
export class MedicalCheckDto {
    @Matches(DAY, { message: '42161' })
    ExamDate!: string;

    /** Empty = worked out from the member's interval (the exam day + the interval - 1 day); an earlier day shortens it. */
    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42162' })
    FitUntil?: string;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42160' })
    GuardianConsent?: number;
}

export class MedicalDayQuery {
    /** The occurrence's ORIGINAL day. */
    @Matches(DAY, { message: '42160' })
    Date!: string;
}

export class MedicalListQuery {
    @IsOptional() @Transform(blankToUndefined) @Type(() => Number) @IsInt({ message: '42163' }) @Min(0, { message: '42163' })
    GroupID?: number;

    @IsOptional() @IsIn(MEDICAL_LIST_FILTERS as unknown as string[], { message: '42163' })
    Status?: string;
}

export class SensitiveLogQuery {
    @Matches(DAY, { message: '42164' })
    From!: string;

    @Matches(DAY, { message: '42164' })
    To!: string;

    @IsOptional() @Transform(blankToUndefined) @Type(() => Number) @IsInt({ message: '42164' }) @Min(0, { message: '42164' })
    MemberID?: number;

    @IsOptional() @Transform(blankToUndefined) @IsIn(SENSITIVE_KINDS as unknown as string[], { message: '42164' })
    Kind?: string;
}
