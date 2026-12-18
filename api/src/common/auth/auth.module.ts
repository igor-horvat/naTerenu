/* eslint-disable @typescript-eslint/no-non-null-assertion */
import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';

import { CustomJwtService } from './customJWT.service';
import { CookieService } from './cookie.service';
import { AuthGuard } from './auth.guard';
import { RolesGuard } from './roles.guard';
import { ErasedAccountsRegistry } from './erasedAccounts.registry';
import { SessionDenylistService } from './sessionDenylist.service';
import { OwnPasswordService } from './ownPassword.service';
import { ReauthService } from './reauth/reauth.service';
// import { ConfigService } from '@nestjs/config';

@Global()
@Module({
    imports: [
        JwtModule.register({ global: true})
    ],
    providers: [
        CookieService,
        ErasedAccountsRegistry,
        SessionDenylistService,
        OwnPasswordService,
        // The console's password step-up (@RequireReauth, POST /admin/reauth).
        ReauthService,
        CustomJwtService,
        // Also injectable on its own.
        AuthGuard,
        {
            provide: JwtService,
            useClass: CustomJwtService
        },
        {
            provide: APP_GUARD,
            useClass: AuthGuard,
        },
        {
            provide: APP_GUARD,
            useClass: RolesGuard,
          },
    ],
    exports: [
        AuthGuard,
        ErasedAccountsRegistry,
        SessionDenylistService,
        OwnPasswordService,
        ReauthService,
        CustomJwtService,
        CookieService
    ]
})
export default class AuthModule { }
