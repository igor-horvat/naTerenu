/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-argument */
import { Response/*, Request*/ } from 'express';
import { Logger, Injectable, CanActivate, ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import { Reflector } from '@nestjs/core';


@Injectable()
export class RolesGuard implements CanActivate {

    constructor(
        private reflector: Reflector
    ) { }
    private readonly logger = new Logger('RolesGuard');

    canActivate(context: ExecutionContext): boolean {

        const roles = this.reflector.get<string[]>('roles', context.getHandler());
        if (!roles) {
            return true;
        }

        // const req: Request = context.switchToHttp().getRequest();
        const res: Response = context.switchToHttp().getResponse();
        const checkedPermissions = this.checkPermissions(
            // req.method,
            // req.originalUrl,
            res.locals.decoded.perm,
            res.locals.decoded.role,
            roles
        );

        if (checkedPermissions === false) {
            throw new HttpException('3001', HttpStatus.FORBIDDEN);
        }

        const requestID = String(res.locals.requestID);
        this.logger.log({ requestID, message: '|RoutesGuard OK ' });
        return true;
    }

    private checkPermissions(/*method: string, url: string,*/ userPerm: string, userRole: number | undefined, wantedPerm: string[]): boolean {
        const modulePerm = String(userPerm).split('-')[0];
        const pathPerm = String(userPerm).split('-')[1];
        const returnData = wantedPerm.every((oneAsk) => {
            if (oneAsk === 'user') {
                if (Number(modulePerm.substring(0, 1)) === 0 || Number(pathPerm.substring(0, 1)) === 0) {
                    return false;
                }
            } else if (oneAsk === 'route') {
                if (Number(modulePerm.substring(1, 2)) === 0 || Number(pathPerm.substring(1, 2)) === 0) {
                    return false;
                } else if (Number(modulePerm.substring(1, 2)) === 0 || Number(pathPerm.substring(2, 3)) === 0) {
                    return false;
                }
            } else if (oneAsk === 'admin') {
                // Users.Role: 0 = admin, 1 = admin-area login, 2 = regular user
                // (docs/ROLEGUIDE.md). Anything above 1 is not staff. Same boundary
                // the route procs express as `myrole < 2`.
                // Was `!== 1`, which refused Role 0 — the *more* privileged of the two.
                if (!Number.isFinite(Number(userRole)) || Number(userRole) > 1) {
                    return false;
                }
            } else {
                // Fail CLOSED on a role string this guard does not know. With the
                // if/else chain alone an unrecognised value -- a typo like
                // @Roles('admn') -- fell through to `return true` and opened the
                // endpoint to anyone holding a token. The sibling project found
                // exactly that; three strings are known here and a fourth must not
                // pass silently.
                return false;
            }
            return true;
        });
        return returnData;
    }
}

