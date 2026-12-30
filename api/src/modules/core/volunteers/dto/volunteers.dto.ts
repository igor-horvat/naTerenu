import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, MaxLength, Min } from 'class-validator';

/**
 * Volunteers' DTOs (task 83; PLAN §4.28). Codes 42278-42289 (errorCode.service.ts). No id here reaches another club's data: every
 * proc asks VolunteerBoardAccess / VolunteerActionAccess (the board, the action's leader), TreasuryAccess (a cost), VolunteerActorLevel
 * or MemberAccessCheck (the volunteer themself, a child's full guardian) with the token's user.
 */
const DAY = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/;
const SERVICES = ['administrative', 'intellectual', 'social', 'physical', 'other'];
const REGIONS = ['', 'eu', 'europe', 'africa', 'asia', 'other'];
export const COST_KINDS = ['travel', 'lodging', 'food', 'training', 'other'] as const;

const bitOpt = (): PropertyDecorator => (t, k) => { IsOptional()(t, k); Type(() => Number)(t, k); IsIn([0, 1], { message: '42278' })(t, k); };

// ---------------------------------------------------------------------------- ids (a bad id: 42289)
export class VolunteerClubIdParam {
    @Type(() => Number) @IsInt({ message: '42289' }) @Min(1, { message: '42289' })
    ClubID!: number;
}
export class VolunteerActionIdParam {
    @Type(() => Number) @IsInt({ message: '42289' }) @Min(1, { message: '42289' })
    ActionID!: number;
}
/** PUT /clubs/:ClubID/volunteer-actions/:ActionID: ClubVolunteerActionSave finds the action in that club only. */
export class VolunteerClubActionParam {
    @Type(() => Number) @IsInt({ message: '42289' }) @Min(1, { message: '42289' })
    ClubID!: number;
    @Type(() => Number) @IsInt({ message: '42289' }) @Min(1, { message: '42289' })
    ActionID!: number;
}
export class VolunteerIdParam {
    @Type(() => Number) @IsInt({ message: '42289' }) @Min(1, { message: '42289' })
    VolunteerID!: number;
}
export class VolunteerSignupIdParam {
    @Type(() => Number) @IsInt({ message: '42289' }) @Min(1, { message: '42289' })
    SignupID!: number;
}
export class VolunteerHoursIdParam {
    @Type(() => Number) @IsInt({ message: '42289' }) @Min(1, { message: '42289' })
    HoursID!: number;
}
export class VolunteerConfirmationIdParam {
    @Type(() => Number) @IsInt({ message: '42289' }) @Min(1, { message: '42289' })
    ConfirmationID!: number;
}
export class VolunteerMemberIdParam {
    @Type(() => Number) @IsInt({ message: '42289' }) @Min(1, { message: '42289' })
    MemberID!: number;
}

// ---------------------------------------------------------------------------- the board: actions (42278, 42279)
/** An action, new or changed: what, when, where, how many, what is expected, and the facts the law asks about. */
export class VolunteerActionDto {
    @IsString({ message: '42278' }) @Length(3, 120, { message: '42278' })
    Title!: string;

    @IsOptional() @IsString({ message: '42278' }) @MaxLength(1000, { message: '42278' })
    What?: string;

    @IsOptional() @IsString({ message: '42278' }) @MaxLength(500, { message: '42278' })
    Expected?: string;

    @IsOptional() @IsString({ message: '42278' }) @MaxLength(200, { message: '42278' })
    Place?: string;

    @Matches(DAY, { message: '42278' })
    StartsOn!: string;

    @IsOptional() @Matches(TIME, { message: '42278' })
    StartTime?: string;

    @Matches(DAY, { message: '42278' })
    EndsOn!: string;

    @IsOptional() @Matches(TIME, { message: '42278' })
    EndTime?: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42278' }) @Min(0, { message: '42278' }) @Max(999, { message: '42278' })
    Needed?: number;

    /** An account the club knows; 0 / none = the board leads. */
    @IsOptional() @Type(() => Number) @IsInt({ message: '42278' }) @Min(0, { message: '42278' })
    LeaderUserID?: number;

