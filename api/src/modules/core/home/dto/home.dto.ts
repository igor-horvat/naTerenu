import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Min } from 'class-validator';

/** Home's, the child page's and Danas' DTOs (task 25). Codes 42196 (an id), 42199 (Danas' switch). No id here lets anybody in. */
export class HomePersonParam {
    @Type(() => Number) @IsInt({ message: '42196' }) @Min(1, { message: '42196' })
    PersonID!: number;
}
export class TodayClubParam {
    @Type(() => Number) @IsInt({ message: '42196' }) @Min(1, { message: '42196' })
    ClubID!: number;
}
export class TodayQuery {
    /** 1 = also today's occurrences of the club (the console's Pregled); the app's Danas has its own list */
    @IsOptional() @IsIn(['0', '1'], { message: '42199' })
    Events?: string;
}
