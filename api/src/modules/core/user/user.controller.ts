/* eslint-disable @typescript-eslint/no-non-null-assertion */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
import { langIDOfLocale } from '../../../common/misc/languages';
import { Response } from 'express';
import { randomUUID } from 'crypto';
import { Logger, Controller, Param, Res, Get, Post, Body, Query, HttpException, HttpStatus, Put, Delete, ParseIntPipe, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiUnauthorizedResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags, ApiQuery, ApiConsumes } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { plainToInstance } from 'class-transformer';
import { v4 as uuid } from 'uuid';

import { Public, Roles, RequestID } from '../../../common/decorators';
import { MailService } from '../../../common/mails/mail.service';

import { UserService } from './user.service';
import { S3Service } from '../../../common/s3/s3.service';
import { sniffFileType } from '../../../common/s3/fileType';
import { AVATAR_MIME, MAX_AVATAR_BYTES, avatarPath } from './avatar';
import { UserGetReturn, UserProfileMeReturn, AdminUserListReturn } from './entity';
import { UserTokenEntity } from '../user/entity';
import { OnlyEmailDto, GetUserFromUserIDDto, NewpasswordDto, SignupDto, OnlyUuidDto, DeletionRequestDto, AdminDeletionRequestCreateDto, AdminEraseUserDto, AdminDeletionResolveDto , SaveConsentDto } from './dto';
import { cellText, groupSets, pickRow, pickSet } from '../../../common/database/resultSets';
import { ErasedAccountsRegistry } from '../../../common/auth/erasedAccounts.registry';
import { SessionDenylistService } from '../../../common/auth/sessionDenylist.service';
import { OwnPasswordService } from '../../../common/auth/ownPassword.service';
import { RequireReauth } from '../../../common/auth/reauth/reauth.guard';
import { ReauthService } from '../../../common/auth/reauth/reauth.service';
import { ReauthDto } from '../../../common/auth/reauth/reauth.dto';
import { AuditService } from '../audit/audit.service';
import { LEGAL_VERSIONS, outstandingConsents, type StoredConsent } from '../../../common/legal/legalVersions';
import { DATA_EXPORT_NOTE, DataExportRequestLimiter, dataExportFileName } from './dataExport';
import { FieldCryptoService } from '../../../common/crypto/fieldCrypto.service';
import { openExportedMessages } from '../chat/chatExport';
import { eraseConfirmationRefusal, type EraseTarget } from './eraseConfirmation';
import {
    giveMeMailTemplateDataExportReady, giveMeMailTemplateDeletionCompleted, giveMeMailTemplateDeletionRequestReceived,
} from './templates/accountData.template';
import { UserSettingsSaveDto } from './dto/updateUser.dto';

import { giveMeMailTemplateForgotPassword } from './templates/forgotPassword.template';

import { htmlMailToTextMail, kriptiraj, salt } from '../../../common/misc/stuff';
import { IEnvConfigFixLinks } from '../../../configs/configEnv.interface';
import { UpdateUserSettingsDto, UpdateUserPasswordDto, UpdateUserProfileDto } from './dto/updateUser.dto';
import { giveMeMailTemplateVerifyMail } from './templates/verifyMail.template';
import { MAIL_SUBJECTS, mailLangOf } from './templates/mailChrome';

@ApiTags('user')
@Controller('user')
export class UserController {
    constructor(
        private userService: UserService,
        private mailService: MailService,
        private configService: ConfigService,
        private s3Service: S3Service,
        private erasedAccounts: ErasedAccountsRegistry,
        private sessionDenylist: SessionDenylistService,
        private ownPassword: OwnPasswordService,
        private audit: AuditService,
        private reauth: ReauthService,
        private fieldCrypto: FieldCryptoService,
    ) { }
    private readonly logger = new Logger(UserController.name);

    private firstRow(ret: { data: unknown[] }): unknown {
        return (ret.data[0] as unknown[] | undefined)?.[0];
    }

    /**
     * Store a new avatar for the caller: a photo only (sniffed from its bytes), private
     * under avatars/<uuid>.<ext>, the replaced file deleted. Returns the path to show.
     */
    private async storeAvatar(requestID: string, userID: number, buffer: Buffer | undefined): Promise<string | null> {
        if (!buffer || buffer.length === 0 || buffer.length > MAX_AVATAR_BYTES) { throw new HttpException('115655', HttpStatus.NOT_ACCEPTABLE); }
        const type = sniffFileType(buffer);
        if (!type || !type.mime.startsWith('image/')) { throw new HttpException('115655', HttpStatus.NOT_ACCEPTABLE); }
        if (!this.s3Service.isEnabled()) { throw new HttpException('115656', HttpStatus.NOT_ACCEPTABLE); }
        const key = `avatars/${randomUUID()}.${type.ext}`;
        if (!(await this.s3Service.putPrivate(key, buffer, type.mime, requestID))) {
            throw new HttpException('115656', HttpStatus.NOT_ACCEPTABLE);
        }
        let old: string | null | undefined;
        try {
            const ret = await this.userService.UserAvatarSet(requestID, userID, key);
            old = (this.firstRow(ret) as { OldS3Key?: string | null } | undefined)?.OldS3Key;
        } catch (err) {
            await this.s3Service.deleteByKey(key, requestID);
            throw err;
        }
        await this.s3Service.deleteByKey(old, requestID);
        return avatarPath(userID, key);
    }

    /** Remove the caller's avatar and its file. */
    private async clearAvatar(requestID: string, userID: number): Promise<void> {
        const ret = await this.userService.UserAvatarSet(requestID, userID, null);
        await this.s3Service.deleteByKey((this.firstRow(ret) as { OldS3Key?: string | null } | undefined)?.OldS3Key, requestID);
    }

    // ==== consent (DB 22) =============================================================

