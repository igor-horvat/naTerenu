import { Transform, Type } from 'class-transformer';
import {
    ArrayMaxSize, ArrayMinSize, IsArray, IsEmail, IsIn, IsInt, IsNotEmpty, IsObject, IsOptional, IsString, Matches, MaxLength, Min, ValidateIf, ValidateNested,
} from 'class-validator';

import { ALL_PURPOSES } from '../../../../common/legal/consentTexts';
import { IsOib } from '../../../../common/validation';
import { CLAIM_RELATIONS } from '../claimRules';
import { MAX_OPTIONS, MAX_QUESTIONS, MAX_SIGNUP_CONTACTS, QUESTION_KINDS, SIGNUP_ACTIONS, SIGNUP_CONTACT_RELATIONS, SIGNUP_STATUSES, SIGNUP_WHO } from '../signupRules';

/**
 * The DTOs of the sign-up form and consents (task 11). Codes 42101-42110 (errorCode.service.ts). None carries an id
 * the caller could use to reach somebody else's data: a club's people are checked by ClubAccessGet, a parent by
 * PersonAccessCheck / MemberAccessCheck, and a request belongs to whoever sent it. NO CONSENT TEXT VERSION comes from
 * a client: the API stamps it (common/legal/consentTexts.ts).
 */
const DAY = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const lower = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim().toLowerCase() : value);
const blankToUndefined = ({ value }: { value: unknown }): unknown => (typeof value === 'string' && value.trim() === '' ? undefined : value);
const flag = ({ value }: { value: unknown }): unknown =>
    value === true || value === 1 || value === '1' || value === 'true' ? 1
        : value === false || value === 0 || value === '0' || value === 'false' ? 0 : value;
const oibDigits = ({ value }: { value: unknown }): unknown =>
    typeof value === 'string' ? (value.replace(/[\s.\-/]/g, '') === '' ? null : value.replace(/[\s.\-/]/g, '')) : value;

export class ClubSlugParam {
    @Transform(lower) @IsString({ message: '42109' }) @Matches(SLUG, { message: '42109' }) @MaxLength(60, { message: '42109' })
    Slug!: string;
}
export class SignupRequestIdParam {
    @Type(() => Number) @IsInt({ message: '42108' }) @Min(1, { message: '42108' })
    RequestID!: number;
}
export class LangQuery {
    @IsOptional() @IsIn(['hr', 'en'], { message: '42109' })
    Lang?: string;
}

// ---- the club's form (the console) ------------------------------------------------------------------------------------

export class SignupQuestionDto {
    /** 0 or absent = a new question; an id keeps the question (and what the app's drafts answered). */
    @IsOptional() @Type(() => Number) @IsInt({ message: '42102' }) @Min(0, { message: '42102' })
    QuestionID?: number;

    @IsIn(QUESTION_KINDS, { message: '42102' })
    Kind!: string;

    @Transform(trim) @IsString({ message: '42102' }) @IsNotEmpty({ message: '42102' }) @MaxLength(200, { message: '42102' })
    Label!: string;

    /** A choice's options: 2 to 20 texts. */
    @ValidateIf((o: SignupQuestionDto) => o.Kind === 'choice')
    @IsArray({ message: '42102' }) @ArrayMinSize(2, { message: '42102' }) @ArrayMaxSize(MAX_OPTIONS, { message: '42102' })
    @IsString({ each: true, message: '42102' }) @IsNotEmpty({ each: true, message: '42102' }) @MaxLength(80, { each: true, message: '42102' })
    Options?: string[];

    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42102' })
    Required?: number;
}

export class SignupFormDto {
    @Transform(flag) @IsIn([0, 1], { message: '42101' })
    Open!: number;

    @IsOptional() @IsString({ message: '42101' }) @MaxLength(2000, { message: '42101' })
    IntroText?: string;

    /** Which OPTIONAL consent purposes the form asks. */
    @IsArray({ message: '42101' }) @ArrayMaxSize(6, { message: '42101' })
    @IsIn(ALL_PURPOSES.slice(2), { each: true, message: '42101' })
    Purposes!: string[];

