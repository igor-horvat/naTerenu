import { IsDefined, IsString, IsIn, IsOptional, MaxLength, MinLength } from 'class-validator';

export class RegisterPushTokenDto {
    @IsDefined({ message: '46101' })
    @IsString({ message: '46102' })
    @MinLength(10, { message: '46103' })
    @MaxLength(255, { message: '46104' })
    PushToken!: string;

    @IsDefined({ message: '46105' })
    @IsString({ message: '46106' })
    @IsIn(['ios', 'android', 'web'], { message: '46107' })
    Platform!: 'ios' | 'android' | 'web';

    @IsOptional()
    @IsString({ message: '46108' })
    @MaxLength(100, { message: '46109' })
    DeviceID?: string;

    @IsOptional()
    @IsString({ message: '46110' })
    @MaxLength(50, { message: '46111' })
    AppVersion?: string;
}

export class DeletePushTokenDto {
    @IsDefined({ message: '46101' })
    @IsString({ message: '46102' })
    @MinLength(10, { message: '46103' })
    @MaxLength(255, { message: '46104' })
    PushToken!: string;
}
