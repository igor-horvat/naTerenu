/**
 * Uploads of React Native's FormData through XMLHttpRequest (library/utils/xhrRequest.ts, used by
 * providers/ApiClientProvider.tsx `makeRequest`; task 42, gFactorScore's test). gFactorScore's first
 * TestFlight build (0.1.1, 2026-11-22) never sent its profile photo: Expo 57's global fetch
 * (`expo/fetch`) threw "Unsupported FormDataPart implementation" for the photo's `{ uri, name, type }`
 * part, and Na Terenu has the same client on the same Expo. A fake XMLHttpRequest here: what is sent,
 * how an answer, no connection and the client's timeout come back (shaped like fetch's, so
 * apiErrors.requestFailure sorts them as before), and the sources: the client takes this way for
 * React Native's FormData only, imports no react-native (the console and the site use it), every
 * upload of the phone app goes through it, and Expo still does what made it necessary.
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';

import { requestFailure } from '../apiErrors';
import { isNativeFormData, parseResponseHeaders, xhrRequest, type XhrLike } from '../xhrRequest';

class FakeXhr implements XhrLike {
    opened: [string, string] | null = null;
    requestHeaders: Record<string, string> = {};
    sent: unknown = undefined;
    sendCalls = 0;
    aborted = false;
    status = 0;
    responseText = '';
    rawHeaders: string | null = '';
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onabort: (() => void) | null = null;
    open(method: string, url: string): void { this.opened = [method, url]; }
    setRequestHeader(name: string, value: string): void { this.requestHeaders[name] = value; }
    send(body: unknown): void { this.sent = body; this.sendCalls++; }
    abort(): void { this.aborted = true; }
    getAllResponseHeaders(): string | null { return this.rawHeaders; }
    answer(status: number, body: string, headers = ''): void {
        this.status = status; this.responseText = body; this.rawHeaders = headers; this.onload?.();
    }
}

/** The API client's timeout controller, as far as xhrRequest uses it. */
const fakeSignal = () => {
    const listeners: (() => void)[] = [];
    const s = {
        aborted: false,
        addEventListener: (_type: 'abort', listener: () => void) => { listeners.push(listener); },
        fire: () => { s.aborted = true; listeners.forEach((l) => l()); },
    };
    return s;
};

/** React Native's FormData with the photo part pickAttachment makes. */
const photoForm = () => ({
    _parts: [['file', { uri: 'file:///var/mobile/Caches/ImageManipulator/a.jpg', name: 'a.jpg', type: 'image/jpeg' }]],
    getParts() { return [{ uri: 'file:///var/mobile/Caches/ImageManipulator/a.jpg', name: 'a.jpg', type: 'image/jpeg', fieldName: 'file' }]; },
});

const URL_ = 'https://api.dev.naterenu.app/api/v1/user/profile/me/avatar';
const texts = { message: (kind: string) => `[${kind}]` };

describe('which bodies go through XMLHttpRequest', () => {
    it('React Native\'s FormData (it has getParts), nothing else', () => {
        assert.equal(isNativeFormData(photoForm()), true);
        assert.equal(isNativeFormData({ append() { /* a browser FormData has no getParts */ } }), false);
        assert.equal(isNativeFormData('{"a":1}'), false);
        assert.equal(isNativeFormData(undefined), false);
        assert.equal(isNativeFormData(null), false);
    });
});

describe('xhrRequest', () => {
    it('sends the method, the URL, the headers and the FormData itself (React Native writes the multipart body and its boundary)', async () => {
        const xhr = new FakeXhr();
        const form = photoForm();
        const done = xhrRequest(() => xhr, { method: 'POST', url: URL_, headers: { Authorization: 'Bearer t', Accept: 'application/json' }, body: form });
        assert.deepEqual(xhr.opened, ['POST', URL_]);
        assert.deepEqual(xhr.requestHeaders, { Authorization: 'Bearer t', Accept: 'application/json' });
        assert.equal(xhr.sent, form);
        assert.equal(Object.keys(xhr.requestHeaders).some((h) => h.toLowerCase() === 'content-type'), false);
        xhr.answer(200, '{"profilePicture":"/api/v1/user/avatar/7?v=1"}', 'Content-Type: application/json; charset=utf-8\r\n');
        const res = await done;
        assert.equal(res.ok, true);
        assert.equal(res.status, 200);
        assert.equal(res.headers.get('content-type'), 'application/json; charset=utf-8');
        assert.equal(res.headers.get('Content-Type'), 'application/json; charset=utf-8');
        assert.deepEqual(await res.json(), { profilePicture: '/api/v1/user/avatar/7?v=1' });
        assert.equal(await res.text(), '{"profilePicture":"/api/v1/user/avatar/7?v=1"}');
    });

    it('an error answer resolves like fetch (ok false, the body readable for the API\'s code)', async () => {
        const xhr = new FakeXhr();
        const done = xhrRequest(() => xhr, { method: 'POST', url: URL_, headers: {}, body: photoForm() });
        xhr.answer(406, '{"statusCode":406,"message":"115655"}', 'content-type: application/json\r\n');
        const res = await done;
        assert.equal(res.ok, false);
        assert.equal(res.status, 406);
        assert.deepEqual(await res.json(), { statusCode: 406, message: '115655' });
    });

    it('no connection rejects with fetch\'s TypeError, which the client reads as "no connection"', async () => {
        const xhr = new FakeXhr();
        const done = xhrRequest(() => xhr, { method: 'POST', url: URL_, headers: {}, body: photoForm() });
        xhr.onerror?.();
        const err = await done.then(() => null, (e: unknown) => e as Error);
        assert.ok(err instanceof TypeError);
        assert.equal(err.message, 'Network request failed');
        assert.equal(requestFailure(err, { method: 'POST', url: URL_, timeoutMs: 10000 }, texts).name, 'NetworkError');
    });

    it('the client\'s timeout aborts the request and rejects as an AbortError (read as a timeout); a late answer changes nothing', async () => {
        const xhr = new FakeXhr();
        const signal = fakeSignal();
        const done = xhrRequest(() => xhr, { method: 'POST', url: URL_, headers: {}, body: photoForm(), signal });
        signal.fire();
        const err = await done.then(() => null, (e: unknown) => e as Error);
        assert.equal(xhr.aborted, true);
        assert.equal(err?.name, 'AbortError');
        assert.equal(requestFailure(err, { method: 'POST', url: URL_, timeoutMs: 10000 }, texts).name, 'TimeoutError');
        xhr.answer(200, '{}');   // after the abort: ignored, the promise is settled
    });

    it('an already aborted signal sends nothing', async () => {
        const xhr = new FakeXhr();
        const signal = fakeSignal();
        signal.aborted = true;
        const err = await xhrRequest(() => xhr, { method: 'POST', url: URL_, headers: {}, body: photoForm(), signal })
            .then(() => null, (e: unknown) => e as Error);
        assert.equal(err?.name, 'AbortError');
        assert.equal(xhr.opened, null);
        assert.equal(xhr.sendCalls, 0);
    });

    it('reads the response headers: CRLF lines, any case, a repeated header joined, junk lines skipped', () => {
        const h = parseResponseHeaders('Content-Type: application/json\r\nX-Request-ID: 7\r\nVary: Origin\r\nvary: Accept\r\nnot a header\r\n');
        assert.equal(h.get('content-type'), 'application/json');
        assert.equal(h.get('x-request-id'), '7');
        assert.equal(h.get('vary'), 'Origin, Accept');
        assert.equal(parseResponseHeaders(null).size, 0);
    });
});

