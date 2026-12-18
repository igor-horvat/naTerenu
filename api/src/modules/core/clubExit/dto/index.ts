import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

/**
 * The DTOs of the club's exit (task 26). Codes 42200-42202 (errorCode.service.ts). No id here reaches another club's data: the procs
 * ask ClubAccessGet (the president) or Users.Role 0 (our admin) again.
 */
const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);

export class ExportIdParam {
    @Type(() => Number) @IsInt({ message: '42200' }) @Min(1, { message: '42200' })
    ExportID!: number;
}

/** "Izvezite podatke kluba": 1 = with the medical dates, the criminal-record checks and bans, the sensitive-data log (logged). */
export class ExportRequestDto {
    @IsOptional() @Type(() => Number) @IsIn([0, 1], { message: '42202' })
    WithSensitive?: 0 | 1;
}

/** "Zatvorite klub": why (kept with the request, shown to our admin), and whether the closing export carries the sensitive data. */
export class CloseAskDto {
    @Transform(trim) @IsString({ message: '42201' }) @MaxLength(500, { message: '42201' })
    Reason!: string;

    @IsOptional() @Type(() => Number) @IsIn([0, 1], { message: '42202' })
    WithSensitive?: 0 | 1;
}
