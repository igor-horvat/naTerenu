// import { ApiProperty, ApiHideProperty } from '@nestjs/swagger';
import { Validate, /*IsUUID,*/ IsDefined, IsOptional, IsString, IsNotEmpty, Matches } from 'class-validator';
import { CustomPassword } from '../../../../common/validation';

export class LoginDto {
    // The account's e-mail. Never a phone: it is not verified (see SignupDto).
    @Matches(/^\S+@\S+\.\S+$/, { message: '40101' })
    Email!: string;

    @Validate(CustomPassword, { message: '40102' })
    Password!: string;

    // @IsUUID("all", { message: '40103' })
    @IsDefined({ message: '40103' })
    @IsString({ message: '40104' })
    @IsNotEmpty({ message: '40105' })
    DeviceId!: string;

    @IsDefined({ message: '40106' })
    @IsString({ message: '40107'})
    DeviceInfo!: string;

    @IsDefined({ message: '40108' })
    @IsString({ message: '40109' })
    @IsNotEmpty({ message: '40110' })
    AppVersion!: string;

    // Which app is logging in: 'naterenu' | 'srv' | 'web' (common/misc/appVersion).
    // AppVersion is compared against that app's own min_required_version row, because
    // the apps release on independent version lines. Optional on purpose: builds that
    // predate this field simply fall back to the global row.
    @IsOptional()
    @IsString({ message: '40112' })
    AppName?: string;

}
