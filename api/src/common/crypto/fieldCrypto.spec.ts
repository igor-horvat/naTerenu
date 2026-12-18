import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'fs';
import { join } from 'path';

import {
    decryptField, encryptField, fieldKeyID, fieldKeysReady, hashField, isEncryptedField, loadFieldKeys, oibHash,
} from './fieldCrypto';

const K1 = 'a1'.repeat(32);
const K2 = 'b2'.repeat(32);
const env = (e: Record<string, string | undefined>): NodeJS.ProcessEnv => e;

describe('field encryption (PLAN §5.7): AES-256-GCM with a key from .env', () => {
    const keys = loadFieldKeys(env({ FIELD_ENCRYPTION_KEY: K1 }));

    it('no key, or a key that is not 64 hex characters: not ready, and encrypting throws rather than storing plain', () => {
        for (const e of [{}, { FIELD_ENCRYPTION_KEY: '' }, { FIELD_ENCRYPTION_KEY: 'abc' }, { FIELD_ENCRYPTION_KEY: 'z'.repeat(64) }]) {
            const k = loadFieldKeys(env(e));
            expect(fieldKeysReady(k)).toBe(false);
            expect(() => encryptField(k, 'x', '12345678903')).toThrow();
            expect(() => hashField(k, 'x', '12345678903')).toThrow();
        }
        expect(fieldKeysReady(keys)).toBe(true);
    });

    it('a value comes back; the ciphertext carries the key id, never the value, and differs every time (random IV)', () => {
        const a = encryptField(keys, 'member-oib:7', '12345678903');
        const b = encryptField(keys, 'member-oib:7', '12345678903');
        expect(a).toMatch(/^v1:[A-Za-z0-9+/]+=*$/);
        expect(a).not.toBe(b);
        expect(a).not.toContain('12345678903');
        expect(Buffer.from(a.slice(3), 'base64').toString('latin1')).not.toContain('12345678903');
        expect(decryptField(keys, 'member-oib:7', a)).toBe('12345678903');
        expect(decryptField(keys, 'member-oib:7', b)).toBe('12345678903');
        expect(isEncryptedField(a)).toBe(true);
        expect(isEncryptedField('12345678903')).toBe(false);
        expect(fieldKeyID(a)).toBe(1);
    });

    it('č ć đ š ž and an empty string survive', () => {
        for (const text of ['Čćđšž — Šibenik, Đakovo', '', 'a'.repeat(5000)]) {
            expect(decryptField(keys, 'chat:1', encryptField(keys, 'chat:1', text))).toBe(text);
        }
    });

    it('a ciphertext moved to another context, changed, cut, or read with another key does not open (null, never a throw)', () => {
        const enc = encryptField(keys, 'member-oib:7', '12345678903');
        expect(decryptField(keys, 'member-oib:8', enc)).toBeNull();
        expect(decryptField(keys, 'chat:7', enc)).toBeNull();
        const raw = Buffer.from(enc.slice(3), 'base64');
        raw[raw.length - 1] ^= 1;
        expect(decryptField(keys, 'member-oib:7', `v1:${raw.toString('base64')}`)).toBeNull();
        expect(decryptField(keys, 'member-oib:7', enc.slice(0, 20))).toBeNull();
        expect(decryptField(loadFieldKeys(env({ FIELD_ENCRYPTION_KEY: K2 })), 'member-oib:7', enc)).toBeNull();
        for (const junk of [null, undefined, 5, '', 'plain', 'v1:', 'v99999999:abcd']) expect(decryptField(keys, 'member-oib:7', junk)).toBeNull();
    });

    it('rotation: a new key writes, the old one still reads, and a dropped key no longer does', () => {
        const old = encryptField(keys, 'member-oib:7', '12345678903');
        const rotated = loadFieldKeys(env({ FIELD_ENCRYPTION_KEY: K2, FIELD_ENCRYPTION_KEY_ID: '2', FIELD_ENCRYPTION_KEYS_OLD: `1:${K1}` }));
        expect(decryptField(rotated, 'member-oib:7', old)).toBe('12345678903');
        const fresh = encryptField(rotated, 'member-oib:7', '12345678903');
        expect(fresh.startsWith('v2:')).toBe(true);
        expect(decryptField(rotated, 'member-oib:7', fresh)).toBe('12345678903');
        const dropped = loadFieldKeys(env({ FIELD_ENCRYPTION_KEY: K2, FIELD_ENCRYPTION_KEY_ID: '2' }));
        expect(decryptField(dropped, 'member-oib:7', old)).toBeNull();
    });
});

describe('the keyed hash (HMAC) for equality checks', () => {
    const keys = loadFieldKeys(env({ FIELD_ENCRYPTION_KEY: K1 }));

    it('the same value in the same scope gives the same 64-hex hash; another value or scope, another hash', () => {
        const h = hashField(keys, 'member-oib', '12345678903');
        expect(h).toMatch(/^[0-9a-f]{64}$/);
        expect(hashField(keys, 'member-oib', '12345678903')).toBe(h);
        expect(hashField(keys, 'member-oib', '12345678904')).not.toBe(h);
        expect(hashField(keys, 'partner-oib', '12345678903')).not.toBe(h);
        expect(h).not.toContain('12345678903');
    });

    it('it is keyed: another key gives another hash, so a dump is not a dictionary of 10^10 OIBs', () => {
        const other = loadFieldKeys(env({ FIELD_ENCRYPTION_KEY: K2 }));
        expect(hashField(other, 'member-oib', '12345678903')).not.toBe(hashField(keys, 'member-oib', '12345678903'));
    });

    it('an OIB is hashed by its digits: spellings with spaces or dots are one', () => {
        expect(oibHash(keys, 'member-oib', '123 456 789 03')).toBe(oibHash(keys, 'member-oib', '12345678903'));
        expect(oibHash(keys, 'member-oib', ' 12345678903 ')).toBe(hashField(keys, 'member-oib', '12345678903'));
    });

    it('rotating the encryption key keeps the stored hashes (key #1 stays a reader, or FIELD_HASH_KEY is set)', () => {
        const h = hashField(keys, 'member-oib', '12345678903');
        const rotated = loadFieldKeys(env({ FIELD_ENCRYPTION_KEY: K2, FIELD_ENCRYPTION_KEY_ID: '2', FIELD_ENCRYPTION_KEYS_OLD: `1:${K1}` }));
        expect(hashField(rotated, 'member-oib', '12345678903')).toBe(h);
        const explicit = loadFieldKeys(env({ FIELD_ENCRYPTION_KEY: K2, FIELD_ENCRYPTION_KEY_ID: '2', FIELD_HASH_KEY: 'c3'.repeat(32) }));
        expect(hashField(explicit, 'member-oib', '12345678903')).not.toBe(h);
        expect(fieldKeysReady(explicit)).toBe(true);
    });
});

describe('the key is configured, not coded', () => {
    const API = join(__dirname, '../../..');
    it('.env.example names the key and every profile reads it from the environment', () => {
        expect(readFileSync(join(API, '.env.example'), 'utf8')).toMatch(/^FIELD_ENCRYPTION_KEY=$/m);
        for (const p of ['code', 'dev', 'prod']) {
            expect(readFileSync(join(API, `src/configs/configEnv.${p}.ts`), 'utf8')).toMatch(/fieldKey: process\.env\.FIELD_ENCRYPTION_KEY \?\? ''/);
        }
        expect(readFileSync(join(API, 'bin/ensureSecrets.sh'), 'utf8')).toMatch(/FIELD_ENCRYPTION_KEY/);
    });
});
