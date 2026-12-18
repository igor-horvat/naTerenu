import { IsDefined, IsInt, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class TargetNotificationDto {
    @IsDefined({ message: '41551' })
    @Type(() => Number)
    @IsInt({ message: '41552' })
    @Min(1, { message: '41553' })
    NotificationID!: number;
}