    @bitOpt() LongTerm?: number;
    @bitOpt() WithChildren?: number;
    @bitOpt() Abroad?: number;

    @IsOptional() @IsIn(REGIONS, { message: '42278' })
    AbroadRegion?: string;

    @bitOpt() MinorsAccompanied?: number;
    @bitOpt() HigherRisk?: number;
    @bitOpt() Educational?: number;

    @IsOptional() @IsString({ message: '42278' }) @MaxLength(300, { message: '42278' })
    EduBasis?: string;

    @IsOptional() @IsIn(SERVICES, { message: '42278' })
    Service?: string;
}

export class VolunteerActionStatusDto {
    @IsIn(['open', 'closed', 'cancelled'], { message: '42279' })
    Status!: string;

    @IsOptional() @IsString({ message: '42279' }) @MaxLength(300, { message: '42279' })
    Reason?: string;
}

// ---------------------------------------------------------------------------- the board: people (42280, 42281)
export class VolunteerDecideDto {
    @IsIn(['accept', 'decline', 'remove'], { message: '42280' })
    Decision!: string;

    @IsOptional() @IsString({ message: '42280' }) @MaxLength(300, { message: '42280' })
    Note?: string;
}

/** The board puts a volunteer of the club on an action (accepted at once). */
export class VolunteerPutOnDto {
    @Type(() => Number) @IsInt({ message: '42280' }) @Min(1, { message: '42280' })
    VolunteerID!: number;
}

/** A volunteer the board adds: a member (MemberID), an account the club knows (UserID), or a person from outside (the name, the birth date). */
export class VolunteerAddDto {
    @IsOptional() @Type(() => Number) @IsInt({ message: '42281' }) @Min(0, { message: '42281' })
    MemberID?: number;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42281' }) @Min(0, { message: '42281' })
    UserID?: number;

    @IsOptional() @IsString({ message: '42281' }) @MaxLength(50, { message: '42281' })
    Name?: string;

    @IsOptional() @IsString({ message: '42281' }) @MaxLength(50, { message: '42281' })
    Surname?: string;

    @IsOptional() @Matches(DAY, { message: '42281' })
    BirthDate?: string;

    @IsOptional() @IsIn(['', 'm', 'f'], { message: '42281' })
    Sex?: string;

    @IsOptional() @Type(() => Number) @IsIn([0, 1], { message: '42281' })
    ForeignCitizen?: number;
}

export class VolunteerSaveDto {
    @IsOptional() @IsString({ message: '42281' }) @MaxLength(50, { message: '42281' })
    Name?: string;

    @IsOptional() @IsString({ message: '42281' }) @MaxLength(50, { message: '42281' })
    Surname?: string;

    @IsOptional() @Matches(DAY, { message: '42281' })
    BirthDate?: string;

    @IsOptional() @IsIn(['', 'm', 'f'], { message: '42281' })
    Sex?: string;

    @IsOptional() @Type(() => Number) @IsIn([0, 1], { message: '42281' })
    ForeignCitizen?: number;

    /** The day the legal representative signed the paper consent (a minor). */
    @IsOptional() @Matches(DAY, { message: '42281' })
    PaperConsentOn?: string;

    /** 1 = the paper consent noted before is taken off. */
    @IsOptional() @Type(() => Number) @IsIn([0, 1], { message: '42281' })
    ClearPaper?: number;
}

// ---------------------------------------------------------------------------- the contract (42282)
export class VolunteerContractDto {
    @Matches(DAY, { message: '42282' })
    SignedOn!: string;
}

export class VolunteerLangQuery {
    @IsOptional() @IsIn(['hr', 'en'], { message: '42289' })
    Lang?: string;
}

// ---------------------------------------------------------------------------- hours (42283, 42284)
export class VolunteerHoursDto {
    @Matches(DAY, { message: '42283' })
    Day!: string;

    @Matches(TIME, { message: '42283' })
    FromTime!: string;

    @Matches(TIME, { message: '42283' })
    ToTime!: string;
}