describe('the sources', () => {
    const library = join(__dirname, '..', '..');
    const appDir = join(library, '..', 'naTerenuApp');
    const client = readFileSync(join(library, 'providers', 'ApiClientProvider.tsx'), 'utf8');
    const helper = readFileSync(join(library, 'utils', 'xhrRequest.ts'), 'utf8');

    it('makeRequest sends React Native\'s FormData through xhrRequest and everything else through fetch', () => {
        assert.match(client, /isNativeFormData\(requestConfig\.body\)\s*\?\s*await xhrRequest\(/);
        assert.match(client, /:\s*await fetch\(url, requestConfig\)/);
        assert.match(client, /signal: controller\.signal/, 'the client\'s timeout must reach the upload');
    });

    it('neither file imports react-native (the console and the site deep-import the API client)', () => {
        for (const src of [client, helper]) {
            assert.doesNotMatch(src, /from ['"]react-native['"]/);
        }
    });

    it('every upload of the phone app goes through the client\'s upload / uploadFiles: the profile photo, a treasury bill, an announcement\'s and the chat\'s pictures', () => {
        const read = (p: string) => readFileSync(join(appDir, p), 'utf8');
        assert.match(read('services/profileService.ts'), /upload<\{ profilePicture: string \| null \}>\('\/api\/v1\/user\/profile\/me\/avatar', file\)/);
        assert.match(read('screens/KlubTreasuryScreen/index.tsx'), /api\.upload\(treasuryFileUploadPath\(/);
        assert.match(read('screens/KlubAnnouncementFormScreen/index.tsx'), /api\.uploadFiles<AnnouncementSent>\(clubAnnouncementsSendPath\(/);
        assert.match(read('services/chatPhotos.ts'), /uploadFiles<ChatMessage>\(\s*chatPhotosPath\(/);

        // No FormData and no fetch with a body of the app's own (it would meet expo/fetch on a phone): only the client builds one.
        const skip = new Set(['node_modules', 'ios', 'android', 'dist', 'dist-update', '__tests__', '.expo']);
        const sources: string[] = [];
        const walk = (dir: string) => {
            for (const name of readdirSync(dir)) {
                if (skip.has(name)) { continue; }
                const p = join(dir, name);
                if (statSync(p).isDirectory()) { walk(p); } else if (/\.(ts|tsx|js)$/.test(name)) { sources.push(p); }
            }
        };
        walk(appDir);
        assert.ok(sources.length > 50, 'the app\'s sources were found');
        for (const p of sources) {
            const src = readFileSync(p, 'utf8');
            assert.doesNotMatch(src, /new FormData\(/, `${relative(appDir, p)} builds a FormData of its own`);
            assert.doesNotMatch(src, /fetch\([^)]*\{[^}]*\bbody\s*:/, `${relative(appDir, p)} sends a body with fetch of its own`);
        }
    });

    it('Expo still replaces fetch on the phone, and expo/fetch still refuses a { uri } part -- if this fails after an Expo upgrade, check whether the XMLHttpRequest way is still needed', () => {
        const winter = join(appDir, 'node_modules', 'expo', 'src', 'winter');
        const runtime = join(winter, 'runtime.native.ts');
        const convert = join(winter, 'fetch', 'convertFormData.ts');
        if (!existsSync(runtime) || !existsSync(convert)) {
            assert.fail('expo/src/winter is not where it was (an Expo upgrade?): read how fetch is installed now and whether it sends a { uri } FormData part');
        }
        assert.match(readFileSync(runtime, 'utf8'), /install\('fetch'/);
        assert.match(readFileSync(convert, 'utf8'), /Unsupported FormDataPart implementation/);
    });
});
