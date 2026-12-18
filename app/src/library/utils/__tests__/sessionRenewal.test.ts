/**
 * When the phone renews its login (utils/sessionRenewal.ts, task 38 = eventDrawMe's task 23, its test with Na Terenu's
 * AppName and the sources checked). The API's side -- 30 days for the phone app and its web build (`naterenu`), every
 * renewal 30 more -- is stood in for by `token()`, which signs as the API does (iat = now, exp = now + lifetime); the
 * API's own test of it is api/src/common/auth/sessions.db.spec.ts. Here: the app renews at the first open once the token
 * is an hour old, so a phone opened once in 29 days stays signed in and one left for 31 days does not; a short (8-hour)
 * token behaves as before; a 4001 / 4002 refusal ends the session, nothing else does; and AuthProvider is wired to it.
 *
 * Task 43 (weAndMe's task 45, from tempoLab's account code; its cases copied, only the paths and the task number
 * changed, and the client's line reads `result.errorCode`: this client's error mapping is utils/apiErrors.ts): a 401 on
 * ANY call ends the session, if the token it was sent with is still the stored login (`endsSession`), and a renewal
 * that answers after a sign-out is dropped (`keepsRenewal`). tempoLab's "keepFresh" cases run below through
 * AuthProvider's steps on those rules; 'the sources' holds AuthProvider, the API client and App.tsx to them.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { decodeJwtPayload, endsSession, keepsRenewal, RENEW_AFTER_MS, RENEW_BEFORE_END_MS, renewalDue, sessionEndedBy } from '../sessionRenewal';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const T0 = Date.UTC(2026, 10, 20, 9, 0, 0);

const b64url = (o: object): string => Buffer.from(JSON.stringify(o)).toString('base64url');
/** A token as the API signs it (the signature is not read by the app). */
function token(iatMs: number, lifetimeMs: number, extra: object = {}): { accessToken: string; expiresAt: number } {
    const iat = Math.floor(iatMs / 1000);
    const exp = iat + Math.floor(lifetimeMs / 1000);
    return { accessToken: `${b64url({ alg: 'HS384', typ: 'JWT' })}.${b64url({ userID: 7, jti: 'j', app: 'naterenu', iat, exp, ...extra })}.sig`, expiresAt: exp * 1000 };
}

/**
 * The app opened at each of these moments: it renews when `renewalDue` says so (the API giving `lifetimeMs` more).
 * Returns at which open it found itself signed out, or null.
 */
function openAt(moments: number[], lifetimeMs: number): number | null {
    let t = token(T0, lifetimeMs);
    for (const now of moments) {
        if (t.expiresAt <= now) return now;
        if (renewalDue(t, now)) t = token(now, lifetimeMs);
    }
    return null;
}

describe('renewal on the phone (30-day token)', () => {
    it('a phone opened once every 29 days stays signed in, for a year', () => {
        const opens = Array.from({ length: 13 }, (_, i) => T0 + (i + 1) * 29 * DAY);
        assert.equal(openAt(opens, 30 * DAY), null);
    });

    it('also when each open falls just under an hour after the last renewal', () => {
        // Opened at 59 minutes (no renewal), then 29 days later: still in.
        assert.equal(openAt([T0 + 59 * 60 * 1000, T0 + 59 * 60 * 1000 + 29 * DAY, T0 + 59 * 60 * 1000 + 58 * DAY], 30 * DAY), null);
    });

    it('a phone not opened for 31 days must sign in again', () => {
        assert.equal(openAt([T0 + 10 * DAY, T0 + 41 * DAY], 30 * DAY), T0 + 41 * DAY);
        assert.equal(openAt([T0 + 31 * DAY], 30 * DAY), T0 + 31 * DAY);
    });

    it('renews once the token is an hour old, not before; never once expired', () => {
        const t = token(T0, 30 * DAY);
        assert.equal(renewalDue(t, T0 + RENEW_AFTER_MS - 1000), false);
        assert.equal(renewalDue(t, T0 + RENEW_AFTER_MS), true);
        assert.equal(renewalDue(t, T0 + 29 * DAY), true);
        assert.equal(renewalDue(t, t.expiresAt), false);
        assert.equal(renewalDue(t, t.expiresAt + DAY), false);
    });
});

