import { describe, expect, it, jest } from '@jest/globals';
import { readdirSync, readFileSync } from 'fs';
import * as path from 'path';

import configEnv from './configEnv';
import { configEnvCode } from './configEnv.code';
import { configEnvDev } from './configEnv.dev';
import { configEnvProd } from './configEnv.prod';
import { configEnvCode as configEnvExample } from './configEnv.example';
import { IEnvConfig } from './configEnv.interface';
import { LOCAL } from './hosts';
import { docsAccess } from '../_globals/globals.controller';

/**
 * The four profiles (task 30, weAndMe's configEnv.spec.ts -- its tasks 34 and 37 -- with Na
 * Terenu's ports, keys and rules). configEnv.example.ts is what ships as the server's `code`
 * profile (bin/exportVersionToAWSgen.sh copies it over configEnv.code.js), so it is checked
 * like a server profile.
 */
const SERVER = { dev: configEnvDev, prod: configEnvProd, example: configEnvExample };
const ALL = { code: configEnvCode, ...SERVER };

/**
 * Fresh copies of the profiles with these variables set (undefined = unset). The
 * profiles read process.env when they are imported, so the ones imported above
 * carry whatever this process had; these carry exactly `env`.
 */
function profilesWith(env: Record<string, string | undefined>): Record<keyof typeof ALL, IEnvConfig> {
    const saved = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
    const set = (vars: Record<string, string | undefined>) => {
        for (const [k, v] of Object.entries(vars)) {
            if (v === undefined) delete process.env[k]; else process.env[k] = v;
        }
    };
    set(env);
    try {
        let out: Record<keyof typeof ALL, IEnvConfig> | undefined;
        jest.isolateModules(() => {
            /* eslint-disable @typescript-eslint/no-require-imports */
            out = {
                code: (require('./configEnv.code') as typeof import('./configEnv.code')).configEnvCode,
                dev: (require('./configEnv.dev') as typeof import('./configEnv.dev')).configEnvDev,
                prod: (require('./configEnv.prod') as typeof import('./configEnv.prod')).configEnvProd,
                example: (require('./configEnv.example') as typeof import('./configEnv.example')).configEnvCode,
            };
            /* eslint-enable @typescript-eslint/no-require-imports */
        });
        return out!;
    } finally {
        set(saved);
    }
}

// Every variable a profile takes a credential from, with a value no source file has.
const CREDENTIALS = {
    DB_HOST: 'db-host-from-env', DB_USER: 'db-user-from-env', DB_PASSWORD: 'db-password-from-env', DB_NAME: 'db_name_from_env',
    JWT_SECRET: 'jwt-secret-from-env', JWT_REFRESH_SECRET: 'jwt-refresh-secret-from-env', COOKIE_SECRET: 'cookie-secret-from-env',
    SMTP_USER: 'smtp-user-from-env', SMTP_PASS: 'smtp-pass-from-env',
    AWS_ACCESS_KEY_ID: 'aws-key-id-from-env', AWS_SECRET_ACCESS_KEY: 'aws-secret-from-env',
    FIELD_ENCRYPTION_KEY: 'field-key-from-env',
};
const NONE = Object.fromEntries(Object.keys(CREDENTIALS).map((k) => [k, undefined]));

