import { langIDOfLocale } from '../../../common/misc/languages';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';
import { MailLang, mailLangOf } from './templates/mailChrome';

/** What a signup records about consent: the PUBLISHED versions, never the client's. */
export interface SignupConsent { privacy: string; terms: string; appName: string; locale: string; }

@Injectable()
export class UserService {
    constructor(
        @Inject(DatabaseService) private dbService: DatabaseService,
    ) { }
    private readonly logger = new Logger(UserService.name);

    // USED in login
    public UserGetOnlyByEmail(requestID: string, email: string): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserGetOnlyByEmail' })
        return this.dbService.procedureExecute(requestID, 'CALL UserGetOnlyByEmail(?)', [email]);
    }

    // USED in login
    public UserGetByEmail(requestID: string, email: string, kript: string): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserGetByEmail' })
        return this.dbService.procedureExecute(requestID, 'CALL UserGetByEmail(?, ?)', [email, kript]);
    }

    // USED in user/get
    // USED in refresh: the claims as they are NOW, so a renewal does not copy
    // stale role/perm forward and a password change ends the other sessions.
    /** `jti` = the presented token's session: the proc answers `SessionLive` for it (task 38, the refresh's password rule). */
    public UserTokenClaimsGet(requestID: string, userID: number, jti: unknown): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserTokenClaimsGet' })
        return this.dbService.procedureExecute(requestID, 'CALL UserTokenClaimsGet(?, ?)', [userID, typeof jti === 'string' ? jti : '']);
    }

    public async UserGet(requestID: string, userID: number): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserGet' })
        return this.dbService.procedureExecute(requestID, 'CALL UserGet(?)', [userID]);
    }

    /** GET /user/:UserID -- the caller's own account only, or our admin (task 19: UserGetForCaller decides; 115674 otherwise). */
    public async UserGetForCaller(requestID: string, callerUserID: number, userID: number): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserGetForCaller' })
        return this.dbService.procedureExecute(requestID, 'CALL UserGetForCaller(?,?)', [callerUserID, userID]);
    }

    // Admin-only: platform-wide, paged user list for the admin console.
    // Deliberately not UserSearchByName, which hides Role <= 1 from customer search.
    // procedureExecute throws (NOT_ACCEPTABLE) on exit code 115202 when the caller
    // isn't an admin, so a normal return means the page is in data[0] and the
    // matching total in data[1].
    public AdminUsersList(
        requestID: string, actorUserID: number, query: string, limit: number, offset: number,
    ): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> AdminUsersList' })
        return this.dbService.procedureExecute(
            requestID, 'CALL AdminUsersList(?,?,?,?)', [actorUserID, query, limit, offset],
        );
    }

    // USER in user/requestaccess
    public UserRequestSave(requestID: string, email: string): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserRequestSave' })
        return this.dbService.procedureExecute(requestID, 'CALL UserRequestSave(?)', [email]);
    }

    public UserPassTokenGet(requestID: string, uuidToken: string, purpose: string): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserPassTokenGet' })
        return this.dbService.procedureExecute(requestID, 'CALL UserPassTokenGet(?,?)', [uuidToken, purpose]);
    }

    public UserPassTokenSave(requestID: string, email: string, uuidToken: string, purpose: string): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserPassTokenSave' })
        return this.dbService.procedureExecute(requestID, 'CALL UserPassTokenSave(?,?,?)', [email, uuidToken, purpose]);
    }

    public UserPassTokenUpdate(requestID: string, userID: string, newPass: string, newSalt: string, purpose: string): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserPassTokenUpdate' })
        return this.dbService.procedureExecute(requestID, 'CALL UserPassTokenUpdate(?,?,?,?)', [userID, newPass, newSalt, purpose]);
    }

    public UserUpdateSettings(requestID: string, userID: string, name: string, surname: string, themeID: number, langID: number): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserUpdateSettings' })
        return this.dbService.procedureExecute(requestID, 'CALL UserUpdateSettings(?,?,?,?,?)', [userID, name, surname, themeID, langID]);
    }

    /** Revokes every other session of the account (keeps _KeepJti's). Answers SessionsRevoked. */
    public UserUpdatePassword(requestID: string, userID: string, password: string, salt: string, keepJti: string | null = null): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserUpdatePassword' })
        return this.dbService.procedureExecute(requestID, 'CALL UserUpdatePassword(?,?,?,?)', [userID, password, salt, keepJti]);
    }

    public UserFontSizeSet(requestID: string, userID: number, fontSizeID: number): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserFontSizeSet' })
        return this.dbService.procedureExecute(requestID, 'CALL UserFontSizeSet(?,?)', [userID, fontSizeID]);
    }

    // ---- sessions (DB 21) -----------------------------------------------------------
    public UserSessionStart(requestID: string, userID: number, deviceID: string, jti: string, expiresAt: string, appName: string | null, appVersion: string | null): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserSessionStart' })
        return this.dbService.procedureExecute(requestID, 'CALL UserSessionStart(?,?,?,?,?,?)', [userID, deviceID, jti, expiresAt, appName, appVersion]);
    }

    public UserSessionRefresh(requestID: string, jti: string, expiresAt: string): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserSessionRefresh' })
        return this.dbService.procedureExecute(requestID, 'CALL UserSessionRefresh(?,?)', [jti, expiresAt]);
    }

    public UserSessionEnd(requestID: string, userID: number, jti: string): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserSessionEnd' })
        return this.dbService.procedureExecute(requestID, 'CALL UserSessionEnd(?,?)', [userID, jti]);
    }

    public UserSessionsGet(requestID: string, userID: number, currentJti: string | null): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserSessionsGet' })
        return this.dbService.procedureExecute(requestID, 'CALL UserSessionsGet(?,?)', [userID, currentJti]);
    }

    public UserSessionRevoke(requestID: string, userID: number, sessionID: number): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserSessionRevoke' })
        return this.dbService.procedureExecute(requestID, 'CALL UserSessionRevoke(?,?)', [userID, sessionID]);
    }

    public UserSessionRevokeOthers(requestID: string, userID: number, keepJti: string | null): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserSessionRevokeOthers' })
        return this.dbService.procedureExecute(requestID, 'CALL UserSessionRevokeOthers(?,?)', [userID, keepJti]);
    }

    public UserUpdateProfile(requestID: string, userID: string, name: string, surname: string, email: string | null, phone: string | null, profilePicture: string | null = null): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserUpdateProfile' })
        return this.dbService.procedureExecute(requestID, 'CALL UserUpdateProfile(?,?,?,?,?,?)', [userID, name, surname, email, phone, profilePicture]);
    }

    /** NULL removes it. Answers `OldS3Key` (an avatars/ key or NULL) so the file can go. */
    public UserAvatarSet(requestID: string, userID: number, s3Key: string | null): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserAvatarSet' })
        return this.dbService.procedureExecute(requestID, 'CALL UserAvatarSet(?,?)', [userID, s3Key]);
    }

    public UserAvatarGet(requestID: string, targetUserID: number, userID: number): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserAvatarGet' })
        return this.dbService.procedureExecute(requestID, 'CALL UserAvatarGet(?,?)', [targetUserID, userID]);
    }

    public UserDeviceSave(requestID: string, userID: string, deviceID: string, deviceInfo: string, appVersion: string | null = null, appName: string | null = null): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserDeviceSave' })
        return this.dbService.procedureExecute(requestID, 'CALL UserDeviceSave(?,?,?,?,?)', [userID, deviceID, deviceInfo, appVersion, appName]);
    }

    /** `consent` = the published versions (LEGAL_VERSIONS), recorded in the same transaction. */
    /** The account's mail language (LangID), by UserID or else by e-mail; no row = Croatian. */
    public async UserMailLangGet(requestID: string, userID: number | null, email: string | null): Promise<MailLang> {
        this.logger.log({ requestID, message: '|Db=> UserMailLangGet' });
        const ret = await this.dbService.procedureExecute(requestID, 'CALL UserMailLangGet(?,?)', [userID ?? 0, email ?? '']);
        return mailLangOf((ret['data']?.[0] as Array<{ LangID?: number }> | undefined)?.[0]?.LangID);
    }

    public UserSignUp(requestID: string, email: string, newPass: string, newSalt: string, newVerifyMailUuid: string, purpose: string, name: string, surname: string | undefined, phone: string | undefined, consent: SignupConsent): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserSignUp' })
        return this.dbService.procedureExecute(requestID, 'CALL UserSignUp(?,?,?,?,?,?,?,?,?,?,?,?,?)',
            [email, newPass, newSalt, newVerifyMailUuid, purpose, name, surname ?? '', phone ?? '', consent.privacy, consent.terms, consent.appName, consent.locale,
                langIDOfLocale(consent.locale)]);
    }

    // ---- consent (DB 22) ------------------------------------------------------------
    public UserConsentSave(requestID: string, userID: number, docType: string, docVersion: string, source: string, appName: string, locale: string): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserConsentSave' })
        return this.dbService.procedureExecute(requestID, 'CALL UserConsentSave(?,?,?,?,?,?)', [userID, docType, docVersion, source, appName, locale]);
    }

    public UserConsentsGet(requestID: string, userID: number): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserConsentsGet' })
        return this.dbService.procedureExecute(requestID, 'CALL UserConsentsGet(?)', [userID]);
    }

    public UserVerifyEmailToken(requestID: string, uuid: string, purpose: string): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserVerifyEmailToken' })
        return this.dbService.procedureExecute(requestID, 'CALL UserVerifyEmailToken(?,?)', [uuid, purpose]);
    }

    public UserSendVerification(requestID: string, email: string, newVerifyMailUuid: string, purpose: string): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserSendVerification' })
        return this.dbService.procedureExecute(requestID, 'CALL UserSendVerification(?,?,?)', [email, newVerifyMailUuid, purpose]);
    }

    public userSettingsGet(requestID: string, userID: number): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserSettingsGet' });
        return this.dbService.procedureExecute(requestID, 'CALL UserSettingsGet(?)', [userID]);
    }

    // Four settings: language, theme and the two notification toggles. The proc,
    // the table and this call all carry exactly those four.
    public userSettingsSave(
        requestID: string,
        userID: number,
        langID: number,
        themeID: number,
        pushNotifications: number,
        alertSounds: number,
    ): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserSettingsSave' });
        return this.dbService.procedureExecute(
            requestID,
            'CALL UserSettingsSave(?,?,?,?,?)',
            [userID, langID, themeID, pushNotifications, alertSounds],
        );
    }

    public appConfigGet(requestID: string): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> AppConfigGet' });
        return this.dbService.procedureExecute(requestID, 'CALL AppConfigGet()', []);
    }

    // ── account deletion (ver13_to_ver14, busLine's user side) ───────────────
    // Filing a request deletes nothing; staff take the export and erase afterwards.

    public UserDeletionRequestGet(requestID: string, userID: number): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserDeletionRequestGet' })
        return this.dbService.procedureExecute(requestID, 'CALL UserDeletionRequestGet(?)', [userID]);
    }

    public UserDeletionRequestCreate(requestID: string, userID: number, reason: string, source: string): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserDeletionRequestCreate' })
        return this.dbService.procedureExecute(requestID, 'CALL UserDeletionRequestCreate(?,?,?)', [userID, reason, source]);
    }

    /** forStaff: our admin's copy (user/admin/:id/export) -- the proc reads no health data for it (task 20, PLAN §5.8). */
    public UserDataExportGet(requestID: string, userID: number, forStaff = false): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserDataExportGet' })
        return this.dbService.procedureExecute(requestID, 'CALL UserDataExportGet(?, ?)', [userID, forStaff ? 1 : 0]);
    }

    public UserDataExportStamp(requestID: string, userID: number): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserDataExportStamp' })
        return this.dbService.procedureExecute(requestID, 'CALL UserDataExportStamp(?)', [userID]);
    }

    // ── the console's user screen (2026-10-13, from busLine) ────────────────────
    /** Named sets: core, settings, devices, sessions, pushtokens, deletion, ... */
    public AdminUserDetail(requestID: string, actorUserID: number, targetUserID: number): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> AdminUserDetail' })
        return this.dbService.procedureExecute(requestID, 'CALL AdminUserDetail(?,?)', [actorUserID, targetUserID]);
    }

    public AdminUserSessionsRevokeAll(requestID: string, actorUserID: number, targetUserID: number): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> AdminUserSessionsRevokeAll' })
        return this.dbService.procedureExecute(requestID, 'CALL AdminUserSessionsRevokeAll(?,?)', [actorUserID, targetUserID]);
    }

    public AdminUserClearRetry(requestID: string, actorUserID: number, targetUserID: number): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> AdminUserClearRetry' })
        return this.dbService.procedureExecute(requestID, 'CALL AdminUserClearRetry(?,?)', [actorUserID, targetUserID]);
    }

    public AdminEraseTargetGet(requestID: string, userID: number): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> AdminEraseTargetGet' })
        return this.dbService.procedureExecute(requestID, 'CALL AdminEraseTargetGet(?)', [userID]);
    }

    public AdminUserErase(
        requestID: string, actorUserID: number, targetUserID: number, confirmEmail: string, deletionRequestID: number,
    ): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> AdminUserErase' })
        return this.dbService.procedureExecute(
            requestID, 'CALL AdminUserErase(?,?,?,?,1)', [actorUserID, targetUserID, confirmEmail, deletionRequestID],
        );
    }

    public AdminDeletionRequestsList(
        requestID: string, actorUserID: number, status: number, limit: number, offset: number,
    ): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> AdminDeletionRequestsList' })
        return this.dbService.procedureExecute(
            requestID, 'CALL AdminDeletionRequestsList(?,?,?,?)', [actorUserID, status, limit, offset],
        );
    }

    public AdminDeletionRequestResolve(
        requestID: string, actorUserID: number, deletionRequestID: number, status: number, note: string,
    ): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> AdminDeletionRequestResolve' })
        return this.dbService.procedureExecute(
            requestID, 'CALL AdminDeletionRequestResolve(?,?,?,?)', [actorUserID, deletionRequestID, status, note],
        );
    }

    public UserDeletionRequestWithdraw(requestID: string, userID: number, deletionRequestID: number): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> UserDeletionRequestWithdraw' })
        return this.dbService.procedureExecute(requestID, 'CALL UserDeletionRequestWithdraw(?,?)', [userID, deletionRequestID]);
    }
}
