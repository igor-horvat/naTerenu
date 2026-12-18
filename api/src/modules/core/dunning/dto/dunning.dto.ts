import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsObject, IsOptional, IsString, Matches, MaxLength, Min, MinLength } from 'class-validator';

/**
 * The DTOs of reminders and debtors (task 15). Codes 42127-42130 (errorCode.service.ts). No id here reaches another
 * club's data: a member and a pause name their club in their own row, and the procs ask ClubAccessGet with the
 * token's user. The steps' contents are checked by dunningRules.ts checkSteps in the controller (42127) and again by
 * ClubDunningStepsSave (117662).
 */
const DAY = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const blankToUndefined = ({ value }: { value: unknown }): unknown => (typeof value === 'string' && value.trim() === '' ? undefined : value);

export class DunningStepsDto {
    /** [{ StepKey, Enabled, Days, Push, Email, WithSlip, WithCard, TextHr, TextEn }], 1..4 steps (a missing one keeps what it has). */
    @IsArray({ message: '42127' }) @ArrayMinSize(1, { message: '42127' }) @ArrayMaxSize(4, { message: '42127' })
    @IsObject({ each: true, message: '42127' })
    Steps!: Record<string, unknown>[];
}

export class DunningDayQuery {
    /** Another day than today: only in the code profile (118602 elsewhere). */
    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42129' })
    Day?: string;
}

export class DebtorsQuery {
    @IsOptional() @Transform(blankToUndefined) @Type(() => Number) @IsInt({ message: '42129' }) @Min(0, { message: '42129' })
    GroupID?: number;
}

export class DunningSentQuery {
    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42129' })
    From?: string;

    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42129' })
    To?: string;

    @IsOptional() @Transform(blankToUndefined) @Type(() => Number) @IsInt({ message: '42129' }) @Min(0, { message: '42129' })
    MemberID?: number;
}

export class DunningPauseDto {
    /** The last day of the pause (after today, at most a year ahead: 117663). */
    @Matches(DAY, { message: '42128' })
    Until!: string;

    /** Why (seen by the treasurer and the president only). */
    @Transform(trim) @IsString({ message: '42128' }) @MinLength(3, { message: '42128' }) @MaxLength(300, { message: '42128' })
    Reason!: string;
}

export class PauseIdParam {
    @Type(() => Number) @IsInt({ message: '42130' }) @Min(1, { message: '42130' })
    PauseID!: number;
}

export class DunningSampleQuery {
    @IsOptional() @Transform(blankToUndefined) @IsString({ message: '42129' }) @Matches(/^(before|after|warning|monthly)$/, { message: '42129' })
    Step?: string;

    @IsOptional() @Transform(blankToUndefined) @Matches(/^(hr|en)$/, { message: '42129' })
    Lang?: string;
}