    /**
     * What this account accepted and what it still owes: `{ required, accepted,
     * outstanding }`. `required` comes from LEGAL_VERSIONS, so an old app cannot decide
     * what "current" means. Declared above @Get(':UserID'), or 'consents' would be read
     * as a UserID.
     */
    @Get('/consents')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: "{ required: { privacy, terms }, accepted: { privacy?, terms? }, outstanding: ['terms', ...] }" })
    async consentsGet(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET user/consents => validationOK' });
        const ret = await this.userService.UserConsentsGet(requestID, Number(res.locals.decoded.userID));
        const stored = pickSet(ret['data'], 'consents') as unknown as StoredConsent[];
        const accepted: Record<string, string> = {};
        for (const c of stored) { if (!(c.DocType in accepted)) accepted[c.DocType] = c.DocVersion; }
        res.json({ required: LEGAL_VERSIONS, accepted, outstanding: outstandingConsents(stored) });
    }

    /** Accept the PUBLISHED version of one document (the version is stamped here). */
    @Post('/consents')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ DocType, DocVersion, outstanding }' })
    @ApiNotAcceptableResponse({ description: 'Unknown document (115661).' })
    async consentSave(@RequestID() requestID: string, @Body() body: SaveConsentDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST user/consents => validationOK' });
        const userID = Number(res.locals.decoded.userID);
        const version = LEGAL_VERSIONS[body.DocType];
        await this.userService.UserConsentSave(requestID, userID, body.DocType, version, 'app', body.AppName ?? '', body.Locale ?? '');
        const ret = await this.userService.UserConsentsGet(requestID, userID);
        res.json({ DocType: body.DocType, DocVersion: version, outstanding: outstandingConsents(pickSet(ret['data'], 'consents') as unknown as StoredConsent[]) });
    }

    // Declared above @Get(':UserID'), or 'sessions' would be read as a UserID.
    /** Where you are signed in: your live sessions, this one first (`IsCurrent`). */
    @Get('/sessions')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '[{ SessionID, IssuedAt, ExpiresAt, AppName, AppVersion, DeviceInfo, IsCurrent }]' })
    async sessionsGet(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET user/sessions => validationOK' });
        const jti: unknown = res.locals.decoded?.jti;
        const ret = await this.userService.UserSessionsGet(requestID, Number(res.locals.decoded.userID), typeof jti === 'string' ? jti : null);
        res.json((ret['data'][0] as unknown[] | undefined) ?? []);
    }

    /**
     * An avatar, streamed to the account itself (115654 to anyone else, and when there
     * is none). Never a public URL.
     */
    @Get('/avatar/:UserID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The picture, with its Content-Type.' })
    @ApiNotAcceptableResponse({ description: 'No avatar, or not yours to see (115654).' })
    async avatarGet(@RequestID() requestID: string, @Param('UserID', ParseIntPipe) targetUserID: number, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET user/avatar/:UserID => validationOK' });
        const ret = await this.userService.UserAvatarGet(requestID, targetUserID, Number(res.locals.decoded.userID));
        const key = (this.firstRow(ret) as { S3Key?: string } | undefined)?.S3Key;
        const stream = key ? await this.s3Service.getStream(key, requestID) : null;
        if (!key || !stream) { throw new HttpException('115654', HttpStatus.NOT_ACCEPTABLE); }
        res.setHeader('Content-Type', AVATAR_MIME[key.slice(key.lastIndexOf('.') + 1)] ?? 'application/octet-stream');
        res.setHeader('Cache-Control', 'private, max-age=86400');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        stream.pipe(res);
    }

    /** Set your avatar from a photo (multipart field `file`, at most 10 MB). */
    @Post('/profile/me/avatar')
    @Roles('user')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_AVATAR_BYTES + 1, files: 1 } }))
    @ApiConsumes('multipart/form-data')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ profilePicture }: the path to show it.' })
    @ApiNotAcceptableResponse({ description: 'Not a photo or too big (115655), not stored (115656).' })
    async avatarSet(
        @RequestID() requestID: string,
        @UploadedFile() file: { size: number; buffer: Buffer } | undefined, @Res() res: Response,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router POST user/profile/me/avatar => validationOK' });
        if (!file || file.size > MAX_AVATAR_BYTES) { throw new HttpException('115655', HttpStatus.NOT_ACCEPTABLE); }
        res.json({ profilePicture: await this.storeAvatar(requestID, Number(res.locals.decoded.userID), file.buffer) });
    }

    /** Remove your avatar; its file is deleted at once. */
    @Delete('/profile/me/avatar')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ profilePicture: null }.' })
    async avatarClear(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE user/profile/me/avatar => validationOK' });
        await this.clearAvatar(requestID, Number(res.locals.decoded.userID));
        res.json({ profilePicture: null });
    }

    // Admin-only: platform-wide, paged user list for the admin console.
    // Declared before @Get(':UserID') so the literal path always wins.
    @Get('/admin/list')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiQuery({ name: 'q', required: false, description: 'Free-text filter on email / name / surname. Omit for all users.' })
    @ApiQuery({ name: 'limit', required: false, description: 'Page size, 1..200 (default 50).' })
    @ApiQuery({ name: 'offset', required: false, description: 'Rows to skip (default 0).' })
    @ApiOkResponse({ description: 'Paged list of every user on the platform. Returns { rows, total, limit, offset }.' })
    @ApiUnauthorizedResponse({ description: 'Caller is not an admin (Users.Role > 1).' })
    @ApiNotAcceptableResponse({ description: 'Caller is not an admin (115202).' })
    async adminUsersList(
        @RequestID() requestID: string,
        @Res() res: Response,
        @Query('q') q?: string,
        @Query('limit') limit?: string,
        @Query('offset') offset?: string,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router GET user/admin/list => validationOK' });
        const actorUserID = Number(res.locals.decoded.userID);
        const useLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
        const useOffset = Math.max(Number(offset) || 0, 0);

        // procedureExecute throws (NOT_ACCEPTABLE) on exit code 115202 (not an admin).
        const retData = await this.userService.AdminUsersList(
            requestID, actorUserID, q ?? '', useLimit, useOffset,
        );
        const rows = (retData['data'][0] as any[]) ?? [];
        const total = Number((retData['data'][1] as any[])?.[0]?.TotalCount ?? 0);

        res.json({
            rows: rows.map((r) => plainToInstance(AdminUserListReturn, r)),
            total,
            limit: useLimit,
            offset: useOffset,
        });
    }

    @Get('/profile/me')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'Return own profile: name, surname, contact, avatar, language and theme.', type: UserProfileMeReturn })
    @ApiUnauthorizedResponse({ description: 'Forbidden.' })
    async profileMe(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET user/profile/me => validationOK' });

        // There are no stats to aggregate here, so this is the user row itself.
        const userID = Number(res.locals.decoded.userID);
        const retData = await this.userService.UserGet(requestID, userID);
        const row = (retData['data'][0] as Record<string, unknown>[] | undefined)?.[0] ?? null;
        // NIKAD ne vracati sirovi red iz UserGet-a: nosi Salt i PassUuid (vrijednost
        // koja sjedi u JWT-u). Entitet je taj koji odlucuje sto izlazi van.
        const out = row ? plainToInstance(UserProfileMeReturn, row) : null;
        // The stored value is a private key: the client gets the path that streams it.
        if (out) { out.ProfilePicture = avatarPath(userID, out.ProfilePicture); }
        res.json(out);
    }

    @Put('/profile/me')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'Update own profile: name, surname, email, phone.' })
    @ApiUnauthorizedResponse({ description: 'Forbidden.' })
    @ApiNotAcceptableResponse({ description: 'Provided data not acceptable.' })
    async updateProfileMe(@RequestID() requestID: string, @Body() inputData: UpdateUserProfileDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT user/profile/me => validationOK' });
        const userID = String(res.locals.decoded.userID);
        await this.userService.UserUpdateProfile(
            requestID, userID,
            inputData.Name, inputData.Surname,
            inputData.Email ?? null, inputData.Phone ?? null,
            null,
        );
        // Avatar: undefined → don't touch, '' → clear, an image data URI → store it as a
        // private file. ANY OTHER STRING IS IGNORED: the stored value is what the avatar
        // proxy streams, so a client-chosen value (another account's key, say) must never
        // reach the column. The answer is the path to show; undefined = unchanged.
        let profilePicture: string | null | undefined;
        const pic = inputData.ProfilePicture;
        if (pic === '') {
            await this.clearAvatar(requestID, Number(userID));
            profilePicture = null;
        } else if (pic?.startsWith('data:image/')) {
            const b64 = pic.slice(pic.indexOf(',') + 1);
            profilePicture = await this.storeAvatar(requestID, Number(userID), Buffer.from(b64, 'base64'));
        }
        res.json({ ok: true, profilePicture });
    }

    @Get('/app-config')
    @Public()
    @ApiOkResponse({ description: 'Return app version and config.' })
    async appConfig(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET user/app-config => validationOK' });
        const retData = await this.userService.appConfigGet(requestID);
        const rows = retData['data'][0] as { ConfigKey: string; ConfigValue: string }[];
        const config: Record<string, string> = {};
        rows?.forEach((r) => { config[r.ConfigKey] = r.ConfigValue; });
        res.json(config);
    }

    @Get('/settings/me')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'Return current user settings.' })
    @ApiUnauthorizedResponse({ description: 'Forbidden.' })
    async settingsGet(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET user/settings/me => validationOK' });
        const userID = Number(res.locals.decoded.userID);
        const retData = await this.userService.userSettingsGet(requestID, userID);
        const row = (retData['data'][0] as Record<string, unknown>[] | undefined)?.[0] ?? null;
        res.json(row);
    }

    @Put('/settings/me')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'Save user settings.' })
    @ApiUnauthorizedResponse({ description: 'Forbidden.' })
    @ApiNotAcceptableResponse({ description: 'Provided data not acceptable.' })
    async settingsSave(@RequestID() requestID: string, @Body() body: UserSettingsSaveDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT user/settings/me => validationOK' });
        const userID = Number(res.locals.decoded.userID);
        await this.userService.userSettingsSave(
            requestID, userID,
            body.LangID, body.ThemeID, body.PushNotifications, body.AlertSounds,
        );
        res.json({ success: true });
    }

    /** Text size (DB 23): 0 small, 1 normal, 2 large. Read back by GET /settings/me. */
    @Put('/settings/me/font-size')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ FontSizeID }' })
    @ApiNotAcceptableResponse({ description: 'Not 0, 1 or 2 (115664).' })
    async fontSizeSet(@RequestID() requestID: string, @Body() body: { FontSizeID?: unknown }, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT user/settings/me/font-size => validationOK' });
        const size = Number(body?.FontSizeID);
        if (![0, 1, 2].includes(size)) throw new HttpException('115664', HttpStatus.NOT_ACCEPTABLE);
        const ret = await this.userService.UserFontSizeSet(requestID, Number(res.locals.decoded.userID), size);
        res.json(this.firstRow(ret) ?? { FontSizeID: size });
    }

    // ── account data: export, deletion request, erase ───────────────────────
    //
    // busLine's three operations, deliberately not one button:
    //   1. EXPORT -- the person's own data, no staff involved (Art. 15 / 20), and the
    //      precondition for (3). The app cannot save a file (no expo-file-system), so
    //      it asks for a mailed copy; the console downloads it.
    //   2. REQUEST -- POST /user/deletion-request from the app. Files a row, mails a
    //      receipt and our notification address. Deletes NOTHING (Apple 5.1.1(v)
    //      requires the request to start in the app, not to complete there).
    //   3. ERASE -- POST /user/admin/:UserID/erase, staff only, typed-email
    //      confirmation, export-first enforced. Anonymises the Users row in place.
    //
    // All declared above @Get(':UserID'), or '/export' would be read as a UserID.
    //
    // The record of who erased whom and when is the AdminActions row (runAudited) and
    // the closed DataDeletionRequests row (ProcessedByUserID, ProcessedAt, Status 1);
    // the log lines below carry ids, never an address.

    // One mailed copy per account every 10 minutes (busLine's rule).
    private readonly dataExportLimiter = new DataExportRequestLimiter();

    /** A due date as people read it in the mails: "10 November 2026". */
    private static formatDue(value: unknown, lang: 'hr' | 'en'): string {
        const d = value instanceof Date ? value : new Date(cellText(value));
        const when = Number.isNaN(d.getTime()) ? new Date(Date.now() + 30 * 86400000) : d;
        return when.toLocaleDateString(lang === 'en' ? 'en-GB' : 'hr-HR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Zagreb' });
    }

    @Get('/export/me')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'Everything held about the calling account (GDPR Art. 15 / 20), as named sets. Credentials are excluded (password hash, link secrets, Google Play purchase tokens; push tokens masked) and which member of staff acted is withheld. Taking it stamps ExportedAt on an open deletion request.' })
    @ApiUnauthorizedResponse({ description: 'Forbidden.' })
    async userDataExportMe(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET user/export/me => validationOK' });
        const userID = Number(res.locals.decoded.userID);
        // BY NAME, and all of it: most sets are empty and are dropped by the DB
        // layer, and a set added to the proc later appears here untouched.
        const retData = await this.userService.UserDataExportGet(requestID, userID);
        // task 18: the chat messages they wrote are ciphertext in the proc's answer: opened for this file only
        const sets = openExportedMessages(groupSets(retData['data']), (context, enc) => this.fieldCrypto.decrypt(context, enc));
        // With an open deletion request, this export is the evidence the erase
        // insists on. Stamped here, outside the read-only proc.
        await this.userService.UserDataExportStamp(requestID, userID);
        res.json({ exportedAt: new Date().toISOString(), note: DATA_EXPORT_NOTE, data: sets });
    }

    @Post('/export/me/email')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'Mails the full export (same content as GET /export/me) as a JSON attachment to the address on the account. Returns { sent, sets, records, sizeBytes }. One request per account every 10 minutes.' })
    @ApiNotAcceptableResponse({ description: 'No such user (115601); a copy was already requested in the last 10 minutes (115602).' })
    @ApiUnauthorizedResponse({ description: 'Forbidden.' })
    async userDataExportMeEmail(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST user/export/me/email => validationOK' });
        const userID = Number(res.locals.decoded.userID);

        // Before anything is read: building a copy is the expensive part. The slot
        // goes back unless a mail actually went out.
        const limitKey = String(userID);
        if (!this.dataExportLimiter.tryAcquire(limitKey)) {
            throw new HttpException('115602', HttpStatus.NOT_ACCEPTABLE);
        }
        let delivered = false;
        try {
            const retData = await this.userService.UserDataExportGet(requestID, userID);
            // task 18: the chat messages they wrote are ciphertext in the proc's answer: opened for this file only
            const sets = openExportedMessages(groupSets(retData['data']), (context, enc) => this.fieldCrypto.decrypt(context, enc));
            // To the verified address on the account, never wherever the handset says.
            const email = String((sets['profile']?.[0]?.['Email'] as string | null | undefined) ?? '');
            if (email.length === 0) {
                throw new HttpException('115601', HttpStatus.NOT_ACCEPTABLE);
            }
            const fileName = dataExportFileName(userID);
            // In memory, never a file on the server's disk: the export is personal
            // data, and nothing personal from a request is written to disk here.
            const content = Buffer.from(JSON.stringify(
                { exportedAt: new Date().toISOString(), note: DATA_EXPORT_NOTE, data: sets }, null, 2,
            ), 'utf8');
            const lang = mailLangOf(sets['profile']?.[0]?.['LangID']);
            const htmlMail = giveMeMailTemplateDataExportReady(fileName, lang);
            delivered = await this.mailService.sendThatMail(
                requestID, email, MAIL_SUBJECTS.dataExport[lang], htmlMailToTextMail(htmlMail), htmlMail,
                { filename: fileName, content, contentType: 'application/json' }, 'data_export',
            );
            // Only after a real send: an export nobody received is not evidence that
            // a record existed, and this stamp is what unblocks the erase.
            if (delivered) {
                await this.userService.UserDataExportStamp(requestID, userID);
            }
            res.json({
                sent: delivered,
                sets: Object.keys(sets).length,
                records: Object.values(sets).reduce((sum, rows) => sum + rows.length, 0),
                sizeBytes: content.length,
            });
        } finally {
            if (!delivered) this.dataExportLimiter.release(limitKey);
        }
    }

    @Get('/deletion-request')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'This account\'s deletion requests, newest first, and whether it may file one: blockedCode 0 or 115613 (staff).' })
    @ApiUnauthorizedResponse({ description: 'Forbidden.' })
    async deletionRequestGet(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET user/deletion-request => validationOK' });
        const userID = Number(res.locals.decoded.userID);
        const retData = await this.userService.UserDeletionRequestGet(requestID, userID);
        const eligibility = pickRow(retData['data'], 'eligibility');
        res.json({
            requests: pickSet(retData['data'], 'deletionRequests'),
            blockedCode: Number(eligibility?.['BlockedCode'] ?? 0),
        });
    }

    @Post('/deletion-request')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'Files a deletion request (or returns the one already open, AlreadyOpen = 1). Deletes nothing: staff erase the account within 30 days. A new request mails a receipt to the account and an alert to our notification address.' })
    @ApiUnauthorizedResponse({ description: 'Forbidden.' })
    @ApiNotAcceptableResponse({ description: '115611 no such user, 115612 already erased, 115613 staff account, 115614 the last president of a club (hand the role over first).' })
    async deletionRequestCreate(@RequestID() requestID: string, @Body() body: DeletionRequestDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST user/deletion-request => validationOK' });
        const userID = Number(res.locals.decoded.userID);
        const retData = await this.userService.UserDeletionRequestCreate(requestID, userID, (body.Reason ?? '').trim(), 'app');
        const row = ((retData['data'][0] as any[])?.[0] ?? null) as (Record<string, unknown> & { Email?: string | null }) | null;
        await this.sendDeletionRequestMails(requestID, userID, row);
        // Email came back only so the receipt could be addressed.
        if (row) delete row.Email;
        res.json(row);
    }

    /**
     * The receipt (it starts the 30 days in the person's own records) and the alert
     * to our notification address (a queue nobody is told about is a queue that
     * expires). Only for a NEW request: mailing the same notice again because
     * somebody re-opened the screen reads as a second deletion. A mail failure is
     * logged, never thrown -- the request is filed either way.
     */
    private async sendDeletionRequestMails(
        requestID: string, userID: number, row: (Record<string, unknown> & { Email?: string | null }) | null,
    ): Promise<void> {
        if (!row || Number(row['AlreadyOpen'] ?? 0) === 1) return;
        const email = String(row.Email ?? '');
        try {
            if (email.length > 0) {
                const lang = await this.userService.UserMailLangGet(requestID, userID, null);
                const htmlMail = giveMeMailTemplateDeletionRequestReceived(UserController.formatDue(row['DueAt'], lang), lang);
                await this.mailService.sendThatMail(
                    requestID, email, MAIL_SUBJECTS.deletionReceived[lang], htmlMailToTextMail(htmlMail), htmlMail,
                    undefined, 'deletion_request',
                );
            }
            const notifyTo = this.configService.get<{ sendNotificationMailTo?: string }>('mails')?.sendNotificationMailTo;
            const due = UserController.formatDue(row['DueAt'], 'en');
            if (notifyTo) {
                await this.mailService.sendThatMail(
                    requestID, notifyTo, 'Na Terenu: account deletion request',
                    `UserID ${String(userID)} asked for their account to be deleted (request #${cellText(row['RequestID']) || '?'}). Due: ${due}. Open the console's Deletion requests queue.`,
                    `<p>UserID ${String(userID)} asked for their account to be deleted (request #${cellText(row['RequestID']) || '?'}).</p><p>Due: ${due}.</p><p>Open the console's Deletion requests queue.</p>`,
                    undefined, 'deletion_request_staff',
                );
            }
        } catch (err) {
            this.logger.warn({ requestID, message: `|deletion request filed but a mail failed: ${String(err)}` });
        }
    }

    @Delete('/deletion-request')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'Withdraws this account\'s open deletion request.' })
    @ApiUnauthorizedResponse({ description: 'Forbidden.' })
    @ApiNotAcceptableResponse({ description: '115621 no open request.' })
    async deletionRequestWithdraw(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE user/deletion-request => validationOK' });
        const userID = Number(res.locals.decoded.userID);
        const retData = await this.userService.UserDeletionRequestWithdraw(requestID, userID, 0);
        res.json((retData['data'][0] as any[])?.[0] ?? null);
    }

    // ── the staff side ───────────────────────────────────────────────────────

    @Get('/admin/deletion-requests')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiQuery({ name: 'status', required: false, description: '0 open | 1 erased | 2 refused | 3 withdrawn | 255 any. Omitted = open only.' })
    @ApiOkResponse({ description: 'The account-deletion queue, oldest open request first, with AgeDays, DueAt, ExportedAt and the blocker (TargetRole). Returns { rows, total, limit, offset }.' })
    @ApiNotAcceptableResponse({ description: 'Caller is not staff (115631).' })
    async adminDeletionRequests(
        @RequestID() requestID: string,
        @Res() res: Response,
        @Query('status') status?: string,
        @Query('limit') limit?: string,
        @Query('offset') offset?: string,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router GET user/admin/deletion-requests => validationOK' });
        const actorUserID = Number(res.locals.decoded.userID);
        const useLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
        const useOffset = Math.max(Number(offset) || 0, 0);
        // Default to OPEN: the queue's job is what still needs doing.
        const parsed = status === undefined || status === '' ? 0 : Number(status);
        const useStatus = [0, 1, 2, 3, 255].includes(parsed) ? parsed : 0;
        const retData = await this.userService.AdminDeletionRequestsList(requestID, actorUserID, useStatus, useLimit, useOffset);
        const rows = (retData['data'][0] as any[]) ?? [];
        const total = Number((retData['data'][1] as any[])?.[0]?.TotalCount ?? 0);
        res.json({ rows, total, limit: useLimit, offset: useOffset });
    }

    // Closes a request WITHOUT erasing -- a refusal, or one that resolved itself.
    // Status 1 is refused here and in the proc: only the erase may mark it erased.
    @Post('/admin/deletion-requests/:RequestID/resolve')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'Closes an open deletion request without erasing anything (Status 2 refused, 3 closed). The note is required.' })
    @ApiNotAcceptableResponse({ description: 'Not staff (115651), no open request with that id (115652), or a status that cannot be set here (115653).' })
    async adminDeletionRequestResolve(
        @RequestID() requestID: string,
        @Param('RequestID', ParseIntPipe) deletionRequestID: number,
        @Body() body: AdminDeletionResolveDto,
        @Res() res: Response,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router POST user/admin/deletion-requests/:RequestID/resolve => validationOK' });
        const actorUserID = Number(res.locals.decoded.userID);
        // Audited (13.10). The note can name a person, so the row keeps only the status.
        const retData = await this.audit.runAudited(requestID,
            { actorUserID, action: 'deletion_request.resolve', targetType: 'deletion_request', targetID: deletionRequestID },
            () => this.userService.AdminDeletionRequestResolve(requestID, actorUserID, deletionRequestID, body.Status, body.Note.trim()),
            () => ({ summary: `Closed deletion request #${String(deletionRequestID)} as status ${String(body.Status)}`, details: { status: body.Status } }));
        this.logger.log({ requestID, message: `|deletion request ${String(deletionRequestID)} closed as ${String(body.Status)} by ${String(actorUserID)}` });
        res.json((retData['data'][0] as any[])?.[0] ?? null);
    }

    @Get('/admin/:UserID/export')
    @Roles('admin')
    // Everything about a person, in one file: the password, like busLine's export.
    @RequireReauth({ action: 'user.export', targetType: 'user', targetParam: 'UserID' })
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'Everything held about one account -- the same export the person gets from the app. Taking it stamps ExportedAt on their open deletion request, which is what unblocks the erase.' })
    @ApiNotAcceptableResponse({ description: 'No such user (115601).' })
    async adminUserExport(
        @RequestID() requestID: string,
        @Param('UserID', ParseIntPipe) targetUserID: number,
        @Res() res: Response,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router GET user/admin/:UserID/export => validationOK' });
        const actorUserID = Number(res.locals.decoded.userID);
        // Audited (13.10): reading everything about a person is itself an action on them.
        const retData = await this.audit.runAudited(requestID,
            { actorUserID, action: 'user.export', targetType: 'user', targetID: targetUserID },
            // task 20: our admin's copy carries no health data and no sensitive-data log (PLAN §5.8)
            () => this.userService.UserDataExportGet(requestID, targetUserID, true),
            () => ({ summary: `Exported the data of account #${String(targetUserID)}` }));
        // task 18, RULE 9 (no back door): OUR ADMIN NEVER READS A CHAT TEXT -- the copy staff take for an erasure lists the
        // messages without their words (Body null); the person's own export (above) opens them for the person only.
        const sets = openExportedMessages(groupSets(retData['data']), () => null);
        await this.userService.UserDataExportStamp(requestID, targetUserID);
        // The most privacy-sensitive read there is: ids in the log, nothing else.
        this.logger.log({ requestID, message: `|data export of ${String(targetUserID)} taken by ${String(actorUserID)}` });
        res.json({ exportedAt: new Date().toISOString(), note: DATA_EXPORT_NOTE, data: sets });
    }

    @Post('/admin/:UserID/deletion-request')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'Files a deletion request on behalf of someone who asked another way (by e-mail). Deletes nothing; it creates the queue row the erase needs. Mails the same receipt the app request does.' })
    @ApiNotAcceptableResponse({ description: 'No such user (115611), already erased (115612), staff (115613), the last president of a club (115614).' })
    async adminUserDeletionRequestCreate(
        @RequestID() requestID: string,
        @Param('UserID', ParseIntPipe) targetUserID: number,
        @Body() body: AdminDeletionRequestCreateDto,
        @Res() res: Response,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router POST user/admin/:UserID/deletion-request => validationOK' });
        const actorUserID = Number(res.locals.decoded.userID);
        const retData = await this.audit.runAudited(requestID,
            { actorUserID, action: 'deletion_request.create', targetType: 'user', targetID: targetUserID },
            () => this.userService.UserDeletionRequestCreate(requestID, targetUserID, (body.Reason ?? '').trim(), body.Source ?? 'email'),
            () => ({ summary: `Filed a deletion request for account #${String(targetUserID)} (source ${body.Source ?? 'email'})` }));
        const row = ((retData['data'][0] as any[])?.[0] ?? null) as (Record<string, unknown> & { Email?: string | null }) | null;
        await this.sendDeletionRequestMails(requestID, targetUserID, row);
        if (row) delete row.Email;
        res.json(row);
    }

    // THE IRREVERSIBLE ONE. Staff only (the proc re-checks), refused on an e-mail
    // mismatch, without an export on file and on staff accounts. The address is
    // compared here first
    // (eraseConfirmation.ts), before anything is deleted, and again in the proc.
    @Post('/admin/:UserID/erase')
    @Roles('admin')
    @RequireReauth({ action: 'user.erase', targetType: 'user', targetParam: 'UserID' })
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'GDPR Art. 17 erasure. Anonymises the Users row in place, deletes what is only theirs (devices, sessions, settings, alerts, mail log, club roles, guardian links -- a child whose last guardian this was and that nothing else points at goes with them -- and invitations to them), closes the request(s) and deletes their files from storage. ConfirmEmail is the address as the operator TYPED it. Returns the counts.' })
    @ApiNotAcceptableResponse({ description: 'Not staff (115641), no such user (115642), ConfirmEmail is not the account\'s address (115643), no export on file (115644), already erased (115645), target is staff (115646), the last president of a club that is not closed (115647), database error rolled back (115648).' })
    async adminUserErase(
        @RequestID() requestID: string,
        @Param('UserID', ParseIntPipe) targetUserID: number,
        @Body() body: AdminEraseUserDto,
        @Res() res: Response,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router POST user/admin/:UserID/erase => validationOK' });
        const actorUserID = Number(res.locals.decoded.userID);
        const confirmEmail = body.ConfirmEmail.trim();

        // Audited (13.10), the confirmation check INSIDE the audited block: a refused
        // erase (wrong address typed, no export on file, a staff account) leaves a row too.
        const { retData, mailTo, lang } = await this.audit.runAudited(requestID,
            { actorUserID, action: 'user.erase', targetType: 'user', targetID: targetUserID },
            async () => {
                // The address the account holds now: compared with what was TYPED, and
                // captured for the closing mail before the scrub replaces it.
                const targetRet = await this.userService.AdminEraseTargetGet(requestID, targetUserID);
                const target = ((targetRet['data'][0] as any[])?.[0] ?? null) as EraseTarget | null;
                const refusal = eraseConfirmationRefusal(confirmEmail, target);
                if (refusal !== null) {
                    this.logger.warn({ requestID, message: `|erase of ${String(targetUserID)} by ${String(actorUserID)} refused: ${refusal}` });
                    throw new HttpException(refusal, HttpStatus.NOT_ACCEPTABLE);
                }
                // The language of the closing mail, read while the row still says it.
                const lang = await this.userService.UserMailLangGet(requestID, targetUserID, null);
                const erased = await this.userService.AdminUserErase(
                    requestID, actorUserID, targetUserID, confirmEmail, body.RequestID ?? 0,
                );
                return { retData: erased, mailTo: String(target?.Email ?? '').trim(), lang };
            },
            (r) => ({ summary: `Erased account #${String(targetUserID)}`, details: pickRow(r.retData['data'], 'summary') ?? undefined }));
        const summary = pickRow(retData['data'], 'summary');
        const files = pickSet(retData['data'], 'files');

        // Committed. From here nothing may turn the erase into a failure.
        // 1. Their still-valid tokens are refused from now on (ErasedAccountsRegistry).
        this.erasedAccounts.add(targetUserID);
        // Their sessions were revoked in the proc; refuse them here at once.
        this.sessionDenylist.invalidate();
        // 2. Their files. Best effort: deleteByUrl / deleteByKey never throw.
        for (const f of files) {
            const ref = cellText(f['Ref']);
            if (f['Kind'] === 'key') await this.s3Service.deleteByKey(ref, requestID);
            else await this.s3Service.deleteByUrl(ref, requestID);
        }
        // 3. The last message to this address, to the one captured before the scrub.
        //    The erasure is the obligation, the courtesy is not: a failure is logged.
        try {
            if (mailTo.length > 0) {
                const htmlMail = giveMeMailTemplateDeletionCompleted(lang);
                await this.mailService.sendThatMail(
                    requestID, mailTo, MAIL_SUBJECTS.deletionDone[lang], htmlMailToTextMail(htmlMail), htmlMail,
                    undefined, 'account_erased',
                );
            }
        } catch (mailError) {
            this.logger.warn({ requestID, message: `|erase completed but the confirmation mail failed: ${String(mailError)}` });
        }
        this.logger.log({ requestID, message: `|account ${String(targetUserID)} erased by ${String(actorUserID)}; ${String(files.length)} file(s) removed` });
        res.json(summary);
    }

    // ==== the console's user screen (2026-10-13, from busLine) ========================
    // Declared AFTER every other GET /admin/<word> route, so 'list' and
    // 'deletion-requests' are never read as a UserID.

    /** Everything about one account, from one call. Audited: it reads a person's data. */
    @Get('/admin/:UserID')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ core, settings, devices, sessions, pushtokens, deletion, consents, clubs, children, logins, counters } -- core/settings/counters are one row (or null), the rest arrays. Never a password, salt, full session id or push token.' })
    @ApiNotAcceptableResponse({ description: 'Not staff (115203), no such user (115204).' })
    async adminUserDetail(
        @RequestID() requestID: string,
        @Param('UserID', ParseIntPipe) targetUserID: number,
        @Res() res: Response,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router GET user/admin/:UserID => validationOK' });
        const actorUserID = Number(res.locals.decoded.userID);
        const retData = await this.audit.runAudited(requestID,
            { actorUserID, action: 'user.view', targetType: 'user', targetID: targetUserID },
            () => this.userService.AdminUserDetail(requestID, actorUserID, targetUserID),
            () => ({ summary: `Opened account #${String(targetUserID)}` }));
        const data = retData['data'];
        const one = (name: string) => pickRow(data, name) ?? null;
        const many = (name: string) => pickSet(data, name);
        res.json({
            core: one('core'),
            settings: one('settings'),
            devices: many('devices'),
            sessions: many('sessions'),
            pushtokens: many('pushtokens'),
            deletion: many('deletion'),
            consents: many('consents'),
            clubs: many('clubs'),
            children: many('children'),
            logins: many('logins'),
            counters: one('counters'),
        });
    }

    /** "Sign this person out everywhere." Revokes every live session; the next request of each is refused. */
    @Post('/admin/:UserID/sessions/revoke-all')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ SessionsRevoked } -- 0 is not an error.' })
    @ApiNotAcceptableResponse({ description: 'Not staff (115203), no such user (115204).' })
    async adminUserSessionsRevokeAll(
        @RequestID() requestID: string,
        @Param('UserID', ParseIntPipe) targetUserID: number,
        @Res() res: Response,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router POST user/admin/:UserID/sessions/revoke-all => validationOK' });
        const actorUserID = Number(res.locals.decoded.userID);
        const retData = await this.audit.runAudited(requestID,
            { actorUserID, action: 'user.sessions_revoke', targetType: 'user', targetID: targetUserID },
            () => this.userService.AdminUserSessionsRevokeAll(requestID, actorUserID, targetUserID),
            (r) => {
                const n = Number((this.firstRow(r) as { SessionsRevoked?: number } | undefined)?.SessionsRevoked ?? 0);
                return { summary: `Signed account #${String(targetUserID)} out of ${String(n)} session(s)`, details: { sessionsRevoked: n } };
            });
        // Refuse their tokens at once rather than within 10 s.
        this.sessionDenylist.invalidate();
        res.json({ SessionsRevoked: Number((this.firstRow(retData) as { SessionsRevoked?: number } | undefined)?.SessionsRevoked ?? 0) });
    }

    /** Clears the failed sign-in counter that locks an account out above 10 (100203). */
    @Post('/admin/:UserID/clear-retry')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ RetryNrBefore }.' })
    @ApiNotAcceptableResponse({ description: 'Not staff (115203), no such or an erased user (115204).' })
    async adminUserClearRetry(
        @RequestID() requestID: string,
        @Param('UserID', ParseIntPipe) targetUserID: number,
        @Res() res: Response,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router POST user/admin/:UserID/clear-retry => validationOK' });
        const actorUserID = Number(res.locals.decoded.userID);
        const retData = await this.audit.runAudited(requestID,
            { actorUserID, action: 'user.clear_retry', targetType: 'user', targetID: targetUserID },
            () => this.userService.AdminUserClearRetry(requestID, actorUserID, targetUserID),
            (r) => {
                const before = Number((this.firstRow(r) as { RetryNrBefore?: number } | undefined)?.RetryNrBefore ?? 0);
                return { summary: `Cleared ${String(before)} failed sign-in(s) on account #${String(targetUserID)}`, details: { retryNrBefore: before } };
            });
        res.json(this.firstRow(retData) ?? null);
    }

    /**
     * Sends the account the same reset e-mail "Forgot password" sends -- for somebody who
     * cannot get the form to work. The link goes to THEIR address; staff never see or set
     * a password. Same rules as the form: active accounts only, once a minute.
     */
    @Post('/admin/:UserID/password-reset')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ Sent: 0 | 1 } -- 0 = not an active account, or one was sent in the last minute.' })
    @ApiNotAcceptableResponse({ description: 'No such or an erased user (115204).' })
    async adminUserPasswordReset(
        @RequestID() requestID: string,
        @Param('UserID', ParseIntPipe) targetUserID: number,
        @Res() res: Response,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router POST user/admin/:UserID/password-reset => validationOK' });
        const actorUserID = Number(res.locals.decoded.userID);
        const sent = await this.audit.runAudited(requestID,
            { actorUserID, action: 'user.password_reset', targetType: 'user', targetID: targetUserID },
            async () => {
                const targetRet = await this.userService.AdminEraseTargetGet(requestID, targetUserID);
                const target = ((targetRet['data'][0] as any[])?.[0] ?? null) as EraseTarget | null;
                const email = String(target?.Email ?? '').trim();
                if (!target || target.DeletedAt || email === '') throw new HttpException('115204', HttpStatus.NOT_ACCEPTABLE);
                const token = uuid().toString();
                const ret = await this.userService.UserPassTokenSave(requestID, email, token, 'forgotpassword');
                if (Number((this.firstRow(ret) as { Send?: number } | undefined)?.Send ?? 0) !== 1) return 0;
                const fixLinks: IEnvConfigFixLinks = this.configService.get('fixLinks')!;
                const lang = await this.userService.UserMailLangGet(requestID, targetUserID, null);
                const htmlMail = giveMeMailTemplateForgotPassword(fixLinks.newPasswordLink + token, lang);
                await this.mailService.sendThatMail(requestID, email, MAIL_SUBJECTS.passwordReset[lang], htmlMailToTextMail(htmlMail), htmlMail, undefined, 'password_reset');
                return 1;
            },
            (n) => ({ summary: n === 1 ? `Sent a password reset e-mail to account #${String(targetUserID)}` : `Password reset for account #${String(targetUserID)} not sent (inactive, or sent in the last minute)`, details: { sent: n } }));
        res.json({ Sent: sent });
    }

    @Get(':UserID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'Return basic data for one User: the caller\'s own account only, or any for our admin (403 115674 otherwise; task 19).', type: UserGetReturn })
    @ApiUnauthorizedResponse({ description: 'Forbidden.' })
    @ApiNotAcceptableResponse({ description: 'Provided data not acceptable.' })
    async userGet(@RequestID() requestID: string, @Param() inputData: GetUserFromUserIDDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET user => validationOK ' });

        // Task 19: only the caller's own account, or our admin -- the proc decides (115674, a 403, for anybody else's id).
        const callerID = Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);
        const retData = await this.userService.UserGetForCaller(requestID, callerID, inputData.UserID);
        const userRet = plainToInstance(UserGetReturn, retData['data'][0][0]);

        this.logger.log({ requestID, message: '|data returned' });
        res.json(userRet);
    }

    @Post('/forgotpassword')
    @Public()
    @ApiOkResponse({ description: 'Always true. A reset link is mailed only to an active account, at most once a minute.', type: Boolean })
    @ApiNotAcceptableResponse({ description: 'Provided data not acceptable.' })
    async forgotPassword(@RequestID() requestID: string, @Body() inputData: OnlyEmailDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST user/forgotPassword => validationOK' });

        // Always `true`: whether the address has an account is not this form's to tell
        // (2026-10-12). The proc says whether to mail -- not for an unknown or inactive
        // address, nor twice within a minute.
        const newTokenIsUuid = uuid().toString();
        const ret = await this.userService.UserPassTokenSave(requestID, inputData.Email, newTokenIsUuid, 'forgotpassword');
        if (Number((this.firstRow(ret) as { Send?: number } | undefined)?.Send ?? 0) === 1) {
            const fixLinks: IEnvConfigFixLinks = this.configService.get('fixLinks')!;
            const newLink = fixLinks.newPasswordLink + newTokenIsUuid;
            const lang = await this.userService.UserMailLangGet(requestID, null, inputData.Email);
            const htmlMail = giveMeMailTemplateForgotPassword(newLink, lang);
            const textMail = htmlMailToTextMail(htmlMail);
            const retFromMail = await this.mailService.sendThatMail(
                requestID, inputData.Email, MAIL_SUBJECTS.passwordReset[lang], textMail, htmlMail, undefined, 'password_reset',
            )
            this.logger.log({ requestID, message: '|reset mail sent = ' + retFromMail.toString() });
        } else {
            this.logger.log({ requestID, message: '|reset mail not sent (no such active account, or one sent in the last minute)' });
        }

        res.json(true);
    }

    @Post('/newpassword')
    @Public()
    @ApiOkResponse({ description: 'Password successfully updated', type: Boolean })
    @ApiNotAcceptableResponse({ description: 'Provided data not acceptable.' })
    async newPassword(@RequestID() requestID: string, @Body() inputData: NewpasswordDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST user/newpassword => validationOK' });

        let returnData: boolean;
        const userTokenData = await this.userService.UserPassTokenGet(requestID, inputData.Uuid, 'forgotpassword');
        const userTokenObj = plainToInstance(UserTokenEntity, userTokenData['data'][0][0]);

        // An unknown or used link (100801) or an inactive account (100802) never gets
        // here: the proc refuses it, so the row is there. The link's age is checked
        // FIRST — an expired link must not tell anyone whether a guess is the old password.
        const tokenValidity = new Date(new Date(userTokenObj.DateLC!).getTime() + 2 * 60 * 60 * 1000);
        if (tokenValidity < new Date()) {
            this.logger.log({ requestID, message: '|4025 time validity of token is expired' });
            throw new HttpException('4025', HttpStatus.NOT_ACCEPTABLE);
        } else if (userTokenObj.Password === kriptiraj(inputData.Password + (userTokenObj.Salt ?? ''))) {
            this.logger.log({ requestID, message: '|4024 new password is old password' });
            throw new HttpException('4024', HttpStatus.NOT_ACCEPTABLE);
        } else {
            const newSalt = salt(20);
            const newPassword = kriptiraj(inputData.Password + newSalt);
            // Signs the account out EVERYWHERE (DB 21): a reset is what you do when
            // somebody else may have the password.
            const ret = await this.userService.UserPassTokenUpdate(requestID, String(userTokenObj.UserID), newPassword, newSalt, 'forgotpassword');
            const revoked = Number((this.firstRow(ret) as { SessionsRevoked?: number } | undefined)?.SessionsRevoked ?? 0);
            if (revoked > 0) this.sessionDenylist.invalidate();
            this.logger.log({ requestID, message: `|password successfully updated, ${String(revoked)} session(s) signed out` });
            returnData = true;
        }

        res.json(returnData);
    }

    @Put('/settings')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'User settings updated.', type: Boolean })
    @ApiUnauthorizedResponse({ description: 'Forbidden.' })
    @ApiNotAcceptableResponse({ description: 'Provided data not acceptable.' })
    async updateUserSettings(@RequestID() requestID: string, @Body() inputData: UpdateUserSettingsDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT user/settings => validationOK' });

        await this.userService.UserUpdateSettings(requestID, String(res.locals.decoded.userID), inputData.Name, inputData.Surname, inputData.ThemeID, inputData.LangID);

        this.logger.log({ requestID, message: '|user settings successfully updated' });
        res.json(true);
    }

    /**
     * The password step-up for EVERY signed-in user: a president needs it to change the club's IBAN (PLAN §2.5), as our
     * admin does for the console's irreversible actions. The same proof as
     * POST /admin/reauth: five minutes, this user, this session; send it as X-Reauth-Proof to any @RequireReauth()
     * endpoint. Not audited (it changes nothing; a refused ACTION is audited by ReauthGuard). No body in the log.
     */
    @Post('/reauth')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ReauthProof, ExpiresInSeconds (300), ExpiresAt }.' })
    @ApiNotAcceptableResponse({ description: 'Wrong password (115658), ten wrong in 15 minutes (115659), no active account (106701), Password missing or over 100 characters (115660).' })
    async reauthIssue(@RequestID() requestID: string, @Body() body: ReauthDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST user/reauth => validationOK' });
        const issued = await this.reauth.issue(requestID, Number(res.locals.decoded.userID), res.locals.decoded?.jti, body.Password);
        res.json({ ReauthProof: issued.proof, ExpiresInSeconds: issued.expiresInSeconds, ExpiresAt: issued.expiresAt });
    }

    @Put('/password')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'Password changed after the CURRENT password was checked; every other session is signed out. Returns true.', type: Boolean })
    @ApiUnauthorizedResponse({ description: 'Forbidden.' })
    @ApiNotAcceptableResponse({ description: 'Provided data not acceptable.' })
    async updateUserPassword(@RequestID() requestID: string, @Body() inputData: UpdateUserPasswordDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT user/password => validationOK' });

        const userID = Number(res.locals.decoded.userID);
        // First, before anything is written: is this the account holder? (2026-10-12,
        // as busLine.) It used to take a new password on the strength of the token
        // alone -- anybody with the unlocked phone could change it and keep the account.
        // Throws 115660 / 115659 / 106701 / 115658; nothing about either password is logged.
        await this.ownPassword.verify(requestID, userID, inputData.CurrentPassword);

        const newSalt = salt(20);
        const newPassword = kriptiraj(inputData.Password + newSalt);
        const jti: unknown = res.locals.decoded?.jti;
        // Every OTHER session is signed out in the same transaction; this one stays.
        const ret = await this.userService.UserUpdatePassword(
            requestID, String(userID), newPassword, newSalt, typeof jti === 'string' && jti.length > 0 ? jti : null,
        );
        const revoked = Number((this.firstRow(ret) as { SessionsRevoked?: number } | undefined)?.SessionsRevoked ?? 0);
        if (revoked > 0) this.sessionDenylist.invalidate();

        this.logger.log({ requestID, message: `|user password successfully updated, ${String(revoked)} other session(s) signed out` });
        res.json(true);
    }

    // ==== sessions (DB 21) ============================================================

    /**
     * Sign out (the app's Sign out, heard by the server): ends the session whose token
     * made this call. Never refuses a signed-in caller -- a token with no jti names no
     * session and answers 0. The client forgets its token whatever this answers.
     */
    @Post('/sessions/current/revoke')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ SessionsRevoked: 0 | 1 }' })
    async sessionCurrentRevoke(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST user/sessions/current/revoke => validationOK' });
        const jti: unknown = res.locals.decoded?.jti;
        let revoked = 0;
        if (typeof jti === 'string' && jti.length > 0) {
            const ret = await this.userService.UserSessionEnd(requestID, Number(res.locals.decoded.userID), jti);
            revoked = Number((this.firstRow(ret) as { SessionsRevoked?: number } | undefined)?.SessionsRevoked ?? 0);
            if (revoked > 0) this.sessionDenylist.invalidate();
        }
        res.json({ SessionsRevoked: revoked });
    }

    /** Sign out every OTHER device; this one stays. */
    @Post('/sessions/others/revoke')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ SessionsRevoked: n }' })
    async sessionOthersRevoke(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST user/sessions/others/revoke => validationOK' });
        const jti: unknown = res.locals.decoded?.jti;
        const ret = await this.userService.UserSessionRevokeOthers(
            requestID, Number(res.locals.decoded.userID), typeof jti === 'string' && jti.length > 0 ? jti : null,
        );
        const revoked = Number((this.firstRow(ret) as { SessionsRevoked?: number } | undefined)?.SessionsRevoked ?? 0);
        if (revoked > 0) this.sessionDenylist.invalidate();
        res.json({ SessionsRevoked: revoked });
    }

    /** Sign out ONE of your devices -- the phone you gave away. Yours only (115657 otherwise). */
    @Delete('/sessions/:SessionID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ SessionsRevoked: 1 }' })
    @ApiNotAcceptableResponse({ description: 'Not one of your live sessions (115657).' })
    async sessionRevoke(@RequestID() requestID: string, @Param('SessionID', ParseIntPipe) sessionID: number, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE user/sessions/:SessionID => validationOK' });
        await this.userService.UserSessionRevoke(requestID, Number(res.locals.decoded.userID), sessionID);
        this.sessionDenylist.invalidate();
        res.json({ SessionsRevoked: 1 });
    }

    @Post('/signup')
    @Public()
    @ApiOkResponse({ description: 'Successfully registered.', type: Boolean })
    @ApiNotAcceptableResponse({ description: 'Provided data not acceptable.' })
    async signup(@RequestID() requestID: string, @Body() inputData: SignupDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST user/signup => validationOK' });

        const newSalt = salt(20);
        const newPassword = kriptiraj(inputData.Password + newSalt);
        // Both boxes were ticked (the DTO refuses otherwise, 115663); what is RECORDED is
        // the version published now, not anything the client says it showed.
        const consent = {
            privacy: LEGAL_VERSIONS.privacy, terms: LEGAL_VERSIONS.terms,
            appName: inputData.AppName ?? '', locale: inputData.Locale ?? '',
        };

        // Name, e-mail, phone (already E.164, SignupDto) and password; the account is
        // active once the mailed link is opened.
        const newVerifyMailUuid = uuid().toString();
        await this.userService.UserSignUp(requestID, inputData.Email, newPassword, newSalt, newVerifyMailUuid, 'verifyemail', inputData.Name, inputData.Surname, inputData.Phone, consent);
        this.logger.log({ requestID, message: '|user successfully created' });

        const fixLinks: IEnvConfigFixLinks = this.configService.get('fixLinks')!;
        const newLink = fixLinks.verifyEMailLink + newVerifyMailUuid;

        // The account gets the form's language (hr by default; en, de, it); its first mail
        // is Croatian or English (mailChrome.ts).
        const lang = mailLangOf(langIDOfLocale(inputData.Locale));
        const htmlMail = giveMeMailTemplateVerifyMail(newLink, lang);
        const textMail = htmlMailToTextMail(htmlMail);

        const retFromMail = await this.mailService.sendThatMail(
            requestID, inputData.Email, MAIL_SUBJECTS.verify[lang], textMail, htmlMail, undefined, 'verify_email',
        );

        this.logger.log({ requestID, message: '|mail sended to client = ' + retFromMail.toString() });
        res.json(true);
    }

    @Post('verifyemail')
    @Public()
    @ApiOkResponse({ description: 'Successfully verified e-mail.', type: Boolean })
    @ApiNotAcceptableResponse({ description: 'Provided data not acceptable.' })
    async verifyemail(@RequestID() requestID: string, @Body() inputData: OnlyUuidDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST user/verifyemail => validationOK' });

        await this.userService.UserVerifyEmailToken(requestID, inputData.Uuid, 'verifyemail');

        this.logger.log({ requestID, message: '|user activated' });
        res.json(true);
    }

    @Get('verifyemail/:uuid')
    @Public()
    @ApiOkResponse({ description: 'Successfully verified e-mail via browser link.' })
    async verifyemailGet(@RequestID() requestID: string, @Param('uuid') uuid: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET user/verifyemail => validationOK' });
        await this.userService.UserVerifyEmailToken(requestID, uuid, 'verifyemail');
        this.logger.log({ requestID, message: '|user activated via GET' });
        res.send('<html lang="hr"><head><meta charset="utf-8"></head><body style="font-family:Arial;text-align:center;padding:60px"><h2>✅ E-mail je potvrđen!</h2><p>Sada se možete prijaviti u Na Terenu.</p></body></html>');
    }

    @Post('/sendverification')
    @Public()
    @ApiOkResponse({ description: 'Sended verification e-mail.', type: Boolean })
    @ApiNotAcceptableResponse({ description: 'Provided data not acceptable.' })
    async sendverification(@RequestID() requestID: string, @Body() inputData: OnlyEmailDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST user/sendverification => validationOK' });

        const newVerifyMailUuid = uuid().toString();

        await this.userService.UserSendVerification(requestID, inputData.Email, newVerifyMailUuid, 'verifyemail');
        this.logger.log({ requestID, message: '|user saved ne verification' });

        const fixLinks: IEnvConfigFixLinks = this.configService.get('fixLinks')!;
        const newLink = fixLinks.verifyEMailLink + newVerifyMailUuid;

        const lang = await this.userService.UserMailLangGet(requestID, null, inputData.Email);
        const htmlMail = giveMeMailTemplateVerifyMail(newLink, lang);
        const textMail = htmlMailToTextMail(htmlMail);

        const retFromMail = await this.mailService.sendThatMail(
            requestID, inputData.Email, MAIL_SUBJECTS.verify[lang], textMail, htmlMail, undefined, 'verify_email',
        )

        this.logger.log({ requestID, message: '|mail sended to client = ' + retFromMail.toString() });
        res.json(true);
    }

}