describe('a short token (8 hours: an API before task 38, or a sign-in whose session row was not written)', () => {
    it('renews in its last hour whatever its age, as before, and hourly while in use', () => {
        const t = token(T0, 8 * HOUR);
        assert.equal(renewalDue(t, T0 + 30 * 60 * 1000), false);
        assert.equal(renewalDue(t, T0 + HOUR), true);
        assert.equal(renewalDue(t, t.expiresAt - RENEW_BEFORE_END_MS), true);
        // Left for 9 hours: signed out, as before.
        assert.equal(openAt([T0 + 9 * HOUR], 8 * HOUR), T0 + 9 * HOUR);
    });

    it('a token whose iat cannot be read renews only in its last hour', () => {
        const noIat = { accessToken: `${b64url({ alg: 'HS384' })}.${b64url({ userID: 7 })}.sig`, expiresAt: T0 + 30 * DAY };
        assert.equal(renewalDue(noIat, T0 + 2 * DAY), false);
        assert.equal(renewalDue(noIat, T0 + 30 * DAY - 30 * 60 * 1000), true);
        assert.equal(renewalDue({ accessToken: 'not-a-jwt', expiresAt: T0 + DAY }, T0 + 2 * HOUR), false);
    });
});

describe('the session ends on the API\'s say only', () => {
    it('4001 and 4002 end it; offline, a timeout, maintenance or a server error do not', () => {
        assert.equal(sessionEndedBy('4002'), true);
        assert.equal(sessionEndedBy('4001'), true);
        for (const code of [undefined, '', '4035', '500', '3001', '106701', '117001']) assert.equal(sessionEndedBy(code), false);
    });

    it('decodeJwtPayload reads the claims and refuses what is not a JWT', () => {
        const t = token(T0, 30 * DAY);
        assert.equal(decodeJwtPayload(t.accessToken)?.app, 'naterenu');
        assert.equal(decodeJwtPayload(t.accessToken)?.exp, t.expiresAt / 1000);
        const warn = console.warn;
        console.warn = () => undefined;
        try {
            assert.equal(decodeJwtPayload('a.b'), null);
            assert.equal(decodeJwtPayload('a.!!!.c'), null);
        } finally { console.warn = warn; }
    });
});

describe('AuthProvider renews through these rules (the source)', () => {
    const src = readFileSync(join(__dirname, '../../providers/AuthProvider.tsx'), 'utf8');

    it('at a cold start, on the return to the foreground and on the 15-minute timer, by renewalDue', () => {
        assert.match(src, /from '\.\.\/utils\/sessionRenewal'/);
        assert.equal((src.match(/renewalDue\(tokens, Date\.now\(\)\)/g) ?? []).length, 2);
        assert.match(src, /AppState\.addEventListener\('change'/);
        assert.match(src, /state === 'active'\) void tick\(\)/);
        assert.match(src, /setInterval\(\(\) => \{ void tick\(\); \}, REFRESH_CHECK_INTERVAL_MS\)/);
        assert.match(src, /REFRESH_CHECK_INTERVAL_MS = 15 \* 60 \* 1000/);
        // The old rule (renew only in the last hour) is gone.
        assert.doesNotMatch(src, /REFRESH_THRESHOLD_MS/);
    });

    it('one renewal at a time; a 4001 / 4002 ends the session only for the token it asked about', () => {
        assert.match(src, /renewing\.current = renewToken\(\)\.finally/);
        // Task 43: through endSessionFor (endsSession on the stored token), as any other call's 401.
        assert.match(src, /await endSessionFor\(response\.errorCode, tokens\.accessToken\);/);
    });

    it('the app and its web build send AppName naterenu (the one long-lived AppName of the API)', () => {
        const app = readFileSync(join(__dirname, '../../../naTerenuApp/App.tsx'), 'utf8');
        assert.match(app, /appName: 'naterenu'/);
        const api = readFileSync(join(__dirname, '../../../../../api/src/common/auth/sessionLifetime.ts'), 'utf8');
        assert.match(api, /export const LONG_SESSION_APP = 'naterenu';/);
    });
});

