import { ACTIVE_LANG_IDS } from '../../../../common/misc/languages';
import { IsDefined, IsIn, IsInt, IsNotEmpty, IsString, Max, MaxLength, Min, Validate, IsOptional, IsEmail } from "class-validator";

import { CustomPassword, IsPhone } from "../../../../common/validation";

export class UpdateUserSettingsDto {

    @IsDefined({ message: '40601' })
    @IsString({ message: '40602' })
    @IsNotEmpty({ message: '40603' })
    Name!: string;

    @IsDefined({ message: '40604' })
    @IsString({ message: '40605' })
    @IsNotEmpty({ message: '40606' })
    Surname!: string;

    @IsDefined({ message: '40611' })
    @IsInt({ message: '40612' })
    @Min(0, { message: '40613' })
    @Max(2, { message: '40618' })   // 0=system 1=dark 2=light
    ThemeID!: number;

    // Only the ACTIVE languages (Languages.Active = 1; common/misc/languages.ts): Croatian 5,
    // English 1, German 2, Italian 7. The ids are the apps' numbering, ported from weAndMe
    // (1 EN ... 5 HR ... 8 PO; the app's LANG_MAP); never renumber one side alone. Switching a
    // language on is its Languages row AND ACTIVE_LANG_IDS.
    @IsDefined({ message: '40614' })
    @IsInt({ message: '40615' })
    @IsIn([...ACTIVE_LANG_IDS], { message: '40617' })
    LangID!: number;

}

export class UserSettingsSaveDto {

    // Four settings: language, theme and the two notification toggles. The error
    // codes keep their original numbers, so the shared errorcode.* i18n mirror
    // needs no new entries.

    // The active languages: 5, 1, 2, 7 (see UpdateUserSettingsDto).
    @IsDefined({ message: '40620' })
    @IsInt({ message: '40621' })
    @IsIn([...ACTIVE_LANG_IDS], { message: '40623' })
    LangID!: number;

    @IsDefined({ message: '40624' })
    @IsInt({ message: '40625' })
    @Min(0, { message: '40626' })
    @Max(2, { message: '40627' })   // 0=system 1=dark 2=light
    ThemeID!: number;

    @IsDefined({ message: '40628' })
    @IsInt({ message: '40629' })
    @Min(0, { message: '40630' })
    @Max(1, { message: '40631' })
    PushNotifications!: number;

    @IsDefined({ message: '40632' })
    @IsInt({ message: '40633' })
    @Min(0, { message: '40634' })
    @Max(1, { message: '40635' })
    AlertSounds!: number;

}

export class UpdateUserPasswordDto {

    // Required since 2026-10-12: a password is changed only by somebody who knows it.
    @IsDefined({ message: '115660' })
    @IsString({ message: '40750' })
    @MaxLength(100, { message: '115660' })
    CurrentPassword!: string;

    @IsDefined({ message: '40607' })
    @IsString({ message: '40608' })
    @IsNotEmpty({ message: '40609' })
    @Validate(CustomPassword, { message: '40610' })
    Password!: string;

}

export class UpdateUserProfileDto {

    @IsDefined({ message: '40700' })
    @IsString({ message: '40701' })
    @IsNotEmpty({ message: '40702' })
    Name!: string;

    @IsDefined({ message: '40703' })
    @IsString({ message: '40704' })
    @IsNotEmpty({ message: '40705' })
    Surname!: string;

    @IsOptional()
    @IsEmail({}, { message: '40706' })
    Email?: string;

    // Typed any usual way, stored in E.164 (common/validation/phone.ts).
    @IsOptional()
    @IsPhone({ message: '40707' })
    Phone?: string;

    // Base64 data URI (e.g. "data:image/jpeg;base64,...").
    //   undefined / not sent → leave existing avatar unchanged
    //   ''                   → remove avatar
    //   otherwise            → set new avatar
    @IsOptional()
    @IsString({ message: '40708' })
    ProfilePicture?: string;

}
