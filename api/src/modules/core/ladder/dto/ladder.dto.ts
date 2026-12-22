import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

import { RESULT_KINDS, SCORE_MAX } from '../../matchResults/matchResultRules';
import { LADDER_RANGES } from '../ladderRules';

/**
 * The ladder's DTOs (task 73). Codes 42225-42229 (errorCode.service.ts). No id here reaches another club's data: a ladder, a player and
 * a challenge are checked against their club by the procs, and every proc asks LadderAccessGet / MemberAccessCheck with the token's
 * user. The values' ranges are the procs' too (118104, 118118, 118119, 118121, 118122): the DTO only keeps out what is not a value.
 * Times are ZAGREB'S WALL CLOCK, 'YYYY-MM-DD HH:MM'.
 */
const LOCAL = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])[ T]([01]\d|2[0-3]):[0-5]\d(:00)?$/;
const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const bit = ({ value }: { value: unknown }): unknown => (value === true || value === 'true' || value === 1 || value === '1' ? 1 : value === false || value === 'false' || value === 0 || value === '0' ? 0 : value);

export class LadderIdParam {
    @Type(() => Number) @IsInt({ message: '42225' }) @Min(1, { message: '42225' })
    LadderID!: number;
}

export class LadderPlayerIdParam {
    @Type(() => Number) @IsInt({ message: '42225' }) @Min(1, { message: '42225' })
    PlayerID!: number;
}

export class ChallengeIdParam {
    @Type(() => Number) @IsInt({ message: '42225' }) @Min(1, { message: '42225' })
    ChallengeID!: number;
}

/** A ladder: new (no LadderID) or changed. The president or the secretary. */
export class LadderSaveDto {
    @IsOptional() @Type(() => Number) @IsInt({ message: '42225' }) @Min(0, { message: '42225' })
    LadderID?: number;

    @Type(() => Number) @IsInt({ message: '42226' }) @Min(1, { message: '42226' })
    SectionID!: number;

    @Transform(trim) @IsString({ message: '42226' }) @MaxLength(LADDER_RANGES.nameMax, { message: '42226' })
    Name!: string;

    @IsIn(['all', 'groups'], { message: '42226' })
    JoinScope!: string;

    @IsOptional() @IsArray({ message: '42226' }) @ArrayMaxSize(LADDER_RANGES.groupsMax, { message: '42226' })
    @Type(() => Number) @IsInt({ each: true, message: '42226' }) @Min(1, { each: true, message: '42226' })
    GroupIDs?: number[];

    @Type(() => Number) @IsInt({ message: '42226' }) @Min(0, { message: '42226' }) @Max(1000, { message: '42226' })
    RangeUp!: number;

    @Type(() => Number) @IsInt({ message: '42226' }) @Min(0, { message: '42226' }) @Max(1000, { message: '42226' })
    AnswerDays!: number;

    @Type(() => Number) @IsInt({ message: '42226' }) @Min(0, { message: '42226' }) @Max(1000, { message: '42226' })
    PlayDays!: number;

    @IsIn(['loss', 'nothing'], { message: '42226' })
    Unanswered!: string;

    @Type(() => Number) @IsInt({ message: '42226' }) @Min(0, { message: '42226' }) @Max(1000, { message: '42226' })
    SafeDays!: number;

    @Type(() => Number) @IsInt({ message: '42226' }) @Min(0, { message: '42226' }) @Max(1000, { message: '42226' })
    DropPlaces!: number;

    @Type(() => Number) @IsInt({ message: '42226' }) @Min(0, { message: '42226' }) @Max(1000, { message: '42226' })
    DropDays!: number;

    @IsOptional() @IsIn(['open', 'closed'], { message: '42226' })
    Status?: string;
}

/** Upiši me / Upiši dijete: my own member record or my child's. */
export class LadderJoinDto {
    @Type(() => Number) @IsInt({ message: '42225' }) @Min(1, { message: '42225' })
    MemberID!: number;
}