describe('a 401 on any call ends the session, for the stored login only (task 43, F1)', () => {
    const a = token(T0, 30 * DAY).accessToken;
    const b = token(T0 + HOUR, 30 * DAY).accessToken;

    it('4001 and 4002 to a call sent with the stored token end it', () => {
        assert.equal(endsSession('4002', a, a), true);
        assert.equal(endsSession('4001', a, a), true);
    });

    it('an older token\'s 401, answering after a sign-out and a new sign-in, does not sign the new one out', () => {
        assert.equal(endsSession('4002', a, b), false);
    });

    it('nothing to end once signed out, nor for a call that carried no token', () => {
        assert.equal(endsSession('4002', a, null), false);
        assert.equal(endsSession('4002', a, undefined), false);
        assert.equal(endsSession('4002', undefined, a), false);
        assert.equal(endsSession('4002', '', ''), false);
    });

    it('anything else (offline, a timeout, a 5xx, a refusal of the call itself) does not end it', () => {
        for (const code of [undefined, '', '4035', '500', '3001', '103001', '106701']) assert.equal(endsSession(code, a, a), false);
    });
});

describe('a renewal that answers after a sign-out is dropped (task 43, F2)', () => {
    const a = token(T0, 30 * DAY).accessToken;
    const b = token(T0 + HOUR, 30 * DAY).accessToken;

    it('kept while the login it renewed is still the stored one', () => {
        assert.equal(keepsRenewal(a, a), true);
    });

    it('dropped once signed out, or signed in again with another token', () => {
        assert.equal(keepsRenewal(a, null), false);
        assert.equal(keepsRenewal(a, undefined), false);
        assert.equal(keepsRenewal(a, b), false);
        assert.equal(keepsRenewal('', ''), false);
    });
});

// ---- AuthProvider's steps on the rules above: tempoLab's keepFresh cases ----

type Tokens = { accessToken: string; expiresAt: number };
/** What the API answers; status 0 = no answer at all (offline, a timeout: the client's error handler, no code). */
type Answer = { status: number; code?: string; token?: string };
const refused = (code: string): Answer => ({ status: 401, code });
const renewedAt = (now: number): Answer => ({ status: 200, token: token(now, 30 * DAY).accessToken });

/**
 * The phone as library/providers/AuthProvider.tsx runs it, over a memory keychain (`keychain`)
 * and a fake GET /refresh/token (`refresh`): `start` is checkAuthStatus, `keepFresh` the foreground
 * / 15-min tick, `renew` renewToken, `send` the API client reporting a 401 for the token a call
 * carried (ApiConfig.onUnauthorized → reportUnauthorized → endSessionFor), `logout` a Log out whose
 * revoke never arrives. AuthProvider is a React provider that loads react-native and the keychain,
 * so it does not run under Node; 'the sources' below holds it to these same calls.
 */
function phone(keychain: { value: Tokens | null }, clock: { now: number }, refresh: (now: number) => Answer | Promise<Answer>) {
    let signedIn = false;
    let renewals = 0;
    const endSession = () => { keychain.value = null; signedIn = false; };
    const endSessionFor = (code: string | undefined, sent: string) => {
        if (endsSession(code, sent, keychain.value?.accessToken)) endSession();
    };
    const send = async (sent: string | undefined, answer: Answer | Promise<Answer>): Promise<Answer> => {
        const a = await answer;
        if (a.status === 401 && sent) endSessionFor(a.code, sent);
        return a;
    };
    const renew = async () => {
        const tokens = keychain.value;
        if (!tokens || tokens.expiresAt <= clock.now) return;
        renewals += 1;
        const answer = await send(tokens.accessToken, refresh(clock.now));
        if (answer.status !== 200 || !answer.token) {
            endSessionFor(answer.code, tokens.accessToken);
            return;
        }
        if (!keepsRenewal(tokens.accessToken, keychain.value?.accessToken)) return;
        keychain.value = { accessToken: answer.token, expiresAt: (decodeJwtPayload(answer.token)?.exp as number) * 1000 };
    };
    const app = {
        get signedIn() { return signedIn; },
        renewals: () => renewals,
        async start() {
            const tokens = keychain.value;
            if (!tokens) return;
            if (tokens.expiresAt <= clock.now) { endSession(); return; }
            signedIn = true;
            if (renewalDue(tokens, clock.now)) await renew();
        },
        async keepFresh() {
            const tokens = keychain.value;
            if (!tokens) return;
            if (tokens.expiresAt <= clock.now) endSession();
            else if (renewalDue(tokens, clock.now)) await renew();
        },
        /** Any other call, sent with the login of the moment, answered `answer`. */
        call: (answer: Answer | Promise<Answer>) => send(keychain.value?.accessToken, answer),
        signIn(t: Tokens) { keychain.value = t; signedIn = true; },
        logout() { endSession(); },
    };
    return app;
}

