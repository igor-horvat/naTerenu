import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'fs';
import path from 'path';

import { ErrorCodeService, parseMasterCodes } from './errorCode.service';

// From busLine (2026-10-26): the registry used split('=', 2), which drops every
// piece of a message after its second "=".
describe('parseMasterCodes', () => {
    it('keeps everything after the first "=", further "=" included', () => {
        const map = parseMasterCodes('1=a=b=c\n2=x = y');
        expect(map.get(1)).toBe('a=b=c');
        expect(map.get(2)).toBe('x = y');
    });

    it('skips blank lines, // lines and lines with no "="', () => {
        const map = parseMasterCodes('\n// 3=not a code\n   \nno equals here\n4=ok');
        expect([...map.keys()]).toEqual([4]);
    });

    it('a repeated code keeps the later line', () => {
        expect(parseMasterCodes('5=first\n5=second').get(5)).toBe('second');
    });
});

describe('ErrorCodeService.giveMeMessage', () => {
    const service = new ErrorCodeService();

    it('returns the registered text, for a number or a numeric string', () => {
        expect(service.giveMeMessage(4001)).toBe('Molimo da se ponovno prijavite.');
        expect(service.giveMeMessage('4001')).toBe('Molimo da se ponovno prijavite.');
    });

    it('returns an empty string for an unknown code, also on a later (cached) call', () => {
        expect(service.giveMeMessage(999999)).toBe('');
        expect(service.giveMeMessage(999999)).toBe('');
        expect(service.giveMeMessage(4001)).toBe('Molimo da se ponovno prijavite.');
    });

    // Task 32: tempoLab's seven fixes to the platform's sign-up and verification texts (weAndMe's task 37), word for word,
    // for the six codes Na Terenu shares with the same meaning. 101003 ("E-mail se već koristi.") is not a Na Terenu code:
    // nothing raises it here and it is not registered.
    it('says the platform texts as tempoLab fixed them: već, s, a full stop', () => {
        expect({
            100901: service.giveMeMessage(100901),
            102501: service.giveMeMessage(102501),
            102502: service.giveMeMessage(102502),
            102601: service.giveMeMessage(102601),
            102701: service.giveMeMessage(102701),
            102702: service.giveMeMessage(102702),
        }).toEqual({
            100901: 'Korisnik već postoji.',
            102501: 'Token ne postoji.',
            102502: 'Korisnik je već aktivan.',
            102601: 'Korisnik s tim e-mailom već postoji.',
            102701: 'Korisnik s traženim e-mailom ne postoji.',
            102702: 'Korisnik s traženim e-mailom je već aktivan.',
        });
    });

    it('never writes "vec" for "već", here or in the app\'s Croatian texts', () => {
        const source = readFileSync(path.join(__dirname, 'errorCode.service.ts'), 'utf8');
        expect(source.split('\n').filter((l) => /^\s*\d{4,6}=/.test(l) && /\bvec\b/i.test(l))).toEqual([]);
        // The app shows its own copy of the codes (app/src/assets/i18n/HR.json, errors): the same six, the same words.
        const hr = JSON.parse(readFileSync(path.join(__dirname, '../../../../app/src/assets/i18n/HR.json'), 'utf8')) as Record<string, unknown>;
        const appTexts = JSON.stringify(hr);
        expect(appTexts).not.toMatch(/\bvec\b/);
        for (const code of [100901, 102501, 102502, 102601, 102701, 102702]) {
            expect({ code, app: appTexts.includes(`"${String(code)}":"${service.giveMeMessage(code)}"`) }).toEqual({ code, app: true });
        }
    });
});
