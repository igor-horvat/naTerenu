import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import QRCode from 'qrcode';

import * as api from '../../../../../api/src/modules/core/cards/cardRules';
import { B32, FUTURE_WINDOWS, PAST_WINDOWS, WINDOW_SECONDS, appCode, base32, msToNextWindow, parseCode, printCode, qrPath, verifyCode, windowOf } from '../cardCode';

/**
 * THE CARD'S CODE ON THE PHONE = THE API'S (task 78; PLAN §4.23): utils/cardCode.ts against api/.../cards/cardRules.ts, both ways,
 * on random cards and moments -- what the holder's phone shows, the coach's phone and the API accept the same way.
 */
const root = join(__dirname, '..', '..');
const T0 = Date.parse('2026-12-27T17:00:00Z');

describe('the twin: the same codes and the same verdicts as the API', () => {
    it('the constants', () => {
        assert.deepEqual([B32, WINDOW_SECONDS, PAST_WINDOWS, FUTURE_WINDOWS], [api.B32, api.WINDOW_SECONDS, api.PAST_WINDOWS, api.FUTURE_WINDOWS]);
    });

    it('base32, the app code, the print code, the parse: equal on 500 random cards and moments', () => {
        for (let i = 0; i < 500; i++) {
            const ref = api.newRef();
            const key = api.newKeyHex();
            const ms = T0 + Math.floor(Math.random() * 400 * 86_400_000) - 200 * 86_400_000;
            const off = Math.random() < 0.5;
            const bytes = Uint8Array.from({ length: 1 + Math.floor(Math.random() * 20) }, () => Math.floor(Math.random() * 256));
            assert.equal(base32(bytes), api.base32(bytes));
            assert.equal(windowOf(ms), api.windowOf(ms));
            assert.equal(appCode(ref, key, ms, off), api.appCode(ref, key, ms, off));
            assert.equal(printCode(ref, key), api.printCode(ref, key));
            assert.deepEqual(parseCode(appCode(ref, key, ms, off)), api.parseCode(api.appCode(ref, key, ms, off)));
        }
    });

    it('the verdicts: equal for good, old, early, forged, cancelled, unknown and foreign codes', () => {
        for (let i = 0; i < 400; i++) {
            const cards = Array.from({ length: 3 }, (_, k) => ({ CardID: k + 1, MemberID: 10 + k, Kind: (k === 2 ? 'print' : 'app') as 'app' | 'print', Ref: api.newRef(), Key: api.newKeyHex() }));
            const cancelled = [{ Ref: api.newRef(), MemberID: 99 }];
            const c = cards[Math.floor(Math.random() * 3)];
            const shift = Math.floor(Math.random() * 16) - 9;
            const pick = Math.random();
            const text = pick < 0.6 ? (c.Kind === 'app' ? api.appCode(c.Ref, c.Key, T0 + shift * 30_000, Math.random() < 0.3) : api.printCode(c.Ref, c.Key))
                : pick < 0.7 ? api.appCode(c.Ref, api.newKeyHex(), T0, false)
                    : pick < 0.8 ? api.printCode(cancelled[0].Ref, api.newKeyHex())
                        : pick < 0.9 ? api.printCode(api.newRef(), api.newKeyHex())
                            : 'https://naterenu.app/p/K7M2P-XQ4RT';
            assert.deepEqual(verifyCode(text, cards, cancelled, T0), api.verifyCode(text, cards, cancelled, T0));
        }
    });

    it('the code on the screen lasts to the next window; a code read 2 minutes later still counts, 2.5 not', () => {
        assert.equal(msToNextWindow(T0), 30_000);
        assert.equal(msToNextWindow(T0 + 12_345), 30_000 - 12_345);
        const card = { CardID: 1, MemberID: 5, Kind: 'app' as const, Ref: api.newRef(), Key: api.newKeyHex() };
        assert.equal(verifyCode(appCode(card.Ref, card.Key, T0, false), [card], [], T0 + 120_000 + 29_000).ok, true);
        assert.equal(verifyCode(appCode(card.Ref, card.Key, T0, false), [card], [], T0 + 150_000).ok, false);
    });
});

describe('the QR on the screen', () => {
    it('one path of the same modules qrcode makes (level M), with a 4-module quiet zone; alphanumeric, small', () => {
        const text = api.appCode(api.newRef(), api.newKeyHex(), T0, false);
        const q = qrPath(text);
        const ref = QRCode.create(text, { errorCorrectionLevel: 'M' });
        assert.equal(q.size, ref.modules.size);
        assert.equal(q.view, q.size + 8);
        let dark = 0;
        for (const m of q.d.matchAll(/M\d+ \d+h(\d+)v1h-\d+z/g)) dark += Number(m[1]);
        assert.equal(dark, Array.from(ref.modules.data).filter(Boolean).length);
        assert.ok(q.size <= 33, `version 4 at most (${String(q.size)})`);
    });

    it('the sources: no crypto module, no TextEncoder, no native module; the API\'s file is the one truth for the rules', () => {
        const src = readFileSync(join(root, 'utils/cardCode.ts'), 'utf8');
        assert.doesNotMatch(src, /from 'expo-crypto'|from 'crypto'|TextEncoder|require\(/);
        assert.match(src, /from '@noble\/hashes\/hmac'/);
        const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { dependencies: Record<string, string> };
        assert.equal(pkg.dependencies['qrcode'], '1.5.4');
        assert.equal(pkg.dependencies['@noble/hashes'], '1.8.0');
    });
});
