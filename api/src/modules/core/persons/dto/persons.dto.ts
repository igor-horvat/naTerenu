import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEmail, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';

import { GUARDIAN_RELATIONS, LEVELS, RELATIONS } from '../personRules';

/**
 * The persons' and guardians' DTOs. Codes 42051-42069 (errorCode.service.ts). None carries a level or an id the caller
 * could use to reach a person that is not theirs: every id is checked by the proc against the caller's links
 * (PersonAccessCheck).
 */

/** A calendar day, 'YYYY-MM-DD' (a DATE column): never an instant. */
const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const lower = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim().toLowerCase() : value);
const blankToUndefined = ({ value }: { value: unknown }): unknown =>
    typeof value === 'string' && value.trim() === '' ? undefined : value;

export class PersonIdParam {
    @Type(() => Number)
    @IsInt({ message: '42051' })
    @Min(1, { message: '42051' })
    PersonID!: number;
}

export class GuardianIdParam {
    @Type(() => Number)
    @IsInt({ message: '42052' })
    @Min(1, { message: '42052' })
    GuardianID!: number;
}

export class GuardianInviteIdParam {
    @Type(() => Number)
    @IsInt({ message: '42053' })
    @Min(1, { message: '42053' })
    InviteID!: number;
}

/** "Add a child": whoever adds it is its first guardian, so only a guardian's relation. */
export class AddChildDto {
    @Transform(trim)
    @IsString({ message: '42054' })
    @IsNotEmpty({ message: '42054' })
    @MaxLength(50, { message: '42054' })
    Name!: string;

    @IsOptional()
    @Transform(trim)
    @IsString({ message: '42055' })
    @MaxLength(50, { message: '42055' })
    Surname?: string;

    @Matches(DAY, { message: '42056' })
    BirthDate!: string;

    @IsOptional()
    @IsIn(['', 'm', 'f'], { message: '42057' })
    Sex?: '' | 'm' | 'f';

    @IsIn(GUARDIAN_RELATIONS as readonly string[], { message: '42058' })
    Relation!: 'mother' | 'father' | 'legal_guardian';
}

export class UpdatePersonDto {
    @IsOptional()
    @Transform(trim)
    @IsString({ message: '42054' })
    @IsNotEmpty({ message: '42054' })
    @MaxLength(50, { message: '42054' })
    Name?: string;

    @IsOptional()
    @Transform(trim)
    @IsString({ message: '42055' })
    @MaxLength(50, { message: '42055' })
    Surname?: string;

    @IsOptional()
    @Matches(DAY, { message: '42056' })
    BirthDate?: string;

    @IsOptional()
    @IsIn(['', 'm', 'f'], { message: '42057' })
    Sex?: '' | 'm' | 'f';
}

/** A guardian invites another adult for one or several of their children, or a child (16+) to an own account. */
export class GuardianInviteDto {
    @IsOptional()
    @IsIn(['guardian', 'own_account'], { message: '42059' })
    Kind?: 'guardian' | 'own_account';

    @Transform(lower)
    @IsEmail({}, { message: '42060' })
    @MaxLength(100, { message: '42060' })
    Email!: string;

    @IsOptional()
    @Transform(trim)
    @IsString({ message: '42061' })
    @MaxLength(100, { message: '42061' })
    Name?: string;

    // Required for 'guardian' (the controller refuses without it: 42062); ignored for 'own_account'.
    @IsOptional()
    @IsIn(RELATIONS as readonly string[], { message: '42062' })
    Relation?: (typeof RELATIONS)[number];

    // Empty = the relation's default (mother / father / legal guardian: full; the others: helper).
    @IsOptional()
    @Transform(blankToUndefined)
    @IsIn(LEVELS as readonly string[], { message: '42063' })
    Level?: (typeof LEVELS)[number];

    @IsArray({ message: '42064' })
    @ArrayMinSize(1, { message: '42064' })
    @ArrayMaxSize(20, { message: '42064' })
    @Type(() => Number)
    @IsInt({ each: true, message: '42064' })
    @Min(1, { each: true, message: '42064' })
    ChildIDs!: number[];
}

export class GuardianInviteDecideDto {
    @Type(() => Number)
    @IsIn([0, 1], { message: '42065' })
    Accept!: 0 | 1;
}

export class GuardianLevelDto {
    @IsIn(LEVELS as readonly string[], { message: '42063' })
    Level!: (typeof LEVELS)[number];

    @IsOptional()
    @Transform(blankToUndefined)
    @IsIn(RELATIONS as readonly string[], { message: '42062' })
    Relation?: (typeof RELATIONS)[number];
}

export class AdminUserIdParam {
    @Type(() => Number)
    @IsInt({ message: '42066' })
    @Min(1, { message: '42066' })
    UserID!: number;
}
