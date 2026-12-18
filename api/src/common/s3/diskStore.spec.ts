import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { mkdtempSync, rmSync, utimesSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import { DiskStore, isSafeKey } from './diskStore';

describe('isSafeKey', () => {
    it('takes the keys the API makes', () => {
        expect(isSafeKey('avatars/0b7d1f2e-3c4a-4b5c-9d6e-7f8091a2b3c4.jpg')).toBe(true);
        expect(isSafeKey('places/12/logo.png')).toBe(true);
    });
    it('refuses anything that could leave the directory or is not a key', () => {
        for (const k of ['', '/etc/passwd', '../x', 'avatars/../../x', 'a//b', 'a/./b', 'a\\b', 'a b', '.hidden', 'a/', null, 5]) {
            expect(isSafeKey(k)).toBe(false);
        }
    });
});

describe('DiskStore', () => {
    const logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() } as unknown as Logger;
    let root: string;
    let store: DiskStore;
    beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'naterenu-uploads-')); store = new DiskStore(root); });
    afterEach(() => rmSync(root, { recursive: true, force: true }));

    const read = async (key: string): Promise<string | null> => {
        const s = await store.stream(key);
        if (!s) return null;
        const chunks: Buffer[] = [];
        for await (const c of s) chunks.push(c as Buffer);
        return Buffer.concat(chunks).toString();
    };

    it('stores, streams, lists and deletes under the root', async () => {
        expect(await store.put('avatars/a.jpg', Buffer.from('one'), 'r', logger)).toBe(true);
        expect(await store.put('avatars/b.png', Buffer.from('two!'), 'r', logger)).toBe(true);
        expect(await read('avatars/a.jpg')).toBe('one');
        const listed = (await store.list('avatars/')).map((o) => `${o.key}:${o.size}`).sort();
        expect(listed).toEqual(['avatars/a.jpg:3', 'avatars/b.png:4']);
        await store.remove('avatars/a.jpg', 'r', logger);
        expect(await read('avatars/a.jpg')).toBeNull();
        expect((await store.list('avatars/')).map((o) => o.key)).toEqual(['avatars/b.png']);
    });

    it('reports the file time as LastModified, which the sweep\'s grace reads', async () => {
        await store.put('avatars/old.jpg', Buffer.from('x'), 'r', logger);
        const old = new Date('2026-01-01T00:00:00Z');
        utimesSync(join(root, 'avatars', 'old.jpg'), old, old);
        expect((await store.list('avatars/'))[0].lastModified.toISOString()).toBe(old.toISOString());
    });

    it('lists nothing (no error) before anything was stored', async () => {
        expect(await store.list('avatars/')).toEqual([]);
    });
});
