// The DTO's decorators read design-time metadata; Nest loads this at boot, a bare jest run does not.
import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { eraseConfirmationRefusal, normaliseConfirmEmail, EraseTarget } from './eraseConfirmation';
import { AdminEraseUserDto } from './dto/dataDeletion.dto';

const live = (email: string | null = 'Ana.Horvat@Example.com'): EraseTarget => ({ Email: email, DeletedAt: null });

describe('normaliseConfirmEmail', () => {
    it('trims and lower-cases, and changes nothing else', () => {
        expect(normaliseConfirmEmail('  Ana.Horvat@Example.COM \t')).toBe('ana.horvat@example.com');
        expect(normaliseConfirmEmail('a+tag@x.hr')).toBe('a+tag@x.hr');
    });

    it('turns anything that is not a string into the empty string', () => {
        for (const v of [undefined, null, 0, 1, {}, [], true]) {
            expect(normaliseConfirmEmail(v)).toBe('');
        }
    });
});

describe('eraseConfirmationRefusal', () => {
    it('lets the exact address through', () => {
        expect(eraseConfirmationRefusal('Ana.Horvat@Example.com', live())).toBeNull();
    });

    it('ignores letter case and surrounding whitespace, on either side', () => {
        expect(eraseConfirmationRefusal('ana.horvat@example.com', live())).toBeNull();
        expect(eraseConfirmationRefusal('  ANA.HORVAT@EXAMPLE.COM  ', live())).toBeNull();
        expect(eraseConfirmationRefusal('ana.horvat@example.com', live(' Ana.Horvat@Example.com '))).toBeNull();
    });

    it('refuses a different address with 115643', () => {
        expect(eraseConfirmationRefusal('ana.horvat@example.hr', live())).toBe('115643');
        expect(eraseConfirmationRefusal('anahorvat@example.com', live())).toBe('115643');
        // A neighbouring account's address is exactly the mistake this exists for.
        expect(eraseConfirmationRefusal('ivo.horvat@example.com', live())).toBe('115643');
    });

    it('is stricter than the database collation: no accent or expansion folding', () => {
        // utf8mb4_unicode_ci would call each of these pairs equal.
        expect(eraseConfirmationRefusal('jose@example.com', live('josé@example.com'))).toBe('115643');
        expect(eraseConfirmationRefusal('strasse@example.de', live('straße@example.de'))).toBe('115643');
    });

    it('refuses an empty or missing confirmation instead of skipping the check', () => {
        for (const typed of [undefined, null, '', '   ', 42, {}]) {
            expect(eraseConfirmationRefusal(typed, live())).toBe('115643');
        }
    });

    it('never matches two empties: an account with no address cannot be confirmed by typing nothing', () => {
        expect(eraseConfirmationRefusal('', live(''))).toBe('115643');
        expect(eraseConfirmationRefusal('  ', live(null))).toBe('115643');
    });

    it('refuses an account that does not exist with 115642, before looking at the address', () => {
        expect(eraseConfirmationRefusal('ana.horvat@example.com', null)).toBe('115642');
    });

    it('refuses an account already erased with 115645, even when the tombstone address is typed', () => {
        const tombstone: EraseTarget = { Email: 'deleted-55@invalid.local', DeletedAt: new Date('2026-09-20T10:00:00Z') };
        expect(eraseConfirmationRefusal('deleted-55@invalid.local', tombstone)).toBe('115645');
        expect(eraseConfirmationRefusal('ana.horvat@example.com', tombstone)).toBe('115645');
    });
});

// The DTO is the first gate: the global ValidationPipe refuses a body without a
// usable ConfirmEmail before the controller -- and so before the check above -- runs.
describe('AdminEraseUserDto.ConfirmEmail', () => {
    const codesFor = async (body: Record<string, unknown>): Promise<string[]> => {
        const errors = await validate(plainToInstance(AdminEraseUserDto, body));
        return errors.flatMap((e) => Object.values(e.constraints ?? {}));
    };

    it('accepts an address', async () => {
        expect(await codesFor({ ConfirmEmail: 'ana.horvat@example.com', RequestID: 3 })).toEqual([]);
    });

    it('refuses a missing field (46783)', async () => {
        expect(await codesFor({ RequestID: 3 })).toContain('46783');
    });

    it('refuses an empty or blank one (46784)', async () => {
        expect(await codesFor({ ConfirmEmail: '' })).toContain('46784');
        expect(await codesFor({ ConfirmEmail: '   ' })).toContain('46784');
    });
});
