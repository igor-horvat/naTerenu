import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

import { OBLIGATION_NOTE_MAX, OBLIGATION_REASONS } from '../obligationRules';

/**
 * The obligations list's DTOs (task 25). Codes 42196-42199 (errorCode.service.ts). No id here lets anybody in: every proc asks
 * ClubAccessGet + ObligationKindsVisibleFill with the token's user. A note is never logged.
 */
const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);

export class ObligationClubParam {
    @Type(() => Number) @IsInt({ message: '42196' }) @Min(1, { message: '42196' })
    ClubID!: number;
}
export class ObligationIdParam {
    @Type(() => Number) @IsInt({ message: '42196' }) @Min(1, { message: '42196' })
    ObligationID!: number;
}

export class ObligationsListQuery {
    /** open (default) | closed (done, dismissed, resolved) | all */
    @IsOptional() @IsIn(['open', 'closed', 'all'], { message: '42198' })
    Status?: string;
}

export class ObligationDecideDto {
    /** done | dismissed | open (take the decision back) */
    @IsIn(['done', 'dismissed', 'open'], { message: '42197' })
    Status!: string;

    /** on_paper | left_club | not_needed | other -- the only thing a SENSITIVE kind takes (no note) */
    @IsOptional() @IsIn(['', ...OBLIGATION_REASONS], { message: '42197' })
    Reason?: string;

    @IsOptional() @Transform(trim) @IsString({ message: '42197' }) @MaxLength(OBLIGATION_NOTE_MAX, { message: '42197' })
    Note?: string;
}
