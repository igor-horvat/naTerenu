import { Transform, Type } from 'class-transformer';
import {
    ArrayMaxSize, IsArray, IsEmail, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateIf, ValidateNested,
} from 'class-validator';

import { IsOib } from '../../../../common/validation';
import { IMPORT_FIELDS } from '../import/importColumns';
import { CONTACT_RELATIONS, MAX_CONTACTS, MEMBER_CATEGORIES, MEMBER_STATUSES, MISSING_KINDS } from '../memberRules';

/**
 * The DTOs of seasons, groups and members (task 08). Codes 42071-42087 (errorCode.service.ts). None of them carries an
 * id the caller could use to reach a club that is not theirs: every id is checked by the proc against the caller's
 * roles (ClubAccessGet), and a member's club comes from the member's row.
 */

/** A calendar day, 'YYYY-MM-DD' (a DATE column): never an instant. */
const DAY = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
/** '' and whitespace become null: "no date", "no OIB". */
const blankToNull = ({ value }: { value: unknown }): unknown =>
    typeof value === 'string' ? (value.trim() === '' ? null : value.trim()) : value;
/** '' and whitespace become undefined, so an empty optional field is simply absent. */
const blankToUndefined = ({ value }: { value: unknown }): unknown =>
    typeof value === 'string' && value.trim() === '' ? undefined : value;
/** true / false / 1 / 0 as 1 / 0. */
const flag = ({ value }: { value: unknown }): unknown =>
    value === true || value === 1 || value === '1' || value === 'true' ? 1
        : value === false || value === 0 || value === '0' || value === 'false' ? 0 : value;
/** An OIB as typed: spaces and separators dropped; '' = none. */
const oibDigits = ({ value }: { value: unknown }): unknown =>
    typeof value === 'string' ? (value.replace(/[\s.\-/]/g, '') === '' ? null : value.replace(/[\s.\-/]/g, '')) : value;

export class MemberIdParam {
    @Type(() => Number) @IsInt({ message: '42071' }) @Min(1, { message: '42071' })
    MemberID!: number;
}

export class ClubSeasonParam {
    @Type(() => Number) @IsInt({ message: '42001' }) @Min(1, { message: '42001' })
    ClubID!: number;

    @Type(() => Number) @IsInt({ message: '42087' }) @Min(1, { message: '42087' })
    SeasonID!: number;
}

export class ClubGroupParam {
    @Type(() => Number) @IsInt({ message: '42001' }) @Min(1, { message: '42001' })
    ClubID!: number;

    @Type(() => Number) @IsInt({ message: '42087' }) @Min(1, { message: '42087' })
    GroupID!: number;
}

/** A contact as the club has it: a guardian's name and how to reach them (or the adult member's own). */
export class MemberContactDto {
    @Transform(trim) @IsString({ message: '42078' }) @IsNotEmpty({ message: '42078' }) @MaxLength(100, { message: '42078' })
    Name!: string;

    @IsIn(CONTACT_RELATIONS as readonly string[], { message: '42078' })
    Relation!: string;

    @IsOptional() @Transform(blankToUndefined) @IsEmail({}, { message: '42078' }) @MaxLength(100, { message: '42078' })
    Email?: string;

    @IsOptional() @Transform(blankToUndefined) @IsString({ message: '42078' }) @Matches(/^\+?[0-9 ()/-]{6,20}$/, { message: '42078' })
    Phone?: string;

    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42078' })
    IsPayer?: 0 | 1;
}

/**
 * A member record, new or changed (ClubMemberSave). Only the name is required: missing data blocks nothing.
 * `Oib`: absent = keep what is there; '' or null = no OIB; a value = that OIB (its check digit is checked HERE, then it
 * is encrypted: the database never sees it).
 */
export class MemberDto {
    @Transform(trim) @IsString({ message: '42072' }) @IsNotEmpty({ message: '42072' }) @MaxLength(50, { message: '42072' })
    Name!: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42072' }) @MaxLength(50, { message: '42072' })
    Surname?: string;

    @IsOptional() @Transform(oibDigits) @ValidateIf((o: MemberDto) => o.Oib !== null) @IsOib({ message: '42073' })
    Oib?: string | null;

