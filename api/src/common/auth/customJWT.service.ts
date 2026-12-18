/* eslint-disable @typescript-eslint/no-non-null-assertion */
/* eslint-disable @typescript-eslint/no-unsafe-argument */
import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { SignOptions } from 'jsonwebtoken';

import { ConfigService } from '@nestjs/config';

import { IEnvConfigToken } from '../../configs/configEnv.interface';
import { accessTokenExpiresIn } from './sessionLifetime';

@Injectable()
export class CustomJwtService extends JwtService {

    private tokenConf: IEnvConfigToken;
    private type = 'token';

    constructor(
        @Inject(ConfigService) private configService: ConfigService,
    ) {
        super();
        this.tokenConf = this.configService.get('tokens')!;
    }

    public setType(type: string): void {
        this.type = type;
    }

    public async signAsync(payload: any): Promise<string> {
        if (this.type === 'token') {
            return super.signAsync(payload,
                {
                    secret: this.tokenConf.secret,
                    // 30 days for the phone app (and its web build), 8 h for the console: the
                    // token's `app` claim decides, at sign-in and at every renewal (sessionLifetime.ts).
                    expiresIn: accessTokenExpiresIn(this.tokenConf, payload) as SignOptions['expiresIn'],
                    algorithm: 'HS384'
                }
            );
        } else {
            return super.signAsync(payload,
                {
                    secret: this.tokenConf.secretRefresh,
                    expiresIn: this.tokenConf.refreshTokenExpiresIn as SignOptions['expiresIn'],
                    algorithm: 'HS384'
                }
            )
        }
    }
    // `algorithms` pins verification to the one algorithm this service signs
    // with. Without it jsonwebtoken accepts any HMAC variant for a string secret;
    // pinning costs nothing and closes the whole class of algorithm-confusion
    // tricks for good, whatever a future library version defaults to.
    public async verifyAsync(token: string): Promise<any> {
        if (this.type === 'token') {
            return super.verifyAsync(token,
                {
                    secret: this.tokenConf.secret,
                    algorithms: ['HS384'],
                }
            )
        } else {
            return super.verifyAsync(token,
                {
                    secret: this.tokenConf.secretRefresh,
                    algorithms: ['HS384'],
                }
            )
        }
    }
}
