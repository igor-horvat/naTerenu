/**
 * The API client's error mapping (utils/apiErrors.ts, task 35, myMails' test with Na Terenu's rules): an answer that is
 * not 2xx, a maintenance 503, a request that got no answer, and what the caller -- and so the user -- gets for each. With
 * the app's own texts (src/assets/i18n EN and HR: the shared set every client reads), so a code the API raises shows its
 * translation, its `params` filled in. And the rules: nothing on screen ever carries the URL, the host, a status line, a
 * timeout value or a raw body; a request with no answer is `unreachable` (the attendance outbox resends only those).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import i18n from 'i18next';

import {
    clientError, ERROR_MESSAGE_KINDS, errorParams, failureResult, isPresentableMessage, maintenanceMessage, offlineRefusal,
    requestFailure, responseResult, type ErrorMessageKind, type ErrorTexts,
} from '../apiErrors';
import { appErrorTexts } from '../errorMessages';

type Locale = { errors: Record<ErrorMessageKind, string>; errorcode: Record<string, string> };
const I18N = join(__dirname, '..', '..', '..', 'assets', 'i18n');
const locale = (code: 'EN' | 'HR'): Locale => JSON.parse(readFileSync(join(I18N, `${code}.json`), 'utf8')) as Locale;

/** errorMessages.ts' appErrorTexts, over a locale file instead of i18next (the {{…}} filled as i18next does). */
const textsOf = (l: Locale): ErrorTexts => ({
    message: (kind) => l.errors[kind],
    errorCode: (code, params) => {
        const text = /^\d+$/.test(code) ? l.errorcode[code] : undefined;
        return text === undefined ? null : text.replace(/\{\{(\w+)\}\}/g, (m, k: string) => params?.[k] ?? m);
    },
});
const EN = locale('EN');
const HR = locale('HR');
const en = textsOf(EN);
const hr = textsOf(HR);

const URL = 'http://192.168.18.31:5190/api/v1/clubs/7/members?GroupID=3';
const REQUEST = { method: 'GET', url: URL, timeoutMs: 10000 };
/** A club refusal the API raises (403): "the club does not exist or you have no role in it". */
const CLUB_CODE = '117001';

/** Nothing technical in a text the user reads. */
function assertShowable(text: string | undefined, what: string) {
    assert.ok(typeof text === 'string' && text.trim() !== '', `${what}: a text`);
    for (const bad of ['http', '192.168', '5190', '/api/', '10000', 'GET ', 'HTTP ', 'Error:', '<', ' at ']) {
        assert.ok(!text.includes(bad), `${what}: "${text}" contains ${JSON.stringify(bad)}`);
    }
}

