import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';

import { BACKGROUND_PERSON_KINDS, BAN_KINDS, BAN_LIFT_REASONS, BAN_STEPS, BAN_STEP_STATES } from '../backgroundRules';

/**
 * The coach register's and criminal-record certificates' DTOs (task 21). Codes 42165-42173 (errorCode.service.ts). No id
 * here reaches anybody's data by itself: every proc takes the token's user and asks ClubAccessGet / BackgroundAccess.
 * NO DTO OF A CHECK OR A BAN TAKES A TEXT: a check is dates and "clear", a ban a kind and dates, a lift a reason from a list
 * (PLAN §4.13 "no document, no content", "never the offence").
 */
const DAY = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const blankToUndefined = ({ value }: { value: unknown }): unknown => (typeof value === 'string' && value.trim() === '' ? undefined : value);
/** A field that may be CLEARED: '' and null both mean "empty it". */
const blankToNull = ({ value }: { value: unknown }): unknown => (value === '' || (typeof value === 'string' && value.trim() === '') ? null : value);
const bit = ({ value }: { value: unknown }): unknown => (value === true || value === 'true' || value === 1 || value === '1' ? 1 : value === false || value === 'false' || value === 0 || value === '0' ? 0 : value);
const bitOrNull = ({ value }: { value: unknown }): unknown => (value === null || value === '' ? null : bit({ value }));
const numOrNull = ({ value }: { value: unknown }): unknown => (value === null || value === '' ? null : typeof value === 'string' && /^-?\d+$/.test(value) ? Number(value) : value);

export class CoachUserParam {
    @Type(() => Number) @IsInt({ message: '42165' }) @Min(1, { message: '42165' })
    ClubID!: number;

    @Type(() => Number) @IsInt({ message: '42165' }) @Min(1, { message: '42165' })
    CoachUserID!: number;
}

export class ProposalIdParam {
    @Type(() => Number) @IsInt({ message: '42165' }) @Min(1, { message: '42165' })
    ProposalID!: number;
}

export class CoachGroupParam {
    @Type(() => Number) @IsInt({ message: '42165' }) @Min(1, { message: '42165' })
    GroupID!: number;
}

/**
 * A coach's profile (CoachProfileSave), or what a coach proposes about their own (CoachProposalCreate): ONLY THE KEYS SENT
 * change; null (or '') empties a field. The ranges are the proc's (CoachProfileApply: 117905 / 117911 / 117912).
 */
export class CoachProfileDto {
    @IsOptional() @Transform(numOrNull) @IsInt({ message: '42167' }) @Min(1, { message: '42167' }) @Max(5, { message: '42167' })
    Level?: number | null;

    @IsOptional() @Transform(bitOrNull) @IsIn([0, 1], { message: '42170' })
    InRegister?: 0 | 1 | null;

    @IsOptional() @Transform(blankToNull) @IsString({ message: '42167' }) @MaxLength(30, { message: '42167' })
    RegisterNumber?: string | null;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42170' })
    Pedagogical?: 0 | 1;

    @IsOptional() @Transform(blankToNull) @IsString({ message: '42167' }) @MaxLength(101, { message: '42167' })
    MentorName?: string | null;

    @IsOptional() @Transform(numOrNull) @IsInt({ message: '42167' }) @Min(1, { message: '42167' }) @Max(5, { message: '42167' })
    MentorLevel?: number | null;

    @IsOptional() @Transform(blankToNull) @IsString({ message: '42167' }) @MaxLength(40, { message: '42167' })
    LicenceNumber?: string | null;

    @IsOptional() @Transform(blankToNull) @Matches(DAY, { message: '42166' })
    LicenceValidUntil?: string | null;

    @IsOptional() @Transform(numOrNull) @IsInt({ message: '42167' }) @Min(0, { message: '42167' }) @Max(2000, { message: '42167' })
    TrainingHours?: number | null;

    @IsOptional() @Transform(blankToNull) @Matches(DAY, { message: '42166' })
    TrainingFrom?: string | null;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42170' })
    HasContract?: 0 | 1;