    @IsOptional() @Transform(blankToNull) @ValidateIf((o: MemberDto) => o.BirthDate !== null) @Matches(DAY, { message: '42074' })
    BirthDate?: string | null;

    @IsOptional() @IsIn(['', 'm', 'f'], { message: '42075' })
    Sex?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42077' }) @MaxLength(200, { message: '42077' })
    Address?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42077' }) @MaxLength(10, { message: '42077' })
    PostalCode?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42077' }) @MaxLength(80, { message: '42077' })
    City?: string;

    @IsOptional() @Transform(blankToNull) @ValidateIf((o: MemberDto) => o.JoinedDate !== null) @Matches(DAY, { message: '42074' })
    JoinedDate?: string | null;

    @IsOptional() @IsIn(MEMBER_CATEGORIES as readonly string[], { message: '42076' })
    Category?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42077' }) @MaxLength(1000, { message: '42077' })
    Note?: string;

    /** A new member only: the club's own old number; absent or 0 = the next free one. */
    @IsOptional() @Type(() => Number) @IsInt({ message: '42080' }) @Min(0, { message: '42080' }) @Max(999999999, { message: '42080' })
    MemberNo?: number;

    /** A new member only: the groups to put them in (a change of groups is PUT /members/:id/groups). */
    @IsOptional() @IsArray({ message: '42079' }) @ArrayMaxSize(20, { message: '42079' })
    @Type(() => Number) @IsInt({ each: true, message: '42079' }) @Min(1, { each: true, message: '42079' })
    GroupIDs?: number[];

    /** Absent = keep the contacts; a list (also an empty one) = the whole new list. */
    @IsOptional() @IsArray({ message: '42078' }) @ArrayMaxSize(MAX_CONTACTS, { message: '42078' })
    @ValidateNested({ each: true }) @Type(() => MemberContactDto)
    Contacts?: MemberContactDto[];
}

/** The groups a member is in from today; [] = in none. */
export class MemberGroupsDto {
    @IsArray({ message: '42079' }) @ArrayMaxSize(20, { message: '42079' })
    @Type(() => Number) @IsInt({ each: true, message: '42079' }) @Min(1, { each: true, message: '42079' })
    GroupIDs!: number[];
}

/** Mark a member as left (`LeftDate`), or back (`LeftDate` null). The row stays. */
export class MemberLeftDto {
    @Transform(blankToNull) @ValidateIf((o: MemberLeftDto) => o.LeftDate !== null) @Matches(DAY, { message: '42074' })
    LeftDate!: string | null;

    @IsOptional() @Transform(trim) @IsString({ message: '42086' }) @MaxLength(200, { message: '42086' })
    Reason?: string;
}

/** The members list's search and filters (GET /clubs/:id/members). */
export class MembersQuery {
    @IsOptional() @Transform(trim) @IsString({ message: '42084' }) @MaxLength(100, { message: '42084' })
    Search?: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42084' }) @Min(0, { message: '42084' })
    GroupID?: number;

    @IsOptional() @Transform(blankToUndefined) @IsIn(MEMBER_CATEGORIES as readonly string[], { message: '42084' })
    Category?: string;

    @IsOptional() @Transform(blankToUndefined) @IsIn(MEMBER_STATUSES as readonly string[], { message: '42084' })
    Status?: string;

    @IsOptional() @Transform(blankToUndefined) @IsIn(MISSING_KINDS as readonly string[], { message: '42084' })
    Missing?: string;

    /** task 10: none | invited (an open invitation or a live letter code) | claimed. */
    @IsOptional() @Transform(blankToUndefined) @IsIn(['none', 'invited', 'claimed'], { message: '42084' })
    Claim?: string;
}

/** The statutory list as a file: the day ("stanje na dan"; absent = today), with or without former members. */
export class MembersExportQuery {
    @IsIn(['pdf', 'xlsx'], { message: '42085' })
    Format!: string;

    @IsOptional() @Transform(blankToUndefined) @Matches(DAY, { message: '42085' })
    Date?: string;

    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42085' })
    Former?: 0 | 1;
}

export class GroupsQuery {
    @IsOptional() @Type(() => Number) @IsInt({ message: '42087' }) @Min(0, { message: '42087' })
    SeasonID?: number;
}

