import { Type } from 'class-transformer';
import {
    ArrayMaxSize, ArrayMinSize, IsArray, IsDefined, IsIn, IsInt, IsISO8601, IsOptional, IsString,
    Matches, MaxLength, Min, ValidateNested,
} from 'class-validator';

/** One language of an announcement. LangISO is Languages' code: HR or EN. */
export class AnnouncementTextDto {
    @IsDefined({ message: '115673' })
    @Matches(/^[A-Z]{2}$/, { message: '115673' })
    LangISO!: string;

    @IsDefined({ message: '115673' })
    @IsString({ message: '115673' })
    @MaxLength(80, { message: '115673' })
    Title!: string;

    @IsOptional()
    @IsString({ message: '115673' })
    @MaxLength(500, { message: '115673' })
    Body?: string;
}

/**
 * PUT /admin/announcements -- create (AnnouncementID 0 or absent) or change one. The
 * texts REPLACE the announcement's texts; an EN text is required (the fallback for
 * every other language), and the proc checks that too (115673).
 */
export class AnnouncementSaveDto {
    @IsOptional()
    @Type(() => Number)
    @IsInt({ message: '115673' })
    @Min(0, { message: '115673' })
    AnnouncementID?: number;

    @IsDefined({ message: '115673' })
    @IsIn(['none', 'clubs'], { message: '115673' })
    LinkTarget!: 'none' | 'clubs';

    /** ISO 8601 with a zone, e.g. 2027-02-14T09:00:00+01:00. */
    @IsDefined({ message: '115673' })
    @IsISO8601({ strict: true }, { message: '115673' })
    StartsAt!: string;

    /** Null / absent = until switched off. */
    @IsOptional()
    @IsISO8601({ strict: true }, { message: '115673' })
    EndsAt?: string | null;

    @IsDefined({ message: '115673' })
    @IsIn([0, 1], { message: '115673' })
    IsActive!: 0 | 1;

    @IsDefined({ message: '115673' })
    @IsArray({ message: '115673' })
    @ArrayMinSize(1, { message: '115673' })
    @ArrayMaxSize(8, { message: '115673' })
    @ValidateNested({ each: true })
    @Type(() => AnnouncementTextDto)
    Texts!: AnnouncementTextDto[];
}