    @IsOptional() @Transform(blankToNull) @Matches(DAY, { message: '42166' })
    ContractFrom?: string | null;

    @IsOptional() @Transform(blankToNull) @Matches(DAY, { message: '42166' })
    BirthDate?: string | null;
}

export class CoachProposalDecideDto {
    @Transform(bit) @IsIn([0, 1], { message: '42171' })
    Accept!: 0 | 1;

    @IsOptional() @IsString({ message: '42171' }) @MaxLength(200, { message: '42171' }) @Matches(/^[^\r\n]*$/, { message: '42171' })
    Reason?: string;
}

export class BackgroundCheckIdParam {
    @Type(() => Number) @IsInt({ message: '42165' }) @Min(1, { message: '42165' })
    CheckID!: number;
}

export class BackgroundClubCheckParam {
    @Type(() => Number) @IsInt({ message: '42165' }) @Min(1, { message: '42165' })
    ClubID!: number;

    @Type(() => Number) @IsInt({ message: '42165' }) @Min(1, { message: '42165' })
    CheckID!: number;
}

export class BackgroundPersonParam {
    @Type(() => Number) @IsInt({ message: '42165' }) @Min(1, { message: '42165' })
    ClubID!: number;

    @Type(() => Number) @IsInt({ message: '42165' }) @Min(1, { message: '42165' })
    SubjectUserID!: number;
}

export class BgPersonIdParam {
    @Type(() => Number) @IsInt({ message: '42165' }) @Min(1, { message: '42165' })
    BgPersonID!: number;
}

export class BanIdParam {
    @Type(() => Number) @IsInt({ message: '42165' }) @Min(1, { message: '42165' })
    BanID!: number;
}

/** A posebno uvjerenje: whose (a new one), the three days and "clear", the next check only when earlier. Nothing else. */
export class BackgroundCheckDto {
    /** Whose check (a new one); a change keeps the row's person. */
    @IsOptional() @Type(() => Number) @IsInt({ message: '42165' }) @Min(1, { message: '42165' })
    UserID?: number;

    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42166' })
    ConsentOn?: string;

    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42166' })
    RequestedOn?: string;

    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42166' })
    IssuedOn?: string;

    /** "Clear: yes" -- needed with IssuedOn (a certificate that is not clear is a ban, not a check). */
    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42170' })
    Clear?: 0 | 1;

    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42166' })
    NextCheckOn?: string;
}

/** "Ne smije raditi s djecom od <date>": whose, a pending case or a conviction, the day. NO OFFENCE: there is no such field. */
export class ChildWorkBanDto {
    @Type(() => Number) @IsInt({ message: '42165' }) @Min(1, { message: '42165' })
    UserID!: number;

    @IsIn(BAN_KINDS as unknown as string[], { message: '42168' })
    Kind!: string;

    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42166' })
    FromDate?: string;

    /** A conviction: the day the club learned of it (the three steps count from it); empty = FromDate (or today for a pending case). */
    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42166' })
    ConvictionOn?: string;
}

export class BanStepDto {
    @IsIn(BAN_STEPS as unknown as string[], { message: '42168' })
    Step!: string;

    @IsIn(BAN_STEP_STATES as unknown as string[], { message: '42168' })
    State!: string;

    @ValidateIf((o: BanStepDto) => o.DoneOn !== undefined) @Transform(blankToUndefined) @Matches(DAY, { message: '42166' })
    DoneOn?: string;
}

export class BanLiftDto {
    @IsIn(BAN_LIFT_REASONS as unknown as string[], { message: '42168' })
    Reason!: string;
}

export class BackgroundPersonAddDto {
    @Type(() => Number) @IsInt({ message: '42165' }) @Min(1, { message: '42165' })
    UserID!: number;

    @IsIn(BACKGROUND_PERSON_KINDS as unknown as string[], { message: '42169' })
    Kind!: string;
}

export class BackgroundOptionsQuery {
    @IsOptional() @IsString({ message: '42172' }) @MaxLength(60, { message: '42172' })
    Search?: string;
}
