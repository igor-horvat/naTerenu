import { Transform, Type } from 'class-transformer';
import {
    ArrayMaxSize, IsArray, IsEmail, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, Equals,
    Validate, ValidateIf, ValidatorConstraint, ValidatorConstraintInterface,
} from 'class-validator';

import { CustomPassword, IsHrIban, IsOib, IsPhone, normaliseIban } from '../../../../common/validation';
import { BOOKKEEPING, CLUB_FEATURES, CLUB_ROLES, CLUB_STATUSES, LEGAL_FORMS, SLUG_RE, SPORT_KINDS } from '../clubRules';
import { MEDICAL_MONTHS_MAX, MEDICAL_MONTHS_MIN, PLACE_KINDS, REQUEST_ROLES, REQUEST_STATUSES } from '../onboardingRules';

/**
 * The club DTOs. Codes 42001-42049 (errorCode.service.ts); 42041-42049 are the onboarding's (task 07). None of them carries an id the caller could use to reach a
 * club that is not theirs: every id is checked by the proc against the caller's roles (ClubAccessGet).
 */

/** A calendar day, 'YYYY-MM-DD' (a DATE column): never an instant. */
const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** '' and whitespace become undefined, so an empty optional field is simply absent. */
const blankToUndefined = ({ value }: { value: unknown }): unknown =>
    typeof value === 'string' && value.trim() === '' ? undefined : value;
const lower = ({ value }: { value: unknown }): unknown =>
    typeof value === 'string' ? (value.trim() === '' ? undefined : value.trim().toLowerCase()) : value;
const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
/** true / false / 1 / 0 as 1 / 0. */
const flag = ({ value }: { value: unknown }): unknown =>
    value === true || value === 1 || value === '1' || value === 'true' ? 1
        : value === false || value === 0 || value === '0' || value === 'false' ? 0 : value;

/**
 * THE SPORTS A NEW CLUB NAMES (task 69, "Koji sport?"): at most 10, each { SportID: a positive integer, Name?: Ostalo's
 * typed name, at most 60 }. The proc (SportsPick) checks each against the list, and Ostalo's name (2..60).
 */
export interface SportPick { SportID: number; Name?: string }
export const MAX_CLUB_SPORTS = 10;
@ValidatorConstraint({ name: 'sportsPick', async: false })
export class SportsPickRule implements ValidatorConstraintInterface {
    validate(value: unknown): boolean {
        return Array.isArray(value) && value.length <= MAX_CLUB_SPORTS && value.every((x) =>
            x !== null && typeof x === 'object' && Number.isInteger((x as SportPick).SportID) && (x as SportPick).SportID > 0
            && ((x as SportPick).Name === undefined || (typeof (x as SportPick).Name === 'string' && ((x as SportPick).Name as string).trim().length <= 60)));
    }
}
/** The sports as the proc reads them: the names trimmed, '' for none. */
export const sportsJson = (sports: readonly SportPick[] | undefined): string | null =>
    sports === undefined ? null : JSON.stringify(sports.map((x) => ({ SportID: x.SportID, Name: (x.Name ?? '').trim() })));

export class ClubIdParam {
    @Type(() => Number)
    @IsInt({ message: '42001' })
    @Min(1, { message: '42001' })
    ClubID!: number;
}

export class ClubRoleIdParam {
    @Type(() => Number)
    @IsInt({ message: '42002' })
    @Min(1, { message: '42002' })
    ClubRoleID!: number;
}

export class InviteIdParam {
    @Type(() => Number)
    @IsInt({ message: '42003' })
    @Min(1, { message: '42003' })
    InviteID!: number;
}

export class ContractIdParam {
    @Type(() => Number)
    @IsInt({ message: '42004' })
    @Min(1, { message: '42004' })
    ContractID!: number;
}

export class BankAccountParam {
    @Type(() => Number)
    @IsInt({ message: '42001' })
    @Min(1, { message: '42001' })
    ClubID!: number;

    @Type(() => Number)
    @IsInt({ message: '42005' })
    @Min(1, { message: '42005' })
    BankAccountID!: number;
}

export class InviteTokenParam {
    // The token is a UUIDv4 (inviteToken.ts); anything else cannot be one.
    @IsUUID(4, { message: '42029' })
    Token!: string;
}

/** The active club of "Klub" mode; 0 = none. */
export class SetActiveClubDto {
    @Type(() => Number)
    @IsInt({ message: '42001' })
    @Min(0, { message: '42001' })
    ClubID!: number;
}

