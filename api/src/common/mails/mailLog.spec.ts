import { describe, expect, it } from '@jest/globals';

import { REDACTED_TO, mailLogEntry, stripOneShotLinks } from './mailLog';

describe('mail log entry', () => {
    it('strips every one-shot link and keeps which kind it was', () => {
        const body = [
            'Confirm: https://naterenu.app/verifyemail/0b7d1f2e-3c4a-4b5c-9d6e-7f8091a2b3c4',
            'Reset: http://localhost:5874/newpassword/0B7D1F2E-3C4A-4B5C-9D6E-7F8091A2B3C4 today',
            'Join: https://naterenu.app/invite/3e0c5a8e-1f2b-4c3d-8e9f-0a1b2c3d4e5f',
            'Or type this code: 9fc4c8c8-baf1-4674-be84-55ef5612215c',
        ].join('\n');
        const out = stripOneShotLinks(body);
        expect(out).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/i);
        expect(out).toContain('verifyemail/[link removed from the log]');
        expect(out).toContain('newpassword/[link removed from the log] today');
        expect(out).toContain('invite/[link removed from the log]');
        expect(out).toContain('Or type this code: [code removed from the log]');
    });

    it('leaves ordinary text alone', () => {
        expect(stripOneShotLinks('Open the app and report a leak.')).toBe('Open the app and report a leak.');
    });

    it('records the erase confirmation with no address and no body', () => {
        const e = mailLogEntry('account_erased', 'ana@example.com', 'Dear Ana, your account ana@example.com is gone.');
        expect(e).toEqual({ toMail: REDACTED_TO, bodyText: '', attachment: null, redacted: true });
    });

    it('keeps only the NAME of an attachment', () => {
        expect(mailLogEntry('data_export', 'a@b.c', 'Your data', '/tmp/x/naterenu-export-7.json').attachment).toBe('naterenu-export-7.json');
        expect(mailLogEntry('other', 'a@b.c', 'Hi').attachment).toBeNull();
    });
});