/** A season: '2026/27', from - to; IsCurrent 1 makes it THE current one. */
export class SeasonDto {
    @Transform(trim) @IsString({ message: '42081' }) @IsNotEmpty({ message: '42081' }) @MaxLength(20, { message: '42081' })
    Name!: string;

    @Matches(DAY, { message: '42081' })
    StartDate!: string;

    @Matches(DAY, { message: '42081' })
    EndDate!: string;

    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42081' })
    IsCurrent?: 0 | 1;
}

/** "Nova sezona": the new season, and whether members move up by age. */
export class NewSeasonDto {
    @Transform(trim) @IsString({ message: '42081' }) @IsNotEmpty({ message: '42081' }) @MaxLength(20, { message: '42081' })
    Name!: string;

    @Matches(DAY, { message: '42081' })
    StartDate!: string;

    @Matches(DAY, { message: '42081' })
    EndDate!: string;

    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42081' })
    MoveByAge?: 0 | 1;
}

/** A group: name, sport, born from - to, the place, "takes new members". */
export class GroupDto {
    @Transform(trim) @IsString({ message: '42082' }) @IsNotEmpty({ message: '42082' }) @MaxLength(60, { message: '42082' })
    Name!: string;

    @Type(() => Number) @IsInt({ message: '42082' }) @Min(1, { message: '42082' })
    SectionID!: number;

    /** A new group's season; absent or 0 = the current one. */
    @IsOptional() @Type(() => Number) @IsInt({ message: '42082' }) @Min(0, { message: '42082' })
    SeasonID?: number;

    @IsOptional() @Transform(blankToNull) @ValidateIf((o: GroupDto) => o.BornFrom !== null) @Matches(DAY, { message: '42082' })
    BornFrom?: string | null;

    @IsOptional() @Transform(blankToNull) @ValidateIf((o: GroupDto) => o.BornTo !== null) @Matches(DAY, { message: '42082' })
    BornTo?: string | null;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42082' }) @Min(0, { message: '42082' })
    PlaceID?: number;

    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42082' })
    TakesNewMembers?: 0 | 1;

    @IsOptional() @Transform(flag) @IsIn([0, 1], { message: '42082' })
    Active?: 0 | 1;
}

export class GroupCoachDto {
    @Type(() => Number) @IsInt({ message: '42083' }) @Min(1, { message: '42083' })
    ClubRoleID!: number;

    @IsIn(['main', 'assistant'], { message: '42083' })
    Kind!: string;
}

/** A group's coaches: the whole new list of (club role, main | assistant); [] = nobody. */
export class GroupCoachesDto {
    @IsArray({ message: '42083' }) @ArrayMaxSize(20, { message: '42083' })
    @ValidateNested({ each: true }) @Type(() => GroupCoachDto)
    Coaches!: GroupCoachDto[];
}

// ---- the import of members from Excel and CSV (task 09): codes 42088-42091 --------------------------------------------

export class ImportBatchParam {
    @Type(() => Number) @IsInt({ message: '42090' }) @Min(1, { message: '42090' })
    BatchID!: number;
}

/**
 * The dry run: a field per column of the file ('' = this column is not imported), and the file rows the secretary
 * ticked off (as the file numbers them: the header is row 1).
 */
export class ImportDryRunDto {
    @IsArray({ message: '42089' }) @ArrayMaxSize(60, { message: '42089' })
    @IsIn(['', ...IMPORT_FIELDS], { each: true, message: '42089' })
    Mapping!: string[];

    @IsOptional() @IsArray({ message: '42091' }) @ArrayMaxSize(5000, { message: '42091' })
    @IsInt({ each: true, message: '42091' }) @Min(2, { each: true, message: '42091' })
    Skip?: number[];
}

/** Apply: the fingerprint the dry run answered with, and the same ticked-off rows. */
export class ImportApplyDto {
    @Matches(/^[0-9a-f]{64}$/, { message: '42091' })
    Fingerprint!: string;

    @IsOptional() @IsArray({ message: '42091' }) @ArrayMaxSize(5000, { message: '42091' })
    @IsInt({ each: true, message: '42091' }) @Min(2, { each: true, message: '42091' })
    Skip?: number[];
}
