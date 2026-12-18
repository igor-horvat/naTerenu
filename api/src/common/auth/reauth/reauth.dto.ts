import { IsDefined, IsString, MaxLength, MinLength } from 'class-validator';

/** The caller's own password, for a step-up before a sensitive action (POST /admin/reauth, POST /user/reauth). */
export class ReauthDto {
    // OwnPasswordService's own "no password" code, so both paths say the same thing.
    @IsDefined({ message: '115660' })
    @IsString({ message: '115660' })
    @MinLength(1, { message: '115660' })
    @MaxLength(100, { message: '115660' })
    Password!: string;
}
