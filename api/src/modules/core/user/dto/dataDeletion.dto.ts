import { IsDefined, IsEmail, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';

// Bodies of the account deletion flow, ported from busLine (ver13_to_ver14).

/**
 * Body of POST /user/deletion-request — the account asking for its own deletion.
 *
 * `Reason` is OPTIONAL and must stay that way. Asking for your account to be
 * deleted cannot be made conditional on explaining yourself; the field exists only
 * because the answer is useful when it is given.
 */
export class DeletionRequestDto {
    @IsOptional()
    @IsString({ message: '46781' })
    @MaxLength(500, { message: '46782' })
    Reason?: string;
}

/**
 * Body of POST /user/admin/:UserID/deletion-request — staff filing a request that
 * arrived some other way (by e-mail, in person). A first-class queue row: the
 * 30-day clock is the same, and the erase refuses without one (it holds ExportedAt).
 */
export class AdminDeletionRequestCreateDto {
    @IsOptional()
    @IsString({ message: '46781' })
    @MaxLength(500, { message: '46782' })
    Reason?: string;

    /** Where it actually arrived from. 'app' is not accepted here — the app files its own. */
    @IsOptional()
    @IsIn(['email', 'console'], { message: '46787' })
    Source?: string;
}

/**
 * Body of POST /user/admin/:UserID/erase.
 *
 * `ConfirmEmail` is the whole safety mechanism. A UserID in a URL is something a
 * mis-click can change and no human can recognise; the target's own address is
 * something staff have to have looked at. It must be the address AS TYPED — a
 * client that fills it in from the record it loaded turns the check into a
 * formality. Compared by the API first (eraseConfirmation.ts) and by the proc again.
 */
export class AdminEraseUserDto {
    @IsDefined({ message: '46783' })
    @IsEmail({}, { message: '46784' })
    @MaxLength(100, { message: '46784' })
    ConfirmEmail!: string;

    /** The queue row this closes. Optional — the proc closes every open row for the user anyway. */
    @IsOptional()
    @IsInt({ message: '46788' })
    @Type(() => Number)
    @Min(0, { message: '46788' })
    RequestID?: number;
}

/**
 * Body of POST /user/admin/deletion-requests/:RequestID/resolve — closing a request
 * WITHOUT erasing. Status 1 (erased) is not accepted, here or in the proc: only
 * AdminUserErase, having done the work, may mark a request erased. A note is
 * REQUIRED because a refusal is a position that has to be defensible later.
 */
export class AdminDeletionResolveDto {
    @IsDefined({ message: '46785' })
    @IsInt({ message: '46785' })
    @Type(() => Number)
    // 2 = refused, 3 = closed without erasing.
    @Min(2, { message: '46785' })
    @Max(3, { message: '46785' })
    Status!: number;

    @IsDefined({ message: '46786' })
    @IsString({ message: '46786' })
    @MaxLength(500, { message: '46786' })
    Note!: string;
}