/** Give a role by e-mail. A coach's and a team manager's role names its groups. */
export class RoleInviteDto {
    @Transform(lower)
    @IsEmail({}, { message: '42006' })
    @MaxLength(100, { message: '42006' })
    Email!: string;

    @IsOptional()
    @Transform(trim)
    @IsString({ message: '42007' })
    @MaxLength(100, { message: '42007' })
    Name?: string;

    @IsIn(CLUB_ROLES as readonly string[], { message: '42008' })
    Role!: (typeof CLUB_ROLES)[number];

    @IsOptional()
    @IsArray({ message: '42009' })
    @ArrayMaxSize(40, { message: '42009' })
    @Type(() => Number)
    @IsInt({ each: true, message: '42009' })
    @Min(1, { each: true, message: '42009' })
    GroupIDs?: number[];
}

export class RoleGroupsDto {
    @IsArray({ message: '42009' })
    @ArrayMaxSize(40, { message: '42009' })
    @Type(() => Number)
    @IsInt({ each: true, message: '42009' })
    @Min(1, { each: true, message: '42009' })
    GroupIDs!: number[];
}

/**
 * The president changes the club's data, the tax profile and the settings. Every field is optional: only what is
 * sent changes. The OIB, the slug and the status are not here (our admin's).
 */
export class UpdateClubDto {
    @IsOptional() @Transform(trim) @IsString({ message: '42010' }) @IsNotEmpty({ message: '42010' }) @MaxLength(200, { message: '42010' })
    LegalName?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42011' }) @IsNotEmpty({ message: '42011' }) @MaxLength(60, { message: '42011' })
    ShortName?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42012' }) @MaxLength(200, { message: '42012' })
    Address?: string;

    @IsOptional() @Transform(trim) @Matches(/^(\d{5})?$/, { message: '42013' })
    PostalCode?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42012' }) @MaxLength(80, { message: '42012' })
    City?: string;

    @IsOptional() @IsIn(LEGAL_FORMS as readonly string[], { message: '42014' })
    LegalForm?: (typeof LEGAL_FORMS)[number];

    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42015' })
    InVat?: 0 | 1;

    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42015' })
    ProfitTaxPayer?: 0 | 1;

    @IsOptional() @IsIn(BOOKKEEPING as readonly string[], { message: '42016' })
    Bookkeeping?: (typeof BOOKKEEPING)[number];

    @IsOptional() @Transform(trim) @IsString({ message: '42017' }) @MaxLength(20, { message: '42017' })
    RnoNumber?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42017' }) @MaxLength(20, { message: '42017' })
    RegistryNumber?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42017' }) @MaxLength(10, { message: '42017' })
    ActivityCode?: string;

    @IsOptional() @ValidateIf((_o, v) => v !== null) @Type(() => Number) @IsInt({ message: '42018' }) @Min(1800, { message: '42018' }) @Max(2100, { message: '42018' })
    FoundedYear?: number | null;

    @IsOptional() @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
    @ValidateIf((_o, v) => v !== '') @IsEmail({}, { message: '42006' }) @MaxLength(100, { message: '42006' })
    ContactEmail?: string;

    @IsOptional() @Transform(trim) @ValidateIf((_o, v) => v !== '') @IsPhone({ message: '42019' })
    ContactPhone?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42020' }) @MaxLength(200, { message: '42020' }) @Matches(/^(https?:\/\/\S+)?$/i, { message: '42020' })
    Website?: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42021' }) @Min(1, { message: '42021' }) @Max(28, { message: '42021' })
    ChargeRunDay?: number;

    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42015' })
    AutoIssueCharges?: 0 | 1;

    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42015' })
    PhotosInMinorsChats?: 0 | 1;

    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42015' })
    ParentChats?: 0 | 1;

    /** Task 21: the secretary sees criminal-record certificates too. Changing it needs the step-up (it widens who sees them). */
    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42015' })
    SecretarySeesBackground?: 0 | 1;

    /** Task 21: the club's interval for a new criminal-record check, in months (default 12: the law sets none). */
    @IsOptional() @Type(() => Number) @IsInt({ message: '42173' }) @Min(1, { message: '42173' }) @Max(36, { message: '42173' })
    BackgroundMonths?: number;

    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42015' })
    MembersSeeList?: 0 | 1;

    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42015' })
    ManagersTakeAttendance?: 0 | 1;

    /** Task 16: a team manager writes events of own groups as a coach does (default 1). */
    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42015' })
    ManagersEditEvents?: 0 | 1;

    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42015' })
    PublicPage?: 0 | 1;
}