    /** The club's rules as a text; absent = keep. */
    @IsOptional() @IsString({ message: '42101' }) @MaxLength(20000, { message: '42101' })
    RulesText?: string;

    /** The club's public page <web>/k/<slug>: on or off, and what it shows. Absent = keep / shown. */
    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42101' })
    PublicPage?: number;
    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42101' })
    PageLogo?: number;
    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42101' })
    PageSports?: number;
    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42101' })
    PageGroups?: number;
    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42101' })
    PageContact?: number;

    /** The whole list, in order; absent = keep. */
    @IsOptional() @IsArray({ message: '42102' }) @ArrayMaxSize(MAX_QUESTIONS, { message: '42102' })
    @ValidateNested({ each: true }) @Type(() => SignupQuestionDto)
    Questions?: SignupQuestionDto[];

    /** Exactly these groups of the current season take new members; absent = keep. */
    @IsOptional() @IsArray({ message: '42101' }) @ArrayMaxSize(60, { message: '42101' })
    @Type(() => Number) @IsInt({ each: true, message: '42101' }) @Min(1, { each: true, message: '42101' })
    OpenGroupIDs?: number[];
}

// ---- a sign-up request (the app) ----------------------------------------------------------------------------------------

export class SignupContactDto {
    @Transform(trim) @IsString({ message: '42104' }) @IsNotEmpty({ message: '42104' }) @MaxLength(100, { message: '42104' })
    Name!: string;

    @IsIn(SIGNUP_CONTACT_RELATIONS, { message: '42104' })
    Relation!: string;

    @IsOptional() @Transform(blankToUndefined) @Transform(lower) @IsEmail({}, { message: '42104' }) @MaxLength(100, { message: '42104' })
    Email?: string;

    @IsOptional() @Transform(blankToUndefined) @IsString({ message: '42104' }) @Matches(/^\+?[0-9 ()/-]{6,20}$/, { message: '42104' })
    Phone?: string;
}

export class SignupAnswerDto {
    @Type(() => Number) @IsInt({ message: '42105' }) @Min(1, { message: '42105' })
    QuestionID!: number;

    @IsString({ message: '42105' }) @MaxLength(500, { message: '42105' })
    Value!: string;
}

/** What the sender signs: the notice and the rules (both required), and one yes / no per optional purpose. */
export class SignupConsentsDto {
    @Transform(flag) @IsIn([0, 1], { message: '42107' })
    Notice!: number;

    @Transform(flag) @IsIn([0, 1], { message: '42107' })
    Rules!: number;

    /** { photos_internal: 1, public_web: 0, ... }: a purpose that is absent is a "no". */
    @IsOptional() @IsObject({ message: '42107' })
    Purposes?: Record<string, unknown>;
}

export class SignupRequestDto {
    @IsIn(SIGNUP_WHO, { message: '42103' })
    Who!: string;

    /** child: a child I am already a guardian of (then the name and the date of birth are the person's). */
    @IsOptional() @Type(() => Number) @IsInt({ message: '42103' }) @Min(1, { message: '42103' })
    PersonID?: number;

    /** child, typed: I am mama, tata or skrbnik. */
    @IsOptional() @IsIn(CLAIM_RELATIONS, { message: '42103' })
    Relation?: string;

    @ValidateIf((o: SignupRequestDto) => !o.PersonID)
    @Transform(trim) @IsString({ message: '42103' }) @IsNotEmpty({ message: '42103' }) @MaxLength(50, { message: '42103' })
    Name?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42103' }) @MaxLength(50, { message: '42103' })
    Surname?: string;

    @ValidateIf((o: SignupRequestDto) => !o.PersonID)
    @Matches(DAY, { message: '42103' })
    BirthDate?: string;

    @IsOptional() @IsIn(['', 'm', 'f'], { message: '42103' })
    Sex?: string;

    /** Optional (missing data blocks nothing); its check digit is checked here, then it is encrypted for the club. */
    @IsOptional() @Transform(oibDigits) @ValidateIf((o: SignupRequestDto) => o.Oib !== null) @IsOib({ message: '42073' })
    Oib?: string | null;