export class VolunteerHoursAnswerDto {
    @IsIn(['confirm', 'dispute'], { message: '42284' })
    Answer!: string;

    @IsOptional() @IsString({ message: '42284' }) @MaxLength(300, { message: '42284' })
    Reason?: string;
}

// ---------------------------------------------------------------------------- costs (42285)
export class VolunteerCostDto {
    @IsIn([...COST_KINDS], { message: '42285' })
    Kind!: string;

    @Type(() => Number) @IsInt({ message: '42285' }) @Min(1, { message: '42285' }) @Max(10000000, { message: '42285' })
    AmountCents!: number;

    @Matches(DAY, { message: '42285' })
    Day!: string;

    @IsString({ message: '42285' }) @Length(1, 60, { message: '42285' })
    DocumentNo!: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42285' }) @Min(0, { message: '42285' })
    ActionID?: number;

    @IsOptional() @IsString({ message: '42285' }) @MaxLength(300, { message: '42285' })
    Description?: string;
}

export class VolunteerCostLinkDto {
    @Type(() => Number) @IsInt({ message: '42285' }) @Min(1, { message: '42285' })
    EntryID!: number;

    @IsIn([...COST_KINDS], { message: '42285' })
    Kind!: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42285' }) @Min(0, { message: '42285' })
    ActionID?: number;

    @IsOptional() @IsString({ message: '42285' }) @MaxLength(60, { message: '42285' })
    DocumentNo?: string;
}

// ---------------------------------------------------------------------------- confirmations (42286)
export class VolunteerConfirmationAskDto {
    @IsOptional() @Matches(DAY, { message: '42286' })
    FromDay?: string;

    @IsOptional() @Matches(DAY, { message: '42286' })
    ToDay?: string;
}

export class VolunteerConfirmationIssueDto {
    @IsOptional() @Matches(DAY, { message: '42286' })
    FromDay?: string;

    @IsOptional() @Matches(DAY, { message: '42286' })
    ToDay?: string;

    @IsOptional() @IsString({ message: '42286' }) @MaxLength(300, { message: '42286' })
    Training?: string;
}

// ---------------------------------------------------------------------------- lists, the report (42287)
export class VolunteersQuery {
    @IsOptional() @Type(() => Number) @IsInt({ message: '42287' }) @Min(2021, { message: '42287' }) @Max(2100, { message: '42287' })
    Year?: number;
}

export class VolunteerReportQuery {
    @Type(() => Number) @IsInt({ message: '42287' }) @Min(2021, { message: '42287' }) @Max(2100, { message: '42287' })
    Year!: number;

    @IsOptional() @IsIn(['hr', 'en'], { message: '42287' })
    Lang?: string;
}

export class VolunteerOptionsQuery {
    @IsOptional() @IsString({ message: '42287' }) @MaxLength(60, { message: '42287' })
    Search?: string;
}

// ---------------------------------------------------------------------------- the member and the parent (42288)
export class VolunteerSignUpDto {
    /** My own record or a child's; 0 / none = myself as an account the club knows. */
    @IsOptional() @Type(() => Number) @IsInt({ message: '42288' }) @Min(0, { message: '42288' })
    MemberID?: number;

    @IsOptional() @Matches(DAY, { message: '42288' })
    BirthDate?: string;

    @IsOptional() @IsIn(['', 'm', 'f'], { message: '42288' })
    Sex?: string;

    @IsOptional() @Type(() => Number) @IsIn([0, 1], { message: '42288' })
    ForeignCitizen?: number;

    @IsOptional() @Type(() => Number) @IsIn([0, 1], { message: '42288' })
    WantsContract?: number;
}

export class VolunteerConsentDto {
    @Type(() => Number) @IsIn([0, 1], { message: '42288' })
    Given!: number;

    @IsOptional() @IsString({ message: '42288' }) @MaxLength(10, { message: '42288' })
    AppName?: string;

    @IsOptional() @IsString({ message: '42288' }) @MaxLength(5, { message: '42288' })
    Locale?: string;
}