/** A bank account of the club: the president, behind the password step-up (the guard takes `Password` out of the body). */
export class BankAccountDto {
    @Transform(({ value }: { value: unknown }) => normaliseIban(value))
    @IsHrIban({ message: '42022' })
    Iban!: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42023' }) @MaxLength(100, { message: '42023' })
    BankName?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42023' }) @MaxLength(200, { message: '42023' })
    HolderName?: string;

    // Euro cents.
    @IsOptional() @Type(() => Number) @IsInt({ message: '42024' }) @Min(-100000000000, { message: '42024' }) @Max(100000000000, { message: '42024' })
    OpeningBalance?: number;

    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42025' })
    OpeningDate?: string;

    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42015' })
    IsDefault?: 0 | 1;

    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42015' })
    Active?: 0 | 1;
}

/** Accept an invitation with no session: name, password, the two consents (phone optional). */
export class InviteSignUpDto {
    @Transform(trim)
    @IsString({ message: '42030' })
    @IsNotEmpty({ message: '42030' })
    @MaxLength(50, { message: '42030' })
    Name!: string;

    @IsOptional()
    @Transform(trim)
    @IsString({ message: '42031' })
    @MaxLength(50, { message: '42031' })
    Surname?: string;

    @Validate(CustomPassword, { message: '40102' })
    Password!: string;

    @IsOptional()
    @Transform(blankToUndefined)
    @IsPhone({ message: '42019' })
    Phone?: string;

    // Consent: both must be given (115663). The VERSION recorded is the API's, never the client's.
    @Equals(true, { message: '115663' })
    AcceptPrivacy!: boolean;

    @Equals(true, { message: '115663' })
    AcceptTerms!: boolean;

    @IsOptional()
    @IsIn(['naterenu', 'srv', 'web'], { message: '42032' })
    AppName?: string;

    @IsOptional()
    @IsString({ message: '42033' })
    @MaxLength(5, { message: '42033' })
    Locale?: string;

    /** A club's claim invitation (Kind member, task 10): the new account says it is the child's mama, tata or skrbnik. */
    @IsOptional() @IsIn(['mother', 'father', 'legal_guardian'], { message: '42094' })
    Relation?: string;
}

// ---- our admin --------------------------------------------------------------------------------------------------

/** Create a club with its first president's e-mail (PLAN §3.1 step 3). */
export class AdminCreateClubDto {
    @Transform(trim)
    @IsOib({ message: '42034' })
    Oib!: string;

    @Transform(trim) @IsString({ message: '42010' }) @IsNotEmpty({ message: '42010' }) @MaxLength(200, { message: '42010' })
    LegalName!: string;

    @Transform(trim) @IsString({ message: '42011' }) @IsNotEmpty({ message: '42011' }) @MaxLength(60, { message: '42011' })
    ShortName!: string;

    // Empty = made from the short name (slugOf).
    @IsOptional() @Transform(lower) @Matches(SLUG_RE, { message: '42035' })
    Slug?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42012' }) @MaxLength(200, { message: '42012' })
    Address?: string;

    @IsOptional() @Transform(trim) @Matches(/^(\d{5})?$/, { message: '42013' })
    PostalCode?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42012' }) @MaxLength(80, { message: '42012' })
    City?: string;

    @IsOptional() @IsIn(LEGAL_FORMS as readonly string[], { message: '42014' })
    LegalForm?: (typeof LEGAL_FORMS)[number];

    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42015' })
    InVat?: 0 | 1;

    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42015' })
    ProfitTaxPayer?: 0 | 1;

    @IsOptional() @IsIn(BOOKKEEPING as readonly string[], { message: '42016' })
    Bookkeeping?: (typeof BOOKKEEPING)[number];

    // The first president: invited (or added at once, when that verified account exists) right after the club is made.
    @Transform(lower)
    @IsEmail({}, { message: '42006' })
    @MaxLength(100, { message: '42006' })
    PresidentEmail!: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42007' }) @MaxLength(100, { message: '42007' })
    PresidentName?: string;

    /** Task 69, "Koji sport?": the club's sports, each a section at once with the sport's default interval. */
    @IsOptional() @Validate(SportsPickRule, { message: '42205' })
    Sports?: SportPick[];
}

export class AdminClubStatusDto {
    @IsIn(CLUB_STATUSES as readonly string[], { message: '42036' })
    Status!: (typeof CLUB_STATUSES)[number];
}

export class AdminClubPlanDto {
    @Type(() => Number)
    @IsIn([1, 2], { message: '42037' })
    PlanID!: 1 | 2;
}

