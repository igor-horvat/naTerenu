import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

import { BODY_MAX, BODY_MIN, SCOPES, TITLE_MAX, TITLE_MIN, WITHDRAW_REASON_MAX } from '../announcementRules';

/**
 * The club's announcements' DTOs (task 19). Codes 42150-42159 (errorCode.service.ts). No id here lets anybody in: every proc
 * asks ClubAnnouncementWriteCheck / ClubAnnouncementAccess with the token's user. A multipart form sends strings: the
 * transforms turn "1" / "true" into 1 and "2,3" into [2, 3]. Nothing in a DTO is ever logged.
 */
const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const bit = ({ value }: { value: unknown }): unknown => (value === true || value === 'true' || value === 1 || value === '1' ? 1
    : value === false || value === 'false' || value === 0 || value === '0' || value === '' || value === undefined ? 0 : value);
/** As `bit`, but an absent value stays absent (a switch that is not sent is not changed). */
const bitKeep = ({ value }: { value: unknown }): unknown => (value === undefined || value === null || value === '' ? undefined : bit({ value }));
const ids = ({ value }: { value: unknown }): unknown => {
    if (value === undefined || value === null || value === '') return [];
    if (Array.isArray(value)) return value.map(Number);
    if (typeof value === 'string') {
        const s = value.trim();
        if (s.startsWith('[')) {
            try { return (JSON.parse(s) as unknown[]).map(Number); } catch { return [NaN]; }
        }
        return s.split(',').map((x) => x.trim()).filter((x) => x !== '').map(Number);
    }
    return [Number(value)];
};

export class AnnouncementIdParam {
    @Type(() => Number) @IsInt({ message: '42150' }) @Min(1, { message: '42150' })
    AnnouncementID!: number;
}
export class AnnouncementFileParam {
    @Type(() => Number) @IsInt({ message: '42150' }) @Min(1, { message: '42150' })
    AnnouncementID!: number;

    @Type(() => Number) @IsInt({ message: '42150' }) @Min(1, { message: '42150' })
    FileID!: number;
}
export class AnnouncementsClubParam {
    @Type(() => Number) @IsInt({ message: '42150' }) @Min(1, { message: '42150' })
    ClubID!: number;
}

/** The audience: a scope (the club, sections, groups) and who inside it. */
export class AnnouncementAudienceDto {
    @IsIn(SCOPES as unknown as string[], { message: '42151' })
    Scope!: string;

    @IsOptional() @Transform(ids) @IsInt({ each: true, message: '42151' }) @Min(1, { each: true, message: '42151' })
    SectionIDs?: number[];

    @IsOptional() @Transform(ids) @IsInt({ each: true, message: '42151' }) @Min(1, { each: true, message: '42151' })
    GroupIDs?: number[];

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42152' })
    ToParents?: number;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42152' })
    ToPlayers?: number;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42152' })
    ToCoaches?: number;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42152' })
    ToBoard?: number;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42152' })
    Important?: number;
}

/** POST /clubs/:ClubID/announcements (multipart: + files 0..5). */
export class AnnouncementCreateDto extends AnnouncementAudienceDto {
    @Transform(trim) @IsString({ message: '42153' }) @MinLength(TITLE_MIN, { message: '42153' }) @MaxLength(TITLE_MAX, { message: '42153' })
    @Matches(/^[^\r\n]*$/, { message: '42153' })
    Title!: string;

    @IsString({ message: '42154' }) @MinLength(BODY_MIN, { message: '42154' }) @MaxLength(BODY_MAX, { message: '42154' })
    Body!: string;
}

/** PUT /club-announcements/:id -- a correction: the title and the text, both. */
export class AnnouncementCorrectDto {
    @Transform(trim) @IsString({ message: '42153' }) @MinLength(TITLE_MIN, { message: '42153' }) @MaxLength(TITLE_MAX, { message: '42153' })
    @Matches(/^[^\r\n]*$/, { message: '42153' })
    Title!: string;

    @IsString({ message: '42154' }) @MinLength(BODY_MIN, { message: '42154' }) @MaxLength(BODY_MAX, { message: '42154' })
    Body!: string;
}

export class AnnouncementWithdrawDto {
    @IsOptional() @Transform(trim) @IsString({ message: '42155' }) @MaxLength(WITHDRAW_REASON_MAX, { message: '42155' })
    Reason?: string;
}

export class AnnouncementsMineQuery {
    @IsOptional() @Type(() => Number) @IsInt({ message: '42150' }) @Min(0, { message: '42150' })
    ClubID?: number;
}

export class ClubAnnouncementsQuery {
    @IsOptional() @Transform(trim) @IsString({ message: '42156' }) @MaxLength(60, { message: '42156' })
    Q?: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42156' }) @Min(1, { message: '42156' }) @Max(200, { message: '42156' })
    Limit?: number;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42156' }) @Min(0, { message: '42156' })
    Offset?: number;
}

/** PUT /club-announcements/settings -- one club's switches; an absent one stays. */
export class AnnouncementPrefsDto {
    @Type(() => Number) @IsInt({ message: '42157' }) @Min(1, { message: '42157' })
    ClubID!: number;

    @IsOptional() @Transform(bitKeep) @IsIn([0, 1], { message: '42157' })
    PushOn?: number;

    @IsOptional() @Transform(bitKeep) @IsIn([0, 1], { message: '42157' })
    EmailOn?: number;
}