    @IsOptional() @Transform(trim) @IsString({ message: '42103' }) @MaxLength(200, { message: '42103' })
    Address?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42103' }) @MaxLength(10, { message: '42103' })
    PostalCode?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42103' }) @MaxLength(80, { message: '42103' })
    City?: string;

    /** The group wanted; absent or 0 = the club decides. */
    @IsOptional() @Type(() => Number) @IsInt({ message: '42103' }) @Min(0, { message: '42103' })
    GroupID?: number;

    /** The sender's own phone. */
    @IsOptional() @Transform(blankToUndefined) @IsString({ message: '42104' }) @Matches(/^\+?[0-9 ()/-]{6,20}$/, { message: '42104' })
    Phone?: string;

    /** The child's other guardians. */
    @IsOptional() @IsArray({ message: '42104' }) @ArrayMaxSize(MAX_SIGNUP_CONTACTS, { message: '42104' })
    @ValidateNested({ each: true }) @Type(() => SignupContactDto)
    Contacts?: SignupContactDto[];

    @IsOptional() @IsArray({ message: '42105' }) @ArrayMaxSize(MAX_QUESTIONS, { message: '42105' })
    @ValidateNested({ each: true }) @Type(() => SignupAnswerDto)
    Answers?: SignupAnswerDto[];

    @IsObject({ message: '42107' }) @ValidateNested() @Type(() => SignupConsentsDto)
    Consents!: SignupConsentsDto;

    @IsOptional() @Transform(trim) @IsString({ message: '42103' }) @MaxLength(500, { message: '42103' })
    Note?: string;

    @IsOptional() @IsString({ message: '42103' }) @MaxLength(10, { message: '42103' })
    AppName?: string;

    @IsOptional() @IsString({ message: '42103' }) @MaxLength(5, { message: '42103' })
    Locale?: string;
}

export class SignupAnswerBackDto {
    @Transform(trim) @IsString({ message: '42108' }) @IsNotEmpty({ message: '42108' }) @MaxLength(500, { message: '42108' })
    Answer!: string;
}

// ---- the secretary's side -------------------------------------------------------------------------------------------

export class SignupRequestsQuery {
    @IsOptional() @IsIn([...SIGNUP_STATUSES, 'all'] as string[], { message: '42108' })
    Status?: string;
}

export class SignupDecideDto {
    @IsIn(SIGNUP_ACTIONS, { message: '42108' })
    Action!: string;

    /** approve: the group (absent or 0 = the one the request wanted). */
    @IsOptional() @Type(() => Number) @IsInt({ message: '42108' }) @Min(0, { message: '42108' })
    GroupID?: number;

    /** refuse: the reason; question: the question. */
    @IsOptional() @Transform(trim) @IsString({ message: '42108' }) @MaxLength(500, { message: '42108' })
    Text?: string;
}

// ---- consents ---------------------------------------------------------------------------------------------------------

export class ConsentItemDto {
    @IsIn(ALL_PURPOSES, { message: '42107' })
    Purpose!: string;

    @Transform(flag) @IsIn([0, 1], { message: '42107' })
    Given!: number;
}

/** ☰ -> Privole: one switch, or the first run's whole list. */
export class ConsentSetDto {
    @IsArray({ message: '42107' }) @ArrayMinSize(1, { message: '42107' }) @ArrayMaxSize(8, { message: '42107' })
    @ValidateNested({ each: true }) @Type(() => ConsentItemDto)
    Items!: ConsentItemDto[];

    @IsOptional() @IsString({ message: '42107' }) @MaxLength(10, { message: '42107' })
    AppName?: string;

    @IsOptional() @IsString({ message: '42107' }) @MaxLength(5, { message: '42107' })
    Locale?: string;
}

export class ConsentsOverviewQuery {
    @IsOptional() @Type(() => Number) @IsInt({ message: '42087' }) @Min(0, { message: '42087' })
    GroupID?: number;
}