/** The contract record of a club (the DPA above all). ContractID in the path = change it; without = a new one. */
export class AdminContractDto {
    @IsIn(['dpa', 'terms', 'other'], { message: '42038' })
    Kind!: 'dpa' | 'terms' | 'other';

    @IsIn(['draft', 'signed', 'ended'], { message: '42039' })
    Status!: 'draft' | 'signed' | 'ended';

    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42025' })
    SignedOn?: string;

    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42025' })
    EndedOn?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42040' }) @MaxLength(100, { message: '42040' })
    SignedByName?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42040' }) @MaxLength(500, { message: '42040' })
    PlanTerms?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42040' }) @MaxLength(1000, { message: '42040' })
    Notes?: string;
}

// ---- club onboarding (task 07) ----------------------------------------------------------------------------------

export class ClubRequestIdParam {
    @Type(() => Number)
    @IsInt({ message: '42041' })
    @Min(1, { message: '42041' })
    RequestID!: number;
}

/** The lookup by OIB: the checksum is checked here and again in the proc. */
export class RnoLookupParam {
    @Transform(trim)
    @IsOib({ message: '42034' })
    Oib!: string;
}

/**
 * A club request (PLAN §3.1 steps 1-3): the OIB, the looked-up or typed data, the tax profile, the role the asker
 * holds. The asker uploads nothing. When the asker is not the president, the president's e-mail is required: the
 * approval invites them.
 */
export class ClubRequestDto {
    @Transform(trim)
    @IsOib({ message: '42034' })
    Oib!: string;

    @Transform(trim) @IsString({ message: '42010' }) @IsNotEmpty({ message: '42010' }) @MaxLength(200, { message: '42010' })
    LegalName!: string;

    // Empty = the first 60 characters of the legal name.
    @IsOptional() @Transform(blankToUndefined) @IsString({ message: '42011' }) @MaxLength(60, { message: '42011' })
    ShortName?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42012' }) @MaxLength(200, { message: '42012' })
    Address?: string;

    @IsOptional() @Transform(trim) @Matches(/^(\d{5})?$/, { message: '42013' })
    PostalCode?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42012' }) @MaxLength(80, { message: '42012' })
    City?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42017' }) @MaxLength(20, { message: '42017' })
    RnoNumber?: string;

    // The tax profile (PLAN §3.1 step 2): all five are asked.
    @IsIn(LEGAL_FORMS as readonly string[], { message: '42014' })
    LegalForm!: (typeof LEGAL_FORMS)[number];

    @Transform(flag) @IsIn([0, 1], { message: '42015' })
    InVat!: 0 | 1;

    @Transform(flag) @IsIn([0, 1], { message: '42015' })
    ProfitTaxPayer!: 0 | 1;

    @IsIn(BOOKKEEPING as readonly string[], { message: '42016' })
    Bookkeeping!: (typeof BOOKKEEPING)[number];

    @Type(() => Number) @IsInt({ message: '42018' }) @Min(1800, { message: '42018' }) @Max(2100, { message: '42018' })
    FoundedYear!: number;

    @IsIn(REQUEST_ROLES as readonly string[], { message: '42042' })
    RoleClaimed!: (typeof REQUEST_ROLES)[number];

    @ValidateIf((o: ClubRequestDto) => o.RoleClaimed !== 'president')
    @Transform(lower)
    @IsEmail({}, { message: '42043' })
    @MaxLength(100, { message: '42043' })
    PresidentEmail?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42007' }) @MaxLength(100, { message: '42007' })
    PresidentName?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42040' }) @MaxLength(500, { message: '42040' })
    Note?: string;

    /** Task 69, "Koji sport?" (after Godina osnivanja): the approval makes a section of each. Absent from an older client. */
    @IsOptional() @Validate(SportsPickRule, { message: '42205' })
    Sports?: SportPick[];
}

/** Our admin refuses a club request: the reason is what the asker reads. */
export class AdminRequestRefuseDto {
    @Transform(trim)
    @IsString({ message: '42044' })
    @IsNotEmpty({ message: '42044' })
    @MaxLength(500, { message: '42044' })
    Reason!: string;
}

export class AdminRequestsQuery {
    @IsOptional() @Transform(blankToUndefined) @IsIn(REQUEST_STATUSES as readonly string[], { message: '42039' })
    status?: (typeof REQUEST_STATUSES)[number];
}

/** Apply a staged RNO file: the token its dry run answered. */
export class RnoApplyDto {
    @IsUUID(4, { message: '42049' })
    Token!: string;
}

