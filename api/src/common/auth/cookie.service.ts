/* eslint-disable @typescript-eslint/no-non-null-assertion */
import { Inject, Injectable } from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { CookieOptions } from 'express';
import { IEnvConfigCookie, IEnvConfigToken } from '../../configs/configEnv.interface';

@Injectable()
export class CookieService {

    private configConf: string;
    private cookieConf: IEnvConfigCookie;
    private tokenConf: IEnvConfigToken;

    constructor(
        @Inject(ConfigService) private configService: ConfigService
    ) {
        this.configConf = this.configService.get('config')!;
        this.cookieConf = this.configService.get('cookie')!;
        this.tokenConf = this.configService.get('tokens')!;
    }

    public getCookieName(): string {
        if (this.configConf === 'dev') {
            return 'DVRE';
        } else if (this.configConf === 'prod') {
            // Must match auth.guard's extractRefreshTokenFromCookie ('PD' + 'RE').
            return 'PDRE';
        } else {
            return 'CERE';
        }
    }

    public getCookieOptions(refresh = false): CookieOptions {
        return {
            // maxAge: oneDayToSeconds,
            signed: true,
            expires: refresh ? this.get5SecondExpireDate() : this.getCookieExpireDate(),
            httpOnly: true,
            path: this.cookieConf.path,
            domain: this.cookieConf.domain,
            secure: true,
            // encode
            sameSite: 'strict',
        }
    }

    private get5SecondExpireDate(): Date {
        const expiresDate = new Date();
        expiresDate.setSeconds(expiresDate.getSeconds() + 5);
        return expiresDate;
    }

    private getCookieExpireDate(): Date {
        const expiresDate = new Date();
        expiresDate.setHours(expiresDate.getHours() + Number(this.tokenConf.refreshTokenExpiresIn.slice(0, -1)));
        return expiresDate;
    }
}
