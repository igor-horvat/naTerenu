import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'fs';
import { join } from 'path';
import type { ConfigService } from '@nestjs/config';

import { CustomJwtService } from './customJWT.service';
import { accessTokenExpiresIn, ERASED_LOOKBACK_DAYS, LONG_SESSION_APP } from './sessionLifetime';
import { APP_NAMES, STORE_APP_NAMES, normalizeAppName } from '../misc/appVersion';
import { configEnvCode } from '../../configs/configEnv.code';
import { configEnvDev } from '../../configs/configEnv.dev';
import { configEnvProd } from '../../configs/configEnv.prod';
import { configEnvCode as configEnvExample } from '../../configs/configEnv.example';
import type { IEnvConfig } from '../../configs/configEnv.interface';

/**
 * Task 38 (eventDrawMe's task 23, the same spec apart from the app's name): how long a sign-in lasts, per app
 * (api/CLAUDE.md "Sessions"). The values every profile carries, measured off a token the real CustomJwtService signs
 * (exp - iat), the erased-accounts look-back that has to cover the longest of them, and the one AppName that is
 * long-lived. The flows -- renewing, expiring, signing out, the password, the erase, a club role taken away -- are
 * sessions.db.spec.ts, on the real procs.
 */
const HOUR = 3600;
const DAY = 24 * HOUR;

const PROFILES: [string, IEnvConfig][] = [
    ['code', configEnvCode], ['dev', configEnvDev], ['prod', configEnvProd], ['example', configEnvExample],
];

/** Seconds a token signed with this profile's settings lives, for these claims. */
async function lifetime(cfg: IEnvConfig, claims: Record<string, unknown>): Promise<number> {
    const tokens = { ...cfg.tokens, secret: 'lifetime-spec' };
    const jwt = new CustomJwtService({ get: (k: string) => (k === 'tokens' ? tokens : undefined) } as unknown as ConfigService);
    jwt.setType('token');
    const p = jwt.decode<{ iat: number; exp: number }>(await jwt.signAsync({ userID: 1, ...claims }));
    return p.exp - p.iat;
}

describe('session lifetime per app', () => {
    it('the phone app and its web build (naterenu) get 30 days in every profile', async () => {
        for (const [, cfg] of PROFILES) expect(await lifetime(cfg, { app: 'naterenu' })).toBe(30 * DAY);
    });

    it('the console (srv), the site (web) and a token with no app claim keep 8 h on dev and prod', async () => {
        for (const cfg of [configEnvDev, configEnvProd]) {
            for (const claims of [{ app: 'srv' }, { app: 'web' }, {}]) expect(await lifetime(cfg, claims)).toBe(8 * HOUR);
        }
        // The code profile keeps its shorter 4 h for them (the phone's 30 days as everywhere).
        expect(await lifetime(configEnvCode, { app: 'srv' })).toBe(4 * HOUR);
    });

    it('only the exact claim app = "naterenu" is long-lived -- the store app, the one the phone and its web build send', () => {
        const conf = { tokenExpiresIn: '8h', appTokenExpiresIn: '30d' };
        expect(LONG_SESSION_APP).toBe('naterenu');
        expect(APP_NAMES).toContain(LONG_SESSION_APP);
        expect(STORE_APP_NAMES).toEqual([LONG_SESSION_APP]);
        expect(normalizeAppName(LONG_SESSION_APP)).toBe(LONG_SESSION_APP);
        expect(accessTokenExpiresIn(conf, { app: 'naterenu' })).toBe('30d');
        // eventDrawMe's 'app' is not an AppName here.
        for (const claims of [{ app: 'srv' }, { app: 'web' }, { app: 'app' }, { app: 'NATERENU' }, { app: ['naterenu'] }, {}, null, undefined]) {
            expect(accessTokenExpiresIn(conf, claims)).toBe('8h');
        }
        // A config without the key (a stand-in, an older file) falls back to the short one.
        expect(accessTokenExpiresIn({ tokenExpiresIn: '8h' } as typeof conf, { app: 'naterenu' })).toBe('8h');
    });

    it('the app sends that AppName on a phone and in a browser (App.tsx), the console srv', () => {
        const appTsx = readFileSync(join(__dirname, '../../../../app/src/naTerenuApp/App.tsx'), 'utf8');
        expect(appTsx).toMatch(new RegExp(`appName:\\s*'${LONG_SESSION_APP}'`));
        const srv = readFileSync(join(__dirname, '../../../../app/src/naTerenuSrv/src/providers/AuthProvider.tsx'), 'utf8');
        expect(srv).toMatch(/AppName:\s*'srv'/);
    });

    it('an erased account is refused for longer than any token lives (UsersRecentlyErasedGet)', async () => {
        for (const [, cfg] of PROFILES) {
            for (const claims of [{ app: 'naterenu' }, {}]) {
                expect(await lifetime(cfg, claims)).toBeLessThan(ERASED_LOOKBACK_DAYS * DAY);
            }
        }
        const proc = readFileSync(join(__dirname, '../../../mysql/proc/Users/UsersRecentlyErasedGet.sql'), 'utf8');
        expect(proc).toContain(`INTERVAL ${String(ERASED_LOOKBACK_DAYS)} DAY`);
    });
});