export class SectionParam {
    @Type(() => Number) @IsInt({ message: '42001' }) @Min(1, { message: '42001' })
    ClubID!: number;

    @Type(() => Number) @IsInt({ message: '42045' }) @Min(1, { message: '42045' })
    SectionID!: number;
}

/**
 * A sport of the club with its medical interval: 12 or 24 months, or shorter. Since task 69 by its SPORT OF THE LIST
 * (SportID; `Sport` is then only Ostalo's typed name); without a SportID the name alone, as before (the proc finds the
 * sport by the name, else Ostalo). MedicalMonths absent = the sport's default (Sports.MedicalMonths).
 */
export class SectionDto {
    @IsOptional() @Type(() => Number) @IsInt({ message: '42204' }) @Min(1, { message: '42204' })
    SportID?: number;

    @ValidateIf((o: SectionDto) => o.SportID === undefined || (o.Sport !== undefined && o.Sport !== ''))
    @Transform(trim) @IsString({ message: '42045' }) @IsNotEmpty({ message: '42045' }) @MaxLength(60, { message: '42045' })
    Sport?: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42046' }) @Min(MEDICAL_MONTHS_MIN, { message: '42046' }) @Max(MEDICAL_MONTHS_MAX, { message: '42046' })
    MedicalMonths?: number;

    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42015' })
    Active?: 0 | 1;
}

export class PlaceParam {
    @Type(() => Number) @IsInt({ message: '42001' }) @Min(1, { message: '42001' })
    ClubID!: number;

    @Type(() => Number) @IsInt({ message: '42047' }) @Min(1, { message: '42047' })
    PlaceID!: number;
}

/** A place of the club: a field, a hall, another place. */
export class PlaceDto {
    @Transform(trim) @IsString({ message: '42047' }) @IsNotEmpty({ message: '42047' }) @MaxLength(100, { message: '42047' })
    Name!: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42012' }) @MaxLength(200, { message: '42012' })
    Address?: string;

    @IsIn(PLACE_KINDS as readonly string[], { message: '42047' })
    Kind!: (typeof PLACE_KINDS)[number];

    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42015' })
    Active?: 0 | 1;
}

/** The safeguarding contact: somebody with a role in the club (the proc checks); 0 = nobody. */
export class SafeguardingDto {
    @Type(() => Number) @IsInt({ message: '42048' }) @Min(0, { message: '42048' })
    UserID!: number;
}

/** Postavke kluba › Moduli (task 69): the president switches an offered feature. */
export class FeatureParam {
    @Type(() => Number) @IsInt({ message: '42001' }) @Min(1, { message: '42001' })
    ClubID!: number;

    @IsIn(CLUB_FEATURES.map((f) => f.key), { message: '42206' })
    Feature!: string;
}

export class FeatureSetDto {
    @Transform(flag) @IsIn([0, 1], { message: '42207' })
    Enabled!: 0 | 1;
}

/** Our admin's sports (task 69, the console's Sportovi): add one, or change one (its names, kind, default interval). */
export class SportParam {
    @Type(() => Number) @IsInt({ message: '42209' }) @Min(1, { message: '42209' })
    SportID!: number;
}

export class AdminSportDto {
    @Transform(lower) @Matches(/^[a-z0-9]{2,30}$/, { message: '42208' })
    Code!: string;

    @Transform(trim) @IsString({ message: '42208' }) @MaxLength(60, { message: '42208' }) @Matches(/^.{2,}$/su, { message: '42208' })
    NameHr!: string;

    @Transform(trim) @IsString({ message: '42208' }) @MaxLength(60, { message: '42208' }) @Matches(/^.{2,}$/su, { message: '42208' })
    NameEn!: string;

    @IsIn(SPORT_KINDS as readonly string[], { message: '42208' })
    Kind!: (typeof SPORT_KINDS)[number];

    @Type(() => Number) @IsInt({ message: '42208' }) @Min(MEDICAL_MONTHS_MIN, { message: '42208' }) @Max(MEDICAL_MONTHS_MAX, { message: '42208' })
    MedicalMonths!: number;

    /** Other spellings a typed name is matched by (folded, comma-separated); '' = none. Left out: none. */
    @IsOptional() @Transform(lower) @Matches(/^([a-z0-9]+(,[a-z0-9]+)*)?$/, { message: '42208' }) @MaxLength(200, { message: '42208' })
    Aliases?: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42208' }) @Min(0, { message: '42208' }) @Max(9999, { message: '42208' })
    SortOrder?: number;

    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42208' })
    Active?: 0 | 1;
}