describe('keepFresh on the phone (tempoLab\'s keepFresh cases, AuthProvider\'s steps)', () => {
    it('opened every 29 days for 87 days: renewed at each start, still signed in', async () => {
        const keychain: { value: Tokens | null } = { value: token(T0, 30 * DAY) };
        const clock = { now: T0 };
        for (let open = 1; open <= 3; open += 1) {
            clock.now = T0 + open * 29 * DAY;
            // A new process each time: the stored login, then start() renews it.
            const app = phone(keychain, clock, renewedAt);
            await app.start();
            assert.equal(app.signedIn, true, `open ${String(open)}`);
            assert.equal(app.renewals(), 1);
            assert.equal(keychain.value?.expiresAt, Math.floor(clock.now / 1000) * 1000 + 30 * DAY);
        }
    });

    it('left for 31 days: signed out at the start, nothing asked', async () => {
        const keychain: { value: Tokens | null } = { value: token(T0, 30 * DAY) };
        const app = phone(keychain, { now: T0 + 31 * DAY }, () => ({ status: 500 }));
        await app.start();
        assert.equal(app.signedIn, false);
        assert.equal(keychain.value, null);
        assert.equal(app.renewals(), 0);
    });

    it('not renewed within its first hour (no request on every foreground)', async () => {
        const keychain: { value: Tokens | null } = { value: token(T0, 30 * DAY) };
        const clock = { now: T0 + 30 * 60 * 1000 };
        const app = phone(keychain, clock, renewedAt);
        await app.start();
        await app.keepFresh();
        assert.equal(app.renewals(), 0);
        clock.now = T0 + HOUR;
        await app.keepFresh();
        assert.equal(app.renewals(), 1);
    });

    it('a renewal refused with 4002 (signed out elsewhere, the password reset, erased) signs out', async () => {
        const keychain: { value: Tokens | null } = { value: token(T0, 30 * DAY) };
        const app = phone(keychain, { now: T0 + 2 * DAY }, () => refused('4002'));
        await app.start();
        assert.equal(app.signedIn, false);
        assert.equal(keychain.value, null);
    });

    it('offline, a timeout or a server error changes nothing: the same token, the next open tries again', async () => {
        const first = token(T0, 30 * DAY);
        for (const answer of [{ status: 0 }, { status: 500 }, { status: 503 }]) {
            const keychain: { value: Tokens | null } = { value: first };
            const app = phone(keychain, { now: T0 + 2 * DAY }, () => answer);
            await app.start();
            assert.equal(app.signedIn, true, `status ${String(answer.status)}`);
            assert.equal(keychain.value, first);
        }
    });

    it('a renewal that answers after the sign-out does not sign back in, not even at the next cold start', async () => {
        for (const signOut of ['Log out (offline: the revoke never arrives)', 'a 401 on another call'] as const) {
            const keychain: { value: Tokens | null } = { value: token(T0, 30 * DAY) };
            const clock = { now: T0 + 2 * DAY };
            let release: () => void = () => undefined;
            const gate = new Promise<void>((r) => { release = r; });
            const app = phone(keychain, clock, async (now) => { await gate; return renewedAt(now); });
            const starting = app.start();
            await new Promise((r) => setTimeout(r, 0));
            if (signOut === 'a 401 on another call') await app.call(refused('4002'));
            else app.logout();
            release();
            await starting;
            assert.equal(app.signedIn, false, signOut);
            assert.equal(keychain.value, null, signOut);
            const coldStart = phone(keychain, clock, renewedAt);
            await coldStart.start();
            assert.equal(coldStart.signedIn, false, signOut);
        }
    });
});

