/* eslint-disable @typescript-eslint/no-non-null-assertion */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
import { Response } from 'express';
import { Logger, Body, Res, Controller, Post, HttpException, HttpStatus } from '@nestjs/common';
import { ApiOkResponse, ApiTags, ApiNotAcceptableResponse } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { plainToInstance, instanceToPlain } from 'class-transformer';
import { v4 as uuid } from 'uuid';

import { Public, RequestID } from '../../../common/decorators';
import { CustomJwtService } from '../../../common/auth/customJWT.service';
import { CookieService } from '../../../common/auth/cookie.service';
import { LONG_SESSION_APP } from '../../../common/auth/sessionLifetime';
import { ErrorCodeService } from '../../../common/errors/errorCode.service';

import { UserService } from '../user/user.service';

import { LoginDto } from './dto';
import { LoginReturn } from './entity';
import { UserEntity } from '../user/entity';

import { kriptiraj } from '../../../common/misc/stuff';
import { resolveVersionGate, toAppConfigMap } from '../../../common/misc/appVersion';
import { IEnvConfigCookie } from '../../../configs/configEnv.interface';
import { toMysqlDateTime } from '../../../common/misc/mysqlDate';

@ApiTags('login')
@Controller('login')
export class LoginController {
    constructor(
        private userService: UserService,
        private cookieService: CookieService,
        private jwtService: CustomJwtService,
        private errorCodeService: ErrorCodeService,
        private configService: ConfigService
    ) { }
    private readonly logger = new Logger(LoginController.name);

    @Post()
    @Public()
    @ApiOkResponse({ description: 'Successful login and return basic data.', type: LoginReturn })
    @ApiNotAcceptableResponse({ description: 'Provided data not acceptable.' })
    async login(@RequestID() requestID: string, @Body() inputData: LoginDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST login => validationOK ' });

        // Each app has its own minimum: the console, the finder and the phone app do
        // not share a version line, so the gate reads min_required_version_<AppName>
        // and only falls back to the global row when the client sends no AppName.
        this.logger.log({ requestID, message: `|Version app check app=${inputData.AppName ?? '-'} v=${inputData.AppVersion}` });
        const configData = await this.userService.appConfigGet(requestID);
        const appConfig = toAppConfigMap(configData['data'][0] as { ConfigKey: string; ConfigValue: string }[]);
        const gate = resolveVersionGate(appConfig, inputData.AppVersion, inputData.AppName);
        if (!gate.ok) {
            this.logger.log({ requestID, message: `|Version too low: ${inputData.AppVersion} < ${gate.minVersion}` });
            throw new HttpException('4035', HttpStatus.PRECONDITION_REQUIRED);
        }
        const versionExpireWarning = gate.expireWarning;

        // E-mail only: the phone is asked at sign-up but not verified, so it is never a
        // login (common/validation/phone.ts).
        const userEmailData = await this.userService.UserGetOnlyByEmail(requestID, inputData.Email);
        const userEmailObj = plainToInstance(UserEntity, userEmailData['data'][0][0]);

        const testPassword = kriptiraj(inputData.Password + (userEmailObj.Salt !== undefined ? userEmailObj.Salt : 'STO TU NAPRAVITI!?'));

        const userPassData = await this.userService.UserGetByEmail(requestID, inputData.Email, testPassword);
        const userPassObj = plainToInstance(UserEntity, userPassData['data'][0][0]);

        // SAVE new LOGIN! nema provjera samo insert or update
        // With the version and the (normalised) app that signed in (DB 23, 13.8).
        await this.userService.UserDeviceSave(requestID, String(userPassObj.UserID), inputData.DeviceId, inputData.DeviceInfo, inputData.AppVersion ?? null, gate.appName);

        this.jwtService.setType('token');
        // `jti` makes this sign-in revocable (DB 21): it names a UserSessions row, and
        // /refresh/token re-signs the same claims so a refreshed token stays the same
        // session. `deviceID` is carried for the same reason. `app` (the normalised
        // AppName, task 38) picks the token's lifetime -- 30 days for the phone app and its
        // web build (`naterenu`), 8 h for the console -- and every renewal copies it
        // (sessionLifetime.ts). Still no club and no club role in the token.
        const jti = uuid().toString();
        const payload: Record<string, unknown> = {
            userID: userPassObj.UserID, role: userPassObj.Role ?? 255, passUuid: userPassObj.PassUuid, perm: userPassObj.Perm, jti, deviceID: inputData.DeviceId,
            ...(gate.appName ? { app: gate.appName } : {}),
        };

        let accessToken = await this.jwtService.signAsync(payload);
        this.logger.log({ requestID, message: '|JWT accessToken generated' });

        // Record the session, with the expiry read back off the token just signed. Best
        // effort: a login must not fail because its row could not be written -- the
        // token is then only not revocable early, which is where things stood before.
        let recorded = false;
        try {
            const exp = this.jwtService.decode<{ exp?: number } | null>(accessToken)?.exp;
            if (typeof exp === 'number') {
                await this.userService.UserSessionStart(
                    requestID, Number(userPassObj.UserID), inputData.DeviceId, jti,
                    toMysqlDateTime(new Date(exp * 1000)), gate.appName, inputData.AppVersion ?? null,
                );
                recorded = true;
            }
        } catch (err) {
            this.logger.warn({ requestID, message: '|session NOT recorded, login continues', err });
        }
        // The long lifetime only for a token that CAN be revoked (task 38). Without its row no
        // sign-out, password change or "sign out other devices" reaches it, so it gets the
        // short lifetime instead -- and keeps it at every renewal, `app` being gone.
        if (!recorded && payload.app === LONG_SESSION_APP) {
            delete payload.app;
            this.jwtService.setType('token');
            accessToken = await this.jwtService.signAsync(payload);
            this.logger.warn({ requestID, message: '|session NOT recorded, the phone gets the short token' });
        }

        const cookieConf: IEnvConfigCookie = this.configService.get('cookie')!;
        let refreshToken = '';
        if (cookieConf.useSecretCookie === true) {
            this.jwtService.setType('refresh');
            refreshToken = await this.jwtService.signAsync(payload);
            this.logger.log({ requestID, message: '|JWT refreshToken generated' });
        }

        const loginRet = plainToInstance(LoginReturn, instanceToPlain(userPassObj));
        if (userPassData.exitCode === 1) {
            loginRet.Message = this.errorCodeService.giveMeMessage('3000');
        } else if (versionExpireWarning) {
            loginRet.Message = this.errorCodeService.giveMeMessage('3002');
        }
        loginRet.Token = accessToken;

        const tokenName = this.cookieService.getCookieName();
        const tokenOptions = this.cookieService.getCookieOptions();

        if (cookieConf.useSecretCookie === true) {
            res.cookie(tokenName, refreshToken, tokenOptions);
            this.logger.log({ requestID, message: '|JWT cookie placed' });
        }

        this.logger.log({ requestID, message: '|login succesfull' });

        res.json(loginRet);
    }
}
