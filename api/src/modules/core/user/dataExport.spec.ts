import { describe, expect, it } from '@jest/globals';

import { DataExportRequestLimiter, dataExportFileName, DATA_EXPORT_NOTE } from './dataExport';

describe('DataExportRequestLimiter', () => {
    it('allows one copy per key per window', () => {
        let now = 1_000;
        const limiter = new DataExportRequestLimiter(600_000, () => now);
        expect(limiter.tryAcquire('7')).toBe(true);
        expect(limiter.tryAcquire('7')).toBe(false);
        expect(limiter.tryAcquire('8')).toBe(true);
        now += 600_000;
        expect(limiter.tryAcquire('7')).toBe(true);
    });

    it('gives the slot back when no copy went out', () => {
        const limiter = new DataExportRequestLimiter(600_000, () => 5);
        expect(limiter.tryAcquire('7')).toBe(true);
        limiter.release('7');
        expect(limiter.tryAcquire('7')).toBe(true);
    });
});

describe('dataExportFileName', () => {
    it('names the file for the person and the day', () => {
        expect(dataExportFileName(42, new Date(2026, 9, 1))).toBe('naterenu-export-42-2026-10-01.json');
    });
});

describe('DATA_EXPORT_NOTE', () => {
    it('names what is left out, so nobody wonders what is missing', () => {
        for (const word of ['password', 'invitation links', 'push-notification', 'staff', 'photos', 'clubs', 'children']) {
            expect(DATA_EXPORT_NOTE).toContain(word);
        }
    });
});