/** Odjavi s rang-liste: a player's own adult (no reason needed) or the board (a reason). */
export class LadderLeaveDto {
    @IsOptional() @Transform(trim) @IsString({ message: '42229' }) @MaxLength(200, { message: '42229' })
    Reason?: string;
}

/** The board's move by hand: the place and why (the proc: 1..N, another place, 3+ characters: 118122). */
export class LadderMoveDto {
    @Type(() => Number) @IsInt({ message: '42225' }) @Min(1, { message: '42225' })
    ToPos!: number;

    @Transform(trim) @IsString({ message: '42229' }) @MaxLength(200, { message: '42229' })
    Reason!: string;
}

/** Izazovi: my player (ChallengerID) and whom (ChallengedID), both LadderPlayerIDs. */
export class ChallengeCreateDto {
    @Type(() => Number) @IsInt({ message: '42225' }) @Min(1, { message: '42225' })
    ChallengerID!: number;

    @Type(() => Number) @IsInt({ message: '42225' }) @Min(1, { message: '42225' })
    ChallengedID!: number;
}

/** Prihvaćam (Accept 1, one to three times) or Odbijam (Accept 0). */
export class ChallengeAnswerDto {
    @Transform(bit) @IsIn([0, 1], { message: '42227' })
    Accept!: number;

    @IsOptional() @IsArray({ message: '42227' }) @ArrayMaxSize(3, { message: '42227' })
    @IsString({ each: true, message: '42227' }) @Matches(LOCAL, { each: true, message: '42227' })
    Times?: string[];
}

/** The challenger picks one of the proposed times (1..3). */
export class ChallengePickDto {
    @Type(() => Number) @IsInt({ message: '42227' }) @Min(1, { message: '42227' }) @Max(3, { message: '42227' })
    Pick!: number;
}

/** The court booked from the challenge (task 70's booking, both players on it). */
export class ChallengeBookingDto {
    @Type(() => Number) @IsInt({ message: '42225' }) @Min(1, { message: '42225' })
    BookingID!: number;
}

/** A result as tennis writes it: the sets from the challenger's view, [[6,4],[6,3]]; a walkover's winner; who retired. */
export class MatchResultDto {
    @IsIn(RESULT_KINDS as unknown as string[], { message: '42228' })
    Kind!: string;

    @IsOptional() @IsArray({ message: '42228' }) @ArrayMaxSize(3, { message: '42228' })
    @IsArray({ each: true, message: '42228' }) @ArrayMinSize(2, { each: true, message: '42228' }) @ArrayMaxSize(2, { each: true, message: '42228' })
    Sets?: number[][];

    @IsOptional() @Type(() => Number) @IsInt({ message: '42228' }) @Min(0, { message: '42228' }) @Max(2, { message: '42228' })
    WinnerSide?: number;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42228' }) @Min(0, { message: '42228' }) @Max(2, { message: '42228' })
    RetiredSide?: number;
}

/** Ne slažem se: why (3-300; the proc: 118121). */
export class ResultDisputeDto {
    @Transform(trim) @IsString({ message: '42229' }) @MaxLength(300, { message: '42229' })
    Reason!: string;
}

/** The board decides a dispute: upheld | replaced (with the board's score) | void, and a note. */
export class DisputeDecideDto extends MatchResultDto {
    @IsIn(['upheld', 'replaced', 'void'], { message: '42229' })
    Decision!: string;

    @Transform(trim) @IsString({ message: '42229' }) @MaxLength(300, { message: '42229' })
    Note!: string;
}

/** Every number in a set is a whole number 0..SCORE_MAX (the DTO's nested arrays: checked here, as class-validator does not reach them). */
export const setsShapeOk = (sets: unknown): boolean => sets === undefined || sets === null
    || (Array.isArray(sets) && sets.every((s) => Array.isArray(s) && s.length === 2 && s.every((n) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= SCORE_MAX)));