describe('a 401 on any call, through AuthProvider\'s steps (task 43, F1)', () => {
    it('staff\'s "Sign out everywhere": the next call that loads data signs out at once, not at the next renewal', async () => {
        const keychain: { value: Tokens | null } = { value: token(T0, 30 * DAY) };
        const app = phone(keychain, { now: T0 + 10 * 60 * 1000 }, renewedAt);
        await app.start();
        assert.equal(app.renewals(), 0);
        await app.call(refused('4002'));
        assert.equal(app.signedIn, false);
        assert.equal(keychain.value, null);
    });

    it('an old call\'s 401 that answers after a sign-out and a new sign-in leaves the new login', async () => {
        const keychain: { value: Tokens | null } = { value: token(T0, 30 * DAY) };
        const app = phone(keychain, { now: T0 + 10 * 60 * 1000 }, renewedAt);
        await app.start();
        let release: () => void = () => undefined;
        const gate = new Promise<void>((r) => { release = r; });
        const oldCall = app.call(gate.then(() => refused('4002')));
        app.logout();
        const second = token(T0 + 11 * 60 * 1000, 30 * DAY);
        app.signIn(second);
        release();
        await oldCall;
        assert.equal(app.signedIn, true);
        assert.equal(keychain.value, second);
    });

    it('a refusal of the call itself (403, 406, a module not chosen) or a 5xx keeps the session', async () => {
        const first = token(T0, 30 * DAY);
        const keychain: { value: Tokens | null } = { value: first };
        const app = phone(keychain, { now: T0 + 10 * 60 * 1000 }, renewedAt);
        await app.start();
        for (const answer of [{ status: 403, code: '103305' }, { status: 406, code: '103001' }, { status: 500 }, { status: 0 }]) await app.call(answer);
        assert.equal(app.signedIn, true);
        assert.equal(keychain.value, first);
    });
});

describe('the sources (task 43): AuthProvider, the API client and App.tsx call the rules above', () => {
    const library = join(__dirname, '..', '..');
    const auth = readFileSync(join(library, 'providers', 'AuthProvider.tsx'), 'utf8');
    const client = readFileSync(join(library, 'providers', 'ApiClientProvider.tsx'), 'utf8');

    it('sessionRenewal.ts stays pure: it imports nothing', () => {
        assert.doesNotMatch(readFileSync(join(library, 'utils', 'sessionRenewal.ts'), 'utf8'), /^import /m);
    });

    it('the client reports a 401 with the token the call was SENT with, read at send time', () => {
        assert.match(client, /const sentToken = \/\^Bearer \(\.\+\)\$\/\.exec\(headers\['Authorization'\] \?\? ''\)\?\.\[1\];\s*if \(sentToken\) sentTokens\.set\(response, sentToken\);/);
        assert.match(client, /if \(response\.status === 401 && sentToken\) config\.onUnauthorized\?\.\(result\.errorCode, sentToken\);/);
    });

    it('ApiConfig.onUnauthorized is optional (the console and the site pass none), and App.tsx passes reportUnauthorized', () => {
        assert.match(readFileSync(join(library, 'types', 'index.ts'), 'utf8'), /onUnauthorized\?: \(code: string \| undefined, token: string\) => void;/);
        assert.match(readFileSync(join(library, 'providers', 'index.ts'), 'utf8'), /export \{[^}]*\breportUnauthorized\b[^}]*\} from '\.\/AuthProvider';/);
        assert.match(readFileSync(join(library, '..', 'naTerenuApp', 'App.tsx'), 'utf8'), /onUnauthorized: reportUnauthorized,/);
        assert.match(auth, /export const reportUnauthorized = \(code: string \| undefined, token: string\): void => \{\s*unauthorizedHandler\?\.\(code, token\);/);
        assert.match(auth, /unauthorizedHandler = handler;/);
    });

    it('AuthProvider ends the session through endsSession, on any 401 and on a refused renewal', () => {
        assert.match(auth, /const endSessionFor = async \(code: string \| undefined, token: string\): Promise<void> => \{\s*const current = await getTokens\(\);\s*if \(endsSession\(code, token, current\?\.accessToken\)\) await endSession\(\);/);
        assert.match(auth, /void endSessionForRef\.current\(code, token\);/);
        assert.match(auth, /await endSessionFor\(response\.errorCode, tokens\.accessToken\);/);
        assert.doesNotMatch(auth, /sessionEndedBy\(/, 'one rule: endsSession');
    });

    it('AuthProvider saves a renewed token only after keepsRenewal, read from the keychain just before', () => {
        const check = auth.search(/const current = await getTokens\(\);\s*if \(!keepsRenewal\(tokens\.accessToken, current\?\.accessToken\)\) \{\s*return /);
        const save = auth.indexOf('await saveTokens(refreshed);');
        assert.ok(check > 0, 'the keepsRenewal check');
        assert.ok(save > check, 'the save comes after it');
        assert.equal(auth.split('await saveTokens(refreshed);').length, 2, 'one save of a renewed token');
    });
});
