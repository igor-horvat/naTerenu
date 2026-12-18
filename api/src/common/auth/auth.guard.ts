/* eslint-disable @typescript-eslint/no-non-null-assertion */
/* eslint-disable @typescript-eslint/no-unsafe-argument */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import { Response } from 'express';
import { Logger, CanActivate, ExecutionContext, Injectable, HttpException, HttpStatus, Inject } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';

import { CustomJwtService } from './customJWT.service';
import { IS_PUBLIC_KEY } from '../decorators';
import { ConfigService } from '@nestjs/config';
import { IEnvConfigCookie } from '../../configs/configEnv.interface';
import { ErasedAccountsRegistry } from './erasedAccounts.registry';
import { SessionDenylistService } from './sessionDenylist.service';


@Injectable()
export class AuthGuard implements CanActivate {

    private configConf: string;
    private cookieConf: IEnvConfigCookie;

    constructor(
        @Inject(ConfigService) private configService: ConfigService,
        private jwtService: CustomJwtService,
        private reflector: Reflector,
        private erasedAccounts: ErasedAccountsRegistry,
        private sessionDenylist: SessionDenylistService,
    ) {
        this.configConf = this.configService.get('config')!;
        this.cookieConf = this.configService.get('cookie')!;
    }
    private readonly logger = new Logger('AuthGuard');

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);
        if (isPublic) {
            return true;
        }
        return this.authenticate(context);
    }

    /**
     * The sign-in token's check itself (the bearer token, the refresh cookie when the profile uses it, an erased
     * account, a revoked session): what every route that is not @Public gets.
     * Public so another guard may run the same check for a @Public route a signed-in person calls with their token.
     */
    async authenticate(context: ExecutionContext): Promise<boolean> {
        const req = context.switchToHttp().getRequest();
        const token = this.extractTokenFromHeader(req);
        let secCookie = 'EMTPY is golden';
        if (this.cookieConf.useSecretCookie === true) {
            secCookie = this.extractRefreshTokenFromCookie(req);
        }
        if (!token || !secCookie) {
            throw new HttpException('4001', HttpStatus.UNAUTHORIZED);
        }
        try {
            // PassUuid is checked at RENEWAL, not here (refresh.controller.ts), without
            // a database read on every request: a password change revokes the other
            // sessions (the denylist below refuses them at once) and stops every older
            // token from renewing.
            const res: Response = context.switchToHttp().getResponse();
            this.jwtService.setType('token');
            const tokenD: unknown = await this.jwtService.verifyAsync(token);
            // An erased account's token still verifies until it expires; refuse it
            // (ErasedAccountsRegistry). Thrown as the same 4002 an expired token gets.
            if (this.erasedAccounts.isErased((tokenD as { userID?: unknown } | null)?.userID)) {
                throw new Error('erased account');
            }
            const decodedData = { decoded: tokenD, token };
            res.locals = Object.assign(res.locals, decodedData);

            if (this.cookieConf.useSecretCookie === true) {
                this.jwtService.setType('refresh');
                void await this.jwtService.verifyAsync(secCookie);
            }
            const requestID = String(res.locals.requestID);
            this.logger.log({ requestID, message: '|Authentication OK ' });
        } catch {
            throw new HttpException('4002', HttpStatus.UNAUTHORIZED);
        }

        // Has this session been signed out (DB 21)? Normally free: the denylist is held
        // in memory for 10 s and is almost always empty. It fails OPEN (see the
        // service). Outside the try above so its answer is not re-labelled by accident.
        // 4002 on purpose -- the same as an expired token: to the client both mean
        // "this credential is finished", and a distinct code would tell whoever holds a
        // stolen token that it was noticed. A token with no jti (minted before DB 21)
        // is accepted until it expires.
        const res: Response = context.switchToHttp().getResponse();
        const decoded = res.locals.decoded as Record<string, unknown> | undefined;
        const requestID = String(res.locals.requestID);
        if (await this.sessionDenylist.isRevoked(requestID, decoded?.jti)) {
            this.logger.log({ requestID, message: '|Authentication REFUSED => session revoked' });
            throw new HttpException('4002', HttpStatus.UNAUTHORIZED);
        }

        return true;
    }
    private extractTokenFromHeader(req: Request): string | undefined {
        const [type, token] = req.headers.authorization?.split(' ') ?? [];
        return type === 'Bearer' ? token : undefined;
    }
    private extractRefreshTokenFromCookie(req: Request): string {
        let returnData = '';
        const sigCook = req.signedCookies;
        if (typeof sigCook === 'object' && sigCook !== null) {
            const cookieData: Record<string, any> = sigCook;
            let tokenName = this.configConf === 'dev' ? 'DV' : this.configConf === 'prod' ? 'PD' : 'CE';
            tokenName += 'RE';
            if (typeof cookieData[tokenName] === 'string' && cookieData[tokenName].length > 0) {
                returnData = cookieData[tokenName];
            }
        }
        return returnData;
    }
}
