import { Transform, Type } from 'class-transformer';
import {
    ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength,
} from 'class-validator';

import { SCOPES } from '../../clubAnnouncements/announcementRules';
import { DECISION_BODIES, DECISION_VISIBILITIES, SESSION_MAX, TEXT_MAX, TITLE_MAX, TITLE_MIN } from '../decisionRules';
import { OPTIONS_MAX, OPTIONS_MIN, OPTION_MAX, QUESTION_MAX, QUESTION_MIN, RESULTS_WHEN } from '../pollRules';

/**
 * Glas kluba's DTOs (task 24): polls and the register of decisions. Codes 42186-42195 (errorCode.service.ts). No id here lets
 * anybody in: every proc asks PollWriteCheck / PollAccess / DecisionAccess with the token's user. A multipart form (a decision
 * with its files) sends strings: the transforms turn "1" into 1 and "2,3" / "[2,3]" into [2, 3]. Nothing in a DTO is ever logged
 * -- AN ANSWER'S OPTIONS LEAST OF ALL (an anonymous poll's choice exists nowhere but in the tally).
 */
const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const bit = ({ value }: { value: unknown }): unknown => (value === true || value === 'true' || value === 1 || value === '1' ? 1
    : value === false || value === 'false' || value === 0 || value === '0' || value === '' || value === undefined ? 0 : value);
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
const toInt = ({ value }: { value: unknown }): unknown => (value === undefined || value === null || value === '' ? 0 : Number(value));

export class PollIdParam {
    @Type(() => Number) @IsInt({ message: '42186' }) @Min(1, { message: '42186' })
    PollID!: number;
}
export class DecisionIdParam {
    @Type(() => Number) @IsInt({ message: '42186' }) @Min(1, { message: '42186' })
    DecisionID!: number;
}
export class DecisionFileParam {
    @Type(() => Number) @IsInt({ message: '42186' }) @Min(1, { message: '42186' })
    DecisionID!: number;

    @Type(() => Number) @IsInt({ message: '42186' }) @Min(1, { message: '42186' })
    FileID!: number;
}
export class GlasClubParam {
    @Type(() => Number) @IsInt({ message: '42186' }) @Min(1, { message: '42186' })
    ClubID!: number;
}

/** A poll's audience: as an announcement's (a scope and who inside it). */
export class PollAudienceDto {
    @IsIn(SCOPES as unknown as string[], { message: '42187' })
    Scope!: string;

    @IsOptional() @Transform(ids) @IsInt({ each: true, message: '42187' }) @Min(1, { each: true, message: '42187' })
    SectionIDs?: number[];

    @IsOptional() @Transform(ids) @IsInt({ each: true, message: '42187' }) @Min(1, { each: true, message: '42187' })
    GroupIDs?: number[];

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42187' })
    ToParents?: number;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42187' })
    ToPlayers?: number;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42187' })
    ToCoaches?: number;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42187' })
    ToBoard?: number;
}

/** POST /clubs/:ClubID/polls -- a new poll, asked at once. */
export class PollCreateDto extends PollAudienceDto {
    @Transform(trim) @IsString({ message: '42188' }) @MinLength(QUESTION_MIN, { message: '42188' }) @MaxLength(QUESTION_MAX, { message: '42188' })
    @Matches(/^[^\r\n]*$/, { message: '42188' })
    Question!: string;

    @IsArray({ message: '42189' }) @ArrayMinSize(OPTIONS_MIN, { message: '42189' }) @ArrayMaxSize(OPTIONS_MAX, { message: '42189' })
    @IsString({ each: true, message: '42189' }) @MaxLength(OPTION_MAX + 20, { each: true, message: '42189' })
    Options!: string[];

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42190' })
    Multiple?: number;

    @IsOptional() @Transform(bit) @IsIn([0, 1], { message: '42190' })
    Anonymous?: number;

    @IsIn(RESULTS_WHEN as unknown as string[], { message: '42190' })
    ResultsWhen!: string;

    /** An ISO instant with its zone ("2026-11-20T18:00:00.000Z"). */
    @IsString({ message: '42190' }) @MaxLength(40, { message: '42190' })
    ClosesAt!: string;
}

/** PUT /polls/:PollID/answer -- the options chosen (one for a single-answer poll). Final. */
export class PollAnswerDto {
    @IsArray({ message: '42191' }) @ArrayMinSize(1, { message: '42191' }) @ArrayMaxSize(OPTIONS_MAX, { message: '42191' })
    @Type(() => Number) @IsInt({ each: true, message: '42191' }) @Min(1, { each: true, message: '42191' })
    OptionIDs!: number[];
}

export class PollsMineQuery {
    @IsOptional() @Type(() => Number) @IsInt({ message: '42186' }) @Min(0, { message: '42186' })
    ClubID?: number;
}

export class PollExportQuery {
    @IsOptional() @IsIn(['hr', 'en'], { message: '42195' })
    Lang?: string;
}

/** POST /clubs/:ClubID/decisions -- enter a decision (multipart: + files 0..10). */
export class DecisionCreateDto {
    @IsIn(DECISION_BODIES as unknown as string[], { message: '42192' })
    Body!: string;

    @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: '42194' })
    SessionDate!: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42193' }) @MaxLength(SESSION_MAX, { message: '42193' }) @Matches(/^[^\r\n]*$/, { message: '42193' })
    Session?: string;

    @Transform(trim) @IsString({ message: '42193' }) @MinLength(TITLE_MIN, { message: '42193' }) @MaxLength(TITLE_MAX, { message: '42193' })
    @Matches(/^[^\r\n]*$/, { message: '42193' })
    Title!: string;

    @IsString({ message: '42193' }) @MinLength(1, { message: '42193' }) @MaxLength(TEXT_MAX, { message: '42193' })
    Text!: string;

    @IsIn(DECISION_VISIBILITIES as unknown as string[], { message: '42192' })
    Visibility!: string;

    @IsOptional() @Transform(toInt) @IsInt({ message: '42186' }) @Min(0, { message: '42186' })
    PollID?: number;

    @IsOptional() @Transform(toInt) @IsInt({ message: '42186' }) @Min(0, { message: '42186' })
    ReplacesDecisionID?: number;

    @IsOptional() @IsIn(['', 'correction', 'repeal'], { message: '42192' })
    ReplaceKind?: string;
}

export class DecisionsListQuery {
    @IsOptional() @Type(() => Number) @IsInt({ message: '42195' }) @Min(0, { message: '42195' }) @Max(2999, { message: '42195' })
    Year?: number;

    @IsOptional() @Transform(trim) @IsString({ message: '42195' }) @MaxLength(60, { message: '42195' })
    Q?: string;
}

export class DecisionsExportQuery {
    @IsIn(['pdf', 'xlsx'], { message: '42195' })
    Format!: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42195' }) @Min(0, { message: '42195' }) @Max(2999, { message: '42195' })
    Year?: number;

    @IsOptional() @IsIn(['hr', 'en'], { message: '42195' })
    Lang?: string;
}
