import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { validateSync } from 'class-validator';

import { IsOib, isValidOib } from './oib';

/** The check digit by ISO 7064 MOD 11,10, written out once more, independently, to test against. */
function checkDigit(first10: string): number {
    let p = 10;
    for (const ch of first10) {
        let s = (Number(ch) + p) % 10;
        if (s === 0) s = 10;
        p = (2 * s) % 11;
    }
    return (11 - p) % 10;
}

describe('isValidOib (ISO 7064, MOD 11,10): the one OIB helper, for clubs now and members later', () => {
    it('accepts OIBs with a correct check digit', () => {
        for (const oib of ['69435151530', '12345678903', '00000000001', '94577403194']) {
            expect(isValidOib(oib)).toBe(true);
        }
    });
    it('refuses a wrong check digit, the wrong length and anything not digits', () => {
        for (const oib of ['69435151531', '1234567890', '123456789012', '6943515153a', '', ' 69435151530', '69435151530 ', undefined, null, 69435151530]) {
            expect(isValidOib(oib)).toBe(false);
        }
    });
    it('exactly one of the ten last digits is right, for any first ten', () => {
        for (const first of ['0000000000', '1234567890', '9999999999', '5555555555', '1029384756', '3141592653']) {
            const valid = Array.from({ length: 10 }, (_, d) => `${first}${String(d)}`).filter((o) => isValidOib(o));
            expect(valid).toEqual([`${first}${String(checkDigit(first))}`]);
        }
    });
    it('the DTO decorator answers its own code', () => {
        class Dto { @IsOib({ message: '42006' }) OIB!: string; }
        const ok = Object.assign(new Dto(), { OIB: '94577403194' });
        const bad = Object.assign(new Dto(), { OIB: '94577403195' });
        expect(validateSync(ok)).toEqual([]);
        expect(validateSync(bad).flatMap((e) => Object.values(e.constraints ?? {}))).toEqual(['42006']);
    });
});
