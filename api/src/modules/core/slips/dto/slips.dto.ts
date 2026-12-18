import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';

/**
 * The DTOs of the slips (task 13). Code 42119 (errorCode.service.ts). No id here reaches another club's data: a charge
 * names its club and member in its own row, and the procs ask ClubAccessGet / MemberFeesAccessCheck with the token's
 * user. A link's token is only a string here: anything that is not one of ours is a 404 (117625), asked of nobody.
 */
const PERIOD = /^20\d{2}(0[1-9]|1[0-2])$/;
const blankToUndefined = ({ value }: { value: unknown }): unknown => (typeof value === 'string' && value.trim() === '' ? undefined : value);

export class SlipTokenParam {
    @IsString({ message: '117625' }) @MaxLength(64, { message: '117625' })
    Token!: string;
}

export class SlipChargeParam {
    @Type(() => Number) @IsInt({ message: '42117' }) @Min(1, { message: '42117' })
    ChargeID!: number;
}

/** The language a PDF's letter is in (the HUB-3A form below the cut line is always Croatian). */
export class SlipLangQuery {
    @IsOptional() @Transform(blankToUndefined) @IsIn(['hr', 'en'], { message: '42119' })
    Lang?: 'hr' | 'en';
}

export class SlipsQuery {
    @IsOptional() @Transform(blankToUndefined) @Matches(PERIOD, { message: '42119' })
    Period?: string;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42119' }) @Min(0, { message: '42119' })
    RunID?: number;
}

export class SlipsBatchQuery extends SlipsQuery {
    @IsOptional() @Type(() => Number) @IsInt({ message: '42119' }) @Min(0, { message: '42119' })
    GroupID?: number;

    @IsOptional() @Type(() => Number) @IsInt({ message: '42119' }) @Min(0, { message: '42119' })
    ChargeID?: number;

    @IsOptional() @Transform(blankToUndefined) @IsIn(['hr', 'en'], { message: '42119' })
    Lang?: 'hr' | 'en';
}