describe('responseResult: an answer', () => {
    it('2xx is success with the body; an empty body is null', () => {
        assert.deepEqual(responseResult(200, { ClubID: 7 }, en), { success: true, data: { ClubID: 7 } });
        assert.deepEqual(responseResult(201, [1, 2], en), { success: true, data: [1, 2] });
        assert.deepEqual(responseResult(204, null, en), { success: true, data: null });
        assert.equal(responseResult(299, 'ok', en).success, true);
        assert.equal(responseResult(300, 'moved', en).success, false);
    });

    it('the API\'s numeric code: its translation in the reader\'s language, and errorCode for the caller', () => {
        const body = { statusCode: 403, message: CLUB_CODE, descMessage: 'Club not found' };
        const r = responseResult(403, body, en);
        assert.equal(r.success, false);
        assert.equal(r.errorCode, CLUB_CODE);
        assert.equal(r.error, EN.errorcode[CLUB_CODE]);
        assert.equal(responseResult(403, body, hr).error, HR.errorcode[CLUB_CODE]);
        assert.notEqual(EN.errorcode[CLUB_CODE], HR.errorcode[CLUB_CODE], 'EN and HR say it differently');
        assert.equal(r.data, body, 'the body stays in data');
    });

    it('every code in the locale is shown translated, also on a 5xx', () => {
        for (const code of Object.keys(EN.errorcode)) {
            assert.equal(responseResult(406, { message: code }, en).error, EN.errorcode[code], code);
            assert.equal(responseResult(500, { message: code }, hr).error, HR.errorcode[code], code);
        }
    });

    it('a refusal\'s params fill the text\'s {{…}}; strings and numbers only, anything else is dropped', () => {
        const texts: ErrorTexts = { ...en, errorCode: (code, params) => (code === '999001' ? `Group ${params?.group ?? '?'} has ${params?.n ?? '?'} members` : null) };
        assert.equal(responseResult(406, { message: '999001', params: { group: 'U11', n: 14 } }, texts).error, 'Group U11 has 14 members');
        assert.deepEqual(errorParams({ params: { group: 'U11', n: 14, x: { y: 1 }, z: null, w: [1] } }), { group: 'U11', n: '14' });
        for (const body of [null, 'text', {}, { params: null }, { params: [1, 2] }, { params: 'U11' }]) assert.equal(errorParams(body), null, JSON.stringify(body));
    });

    it('a code the locale has not: the API\'s descMessage when it reads as a sentence, else the bare code', () => {
        assert.equal(responseResult(406, { message: '999999', descMessage: 'That group is full.' }, en).error, 'That group is full.');
        // The bare number reveals nothing and is what support looks up; api/bin/CheckErrorCodes.sh keeps
        // the codes the API raises in the locales, so this is a code from a newer API.
        assert.equal(responseResult(406, { message: '999999' }, en).error, '999999');
        assert.equal(responseResult(406, { message: '999999' }, en).errorCode, '999999');
        assert.equal(responseResult(500, { message: '999999' }, en).error, EN.errors.server, 'a 5xx: never the server\'s text');
    });

    it('a 4xx: descMessage first, then message, when presentable', () => {
        assert.equal(responseResult(409, { message: 'Taken', descMessage: 'This e-mail already has an account.' }, en).error, 'This e-mail already has an account.');
        assert.equal(responseResult(422, { message: 'Name is too long' }, en).error, 'Name is too long');
        assert.equal(responseResult(422, { message: 'Name is too long' }, en).errorCode, undefined);
    });

    it('a 4xx with a framework default, a URL, HTML, JSON or a long text: the generic text', () => {
        const bodies: unknown[] = [
            { message: 'Cannot GET /api/v1/clubs/7' },
            { message: `Not found: ${URL}` },
            { message: 'see /api/v1/clubs for details' },
            '<!DOCTYPE html><html><body>404</body></html>',
            { message: '{"error":"bad"}' },
            { message: '[object Object]' },
            { message: 'x'.repeat(201) },
            { message: '   ' },
            { message: 42 },
            null,
            '',
        ];
        for (const body of bodies) {
            const r = responseResult(404, body, en);
            assert.equal(r.error, EN.errors.generic, JSON.stringify(body));
            assertShowable(r.error, JSON.stringify(body));
        }
    });

    it('a 5xx never shows the server\'s text: the "unavailable" one', () => {
        for (const status of [500, 502, 504]) {
            const r = responseResult(status, { message: 'Internal server error', descMessage: 'Deadlock found when trying to get lock' }, en);
            assert.equal(r.error, EN.errors.server, String(status));
            assert.equal(responseResult(status, '<html>Bad Gateway</html>', hr).error, HR.errors.server);
        }
    });

    it('maintenance: a 503 with the operator\'s words shows them as they are (the client hands them to onMaintenance)', () => {
        const body = { statusCode: 503, message: 'Radovi na sustavu do 22:00.' };
        assert.equal(maintenanceMessage(503, body), 'Radovi na sustavu do 22:00.');
        assert.deepEqual(responseResult(503, body, en), { success: false, error: 'Radovi na sustavu do 22:00.', data: body });
        // not maintenance: another status, a numeric code, nothing said, not a string
        assert.equal(maintenanceMessage(500, body), null);
        assert.equal(maintenanceMessage(503, { message: CLUB_CODE }), null);
        assert.equal(responseResult(503, { message: CLUB_CODE }, en).error, EN.errorcode[CLUB_CODE]);
        assert.equal(maintenanceMessage(503, { message: '  ' }), null);
        assert.equal(maintenanceMessage(503, '<html>503</html>'), null);
        assert.equal(responseResult(503, '<html>503</html>', en).error, EN.errors.server);
    });
});

describe('requestFailure: no answer', () => {
    it('our own abort, or a timeout: TimeoutError, the timeout text; the URL and the time only in detail', () => {
        for (const err of [{ name: 'AbortError', message: 'Aborted' }, new Error('The operation was aborted.'), new Error('timeout of 10000ms exceeded')]) {
            const e = requestFailure(err, REQUEST, en);
            assert.equal(e.name, 'TimeoutError');
            assert.equal(e.message, EN.errors.timeout);
            assert.equal(String(e), EN.errors.timeout, 'toString is the message');
            assert.equal(e.detail, `Request timeout after 10000ms for GET ${URL}`);
            assertShowable(e.message, `timeout ${String(err)}`);
        }
    });

    it('no connection, as React Native and each browser say it: NetworkError, the network text', () => {
        for (const err of [
            new TypeError('Network request failed'), new Error('Failed to connect to /192.168.18.31:5190'),
            new TypeError('Failed to fetch'), new TypeError('Load failed'), new TypeError('NetworkError when attempting to fetch resource.'),
        ]) {
            const e = requestFailure(err, REQUEST, hr);
            assert.equal(e.name, 'NetworkError', err.message);
            assert.equal(e.message, HR.errors.network);
            assert.equal(e.detail, `Unable to connect to ${URL}`);
        }
    });

    it('anything else: its name kept, the generic text, its own message only in detail', () => {
        const e = requestFailure(new SyntaxError('JSON Parse error: Unexpected token <'), REQUEST, en);
        assert.equal(e.name, 'SyntaxError');
        assert.equal(e.message, EN.errors.generic);
        assert.equal(e.detail, 'JSON Parse error: Unexpected token <');
        const odd = requestFailure('socket hang up', REQUEST, en);
        assert.equal(odd.name, 'ApiError');
        assert.equal(odd.detail, 'socket hang up');
        assert.equal(requestFailure(undefined, REQUEST, en).name, 'ApiError');
    });
});