describe('config profiles', () => {
    it('use the ports of api/CLAUDE.md: code 5190, dev 5191, prod 5192, all under /api/v1', () => {
        const p = profilesWith({ API_PORT: undefined });
        expect(p.code.api.httpPort).toBe(5190);
        expect(configEnvDev.api.httpPort).toBe(5191);
        expect(configEnvProd.api.httpPort).toBe(5192);
        for (const c of Object.values(ALL)) {
            expect(`${c.api.prefix}/${c.api.version}`).toBe('api/v1');
        }
        // The front ends call the laptop's API at hosts.ts LOCAL.api: the same port.
        expect(LOCAL.api).toBe(`http://localhost:${String(p.code.api.httpPort)}`);
        // Never a port the browsers refuse (5060 / 5061 are SIP: ERR_UNSAFE_PORT).
        for (const c of Object.values(ALL)) expect([5060, 5061]).not.toContain(c.api.httpPort);
    });

    it('API_PORT moves only the laptop\'s API, for a second one beside it (task 30); unset or empty = 5190', () => {
        const moved = profilesWith({ API_PORT: '5199' });
        expect(moved.code.api.httpPort).toBe(5199);
        // Never a server's: dev and prod are fixed, and the server's code profile is the example.
        expect(moved.dev.api.httpPort).toBe(5191);
        expect(moved.prod.api.httpPort).toBe(5192);
        expect(moved.example.api.httpPort).toBe(configEnvExample.api.httpPort);
        expect(profilesWith({ API_PORT: undefined }).code.api.httpPort).toBe(5190);
        expect(profilesWith({ API_PORT: '' }).code.api.httpPort).toBe(5190);
    });

    it('listen on loopback on the server, behind one proxy; only the laptop listens on every interface', () => {
        for (const c of Object.values(SERVER)) expect(c.api.listenHost).toBe('127.0.0.1');
        expect(configEnvDev.api.trustProxyHops).toBe(1);
        expect(configEnvProd.api.trustProxyHops).toBe(1);
        expect(configEnvCode.api.listenHost).toBe('0.0.0.0');
        expect(configEnvCode.api.trustProxyHops).toBe(0);
    });

    it('are picked by NODE_ENV: production -> prod, development -> dev, anything else -> code', () => {
        const saved = process.env.NODE_ENV;
        try {
            process.env.NODE_ENV = 'production';
            expect(configEnv()).toBe(configEnvProd);
            process.env.NODE_ENV = 'development';
            expect(configEnv()).toBe(configEnvDev);
            for (const v of ['code', 'test', '']) {
                process.env.NODE_ENV = v;
                expect(configEnv()).toBe(configEnvCode);
            }
        } finally {
            if (saved === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = saved;
        }
    });

    it('never open the docs on the server: off in prod and the shipped example, behind a login in dev', () => {
        expect(configEnvProd.swagger.status).toBe(0);
        expect(configEnvExample.swagger.status).toBe(0);
        for (const c of [configEnvDev, configEnvProd]) expect(c.swagger.url).not.toContain('localhost');
        for (const c of Object.values(SERVER)) {
            // Without DOCS_USER + DOCS_PASSWORD a server profile serves nothing...
            expect(docsAccess(c.swagger, '', '')).toBe('off');
            expect(docsAccess(c.swagger, 'docs', '')).toBe('off');
            expect(docsAccess(c.swagger, '', 'pass')).toBe('off');
        }
        // ... and with both, dev serves them behind the login; prod still does not.
        expect(docsAccess(configEnvDev.swagger, 'docs', 'pass')).toBe('login');
        expect(docsAccess(configEnvProd.swagger, 'docs', 'pass')).toBe('off');
        // Only the laptop's own profile may go without a login.
        expect(docsAccess(configEnvCode.swagger, '', '')).toBe('open');
        expect(docsAccess(configEnvCode.swagger, 'docs', 'pass')).toBe('login');
        expect(docsAccess(undefined, 'docs', 'pass')).toBe('off');
    });

    it('take every credential from the environment, the field-encryption key included', () => {
        const p = profilesWith(CREDENTIALS);
        for (const [name, c] of Object.entries(p)) {
            expect({ name, ...c.database }).toMatchObject({
                name, host: 'db-host-from-env', user: 'db-user-from-env', password: 'db-password-from-env', db: 'db_name_from_env',
            });
            expect(c.tokens.secret).toBe('jwt-secret-from-env');
            expect(c.tokens.secretRefresh).toBe('jwt-refresh-secret-from-env');
            expect(c.cookie.secretCookie).toBe('cookie-secret-from-env');
            expect(c.mails.sendMailAuthMail).toBe('smtp-user-from-env');
            expect(c.mails.sendMailAuthPass).toBe('smtp-pass-from-env');
            expect({ name, fieldKey: c.crypto.fieldKey }).toEqual({ name, fieldKey: 'field-key-from-env' });
        }
        // The shipped example has no S3 at all; the others take the keys from .env.
        for (const c of [p.code, p.dev, p.prod]) {
            expect(c.s3).toMatchObject({ accessKeyId: 'aws-key-id-from-env', secretAccessKey: 'aws-secret-from-env' });
        }
        expect(p.example.s3).toMatchObject({ accessKeyId: '', secretAccessKey: '', bucket: '' });
    });

    it('without them: no credential at all, only the CHANGE_ME placeholders src/loadEnv.ts refuses on the server', () => {
        const p = profilesWith(NONE);
        for (const c of Object.values(p)) {
            expect(c.database).toMatchObject({ host: '', user: '', password: '', db: '' });
            expect(c.mails.sendMailAuthMail).toBe('');
            expect(c.mails.sendMailAuthPass).toBe('');
            expect(c.s3.accessKeyId).toBe('');
            expect(c.s3.secretAccessKey).toBe('');
            expect(c.crypto.fieldKey).toBe('');
            for (const secret of [c.tokens.secret, c.tokens.secretRefresh, c.cookie.secretCookie]) {
                expect(secret.startsWith('CHANGE_ME')).toBe(true);
            }
        }
    });

    it('have no key or password literal in the source', () => {
        for (const name of Object.keys(ALL)) {
            const src = readFileSync(path.join(__dirname, `configEnv.${name}.ts`), 'utf8');
            const code = src.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
            expect({ name, db: code.match(/(host|user|password|db): +process\.env\.DB_\w+ +\?\? ''/g)?.length }).toEqual({ name, db: 4 });
            expect(code).toMatch(/process\.env\.JWT_SECRET \|\| 'CHANGE_ME_[A-Z]+_JWT_SECRET'/);
            expect(code).toMatch(/process\.env\.JWT_REFRESH_SECRET \|\| 'CHANGE_ME_[A-Z]+_JWT_REFRESH_SECRET'/);
            expect(code).toMatch(/process\.env\.COOKIE_SECRET \|\| 'CHANGE_ME_[A-Z]+_COOKIE_SECRET'/);
            expect(code).toMatch(/sendMailAuthMail: process\.env\.SMTP_USER \?\? ''/);
            expect(code).toMatch(/sendMailAuthPass: process\.env\.SMTP_PASS \?\? ''/);
            expect(code).toMatch(/fieldKey: process\.env\.FIELD_ENCRYPTION_KEY \?\? ''/);
            // Nothing that looks like a real key: an AWS key id, a PEM, a long run of
            // hex / base64 (a path or a CHANGE_ME placeholder is not one), or a password /
            // secret / key field given a literal.
            expect({ name, hits: code.match(/AKIA[0-9A-Z]{16}|-----BEGIN|['"`](?!\/|CHANGE_ME_)[A-Za-z0-9+/=_-]{32,}['"`]/g) ?? [] })
                .toEqual({ name, hits: [] });
            expect({ name, hits: code.match(/(password|Pass|secret\w*|accessKeyId|secretAccessKey|fieldKey):\s*'[^']+'/gi) ?? [] })
                .toEqual({ name, hits: [] });
        }
    });

    it('send no mail from the laptop unless MAIL_SEND says so; the shipped example never', () => {
        expect(profilesWith({ MAIL_SEND: undefined }).code.mails.spamanje).toBe(0);
        expect(profilesWith({ MAIL_SEND: '0' }).code.mails.spamanje).toBe(0);
        expect(profilesWith({ MAIL_SEND: '1' }).code.mails.spamanje).toBe(1);
        expect(profilesWith({ MAIL_SEND: '1' }).example.mails.spamanje).toBe(0);
    });

    it('delete nothing from S3 by default, in any profile', () => {
        const p = profilesWith({ S3_SWEEP_ENABLED: undefined });
        for (const c of Object.values(p)) expect(c.worker).toEqual({ s3SweepEnabled: false });
    });
});

/**
 * api/.env.example names every variable the API reads, so a new home's .env can start
 * from it. Every `process.env.NAME` in src/ -- and `env.NAME` where the environment is
 * passed in (common/crypto/fieldCrypto.ts) -- must be there as `NAME=` (commented out is
 * fine: an optional one). Specs left out; JEST_WORKER_ID is jest's own, never in a .env.
 */
describe('.env.example', () => {
    const src = path.join(__dirname, '..');
    const example = readFileSync(path.join(src, '..', '.env.example'), 'utf8');
    const valueOf = (n: string): string => new RegExp(`^#? ?${n}=(.*)$`, 'm').exec(example)?.[1].trim() ?? '';

    it('names every variable src/ reads, and holds no value that looks real', () => {
        const names = new Set<string>();
        for (const f of readdirSync(src, { recursive: true }) as string[]) {
            if (!f.endsWith('.ts') || /spec\.ts$/.test(f)) continue;
            const code = readFileSync(path.join(src, f), 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\*)/.test(l)).join('\n');
            for (const m of code.matchAll(/\benv\.([A-Z][A-Z0-9_]*)/g)) names.add(m[1]);
        }
        names.delete('JEST_WORKER_ID');
        expect(names.size).toBeGreaterThan(30);
        for (const n of ['API_PORT', 'FIELD_ENCRYPTION_KEY', 'FIELD_ENCRYPTION_KEY_ID', 'FIELD_HASH_KEY', 'DB_PORT']) expect(names).toContain(n);
        const missing = [...names].filter((n) => !new RegExp(`^#? ?${n}=`, 'm').test(example));
        expect(missing).toEqual([]);
        // Values: empty, a placeholder in <>, or a harmless default -- never a secret.
        const secrets = ['DB_PASSWORD', 'JWT_SECRET', 'JWT_REFRESH_SECRET', 'COOKIE_SECRET', 'SMTP_PASS', 'AWS_SECRET_ACCESS_KEY',
            'DOCS_PASSWORD', 'FIELD_HASH_KEY', 'FIELD_ENCRYPTION_KEYS_OLD'];
        for (const n of secrets) {
            const value = valueOf(n);
            expect({ n, ok: value === '' || /^<[^>]+>$/.test(value) }).toEqual({ n, ok: true });
        }
    });

    it('carries FIELD_ENCRYPTION_KEY as a name only: no value, not even a placeholder (bin/ensureSecrets.sh writes it)', () => {
        expect(example).toMatch(/^FIELD_ENCRYPTION_KEY=$/m);
        expect(valueOf('FIELD_ENCRYPTION_KEY')).toBe('');
        expect(example).not.toMatch(/[0-9a-fA-F]{64}/);
    });
});
