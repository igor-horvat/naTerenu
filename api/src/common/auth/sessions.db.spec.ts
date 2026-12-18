import 'reflect-metadata';
import { afterAll, afterEach, beforeAll, expect, it, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { join } from 'path';
import { ExecutionContext, HttpException, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { ConfigService } from '@nestjs/config';
import { decode } from 'jsonwebtoken';

import { DatabaseService } from '../database';
import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../testing/throwawayMysql.helperspec';
import { kriptiraj } from '../misc/stuff';
import { configEnvProd } from '../../configs/configEnv.prod';
import { AuthGuard } from './auth.guard';
import { CookieService } from './cookie.service';
import { CustomJwtService } from './customJWT.service';
import { ErasedAccountsRegistry } from './erasedAccounts.registry';
import { OwnPasswordService } from './ownPassword.service';
import { SessionDenylistService } from './sessionDenylist.service';
import { ErrorCodeService } from '../errors/errorCode.service';
import { LoginController } from '../../modules/core/login/login.controller';
import { RefreshController } from '../../modules/core/refresh/refresh.controller';
import { UserController } from '../../modules/core/user/user.controller';
import { UserService } from '../../modules/core/user/user.service';
import { AuditService } from '../../modules/core/audit/audit.service';
import { ClubsService } from '../../modules/core/clubs/clubs.service';

// uuid 14 is ESM only, which jest's CommonJS loader cannot read; the login needs one v4.
jest.mock('uuid', () => ({ v4: () => jest.requireActual<typeof import('crypto')>('crypto').randomUUID() }));

/**
 * TASK 38 (eventDrawMe's task 23, its sessionsDb.spec.ts with Na Terenu's names and one case of its own) -- HOW LONG A
 * SIGN-IN LASTS, AND WHAT ENDS IT AT ONCE, ON THE REAL PROCS.
 *
 * The real LoginController, RefreshController (GET /refresh/token), AuthGuard, session denylist, erased-accounts list,
 * the user routes that end sessions and the club procs, on a throwaway MySQL with the demo (common/testing/
 * throwawayMysql.helperspec.ts). Production's token settings (configEnvProd.tokens: 8 h, the phone's 30 days) with test
 * secrets. The clock the tokens are signed and checked by (Date.now, which jsonwebtoken reads) is moved forward; the
 * database keeps its own.
 *
 * What it proves: the phone app and its web build (AppName 'naterenu') get 30 days and every renewal 30 more, so a phone
 * opened once every 29 days stays signed in and one left for 31 days must sign in again; the console keeps 8 hours;
 * signing out, "sign out other devices", a password change (the phone that made it stays), a reset, our admin's "sign
 * out everywhere" and an erase (also after a restart) end the sessions at once; A CLUB ROLE THE BOARD TAKES AWAY ENDS AT
 * ONCE on a 30-day token (no club and no club role in the token: ClubAccessGet in every proc); a phone token is
 * long-lived only when its session row was written. `npx jest sessions.db`; DB_TESTS=0 skips it.
 */
const API = join(__dirname, '../../..');

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const PASSWORD = 'Sessions!Pass1';
const NEW_PASSWORD = 'Sessions!Pass2';

// ---- the clock jsonwebtoken reads ----------------------------------------------------
// `new Date()` reads the system clock itself, not Date.now: the real time under the spy.
const realNow = (): number => new Date().getTime();
let shift = 0;
/** Move the token clock to `ms` after the test's start (absolute, never relative). */
const at = (ms: number): void => { shift = ms; };

// ---- the server ----------------------------------------------------------------------
const TOKENS = { ...configEnvProd.tokens, secret: 'sessions-spec-secret', secretRefresh: 'sessions-spec-refresh' };
const CONF: Record<string, unknown> = {
    config: 'code',
    tokens: TOKENS,
    cookie: { useSecretCookie: false, secretCookie: 'sessions-spec-cookie', domain: 'localhost', path: '/' },
};
const config = { get: (k: string) => CONF[k] } as unknown as ConfigService;

let my: ThrowawayMysql | undefined;
const mysqlServer = (): ThrowawayMysql => { if (!my) throw new Error('the throwaway MySQL did not start'); return my; };
let db: DatabaseService;
let users: UserService;
let clubs: ClubsService;
let jwt: CustomJwtService;
let login: LoginController;
let refresh: RefreshController;

/** One API process: a restart is a new one (its denylist and erased list start empty). */
interface Server { guard: AuthGuard; denylist: SessionDenylistService; erased: ErasedAccountsRegistry; user: UserController }
let server: Server;
async function boot(): Promise<Server> {
    const denylist = new SessionDenylistService(db);
    const erased = new ErasedAccountsRegistry(db);
    await erased.reload('boot');
    const mail = { sendThatMail: () => Promise.resolve() };
    const s3 = { deleteByKey: () => Promise.resolve(), deleteByUrl: () => Promise.resolve() };
    return {
        guard: new AuthGuard(config, jwt, new Reflector(), erased, denylist),
        denylist,
        erased,
        // The step-up (ReauthService) and the field key (FieldCryptoService) are not used by the routes called here.
        user: new UserController(users, mail as never, config, s3 as never, erased, denylist, new OwnPasswordService(db), new AuditService(db), {} as never, {} as never),
    };
}

interface FakeRes { locals: Record<string, unknown>; body?: unknown; json(v: unknown): FakeRes; cookie(): FakeRes; clearCookie(): FakeRes }
const fakeRes = (): FakeRes => {
    const r: FakeRes = {
        locals: { requestID: 'sessions-spec' },
        json(v) { r.body = v; return r; },
        cookie() { return r; },
        clearCookie() { return r; },
    };
    return r;
};
const codeOf = (e: unknown): string => (e instanceof HttpException ? e.message : `other: ${String(e)}`);
const q = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> =>
    (await mysqlServer().pool.promise().query(sql, params))[0] as T[];

// ---- what a client does ----------------------------------------------------------------
let seq = 0;
async function account(role = 2): Promise<{ id: number; email: string }> {
    seq += 1;
    const email = `session${String(seq)}@sessions.test`;
    const salt = `salt${String(seq)}`;
    const r = (await mysqlServer().pool.promise().query(
        "INSERT INTO Users (Email, Name, Surname, Activity, Role, Salt, Password, PassUuid, FirstDate, ExpireDate, Perm) VALUES (?, 'Session', ?, 1, ?, ?, ?, UUID(), NOW(), '2099-01-01', '11-111')",
        [email, `T${String(seq)}`, role, salt, kriptiraj(PASSWORD + salt)]))[0] as { insertId: number };
    return { id: r.insertId, email };
}

/** A demo account, with PASSWORD set for this run (the demo's own are printed once and stored nowhere). */
async function demoAccount(name: string): Promise<{ id: number; email: string }> {
    const email = `${name}@naterenu.test`;
    const salt = `demo${name.replace(/\W/g, '')}`.slice(0, 20);
    await q('UPDATE Users SET Salt = ?, Password = ?, Activity = 1 WHERE Email = ?', [salt, kriptiraj(PASSWORD + salt), email]);
    const rows = await q<{ UserID: number }>('SELECT UserID FROM Users WHERE Email = ?', [email]);
    if (!rows[0]) throw new Error(`the demo has no ${email} (bin/seedDemo.sh)`);
    return { id: Number(rows[0].UserID), email };
}

/** POST /login; the token. `app` undefined = a client that sends no AppName. */
async function signIn(email: string, app?: string, password = PASSWORD): Promise<string> {
    const res = fakeRes();
    await login.login('sessions-spec', {
        Email: email, Password: password, DeviceId: randomUUID(), DeviceInfo: 'jest', AppVersion: '99.0.0',
        ...(app ? { AppName: app } : {}),
    }, res as never);
    return (res.body as { Token: string }).Token;
}

/** Stands for the controller class the guard reads metadata from (there is none). */
class Route { }

/** AuthGuard on a request with this token: the response (locals.decoded) when let in, else the code. */
async function request(token: string): Promise<FakeRes | string> {
    const res = fakeRes();
    const req = { headers: { authorization: `Bearer ${token}` }, signedCookies: {} };
    const ctx = {
        switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
        getHandler: () => request,
        getClass: () => Route,
    } as unknown as ExecutionContext;
    try { await server.guard.canActivate(ctx); return res; } catch (e) { return codeOf(e); }
}

const letIn = async (token: string): Promise<boolean> => typeof (await request(token)) !== 'string';

/** GET /refresh/token: the guard, then the route. The new token, or the refusal's code. */
async function renew(token: string): Promise<string> {
    const res = await request(token);
    if (typeof res === 'string') return res;
    try { await refresh.token('sessions-spec', res as never); } catch (e) { return codeOf(e); }
    return res.body as string;
}

/** A route of the user controller, called as the holder of `token` (after the guard). */
async function as(token: string, route: (res: FakeRes) => Promise<void>): Promise<unknown> {
    const res = await request(token);
    if (typeof res === 'string') throw new Error(`refused: ${res}`);
    await route(res);
    return res.body;
}

/** A club route's proc as the holder of `token`: the guard, then the proc with the token's userID ('ok' or its code). */
async function clubCall(token: string, call: (userID: number) => Promise<unknown>): Promise<string> {
    const res = await request(token);
    if (typeof res === 'string') return res;
    try { await call(Number((res.locals.decoded as { userID: number }).userID)); return 'ok'; } catch (e) { return codeOf(e); }
}

const claims = (token: string): Record<string, unknown> => decode(token) as Record<string, unknown>;
/** exp - iat, in ms. */
const lifetimeOf = (token: string): number => { const c = claims(token) as { iat: number; exp: number }; return (c.exp - c.iat) * 1000; };
const expiresAt = (token: string): number => (claims(token) as { exp: number }).exp * 1000;
const sessionRow = async (token: string): Promise<{ ExpiresAt: string; RevokedAt: string | null; AppName: string | null }> =>
    (await q<{ ExpiresAt: string; RevokedAt: string | null; AppName: string | null }>(
        "SELECT DATE_FORMAT(ExpiresAt, '%Y-%m-%d %H:%i:%s') AS ExpiresAt, RevokedAt, AppName FROM UserSessions WHERE Jti = ?",
        [claims(token).jti]))[0];

describeWithMysql('sessions per app (task 38), on the real procs', () => {
    beforeAll(async () => {
        my = await startThrowawayMysql(API, { demo: true });
        db = new DatabaseService(mysqlServer().pool);
        users = new UserService(db);
        clubs = new ClubsService(db);
        jwt = new CustomJwtService(config);
        login = new LoginController(users, new CookieService(config), jwt, new ErrorCodeService(), config);
        refresh = new RefreshController(new CookieService(config), jwt, users);
        jest.spyOn(Date, 'now').mockImplementation(() => realNow() + shift);
        // Nest's Logger would print every request of every test.
        Logger.overrideLogger(false);
    }, 240_000);
    afterAll(async () => {
        Logger.overrideLogger(['error', 'warn', 'log']);
        await my?.stop();
    }, 60_000);
    afterEach(() => { at(0); jest.restoreAllMocks(); jest.spyOn(Date, 'now').mockImplementation(() => realNow() + shift); });

    it('the phone app and its web build get 30 days, the console 8 hours, the site and a client with no AppName 8 hours', async () => {
        server = await boot();
        const u = await account();
        const phone = await signIn(u.email, 'naterenu');
        expect(claims(phone).app).toBe('naterenu');
        expect(lifetimeOf(phone)).toBe(30 * DAY);
        for (const app of ['srv', 'web', undefined]) expect(lifetimeOf(await signIn(u.email, app))).toBe(8 * HOUR);
        // No club and no club role in the token, as before (api/CLAUDE.md "Rules that hold everywhere").
        expect(Object.keys(claims(phone)).sort()).toEqual(['app', 'deviceID', 'exp', 'iat', 'jti', 'passUuid', 'perm', 'role', 'userID']);
        // The session row carries the token's own expiry: the denylist holds a revoked
        // phone session for its whole 30 days.
        const row = await sessionRow(phone);
        expect(row.AppName).toBe('naterenu');
        expect(Math.abs(new Date(row.ExpiresAt.replace(' ', 'T')).getTime() - expiresAt(phone))).toBeLessThan(2000);
    });

    it('a phone opened once every 29 days stays signed in; every open renews it for 30 more', async () => {
        server = await boot();
        const u = await account();
        let token = await signIn(u.email, 'naterenu');
        for (let open = 1; open <= 3; open += 1) {
            at(open * 29 * DAY);
            expect(await letIn(token)).toBe(true);
            const before = (await sessionRow(token)).ExpiresAt;
            const renewed = await renew(token);
            expect(lifetimeOf(renewed)).toBe(30 * DAY);
            expect(expiresAt(renewed)).toBeGreaterThan(realNow() + open * 29 * DAY + 29 * DAY);
            expect(claims(renewed).jti).toBe(claims(token).jti); // the same session ...
            expect(claims(renewed).app).toBe('naterenu');
            expect((await sessionRow(renewed)).ExpiresAt > before).toBe(true); // ... a later expiry
            token = renewed;
        }
    });

    it('a phone not opened for 31 days must sign in again', async () => {
        server = await boot();
        const u = await account();
        const token = await signIn(u.email, 'naterenu');
        at(30 * DAY - HOUR);
        expect(await letIn(token)).toBe(true);
        at(31 * DAY);
        expect(await request(token)).toBe('4002');
        expect(await renew(token)).toBe('4002'); // nothing to renew with: sign in
    });

    it('the console behaves as before: 8 hours, and a renewal (no client of ours sends one) gives 8 more', async () => {
        server = await boot();
        const u = await account();
        const consoleToken = await signIn(u.email, 'srv');
        const other = await signIn(u.email, 'srv');
        at(8 * HOUR - 60_000);
        expect(await letIn(consoleToken)).toBe(true);
        at(7 * HOUR);
        const renewed = await renew(other);
        expect(lifetimeOf(renewed)).toBe(8 * HOUR);
        expect(claims(renewed).app).toBe('srv');
        at(8 * HOUR + 60_000);
        expect(await request(consoleToken)).toBe('4002');
        expect(await request(other)).toBe('4002');
        expect(await letIn(renewed)).toBe(true);
        at(15 * HOUR + 60_000);
        expect(await request(renewed)).toBe('4002');
    });

    it('signing out ends that session at once, the other phone stays', async () => {
        server = await boot();
        const u = await account();
        const a = await signIn(u.email, 'naterenu');
        const b = await signIn(u.email, 'naterenu');
        expect(await letIn(a)).toBe(true); // the denylist is read (and cached) before the sign-out
        expect(await as(a, (res) => server.user.sessionCurrentRevoke('t', res as never))).toEqual({ SessionsRevoked: 1 });
        expect(await request(a)).toBe('4002');
        expect(await renew(a)).toBe('4002');
        expect(await letIn(b)).toBe(true);
        // Still refused weeks later: the row is kept, revoked, until the token's own expiry.
        at(20 * DAY);
        expect(await request(a)).toBe('4002');
        expect((await sessionRow(a)).RevokedAt).not.toBeNull();
    });

    it('"sign out other devices" ends every other session at once, this one stays and renews', async () => {
        server = await boot();
        const u = await account();
        const a = await signIn(u.email, 'naterenu');
        const b = await signIn(u.email, 'naterenu');
        const consoleToken = await signIn(u.email, 'srv');
        expect(await as(a, (res) => server.user.sessionOthersRevoke('t', res as never))).toEqual({ SessionsRevoked: 2 });
        expect(await request(b)).toBe('4002');
        expect(await request(consoleToken)).toBe('4002');
        expect(await letIn(a)).toBe(true);
        expect(lifetimeOf(await renew(a))).toBe(30 * DAY);
    });

    it('a password change ends every other session at once; the phone that made it stays signed in', async () => {
        server = await boot();
        const u = await account();
        const a = await signIn(u.email, 'naterenu');
        const b = await signIn(u.email, 'naterenu');
        const consoleToken = await signIn(u.email, 'srv');
        const oldPassUuid = claims(a).passUuid;
        await as(a, (res) => server.user.updateUserPassword('t', { CurrentPassword: PASSWORD, Password: NEW_PASSWORD }, res as never));
        expect(await request(b)).toBe('4002');
        expect(await request(consoleToken)).toBe('4002');
        expect(await letIn(a)).toBe(true);
        // It renews (its session is live), and from then on carries the new PassUuid.
        at(29 * DAY);
        const renewed = await renew(a);
        expect(lifetimeOf(renewed)).toBe(30 * DAY);
        expect(claims(renewed).passUuid).not.toBe(oldPassUuid);
        at(58 * DAY);
        expect(lifetimeOf(await renew(renewed))).toBe(30 * DAY);
        // The old password no longer signs in; the new one does.
        await expect(signIn(u.email, 'naterenu', PASSWORD)).rejects.toThrow();
        expect(lifetimeOf(await signIn(u.email, 'naterenu', NEW_PASSWORD))).toBe(30 * DAY);
    });

    it('a token from before a password change whose session is not live does not renew (the second lock)', async () => {
        server = await boot();
        const u = await account();
        const a = await signIn(u.email, 'naterenu');
        const stray = await signIn(u.email, 'naterenu');
        // As if its row had never been written: nothing on the denylist names it.
        await q('DELETE FROM UserSessions WHERE Jti = ?', [claims(stray).jti]);
        await as(a, (res) => server.user.updateUserPassword('t', { CurrentPassword: PASSWORD, Password: NEW_PASSWORD }, res as never));
        expect(await renew(stray)).toBe('4002');
    });

    it('while the denylist cannot be read (it fails open), a session the password change revoked still does not renew', async () => {
        server = await boot();
        const u = await account();
        const a = await signIn(u.email, 'naterenu');
        const b = await signIn(u.email, 'naterenu');
        await as(a, (res) => server.user.updateUserPassword('t', { CurrentPassword: PASSWORD, Password: NEW_PASSWORD }, res as never));
        // The list unreadable: the guard lets every verifying token through (sessionDenylist.service.ts).
        jest.spyOn(server.denylist, 'isRevoked').mockResolvedValue(false);
        expect(await letIn(b)).toBe(true);
        // ... but its renewal is refused: the old PassUuid and its session revoked (SessionLive 0).
        expect(await renew(b)).toBe('4002');
        // The phone that changed the password renews as ever.
        expect(lifetimeOf(await renew(a))).toBe(30 * DAY);
    });

    it('a password reset ends every session at once', async () => {
        server = await boot();
        const u = await account();
        const a = await signIn(u.email, 'naterenu');
        const consoleToken = await signIn(u.email, 'srv');
        const link = randomUUID();
        await users.UserPassTokenSave('t', u.email, link, 'forgotpassword');
        const res = fakeRes();
        await server.user.newPassword('t', { Uuid: link, Password: NEW_PASSWORD }, res as never);
        expect(res.body).toBe(true);
        expect(await request(a)).toBe('4002');
        expect(await request(consoleToken)).toBe('4002');
    });

    it('our admin\'s "sign out everywhere" ends every session of that account at once', async () => {
        server = await boot();
        const admin = await account(0);
        const u = await account();
        const a = await signIn(u.email, 'naterenu');
        const b = await signIn(u.email, 'naterenu');
        const adminToken = await signIn(admin.email, 'srv');
        expect(await letIn(a)).toBe(true);
        expect(await as(adminToken, (res) => server.user.adminUserSessionsRevokeAll('t', u.id, res as never))).toEqual({ SessionsRevoked: 2 });
        expect(await request(a)).toBe('4002');
        expect(await request(b)).toBe('4002');
        expect(await letIn(adminToken)).toBe(true);
    });

    it('erasing the account ends its sessions at once, also after a restart; the list looks back 31 days', async () => {
        server = await boot();
        const staff = await account(0);
        const u = await account();
        const phone = await signIn(u.email, 'naterenu');
        const staffToken = await signIn(staff.email, 'srv');
        await q("INSERT INTO DataDeletionRequests (UserID, Source, ExportedAt) VALUES (?, 'console', NOW())", [u.id]);
        expect(await letIn(phone)).toBe(true);
        await as(staffToken, (res) => server.user.adminUserErase('t', u.id, { ConfirmEmail: u.email }, res as never));
        expect(await request(phone)).toBe('4002');

        // A restart: a new process, its lists read from the database.
        server = await boot();
        expect(server.erased.isErased(u.id)).toBe(true);
        at(29 * DAY);
        expect(await request(phone)).toBe('4002');
        // The erased list alone (the lock for a token whose session row is missing): it
        // still names an account erased 30 days ago at boot, no longer one erased 32 days ago.
        await q('UPDATE Users SET DeletedAt = NOW() - INTERVAL 30 DAY WHERE UserID = ?', [u.id]);
        expect((await boot()).erased.isErased(u.id)).toBe(true);
        await q('UPDATE Users SET DeletedAt = NOW() - INTERVAL 32 DAY WHERE UserID = ?', [u.id]);
        expect((await boot()).erased.isErased(u.id)).toBe(false);
    });

    it('A CLUB ROLE THE BOARD TAKES AWAY ENDS AT ONCE on a 30-day token, with no renewal; the account stays signed in', async () => {
        server = await boot();
        const club = Number((await q<{ ClubID: number }>("SELECT ClubID FROM Clubs WHERE Slug = 'nk-primjer'"))[0]?.ClubID ?? 0);
        const coach = await demoAccount('trener1');
        const president = await demoAccount('predsjednik');
        const roles = await q<{ ClubRoleID: number; Role: string }>(
            'SELECT ClubRoleID, Role FROM ClubRoles WHERE ClubID = ? AND UserID = ? AND Active = 1', [club, coach.id]);
        expect(club).toBeGreaterThan(0);
        expect(roles.length).toBeGreaterThan(0);
        expect(roles.every((r) => r.Role === 'coach' || r.Role === 'team_manager')).toBe(true);

        const phone = await signIn(coach.email, 'naterenu');
        expect(lifetimeOf(phone)).toBe(30 * DAY);
        const presidentPhone = await signIn(president.email, 'naterenu');
        // Ten days on, the coach's token is still the one from the sign-in (never renewed).
        at(10 * DAY);
        expect(await clubCall(phone, (uid) => clubs.get('t', uid, club))).toBe('ok');
        const mineBefore = await as(phone, async (res) => {
            res.body = await clubs.mine('t', Number((res.locals.decoded as { userID: number }).userID));
        }) as { data: Record<string, unknown>[][] };
        expect(JSON.stringify(mineBefore.data)).toContain('"ClubID":' + String(club));

        // The president takes every club role of the coach away (Uloge › Ukloni), through the real proc.
        for (const r of roles) {
            expect(await clubCall(presidentPhone, (uid) => clubs.roleRemove('t', uid, Number(r.ClubRoleID), 0, 0))).toBe('ok');
        }

        // The SAME token, at once: the club is "not found" (117001, a 403), ClubsMine no longer lists it.
        expect(await clubCall(phone, (uid) => clubs.get('t', uid, club))).toBe('117001');
        const mineAfter = await as(phone, async (res) => {
            res.body = await clubs.mine('t', Number((res.locals.decoded as { userID: number }).userID));
        }) as { data: Record<string, unknown>[][] };
        expect(JSON.stringify(mineAfter.data)).not.toContain('"ClubID":' + String(club));
        // The account itself is not signed out (the role went, not the person), and a renewal brings no role back.
        expect(await letIn(phone)).toBe(true);
        const renewed = await renew(phone);
        expect(lifetimeOf(renewed)).toBe(30 * DAY);
        expect(await clubCall(renewed, (uid) => clubs.get('t', uid, club))).toBe('117001');
    });

    it('a phone token is long-lived only when its session row was written', async () => {
        server = await boot();
        const u = await account();
        jest.spyOn(users, 'UserSessionStart').mockRejectedValueOnce(new Error('UserSessions unavailable'));
        const token = await signIn(u.email, 'naterenu');
        expect(lifetimeOf(token)).toBe(8 * HOUR);
        expect(claims(token).app).toBeUndefined();
        at(7 * HOUR);
        expect(lifetimeOf(await renew(token))).toBe(8 * HOUR); // and it stays short
    });

    it('a renewal whose session expiry could not be moved hands the phone its own token back', async () => {
        server = await boot();
        const u = await account();
        const token = await signIn(u.email, 'naterenu');
        at(2 * DAY);
        jest.spyOn(users, 'UserSessionRefresh').mockRejectedValueOnce(new Error('UserSessions unavailable'));
        expect(await renew(token)).toBe(token);
        expect(lifetimeOf(await renew(token))).toBe(30 * DAY); // the next open renews
    });
});