describe('failureResult: what the caller gets for a thrown error', () => {
    it('each of the client\'s own errors -> its text, nothing else', () => {
        const cases: [unknown, ErrorMessageKind][] = [
            [requestFailure({ name: 'AbortError' }, REQUEST, en), 'timeout'],
            [requestFailure(new TypeError('Network request failed'), REQUEST, en), 'network'],
            [requestFailure(new TypeError('Failed to fetch'), REQUEST, en), 'network'],
            [requestFailure(new Error('boom'), REQUEST, en), 'generic'],
            [offlineRefusal(en), 'offline'],
            [{ name: 'AbortError' }, 'timeout'],
            [new TypeError('Network request failed'), 'network'],
            [new Error(`GET ${URL} failed`), 'generic'],
            [null, 'generic'],
        ];
        for (const [err, kind] of cases) {
            const r = failureResult(err, hr);
            assert.deepEqual(r, { success: false, error: HR.errors[kind] }, `${String(err)} -> ${kind}`);
            assertShowable(r.error, String(err));
        }
    });

    it('the offline refusal and clientError are plain objects with the message as their text', () => {
        const off = offlineRefusal(en);
        assert.equal(off.name, 'OfflineError');
        assert.equal(off.message, EN.errors.offline);
        assert.equal(off.detail, undefined);
        assert.ok(!(off instanceof Error));
        assert.equal(`${clientError('X', 'shown', 'logged')}`, 'shown');
    });
});

describe('the client itself (providers/ApiClientProvider.tsx, read as text)', () => {
    const src = readFileSync(join(__dirname, '..', '..', 'providers', 'ApiClientProvider.tsx'), 'utf8');

    it('maps through apiErrors.ts: the refusal, the failure, the answer', () => {
        assert.match(src, /throw offlineRefusal\(appErrorTexts\)/);
        assert.match(src, /requestFailure\(error, \{ method, url, timeoutMs \}, appErrorTexts\)/);
        // Kept in `result` since task 43 (a 401 hands its errorCode to onUnauthorized), then returned as it is.
        assert.match(src, /const result = responseResult<T>\(response\.status, responseData, appErrorTexts\);[^]*?\n\s*return result;\n/);
        assert.match(src, /config\.onMaintenance\?\.\(maintenance\)/);
    });

    it('every request that got no answer is `unreachable` (get, post, put, delete, patch, upload, uploadFiles)', () => {
        const catches = [...src.matchAll(/catch \(error\) \{\s*\/\/[^\n]*\n\s*return \{ \.\.\.handleApiError\(error, '(\w+)', endpoint\), unreachable: true \};/g)].map((m) => m[1]);
        assert.deepEqual(catches, ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'UPLOAD', 'UPLOAD']);
    });
});

describe('the texts', () => {
    it('isPresentableMessage: a short sentence yes; framework defaults, URLs, markup, JSON no', () => {
        assert.equal(isPresentableMessage('That group is full.'), true);
        for (const m of ['', ' ', 'Cannot POST /x', '<b>', '{}', '[1]', 'http://x', 'see https://x', 'GET /api/v2/x', 'x'.repeat(201), 7, null, undefined]) {
            assert.equal(isPresentableMessage(m), false, JSON.stringify(m));
        }
    });

    it('EN and HR have errors.<kind> for every kind, each a plain sentence', () => {
        for (const l of [EN, HR]) {
            for (const kind of ERROR_MESSAGE_KINDS) assertShowable(l.errors[kind], `errors.${kind}`);
        }
    });

    it('appErrorTexts over i18next (errorMessages.ts): the kinds, a code, its params, no HTML escaping; English before i18n starts', async () => {
        assert.equal(appErrorTexts.message('network'), 'No connection to the server. Please check your internet connection and try again.', 'the fallback before init');
        await i18n.init({ lng: 'hr', fallbackLng: 'hr', resources: { hr: { translation: HR }, en: { translation: EN } }, interpolation: { escapeValue: false } });
        assert.equal(appErrorTexts.message('timeout'), HR.errors.timeout);
        assert.equal(appErrorTexts.errorCode(CLUB_CODE), HR.errorcode[CLUB_CODE]);
        assert.equal(appErrorTexts.errorCode('999999'), null, 'a code the locale has not');
        assert.equal(appErrorTexts.errorCode('abc'), null, 'not a code');
        i18n.addResource('hr', 'translation', 'errorcode.999002', 'Grupa {{group}} je puna');
        assert.equal(appErrorTexts.errorCode('999002', { group: 'U11 & U13 <A>' }), 'Grupa U11 & U13 <A> je puna');
        await i18n.changeLanguage('en');
        assert.equal(responseResult(403, { message: CLUB_CODE }, appErrorTexts).error, EN.errorcode[CLUB_CODE]);
        // 42127 names the reminder texts' own placeholders: with no params they stay as they are
        assert.equal(appErrorTexts.errorCode('42127'), EN.errorcode['42127']);
        assert.match(EN.errorcode['42127'], /\{\{club\}\}/);
    });
});
