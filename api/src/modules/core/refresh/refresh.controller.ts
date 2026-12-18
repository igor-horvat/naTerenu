/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-non-null-assertion */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import { Response, Request } from 'express';
import { Logger, Res, Req, Controller, Get, HttpException, HttpStatus } from '@nestjs/common';
import { ApiOkResponse, ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { CustomJwtService } from '../../../common/auth/customJWT.service';
import { CookieService } from '../../../common/auth/cookie.service';
import { LONG_SESSION_APP } from '../../../common/auth/sessionLifetime';

import { Public, RequestID } from '../../../common/decorators';
import { UserService } from '../user/user.service';
import { toMysqlDateTime } from '../../../common/misc/mysqlDate';

@ApiTags('refresh')
@Controller('refresh')
export class RefreshController {

    constructor(
        private cookieService: CookieService,
        private jwtService: CustomJwtService,
        private userService: UserService,
    ) { }
    private readonly logger = new Logger(RefreshController.name);

    @Get('/clear')
    @Public()
    @ApiOkResponse({ description: 'Successfully deleted cookie', type: Boolean })
    clear(@RequestID() requestID: string, @Req() req: Request, @Res() res: Response): void {
        this.logger.log({ requestID, message: '|router GET refresh/clear' });

        let returnData = false;

        const sigCook = req.signedCookies;
        if (typeof sigCook === 'object') {
            const cookieData: Record<string, any> = sigCook;
            const tokenName = this.cookieService.getCookieName();
            if (typeof cookieData[tokenName] === 'string' && cookieData[tokenName].length > 0) {
                returnData = true;
                this.logger.log({ requestID, message: '|clean clookie!=' + tokenName });
            } else if (typeof cookieData[tokenName] === 'boolean' && cookieData[tokenName] === false) {
                res.clearCookie(tokenName);
                returnData = true;
                this.logger.log({ requestID, message: '|dogodio se restart servera pa cookie nije vise ispravno potpisani!' });
                this.logger.log({ requestID, message: '|clean clookie!=' + tokenName });
            } else {
                this.logger.log({ requestID, message: '|nemamo cookie za brisanje!' });
                // The NAMES of the signed cookies there are, never a value (task 32: a cookie's value is a session).
                this.logger.log({ requestID, message: `|signed cookies: ${Object.keys(cookieData).join(',') || 'none'}` });
            }
            if (returnData === true) {
                const tokenOptions = this.cookieService.getCookieOptions(true);
                res.clearCookie(tokenName, tokenOptions);
                this.logger.log({ requestID, message: '|clear succesfull' });
            }
        } else {
            this.logger.log({ requestID, message: '|nemamo signedCookie za brisanje!' });
        }

        res.json(returnData);
    }

    @Get('/token')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'Successfully updated token', type: String})
    async token(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET refresh/token' });

        // `decoded` still carries the presented token's time claims. jsonwebtoken refuses
        // to sign a payload that already has `exp` while `expiresIn` is set (it throws),
        // so drop them and let the new token get a fresh window off the same claims.
        const claims: Record<string, unknown> = { ...res.locals.decoded };
        delete claims.iat;
        delete claims.exp;
        delete claims.nbf;

        // NO jti, NO RENEWAL (DB 21, as busLine). A token minted before per-device
        // sessions names no session, so nothing could revoke it, and renewing it would
        // keep it alive for ever. AuthGuard still accepts it until it expires; refused
        // here, so the next sign-in mints one with a jti. A revoked session never gets
        // here: AuthGuard answers 4002 first.
        if (typeof claims.jti !== 'string' || claims.jti.length === 0) {
            this.logger.log({ requestID, message: '|refresh REFUSED => token has no jti (minted before DB 21)' });
            throw new HttpException('4002', HttpStatus.UNAUTHORIZED);
        }

        // The AUTHORISATION claims are re-read, not copied (2026-10-06). They used to
        // be frozen at sign-in and carried across every renewal, and the app renews
        // while it is in use -- so somebody whose Role was taken away kept it for as
        // long as they never signed out, and a password change (a reset because the
        // phone was stolen, say) left every other session running indefinitely.
        //
        // Refused with 4002, the guard's answer for a finished credential, when:
        //   - the account is gone or not active (sign-in refuses it with 100202);
        //   - PassUuid changed: UserUpdatePassword / UserPassTokenUpdate rotate it,
        //     so a token minted before the change stops renewing. The same procs
        //     revoke the other sessions, so AuthGuard already refuses them at once;
        //     this is the second lock, for a token whose session is not live (no row,
        //     revoked, expired). The ONE live session that still carries the old
        //     PassUuid is the one that changed the password ("this one stays",
        //     UserUpdatePassword's _KeepJti): it renews, with the new PassUuid (task 38,
        //     eventDrawMe's 23; until then it stopped renewing too, which a 30-day
        //     phone token would have turned into "signed out at the next open").
        // A database that cannot answer keeps the presented claims and logs it --
        // an outage must not sign everybody out at once.
        let fresh: Record<string, unknown> | null = null;
        let reread = false;
        try {
            const retData = await this.userService.UserTokenClaimsGet(requestID, Number(claims.userID), claims.jti);
            const rows = (retData['data']?.[0] ?? []) as Record<string, unknown>[];
            fresh = rows[0] ?? null;
            reread = true;
        } catch (err) {
            this.logger.warn({ requestID, message: '|claims NOT re-read, refresh keeps the presented ones', err });
        }
        if (reread) {
            if (fresh === null || Number(fresh['Activity']) !== 1) {
                this.logger.log({ requestID, message: '|refresh REFUSED => account missing or not active' });
                throw new HttpException('4002', HttpStatus.UNAUTHORIZED);
            }
            const currentPassUuid = typeof fresh['PassUuid'] === 'string' ? fresh['PassUuid'] : '';
            const tokenPassUuid = typeof claims.passUuid === 'string' ? claims.passUuid : '';
            const sessionLive = Number(fresh['SessionLive']) === 1;
            if (currentPassUuid === '' || (currentPassUuid !== tokenPassUuid && !sessionLive)) {
                this.logger.log({ requestID, message: '|refresh REFUSED => password changed since this token was issued' });
                throw new HttpException('4002', HttpStatus.UNAUTHORIZED);
            }
            claims.passUuid = currentPassUuid;
            claims.role = fresh['Role'] ?? 255;
            claims.perm = fresh['Perm'];
        }

        this.jwtService.setType('token');
        const accessToken = await this.jwtService.signAsync(claims);

        // The same session, a later expiry. Best effort: the token is valid either way.
        let moved = false;
        try {
            const exp = this.jwtService.decode<{ exp?: number } | null>(accessToken)?.exp;
            if (typeof exp === 'number') {
                await this.userService.UserSessionRefresh(requestID, String(claims.jti), toMysqlDateTime(new Date(exp * 1000)));
                moved = true;
            }
        } catch (err) {
            this.logger.warn({ requestID, message: '|session expiry NOT moved, refresh continues', err });
        }
        // The phone's 30 days only when its row says 30 days too (task 38): the denylist
        // holds a revoked session until the row's ExpiresAt, so a token living past it
        // would come back to life after a later sign-out. Unmoved, the phone gets its own
        // token back -- still valid, it renews again at the next open.
        if (!moved && claims.app === LONG_SESSION_APP && typeof res.locals.token === 'string') {
            this.logger.warn({ requestID, message: '|session expiry NOT moved, the presented token is handed back' });
            res.json(res.locals.token);
            return;
        }

        this.logger.log({ requestID, message: '|JWT cookie placed' });

        res.json(accessToken);
    }
}
